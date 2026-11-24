"""Jarvis Network — live neural-hub dashboard of real integrations.

Serves the dashboard at / and a truthful /state: each node's active flag comes
from a real check (local service health, running bots, Hermes core capabilities).
Unconnected services are reported inactive ("available to link"), never faked.

Run:  python server.py   (port 8768)
"""
from __future__ import annotations
import json, os, re, sqlite3, subprocess, time, urllib.request, urllib.parse
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
HTML = HERE / "app.html"
OJS = HERE / "obsidian.js"
CLIPS_DB = Path("C:/Users/GideoNatrix/clips-company/data/company.db")
COMPANY_ROOT = Path("C:/Users/GideoNatrix/clips-company")
import sys
import revenue_connectors as REVENUE_CONNECTORS
if str(COMPANY_ROOT) not in sys.path:
    sys.path.insert(0, str(COMPANY_ROOT))
from core import team_memory as TEAM_MEMORY
from core.predictive import analyze_database as analyze_predictive_health
from core.project_execution import register_approved_project, execution_overview
from core.project_completion import completion_overview, review_requirement
from core.project_qa import run_static_qa, qa_overview, create_repair_task
from core.project_test_runner import test_profiles_overview, save_test_profile, run_project_tests, create_test_repair_task, set_project_test_baseline
from core.project_change_intelligence import change_intelligence_overview, capture_project_changes
from core.project_change_review import change_review_overview, decide_change_recommendation
from core.project_health import project_health_overview
from core.project_workflow import workflow_overview
from core.specialist_accountability import accountability_overview
from core.integration_reliability import reliability_overview
from core.project_pilot_readiness import assess_project_pilot_readiness, review_signature
from core.team_intelligence import recommend_team as recommend_team_composition, analyze_project_combinations
from scripts import intent_router as INTENT_ROUTER_MODULE
INTENT_ROUTER = COMPANY_ROOT / "scripts" / "intent_router.py"
NATRIX_BOT = COMPANY_ROOT / "bots" / "natrix.py"

# Static files: confinement + content-type mapping. Files may live in
# subdirectories (e.g. starnet-office/), but MUST resolve inside HERE,
# so a path like /starnet-office/roster.json still works while ../ escapes.
STATIC_TYPES = {
    ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf",
    ".js": "application/javascript", ".json": "application/json",
    ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".css": "text/css; charset=utf-8",
}


def _normalize_pilot_spec(raw, objective):
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise ValueError("Project pilot details must be an object.")
    name = str(raw.get("project_name") or "").strip()
    deliverables = raw.get("deliverables") or []
    criteria = raw.get("acceptance_criteria") or []
    if not name or len(name) > 120:
        raise ValueError("Project name is required (maximum 120 characters).")
    if not isinstance(deliverables, list) or not 1 <= len(deliverables) <= 20:
        raise ValueError("Add between 1 and 20 concrete deliverables.")
    if not isinstance(criteria, list) or not 1 <= len(criteria) <= 20:
        raise ValueError("Add between 1 and 20 measurable acceptance criteria.")
    clean_deliverables = [str(x).strip()[:300] for x in deliverables if str(x).strip()]
    clean_criteria = [str(x).strip()[:400] for x in criteria if str(x).strip()]
    if not clean_deliverables or not clean_criteria:
        raise ValueError("Deliverables and acceptance criteria cannot be blank.")
    if sum(map(len, clean_deliverables)) + sum(map(len, clean_criteria)) > 2400:
        raise ValueError("The combined deliverables and acceptance criteria are too long (maximum 2400 characters).")
    return {"project_name": name, "objective": str(objective or "").strip()[:6000],
            "deliverables": clean_deliverables, "acceptance_criteria": clean_criteria}


def _pilot_planning_brief(objective, spec):
    if not spec:
        return str(objective or "").strip()
    suffix = ("\n\nPROJECT PILOT: " + spec["project_name"] +
              "\nDELIVERABLES:\n" + "\n".join("- " + x for x in spec["deliverables"]) +
              "\nACCEPTANCE CRITERIA (must be addressed and reported):\n" +
              "\n".join("- " + x for x in spec["acceptance_criteria"]))
    budget = max(0, 6000 - len(suffix))
    return str(objective or "").strip()[:budget].rstrip() + suffix


def _http_ok(url: str):
    try:
        with urllib.request.urlopen(url, timeout=3) as r:
            return r.status == 200
    except Exception:
        return False


def _clips_counts():
    pending = running = clips = busy_bots = 0
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        pending = conn.execute("SELECT COUNT(*) FROM tasks WHERE status='pending'").fetchone()[0]
        # Ignore abandoned processing rows after 60s; both Python ISO timestamps
        # and SQLite datetime strings are parsed by julianday().
        running = conn.execute(
            "SELECT COUNT(*) FROM tasks WHERE status='processing' "
            "AND julianday(updated_at) >= julianday('now','-60 seconds')"
        ).fetchone()[0]
        busy_bots = conn.execute(
            "SELECT COUNT(DISTINCT bot) FROM tasks WHERE status='processing' "
            "AND julianday(updated_at) >= julianday('now','-60 seconds')"
        ).fetchone()[0]
        conn.close()
    except Exception:
        pass
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/jobs", timeout=3) as r:
            jobs = json.load(r)
        clips = sum(1 for j in jobs if j.get("status") == "running")
    except Exception:
        pass
    return pending, running, clips, busy_bots


# A Hermes/dashboard session counts as "running" if it had activity within this
# window (last_active epoch seconds). Hidden, cron and internal-child sessions
# are ignored — they are not user-visible work.
WORK_WINDOW_S = 120


def _active_sessions(window_s=None):
    window_s = WORK_WINDOW_S if window_s is None else window_s
    out = []
    try:
        r = _japi("GET", "/api/sessions?limit=50", timeout=8)
        now = time.time()
        for x in r.get("data", []):
            if x.get("hidden") or x.get("is_internal_child") or x.get("source") == "cron":
                continue
            la = float(x.get("last_active") or 0)
            if la and (now - la) <= window_s:
                out.append({"id": x.get("id"), "title": x.get("title") or "(untitled)",
                            "source": x.get("source"), "last_active": la,
                            "age_s": round(now - la, 1)})
        out.sort(key=lambda s: s["last_active"], reverse=True)
    except Exception:
        pass
    return out


def work_mode():
    """Company-wide work state for the dashboard: bots running, engine jobs in
    flight, or live Hermes/dashboard sessions. This is what drives WORK MODE."""
    pending, running, _, busy_bots = _clips_counts()
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/jobs", timeout=3) as r:
            jobs = json.load(r)
    except Exception:
        jobs = []
    engine_active = [j for j in jobs if j.get("status") in ("queued", "running")]
    sessions = _active_sessions()
    reasons = []
    if running:
        reasons.append(f"{running} bot task(s) running")
    if pending:
        reasons.append(f"{pending} task(s) queued")
    for j in engine_active:
        reasons.append(f"engine job {j.get('id')} {j.get('status')}")
    if sessions:
        reasons.append(f"{len(sessions)} session(s) active")
    active = bool(running or engine_active or sessions or pending)
    return {
        "active": active,
        "label": "WORK MODE" if active else "STANDBY",
        "reasons": reasons,
        "bots_running": running,
        "busy_bots": busy_bots,
        "tasks_pending": pending,
        "engine_jobs": [{"id": j.get("id"), "status": j.get("status"),
                         "video_id": j.get("video_id", "")} for j in engine_active],
        "sessions": sessions,
        "window_s": WORK_WINDOW_S,
        "ts": datetime.now().isoformat(timespec="seconds"),
    }


# id, label, icon, kind.  kind: service=health-check, core=Hermes capability,
# link=third-party integration (inactive until the user connects it).
NODES = [
    ("voice",     "Voice",        "wave",    "service", "http://127.0.0.1:8767/health"),
    ("clips",     "Clips Engine", "film",    "service", "http://127.0.0.1:8765/health"),
    ("dashboard", "Dashboard",    "grid",    "service", "http://127.0.0.1:8766/"),
    ("bots",      "Bots",         "bot",     "bots",    None),
    ("memory",    "Memory",       "brain",   "core",    None),
    ("chat",      "Chat",         "chat",    "core",    None),
    ("web",       "Web",          "globe",   "core",    None),
    ("browser",   "Browser",      "browser", "core",    None),
    ("desktop",   "Desktop",      "monitor", "core",    None),
    ("files",     "Files",        "folder",  "core",    None),
    ("skills",    "Skills",       "spark",   "core",    None),
    ("cron",      "Cron",         "clock",   "core",    None),
    ("notion",     "Notion",      "n",       "link",    "notion"),
    ("canva",      "Canva",       "cam",     "link",    "canva_mcp"),
    ("higgsfield", "Higgsfield",  "spark",   "link",    "higgsfield_mcp"),
    ("slack",      "Slack",       "chat",    "link",    "slack"),
    ("linear",     "Linear",      "grid",    "link",    "linear"),
    ("discord",    "Discord",     "bot",     "link",    "discordbot"),
    ("jira",       "Jira",        "doc",     "link",    "jira"),
    ("airtable",   "Airtable",    "sheet",   "link",    "airtable"),
    ("confluence", "Confluence",  "doc",     "link",    "confluence"),
    ("todoist",    "Todoist",     "clock",   "link",    "todoist_mcp"),
]


def _hermes_cfg():
    try:
        import yaml
        return yaml.safe_load((HERMES_HOME / "config.yaml").read_text(encoding="utf-8")) or {}
    except Exception:
        return {}


_CAP_LABEL = {"rea": "REA", "blender": "Blender", "meshy": "Meshy"}


def capability_nodes():
    """Auto-discover enabled plugins + configured MCP servers so new ones appear on their own."""
    cfg = _hermes_cfg()
    out = []
    for name in (cfg.get("plugins") or {}).get("enabled") or []:
        out.append({"id": "plug:" + name, "label": _CAP_LABEL.get(name, name.replace("-", " ").title()),
                    "icon": "spark", "active": True, "badge": None, "kind": "plugin"})
    for name, mc in (cfg.get("mcp_servers") or {}).items():
        if not (mc or {}).get("enabled", False):
            continue  # connected-only: hide disabled MCPs (e.g. dropbox)
        out.append({"id": "mcp:" + name, "label": _CAP_LABEL.get(name, name.replace("-", " ").title()),
                    "icon": "grid", "active": True, "badge": None, "kind": "mcp"})
    if _gdrive_connected():
        out.append({"id": "gdrive", "label": "Google Drive", "icon": "folder",
                    "active": True, "badge": None, "kind": "drive"})
    return out


def _gdrive_connected():
    try:
        conf = Path.home() / "AppData" / "Roaming" / "rclone" / "rclone.conf"
        txt = conf.read_text(encoding="utf-8")
        return "[gdrive]" in txt and "refresh_token" in txt
    except Exception:
        return False


def snapshot():
    pending, running, _, busy_bots = _clips_counts()
    try:
        conn = json.loads((HERE / "connections.json").read_text(encoding="utf-8"))
    except Exception:
        conn = {}
    out = []
    for nid, label, icon, kind, url in NODES:
        badge = None
        if kind == "service":
            active = _http_ok(url)
        elif kind == "bots":
            active = (pending + running) > 0 or _http_ok("http://127.0.0.1:8766/")
            badge = busy_bots if busy_bots else None
        elif kind == "core":
            active = True
        else:  # link — only show connectors that are actually connected
            active = bool(conn.get(url, False))
            if not active:
                continue
        out.append({"id": nid, "label": label, "icon": icon,
                    "active": active, "badge": badge,
                    "kind": kind})
    out.extend(capability_nodes())
    active_n = sum(1 for n in out if n["active"])
    return {"ts": datetime.now().isoformat(timespec="seconds"),
            "active": active_n, "total": len(out), "nodes": out}


VAULT = Path("D:/mysecondbrain_gideonatrix/mysecondbrain")


def obsidian_graph():
    """Real vault structure: folder hubs + note stars + wikilinks."""
    import re
    nodes, edges = {}, []
    note_by_name = {}

    def add(nid, label, ntype, group, size, lvl, cat):
        if nid not in nodes:
            nodes[nid] = {"id": nid, "label": label, "type": ntype,
                          "group": group, "size": size, "lvl": lvl, "cat": cat}

    if VAULT.exists():
        for p in sorted(VAULT.rglob("*")):
            rel = p.relative_to(VAULT).as_posix()
            parts = rel.split("/")
            group = parts[1] if (parts[0] == "skills" and len(parts) > 1) else parts[0]
            lvl = len(parts)
            cat = parts[0]
            if p.is_dir():
                if any(p.rglob("*.md")):
                    add("d:" + rel, p.name, "folder", group, 10, lvl, cat)
                    parent = p.parent
                    if parent != VAULT:
                        edges.append({"s": "d:" + parent.relative_to(VAULT).as_posix(),
                                      "t": "d:" + rel})
                    else:
                        edges.append({"s": "root", "t": "d:" + rel})
            elif p.suffix == ".md":
                nid = "n:" + rel
                add(nid, p.stem, "note", group, 4, lvl, cat)
                note_by_name[p.stem.lower()] = nid
                parent = p.parent
                pid = "root" if parent == VAULT else "d:" + parent.relative_to(VAULT).as_posix()
                edges.append({"s": pid, "t": nid})
        add("root", VAULT.name, "folder", "root", 14, 0, "root")
        # wikilinks
        wl = re.compile(r"\[\[([^\]|#]+)")
        for p in VAULT.rglob("*.md"):
            try:
                txt = p.read_text(encoding="utf-8", errors="ignore")
            except Exception:
                continue
            src = "n:" + p.relative_to(VAULT).as_posix()
            for m in wl.finditer(txt):
                tgt = note_by_name.get(m.group(1).strip().lower())
                if tgt and tgt != src:
                    edges.append({"s": src, "t": tgt, "wiki": True})
    # ---- Main Brain (Hermes home) knowledge files merged into the second brain ----
    HH = HERMES_HOME
    if HH.exists():
        add("d:hermes", "Main Brain", "folder", "hermes", 12, 1, "hermes")
        edges.append({"s": "root", "t": "d:hermes"})

        def hadd(rel, label, ntype, size, parent_id):
            nid = ("n:" if ntype == "note" else "d:") + "hermes/" + rel
            add(nid, label, ntype, "hermes", size, 2, "hermes")
            edges.append({"s": parent_id, "t": nid})
            return nid

        for fn in ["SOUL.md", "config.yaml", "AGENTS.md"]:
            fp = HH / fn
            if fp.exists():
                hadd(fn, fp.stem, "note", 5, "d:hermes")
        mem = HH / "memories"
        if mem.exists():
            mid = hadd("memories", "Memories", "folder", 9, "d:hermes")
            for fp in sorted(mem.glob("*.md")):
                hadd("memories/" + fp.name, fp.stem, "note", 4, mid)
        pl = HH / "plugins"
        if pl.exists():
            pid = hadd("plugins", "Plugins", "folder", 9, "d:hermes")
            for d in sorted(pl.iterdir()):
                if d.is_dir():
                    did = hadd("plugins/" + d.name, d.name, "folder", 8, pid)
                    for fp in sorted(d.glob("*.md"))[:6]:
                        hadd("plugins/" + d.name + "/" + fp.name, fp.stem, "note", 3, did)
                    for fp in sorted(d.glob("*.yaml"))[:2]:
                        hadd("plugins/" + d.name + "/" + fp.name, fp.stem, "note", 3, did)
        cj = HH / "cron" / "jobs.json"
        if cj.exists():
            hadd("cron/jobs.json", "Cron Jobs", "note", 4, "d:hermes")
    return {"nodes": list(nodes.values()), "edges": edges}


def _crew_from_config():
    """Single source of truth: the crew lives in clips-company/config.yaml.
    Add a bot there (capabilities block + bots/<name>.py) and it appears in the
    Agents Office AND gets dispatched by Natrix automatically — no code edits."""
    import yaml
    cfg = yaml.safe_load(Path("C:/Users/GideoNatrix/clips-company/config.yaml").read_text(encoding="utf-8"))
    crew = []
    for name, block in cfg.items():
        if name in ("company", "clips_studio") or not isinstance(block, dict):
            continue
        if "capabilities" not in block:
            continue
        crew.append({"name": name, "role": block.get("role", name.title()),
                     "emoji": block.get("emoji", "🤖"),
                     "capabilities": block.get("capabilities", {})})
    crew.sort(key=lambda b: b["name"] == "natrix")  # orchestrator last
    return crew

