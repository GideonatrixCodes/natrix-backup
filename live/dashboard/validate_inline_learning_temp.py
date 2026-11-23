from pathlib import Path
import re, subprocess, tempfile
html=Path("app.html").read_text(encoding="utf-8")
scripts=re.findall(r"<script[^>]*>(.*?)</script>",html,re.S)
with tempfile.TemporaryDirectory() as td:
    for i,script in enumerate(scripts,1):
        p=Path(td)/("inline_%d.js"%i)
        p.write_text(script,encoding="utf-8")
        subprocess.run(["node","--check",str(p)],check=True,capture_output=True,text=True)
print("INLINE_JS_SYNTAX_OK",len(scripts))
