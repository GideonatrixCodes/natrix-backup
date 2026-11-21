# Launching a native/Electron app from a dashboard button

Browser-hosted dashboard pages CANNOT spawn desktop processes: `window.open('file://…')`
is popup-blocked inside the Hermes webview, and `require('child_process')` does not exist in a
browser context. The hub server must do the spawning.

## Recipe (jarvis-network/server.py)
Add an allowlisted launcher endpoint next to the other custom GET routes:

```python
elif self.path.split("?")[0] == "/launch":
    qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
    which = qs.get("app", [""])[0]
    launchers = {
        "clips": (r"C:\Users\<user>\clips-studio-src\ui\node_modules\electron\dist\electron.exe",
                  r"C:\Users\<user>\clips-studio-src\ui"),
    }
    if which not in launchers:
        self._send(404, json.dumps({"error": "unknown app"}), "application/json"); return
    exe, cwd = launchers[which]
    if not Path(exe).is_file():
        self._send(500, json.dumps({"error": "launcher missing"}), "application/json"); return
    try:
        flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0) | getattr(subprocess, "DETACHED_PROCESS", 0)
        subprocess.Popen([exe, "."], cwd=cwd, creationflags=flags,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
        self._send(200, json.dumps({"ok": True, "app": which}), "application/json")
    except Exception as e:
        self._send(500, json.dumps({"error": str(e)}), "application/json")
```

Dashboard side: `loadClips()` in app.html fetches `BASE+'/launch?app=clips'`, shows a
launch status + relaunch button. Guard against repeat launches with a `dataset` flag on the host.

## Rules
- ALLOWLIST by name — never pass an arbitrary path/command from the query string.
- Check the binary exists first; a missing build reads as "launch failed" otherwise.
- Spawn DETACHED so the hub's watchdog/restart cycle cannot orphan or kill the app.
- Verify by process list, not by the HTTP 200: `Get-Process electron` and check the cmdline
  points at the built project dir; confirm the window actually appeared.
- Restart the hub after editing server.py and PROBE THE NEW ENDPOINT (`curl /launch?app=clips`)
  — a stale pre-edit listener keeps the port and answers 404 for the new route.