# ---------------------------------------------------------------- office bots
# A "Hermes bot" is anything that carries a SOUL.md: clips-company config entries
# (dispatched by Natrix) AND Hermes profiles/<name>/SOUL.md. Either way it shows up
# in the Agents Office with its own workstation — no code edit, no manual seat map.
STARNET_OFFICE = Path("C:/Users/GideoNatrix/jarvis-network/starnet-office")
_SOUL_ROLE_CACHE = {}

def _soul_role(name, soul_path):
    key = str(soul_path)
    if key in _SOUL_ROLE_CACHE:
        return _SOUL_ROLE_CACHE[key]
    role = name.replace("-", " ").replace("_", " ").title()
    try:
        for line in soul_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s.startswith("#"):
                role = s.lstrip("#").strip()[:60] or role
                break
    except Exception:
        pass
    _SOUL_ROLE_CACHE[key] = role
    return role

def _soul_crew():
    prof = HERMES_HOME / "profiles"
    out = []
    for p in sorted(prof.glob("*/SOUL.md")) if prof.exists() else []:
        out.append({"name": p.parent.name, "role": _soul_role(p.parent.name, p),
                    "emoji": "🤖", "capabilities": {}, "source": "soul"})
    return out

def _crew_all():
    crew = _crew_from_config()
    have = {b["name"] for b in crew}
    for b in _soul_crew():
        if b["name"] not in have:
            crew.append(b)
            have.add(b["name"])
    return crew

def _workstation_props():
    lv = json.loads((STARNET_OFFICE / "level.json").read_text(encoding="utf-8"))
    pc = json.loads((STARNET_OFFICE / "props.json").read_text(encoding="utf-8")).get("props", {})
    ws = []
    for p in lv.get("props", []):
        d = pc.get(p.get("t")) or {}
        if d.get("seat") and d.get("cat") == "workstation" and not d.get("sit"):
            ws.append({"t": p["t"], "x": p["x"], "y": p["y"],
                       "w": max(1, p.get("w", d.get("w", 1))),
                       "h": max(1, p.get("h", d.get("h", 1)))})
    return lv, ws

def _desk_map():
    try:
        return json.loads((STARNET_OFFICE / "bot-desks.json").read_text(encoding="utf-8"))
    except Exception:
        return {}

def _save_desks(d):
    f = STARNET_OFFICE / "bot-desks.json"
    tmp = f.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(d, indent=1), encoding="utf-8")
    tmp.replace(f)

def _free_desk_spot(lv):
    """A 2x1 patch inside a room rect, clear of every prop footprint."""
    rooms = [r for r in lv.get("rooms", {}).values() if r.get("rects")]
    occ = set()
    for p in lv.get("props", []):
        for dx in range(max(1, p.get("w", 1))):
            for dy in range(max(1, p.get("h", 1))):
                occ.add((p["x"] + dx, p["y"] + dy))
    for r in sorted(rooms, key=lambda r: (r.get("id") or "")):
        for rect in r["rects"]:
            x1, y1, x2, y2 = rect["x1"], rect["y1"], rect["x2"], rect["y2"]
            for y in range(int(y1), int(y2)):
                for x in range(int(x1), int(x2) - 1):
                    if (x, y) in occ or (x + 1, y) in occ:
                        continue
                    return (x, y)
    return None

def ensure_desks(bots):
    """Idempotent: every bot gets a desk. Free workstations first; when the office
    is full, append one more desk prop to level.json on a free 2x1 room patch."""
    lv, ws = _workstation_props()
    desks = _desk_map()
    changed = False

    def ref(w):
        return f'{w["t"]}@{w["x"]},{w["y"]}'

    taken = set()
    refs = {f'{p.get("t")}@{p.get("x")},{p.get("y")}' for p in lv.get("props", [])}
    workstation_refs = {ref(w) for w in ws}
    for name, e in desks.items():
        if name.startswith("_") or not isinstance(e, dict):
            continue
        work_ref = e.get("work")
        # A chair/stool is a valid seat, but it is not a workstation. Only reserve
        # actual workstation props here; legacy entries may use seat for both.
        if work_ref not in workstation_refs and e.get("seat") in workstation_refs:
            work_ref = e.get("seat")
        if work_ref in workstation_refs:
            taken.add(work_ref)
    for b in bots:
        name = b["name"]
        e = desks.get(name)
        if isinstance(e, dict):
            work_ref = e.get("work")
            if work_ref not in workstation_refs and e.get("seat") in workstation_refs:
                work_ref = e.get("seat")
            if work_ref in workstation_refs:
                continue
        free = [w for w in ws if ref(w) not in taken]
        app = e.get("app") if isinstance(e, dict) else None
        seat_ref = e.get("seat") if isinstance(e, dict) and e.get("seat") in refs else None
        if free:
            w = free[0]
            desks[name] = {"seat": seat_ref or ref(w), "work": ref(w), "app": app}
            taken.add(ref(w))
            changed = True
            continue
        spot = _free_desk_spot(lv)
        if not spot:
            continue
        nid = "p%d" % len(lv.get("props", []))
        lv.setdefault("props", []).append({"_id": nid, "t": "desk", "x": spot[0], "y": spot[1],
                                           "w": 2, "h": 1, "room": None})
        (STARNET_OFFICE / "level.json").write_text(json.dumps(lv, indent=1), encoding="utf-8")
        ws.append({"t": "desk", "x": spot[0], "y": spot[1], "w": 2, "h": 1})
        new_ref = f'desk@{spot[0]},{spot[1]}'
        desks[name] = {"seat": seat_ref or new_ref, "work": new_ref, "app": app}
        taken.add(new_ref)          # never hand the same new desk out twice
        changed = True
    if changed:
        _save_desks(desks)
    return desks

# ------------------------------------------------------------- apps/abilities
_APPS = [
    {"id": "clips", "label": "Clips Studio", "icon": "🎬"},
    {"id": "brain", "label": "Second Brain", "icon": "🧠"},
    {"id": "ed", "label": "Natrix", "icon": "🤖"},
    {"id": "analytics", "label": "Analytics", "icon": "📊"},
    {"id": "bots", "label": "Office", "icon": "🏛"},
    {"id": "barehands", "label": "Barehands Board", "icon": "🖐"},
]
_ABILITY_META = {
    "blender:blender": ("Blender 3D", "🟠"), "meshy:meshy-3d": ("Meshy 3D", "🧊"),
    "rea:crash-triage": ("REA · Crash", "🧨"), "rea:reverse-engineer-anything": ("REA · RE", "🔬"),
    "agent-security-guard": ("Security Guard", "🛡"), "github": ("GitHub", "🐙"),
    "youtube-content": ("YouTube", "▶️"), "obsidian": ("Obsidian", "🪨"),
    "humanizer": ("Humanizer", "✍️"), "claude-design": ("Claude Design", "🎨"),
    "manim-video": ("Manim", "🎞"), "ascii-video": ("ASCII Video", "📺"),
    "p5js": ("p5.js", "🌸"), "spotify": ("Spotify", "🎧"),
}

def _ability_label(k):
    return k.replace("-", " ").replace("_", " ").title()

def bot_abilities(bot):
    caps = bot.get("capabilities") or {}
    out = []
    for group, key in (("Skill", "skills"), ("Tool", "tools"), ("Plugin", "plugins"),
                       ("Connector", "connectors"), ("Access", "access")):
        for k in caps.get(key) or []:
            if not isinstance(k, str):
                continue
            label, icon = _ABILITY_META.get(k, (_ability_label(k), "🧩"))
            out.append({"id": key[:-1] + ":" + k, "label": label, "icon": icon, "group": group})
    return out

def market_catalog():
    """The placeable market: workflow + capability props (INBOX/OUTBOX/BAY/belts,
    WORKBENCH, DISH, SERVER CART, INTEL CAB, STUDIO media studio). Served straight
    from props.json so the picker and the market never drift apart."""
    pc = json.loads((STARNET_OFFICE / "props.json").read_text(encoding="utf-8")).get("props", {})
    out = []
    for k, v in pc.items():
        if not v.get("market"):
            continue
        out.append({"id": k, "label": v.get("label", k), "cat": v.get("cat"), "tier": v.get("tier"),
                    "w": v.get("w"), "h": v.get("h"),
                    "blocks": bool(v.get("blocks")) and not v.get("flat"),
                    "desc": v.get("desc"), "grants": v.get("grants") or [], "png": v.get("png")})
    order = {"workstation": 0, "workflow": 1, "capability": 2}
    out.sort(key=lambda e: (order.get(e["cat"], 9), e["label"]))
    return out

def abilities_registry():
    desks = _desk_map()
    bots = {}
    for b in _crew_all():
        name = b["name"]
        bots[name] = {"role": b.get("role"), "emoji": b.get("emoji", "🤖"),
                      "app": (desks.get(name) or {}).get("app"),
                      "abilities": bot_abilities(b)}
    return {"apps": _APPS, "bots": bots, "market": market_catalog()}



def _task_brief(pay):
    if not isinstance(pay, dict):
        return ""
    for k in ("title", "name", "type", "kind", "url", "job_id", "video_id"):
        if pay.get(k):
            return str(pay[k])[:80]
    return ""


def active_handoffs():
    """Read-only grouping of live tasks linked by the router's shared route_key."""
    groups = {}
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        rows = conn.execute(
            "SELECT id,bot,kind,status,payload,created_at,updated_at, "
            "CASE WHEN status='processing' AND julianday(updated_at) < julianday('now','-60 seconds') "
            "AND NOT (bot='natrix' AND kind='orchestration') THEN 'stale' ELSE status END AS display_status "
            "FROM tasks WHERE status IN ('pending','processing') ORDER BY id ASC"
        ).fetchall()
        conn.close()
        for task_id, bot, kind, status, raw_payload, created_at, updated_at, display_status in rows:
            status = display_status
            try:
                payload = json.loads(raw_payload) if raw_payload else {}
            except Exception:
                payload = {}
            if not isinstance(payload, dict):
                continue
            route_key = payload.get("route_key")
            if not isinstance(route_key, str) or not route_key:
                continue
            group = groups.setdefault(route_key, {
                "route_key": route_key[:12], "tasks": [], "agents": [],
                "created_at": created_at, "updated_at": updated_at
            })
            summary = _task_brief(payload) or str(payload.get("brief") or "")[:120]
            group["tasks"].append({
                "id": task_id, "bot": bot, "kind": kind, "status": status,
                "summary": summary, "updated_at": updated_at
            })
            if bot not in group["agents"]:
                group["agents"].append(bot)
            if updated_at and updated_at > (group.get("updated_at") or ""):
                group["updated_at"] = updated_at
        result = list(groups.values())
        for group in result:
            group["status"] = ("processing" if any(t["status"] == "processing" for t in group["tasks"])
                                else "pending" if any(t["status"] == "pending" for t in group["tasks"])
                                else "stale")
        return result
    except Exception:
        return []


