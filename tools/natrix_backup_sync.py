"""Continuous GitHub backup for GideoNatrix's Natrix OS.

Mirrors the live machine into the git repo at C:\\Users\\GideoNatrix\\natrix-backup
and pushes every change to the private GitHub repo. Runs hidden (pythonw),
single-instance via lock port 8772. No LLM, no tokens in this file.

Trees mirrored (see MANIFEST.md):
  live/hermes     <- %LOCALAPPDATA%\\hermes            (config, skills wiring, plugins, cron, skins, pets, memories)
  live/profiles   <- %LOCALAPPDATA%\\hermes\\profiles  (per-bot profiles)
  live/vault      <- D:\\mysecondbrain_gideonatrix\\mysecondbrain (skills, plugins wiring, notes, campaign data)
  live/dashboard  <- C:\\Users\\GideoNatrix\\jarvis-network

Never mirrored: videos, .env / auth.json (secrets), caches, browser profiles,
state.db, logs, bundled runtimes (tools/python|node|npm).
"""
import os, sys, time, socket, subprocess, shutil, filecmp
from pathlib import Path

HERMES = Path(os.environ.get("LOCALAPPDATA", r"C:\Users\GideoNatrix\AppData\Local")) / "hermes"
PROFILES = HERMES / "profiles"
VAULT = Path(r"D:\mysecondbrain_gideonatrix\mysecondbrain")
DASH = Path(r"C:\Users\GideoNatrix\jarvis-network")
REPO = Path(r"C:\Users\GideoNatrix\natrix-backup")
LIVE = REPO / "live"
LOG = REPO / "backup_sync.log"
LOCK_PORT = 8772
INTERVAL = 60           # seconds between mirror checks
MIN_PUSH_GAP = 120      # seconds between git pushes (coalesce bursts)
MAX_FILE = 40 * 1024 * 1024

VIDEO = (".mp4", ".mkv", ".webm", ".mov", ".avi", ".m4v", ".ts", ".wmv", ".flv", ".mpg", ".mpeg")
NEVER_SUFFIX = VIDEO + (".log", ".pyc", ".tmp", ".bak", ".old",
                        ".glb", ".gltf", ".wasm", ".onnx", ".pb", ".h5", ".safetensors",
                        ".gguf", ".pt", ".pth", ".ckpt", ".obj", ".fbx", ".exe", ".dll", ".so", ".dylib")
NEVER_NAMES = {"__pycache__", "node_modules", ".git", "cache", "browser-profile", "audio_cache",
               "image_cache", "logs", ".curator_backups", "plugin-update-checks", "backups",
               "telemetry", "runtime", "runtimes", "lsp", "installs"}

# ---- per-tree include rules -------------------------------------------------
HERMES_FILES = {"config.yaml", "profile.yaml", "ui-preferences.json", "SOUL.md", "install_id"}
HERMES_DIRS = {"cron", "skins", "pets", "plugins", "plugin-data", "hooks", "scripts", "memories",
               "assets", "bin", "webapp", "vault", "state", "models", "sessions", "pending",
               "pending_messages", "hosted-room-attachments", "bot_relay", "gateway"}
PROFILE_FILES = {"config.yaml", "profile.yaml"}
PROFILE_DIRS = {"cron", "hooks", "home", "plugins", "skins", "pets", "memories", "assets",
                "plans", "pairing", "platforms", "plugin-data", "sessions", "workspace"}
VAULT_DIRS = {"skills", "desktop-plugins", "Security", "Development", "hermes agent second brain"}
DASH_DIRS = {"dock", "fonts", "studio", "starnet-office"}

