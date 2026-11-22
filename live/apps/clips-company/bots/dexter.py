"""Dexter — the developer (web / app / game).

Two modes:
  * plan  (default, legacy): draft a build plan + starter code via a one-shot gateway
          LLM call and save it to the vault Development folder.
  * build (mode="build"): EXECUTE a real multi-step build. Fast-submit spawns a
          detached worker that drives a persistent gateway-agent session (a full
          Hermes with terminal / execute_code / browser / REA / blender / meshy
          tools) to actually DO the work, then writes the real result back to the
          shared queue. The orchestrator is never blocked (same crash-proof
          fast-submit / slow-finalize split Eddy uses). Never fabricates a finished
          app — it reports exactly what the agent produced.
"""
from __future__ import annotations
import argparse, json, os, subprocess, sys
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config
from core.state import StateStore
from core.gateway import gateway_chat, gateway_build

DEV_DIR = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Development")
HERE = Path(__file__).resolve().parent


def _outdir(name: str) -> Path:
    d = DEV_DIR / ((name or "project").replace(" ", "_")[:40] or "project")
    d.mkdir(parents=True, exist_ok=True)
    return d


# ---- plan mode (legacy) ----------------------------------------------------
def run_dev(payload, store, task_id):
    kind = payload.get("type", "web"); brief = payload.get("brief", ""); name = payload.get("name") or kind
    prompt = ("You are Dexter, a senior full-stack + game developer. Produce a concrete build plan and "
              "starter code for this " + kind + " project. Be specific and real (file tree, key files, "
              "run steps). Project: " + name + ". Brief: " + brief)
    artifact = gateway_chat(prompt, title="dexter build")
    fp = _outdir(name) / ("build_plan_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".md")
    fp.write_text("# " + name + " (" + kind + ")\n\n" + artifact, encoding="utf-8")
    result = {"task_id": task_id, "type": kind, "name": name, "saved": str(fp), "status": "done",
              "note": "design + starter code drafted; hand to claude-code/codex to build fully"}
    store.complete_task(task_id, result)
    print(f"[dexter] {kind} build plan for '{name}' saved -> {fp}", flush=True)
    return result


# ---- build mode (real execution) ------------------------------------------
BUILD_HEADER = (
    "You are Dexter, the developer bot of the cul-de-sac crew. You are a full Hermes agent "
    "with real tools: terminal, execute_code, browser, the REA reverse-engineering plugin "
    "(reach it via tool_search / tool_describe / tool_call), blender and meshy. DO the work "
    "described below — do not just write a plan. Rules: never fabricate results, file contents, "
    "or output; verify every claim with real tool output; save deliverables to the exact paths "
    "given; keep changes scoped to what is asked. When done, end with a concise report: what you "
    "actually did, files created/changed (absolute paths), how you verified it, and what remains.\n\n"
    "=== BUILD BRIEF ===\n"
)


def run_build(payload, store, task_id):
    """Fast-submit: spawn a detached worker and return immediately. The task stays
    'processing' until the worker completes/fails it. Orchestrator never blocks."""
    name = payload.get("name") or "build"
    outdir = _outdir(name)
    log = outdir / f"worker_{task_id}.log"
    cmd = [sys.executable, str(HERE / "dexter.py"), "--build-worker", str(task_id),
           "--config", str(payload.get("_config", "config.yaml"))]
    flags = 0
    if os.name == "nt":
        flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NO_WINDOW
    with open(log, "ab") as lf:
        proc = subprocess.Popen(cmd, stdout=lf, stderr=lf, stdin=subprocess.DEVNULL,
                                close_fds=True, creationflags=flags, cwd=str(HERE.parent))
    try:
        import psutil
        ctime = psutil.Process(proc.pid).create_time()
    except Exception:
        ctime = None
    store.set_state(f"dexter.worker.{task_id}", json.dumps(
        {"pid": proc.pid, "create_time": ctime, "task_id": task_id,
         "started": datetime.now().isoformat(), "log": str(log)}))
    print(f"[dexter] build '{name}' submitted -> worker pid={proc.pid} log={log}", flush=True)
    return {"task_id": task_id, "status": "submitted", "worker_pid": proc.pid, "log": str(log)}


def build_worker(task_id: int, config_path: str):
    """Detached long-running worker: drive the gateway agent to execute the build."""
    config = load_config(Path(config_path))
    store = StateStore(Path(config["company"]["db"]))
    row = store.conn.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
    if row is None:
        print(f"[dexter-worker] task {task_id} not found", flush=True); return 1
    payload = json.loads(row["payload"])
    name = payload.get("name") or "build"
    outdir = _outdir(name)
    status_fp = outdir / f"worker_status_{task_id}.json"

    def _status(state, **kw):
        d = {"task_id": task_id, "state": state, "updated": datetime.now().isoformat(), **kw}
        try:
            status_fp.write_text(json.dumps(d, indent=2), encoding="utf-8")
        except Exception:
            pass

    _status("running", pid=os.getpid())
    prompt = BUILD_HEADER + payload.get("brief", "")
    try:
        reply, sid = gateway_build(prompt, title=f"dexter build: {name}",
                                   timeout=int(payload.get("timeout_s", 3600)))
        fp = outdir / ("build_report_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".md")
        fp.write_text("# " + name + " — build report\n\n" + reply, encoding="utf-8")
        result = {"task_id": task_id, "name": name, "status": "done", "saved": str(fp),
                  "gateway_session": sid, "summary": reply[:800]}
        store.complete_task(task_id, result)
        _status("done", saved=str(fp), session=sid)
        store.set_state(f"dexter.worker.{task_id}", "")
        print(f"[dexter-worker] build '{name}' done -> {fp} (session {sid})", flush=True)
        return 0
    except Exception as e:
        store.fail_task(task_id, f"build worker error: {e}")
        _status("failed", error=str(e))
        store.set_state(f"dexter.worker.{task_id}", "")
        print(f"[dexter-worker] build '{name}' FAILED: {e}", flush=True)
        return 1


def main(argv=None):
    p = argparse.ArgumentParser(prog="dexter", description="Developer bot (web/app/game)")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--dispatch", metavar="JSON")
    p.add_argument("--task-id", type=int, default=None)
    p.add_argument("--build-worker", type=int, default=None, metavar="TASK_ID")
    args = p.parse_args(argv)

    if args.build_worker is not None:
        return build_worker(args.build_worker, args.config)

    config = load_config(Path(args.config))
    store = StateStore(Path(config["company"]["db"]))
    if args.dispatch:
        payload = json.loads(args.dispatch)
        payload["_config"] = args.config
        task_id = args.task_id or store.add_task(bot="dexter", kind="dev_job", payload=payload)
        if payload.get("mode") == "build":
            run_build(payload, store, task_id)
        else:
            run_dev(payload, store, task_id)
        return 0
    print("[dexter] nothing to do (use --dispatch). Ready for web/app/game briefs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