def clear_bot_tasks(bot=None):
    """Reset one named specialist, preserving removed rows in a local audit archive."""
    allowed = {"edd", "eddy", "didi", "dexter", "ed", "friday", "natrix", "chief_of_staff"}
    if not isinstance(bot, str) or bot.strip().lower() not in allowed:
        return {"ok": False, "error": "Choose one valid specialist. Bulk reset is disabled."}
    bot = bot.strip().lower()
    conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=rw", uri=True, timeout=15)
    try:
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS task_reset_archive (
                archive_id INTEGER PRIMARY KEY AUTOINCREMENT,
                reset_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
                bot TEXT NOT NULL,
                task_id INTEGER NOT NULL,
                task_json TEXT NOT NULL
            )
        """)
        rows = conn.execute("SELECT * FROM tasks WHERE bot=? ORDER BY id", (bot,)).fetchall()
        columns = [x[1] for x in conn.execute("PRAGMA table_info(tasks)")]
        has_events = bool(conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='task_events'").fetchone())
        for row in rows:
            task_id = int(row[0])
            snapshot = {columns[i]: row[i] for i in range(len(columns))}
            if has_events:
                snapshot["_timeline_events"] = [
                    {"id":e[0],"task_id":e[1],"ts":e[2],"event":e[3],"from_status":e[4],
                     "to_status":e[5],"actor":e[6],"detail":e[7]}
                    for e in conn.execute(
                        "SELECT id,task_id,ts,event,from_status,to_status,actor,detail FROM task_events WHERE task_id=? ORDER BY id",
                        (task_id,)).fetchall()]
            conn.execute(
                "INSERT INTO task_reset_archive(bot,task_id,task_json) VALUES(?,?,?)",
                (bot, task_id, json.dumps(snapshot, ensure_ascii=False, default=str))
            )
            if has_events:
                conn.execute("DELETE FROM task_events WHERE task_id=?", (task_id,))
        cur = conn.execute("DELETE FROM tasks WHERE bot=?", (bot,))
        conn.commit()
        return {"ok": True, "deleted": cur.rowcount, "archived": len(rows),
                "bot": bot, "archive": "task_reset_archive"}
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def active_tasks_map():
    """Per-bot work state for the Office renderer: {"eddy": "processing",
    "dexter": "idle", ...}. A live task beats a queued one; the orchestrator
    counts as processing while a dispatch is in flight (<45 s), matching
    bots_office(). If the DB is unreachable every bot reads "unknown" so the
    renderer can degrade instead of inventing work."""
    try:
        bots = _crew_all()
    except Exception:
        bots = [{"name": n} for n in
                ("edd", "eddy", "didi", "dexter", "ed", "friday", "natrix")]
    out = {}
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        for b in bots:
            name = b["name"]
            row = conn.execute(
                "SELECT status FROM tasks WHERE bot=? AND "
                "((status='processing' AND julianday(updated_at) >= julianday('now','-60 seconds')) "
                "OR status='pending') "
                "ORDER BY CASE status WHEN 'processing' THEN 0 ELSE 1 END, id DESC LIMIT 1",
                (name,)).fetchone()
            state = row[0] if row else "idle"
            # A completed dispatch is not live work. Only a dispatch row that
            # is still processing may make the orchestrator appear active.
            if name == "natrix" and state == "idle":
                last = conn.execute(
                    "SELECT kind,status,updated_at FROM tasks WHERE bot=? ORDER BY id DESC LIMIT 1",
                    (name,)).fetchone()
                if last and last[0] == "dispatch" and last[1] == "processing":
                    try:
                        if (datetime.now() - datetime.fromisoformat(last[2])).total_seconds() < 45:
                            state = "processing"
                    except Exception:
                        pass
            out[name] = state
        conn.close()
    except Exception as e:
        out = {b["name"]: "unknown" for b in bots}
        out["_error"] = str(e)
    return out


def bots_office():
    """Real status of the clips-company bots (the 'office'). Roster synced live
    from config.yaml AND Hermes profiles with a SOUL.md; shows current work and
    last error per bot. Also the desk self-heal: any bot without a workstation
    gets one (a free desk, or a new desk prop placed in a free room patch)."""
    try:
        bots = _crew_all()
    except Exception:
        bots = [{"name": n, "role": r, "emoji": e, "capabilities": {}} for n, r, e in [
            ("edd", "Researcher", "🔭"), ("eddy", "Editor", "✂️"), ("didi", "Poster + Viral Titles", "📣"),
            ("dexter", "Developer", "🛠"), ("ed", "Artist", "🎨"), ("friday", "Security", "🛡"),
            ("natrix", "Orchestrator", "🏛")]]
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        for b in bots:
            counts = {s: 0 for s in ("pending", "processing", "done", "failed", "stale")}
            for r in conn.execute(
                "SELECT CASE WHEN status='processing' AND julianday(updated_at) < julianday('now','-60 seconds') "
                "THEN 'stale' ELSE status END AS status,COUNT(*) c FROM tasks WHERE bot=? GROUP BY 1",
                (b["name"],)
            ):
                counts[r[0]] = r[1]
            last = conn.execute("SELECT kind,status,updated_at FROM tasks WHERE bot=? ORDER BY id DESC LIMIT 1", (b["name"],)).fetchone()
            b["counts"] = counts
            b["last"] = {"kind": last[0], "status": last[1], "at": last[2]} if last else None
            # A 'processing' row only counts as busy while fresh (<=60s). updated_at
            # is written in both SQLite datetime form and Python ISO form; compare
            # parsed Julian days so the embedded 'T' is not mistaken for freshness.
            b["busy"] = conn.execute(
                "SELECT COUNT(*) FROM tasks WHERE bot=? AND status='processing' "
                "AND julianday(updated_at) >= julianday('now','-60 seconds')", (b["name"],)
            ).fetchone()[0] > 0
            if b["name"] == "natrix" and last and last[0] == "dispatch":
                try:
                    if conn.execute(
                        "SELECT COUNT(*) FROM tasks WHERE bot='natrix' AND kind='dispatch' "
                        "AND status='processing' AND julianday(updated_at) >= julianday('now','-45 seconds')"
                    ).fetchone()[0]:
                        b["busy"] = True  # orchestrator actively dispatching
                except Exception:
                    pass
            act = conn.execute(
                "SELECT kind,payload FROM tasks WHERE bot=? AND status='processing' "
                "AND julianday(updated_at) >= julianday('now','-60 seconds') ORDER BY id DESC LIMIT 1",
                (b["name"],)
            ).fetchone()
            if act:
                try:
                    pay = json.loads(act[1])
                except Exception:
                    pay = {}
                b["active"] = {"kind": act[0], "summary": _task_brief(pay)}
            else:
                b["active"] = None
            # The main chat session IS Natrix: any prompt typed here (plugin install,
            # skill setup, repo creation — work that isn't delegated) is the orchestrator
            # working directly. Mark him busy while a live (non-cron) session is active,
            # mirroring what /work reports as "session(s) active".
            if b["name"] == "natrix":
                try:
                    live = _active_sessions()
                except Exception:
                    live = []
                if live:
                    b["busy"] = True
                    if not b.get("active"):
                        b["active"] = {"kind": "session",
                                       "summary": (live[0].get("title") or "chat")[:60]}
            # Surface the next pending assignment separately from active work.
            qrow = conn.execute(
                "SELECT id,kind,payload FROM tasks WHERE bot=? AND status='pending' "
                "ORDER BY id ASC LIMIT 1", (b["name"],)
            ).fetchone()
            if qrow:
                try:
                    qpay = json.loads(qrow[2] or "{}")
                except Exception:
                    qpay = {}
                b["queued_task"] = {"id": qrow[0], "kind": qrow[1],
                                    "summary": _task_brief(qpay)}
            else:
                b["queued_task"] = None
            b["work_status"] = ("working" if b.get("busy") else
                                "queued" if qrow else "idle")
            err = conn.execute("SELECT error FROM tasks WHERE bot=? AND status='failed' AND error IS NOT NULL AND error != '' ORDER BY id DESC LIMIT 1", (b["name"],)).fetchone()
            b["last_error"] = err[0][:200] if err else None
        reports = [{"ts": r[0], "body": r[1]} for r in conn.execute(
            "SELECT ts,body FROM reports ORDER BY id DESC LIMIT 5")]
        conn.close()
    except Exception:
        reports = []
        for b in bots:
            b["counts"] = {}; b["last"] = None; b["busy"] = False; b["active"] = None; b["last_error"] = None
    jobs = []
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/jobs", timeout=3) as r:
            jobs = [{"id": j.get("id"), "status": j.get("status"), "video": j.get("video_id")} for j in json.load(r)]
    except Exception:
        pass
    desks = ensure_desks(bots)
    for b in bots:
        b["abilities"] = bot_abilities(b)
        b["app"] = (desks.get(b["name"]) or {}).get("app")
    return {"bots": bots, "engine_jobs": jobs, "reports": reports,
            "handoffs": active_handoffs(),
            "desks": {k: v for k, v in desks.items() if not k.startswith("_")}}



def command_centre():
    """Read-only team overview with explicit dependency/blocker intelligence."""
    bots = []
    try:
        crew = _crew_all()
    except Exception:
        crew = [{"name": n, "role": n.title(), "emoji": "??"} for n in ("edd", "eddy", "didi", "dexter", "ed", "friday", "natrix")]
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT id,bot,kind,status,payload,result,error,created_at,updated_at,attempts "
            "FROM tasks ORDER BY id DESC LIMIT 300"
        ).fetchall()
        row_map = {int(r["id"]): dict(r) for r in rows}
        payload_map = {}
        all_counts = {k: 0 for k in ("pending", "processing", "done", "failed", "stale")}
        by_bot = {}
        recent = []
        for row in rows:
            t = dict(row)
            try: pay = json.loads(t.get("payload") or "{}")
            except Exception: pay = {}
            if not isinstance(pay, dict): pay = {}
            payload_map[int(t["id"])] = pay
            status = t["status"]
            stale = status == "processing" and conn.execute(
                "SELECT julianday(?) < julianday('now','-60 seconds')", (t.get("updated_at"),)
            ).fetchone()[0]
            display = "stale" if stale else status
            if display in all_counts: all_counts[display] += 1
            slot = by_bot.setdefault(t["bot"], {k: 0 for k in ("pending", "processing", "done", "failed", "stale")})
            if display in slot: slot[display] += 1
        # Resolve every declared prerequisite, including a dependency older than
        # the 300-row display window. Missing references are reported explicitly.
        for row_item in rows:
            t = dict(row_item)
            task_id = int(t["id"])
            pay = payload_map.get(task_id, {})
            deps = pay.get("depends_on") or pay.get("dependency_task_ids") or pay.get("depends_on_task_id") or pay.get("dependency_task_id")
            if isinstance(deps, (str, int)): deps = [deps]
            if not isinstance(deps, list): deps = []
            blocked_by = []
            dependency_state = "ready" if deps else "none"
            for dep in deps[:12]:
                try: dep_id = int(dep)
                except (TypeError, ValueError):
                    blocked_by.append({"id": str(dep)[:40], "bot": "unknown", "kind": "unknown", "status": "invalid", "reason": "Invalid dependency reference"})
                    dependency_state = "missing"
                    continue
                linked = row_map.get(dep_id)
                if linked is None:
                    linked_row = conn.execute(
                        "SELECT id,bot,kind,status,error,updated_at FROM tasks WHERE id=?", (dep_id,)
                    ).fetchone()
                    linked = dict(linked_row) if linked_row else None
                if linked is None:
                    blocked_by.append({"id": dep_id, "bot": "unknown", "kind": "unknown", "status": "missing", "reason": "Referenced task does not exist"})
                    if dependency_state != "failed": dependency_state = "missing"
                elif linked["status"] in ("failed", "cancelled"):
                    blocked_by.append({"id": dep_id, "bot": linked["bot"], "kind": linked["kind"], "status": linked["status"], "reason": (linked.get("error") or "Prerequisite ended without success")[:240]})
                    dependency_state = "failed"
                elif linked["status"] != "done":
                    blocked_by.append({"id": dep_id, "bot": linked["bot"], "kind": linked["kind"], "status": linked["status"], "reason": "Waiting for prerequisite to complete"})
                    if dependency_state not in ("failed", "missing"): dependency_state = "waiting"
            if dependency_state == "waiting" and t["status"] == "pending":
                display_status = "blocked"
            elif dependency_state in ("failed", "missing") and t["status"] == "pending":
                display_status = "dependency_failed"
            else:
                display_status = "stale" if (t["status"] == "processing" and conn.execute(
                    "SELECT julianday(?) < julianday('now','-60 seconds')", (t["updated_at"],)
                ).fetchone()[0]) else t["status"]
            wait_event = conn.execute(
                "SELECT ts FROM task_events WHERE task_id=? AND event='Waiting on prerequisites' ORDER BY id DESC LIMIT 1",
                (task_id,)
            ).fetchone()
            recovery_event = conn.execute(
                "SELECT ts,detail FROM task_events WHERE task_id=? AND event='Recovery assessment' ORDER BY id DESC LIMIT 1",
                (task_id,)
            ).fetchone()
            if len(recent) < 80:
                brief = _task_brief(pay) or str(pay.get("brief") or pay.get("title") or pay.get("name") or "")[:180]
                recent.append({"id": task_id, "bot": t["bot"], "kind": t["kind"],
                    "status": "stale" if (t["status"] == "processing" and display_status == "stale") else t["status"],
                    "display_status": display_status, "dependency_state": dependency_state,
                    "summary": brief[:180], "error": (t.get("error") or "")[:240],
                    "created_at": t.get("created_at"), "updated_at": t.get("updated_at"),
                    "waiting_since": wait_event[0] if wait_event else None,
                    "recovery": ({"assessed_at": recovery_event["ts"], "detail": recovery_event["detail"],
                                  "needs_attention": True} if recovery_event else None),
                    "attempts": t.get("attempts") or 0,
                    "dependencies": [str(x) for x in deps[:12]], "blocked_by": blocked_by})
        conn.close()
        predictive = analyze_predictive_health(CLIPS_DB)
        dependency_summary = {
            "blocked": sum(1 for t in recent if t["display_status"] == "blocked"),
            "dependency_failed": sum(1 for t in recent if t["display_status"] == "dependency_failed"),
            "waiting_dependencies": sum(len(t["blocked_by"]) for t in recent if t["dependency_state"] == "waiting"),
            "recovery_attention": sum(1 for t in recent if t.get("recovery")),
            "predictive_alerts": int(predictive.get("alert_count", 0)),
        }
    except Exception as e:
        try:
            conn.close()
        except Exception:
            pass
        all_counts = {k: 0 for k in ("pending", "processing", "done", "failed", "stale")}
        by_bot, recent = {}, []
        dependency_summary = {"blocked": 0, "dependency_failed": 0, "waiting_dependencies": 0, "recovery_attention": 0, "predictive_alerts": 0}
        predictive = {"ok": False, "coverage": "unavailable", "alerts": [], "specialists": [], "alert_count": 0, "error": str(e)[:300]}
        db_error = str(e)
    else:
        db_error = None
    for b in crew:
        name = b["name"]
        c = by_bot.get(name, {k: 0 for k in ("pending", "processing", "done", "failed", "stale")})
        active = next((t for t in recent if t["bot"] == name and t["status"] in ("processing", "stale")), None)
        bots.append({"name": name, "role": b.get("role", name.title()), "emoji": b.get("emoji", "??"),
                     "counts": c, "active_task": active, "workload": c["pending"] + c["processing"] + c["stale"]})
    bots.sort(key=lambda b: (-b["workload"], b["name"]))
    return {"ok": db_error is None, "ts": datetime.now().isoformat(timespec="seconds"),
            "summary": all_counts, "dependency_summary": dependency_summary,
            "predictive": predictive,
            "bots": bots, "tasks": recent, "handoffs": active_handoffs(),
            "database_error": db_error, "source": "live Clips Company task records", "limit": 300}


def team_recommendations(kind, brief=""):
    """Read-only explainable specialist fit analysis; never assigns work."""
    try:
        result = recommend_team_composition(CLIPS_DB, _crew_from_config(), kind, brief)
        learning = TEAM_MEMORY.learning_loop_insights()
        by_name = {x["specialist"]: x for x in learning.get("profiles", [])}
        domain = (result.get("domain") or kind or "").lower()
        archived_kind_domains = {
            "dev_job": "development", "coding": "development", "software": "development",
            "brief_research": "research", "trend_research": "research",
            "video_edit": "editing", "clip_edit": "editing",
            "social_post": "publishing", "post": "publishing",
            "thumbnail": "art", "image_generation": "art",
            "security_job": "security", "audit": "security",
            "orchestration": "orchestration",
        }
        for candidate in result.get("recommendations", []):
            profile = by_name.get(candidate.get("name"), {})
            strengths = [x for x in profile.get("strengths", [])
                         if x.get("kind", "").lower() in (kind.lower(), domain)
                         or archived_kind_domains.get(x.get("kind", "").lower()) == domain]
            lessons = profile.get("approved_lessons", [])[:3]
            failures = [x for x in profile.get("failure_examples", [])
                        if x.get("kind", "").lower() in (kind.lower(), domain)][:2]
            candidate["learned_strengths"] = strengths
            candidate["approved_lessons"] = lessons
            candidate["failure_evidence"] = failures
            candidate["learning_adjustment"] = 5 if strengths else 0
            if strengths:
                candidate["score"] = round(min(100, candidate["score"] + 5), 1)
                candidate["reasons"].append("Learning loop: repeated completed work with an existing verified artifact (+5 fit)")
            if lessons:
                candidate["reasons"].append("Learning loop: %s approved lesson(s) available" % len(lessons))
            if failures:
                candidate["reasons"].append("Learning loop: review recorded failure evidence before assignment")
        result["recommendations"].sort(key=lambda x: (-x.get("score", 0), x.get("queue_load", 0), x.get("name", "")))
        for rank, candidate in enumerate(result["recommendations"], 1):
            candidate["rank"] = rank
            candidate["recommendation"] = "Suggested lead" if rank == 1 else "Alternative specialist"
        result["learning_summary"] = {
            "archived_projects": learning.get("source_projects", 0),
            "specialists_with_history": len(learning.get("profiles", [])),
            "pending_lesson_reviews": learning.get("pending_proposals", 0),
            "policy": learning.get("policy"),
        }
        return result
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:300], "recommendations": []}


def bot_tasks(bot, status="done", limit=25):
    """Drill-down: what a bot has actually done (task results), for the Agents Office."""
    out = []
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        conn.row_factory = sqlite3.Row
        q = "SELECT id,kind,status,payload,result,error,created_at,updated_at FROM tasks WHERE bot=?"
        args = [bot]
        if status and status != "all":
            q += " AND status=?"; args.append(status)
        q += " ORDER BY id DESC LIMIT ?"; args.append(int(limit))
        for r in conn.execute(q, args):
            def _pj(x):
                try: return json.loads(x) if x else None
                except Exception: return x
            res = _pj(r["result"]); pay = _pj(r["payload"])
            # human-readable summary of what was done
            summary = ""
            if isinstance(res, dict):
                for k in ("summary","action","clips","clip_count","video_id","title","status","fixed","flagged","scanned"):
                    if k in res: summary += f"{k}={res[k]}  "
                if not summary:
                    summary = ", ".join(f"{k}={str(v)[:40]}" for k,v in list(res.items())[:4])
            elif res:
                summary = str(res)[:160]
            # artifact folder + playable files (Eddy's clips, Didi's posted videos, reports)
            folder = None; files = []
            if isinstance(res, dict):
                saved = res.get("saved") or res.get("path") or res.get("report")
                if saved:
                    sp = Path(str(saved))
                    if sp.exists():
                        folder = str(sp if sp.is_dir() else sp.parent)
                        if sp.suffix.lower() == ".json":
                            try:
                                art = json.loads(sp.read_text(encoding="utf-8"))
                                if isinstance(art, list):
                                    for c in art[:12]:
                                        cp = c.get("path") if isinstance(c, dict) else None
                                        if cp:
                                            cpp = Path(cp)
                                            if not cpp.exists() and isinstance(c, dict) and c.get("video_id"):
                                                # engine clips may have been moved to the vault archive
                                                alt = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Clips") / str(c["video_id"]) / cpp.name
                                                if alt.exists():
                                                    cpp = alt
                                            if cpp.exists():
                                                files.append({"path": str(cpp), "name": cpp.name,
                                                              "title": c.get("title", ""), "score": c.get("score")})
                            except Exception:
                                pass
                vid = res.get("video_id")
                if vid:
                    vd = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Clips") / str(vid)
                    if vd.is_dir():
                        folder = folder or str(vd)
                        for mp in sorted(vd.glob("*.mp4"))[:12]:
                            if not any(f["path"] == str(mp) for f in files):
                                files.append({"path": str(mp), "name": mp.name})
            out.append({"id": r["id"], "kind": r["kind"], "status": r["status"],
                        "at": r["updated_at"], "created": r["created_at"],
                        "title": (pay or {}).get("title") if isinstance(pay,dict) else None,
                        "url": (pay or {}).get("url") if isinstance(pay,dict) else None,
                        "summary": summary.strip(), "error": r["error"],
                        "result": res, "folder": folder, "files": files})
        conn.close()
    except Exception as e:
        return {"bot": bot, "status": status, "tasks": [], "error": str(e)}
    return {"bot": bot, "status": status, "tasks": out}


MEDIA_ROOTS = [Path("D:/mysecondbrain_gideonatrix/mysecondbrain"),
               Path("C:/Users/GideoNatrix/clips-company"),
               Path("C:/Users/GideoNatrix/jarvis-network"),
               Path("C:/Users/GideoNatrix/AppData/Local/Clips Studio")]


def _safe_media_path(raw):
    """Resolve a requested file path and refuse anything outside the allowed
    project roots (vault, company, dashboard, engine). Returns Path or None."""
    if not raw:
        return None
    try:
        p = Path(raw).resolve()
    except Exception:
        return None
    for root in MEDIA_ROOTS:
        try:
            if p.is_relative_to(root.resolve()):
                return p if p.exists() else None
        except Exception:
            continue
    return None


def system_perf():
    """Live system performance for the Talk panel (psutil)."""
    try:
        import psutil
        cpu = psutil.cpu_percent(interval=0.4)
        vm = psutil.virtual_memory()
        du = psutil.disk_usage("C:/")
        try:
            gpu = ""
            import subprocess
            g = subprocess.run(["nvidia-smi","--query-gpu=utilization.gpu,memory.used,memory.total","--format=csv,noheader,nounits"],
                               capture_output=True,text=True,timeout=4,
                               creationflags=0x08000000)  # CREATE_NO_WINDOW — no console flash from pythonw
            if g.returncode==0 and g.stdout.strip():
                u,mu,mt=[x.strip() for x in g.stdout.strip().split(",")]
                gpu={"util":int(u),"mem_used":int(mu),"mem_total":int(mt)}
        except Exception:
            gpu=None
        return {"cpu": cpu, "ram_percent": vm.percent,
                "ram_used_gb": round(vm.used/1e9,1), "ram_total_gb": round(vm.total/1e9,1),
                "disk_percent": du.percent, "disk_used_gb": round(du.used/1e9,0),
                "disk_total_gb": round(du.total/1e9,0), "gpu": gpu,
                "cores": psutil.cpu_count()}
    except Exception as e:
        return {"error": str(e)}


_CURRENCY_CACHE = {"ts": 0, "data": None}
def currency():
    """Live ZAR<->USD rate (open.er-api.com, no key). Cached 1h."""
    import time as _t
    now = _t.time()
    if _CURRENCY_CACHE["data"] and now - _CURRENCY_CACHE["ts"] < 3600:
        return _CURRENCY_CACHE["data"]
    try:
        with urllib.request.urlopen("https://open.er-api.com/v6/latest/USD", timeout=10) as r:
            d = json.load(r)
        zar = d["rates"]["ZAR"]
        out = {"base":"USD","zar_per_usd":round(zar,4),"usd_per_zar":round(1/zar,6),
               "updated":d.get("time_last_update_utc",""),"ok":True}
    except Exception as e:
        out = {"ok":False,"error":str(e),"zar_per_usd":(_CURRENCY_CACHE["data"] or {}).get("zar_per_usd")}
    _CURRENCY_CACHE["ts"]=now; _CURRENCY_CACHE["data"]=out
    return out


_CURHIST_CACHE = {"ts": 0, "data": None}
def currency_history(days=30):
    """Daily USD->ZAR rate history for the tracker graph (frankfurter.dev, ECB, no key)."""
    import time as _t
    from datetime import date, timedelta
    now = _t.time()
    if _CURHIST_CACHE["data"] and now - _CURHIST_CACHE["ts"] < 3600:
        return _CURHIST_CACHE["data"]
    try:
        end = date.today(); start = end - timedelta(days=int(days))
        url = "https://api.frankfurter.dev/v1/%s..%s?base=USD&symbols=ZAR" % (start.isoformat(), end.isoformat())
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            d = json.load(r)
        rates = d.get("rates", {})
        pts = [{"date": k, "zar": rates[k]["ZAR"]} for k in sorted(rates) if "ZAR" in rates[k]]
        out = {"ok": True, "base": "USD", "points": pts,
               "min": min(p["zar"] for p in pts) if pts else None,
               "max": max(p["zar"] for p in pts) if pts else None}
    except Exception as e:
        out = {"ok": False, "error": str(e), "points": []}
    _CURHIST_CACHE["ts"] = now; _CURHIST_CACHE["data"] = out
    return out


def ed_state_write(state):
    """Bridge Natrix's dashboard state to the HOLO deck (POST /api/state hook)."""
    m = {"idle":"idle","listening":"listening","speaking":"speaking","working":"thinking"}
    word = m.get(state, "idle")
    try:
        req = urllib.request.Request("http://127.0.0.1:4890/api/state",
            data=json.dumps({"state": word, "source": "ed-dashboard"}).encode(),
            headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=5) as r:
            r.read()
        return {"ok": True, "state": word}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def bh_proxy(path):
    """Proxy GET to the barehands board (localhost:8794) so the dashboard can read
    the vault tree/notes without cross-origin CORS issues."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:4890" + path, timeout=15) as r:
            return r.read().decode("utf-8", "replace"), r.headers.get("Content-Type", "application/json")
    except Exception as e:
        return json.dumps({"error": str(e)}), "application/json"


# ---- Revenue tracker (real DB; earnings logged manually until platform sync) ----
REVENUE_PLATFORMS = ["YouTube", "ContentRewards", "TikTok", "Instagram", "Kick", "Twitch", "Other"]

def _rev_conn():
    conn = sqlite3.connect(ANALYTICS_DB)
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS revenue (
        id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT, amount_usd REAL,
        date TEXT, source TEXT, note TEXT, status TEXT DEFAULT 'paid', ts TEXT)""")
    return conn

