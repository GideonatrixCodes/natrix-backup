from pathlib import Path
root = Path(r"C:\Users\GideoNatrix\jarvis-network")
server = root / "server.py"
s = server.read_text(encoding="utf-8")
old = '''            row = conn.execute(
                "SELECT status FROM tasks WHERE bot=? AND status IN ('processing','pending') "
                "ORDER BY CASE status WHEN 'processing' THEN 0 ELSE 1 END, id DESC LIMIT 1",
                (name,)).fetchone()
            state = row[0] if row else "idle"
            if name == "natrix" and state == "idle":
                last = conn.execute(
                    "SELECT kind,updated_at FROM tasks WHERE bot=? ORDER BY id DESC LIMIT 1",
                    (name,)).fetchone()
                if last and last[0] == "dispatch":
                    try:
                        if (datetime.now() - datetime.fromisoformat(last[1])).total_seconds() < 45:
                            state = "processing"
                    except Exception:
                        pass
'''
new = '''            row = conn.execute(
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
'''
assert s.count(old) == 1, "active_tasks block not uniquely found"
s = s.replace(old, new, 1)
old = '''            if b["name"] == "natrix":
                try:
                    live = _active_sessions()
                except Exception:
                    live = []
                if live:
                    b["busy"] = True
                    if not b.get("active"):
                        b["active"] = {"kind": "session",
                                       "summary": (live[0].get("title") or "chat")[:60]}
            err = conn.execute'''
new = '''            if b["name"] == "natrix":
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
            err = conn.execute'''
assert s.count(old) == 1, "bots_office status block not uniquely found"
s = s.replace(old, new, 1)
server.write_text(s, encoding="utf-8")

app = root / "app.html"
h = app.read_text(encoding="utf-8")
old = '''let h='<div class="botrow">';d.bots.forEach(b=>{const c=b.counts||{};const nm=b.name.charAt(0).toUpperCase()+b.name.slice(1);const cap=b.capabilities||{};
 const caps='''
new = '''let h='<div class="botrow">';d.bots.forEach(b=>{const c=b.counts||{};const nm=b.name.charAt(0).toUpperCase()+b.name.slice(1);const cap=b.capabilities||{};const state=(b.busy||(c.processing||0)>0)?'WORKING':((c.pending||0)>0?'QUEUED':'IDLE');const stateClass=state==='WORKING'?'busy':state==='QUEUED'?'queued':'idle';const workDetail=b.active?('▸ '+b.active.kind+(b.active.summary?' — '+b.active.summary:'')):b.queued_task?('◷ next: '+b.queued_task.kind+(b.queued_task.summary?' — '+b.queued_task.summary:'')):'';
 const caps='''
assert h.count(old) == 1, "app card header not uniquely found"
h = h.replace(old, new, 1)
old = '''<span class="bstat DOLLARLBRACEb.busy?'busy':'idle'DOLLARLBRACE">DOLLARLBRACEb.busy?'● WORKING':'IDLE'DOLLARLBRACE</span>DOLLARLBRACEb.active?BT<div style="font-size:11px;color:#7dd3fc;margin:6px 0 0;overflow-wrap:anywhere" title="DOLLARLBRACEb.active.kind} — DOLLARLBRACEb.active.summary||''DOLLARLBRACE">▸ DOLLARLBRACEb.active.kindDOLLARLBRACEb.active.summary?' — '+b.active.summary:''DOLLARLBRACE</div>BT:''DOLLARLBRACEDOLLARLBRACEb.last_error?'''
new = '''<span class="bstat DOLLARLBRACEstateClassDOLLARLBRACE">● DOLLARLBRACEstateDOLLARLBRACE</span>DOLLARLBRACEworkDetail?BT<div style="font-size:11px;color:DOLLARLBRACEstate==='QUEUED'?'#fbbf24':'#7dd3fc'DOLLARLBRACE;margin:6px 0 0;overflow-wrap:anywhere" title="DOLLARLBRACEworkDetailDOLLARLBRACE">DOLLARLBRACEworkDetailDOLLARLBRACE</div>BT:''DOLLARLBRACEDOLLARLBRACEb.last_error?'''
old = old.replace("BT", chr(96)).replace("DOLLARLBRACE", "$"+"{")
new = new.replace("BT", chr(96)).replace("DOLLARLBRACE", "$"+"{")
# Match the exact current markup using the full fragment from the source.
actual_old = '''<span class="bstat DOLLARLBRACEb.busy?'busy':'idle'DOLLARLBRACE">DOLLARLBRACEb.busy?'● WORKING':'IDLE'DOLLARLBRACE</span>DOLLARLBRACEb.active?BT<div style="font-size:11px;color:#7dd3fc;margin:6px 0 0;overflow-wrap:anywhere" title="DOLLARLBRACEb.active.kind} — DOLLARLBRACEb.active.summary||''DOLLARLBRACE">▸ DOLLARLBRACEb.active.kindDOLLARLBRACEb.active.summary?' — '+b.active.summary:''DOLLARLBRACE</div>BT:''DOLLARLBRACEDOLLARLBRACEb.last_error?'''
actual_old = actual_old.replace("BT", chr(96)).replace("DOLLARLBRACE", "$"+"{")
assert h.count(actual_old) == 1, "app card status markup not uniquely found"
h = h.replace(actual_old, new, 1)
old = '''.bstat.busy{background:rgba(52,211,153,.12);color:#34d399;border:1px solid rgba(52,211,153,.45);box-shadow:0 0 10px rgba(52,211,153,.25)}.bstat.idle{'''
new = '''.bstat.busy{background:rgba(52,211,153,.12);color:#34d399;border:1px solid rgba(52,211,153,.45);box-shadow:0 0 10px rgba(52,211,153,.25)}.bstat.queued{background:rgba(251,191,36,.12);color:#fbbf24;border:1px solid rgba(251,191,36,.45)}.bstat.idle{'''
assert h.count(old) == 1, "app status css not uniquely found"
h = h.replace(old, new, 1)
app.write_text(h, encoding="utf-8")

office = root / "starnet-office" / "starnet-office.js"
o = office.read_text(encoding="utf-8")
old = '''        var label='RUN '+(mm>=60?Math.floor(mm/60)+':'+String(mm%60).padStart(2,'0')+':'+ss:mm+':'+ss);'''
new = '''        var label=b._workLockReason==='queued'?'QUEUED':'RUN '+(mm>=60?Math.floor(mm/60)+':'+String(mm%60).padStart(2,'0')+':'+ss:mm+':'+ss);'''
assert o.count(old) == 1, "office clock label not uniquely found"
o = o.replace(old, new, 1)
office.write_text(o, encoding="utf-8")
print("PATCH_OK")
