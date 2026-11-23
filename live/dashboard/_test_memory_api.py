import json, urllib.request
base="http://127.0.0.1:8768"
def req(path,body=None):
 data=None if body is None else json.dumps(body).encode()
 r=urllib.request.Request(base+path,data=data,headers={"Content-Type":"application/json"} if data else {})
 with urllib.request.urlopen(r,timeout=8) as x: return json.loads(x.read())
page=urllib.request.urlopen(base+"/app.html",timeout=8).read().decode("utf-8")
assert "MEMORY ROOM" in page and "showMemoryRoom" in page
before=req("/team-memory")
saved=req("/team-memory/save",{"kind":"lesson","title":"Memory Room API QA","body":"Temporary API check record","project":"QA","tags":["test"],"confidence":"observed"})
assert saved["ok"],saved
edited=req("/team-memory/save",{"id":saved["id"],"kind":"decision","title":"Memory Room API QA edited","body":"Edit endpoint passed","project":"QA","tags":["test","edit"],"confidence":"verified"})
assert edited["ok"],edited
mid=req("/team-memory")
assert any(x["id"]==saved["id"] and x["title"]=="Memory Room API QA edited" for x in mid["memories"])
deleted=req("/team-memory/delete",{"id":saved["id"]})
assert deleted["ok"],deleted
after=req("/team-memory")
assert not any(x["id"]==saved["id"] for x in after["memories"])
print(json.dumps({"app_page":"OK","get":"OK","create":"OK","edit":"OK","delete":"OK","counts":after["counts"]}))