def revenue_summary():
    from datetime import datetime as _dt
    conn = _rev_conn()
    rows = [dict(r) for r in conn.execute("SELECT * FROM revenue ORDER BY date DESC, id DESC")]
    conn.close()
    now = _dt.now(); month_key = now.strftime("%Y-%m")
    paid = sum(r["amount_usd"] or 0 for r in rows if r["status"] == "paid")
    pending = sum(r["amount_usd"] or 0 for r in rows if r["status"] == "pending")
    estimated = sum(r["amount_usd"] or 0 for r in rows if r["status"] == "estimated")
    # Keep API estimates separate from statement-confirmed and manually confirmed amounts.
    total = paid + pending
    this_month = sum(r["amount_usd"] or 0 for r in rows
                     if (r["date"] or "")[:7] == month_key and r["status"] != "estimated")
    by_platform = {}
    for pl in REVENUE_PLATFORMS:
        by_platform[pl] = round(sum(r["amount_usd"] or 0 for r in rows
                                    if r["platform"] == pl and r["status"] != "estimated"), 2)
    # monthly series contains confirmed/pending statement data only (last 12 months).
    monthly = {}
    for r in rows:
        if r["status"] == "estimated":
            continue
        mk = (r["date"] or "")[:7]
        if mk: monthly[mk] = monthly.get(mk, 0) + (r["amount_usd"] or 0)
    series = [{"month": k, "usd": round(v, 2)} for k, v in sorted(monthly.items())][-12:]
    rate = (currency() or {}).get("zar_per_usd") or 0
    return {"total_usd": round(total, 2), "paid_usd": round(paid, 2), "pending_usd": round(pending, 2),
            "estimated_usd": round(estimated, 2), "this_month_usd": round(this_month, 2),
            "by_platform": by_platform, "series": series, "zar_per_usd": rate,
            "total_zar": round(total * rate, 2), "entries": rows[:100],
            "platforms": REVENUE_PLATFORMS, "count": len(rows)}

def revenue_add(platform, amount, date=None, source="", note="", status="paid", currency_in="USD"):
    from datetime import datetime as _dt
    try:
        amt = float(amount)
    except Exception:
        return {"ok": False, "error": "invalid amount"}
    if currency_in == "ZAR":
        rate = (currency() or {}).get("zar_per_usd") or 17.0
        amt = amt / rate
    if platform not in REVENUE_PLATFORMS:
        platform = "Other"
    date = date or _dt.now().strftime("%Y-%m-%d")
    conn = _rev_conn()
    cur = conn.execute("INSERT INTO revenue (platform,amount_usd,date,source,note,status,ts) VALUES (?,?,?,?,?,?,?)",
                       (platform, round(amt, 2), date, source, note, status, _dt.now().isoformat(timespec="seconds")))
    conn.commit(); rid = cur.lastrowid; conn.close()
    return {"ok": True, "id": rid}

def revenue_delete(rid):
    conn = _rev_conn()
    conn.execute("DELETE FROM revenue WHERE id=?", (rid,)); conn.commit(); conn.close()
    return {"ok": True}


def session_stream(session_id, limit=50):
    """Live thought/tool stream of a session (reasoning + tool calls + results),
    mirroring the Hermes desktop activity log."""
    items = []
    try:
        m = _japi("GET", "/api/sessions/%s/messages" % session_id)
        msgs = m.get("messages") or m.get("data") or []
        for x in msgs:
            role = x.get("role"); ts = x.get("timestamp")
            rc = x.get("reasoning_content") or x.get("reasoning")
            if rc and str(rc).strip():
                items.append({"kind":"thought","text":str(rc)[:600],"ts":ts})
            if role == "assistant":
                c = x.get("content")
                if isinstance(c,str) and c.strip():
                    items.append({"kind":"say","text":c[:400],"ts":ts})
                for tc in (x.get("tool_calls") or []):
                    fn = tc.get("function") or {}
                    items.append({"kind":"tool","tool":fn.get("name","tool"),
                                  "args":str(fn.get("arguments",""))[:180],"ts":ts})
            elif role == "tool":
                items.append({"kind":"result","tool":x.get("tool_name",""),
                              "text":str(x.get("content") or "")[:220],"ts":ts})
            elif role == "user":
                c = x.get("content")
                if isinstance(c,str) and c.strip():
                    items.append({"kind":"user","text":c[:200],"ts":ts})
    except Exception as e:
        return {"session_id":session_id,"items":[],"error":str(e)}
    return {"session_id":session_id,"items":items[-int(limit):]}


def session_activity():
    """Live activity of the most recently active Hermes/dashboard sessions (sync)."""
    out = []
    try:
        r = _japi("GET", "/api/sessions?limit=20")
        data = [x for x in r.get("data",[]) if not x.get("hidden")
                and not x.get("is_internal_child") and x.get("source")!="cron"]
        data.sort(key=lambda x: float(x.get("last_active") or 0), reverse=True)
        for x in data[:3]:
            sid = x.get("id"); msgs=[]
            try:
                m = _japi("GET", "/api/sessions/%s/messages" % sid)
                ml = m.get("messages") or m.get("data") or []
                for mm in ml[-6:]:
                    if mm.get("role") in ("user","assistant"):
                        c = mm.get("content")
                        if isinstance(c,list): c=" ".join(p.get("text","") for p in c if isinstance(p,dict))
                        if c: msgs.append({"role":mm.get("role"),"content":c[:400]})
            except Exception:
                pass
            la = x.get("last_active") or x.get("started_at")
            try: ts=datetime.fromtimestamp(float(la)).isoformat(timespec="seconds")
            except Exception: ts=""
            out.append({"id":sid,"title":x.get("title") or "(untitled)",
                        "source":"dashboard" if sid.startswith("api_") else "hermes",
                        "ts":ts,"message_count":x.get("message_count",0),"messages":msgs})
    except Exception:
        pass
    return {"sessions": out}


def analytics():
    """Real operational analytics. View counts are NOT fabricated — they require
    a YouTube Analytics connection, which is reported as not connected."""
    svc = []
    for name, url in [("Clips Engine", "http://127.0.0.1:8765/health"),
                      ("Voice · OmniVoice", "http://127.0.0.1:8767/health"),
                      ("Agents Dashboard", "http://127.0.0.1:8766/")]:
        svc.append({"name": name, "up": _http_ok(url)})
    agents = []
    try:
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        for _b in _crew_from_config():
            bot = _b["name"]; role = _b["role"]
            counts = {s: 0 for s in ("pending", "processing", "done", "failed", "stale")}
            for r in conn.execute(
                "SELECT CASE WHEN status='processing' AND julianday(updated_at) < julianday('now','-60 seconds') "
                "THEN 'stale' ELSE status END AS status,COUNT(*) c FROM tasks WHERE bot=? GROUP BY 1",
                (bot,)
            ):
                counts[r[0]] = r[1]
            total = sum(counts.values())
            agents.append({"name": bot, "role": role, "counts": counts,
                           "success_rate": round(counts["done"] / total * 100) if total else 0})
        conn.close()
    except Exception:
        pass
    videos = []
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/videos", timeout=4) as r:
            vd = json.load(r)
            videos = vd if isinstance(vd, list) else vd.get("videos", [])
    except Exception:
        videos = []
    rows = [{"title": v.get("title") or v.get("video_id"), "duration": v.get("duration") or 0,
             "clips": v.get("clip_count", 0), "status": v.get("status"),
             "creator": v.get("creator_name") or v.get("channel_name") or "—"} for v in videos]
    return {"services": svc, "agents": agents, "videos": rows,
            "clips_total": sum(v.get("clip_count", 0) for v in videos),
            "video_performance": _video_perf_summary()}


def _video_perf_summary():
    try:
        perf = json.loads((HERE / "video_perf.json").read_text(encoding="utf-8"))
    except Exception:
        perf = {}
    yt = perf.get("youtube") or {}
    if yt.get("connected"):
        return {"connected": True, "provider": "YouTube Studio (browser capture)",
                "channel": yt.get("channel"), "last_sync": yt.get("last_sync"),
                "metrics": yt.get("metrics", {}), "videos": yt.get("videos", []),
                "note": "Real numbers captured from your logged-in YouTube Studio. Snapshot — re-sync to refresh."}
    return {"connected": False, "provider": "YouTube Analytics",
            "note": "Log in to YouTube in your browser and sync to pull real views/watch-time. View numbers are never fabricated."}


ANALYTICS_DB = HERE / "analytics.db"


def studio():
    conn = sqlite3.connect(ANALYTICS_DB)
    conn.row_factory = sqlite3.Row
    channels = [dict(r) for r in conn.execute("SELECT * FROM channels")]
    videos = [dict(r) for r in conn.execute("SELECT * FROM videos ORDER BY views DESC")]
    viral = {}
    for r in conn.execute("SELECT video_id,options FROM viral"):
        viral[r["video_id"]] = json.loads(r["options"])
    conn.close()
    return {"channels": channels, "videos": videos, "viral": viral,
            "youtube_key": bool(_yt_key())}


def _yt_key():
    try:
        for line in (HERE / ".env").read_text(encoding="utf-8").splitlines():
            if line.startswith("YOUTUBE_API_KEY="):
                return line.split("=", 1)[1].strip()
    except Exception:
        pass
    return ""


def viral_boost(video_id, context):
    prompt = ("You are a viral YouTube strategist for a reaction channel (GideoNatrix Reacts: GTA 6, Kai Cenat, "
              "IShowSpeed). For the video below, write 3 high-CTR titles (curiosity-driven, honest — no fake claims), "
              "1 short punchy caption, and 6 hashtags. Video: " + context +
              '\nRespond with ONLY JSON: {"titles":["..","..",".."],"caption":"..","hashtags":"#.. #.."}')
    s = _japi("POST", "/api/sessions", {"title": "viral boost"})
    sid = (s.get("session") or {}).get("id")
    c = _japi("POST", "/api/sessions/%s/chat" % sid, {"message": prompt})
    reply = ((c.get("message") or {}).get("content")) or ""
    try:
        _japi("DELETE", "/api/sessions/%s" % sid)
    except Exception:
        pass
    m = re.search(r"\{.*\}", reply, re.S)
    try:
        v = json.loads(m.group(0)) if m else {"titles": [reply], "caption": "", "hashtags": ""}
    except Exception:
        v = {"titles": [reply], "caption": "", "hashtags": ""}
    conn = sqlite3.connect(ANALYTICS_DB)
    conn.execute("INSERT INTO viral VALUES(?,?,?,?)",
                 (video_id, "boost", json.dumps(v), datetime.now().isoformat(timespec="seconds")))
    conn.commit(); conn.close()
    return v


