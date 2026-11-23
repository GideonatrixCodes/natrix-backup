from pathlib import Path
for fn, pats in [
("app.html",["view-bots","office-picker.js","starnet-office.js","function switchView","/bots","active-tasks"]),
("server.py",["active-tasks","bot_tasks","bots_office","def do_GET","urlparse"]),
("starnet-office/office-picker.js",["fetch(","/bots","active-tasks","initOffice","starnetOffice.v1"])
]:
 f=Path(r"C:\Users\GideoNatrix\jarvis-network")/fn
 lines=f.read_text(encoding="utf-8").splitlines()
 print("\\n###",fn,len(lines))
 hits=[i for i,l in enumerate(lines) if any(p in l for p in pats)]
 seen=set()
 for i in hits:
  a=max(0,i-3); b=min(len(lines),i+5)
  if any(x in seen for x in range(a,b)): continue
  seen.update(range(a,b))
  print(f"--- {a+1}-{b} ---")
  for j in range(a,b): print(f"{j+1}: {lines[j][:500]}")
