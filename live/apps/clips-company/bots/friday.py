"""Friday — security. Protects GideoNatrix, his work, and his computer.

Runs real defensive checks (never fabricates a clean bill of health):
  * guard   - verify the Agent Security Guard hash-chained audit trail
  * posture - Windows Defender + firewall status
  * secrets - scan company/dashboard source for hardcoded credentials
  * full    - all of the above
The Agent Security Guard plugin also runs live on Hermes hooks (prompt-injection
shield). Friday reports its findings and saves a dated report to the vault Security folder.
"""
from __future__ import annotations
import argparse, json, os, re, subprocess, sys
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config
from core.state import StateStore

SEC_DIR = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Security")
HOME = Path(os.environ.get("LOCALAPPDATA",""))/"hermes"
GUARD_DIR = HOME/"plugins"/"agent-security-guard-plugin"
ROOTS = [Path("C:/Users/GideoNatrix/clips-company"), Path("C:/Users/GideoNatrix/jarvis-network")]

def guard_audit():
    if not GUARD_DIR.exists():
        return {"installed": False}
    try:
        r = subprocess.run([sys.executable,"-m","agent_security_guard","audit","--verify"],
                           cwd=GUARD_DIR, capture_output=True, text=True, timeout=90)
        return {"installed": True, "returncode": r.returncode, "tail": (r.stdout or r.stderr)[-500:]}
    except Exception as e:
        return {"installed": True, "error": str(e)[:200]}

def system_posture():
    ps = ("Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntispywareEnabled | ConvertTo-Json -Compress; "
          "Get-NetFirewallProfile | Select-Object Name,Enabled | ConvertTo-Json -Compress")
    try:
        r = subprocess.run(["powershell.exe","-NoProfile","-Command",ps], capture_output=True, text=True, timeout=90,
                           creationflags=0x08000000)  # CREATE_NO_WINDOW — no console flash from pythonw
        return {"raw": (r.stdout or "").strip()[:900], "error": (r.stderr or "")[:200]}
    except Exception as e:
        return {"error": str(e)[:200]}

def secrets_scan():
    pat = re.compile(r"(AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY)")
    hits = []
    for root in ROOTS:
        for p in root.rglob("*.py"):
            try: txt = p.read_text(encoding="utf-8", errors="ignore")
            except Exception: continue
            if pat.search(txt): hits.append(str(p))
    return {"possible_hardcoded_secrets": hits, "clean": not hits}

def run_security(payload, store, task_id):
    kind = payload.get("type","full")
    report = {"ts": datetime.now().isoformat(timespec="seconds"), "kind": kind}
    if kind in ("guard","audit","full"): report["guard_audit"] = guard_audit()
    if kind in ("posture","full"): report["system_posture"] = system_posture()
    if kind in ("secrets","full"): report["secrets_scan"] = secrets_scan()
    SEC_DIR.mkdir(parents=True, exist_ok=True)
    fp = SEC_DIR / ("friday_report_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".json")
    fp.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    report["saved"] = str(fp)
    store.complete_task(task_id, report)
    print(f"[friday] security check '{kind}' done -> {fp}", flush=True)
    return report

def main(argv=None):
    p = argparse.ArgumentParser(prog="friday", description="Security bot")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--dispatch", metavar="JSON")
    p.add_argument("--task-id", type=int, default=None)
    args = p.parse_args(argv)
    config = load_config(Path(args.config))
    store = StateStore(Path(config["company"]["db"]))
    if args.dispatch:
        payload = json.loads(args.dispatch)
        task_id = args.task_id or store.add_task(bot="friday", kind="security_job", payload=payload)
        run_security(payload, store, task_id); return 0
    print("[friday] nothing to do (use --dispatch). Ready for guard/posture/secrets checks.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
