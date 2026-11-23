from pathlib import Path
p=Path(r"C:\Users\GideoNatrix\jarvis-network\app.html")
s=p.read_text(encoding="utf-8")
i=s.index("TEAM LEARNING LOOP",s.index("function renderTeamMemory"))
print(s[i-350:i+160])