SKIP_FILES = {"state.db", "state.db-shm", "state.db-wal", "kanban.db", "kanban.db-shm",
              "kanban.db-wal", "projects.db", "response_store.db", "response_store.db-shm",
              "response_store.db-wal", "runs_idempotency.db", "runs_idempotency.db-shm",
              "runs_idempotency.db-wal", "auth.json", "auth.lock", ".env", ".env.lock",
              "processes.json", "processes.json.lock", "spawn-ledger.json", "spawn-ledger.json.lock",
              "provider_models_cache.json", "provider_models_cache.json.lock",
              "context_length_cache.yaml", "context_length_cache.yaml.lock",
              ".skills_prompt_snapshot.json", "log_hash_salt", ".mcp-discovery.lock",
              ".install_id.lock", ".auto_prune_estimate.json", "gateway.pid", "gateway.lock",
              ".env.bak-20261120T072706Z", "package-lock.json"}
SKIP_SUFFIX = (".lock", ".pid", ".pyc", ".pyo", ".log", ".tmp", ".bak")


def log(msg):
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")
    except Exception:
        pass


def keep_file(name, suffixes=None):
    low = name.lower()
    if low in SKIP_FILES or low.endswith(SKIP_SUFFIX) or low.endswith(NEVER_SUFFIX):
        return False
    if low in (".env", "auth.json") or low.startswith(".env."):
        return False
    if suffixes is not None and not low.endswith(suffixes):
        return False
    return True


def walk_src(src, suffixes=None, only_dirs=None):
    """Yield (rel_posix, abspath) for files under src that pass the rules."""
    out = []
    if not src.exists():
        return out
    for root, dirs, files in os.walk(src, followlinks=False):
        rel = Path(root).relative_to(src)
        parts = rel.parts
        # prune
        kept = []
        for d in dirs:
            if d in NEVER_NAMES:
                continue
            if only_dirs is not None and parts == () and d not in only_dirs:
                continue
            if d in ("full vods",):
                continue
            kept.append(d)
        dirs[:] = kept
        for fn in files:
            if not keep_file(fn, suffixes):
                continue
            p = Path(root) / fn
            try:
                if p.stat().st_size > MAX_FILE:
                    log("SKIP big %s (%d bytes)" % (p, p.stat().st_size))
                    continue
            except OSError:
                continue
            out.append((rel.joinpath(fn).as_posix(), p))
    return out


def mirror(src, dst, suffixes=None, only_dirs=None, label=""):
    """Copy src -> dst, delete dst files that no longer exist in src. Returns change count."""
    dst.mkdir(parents=True, exist_ok=True)
    src_files = walk_src(src, suffixes, only_dirs)
    src_map = {rel: p for rel, p in src_files}
    changed = 0
    for rel, p in src_map.items():
        t = dst / rel
        try:
            need = True
            if t.exists():
                st1, st2 = p.stat(), t.stat()
                need = (st1.st_size != st2.st_size) or (int(st1.st_mtime) != int(st2.st_mtime))
            if need:
                t.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(p, t)
                changed += 1
        except Exception as e:
            log("COPY FAIL %s: %s" % (p, e))
    # prune dst extras
    for root, dirs, files in os.walk(dst, topdown=False):
        for fn in files:
            t = Path(root) / fn
            rel = t.relative_to(dst).as_posix()
            if rel not in src_map:
                try:
                    t.unlink(); changed += 1
                except Exception:
                    pass
        for d in dirs:
            t = Path(root) / d
            try:
                if not any(t.iterdir()):
                    t.rmdir()
            except Exception:
                pass
    if changed:
        log("mirror %s: %d changed file(s)" % (label or src, changed))
    return changed


def mirror_tree(src, dst, files, dirs, label):
    """Mirror an allowlisted set of top-level files + dirs from src into dst."""
    n = 0
    dst.mkdir(parents=True, exist_ok=True)
    for f in files:
        s = src / f
        if s.is_file() and keep_file(f) and s.stat().st_size <= MAX_FILE:
            t = dst / f
            try:
                if (not t.exists()) or (s.stat().st_size != t.stat().st_size) or \
                   (int(s.stat().st_mtime) != int(t.stat().st_mtime)):
                    shutil.copy2(s, t); n += 1
            except Exception as e:
                log("COPY FAIL %s: %s" % (s, e))
    for d in dirs:
        n += mirror(src / d, dst / d, label=label + "/" + d)
    # prune top-level extras in dst
    for child in dst.iterdir():
        if child.name not in set(files) | set(dirs):
            try:
                if child.is_dir():
                    shutil.rmtree(child)
                else:
                    child.unlink()
                n += 1
            except Exception:
                pass
    return n


