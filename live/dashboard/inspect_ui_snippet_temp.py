from pathlib import Path
p=Path(r"C:\Users\GideoNatrix\jarvis-network\app.html")
s=p.read_text(encoding="utf-8")
i=s.index("const sp=d.specialists||[];body=", s.index("function renderTeamMemory"))
print(repr(s[i-30:i+170]))