def youtube_sync(channel_id):
    key = _yt_key()
    if not key:
        return {"error": "Add your free YOUTUBE_API_KEY to jarvis-network/.env first."}
    try:
        base = "https://www.googleapis.com/youtube/v3/"
        ch = json.load(urllib.request.urlopen(base + "channels?part=contentDetails,statistics,snippet&id="
                                              + channel_id + "&key=" + key, timeout=20))
        items = ch.get("items") or []
        if not items:
            return {"error": "Channel not found / key invalid."}
        it = items[0]
        uploads = it["contentDetails"]["relatedPlaylists"]["uploads"]
        pl = json.load(urllib.request.urlopen(base + "playlistItems?part=contentDetails&playlistId="
                                              + uploads + "&maxResults=25&key=" + key, timeout=20))
        ids = [x["contentDetails"]["videoId"] for x in pl.get("items", [])]
        vs = json.load(urllib.request.urlopen(base + "videos?part=statistics,snippet&id="
                                              + ",".join(ids) + "&key=" + key, timeout=20))
        conn = sqlite3.connect(ANALYTICS_DB)
        now = datetime.now().isoformat(timespec="seconds")
        cname = it["snippet"]["title"]
        conn.execute("INSERT OR REPLACE INTO channels VALUES(?,?,?,?,?)", (channel_id, "youtube", cname, 1, now))
        for v in vs.get("items", []):
            vid = v["id"]; sn = v["snippet"]; st = v.get("statistics", {})
            thumb = (sn.get("thumbnails", {}).get("high") or sn.get("thumbnails", {}).get("default") or {}).get("url", "")
            conn.execute("INSERT OR REPLACE INTO videos VALUES(?,?,?,?,?,?,?,?,?,?)",
                         (vid, channel_id, "youtube", sn["title"], thumb, "https://youtube.com/watch?v=" + vid,
                          int(st.get("viewCount", 0)), int(st.get("likeCount", 0)), sn.get("publishedAt", ""), now))
        subs = int(it.get("statistics", {}).get("subscriberCount", 0))
        totviews = int(it.get("statistics", {}).get("viewCount", 0))
        conn.execute("INSERT INTO snapshots VALUES(?,?,?,?,?)", (now, channel_id, totviews, None, subs))
        conn.commit(); conn.close()
        return {"ok": True, "channel": cname, "videos": len(ids), "subscribers": subs}
    except Exception as e:
        return {"error": str(e)[:200]}


def youtube_channels():
    conn = sqlite3.connect(ANALYTICS_DB); conn.row_factory = sqlite3.Row
    rows = [dict(r) for r in conn.execute("SELECT * FROM channels ORDER BY name").fetchall()]
    conn.close(); return rows


def youtube_add_channel(cid):
    cid = (cid or "").strip()
    m = re.search(r"(UC[0-9A-Za-z_-]{22})", cid)
    if m: cid = m.group(1)
    if not cid: return {"error": "Provide a channel ID (UC...) or a channel URL."}
    key = _yt_key()
    if not key: return {"error": "No YouTube API key configured."}
    try:
        r = json.load(urllib.request.urlopen("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=" + cid + "&key=" + key, timeout=20))
        if not r.get("items"): return {"error": "Channel not found."}
        it = r["items"][0]; now = datetime.now().isoformat(timespec="seconds")
        conn = sqlite3.connect(ANALYTICS_DB)
        conn.execute("INSERT OR REPLACE INTO channels VALUES(?,?,?,?,?)", (cid, "youtube", it["snippet"]["title"], 1, now))
        conn.commit(); conn.close()
        return {"ok": True, "channel": it["snippet"]["title"], "sync": youtube_sync(cid)}
    except Exception as e:
        return {"error": str(e)[:200]}


def youtube_remove_channel(cid):
    conn = sqlite3.connect(ANALYTICS_DB)
    vids = [r[0] for r in conn.execute("SELECT id FROM videos WHERE channel_id=?", (cid,)).fetchall()]
    for v in vids: conn.execute("DELETE FROM viral WHERE video_id=?", (v,))
    conn.execute("DELETE FROM videos WHERE channel_id=?", (cid,))
    conn.execute("DELETE FROM snapshots WHERE channel_id=?", (cid,))
    conn.execute("DELETE FROM channels WHERE id=?", (cid,))
    conn.commit(); conn.close()
    return {"ok": True, "removed": cid}


def youtube_sync_all():
    return {"ok": True, "results": [{"channel": ch["name"], **youtube_sync(ch["id"])} for ch in youtube_channels()]}


_BRAIN = {"ts": 0, "notes": []}
_BRAIN_STOP = {"the", "a", "an", "of", "in", "on", "for", "to", "and", "or", "my", "me", "i",
               "is", "are", "was", "what", "about", "tell", "section", "folder", "notes", "note",
               "show", "find", "search", "can", "you", "please", "jarvis", "brain", "second", "it",
               "this", "that", "with", "from", "have", "has", "do", "does", "how", "why", "where",
               "which", "there", "here", "some", "any", "all", "more", "most", "give", "get",
               "want", "need", "like", "look", "see", "info", "information"}


def brain_index(max_age=120):
    """Cached index of every vault note: section, title, headings, body."""
    now = time.time()
    if _BRAIN["notes"] and now - _BRAIN["ts"] < max_age:
        return _BRAIN["notes"]
    notes = []
    for p in VAULT.rglob("*.md"):
        rel = p.relative_to(VAULT).as_posix()
        parts = rel.split("/")
        section = (parts[1] if parts[0] == "skills" and len(parts) > 2 else parts[0]).lower()
        try:
            txt = p.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        heads = " ".join(l.lstrip("#").strip() for l in txt.splitlines() if l.startswith("#"))[:400]
        notes.append({"path": rel, "title": p.stem, "section": section,
                      "folder": p.parent.relative_to(VAULT).as_posix().lower(),
                      "heads": heads.lower(), "text": txt.lower()})
    _BRAIN["notes"] = notes
    _BRAIN["ts"] = now
    return notes


def brain_search(q, section=None, limit=6):
    """Ranked lookup: exact section > section substring > title > folder > headings > body.
    Scoping to the right folder/section means 'media' never drifts into email/plugins."""
    notes = brain_index()
    toks = [t for t in re.findall(r"[a-z0-9]+", q.lower()) if t not in _BRAIN_STOP and len(t) > 1]
    if not toks:
        return []
    scored = []
    for n in notes:
        if section and section.lower() not in n["section"] and section.lower() not in n["folder"]:
            continue
        s = 0.0
        for t in toks:
            if t == n["section"]:
                s += 14
            elif t in n["section"]:
                s += 8
            if t in n["title"].lower():
                s += 10
            if t in n["folder"]:
                s += 6
            if t in n["heads"]:
                s += 4
            c = n["text"].count(t)
            if c:
                s += min(c, 8) * 1.2
        if s > 0:
            scored.append((s, n))
    scored.sort(key=lambda x: -x[0])
    out = []
    for s, n in scored[:limit]:
        snip = ""
        for t in toks:
            i = n["text"].find(t)
            if i >= 0:
                snip = n["text"][max(0, i - 60):i + 200]
                break
        out.append({"path": n["path"], "title": n["title"], "section": n["section"],
                    "score": round(s, 1), "snippet": snip.strip()})
    return out


HERMES_HOME = Path("C:/Users/GideoNatrix/AppData/Local/hermes")
WORKSPACE = Path("C:/Users/GideoNatrix/clips-company")
FILE_ROOTS = {"workspace": WORKSPACE, "vault": VAULT, "home": Path("C:/Users/GideoNatrix")}

PLATFORMS = [
    {"id": "youtube", "name": "YouTube", "login": "https://studio.youtube.com", "color": "#ff4444"},
    {"id": "tiktok", "name": "TikTok", "login": "https://www.tiktok.com/login", "color": "#25f4ee"},
    {"id": "instagram", "name": "Instagram", "login": "https://www.instagram.com/accounts/login/", "color": "#e1306c"},
    {"id": "kick", "name": "Kick", "login": "https://kick.com/dashboard/revenue", "color": "#53fc18"},
    {"id": "twitch", "name": "Twitch", "login": "https://dashboard.twitch.tv/popout/revenue", "color": "#9146ff"},
    {"id": "x", "name": "X", "login": "https://x.com/i/flow/login", "color": "#e7e9ea"},
    {"id": "facebook", "name": "Facebook", "login": "https://www.facebook.com/login", "color": "#1877f2"},
]


def workflows():
    jobs = []
    try:
        d = json.loads((HERMES_HOME / "cron" / "jobs.json").read_text(encoding="utf-8"))
        for j in d.get("jobs", []):
            jobs.append({"name": j.get("name"), "schedule": j.get("schedule_display"),
                         "enabled": j.get("enabled"), "state": j.get("state"),
                         "last_status": j.get("last_status"), "next_run": j.get("next_run_at"),
                         "runs": (j.get("repeat") or {}).get("completed", 0)})
    except Exception:
        pass
    pipeline = [{"stage": "Edd", "desc": "research GTA VODs + ContentRewards campaigns", "bot": "edd"},
                {"stage": "Eddy", "desc": "edit clips (engine)", "bot": "eddy"},
                {"stage": "Didi", "desc": "viral titles + schedule posts", "bot": "didi"},
                {"stage": "Natrix", "desc": "orchestrate + report", "bot": "natrix"}]
    live = []
    sources = {"dexter": "bots/dexter.py", "ed": "bots/ed.py", "edd": "bots/edd.py",
               "eddy": "bots/eddy.py", "didi": "bots/didi.py", "friday": "bots/friday.py",
               "natrix": "bots/natrix.py"}
    try:
        crew = {b["name"]: b for b in _crew_all()}
        conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT id,bot,kind,"
            "CASE WHEN status='processing' AND julianday(updated_at) < julianday('now','-60 seconds') "
            "THEN 'stale' ELSE status END AS status,payload,updated_at FROM tasks "
            "ORDER BY CASE "
            "WHEN status='processing' AND julianday(updated_at) >= julianday('now','-60 seconds') THEN 0 "
            "WHEN status='pending' THEN 1 WHEN status='processing' THEN 2 "
            "WHEN status='failed' THEN 3 ELSE 4 END, id DESC LIMIT 40"
        ).fetchall()
        conn.close()
        for row in rows:
            try: payload = json.loads(row["payload"] or "{}")
            except Exception: payload = {}
            who = crew.get(row["bot"], {})
            live.append({"id": row["id"], "bot": row["bot"], "role": who.get("role", row["bot"].title()),
                         "kind": row["kind"], "status": row["status"], "summary": _task_brief(payload),
                         "at": row["updated_at"], "source": sources.get(row["bot"])})
    except Exception:
        pass
    return {"cron": jobs, "pipeline": pipeline, "live": live}


def brain_files():
    """Full file tree for the Brain dock: every vault folder + skills categories + Main Brain (Hermes)."""
    orbs = []

    def md_files(folder, cap=150):
        out = []
        try:
            for fp in sorted(folder.rglob("*.md"))[:cap]:
                out.append({"title": fp.stem, "root": "vault",
                            "rel": fp.relative_to(VAULT).as_posix()})
        except Exception:
            pass
        return out

    if VAULT.exists():
        for d in sorted(VAULT.iterdir()):
            if not d.is_dir() or d.name.startswith("."):
                continue
            if d.name == "skills":
                for cat in sorted(d.iterdir()):
                    if cat.is_dir():
                        fs = md_files(cat, 100)
                        if fs:
                            orbs.append({"name": "skills / " + cat.name, "files": fs})
            else:
                fs = md_files(d)
                if fs:
                    orbs.append({"name": d.name, "files": fs})
        root_notes = [{"title": fp.stem, "root": "vault", "rel": fp.name}
                      for fp in sorted(VAULT.glob("*.md"))]
        if root_notes:
            orbs.insert(0, {"name": "vault root", "files": root_notes})

    # Main Brain (Hermes home) — served via the 'home' file root
    HH = HERMES_HOME
    hrel = "AppData/Local/hermes"
    hf = []
    for fn in ["SOUL.md", "AGENTS.md", "config.yaml"]:
        if (HH / fn).exists():
            hf.append({"title": fn, "root": "home", "rel": hrel + "/" + fn})
    for fp in sorted((HH / "memories").glob("*.md")) if (HH / "memories").exists() else []:
        hf.append({"title": "memories / " + fp.stem, "root": "home", "rel": hrel + "/memories/" + fp.name})
    if (HH / "plugins").exists():
        for d in sorted((HH / "plugins").iterdir()):
            if d.is_dir():
                for fp in sorted(d.glob("*.md"))[:4] + sorted(d.glob("*.yaml"))[:2]:
                    hf.append({"title": "plugins / " + d.name + " / " + fp.name, "root": "home",
                               "rel": hrel + "/plugins/" + d.name + "/" + fp.name})
    if (HH / "cron" / "jobs.json").exists():
        hf.append({"title": "cron / jobs.json", "root": "home", "rel": hrel + "/cron/jobs.json"})
    if hf:
        orbs.append({"name": "Main Brain (Hermes)", "files": hf})
    return orbs


def files(root="workspace", rel=""):
    base = FILE_ROOTS.get(root, WORKSPACE).resolve()
    target = (base / rel).resolve()
    if target != base and base not in target.parents:
        return {"error": "outside root"}
    if not target.exists():
        return {"error": "not found"}
    if target.is_file():
        try:
            txt = target.read_text(encoding="utf-8", errors="ignore")[:6000]
        except Exception:
            txt = "(binary or unreadable)"
        return {"type": "file", "name": target.name, "content": txt}
    entries = []
    try:
        for p in sorted(target.iterdir(), key=lambda x: (x.is_file(), x.name.lower())):
            if p.name.startswith("."):
                continue
            entries.append({"name": p.name, "dir": p.is_dir(),
                            "size": p.stat().st_size if p.is_file() else None})
    except Exception:
        pass
    return {"type": "dir", "root": root, "rel": rel, "entries": entries}


def _cfg():
    try:
        import yaml
        return yaml.safe_load((HERMES_HOME / "config.yaml").read_text(encoding="utf-8")) or {}
    except Exception:
        return {}


def assistant():
    c = _cfg()
    tts = c.get("tts") or {}
    prov = tts.get("provider")
    pvoice = ((tts.get("providers") or {}).get(prov) or {}).get("voice")
    voice = c.get("voice") or {}
    stt = c.get("stt") or {}
    model = c.get("model") or {}
    return {"tts_provider": prov, "tts_voice": pvoice or tts.get("voice"),
            "auto_tts": voice.get("auto_tts"), "submit_mode": voice.get("submit_mode"),
            "stt_provider": stt.get("provider"), "stt_model": (stt.get("local") or {}).get("model"),
            "wake_word": (c.get("wake_word") or {}).get("enabled"),
            "model": model.get("default"), "provider": model.get("provider")}


def account():
    conn = {}
    try:
        conn = json.loads((HERE / "connections.json").read_text(encoding="utf-8"))
    except Exception:
        pass
    model = (_cfg().get("model") or {})
    return {"profile": {"name": "GideoNatrix", "scope": "local · Jarvis"},
            "connected": [k for k, v in conn.items() if v],
            "available": [k for k, v in conn.items() if not v],
            "model": model.get("default"), "provider": model.get("provider")}


def platforms():
    perf = {}
    try:
        perf = json.loads((HERE / "video_perf.json").read_text(encoding="utf-8"))
    except Exception:
        pass
    out = []
    for p in PLATFORMS:
        pd = perf.get(p["id"]) or {}
        out.append({"id": p["id"], "name": p["name"], "login": p["login"], "color": p["color"],
                    "connected": pd.get("connected", False), "last_sync": pd.get("last_sync"),
                    "videos": pd.get("videos", [])})
    return {"mode": "login", "platforms": out,
            "note": "Log in to each platform in your browser, then Sync pulls your real views and watch-time automatically. No API keys needed."}


JARVIS_API = "http://127.0.0.1:8642"
CONV_FILE = HERE / "jarvis-conversations.json"


def _api_key():
    try:
        for line in (HERMES_HOME / ".env").read_text(encoding="utf-8").splitlines():
            if line.startswith("API_SERVER_KEY="):
                return line.split("=", 1)[1].strip()
    except Exception:
        pass
    return ""


