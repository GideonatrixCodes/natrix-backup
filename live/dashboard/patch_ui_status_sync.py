from pathlib import Path
root=Path(r"C:\Users\GideoNatrix\jarvis-network")
app=root/"app.html"
h=app.read_text(encoding="utf-8")
dl='$'+'{'; bt=chr(96)
old='''let h='<div class="botrow">';d.bots.forEach(b=>{const c=b.counts||{};const nm=b.name.charAt(0).toUpperCase()+b.name.slice(1);const cap=b.capabilities||{};
 const caps='''
new='''let h='<div class="botrow">';d.bots.forEach(b=>{const c=b.counts||{};const nm=b.name.charAt(0).toUpperCase()+b.name.slice(1);const cap=b.capabilities||{};const state=(b.busy||(c.processing||0)>0)?'WORKING':((c.pending||0)>0?'QUEUED':'IDLE');const stateClass=state==='WORKING'?'busy':state==='QUEUED'?'queued':'idle';const workDetail=b.active?('▸ '+b.active.kind+(b.active.summary?' — '+b.active.summary:'')):b.queued_task?('◷ next: '+b.queued_task.kind+(b.queued_task.summary?' — '+b.queued_task.summary:'')):'';
 const caps='''
assert h.count(old)==1
h=h.replace(old,new,1)
start=h.index('<span class="bstat '+dl+'b.busy?')
end=h.index(dl+'b.last_error?',start)
replacement=('<span class="bstat '+dl+'stateClass}">● '+dl+'state}</span>'
 +dl+'workDetail?'+bt+'<div style="font-size:11px;color:'+dl+"state==='QUEUED'?'#fbbf24':'#7dd3fc'"+dl+';margin:6px 0 0;overflow-wrap:anywhere" title="'+dl+'workDetail}">'+dl+'workDetail}</div>'+bt+":''}"
 +dl+'b.last_error?')
h=h[:start]+replacement+h[end+len(dl+'b.last_error?'):]
old='.bstat.busy{background:rgba(52,211,153,.12);color:#34d399;border:1px solid rgba(52,211,153,.45);box-shadow:0 0 10px rgba(52,211,153,.25)}.bstat.idle{'
new='.bstat.busy{background:rgba(52,211,153,.12);color:#34d399;border:1px solid rgba(52,211,153,.45);box-shadow:0 0 10px rgba(52,211,153,.25)}.bstat.queued{background:rgba(251,191,36,.12);color:#fbbf24;border:1px solid rgba(251,191,36,.45)}.bstat.idle{'
assert h.count(old)==1
h=h.replace(old,new,1)
app.write_text(h,encoding="utf-8")
office=root/"starnet-office"/"starnet-office.js"
o=office.read_text(encoding="utf-8")
old="        var label='RUN '+(mm>=60?Math.floor(mm/60)+':'+String(mm%60).padStart(2,'0')+':'+ss:mm+':'+ss);"
new="        var label=b._workLockReason==='queued'?'QUEUED':'RUN '+(mm>=60?Math.floor(mm/60)+':'+String(mm%60).padStart(2,'0')+':'+ss:mm+':'+ss);"
assert o.count(old)==1
office.write_text(o.replace(old,new,1),encoding="utf-8")
print("UI_PATCH_OK")
