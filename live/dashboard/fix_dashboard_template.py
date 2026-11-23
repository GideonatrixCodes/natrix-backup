from pathlib import Path
p=Path(r"C:\Users\GideoNatrix\jarvis-network\app.html")
s=p.read_text(encoding="utf-8")
bad="#7dd3fc'"+'$'+"{;"
good="#7dd3fc'};"
assert s.count(bad)==1, "malformed ternary boundary not found uniquely"
p.write_text(s.replace(bad,good,1),encoding="utf-8")
print("FIXED_TEMPLATE_BOUNDARY")
