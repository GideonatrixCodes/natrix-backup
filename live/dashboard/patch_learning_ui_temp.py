from pathlib import Path
p=Path(r"C:\Users\GideoNatrix\jarvis-network\app.html")
s=p.read_text(encoding="utf-8")
base=s.index("function renderTeamMemory")
i=s.index("const sp=d.specialists||[];body=",base)
start=s.rfind(" }else{",0,i)
end=s.index("<p>Success rates",i)
prefix=""" }else{\n  const sp=d.specialists||[];body='<div class="mr-hero"><div><div class="mr-kicker">MEASURED FROM REAL TASK RECORDS</div><h2>Specialist performance</h2>"""
s=s[:start]+prefix+s[end:]
i=s.index("const learning=d.learning_loop||{},profiles=learning.profiles||[];",base)
start=s.rfind(" }else{",0,i)
s=s[:start]+" }else if(teamMemoryTab==='learning'){"+s[start+len(" }else{"):]
needle="teamMemoryTab==='patterns'"
n=s.index(needle,base)
pos=s.rfind("<button",base,n)
tab="""<button class="mr-tab '+(teamMemoryTab==='learning'?'active':'')+'" onclick="setTeamMemoryTab(\\'learning\\')">✧ TEAM LEARNING LOOP</button>"""
s=s[:pos]+tab+s[pos:]
p.write_text(s,encoding="utf-8")
print("PATCHED", "TEAM LEARNING LOOP" in s, "teamMemoryTab==='learning'" in s)
