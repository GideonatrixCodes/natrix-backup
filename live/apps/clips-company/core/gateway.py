"""Gateway LLM helper for the company bots (Didi / Dexter / Jimmy / Friday).

Calls the Hermes gateway API server (127.0.0.1:8642). The Bearer key is read from
$HERMES_HOME/.env (API_SERVER_KEY) and never printed or returned to callers' logs.
"""
from __future__ import annotations
import json, os, re, urllib.request
from pathlib import Path

HERMES_HOME = Path(os.environ.get("HERMES_HOME", Path(os.environ.get("LOCALAPPDATA",""))/"hermes"))
API = "http://127.0.0.1:8642"

def _key() -> str:
    try:
        for line in (HERMES_HOME/".env").read_text(encoding="utf-8").splitlines():
            if line.startswith("API_SERVER_KEY="):
                return line.split("=",1)[1].strip()
    except Exception:
        pass
    return os.environ.get("API_SERVER_KEY","")

def _japi(method, path, body=None, timeout=240):
    req = urllib.request.Request(API+path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization":"Bearer "+_key(),"Content-Type":"application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)

def gateway_chat(prompt: str, title: str = "bot task", attempts: int = 3) -> str:
    import time as _t
    last = None
    for i in range(attempts):
        sid = None
        try:
            s = _japi("POST","/api/sessions",{"title":title})
            sid = (s.get("session") or {}).get("id")
            c = _japi("POST","/api/sessions/%s/chat"%sid,{"message":prompt})
            reply = ((c.get("message") or {}).get("content")) or ""
            try: _japi("DELETE","/api/sessions/%s"%sid)
            except Exception: pass
            if reply.strip():
                return reply
            last = "empty reply"
        except Exception as e:
            last = e
            if sid:
                try: _japi("DELETE","/api/sessions/%s"%sid)
                except Exception: pass
        _t.sleep(3*(i+1))  # gateway can be transiently busy (400) mid-turn; back off + retry
    raise RuntimeError("gateway_chat failed after %d attempts: %s" % (attempts, last))

def extract_json(reply: str, fallback: dict) -> dict:
    m = re.search(r"\{.*\}", reply, re.S)
    try:
        return json.loads(m.group(0)) if m else fallback
    except Exception:
        return fallback


def gateway_build(prompt: str, title: str = "dexter build", timeout: int = 3600, attempts: int = 3):
    """Run a REAL multi-step build through the gateway agent (a full Hermes with
    terminal/execute_code/browser/REA/blender/meshy tools). Unlike gateway_chat this
    keeps the session alive (so the work persists and is resumable) and allows a long
    timeout. Returns (reply, session_id). The caller runs this in a detached worker so
    the orchestrator is never blocked. Never fabricates — returns the agent's real reply.
    Session creation can 400 transiently while another turn is live: retry with backoff,
    never treat one 400 as permanent."""
    import time as _t
    last = None
    for i in range(attempts):
        sid = None
        try:
            s = _japi("POST", "/api/sessions", {"title": title})
            sid = (s.get("session") or {}).get("id")
            if not sid:
                raise RuntimeError("gateway did not return a session id: %r" % s)
            c = _japi("POST", "/api/sessions/%s/chat" % sid, {"message": prompt}, timeout=timeout)
            reply = ((c.get("message") or {}).get("content")) or c.get("final_response") or ""
            if reply.strip():
                return reply, sid
            last = "empty reply"
        except Exception as e:
            last = e
            # keep the session on chat failure so partial work persists; only drop
            # sessions that never got a chat started (creation-stage failures)
            if sid and "400" in str(e):
                pass
        _t.sleep(5 * (i + 1))
    raise RuntimeError("gateway_build failed after %d attempts: %s" % (attempts, last))
