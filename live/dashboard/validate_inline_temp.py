import re, pathlib, subprocess, tempfile
html = pathlib.Path("app.html").read_text(encoding="utf-8")
scripts = re.findall(r"<script[^>]*>(.*?)</script>", html, re.S)
with tempfile.TemporaryDirectory() as td:
    for i, script in enumerate(scripts, 1):
        path = pathlib.Path(td) / ("inline_%d.js" % i)
        path.write_text(script, encoding="utf-8")
        subprocess.run(["node", "--check", str(path)], check=True, capture_output=True, text=True)
print("INLINE_JS_SYNTAX_OK", len(scripts))