def sync_all():
    n = 0
    n += mirror_tree(HERMES, LIVE / "hermes", HERMES_FILES, HERMES_DIRS, "hermes")
    # tools: only facts.json (the bundled python/node runtimes are re-downloadable)
    tools_src = HERMES / "tools" / "facts.json"
    if tools_src.is_file():
        t = LIVE / "hermes" / "tools" / "facts.json"
        t.parent.mkdir(parents=True, exist_ok=True)
        if (not t.exists()) or tools_src.stat().st_size != t.stat().st_size:
            shutil.copy2(tools_src, t); n += 1
    if PROFILES.is_dir():
        for prof in sorted(PROFILES.iterdir()):
            if prof.is_dir() and not prof.is_symlink():
                n += mirror_tree(prof, LIVE / "profiles" / prof.name,
                                 PROFILE_FILES, PROFILE_DIRS, "profiles/" + prof.name)
    if VAULT.is_dir():
        for d in sorted(VAULT_DIRS):
            n += mirror(VAULT / d, LIVE / "vault" / d, label="vault/" + d)
        # campaign data only — never the VODs / video files
        n += mirror(VAULT / "Clips", LIVE / "vault" / "Clips",
                    suffixes=(".json", ".md", ".txt"), label="vault/Clips(metadata)")
    if DASH.is_dir():
        n += mirror(DASH, LIVE / "dashboard", label="dashboard")
    return n


def git_exe():
    """Resolve a spawnable git.

    The Hermes-bundled python's PATH points at the WindowsApps git alias, which
    CreateProcess refuses with WinError 5 — so never rely on a bare "git".
    """
    for c in (r"C:\Program Files\Git\cmd\git.exe", r"C:\Program Files\Git\bin\git.exe"):
        if os.path.exists(c):
            return c
    w = shutil.which("git")
    if w and "WindowsApps" not in w:
        return w
    return "git"


GIT = git_exe()


def git_run(args, timeout=180):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_ASKPASS="")
    return subprocess.run([GIT, "-C", str(REPO)] + args, capture_output=True, text=True,
                          timeout=timeout, env=env, creationflags=0x08000000)


def commit_and_push():
    add = git_run(["add", "-A"])
    if add.returncode != 0:
        return False, "git add failed: " + (add.stderr or "")[-200:]
    st = git_run(["status", "--porcelain"])
    if not st.stdout.strip():
        return False, "clean"
    if add.returncode != 0:
        return False, "git add failed: " + (add.stderr or "")[-200:]
    msg = time.strftime("backup %Y-%m-%d %H:%M:%S")
    c = git_run(["commit", "-m", msg, "--no-verify"])
    if c.returncode != 0:
        return False, "commit failed: " + (c.stderr or "")[-200:]
    p = git_run(["push", "origin", "HEAD"], timeout=300)
    if p.returncode != 0:
        return False, "push failed: " + (p.stderr or p.stdout or "")[-300:]
    return True, msg


def main():
    lock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        lock.bind(("127.0.0.1", LOCK_PORT)); lock.listen(1)
    except OSError:
        sys.exit(0)
    REPO.mkdir(parents=True, exist_ok=True)
    log("natrix backup sync started (interval=%ss)" % INTERVAL)
    last_push = 0.0
    while True:
        time.sleep(INTERVAL)
        try:
            n = sync_all()
            if n == 0:
                continue
            now = time.time()
            if now - last_push < MIN_PUSH_GAP:
                log("changes mirrored (%d), push coalesced" % n)
                continue
            ok, info = commit_and_push()
            if ok:
                last_push = time.time()
                log("pushed: " + info)
            else:
                log("push deferred: " + info)
        except Exception as e:
            log("ERR " + str(e))


if __name__ == "__main__":
    main()
