import re
from pathlib import Path
p=Path(r"C:\Users\GideoNatrix\jarvis-network\app.html")
s=p.read_text(encoding="utf-8")
scripts=re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>",s,re.S|re.I)
for i,body in enumerate(scripts):
 Path(p.parent/f"_app-inline-{i}.js").write_text(body,encoding="utf-8")
print("INLINE_SCRIPTS",len(scripts))
