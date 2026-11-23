import json, urllib.parse, urllib.request
url = "http://127.0.0.1:8768/team-recommendations?" + urllib.parse.urlencode({
    "kind": "development",
    "brief": "Build a local web application with tests"
})
d = json.load(urllib.request.urlopen(url, timeout=8))
print(json.dumps({
    "ok": d.get("ok"),
    "primary": d.get("primary"),
    "history_coverage": d.get("history_coverage"),
    "recommendations": [{"name":x["name"],"score":x["score"],"history":x["history_confidence"],"queue":x["queue_load"]} for x in d.get("recommendations", [])]
}, ensure_ascii=False))
