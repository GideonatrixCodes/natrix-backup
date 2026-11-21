# Contained static routing

Serve static files from within a resolved root, never by a parent-equality
check on the raw path.

Correct resolver:

    raw = self.path.split("?")[0]
    p = raw.lstrip("/")
    f = (HERE / p).resolve()
    try:
        f.relative_to(HERE)          # escapes -> 404
    except ValueError:
        self._send(404, "not found", "text/plain"); return
    if not f.is_file():
        self._send(404, "not found", "text/plain"); return
    self._send(200, f.read_bytes(), STATIC_TYPES[ext])

Rules:
- `relative_to(HERE)` is the containment check; it guarantees the resolved
  path stays inside the root (catches `../`).
- Compare the RAW path against slash-prefixed constants (`"/"`,
  `"/app.html"`). `lstrip("/")` turns `"/"` into `""` and strips the
  leading slash from `"/app.html"`, breaking those matches.
- Keep a content-type map for each extension (.json, .js, .html, .png,
  .woff2, ...). When you add `.html`, keep the `/`, `/index.html`,
  `/app.html` -> app.html special-case BEFORE the static block, or
  `/index.html` starts serving the real index.html instead of the app shell.
- Non-existent files still return a clean 404 ("not found"); never 200 a
  missing file.

Common mistakes:
- `ff.parent == HERE` only matches files directly in the root; subfolders
  (e.g. starnet-office/) 404. Use containment instead.
- Checking `f.exists()` alone does not confine; a crafted `../` can escape.