def _japi(method, path, body=None, timeout=240):
    req = urllib.request.Request(
        JARVIS_API + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": "Bearer " + _api_key(), "Content-Type": "application/json"},
        method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def _conv_load():
    try:
        return json.loads(CONV_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"active": None, "convs": [], "folders": ["General"]}


def _conv_save(d):
    CONV_FILE.write_text(json.dumps(d, indent=1), encoding="utf-8")


WMO = {0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "rime fog",
       51: "light drizzle", 53: "drizzle", 55: "dense drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
       66: "freezing rain", 67: "heavy freezing rain", 71: "light snow", 73: "snow", 75: "heavy snow",
       77: "snow grains", 80: "light showers", 81: "showers", 82: "violent showers", 85: "snow showers",
       86: "heavy snow showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with heavy hail"}


def jarvis_weather(q=""):
    """Fast current weather via Open-Meteo (no API key). Location: named place or IP."""
    lat = lon = None
    city = None
    m = re.search(r"(?:in|for|at)\s+([A-Za-z][A-Za-z\s]{1,38})", q)
    if m:
        place = m.group(1).strip()
        try:
            gurl = ("https://geocoding-api.open-meteo.com/v1/search?name=" + urllib.parse.quote(place)
                    + "&count=1&language=en&format=json")
            with urllib.request.urlopen(gurl, timeout=8) as r:
                g = json.load(r)
            res = g.get("results") or []
            if res:
                lat, lon = res[0]["latitude"], res[0]["longitude"]
                city = res[0]["name"] + (", " + res[0]["country"] if res[0].get("country") else "")
        except Exception:
            pass
    if lat is None:
        # User's home city is Johannesburg (IP geolocation mis-resolves to Cape Town).
        lat, lon, city = -26.2041, 28.0473, "Johannesburg, South Africa"
    if lat is None:
        return {"error": "I couldn't pin down your location — try 'weather in <city>'."}
    try:
        furl = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s"
                "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m"
                "&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1") % (lat, lon)
        with urllib.request.urlopen(furl, timeout=10) as r:
            w = json.load(r)
        c, d = w["current"], w["daily"]
        return {"city": city, "temp": c["temperature_2m"], "feels": c["apparent_temperature"],
                "humidity": c["relative_humidity_2m"], "wind": c["wind_speed_10m"],
                "condition": WMO.get(c["weather_code"], "unknown"),
                "max": d["temperature_2m_max"][0], "min": d["temperature_2m_min"][0]}
    except Exception as e:
        return {"error": "Weather lookup failed: %s" % e}


_ACTIVITY = {"steps": [], "done": True}


def _act(msg):
    _ACTIVITY["steps"].append(msg)
    _ACTIVITY["done"] = False


