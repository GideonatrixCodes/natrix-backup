
# Laptop Auto-Sync Watchdog
# Checks GitHub repo for updates every 60 seconds and applies safe changes automatically.
# Never touches .env or auth.json per user directive.

import os
import sys
import time
import subprocess
from pathlib import Path

# Configuration
REPO_PATH = Path(os.environ.get("NATRIX_REPO", r"C:\Users\GideoNatrix\natrix-backup"))
GITHUB_REMOTE = "origin"  # GitHub remote name
CHECK_INTERVAL = 60  # seconds
LOG_FILE = Path(os.environ.get("HOME", r"C:\Users\GideoNatrix")) / "laptop_auto_sync.log"

HERMES_DIR = Path(os.environ.get("LOCALAPPDATA", r"C:\Users\GideoNatrix\AppData\Local")) / "hermes"
PROFILES_DIR = HERMES_DIR / "profiles"
DASHBOARD_DIR = Path(r"C:\Users\GideoNatrix\jarvis-network")
GITEXE = r"C:\Program Files\Git\cmd\git.exe"  # Absolute path to avoid WindowsApps alias

# Files/paths that NEVER auto-apply
NEVER_APPLY = {".env", "auth.json", "secrets.json", "api_keys*"}

def log(msg):
    """Write to log file and print."""
    timestamp = time.strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{timestamp}] {msg}\n"
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line)
    except Exception:
        pass
    print(line.strip())

def git(*args, **kwargs):
    """Run git command with proper git.exe path."""
    cmd = [GITEXE, "-C", str(REPO_PATH)] + list(args)
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30, **kwargs)
        return result
    except Exception as e:
        log(f"Git command failed: {e}")
        return None

def get_current_commit():
    """Get the current HEAD commit hash."""
    result = git("rev-parse", "HEAD")
    if result and result.returncode == 0:
        return result.stdout.strip()
    return None

def get_remote_commits():
    """Get commit hashes from the remote main branch."""
    result = git("fetch", GITHUB_REMOTE, "main")
    if result and result.returncode == 0:
        result2 = git("rev-parse", f"{GITHUB_REMOTE}/main")
        if result2 and result2.returncode == 0:
            return result2.stdout.strip()
    return None

def needs_update():
    """Check if the repo is behind the remote."""
    local = get_current_commit()
    remote = get_remote_commits()
    if not local or not remote:
        return False
    return local != remote

def is_safe_to_auto_apply(filepath):
    """Determine if a changed file can be auto-applied."""
    # Normalize path
    rel = Path(filepath).relative_to(REPO_PATH)
    rel_str = str(rel)
    
    # Never apply these
    for never in NEVER_APPLY:
        if rel.name.lower() == never.lower():
            log(f"SKIP (never apply): {rel_str}")
            return False
    
    # Check parent directory patterns
    parts = rel.parts
    if not parts:
        return True
    
    # App source trees can always be auto-applied
    if parts[0] in ("live", "apps") and len(parts) > 1 and parts[1] in ("clips-studio", "clips-company", "omnivoice", "colibri", "jarvis-network"):
        log(f"AUTO-APPLY (app source): {rel_str}")
        return True
    
    # server.py dynamic VAULT fix - auto-apply
    if filepath.endswith("server.py") and "VAULT" in open(filepath).read() if os.path.exists(filepath) else "":
        log(f"AUTO-APPLY (server VAULT fix): {rel_str}")
        return True
    
    # install.ps1 - auto-apply bootstrap
    if filepath.name == "install.ps1":
        log(f"AUTO-APPLY (bootstrap): {rel_str}")
        return True
    
    # Profiles - auto-apply
    if parts[0] == "live" and len(parts) > 1 and parts[1] == "profiles":
        log(f"AUTO-APPLY (profiles): {rel_str}")
        return True
    
    # Hermes config - auto-apply (but not .env)
    if parts[0] == "live" and len(parts) > 1 and parts[1] == "hermes":
        if not any(part.lower().endswith(".env") for part in parts):
            log(f"AUTO-APPLY (hermes config): {rel_str}")
            return True
    
    # Vault - auto-apply (dynamic path handles PC vs laptop)
    if parts[0] == "live" and len(parts) > 1 and parts[1] == "vault":
        log(f"AUTO-APPLY (vault): {rel_str}")
        return True
    
    log(f"REQUIRES REVIEW: {rel_str}")
    return None

