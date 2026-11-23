import json, urllib.request, urllib.parse
def get(path):
    with urllib.request.urlopen("http://127.0.0.1:8768"+path,timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))
health=urllib.request.urlopen("http://127.0.0.1:8768/health",timeout=20).read().decode()
memory=get("/team-memory")
d=memory.get("learning_loop") or {}
print(json.dumps({
    "health":health,
    "memory_ok":memory.get("ok"),
    "learning_loop_present":"learning_loop" in memory,
    "archived_projects":d.get("source_projects"),
    "specialist_profiles":[{"name":p["specialist"],"done":p["done"],"failed":p["failed"],"verified_artifacts":p["verified_artifacts"],"strengths":len(p["strengths"])} for p in d.get("profiles",[])],
    "pending_reviews":d.get("pending_proposals"),
    "obsidian_sync":memory.get("obsidian")
},ensure_ascii=True))
for kind in ["development","research","editing","publishing","art","security","orchestration"]:
    rec=get("/team-recommendations?"+urllib.parse.urlencode({"kind":kind,"brief":"Complete a new project"}))
    print(kind,rec.get("ok"),rec.get("primary"),"learning_summary" in rec)
