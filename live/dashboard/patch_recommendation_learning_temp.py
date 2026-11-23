from pathlib import Path
p=Path(r"C:\Users\GideoNatrix\jarvis-network\app.html")
s=p.read_text(encoding="utf-8")
old="""<p>'+ccEsc(x.reasons.join(' · '))+'</p><div class="mr-meta"><span>'+ccEsc(x.success_rate==null?'No exact-kind success data':x.success_rate+'% exact-kind success')"""
new="""<p>'+ccEsc(x.reasons.join(' · '))+'</p>'+(x.approved_lessons&&x.approved_lessons.length?'<div class="mr-project-outcome"><div class="mr-meta">APPROVED TEAM LESSONS</div><p>'+x.approved_lessons.map(l=>ccEsc(l.title)+': '+ccEsc(l.body)).join('<br>')+'</p></div>':'')+(x.failure_evidence&&x.failure_evidence.length?'<div class="mr-project-outcome"><div class="mr-meta">RECORDED FAILURE EVIDENCE · REVIEW BEFORE ASSIGNMENT</div><p>'+x.failure_evidence.map(f=>'#'+ccEsc(f.task_id)+' '+ccEsc(f.error)).join('<br>')+'</p></div>':'')+'<div class="mr-meta"><span>'+ccEsc(x.success_rate==null?'No exact-kind success data':x.success_rate+'% exact-kind success')"""
if old not in s:
    raise SystemExit("recommendation card insertion point not found")
s=s.replace(old,new,1)
old2="""host.innerHTML='<div class="mr-meta" style="margin:8px 0"><span>Suggested lead: <b>'+ccEsc((d.primary||'').toUpperCase())+'</b></span><span>Exact-kind history: '+ccEsc((d.history_coverage||'insufficient').toUpperCase())+'</span><span>Recommendation only · no assignment made</span></div>"""
new2="""host.innerHTML='<div class="mr-meta" style="margin:8px 0"><span>Suggested lead: <b>'+ccEsc((d.primary||'').toUpperCase())+'</b></span><span>Exact-kind history: '+ccEsc((d.history_coverage||'insufficient').toUpperCase())+'</span><span>Archived projects: '+ccEsc(d.learning_summary?.archived_projects||0)+'</span><span>Recommendation only · no assignment made</span></div>"""
if old2 not in s:
    raise SystemExit("recommendation summary insertion point not found")
s=s.replace(old2,new2,1)
p.write_text(s,encoding="utf-8")
print("RECOMMENDATION_LEARNING_CONTEXT_ADDED")