def apply_file_change(filepath, source_repo_path):
    """Safely apply a changed file from the repo to the laptop location."""
    laptop_path = Path(filepath)
    repo_path = REPO_PATH / Path(filepath).relative_to(REPO_PATH)
    
    # Determine target based on file location
    if str(repo_path).startswith("live/apps/"):
        # App source - copy to Hermes apps directory or just note
        # The app trees are source; the installer handles deployment
        log(f"APP SOURCE updated: {repo_path.name} - changes reflected in installer")
        return True
    
    elif str(repo_path).startswith("live/profiles/"):
        # Profiles - copy to Hermes profiles
        target = PROFILES_DIR / repo_path.name
        try:
            if not target.exists() or not (target / "profile.yaml").exists():
                # Copy the profile
                if repo_path.is_dir():
                    subprocess.run(["xcopy", str(repo_path), str(target), "/E", "/I", "/Y"], 
                                   capture_output=True, timeout=30)
                    log(f"COPIED profile: {repo_path.name} -> {target}")
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    subprocess.run(["copy", str(repo_path), str(target)], 
                                   capture_output=True, timeout=30)
                    log(f"COPIED profile file: {repo_path.name} -> {target}")
            return True
        except Exception as e:
            log(f"FAILED to copy profile {repo_path.name}: {e}")
            return False
    
    elif str(repo_path).startswith("live/hermes/"):
        # Hermes config - copy to Hermes dir, skip .env
        target = HERMES_DIR / repo_path.relative_to(REPO_PATH.parent / "hermes")
        try:
            # Don't overwrite .env
            if repo_path.suffix.lower() == ".env":
                log(f"SKIP .env: {repo_path.name}")
                return False
            target.parent.mkdir(parents=True, exist_ok=True)
            if repo_path.is_dir():
                subprocess.run(["xcopy", str(repo_path), str(target), "/E", "/I", "/Y"], 
                               capture_output=True, timeout=30)
            else:
                subprocess.run(["copy", str(repo_path), str(target)], 
                               capture_output=True, timeout=30)
            log(f"COPIED hermes config: {repo_path.relative_to(REPO_PATH.parent / 'hermes')}")
            
            # Restart gateway after hermes config change
            restart_gateway()
            return True
        except Exception as e:
            log(f"FAILED to copy hermes config: {e}")
            return False
    
    elif str(repo_path).startswith("live/vault/"):
        # Vault - the dynamic VAULT path in server.py handles PC vs laptop
        log(f"VAULT update (server path detection handles this): {repo_path.name}")
        return True
    
    elif str(repo_path).startswith("live/dashboard/"):
        # Dashboard - copy to laptop dashboard, then restart gateway
        target = DASHBOARD_DIR / repo_path.relative_to(REPO_PATH.parent / "dashboard")
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            if repo_path.is_dir():
                subprocess.run(["xcopy", str(repo_path), str(target), "/E", "/I", "/Y"], 
                               capture_output=True, timeout=60)
            else:
                subprocess.run(["copy", str(repo_path), str(target)], 
                               capture_output=True, timeout=30)
            log(f"COPIED dashboard: {repo_path.relative_to(REPO_PATH.parent / 'dashboard')}")
            restart_gateway()
            return True
        except Exception as e:
            log(f"FAILED to copy dashboard: {e}")
            return False
    
    return True

def restart_gateway():
    """Restart the Hermes gateway to pick up config changes."""
    try:
        # Find the Hermes CLI
        cli_dirs = list(HERMES_DIR.parent.glob("*hermes*")) if HERMES_DIR.parent.is_dir() else []
        for cli_dir in cli_dirs:
            hermes_exe = cli_dir / "hermes.exe"
            if hermes_exe.exists():
                log(f"Restarting gateway: & {hermes_exe} serve --quiet")
                # Kill any existing hermes process and start new one
                subprocess.run(["taskkill", "/F", "/IM", "hermes.exe"], 
                              capture_output=True)
                time.sleep(1)
                subprocess.Popen([str(hermes_exe), "serve", "--quiet"],
                                cwd=cli_dir,
                                stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL)
                log("Gateway restarted successfully")
                return
        log("Could not find Hermes CLI to restart gateway")
    except Exception as e:
        log(f"Gateway restart error: {e}")

def main_loop():
    """Main watchdog loop - check for updates every CHECK_INTERVAL seconds."""
    log(f"Starting laptop auto-sync watchdog")
    log(f"Repo: {REPO_PATH}")
    log(f"Hermes dir: {HERMES_DIR}")
    log(f"Dashboard: {DASHBOARD_DIR}")
    log(f"Check interval: {CHECK_INTERVAL}s")
    log("=" * 60)
    
    while True:
        try:
            if not REPO_PATH.is_dir():
                log(f"Repo path not found: {REPO_PATH}")
                time.sleep(CHECK_INTERVAL)
                continue
            
            # Check for updates
            if needs_update():
                log("Updates detected from GitHub repo")
                
                # Get the list of changed files
                result = git("diff", "--name-only", f"{GITHUB_REMOTE}/main...HEAD")
                if result and result.returncode == 0:
                    changed_files = [f.strip() for f in result.stdout.strip().split("\n") if f.strip()]
                    
                    for filepath in changed_files:
                        if not filepath:
                            continue
                        if is_safe_to_auto_apply(filepath):
                            apply_file_change(filepath, REPO_PATH / filepath)
                    
                    log("Update cycle complete")
                else:
                    log("Could not determine changed files")
            else:
                log("No updates available")
                
        except Exception as e:
            log(f"Unexpected error: {e}")
        
        # Wait until next check
        time.sleep(CHECK_INTERVAL)

if __name__ == "__main__":
    main_loop()
