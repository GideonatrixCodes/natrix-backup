"""Google Drive backup watchdog for GideoNatrix.

Syncs the Obsidian vault (brain) + Jarvis dashboard to gdrive:JarvisBackup whenever
they change, so a machine crash can't wipe them. Runs hidden (pythonw), single-instance
via a lock socket, no LLM / no tokens. Incremental: rclone only uploads changed files.
"""
import os, sys, time, socket, subprocess
from pathlib import Path

RCLONE = r"C:\Users\GideoNatrix\AppData\Local\Microsoft\WinGet\Packages\Rclone.Rclone_Microsoft.Winget.Source_8wekyb3d8bbwe\rclone-v1.76.0-windows-amd64\rclone.exe"
VAULT = Path(r"D:\mysecondbrain_gideonatrix\mysecondbrain")
DASH = Path(r"C:\Users\GideoNatrix\jarvis-network")
HOLO = Path(r"C:\Users\GideoNatrix\holo")
HERMES = Path(r"C:\Users\GideoNatrix\AppData\Local\hermes")
REMOTE = "gdrive:JarvisBackup"
HERE = Path(__file__).resolve().parent
LOG = HERE / "drive_backup.log"
LOCK_PORT = 8771
INTERVAL = 45          # seconds between change checks
SKIP_SUFFIX = (".log", ".pyc", ".wav", ".tmp",
               ".mp4", ".mkv", ".webm", ".mov", ".avi", ".m4v", ".ts",
               # 3D models / ML weights / hand-tracking binaries never go to Drive
               ".glb", ".gltf", ".wasm", ".task", ".bin", ".onnx", ".pb",
               ".h5", ".safetensors", ".gguf", ".pt", ".pth", ".ckpt", ".obj", ".fbx")
RCLONE_EXCLUDES = ["--exclude", "*.log", "--exclude", "*.pyc",
                   "--exclude", "*.wav", "--exclude", "__pycache__/**",
                   # videos never go to Google Drive (Eddy's VODs/clips live in the vault)
                   "--exclude", "*.mp4", "--exclude", "*.mkv", "--exclude", "*.webm",
                   "--exclude", "*.mov", "--exclude", "*.avi", "--exclude", "*.m4v",
                   "--exclude", "*.ts", "--exclude", "Clips/full vods/**",
                   # 3D scans / ML models / MediaPipe binaries (HOLO etc.) — too big for Drive
                   "--exclude", "*.glb", "--exclude", "*.gltf", "--exclude", "*.wasm",
                   "--exclude", "*.task", "--exclude", "*.bin", "--exclude", "*.onnx",
                   "--exclude", "*.pb", "--exclude", "*.h5", "--exclude", "*.safetensors",
                   "--exclude", "*.gguf", "--exclude", "*.pt", "--exclude", "*.pth",
                   "--exclude", "*.ckpt", "--exclude", "*.obj", "--exclude", "*.fbx",
                   "--exclude", "vendor/**", "--exclude", "props/**",
                   # Hermes profile: never upload secrets, caches, bundled runtimes or live DBs
                   "--exclude", ".env*", "--exclude", "auth.json", "--exclude", "auth.lock",
                   "--exclude", "*.lock", "--exclude", "*.pid",
                   "--exclude", "*.db", "--exclude", "*.db-shm", "--exclude", "*.db-wal",
                   "--exclude", "state.db*", "--exclude", "provider_models_cache.json",
                   "--exclude", "context_length_cache.yaml", "--exclude", ".skills_prompt_snapshot.json",
                   "--exclude", "cache/**", "--exclude", "browser-profile/**",
                   "--exclude", "audio_cache/**", "--exclude", "image_cache/**",
                   "--exclude", "tools/**", "--exclude", "telemetry/**",
                   "--exclude", "runtimes/**", "--exclude", "runtime/**",
                   "--exclude", "lsp/**", "--exclude", "installs/**", "--exclude", "state/**",
                   "--exclude", "models/**", "--exclude", "node_modules/**",
                   "--exclude", "__pycache__/**", "--exclude", "plugin-update-checks/**",
                   "--exclude", ".curator_backups/**", "--exclude", "backups/**",
                   # hard cap: skip any single file over 40 MB regardless of type
                   "--max-size", "40M"]

# directories that are pure runtime noise inside the Hermes profile — never walked or uploaded
PRUNE = {"cache", "browser-profile", "logs", "audio_cache", "image_cache", "tools",
         "telemetry", ".curator_backups", "backups", "runtimes", "runtime", "lsp",
         "installs", "node_modules", "plugin-update-checks", "state", "models", ".git",
         "__pycache__", "full vods"}


def log(m):
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + m + "\n")
    except Exception:
        pass


def _skip(p):
    return p.suffix.lower() in SKIP_SUFFIX or "__pycache__" in p.parts


def _pruned(p, root):
    try:
        return bool(set(p.relative_to(root).parts) & PRUNE)
    except ValueError:
        return False


def signature():
    n = 0; mx = 0.0
    for root in (VAULT, DASH, HOLO, HERMES):
        if not root.exists():
            continue
        for p in root.rglob("*"):
            if p.is_file() and not _skip(p) and not _pruned(p, root):
                n += 1
                try:
                    m = p.stat().st_mtime
                    if m > mx:
                        mx = m
                except Exception:
                    pass
    return (n, round(mx, 3))


def sync():
    ok = True
    for src, dst in [(VAULT, "obsidian-brain"), (DASH, "dashboard"), (HOLO, "holo"),
                     (HERMES, "hermes")]:
        if not src.exists():
            continue
        r = subprocess.run([RCLONE, "sync", str(src), REMOTE + "/" + dst,
                            "--timeout", "120s", "--contimeout", "30s",
                            "--retries", "2", "--low-level-retries", "3",
                            "--skip-links"] + RCLONE_EXCLUDES,
                           capture_output=True, text=True,
                           creationflags=0x08000000)  # CREATE_NO_WINDOW — no console flash from pythonw
        if r.returncode != 0:
            ok = False
            log("SYNC FAIL " + dst + ": " + (r.stderr or "")[-300:])
        else:
            log("synced " + dst)
    return ok


def main():
    lock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        lock.bind(("127.0.0.1", LOCK_PORT)); lock.listen(1)
    except OSError:
        sys.exit(0)  # another instance already running
    log("drive backup watchdog started (interval=%ss)" % INTERVAL)
    sync()
    last = signature()
    fail_backoff = 0
    while True:
        time.sleep(INTERVAL)
        try:
            if fail_backoff > 0:
                fail_backoff -= INTERVAL
                continue
            sig = signature()
            if sig != last:
                log("change detected -> syncing")
                if sync():
                    last = sig
                else:
                    fail_backoff = 600  # back off 10 min on failure (e.g. Drive rate limit)
                    log("sync failed -> backing off 10 min")
        except Exception as e:
            log("ERR " + str(e))


if __name__ == "__main__":
    main()