def route_dashboard_task(text, session_id):
    """Ask the shared intent router to queue work, then wake Natrix once.
    The router owns idempotency; this endpoint never pretends a bot is working.
    """
    if not text or not INTENT_ROUTER.is_file():
        return None
    try:
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        proc = subprocess.run([os.sys.executable, str(INTENT_ROUTER), "--text", text,
                               "--source", "hermes-dashboard", "--session-id", str(session_id or "")],
                              cwd=str(COMPANY_ROOT), capture_output=True, text=True, timeout=15,
                              creationflags=flags)
        result = json.loads((proc.stdout or "{}").strip().splitlines()[-1])
        if result.get("queued"):
            if result.get("orchestrated"):
                plan = result.get("plan") or []
                _act("Natrix planned a %d-specialist workflow: %s…" % (len(plan), " → ".join(plan)))
                # Start only stage-one tasks. Natrix's daemon releases dependent
                # specialists after their prerequisites have completed successfully.
                for item in result.get("subtasks") or []:
                    if item.get("depends_on"):
                        continue
                    dispatch_cmd = [os.sys.executable, str(NATRIX_BOT), "dispatch",
                                    "--bot", item["bot"], "--task-id", str(item["task_id"])]
                    subprocess.Popen(dispatch_cmd, cwd=str(COMPANY_ROOT),
                                     creationflags=flags | getattr(subprocess, "DETACHED_PROCESS", 0),
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                _act("Natrix assigned this to %s and sent them to their desk…" % result["bot"].title())
                # Dispatch the exact task created for this message, not an older queue item.
                dispatch_cmd = [os.sys.executable, str(NATRIX_BOT), "dispatch",
                                "--bot", result["bot"], "--task-id", str(result["task_id"])]
                if result.get("handoff_id") is not None:
                    dispatch_cmd += ["--handoff-id", str(result["handoff_id"])]
                subprocess.Popen(dispatch_cmd, cwd=str(COMPANY_ROOT),
                                 creationflags=flags | getattr(subprocess, "DETACHED_PROCESS", 0),
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return result
    except Exception as exc:
        return {"error": "routing unavailable: " + str(exc)}


def _is_conversational_build_request(text):
    """Recognize clear creation requests; questions and explanations stay in normal chat."""
    value = str(text or "").strip()
    if not value or re.search(r"\b(how do i|how can i|what is|explain|tell me about|should i|dont|do not)\b", value, re.I):
        return False
    action = re.search(r"\b(create|build|develop|make|design and build|develop for me)\b", value, re.I)
    # Include common small-site deliverables as well as application categories.
    # "homepage"/"beatstore" were previously missed, causing a build request to
    # fall through to the ordinary router and be marked processed without a project.
    target = re.search(
        r"\b(website|web site|webpage|web page|homepage|home page|landing page|"
        r"online store|e-?commerce|beat ?store|storefront|shop page|site|"
        r"web app|application|software|video game|game|dashboard|API|automation|"
        r"script|tool|platform|prototype)\b", value, re.I)
    return bool(action and target)


def _hermes_intake_confirmed(result, tracking):
    """Only acknowledge a Hermes build after its task queue AND project tracking exist."""
    return bool(
        isinstance(result, dict)
        and (result.get("queued") or result.get("duplicate"))
        and isinstance(tracking, dict)
        and tracking.get("tracked") is True
        and tracking.get("project_id")
    )


def _conversational_build_project(text, session_id, message_key=""):
    """Turn a clear chat build request into a reviewed, tracked local team project."""
    import hashlib
    objective = str(text or "").strip()
    if len(objective) > 4500:
        raise ValueError("Build brief is too long. Please keep it under 4,500 characters.")
    # The contract makes the creative and development stages explicit so the
    # existing router forms a real dependent team for a single-sentence request.
    subject = re.sub(r"^.*?\b(?:for me|to)\b", "", objective, flags=re.I).strip(" .!?")
    subject = subject[:70] or objective[:70]
    project_name = (subject[:1].upper() + subject[1:])[:100]
    spec = {
        "project_name": project_name,
        "objective": objective,
        "deliverables": [
            "A working local implementation of the requested website, app, game or tool",
            "All source files and required assets saved in a dedicated Development project folder",
            "A build report with exact file paths, run instructions and verification results"
        ],
        "acceptance_criteria": [
            "The requested core experience is implemented, not merely described in a plan",
            "The project can be launched locally using documented steps",
            "The specialist reports real files and verification evidence; no fabricated completion claims"
        ]
    }
    routing_objective = "Design the visual direction and build a website or application based on this request: " + objective
    _act("Turning your request into a tracked local project…")
    planning_brief = _pilot_planning_brief(routing_objective, spec)
    _act("Selecting specialists and checking project launch readiness…")
    preview = INTENT_ROUTER_MODULE.preview_project_plan(planning_brief)
    readiness = assess_project_pilot_readiness(preview, spec)
    if not preview.get("can_queue") or not readiness.get("can_queue"):
        reasons = [x.get("message", "") for x in readiness.get("blockers", [])]
        return {"error": "I couldn't safely form a launchable specialist team: " + "; ".join(reasons),
                "build_mode": True, "readiness": readiness, "preview": preview}
    signature = review_signature(planning_brief, spec, preview)
    normalized = re.sub(r"\s+", " ", objective).strip().lower()
    # A Hermes-session message timestamp makes polling idempotent while allowing a later identical request.
    key_prefix = "hermes-session-build" if message_key else "chat-build"
    queue_key = hashlib.sha256((key_prefix + "|" + str(session_id or "") + "|" + str(message_key or "") + "|" + normalized).encode("utf-8")).hexdigest()
    _act("Project checks passed. Queueing the specialist workflow…")
    result = INTENT_ROUTER_MODULE.route_message(
        planning_brief, source="natrix-conversational-build",
        session_id=str(session_id or "chat"), message_key=queue_key)
    tracking = None
    if result.get("queued") or result.get("duplicate"):
        tracking = register_approved_project(CLIPS_DB, brief=objective, queue_key=queue_key,
            result=result, preview=preview, pilot_spec=spec)
    if result.get("queued") and result.get("orchestrated"):
        _act("Natrix is starting the first specialist stage; dependent stages will unlock after their prerequisites pass…")
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(subprocess, "DETACHED_PROCESS", 0)
        for item in result.get("subtasks") or []:
            if item.get("depends_on"):
                continue
            cmd = [os.sys.executable, str(NATRIX_BOT), "dispatch", "--bot",
                   item["bot"], "--task-id", str(item["task_id"])]
            subprocess.Popen(cmd, cwd=str(COMPANY_ROOT), creationflags=flags,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    result.update({"build_mode": True, "project_name": project_name,
                   "project_objective": objective, "specialists": result.get("plan", []),
                   "execution_tracking": tracking, "readiness": readiness})
    return result


def jarvis_chat(message, session_id=None):
    qtext = message if isinstance(message, str) else " ".join(
        p.get("text", "") for p in message if isinstance(p, dict) and p.get("type") == "text")
    _ACTIVITY["steps"] = ["Understanding your request…"]
    _ACTIVITY["done"] = False
    d = _conv_load()
    # NEVER use local session IDs for gateway — they're separate namespaces.
    # Only use provided session_id (from dashboard) or create a fresh gateway session.
    if not session_id:
        import time, uuid
        unique_title = f"{qtext[:48]} (api_{int(time.time()*1000)%1000000}_{uuid.uuid4().hex[:4]})"
        s = _japi("POST", "/api/sessions", {"title": unique_title})
        session_id = (s.get("session") or {}).get("id")
    try:
        route = (_conversational_build_project(qtext, session_id) if _is_conversational_build_request(qtext)
                 else route_dashboard_task(qtext, session_id))
    except Exception as exc:
        route = {"error": "Conversational build could not be started: " + str(exc), "build_mode": True}
        _act(route["error"])
    # FAST PATH: weather — answer instantly from Open-Meteo, no slow model round-trip
    if re.search(r"\bweather\b|\bforecast\b|\btemperature\b|how (hot|cold)|will it rain", qtext, re.I):
        _act("Fetching live weather from Open-Meteo…")
        w = jarvis_weather(qtext)
        reply = w.get("error") or (
            "Right now in %s: %s, %.0f°C (feels like %.0f°C). Today's high %.0f°C, low %.0f°C. "
            "Humidity %d%%, wind %.0f km/h." % (w["city"], w["condition"], w["temp"], w["feels"],
                                               w["max"], w["min"], w["humidity"], w["wind"]))
        convs = d.setdefault("convs", [])
        entry = next((c for c in convs if c["id"] == session_id), None)
        if not entry:
            entry = {"id": session_id, "title": qtext[:60], "folder": "General"}
            convs.append(entry)
        entry["preview"] = reply[:120]
        entry["ts"] = datetime.now().isoformat(timespec="seconds")
        d["active"] = session_id
        _conv_save(d)
        _ACTIVITY["done"] = True
        return {"reply": reply, "session_id": session_id, "brain_hits": [], "fast": "weather", "route": route}
    # Fast scoped brain retrieval: pull the right section's notes so Jarvis answers
    # from them directly instead of searching everything (emails/plugins/etc).
    brain_hits, send_msg = [], message
    _act("Searching your brain for the right section…")
    try:
        hits = brain_search(qtext, limit=4)
        if hits and hits[0]["score"] >= 10:
            _act("Found %d relevant notes in '%s'" % (min(len(hits), 3), hits[0]["section"]))
            blocks = []
            for h in hits[:3]:
                try:
                    body = (VAULT / h["path"]).read_text(encoding="utf-8", errors="ignore")[:1400]
                except Exception:
                    body = h["snippet"]
                blocks.append("### " + h["path"] + "\n" + body)
                brain_hits.append(h["path"])
            send_msg = ("You are Jarvis. Answer the user's question using ONLY the notes below — they are the "
                        "right section of my Obsidian brain. Do not search elsewhere or invent facts. "
                        "Be clear, concise and factual; if the notes lack the answer, say so.\n\n"
                        + "\n\n---\n\n".join(blocks) + "\n\n---\nUser question: " + qtext + "\nAnswer:")
    except Exception:
        pass
    if not brain_hits:
        _act("No strong brain match — using the model's own knowledge")
    _act("Thinking it through with the model…")
    r = _japi("POST", "/api/sessions/%s/chat" % session_id, {"message": send_msg})
    reply = ((r.get("message") or {}).get("content")) or r.get("final_response") or ""
    _ACTIVITY["done"] = True
    convs = d.setdefault("convs", [])
    entry = next((c for c in convs if c["id"] == session_id), None)
    if not entry:
        entry = {"id": session_id, "title": qtext[:60], "folder": "General"}
        convs.append(entry)
    entry["preview"] = reply[:120]
    entry["ts"] = datetime.now().isoformat(timespec="seconds")
    d["active"] = session_id
    _conv_save(d)
    return {"reply": reply, "session_id": session_id, "brain_hits": brain_hits, "route": route}

def jarvis_history():
    """Bidirectional sync: the gateway session store is the source of truth, so
    Hermes desktop/CLI sessions (local-*) AND dashboard sessions (api_*) all show
    here. Local registry only contributes folder organization."""
    d = _conv_load()
    folder_by_id = {c["id"]: c.get("folder", "General") for c in d.get("convs", [])}
    title_by_id = {c["id"]: c.get("title") for c in d.get("convs", [])}
    convs = []
    try:
        offset = 0
        for _ in range(2):
            r = _japi("GET", "/api/sessions?limit=100&offset=%d" % offset)
            data = r.get("data", [])
            for x in data:
                if x.get("hidden") or x.get("is_internal_child") or x.get("source") == "cron":
                    continue  # cron job runs are automations, not conversations (Hermes hides them)
                sid = x.get("id"); mc = x.get("message_count", 0)
                title = x.get("title") or title_by_id.get(sid) or (x.get("preview") or "")[:60]
                if not title and mc == 0:
                    continue  # skip empty stubs
                la = x.get("last_active") or x.get("started_at")
                try: ts = datetime.fromtimestamp(float(la)).isoformat(timespec="seconds")
                except Exception: ts = ""
                convs.append({"id": sid, "title": title or "(untitled)",
                              "folder": folder_by_id.get(sid, "General"),
                              "preview": (x.get("preview") or "")[:120], "ts": ts,
                              "source": "dashboard" if sid.startswith("api_") else "hermes",
                              "message_count": mc})
            if not r.get("has_more") or not data:
                break
            offset += len(data)
    except Exception:
        convs = d.get("convs", [])
    convs.sort(key=lambda c: c.get("ts", ""), reverse=True)
    return {"active": d.get("active"), "convs": convs, "folders": d.get("folders", ["General"])}


def jarvis_new():
    d = _conv_load()
    s = _japi("POST", "/api/sessions", {})
    sid = (s.get("session") or {}).get("id")
    d["active"] = sid
    _conv_save(d)
    return {"session_id": sid}


def jarvis_resume(session_id):
    d = _conv_load()
    d["active"] = session_id
    _conv_save(d)
    out = []
    try:
        m = _japi("GET", "/api/sessions/%s/messages" % session_id)
        msgs = m.get("messages") or m.get("data") or []
        for x in msgs:
            if x.get("role") in ("user", "assistant"):
                c = x.get("content")
                if isinstance(c, list):
                    c = " ".join(p.get("text", "") for p in c if isinstance(p, dict))
                out.append({"role": x.get("role"), "content": c or ""})
    except Exception:
        pass
    return {"session_id": session_id, "messages": out}


def jarvis_delete(session_id):
    d = _conv_load()
    try:
        _japi("DELETE", "/api/sessions/%s" % session_id)
    except Exception:
        pass
    d["convs"] = [c for c in d.get("convs", []) if c["id"] != session_id]
    if d.get("active") == session_id:
        d["active"] = None
    _conv_save(d)
    return {"ok": True}


def jarvis_folder(session_id, folder):
    d = _conv_load()
    if folder and folder not in d.setdefault("folders", ["General"]):
        d["folders"].append(folder)
    entry = next((c for c in d.get("convs", []) if c["id"] == session_id), None)
    if entry is None:
        entry = {"id": session_id, "title": "", "folder": folder}
        d.setdefault("convs", []).append(entry)
    entry["folder"] = folder
    _conv_save(d)
    return {"ok": True, "folders": d["folders"]}


def jarvis_rename(session_id, title):
    d = _conv_load()
    try:
        _japi("PATCH", "/api/sessions/%s" % session_id, {"title": title})
    except Exception:
        pass
    for c in d.get("convs", []):
        if c["id"] == session_id:
            c["title"] = title
    _conv_save(d)
    return {"ok": True}


def jarvis_voice(text, voice="narrator"):
    req = urllib.request.Request(
        "http://127.0.0.1:8767/tts",
        data=json.dumps({"text": text, "voice": voice}).encode(),
        headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def jarvis_models():
    d = _japi("GET", "/api/model/options")
    # Surface local Ollama models as a "Local" group (via aliases so the gateway routes to ollama)
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/v1/models", timeout=5) as r:
            local = [m["id"] for m in json.load(r).get("data", [])]
        if local:
            d.setdefault("providers", []).append(
                {"name": "Local (Ollama)", "models": ["local-" + m.split(":")[0] for m in local]})
    except Exception:
        pass
    return d


def jarvis_set_model(session_id, model):
    return _japi("POST", "/api/sessions/%s/model" % session_id, {"model": model})


def jarvis_voices():
    try:
        with urllib.request.urlopen("http://127.0.0.1:8767/health", timeout=5) as r:
            return json.load(r).get("voices", ["narrator"])
    except Exception:
        return ["narrator"]


_whisper = None


def _get_whisper():
    global _whisper
    if _whisper is None:
        import os
        try:
            import torch
            os.add_dll_directory(str(Path(torch.__file__).parent / "lib"))
        except Exception:
            pass
        from faster_whisper import WhisperModel
        try:
            _whisper = WhisperModel("turbo", device="cuda", compute_type="float16")
        except Exception:
            _whisper = WhisperModel("turbo", device="cpu", compute_type="int8")
    return _whisper


def jarvis_stt(audio_bytes):
    import tempfile
    m = _get_whisper()
    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as f:
        f.write(audio_bytes)
        path = f.name
    try:
        segs, info = m.transcribe(path, language="en", vad_filter=True)
        text = " ".join(s.text.strip() for s in segs).strip()
    finally:
        Path(path).unlink(missing_ok=True)
    return {"text": text}


# ── OmniVoice power toggle (dashboard topbar button) ──────────────────
# OFF writes D:/OmniVoice/VOICE_OFF (the patched watchdog respects it) and
# kills the server on 8767, freeing GPU/RAM. ON removes the flag and starts
# the server detached; model load takes ~60s.
VOICE_OFF = Path("D:/OmniVoice/VOICE_OFF")
VOICE_PY = r"D:\OmniVoice\.venv\Scripts\pythonw.exe"
VOICE_SERVER = r"D:\OmniVoice\omnivoice_server.py"
VOICE_LOG = r"D:\OmniVoice\server.log"
_NOWIN = 0x08000000


def voice_state():
    paused = VOICE_OFF.exists()
    up = _http_ok("http://127.0.0.1:8767/health")
    return {"on": up and not paused, "up": up, "paused": paused}


def _voice_pid():
    try:
        out = subprocess.run(["netstat", "-ano"], capture_output=True, text=True,
                             creationflags=_NOWIN).stdout
        for line in out.splitlines():
            if ":8767" in line and "LISTENING" in line:
                return int(line.split()[-1])
    except Exception:
        pass
    return None


def _kill_all_voice():
    """Kill every omnivoice_server process (binders AND still-loading ones)."""
    ps = ("Get-CimInstance Win32_Process | Where-Object { $_.CommandLine "
          "-match 'omnivoice_serve[r]' } | ForEach-Object { "
          "Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }")
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-Command", ps],
                           capture_output=True, text=True, timeout=30,
                           creationflags=_NOWIN)
        return {"rc": r.returncode, "err": (r.stderr or "").strip()[:200]}
    except Exception as e:
        return {"exc": repr(e)}


def voice_toggle():
    st = voice_state()
    if st["paused"]:
        # Single-spawner design: just clear the flag; the watchdog starts the
        # server within ~15s. Never Popen here — that raced the watchdog and
        # left zombie servers that re-bound the port after an OFF kill.
        VOICE_OFF.unlink(missing_ok=True)
        return {"ok": True, "action": "starting", **voice_state()}
    VOICE_OFF.write_text("off", encoding="utf-8")
    diag = _kill_all_voice()
    return {"ok": True, "action": "stopped", "diag": diag, **voice_state()}


class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype):
        data = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.split("?")[0] == "/health":
            self._send(200, "ok", "text/plain")
        elif self.path.startswith("/state"):
            self._send(200, json.dumps(snapshot()), "application/json")
        elif self.path.split("?")[0] == "/obsidian":
            self._send(200, json.dumps(obsidian_graph()), "application/json")
        elif self.path.split("?")[0] == "/brain-search":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            res = brain_search(qs.get("q", [""])[0], qs.get("section", [None])[0],
                               int(qs.get("limit", ["6"])[0]))
            self._send(200, json.dumps({"results": res}), "application/json")
        elif self.path.split("?")[0] == "/weather":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(jarvis_weather(qs.get("q", [""])[0])), "application/json")
        elif self.path.split("?")[0] == "/jarvis-activity":
            self._send(200, json.dumps(_ACTIVITY), "application/json")
        elif self.path.split("?")[0] == "/studio":
            self._send(200, json.dumps(studio()), "application/json")
        elif self.path.split("?")[0] == "/youtube-sync":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(youtube_sync(qs.get("channel", ["UCdvlBTG8XsqVvC4qGfnWZoA"])[0])), "application/json")
        elif self.path.split("?")[0] == "/youtube-channels":
            self._send(200, json.dumps(youtube_channels()), "application/json")
        elif self.path.split("?")[0] == "/youtube-add-channel":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(youtube_add_channel(qs.get("id", [""])[0])), "application/json")
        elif self.path.split("?")[0] == "/youtube-remove-channel":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(youtube_remove_channel(qs.get("id", [""])[0])), "application/json")
        elif self.path.split("?")[0] == "/youtube-sync-all":
            self._send(200, json.dumps(youtube_sync_all()), "application/json")
        elif self.path.split("?")[0] == "/clips-media":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            p = _safe_media_path((qs.get("path") or [""])[0])
            ctypes = {".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
                      ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
                      ".json": "application/json"}
            if p is None or p.suffix.lower() not in ctypes:
                self._send(404, "not found", "text/plain")
                return
            size = p.stat().st_size
            start, end, partial = 0, size - 1, False
            rng = self.headers.get("Range")
            if rng and rng.startswith("bytes="):
                try:
                    a, b = rng[6:].split(",")[0].strip().split("-")
                    if a:
                        start = int(a); end = int(b) if b else size - 1
                    elif b:
                        start = max(0, size - int(b)); end = size - 1
                    end = min(end, size - 1)
                    partial = start > 0 or end < size - 1
                except Exception:
                    start, end, partial = 0, size - 1, False
            length = end - start + 1
            self.send_response(206 if partial else 200)
            self.send_header("Content-Type", ctypes[p.suffix.lower()])
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            if partial:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            with open(p, "rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(262144, remaining))
                    if not chunk:
                        break
                    try:
                        self.wfile.write(chunk)
                    except (BrokenPipeError, ConnectionResetError):
                        break
                    remaining -= len(chunk)
            return
        elif self.path.split("?")[0] == "/team-memory":
            try:
                self._send(200, json.dumps(TEAM_MEMORY.dashboard_data(), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}), "application/json")
        elif self.path.split("?")[0] == "/team-memory/execution":
            try:
                self._send(200, json.dumps(execution_overview(CLIPS_DB), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}), "application/json")
        elif self.path.split("?")[0] == "/team-memory/completion":
            try:
                self._send(200, json.dumps(completion_overview(CLIPS_DB), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}), "application/json")
        elif self.path.split("?")[0] == "/team-memory/qa":
            try:
                result = qa_overview(CLIPS_DB)
                result["tests"] = test_profiles_overview(CLIPS_DB)
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}), "application/json")
        elif self.path.split("?")[0] == "/team-memory/changes":
            try:
                self._send(200, json.dumps(change_intelligence_overview(CLIPS_DB), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/team-memory/change-review":
            try:
                self._send(200, json.dumps(change_review_overview(CLIPS_DB), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/team-memory/health":
            try:
                self._send(200, json.dumps(project_health_overview(CLIPS_DB), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/team-memory/workflow":
            try:
                self._send(200, json.dumps(workflow_overview(CLIPS_DB), ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/team-memory/accountability":
            try:
                data = accountability_overview(CLIPS_DB, TEAM_MEMORY.MEMORY_DB)
                self._send(200, json.dumps(data, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/team-memory/reliability":
            try:
                data = reliability_overview(CLIPS_DB, TEAM_MEMORY.MEMORY_DB)
                self._send(200, json.dumps(data, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/team-project-intelligence":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            brief = qs.get("brief", [""])[0]
            result = analyze_project_combinations(TEAM_MEMORY.MEMORY_DB, brief)
            self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/command-centre":
            self._send(200, json.dumps(command_centre()), "application/json")
        elif self.path.split("?")[0] == "/team-recommendations":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            kind = qs.get("kind", [""])[0]
            brief = qs.get("brief", [""])[0]
            self._send(200, json.dumps(team_recommendations(kind, brief), ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/bot-tasks":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(bot_tasks(qs.get("bot",[""])[0], qs.get("status",["done"])[0], int(qs.get("limit",["25"])[0]))), "application/json")
        elif self.path.split("?")[0] == "/task-timeline":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            try:
                task_id = int(qs.get("task_id", ["0"])[0])
                if task_id <= 0:
                    raise ValueError("A valid task_id is required.")
                conn = sqlite3.connect(f"file:{CLIPS_DB}?mode=ro", uri=True, timeout=3)
                conn.row_factory = sqlite3.Row
                task = conn.execute("SELECT id,bot,kind,status,created_at,updated_at,attempts,error,result FROM tasks WHERE id=?", (task_id,)).fetchone()
                archived = False
                archived_events = []
                if not task:
                    archive_row = conn.execute(
                        "SELECT reset_at,task_json FROM task_reset_archive WHERE task_id=? ORDER BY archive_id DESC LIMIT 1",
                        (task_id,)).fetchone() if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='task_reset_archive'").fetchone() else None
                    if not archive_row:
                        conn.close()
                        self._send(404, json.dumps({"ok":False,"error":"Task not found"}), "application/json")
                        return
                    archived_data = json.loads(archive_row["task_json"])
                    archived_events = archived_data.pop("_timeline_events", [])
                    task = {k: archived_data.get(k) for k in ("id","bot","kind","status","created_at","updated_at","attempts","error","result")}
                    task["archived_at"] = archive_row["reset_at"]
                    archived = True
                events = archived_events if archived else ([dict(x) for x in conn.execute(
                    "SELECT id,ts,event,from_status,to_status,actor,detail FROM task_events WHERE task_id=? ORDER BY id ASC LIMIT 200",
                    (task_id,)).fetchall()] if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='task_events'").fetchone() else [])
                conn.close()
                task_data = dict(task)
                if not events:
                    events = [{"id":0,"ts":task_data.get("created_at"),"event":"Task history baseline","from_status":None,
                               "to_status":"pending","actor":"legacy","detail":"Detailed event tracking begins with this upgrade. Earlier execution steps were not recorded."}]
                self._send(200, json.dumps({"ok":True,"task":task_data,"events":events,"archived":archived}, ensure_ascii=False, default=str), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}), "application/json")
        elif self.path.split("?")[0] == "/active-tasks":
            self._send(200, json.dumps(active_tasks_map()), "application/json")
        elif self.path.split("?")[0] == "/ck-status":
            # Supervisor's view of the Clips Kitty engine, for the desk panel:
            # distinguishes "restarting" / "backing off" from "up but no LLM".
            _st = Path(r"C:\Users\GideoNatrix\clips-company\logs\clipskitty-status.json")
            try:
                body = _st.read_bytes()
                self._send(200, body, "application/json")
            except Exception:
                self._send(404, json.dumps({"error": "no watchdog status yet",
                                           "engine_up": _http_ok("http://127.0.0.1:8765/health")}),
                           "application/json")
        elif self.path.split("?")[0] == "/launch":
            # Spawn a known desktop app for the dashboard (e.g. the real
            # Clips Kitty Electron app). Allowlist only; detached process.
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            which = qs.get("app", [""])[0]
            launchers = {
                "clips": (r"C:\Users\GideoNatrix\clips-studio-src\ui\node_modules\electron\dist\electron.exe",
                          r"C:\Users\GideoNatrix\clips-studio-src\ui"),
            }
            if which not in launchers:
                self._send(404, json.dumps({"error": "unknown app"}), "application/json"); return
            exe, cwd = launchers[which]
            if not Path(exe).is_file():
                self._send(500, json.dumps({"error": "launcher missing"}), "application/json"); return
            try:
                flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0) | getattr(subprocess, "DETACHED_PROCESS", 0)
                subprocess.Popen([exe, "."], cwd=cwd, creationflags=flags,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 close_fds=True)
                self._send(200, json.dumps({"ok": True, "app": which}), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"error": str(e)}), "application/json")
        elif self.path.split("?")[0] == "/ck":
            # Same-origin proxy to the Clips Kitty engine. :8765 sends no
            # Access-Control-Allow-Origin, so a browser fetch from :8768 is
            # blocked; proxying keeps the panel free of CORS and auth changes.
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            path = qs.get("path", ["/videos"])[0].lstrip("/")
            # character filter + traversal rejection (not an allowlist: any
            # engine route is proxied, but ".." / "\" / empty can't be used)
            if not re.match(r"^[A-Za-z0-9_\-/.]+$", path) or ".." in path or "\\" in path:
                self._send(400, json.dumps({"error": "bad path"}), "application/json"); return
            try:
                with urllib.request.urlopen("http://127.0.0.1:8765/" + path, timeout=8) as r:
                    self._send(200, r.read(), r.headers.get("content-type", "application/json"))
            except Exception as e:
                self._send(502, json.dumps({"error": str(e)}), "application/json")
        elif self.path.split("?")[0] == "/system-perf":
            self._send(200, json.dumps(system_perf()), "application/json")
        elif self.path.split("?")[0] == "/currency":
            self._send(200, json.dumps(currency()), "application/json")
        elif self.path.split("?")[0] == "/currency-history":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(currency_history(int(qs.get("days",["30"])[0]))), "application/json")
        elif self.path.split("?")[0] == "/bh":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            body, ct = bh_proxy(qs.get("path", ["/config"])[0])
            self._send(200, body, ct)
        elif self.path.split("?")[0] == "/revenue/integrations":
            self._send(200, json.dumps(REVENUE_CONNECTORS.status(), ensure_ascii=False), "application/json")
        elif self.path.split("?")[0] == "/revenue/connect-url":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            try:
                url = REVENUE_CONNECTORS.connect_url(qs.get("provider", [""])[0])
                self._send(200, json.dumps({"ok": True, "url": url}), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok": False, "error": str(e)}), "application/json")
        elif self.path.split("?")[0].startswith("/revenue/oauth/") and self.path.split("?")[0].endswith("/callback"):
            provider = self.path.split("?")[0].split("/")[-2]
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            try:
                account = REVENUE_CONNECTORS.oauth_callback(provider, qs)
                initial_sync = REVENUE_CONNECTORS.sync_provider(provider)
                safe_account = __import__("html").escape(str(account))
                sync_message = "Initial sync complete." if initial_sync.get("ok") else "Connected; first sync needs attention: " + str(initial_sync.get("error", "unknown issue"))
                safe_sync = __import__("html").escape(sync_message)
                page = "<!doctype html><meta charset='utf-8'><title>Revenue connected</title><body style='font:16px Segoe UI;background:#101014;color:#eee;padding:40px'><h2>Connection successful</h2><p>" + safe_account + " is connected.</p><p>" + safe_sync + "</p><script>setTimeout(()=>location.href='http://127.0.0.1:8768/?view=revenue',2200)</script></body>"
                self._send(200, page, "text/html; charset=utf-8")
            except Exception as e:
                self._send(400, "<h2>Connection failed</h2><p>" + str(e) + "</p><a href='http://127.0.0.1:8768/'>Return to dashboard</a>", "text/html; charset=utf-8")
        elif self.path.split("?")[0] == "/revenue":
            self._send(200, json.dumps(revenue_summary()), "application/json")
        elif self.path.split("?")[0] == "/session-stream":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._send(200, json.dumps(session_stream(qs.get("session_id",[""])[0], int(qs.get("limit",["50"])[0]))), "application/json")
        elif self.path.split("?")[0] == "/session-activity":
            self._send(200, json.dumps(session_activity()), "application/json")
        elif self.path.split("?")[0] == "/work":
            self._send(200, json.dumps(work_mode()), "application/json")
        elif self.path.split("?")[0] == "/voice-state":
            self._send(200, json.dumps(voice_state()), "application/json")
        elif self.path.startswith("/bots"):
            self._send(200, json.dumps(bots_office()), "application/json")
        elif self.path.split("?")[0] == "/office/apps":
            self._send(200, json.dumps(abilities_registry()), "application/json")
        elif self.path.split("?")[0] == "/office/market":
            self._send(200, json.dumps({"market": market_catalog()}), "application/json")
        elif self.path.split("?")[0] == "/office/desks":
            lv, ws = _workstation_props()
            desks = _desk_map()
            taken = set()
            for k, v in desks.items():
                if k.startswith("_") or not isinstance(v, dict):
                    continue
                # Prefer the actual workstation assignment; a stool/chair seat
                # must not hide the desk that the agent works at.
                r = v.get("work") or v.get("seat")
                if r:
                    taken.add(r)
            free = [f'{w["t"]}@{w["x"]},{w["y"]}' for w in ws if f'{w["t"]}@{w["x"]},{w["y"]}' not in taken]
            self._send(200, json.dumps({"desks": {k: v for k, v in desks.items() if not k.startswith("_")},
                                        "free_workstations": free}), "application/json")
        elif self.path.startswith("/analytics"):
            self._send(200, json.dumps(analytics()), "application/json")
        elif self.path.startswith("/workflows"):
            self._send(200, json.dumps(workflows()), "application/json")
        elif self.path.split("?")[0] == "/brain-files":
            self._send(200, json.dumps(brain_files()), "application/json")
        elif self.path.startswith("/files"):
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(self.path).query)
            self._send(200, json.dumps(files(q.get("root", ["workspace"])[0], q.get("rel", [""])[0])), "application/json")
        elif self.path.startswith("/assistant"):
            self._send(200, json.dumps(assistant()), "application/json")
        elif self.path.startswith("/account"):
            self._send(200, json.dumps(account()), "application/json")
        elif self.path.startswith("/platforms"):
            self._send(200, json.dumps(platforms()), "application/json")
        elif self.path.startswith("/jarvis-history"):
            self._send(200, json.dumps(jarvis_history()), "application/json")
        elif self.path.startswith("/jarvis-resume"):
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(self.path).query)
            self._send(200, json.dumps(jarvis_resume(q.get("session_id", [""])[0])), "application/json")
        elif self.path.startswith("/jarvis-models"):
            self._send(200, json.dumps(jarvis_models()), "application/json")
        elif self.path.startswith("/jarvis-voices"):
            self._send(200, json.dumps(jarvis_voices()), "application/json")
        raw = self.path.split("?")[0]
        if raw in ("/", "/index.html", "/app.html"):
            self._send(200, HTML.read_text(encoding="utf-8"), "text/html; charset=utf-8")
            return
        p = raw.lstrip("/")
        ext = Path(p).suffix.lower()
        if ext in STATIC_TYPES:
            f = (HERE / p).resolve()
            try:
                f.relative_to(HERE)
            except ValueError:
                self._send(404, "not found", "text/plain")
                return
            if not f.is_file():
                self._send(404, "not found", "text/plain")
                return
            self._send(200, f.read_bytes(), STATIC_TYPES[ext])
            return
        self._send(404, "not found", "text/plain")

    def do_POST(self):
        if self.path.split("?")[0] == "/ckx":
            # POST-capable sibling of /ck: same path guard, forwards method +
            # JSON body to the engine so review/upload actions stay same-origin.
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            path = qs.get("path", [""])[0].lstrip("/")
            if not re.match(r"^[A-Za-z0-9_\-/.]+$", path) or ".." in path or "\\" in path:
                self._send(400, json.dumps({"error": "bad path"}), "application/json"); return
            n = int(self.headers.get("Content-Length", 0) or 0)
            data = self.rfile.read(n) if n else None
            req = urllib.request.Request(
                "http://127.0.0.1:8765/" + path, data=data,
                method=self.headers.get("X-Ck-Method", "POST"),
                headers={"Content-Type": self.headers.get("Content-Type", "application/json")},
            )
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    self._send(200, r.read(), r.headers.get("content-type", "application/json"))
            except urllib.error.HTTPError as e:
                self._send(e.code, e.read(), e.headers.get("content-type", "application/json"))
            except Exception as e:
                self._send(502, json.dumps({"error": str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/open-folder":
            n = int(self.headers.get("Content-Length", 0) or 0)
            b = json.loads(self.rfile.read(n) or b"{}")
            p = _safe_media_path(b.get("path", ""))
            if p is None:
                self._send(400, json.dumps({"error": "path missing or outside allowed folders"}), "application/json")
                return
            folder = p if p.is_dir() else p.parent
            subprocess.Popen(["explorer", str(folder)])
            self._send(200, json.dumps({"ok": True, "opened": str(folder)}), "application/json")
            return
        if self.path.split("?")[0] == "/hermes-session-intake":
            # Loopback-only bridge: Hermes GUI sessions use the same Natrix build
            # orchestration as Office chat, without creating a second chat reply.
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                message = str(body.get("message", "") or "").strip()
                session_id = str(body.get("session_id", "") or "")
                message_key = str(body.get("message_key", "") or "")
                if not _is_conversational_build_request(message):
                    self._send(200, json.dumps({"ok": True, "handled": False, "ignored": True}), "application/json")
                    return
                result = _conversational_build_project(message, session_id, message_key=message_key)
                tracking = result.get("execution_tracking") if isinstance(result, dict) else None
                accepted = _hermes_intake_confirmed(result, tracking)
                response = {"ok": accepted, "handled": True, "accepted": accepted,
                            "result": result}
                if not accepted:
                    response["error"] = (result.get("error") if isinstance(result, dict) else None) or (
                        (tracking or {}).get("reason") if isinstance(tracking, dict) else None
                    ) or "Natrix did not confirm a tracked project; the watchdog must retry."
                self._send(200 if accepted else 503,
                           json.dumps(response, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(503, json.dumps({"ok": False, "handled": True, "accepted": False,
                                           "error": str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/plan":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                objective = str(body.get("brief", "") or "").strip()
                spec = _normalize_pilot_spec(body.get("pilot_spec"), objective)
                planning_brief = _pilot_planning_brief(objective, spec)
                result = INTENT_ROUTER_MODULE.preview_project_plan(planning_brief)
                if spec:
                    readiness = assess_project_pilot_readiness(result, spec)
                    result["readiness"] = readiness
                    result["review_signature"] = review_signature(planning_brief, spec, result)
                    result["can_queue"] = bool(result.get("can_queue") and readiness.get("can_queue"))
                    if not readiness.get("can_queue"):
                        result.setdefault("notes", []).append(readiness.get("summary") or "Resolve the launch integrity blockers before queueing.")
                result["pilot_spec"] = spec
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/queue":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                brief = (body.get("brief") or "").strip()
                queue_key = (body.get("queue_key") or "").strip()
                pilot_spec = _normalize_pilot_spec(body.get("pilot_spec"), brief)
                planning_brief = _pilot_planning_brief(brief, pilot_spec)
                if not brief or not queue_key:
                    raise ValueError("Generate a plan first, then confirm queueing.")
                if len(brief) > 6000:
                    raise ValueError("Project brief is too long (maximum 6000 characters).")
                # Capture the exact reviewed plan before the existing approval action queues it.
                preview = INTENT_ROUTER_MODULE.preview_project_plan(planning_brief)
                if pilot_spec:
                    readiness = assess_project_pilot_readiness(preview, pilot_spec)
                    if not readiness.get("can_queue"):
                        raise ValueError("Project Pilot launch blocked: " + (readiness.get("summary") or "Resolve the preflight blockers and preview again."))
                    expected_signature = str(body.get("review_signature") or "").strip()
                    current_signature = review_signature(planning_brief, pilot_spec, preview)
                    if not expected_signature or expected_signature != current_signature:
                        raise ValueError("The specialist plan, forecast or project contract changed after your preview. Generate a fresh preview and review it again before queueing.")
                    reviewed_bots = [str(x.get("bot") or "") for x in (preview.get("stages") or [])]
                    dispatch_bots = INTENT_ROUTER_MODULE.plan_team(planning_brief)
                    if dispatch_bots != reviewed_bots:
                        raise ValueError("The live router no longer matches the reviewed specialist sequence. Generate a fresh preview before queueing.")
                result = INTENT_ROUTER_MODULE.route_message(planning_brief, source="office-planner",
                    session_id="office", message_key=queue_key)
                tracking = register_approved_project(CLIPS_DB, brief=brief, queue_key=queue_key,
                    result=result, preview=preview, pilot_spec=pilot_spec) if (result.get("queued") or result.get("duplicate")) else None
                self._send(200, json.dumps({"ok":True, **result,
                    "execution_tracking": tracking}, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/change-review/decision":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = decide_change_recommendation(CLIPS_DB,
                    body.get("recommendation_key", ""), body.get("decision", ""),
                    body.get("note", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/changes/capture":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = capture_project_changes(CLIPS_DB, body.get("project_id", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/qa/test-profile":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = save_test_profile(CLIPS_DB, body.get("project_id", ""),
                    body.get("stage", 0), body.get("project_root", ""),
                    body.get("executable", ""), body.get("argv", []),
                    body.get("timeout_seconds", 120), approved=body.get("approved") is True)
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/qa/test-repair":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = create_test_repair_task(CLIPS_DB, body.get("project_id", ""),
                    body.get("stage", 0), body.get("note", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/qa/baseline":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = set_project_test_baseline(CLIPS_DB, body.get("project_id", ""),
                    body.get("stage", 0), body.get("run_id", 0), body.get("version_label", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/qa/test-run":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = run_project_tests(CLIPS_DB, body.get("project_id", ""), body.get("stage", 0), body.get("version_label", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/qa/run":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = run_static_qa(CLIPS_DB, body.get("project_id", ""), body.get("stage", 0))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/qa/repair":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = create_repair_task(CLIPS_DB, body.get("project_id", ""),
                    body.get("stage", 0), body.get("note", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/completion/review":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = review_requirement(CLIPS_DB, body.get("project_id", ""),
                    body.get("requirement_id", ""), body.get("decision", ""), body.get("note", ""))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}, ensure_ascii=False), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/save":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                tags = body.get("tags") or []
                if isinstance(tags, str):
                    tags = [x.strip() for x in tags.split(",") if x.strip()]
                if body.get("id"):
                    mid = TEAM_MEMORY.update_memory(body["id"], body.get("kind","decision"),
                        body.get("title",""), body.get("body",""), body.get("project",""),
                        tags, body.get("confidence","verified"))
                else:
                    mid = TEAM_MEMORY.add_memory(body.get("kind","decision"), body.get("body",""),
                        body.get("title",""), body.get("project",""), tags, "user",
                        body.get("confidence","verified"))
                self._send(200, json.dumps({"ok":True,"id":mid}), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/delete":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                TEAM_MEMORY.delete_memory(body.get("id"))
                self._send(200, json.dumps({"ok":True}), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/team-memory/proposal-review":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
                result = TEAM_MEMORY.review_proposal(body.get("id"), body.get("action"),
                    body.get("title"), body.get("body"))
                TEAM_MEMORY.sync_obsidian()
                self._send(200, json.dumps(result), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok":False,"error":str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/bots-clear":
            n = int(self.headers.get("Content-Length", 0) or 0)
            b = json.loads(self.rfile.read(n) or b"{}")
            bot = b.get("bot")
            if not isinstance(bot, str) or not bot.strip() or bot.strip().lower() == "all":
                self._send(400, json.dumps({
                    "ok": False,
                    "error": "Bulk task reset is disabled. An explicit bot name is required."
                }), "application/json")
                return
            try:
                result = clear_bot_tasks(bot)
                self._send(200 if result.get("ok") else 400, json.dumps(result), "application/json")
            except Exception as e:
                self._send(500, json.dumps({"ok": False, "error": f"Reset failed safely: {e}"}), "application/json")
            return
        if self.path.split("?")[0] == "/revenue/config":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                b = json.loads(self.rfile.read(n) or b"{}")
                result = REVENUE_CONNECTORS.save_provider_credentials(
                    b.get("provider", ""), b.get("client_id", ""), b.get("client_secret", ""))
                self._send(200 if result.get("ok") else 400, json.dumps(result), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok": False, "error": str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/revenue/sync":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                b = json.loads(self.rfile.read(n) or b"{}")
                provider = b.get("provider", "all")
                result = REVENUE_CONNECTORS.sync_all() if provider == "all" else REVENUE_CONNECTORS.sync_provider(provider)
                self._send(200, json.dumps({"ok": True, "result": result}, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok": False, "error": str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/revenue/import":
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                b = json.loads(self.rfile.read(n) or b"{}")
                result = REVENUE_CONNECTORS.import_statement(
                    b.get("provider", ""), b.get("csv", ""), b.get("fx_rate"))
                self._send(200, json.dumps(result, ensure_ascii=False), "application/json")
            except Exception as e:
                self._send(400, json.dumps({"ok": False, "error": str(e)}), "application/json")
            return
        if self.path.split("?")[0] == "/revenue-add":
            n = int(self.headers.get("Content-Length", 0) or 0)
            b = json.loads(self.rfile.read(n) or b"{}")
            self._send(200, json.dumps(revenue_add(b.get("platform","Other"), b.get("amount",0), b.get("date"), b.get("source",""), b.get("note",""), b.get("status","paid"), b.get("currency","USD"))), "application/json")
            return
        if self.path.split("?")[0] == "/revenue-delete":
            n = int(self.headers.get("Content-Length", 0) or 0)
            b = json.loads(self.rfile.read(n) or b"{}")
            self._send(200, json.dumps(revenue_delete(b.get("id"))), "application/json")
            return
        if self.path.split("?")[0] == "/ed-state":
            n = int(self.headers.get("Content-Length", 0) or 0)
            body = json.loads(self.rfile.read(n) or b"{}")
            self._send(200, json.dumps(ed_state_write(body.get("state","idle"))), "application/json")
            return
        if self.path.split("?")[0] == "/voice-toggle":
            self._send(200, json.dumps(voice_toggle()), "application/json")
            return
        p = self.path.split("?")[0]
        ln = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(ln)
        if p == "/jarvis-stt":
            try:
                self._send(200, json.dumps(jarvis_stt(raw)), "application/json")
            except Exception as e:
                self._send(502, json.dumps({"error": str(e)}), "application/json")
            return
        try:
            body = json.loads(raw or b"{}")
        except Exception:
            body = {}
        try:
            if p == "/jarvis-chat":
                self._send(200, json.dumps(jarvis_chat(body.get("message", ""), body.get("session_id"))), "application/json")
            elif p == "/jarvis-new":
                self._send(200, json.dumps(jarvis_new()), "application/json")
            elif p == "/jarvis-delete":
                self._send(200, json.dumps(jarvis_delete(body.get("session_id", ""))), "application/json")
            elif p == "/jarvis-folder":
                self._send(200, json.dumps(jarvis_folder(body.get("session_id", ""), body.get("folder", ""))), "application/json")
            elif p == "/jarvis-rename":
                self._send(200, json.dumps(jarvis_rename(body.get("session_id", ""), body.get("title", ""))), "application/json")
            elif p == "/jarvis-voice":
                self._send(200, jarvis_voice(body.get("text", ""), body.get("voice", "narrator")), "audio/wav")
            elif p == "/jarvis-model":
                self._send(200, json.dumps(jarvis_set_model(body.get("session_id", ""), body.get("model", ""))), "application/json")
            elif p == "/viral-boost":
                self._send(200, json.dumps(viral_boost(body.get("video_id", ""), body.get("context", ""))), "application/json")
            else:
                self._send(404, "not found", "text/plain")
        except Exception as e:
            self._send(502, json.dumps({"error": str(e)}), "application/json")

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print("[jarvis-network] serving on http://127.0.0.1:8768", flush=True)
    import threading
    threading.Thread(target=_get_whisper, daemon=True).start()  # pre-warm local Whisper so the mic is fast
    REVENUE_CONNECTORS.start_scheduler()
    ThreadingHTTPServer(("127.0.0.1", 8768), H).serve_forever()
