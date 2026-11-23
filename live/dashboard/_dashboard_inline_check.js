
const BASE=(location.protocol==='http:'||location.protocol==='https:')?'':'http://127.0.0.1:8768';
const _fc={};
async function jfetch(url,ttl=3000){const now=Date.now();const c=_fc[url];if(c&&now-c.t<ttl)return c.d;const d=await(await fetch(url,{cache:'no-store'})).json();_fc[url]={t:now,d};return d;}
const TITLES={network:'Connections',analytics:'Analytics',revenue:'Revenue',bots:'Workflow',talk:'Home',workflows:'Workflows',files:'Files',clips:'Clips'};
const SOON={
 talk:['\u{1F399}','Talk to Natrix','Live voice + chat with Natrix. Type, speak, or say yo Natrix / clap twice to get his attention.'],
 workflows:['⌥','Workflows','Your automations (the clips-company pipeline, cron jobs, and multi-bot routines) will be listed and triggerable here. Being wired to the Hermes cron + delegation system.'],
 files:['\u{1F4C1}','Files','A browser for your workspace and Obsidian vault, with preview. Being wired to the Hermes file tools.'],
 assistant:['⚙','Assistant','Natrix settings: voice, persona, model, and the honesty charter.'],
 account:['\u{1F464}','Account','Your profile, connectors, and credentials. Being wired to Hermes account + Nous Portal.']};
function refreshPage(){var b=document.getElementById('refreshbtn');if(b){b.classList.add('spin');b.disabled=true;}setTimeout(function(){location.reload();},180);}
function showView(v){document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===v));
 document.querySelectorAll('.appbtn[data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
 document.querySelectorAll('.view').forEach(s=>s.classList.remove('on'));
 document.body.classList.toggle('focus-clips', v==='clips');
 const _t=document.getElementById('title');const _txt=TITLES[v]||v;if(_t.firstChild&&_t.firstChild.nodeType===3)_t.firstChild.textContent=_txt;else _t.insertBefore(document.createTextNode(_txt),_t.firstChild);
 if(v==='network')document.getElementById('view-network').classList.add('on');
 else if(v==='obsidian'){document.getElementById('view-obsidian').classList.add('on');if(window.oBrain)oBrain.resize();}
 else if(v==='talk'){document.getElementById('view-talk').classList.add('on');if(window.tBrain)tBrain.resize();}
 else if(v==='bots'){document.getElementById('view-bots').classList.add('on');loadBots();}
 else if(v==='analytics'){document.getElementById('view-analytics').classList.add('on');loadAnalytics();}
 else if(v==='revenue'){document.getElementById('view-revenue').classList.add('on');loadRevenue();}
 else if(v==='workflows'){document.getElementById('view-workflows').classList.add('on');loadWorkflows();}
 else if(v==='files'){document.getElementById('view-files').classList.add('on');loadFiles();}
 else if(v==='assistant'){document.getElementById('view-assistant').classList.add('on');loadAssistant();}
 else if(v==='account'){document.getElementById('view-account').classList.add('on');loadAccount();}
 else if(v==='clips'){document.getElementById('view-clips').classList.add('on');loadClips();}
else{document.getElementById('view-soon').classList.add('on');const s=SOON[v]||['\u{1F6A7}',v,'Being wired.'];
  document.getElementById('soonicon').textContent=s[0];document.getElementById('soontitle').textContent=s[1];document.getElementById('soontext').textContent=s[2];}}
document.querySelectorAll('.nav a').forEach(a=>a.addEventListener('click',()=>showView(a.dataset.v)));
const SVG='http://www.w3.org/2000/svg';const ICONS={wave:'<path d="M-5 -5v10M0 -8v16M5 -5v10"/>',film:'<rect x="-8" y="-7" width="16" height="14" rx="2"/><path d="M-4 -7v14M4 -7v14"/>',grid:'<rect x="-8" y="-8" width="7" height="7"/><rect x="1" y="-8" width="7" height="7"/><rect x="-8" y="1" width="7" height="7"/><rect x="1" y="1" width="7" height="7"/>',bot:'<rect x="-7" y="-5" width="14" height="11" rx="3"/><circle cx="-3.5" cy="0" r="1"/><circle cx="3.5" cy="0" r="1"/>',brain:'<path d="M0 -8C-6 -8 -8 -4 -7 -1C-9 1 -7 6 -3 6C-2 8 2 8 3 6C7 6 9 1 7 -1C8 -4 6 -8 0 -8ZM0 -8v14"/>',chat:'<path d="M-8 -6h16v10h-9l-4 4v-4h-3z"/>',globe:'<circle r="8"/><path d="M-8 0h16M0 -8v16"/>',browser:'<rect x="-8" y="-7" width="16" height="14" rx="2"/><path d="M-8 -3h16"/>',monitor:'<rect x="-8" y="-7" width="16" height="11" rx="2"/><path d="M-3 7h6"/>',folder:'<path d="M-8 -5h6l2 2h8v8h-16z"/>',spark:'<path d="M2 -8L-5 1h4L-2 8L5 -1h-4z"/>',clock:'<circle r="8"/><path d="M0 -4v4l3 2"/>',cam:'<rect x="-8" y="-6" width="16" height="13" rx="3"/><circle r="3.5"/>',doc:'<path d="M-6 -8h8l4 4v12h-12z"/>',sheet:'<rect x="-8" y="-7" width="16" height="14" rx="2"/><path d="M-8 -2h16M-2 -7v14"/>',n:'N',x:'X',r:'r'};
const net=document.getElementById('net');const CX=500,CY=330,RX=405,RY=185;
function el(t,a){const e=document.createElementNS(SVG,t);for(const k in a)e.setAttribute(k,a[k]);return e}
function layout(n){const p=[];for(let i=0;i<n;i++){const t=[0.68,1.0][i%2];const a=(i/n)*Math.PI*2-Math.PI/2+(i%2)*0.16;p.push({x:CX+Math.cos(a)*RX*t,y:CY+Math.sin(a)*RY*t});}return p}
function renderNet(d){net.innerHTML='';const defs=el('defs',{});defs.innerHTML='<radialGradient id="hg" cx="50%" cy="45%" r="65%"><stop offset="0%" stop-color="#ff7ae0"/><stop offset="45%" stop-color="#e91e8c"/><stop offset="100%" stop-color="#5a0f3a"/></radialGradient><filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="14" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';net.appendChild(defs);
 for(const r of[120,190,260])net.appendChild(el('circle',{cx:CX,cy:CY,r,fill:'none',stroke:'rgba(255,255,255,.04)'}));
 const pos=layout(d.nodes.length);
 d.nodes.forEach((n,i)=>{if(!n.active)return;const p=pos[i];const mx=(CX+p.x)/2+(p.y-CY)*0.12,my=(CY+p.y)/2-(p.x-CX)*0.12;net.appendChild(el('path',{d:`M${CX} ${CY} Q${mx} ${my} ${p.x} ${p.y}`,class:'link',id:'lp'+i}));const c=el('circle',{r:2.6,class:'pulse'});const am=el('animateMotion',{dur:(2.4+(i%5)*0.5)+'s',repeatCount:'indefinite'});const mp=el('mpath',{});mp.setAttribute('href','#lp'+i);am.appendChild(mp);c.appendChild(am);net.appendChild(c);});
 const hub=el('g',{class:'hubcore'});hub.appendChild(el('ellipse',{cx:CX,cy:CY,rx:95,ry:34,class:'orbit',transform:`rotate(-18 ${CX} ${CY})`}));hub.appendChild(el('ellipse',{cx:CX,cy:CY,rx:110,ry:40,class:'orbit',transform:`rotate(22 ${CX} ${CY})`}));hub.appendChild(el('circle',{cx:CX,cy:CY,r:58,fill:'url(#hg)',filter:'url(#glow)'}));net.appendChild(hub);
 d.nodes.forEach((n,i)=>{const p=pos[i];const g=el('g',{class:'node '+(n.active?'active':'inactive'),transform:`translate(${p.x},${p.y})`});g.appendChild(el('circle',{r:26,class:'bg'}));const ic=ICONS[n.icon];if(ic&&ic.length>2){const e=el('g',{class:'icon'});e.innerHTML=ic;g.appendChild(e);}else{const t=el('text',{class:'letter',y:1});t.textContent=ic||n.label[0];g.appendChild(t);}const lab=el('text',{class:'lab',y:44});lab.textContent=n.label;g.appendChild(lab);if(n.badge!=null){const b=el('g',{class:'badge',transform:'translate(19,-19)'});b.appendChild(el('circle',{r:10}));const bt=el('text',{y:1});bt.textContent=n.badge;b.appendChild(bt);g.appendChild(b);}net.appendChild(g);});
 document.getElementById('count').textContent=`${d.active} of ${d.total} links active`;}
async function loadClips(){
  try{localStorage.setItem('setup-wizard-done','1')}catch(e){}
  let ov=document.getElementById('ck-overlay');
  if(!ov){
    ov=document.createElement('div');ov.id='ck-overlay';
    ov.innerHTML='<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #1e2530;flex:none">'
      +'<span style="font-family:Orbitron,sans-serif;font-size:13px;letter-spacing:1px;color:#e6ecf4">🎬 CLIPS KITTY</span>'
      +'<span style="flex:1"></span>'
      +'<button class="ck-btn" onclick="fetch(BASE+\'/launch?app=clips\')">↗ desktop app</button>'
      +'<button class="ck-btn" onclick="closeClips()">✕ close</button></div>'
      +'<iframe src="'+BASE+'/studio/index.html" onload="try{this.contentDocument.documentElement.style.colorScheme=\'dark\'}catch(e){}" style="flex:1;width:100%;border:none;background:#0b0d12"></iframe>';
    document.body.appendChild(ov);
  }
  ov.style.display='flex';
}
function closeClips(){const ov=document.getElementById('ck-overlay');if(ov)ov.style.display='none';showView('talk');}async function tickNet(){const n=document.getElementById('net');if(n&&n.offsetParent===null)return;try{const r=await fetch(BASE+'/state',{cache:'no-store'});renderNet(await r.json());}catch(e){}}
async function loadBots(){try{const d=await jfetch(BASE+'/bots');const o=document.getElementById('office');
 let h='<div class="botrow">';d.bots.forEach(b=>{const c=b.counts||{};const nm=b.name.charAt(0).toUpperCase()+b.name.slice(1);const cap=b.capabilities||{};const state=(b.busy||(c.processing||0)>0)?'WORKING':((c.pending||0)>0?'QUEUED':'IDLE');const stateClass=state==='WORKING'?'busy':state==='QUEUED'?'queued':'idle';const workDetail=b.active?('▸ '+b.active.kind+(b.active.summary?' — '+b.active.summary:'')):b.queued_task?('◷ next: '+b.queued_task.kind+(b.queued_task.summary?' — '+b.queued_task.summary:'')):'';
 const caps=(cap.skills||cap.tools||cap.plugins||cap.connectors)?`<div class="bcaps" style="margin-top:8px;font-size:10px;color:#9ab;text-align:left;overflow-wrap:anywhere">${cap.skills&&cap.skills.length?`<div>🧠 ${cap.skills.length} skills: ${cap.skills.slice(0,3).join(', ')}${cap.skills.length>3?'…':''}</div>`:''}${cap.tools&&cap.tools.length?`<div>🔧 ${cap.tools.join(', ')}</div>`:''}${cap.plugins&&cap.plugins.length?`<div>🔌 ${cap.plugins.join(', ')}</div>`:''}${cap.connectors&&cap.connectors.length?`<div>🔗 ${cap.connectors.join(', ')}</div>`:''}${cap.access&&cap.access.length?`<div>🔑 ${cap.access.join(', ')}</div>`:''}</div>`:'';
 h+=`<div class="botcard"><div class="bhead"><img class="bavatar" src="dock/agent.png" alt="${nm}"/><div class="btxt"><h3>${b.emoji} ${nm}</h3><div class="role">${b.role}</div></div><button class="botreset" onclick="clearBot('${b.name}',this)" title="Reset ${nm} to zero">⟲</button></div><span class="bstat ${stateClass}">● ${state}</span>${workDetail?`<div style="font-size:11px;color:${state==='QUEUED'?'#fbbf24':'#7dd3fc'};margin:6px 0 0;overflow-wrap:anywhere" title="${workDetail}">${workDetail}</div>`:''}${b.last_error?`<div style="font-size:10px;color:#f87171;margin:3px 0 0;overflow-wrap:anywhere" title="${b.last_error}">⚠ ${b.last_error.slice(0,100)}</div>`:''}<div class="bcounts"><div class="bcnt" onclick="showBotTasks(\'${b.name}\',\'pending\')" title="See queued tasks"><b>${c.pending||0}</b><span>queued</span></div><div class="bcnt" onclick="showBotTasks(\'${b.name}\',\'processing\')" title="See active tasks"><b>${c.processing||0}</b><span>active</span></div><div class="bcnt done" onclick="showBotTasks(\'${b.name}\',\'done\')" title="See what ${nm} has done"><b>${c.done||0}</b><span>done</span></div><div class="bcnt" onclick="showBotTasks(\'${b.name}\',\'failed\')" title="See failed tasks"><b>${c.failed||0}</b><span>failed</span></div></div><div class="blast">${b.last?`last: ${b.last.kind} · ${b.last.status} · ${b.last.at}`:'no tasks yet'}</div>${caps}</div>`;});h+='</div>';
 h+='<div class="panel"><h4>⚙ Clips Studio engine</h4>'+(d.engine_jobs.length?d.engine_jobs.map(j=>`<div class="row">job ${j.id} · ${j.status} · ${j.video||''}</div>`).join(''):'<div class="row">engine idle / unreachable</div>')+'</div>';
 h+='<div class="panel"><h4>\u{1F4E3} Chief-of-staff reports</h4>'+(d.reports.length?d.reports.map(rp=>`<div class="row">${rp.ts}</div>`).join(''):'<div class="row">no reports yet</div>')+'</div>';
 o.innerHTML='<div class="mr-shell"><div class="mr-tabs"><button class="mr-tab active" id="mr-office-tab" onclick="showOfficeRoom()">? OFFICE FLOOR</button><button class="mr-tab" id="mr-command-tab" onclick="showCommandCentre()">? TEAM COMMAND CENTRE</button><button class="mr-tab" id="mr-memory-tab" onclick="showMemoryRoom()">?? MEMORY ROOM</button></div><div id="office-cards"></div><div id="command-room" style="display:none"></div><div id="memory-room" style="display:none"></div></div>';
 document.getElementById('office-cards').innerHTML=h;}catch(e){document.getElementById('office').innerHTML='<div class="panel">bots office offline</div>';}}
let commandCentreTimer=null,commandCentreData=null,commandCentreFilter='all';
function ccEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function loadCommandCentre(){const host=document.getElementById('command-room');if(!host)return;try{const d=await jfetch(BASE+'/command-centre',0);commandCentreData=d;renderCommandCentre();if(commandCentreTimer)clearInterval(commandCentreTimer);commandCentreTimer=setInterval(()=>{const el=document.getElementById('command-room');if(el&&el.style.display!=='none')refreshCommandCentre();},6000);}catch(e){host.innerHTML='<div class="mr-empty">COMMAND CENTRE OFFLINE<br>'+ccEsc(e.message)+'</div>';}}
async function refreshCommandCentre(){try{const d=await jfetch(BASE+'/command-centre',0);commandCentreData=d;renderCommandCentre();}catch(e){}}
function setCommandFilter(v){commandCentreFilter=v;renderCommandCentre();}
async function runTeamRecommendation(){
 const kind=document.getElementById('team-fit-kind')?.value||'';
 const brief=document.getElementById('team-fit-brief')?.value||'';
 const host=document.getElementById('team-fit-results');if(!host)return;
 host.innerHTML='<div class="mr-empty">ANALYSING CONFIGURED CAPABILITIES, TASK HISTORY AND CURRENT QUEUE PRESSURE…</div>';
 try{
  const d=await jfetch(BASE+'/team-recommendations?kind='+encodeURIComponent(kind)+'&brief='+encodeURIComponent(brief),0);
  if(!d.ok)throw new Error(d.error||'Recommendation analysis unavailable');
  const list=d.recommendations||[];
  if(!list.length){host.innerHTML='<div class="mr-empty">'+ccEsc(d.message||'NO GROUNDED SPECIALIST MATCH FOUND')+'</div>';return;}
  host.innerHTML='<div class="mr-meta" style="margin:8px 0"><span>Suggested lead: <b>'+ccEsc((d.primary||'').toUpperCase())+'</b></span><span>Exact-kind history: '+ccEsc((d.history_coverage||'insufficient').toUpperCase())+'</span><span>Archived projects: '+ccEsc(d.learning_summary?.archived_projects||0)+'</span><span>Recommendation only · no assignment made</span></div><div class="mr-grid">'+list.map(x=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">#'+ccEsc(x.rank)+'</span><span>'+ccEsc(x.name.toUpperCase())+'</span><span>'+ccEsc(x.recommendation.toUpperCase())+'</span></div><h3>'+ccEsc(x.role)+' · '+ccEsc(x.score)+' FIT</h3><div class="mr-meta"><span>Capability fit '+ccEsc(x.capability_score)+'/100</span><span>Queue '+ccEsc(x.queue_load)+'</span><span>History '+ccEsc(x.history_confidence.toUpperCase())+'</span></div><p>'+ccEsc(x.reasons.join(' · '))+'</p>'+(x.approved_lessons&&x.approved_lessons.length?'<div class="mr-project-outcome"><div class="mr-meta">APPROVED TEAM LESSONS</div><p>'+x.approved_lessons.map(l=>ccEsc(l.title)+': '+ccEsc(l.body)).join('<br>')+'</p></div>':'')+(x.failure_evidence&&x.failure_evidence.length?'<div class="mr-project-outcome"><div class="mr-meta">RECORDED FAILURE EVIDENCE · REVIEW BEFORE ASSIGNMENT</div><p>'+x.failure_evidence.map(f=>'#'+ccEsc(f.task_id)+' '+ccEsc(f.error)).join('<br>')+'</p></div>':'')+'<div class="mr-meta"><span>'+ccEsc(x.success_rate==null?'No exact-kind success data':x.success_rate+'% exact-kind success')+'</span><span>'+ccEsc(x.retry_rate==null?'No retry history':x.retry_rate+'% retry rate')+'</span><span>'+ccEsc(x.median_seconds==null?'No completion-time sample':x.median_seconds+'s median')+'</span></div></article>').join('')+'</div><p class="mr-muted">'+ccEsc(d.note||d.method||'Recommendation only')+'</p>';
 }catch(e){host.innerHTML='<div class="mr-empty">'+ccEsc(e.message||'Could not calculate team fit')+'</div>';}
}
function renderCommandCentre(){const host=document.getElementById('command-room'),d=commandCentreData;if(!host||!d)return;const c=d.summary||{},ds=d.dependency_summary||{},bots=d.bots||[],tasks=(d.tasks||[]).filter(t=>commandCentreFilter==='all'||t.display_status===commandCentreFilter||t.status===commandCentreFilter);const total=Object.values(c).reduce((a,b)=>a+(Number(b)||0),0);const metric=(n,l)=>'<div class="mr-stat"><strong>'+ccEsc(n)+'</strong><span>'+l+'</span></div>';
let html='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / LIVE OPERATIONS</div><h2>Team Command Centre</h2><p>One operational view of every specialist, live assignments, queue pressure, blockers and completed work. Refreshes automatically while this panel is open.</p></div><button class="mr-btn" onclick="refreshCommandCentre()">? REFRESH NOW</button></div>';
html+='<div class="mr-stats">'+metric(c.processing||0,'ACTIVE / PROCESSING')+metric(c.pending||0,'QUEUED')+metric(ds.blocked||0,'WAITING ON TEAMMATES')+metric(ds.dependency_failed||0,'DEPENDENCY FAILURES')+metric(ds.recovery_attention||0,'RECOVERY NEEDS REVIEW')+metric(ds.predictive_alerts||0,'PREDICTIVE WARNINGS')+metric(c.done||0,'COMPLETED RECORDS')+metric(c.failed||0,'FAILED RECORDS')+metric(total,'RECENT TASK ROWS ? LAST 300')+'</div>';
if(d.database_error)html+='<div class="mr-card"><b>DATA SOURCE WARNING</b><p>'+ccEsc(d.database_error)+'</p></div>';
html+='<div class="mr-hero"><div><div class="mr-kicker">SPECIALIST WORKLOAD</div><h2>Team roster</h2></div><span class="mr-muted">Counts are actual task records, not estimated activity</span></div><div class="mr-grid">';
html+=bots.map(b=>{const x=b.counts||{},active=b.active_task;return '<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+ccEsc(b.name.toUpperCase())+'</span><span>'+ccEsc(b.role)+'</span><span>'+ccEsc(b.workload)+' queued / active</span></div><h3>'+(active?'? ASSIGNED':'? AVAILABLE')+'</h3><div class="mr-meta"><span>? '+ccEsc(x.processing||0)+' active</span><span>? '+ccEsc(x.pending||0)+' queued</span><span>? '+ccEsc(x.done||0)+' done</span><span>! '+ccEsc(x.failed||0)+' failed</span><span>? '+ccEsc(x.stale||0)+' stale</span></div>'+(active?'<p><b>#'+ccEsc(active.id)+' ? '+ccEsc(active.kind)+'</b><br>'+ccEsc(active.summary||'No task brief recorded')+'</p><button class="mr-btn" onclick="showTaskTimeline('+Number(active.id)+')">OPEN EXECUTION TRACE</button>':'<p class="mr-muted">No currently assigned processing task.</p>')+'</article>';}).join('');
html+='</div><div class="mr-hero"><div><div class="mr-kicker">ADAPTIVE TEAM INTELLIGENCE / RECOMMENDATIONS</div><h2>Build the right team</h2><p>Compare configured specialist capabilities, exact task-type results and current queue pressure. This is advisory only; Natrix will not change assignments.</p></div></div>';
html+='<div class="mr-toolbar" style="margin:10px 0"><select class="mr-select" id="team-fit-kind"><option value="development">DEVELOPMENT / CODE / GAME</option><option value="research">RESEARCH / TRENDS</option><option value="editing">VIDEO / EDITING</option><option value="publishing">SOCIAL / PUBLISHING</option><option value="art">ART / IMAGES / THUMBNAILS</option><option value="security">SECURITY / AUDIT</option><option value="orchestration">PROJECT / COORDINATION</option></select><input class="mr-search" id="team-fit-brief" placeholder="Describe the task or outcome you want..." maxlength="2000"><button class="mr-btn primary" onclick="runTeamRecommendation()">ANALYSE TEAM</button></div><div id="team-fit-results"><div class="mr-empty">Choose a task type and describe the work to compare specialists.</div></div>';
html+='<div class="mr-hero"><div><div class="mr-kicker">DEPENDENCY INTELLIGENCE / AUTOMATIC COORDINATION</div><h2>Waiting & blockers</h2><p>Natrix holds dependent work until prerequisites finish successfully. The daemon releases eligible stages and attaches prerequisite results automatically.</p></div></div>';
const blocked=(d.tasks||[]).filter(t=>t.display_status==='blocked'||t.display_status==='dependency_failed');
html+='<div class="mr-grid">'+(blocked.length?blocked.map(t=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">TASK #'+ccEsc(t.id)+'</span><span>'+ccEsc(t.bot)+'</span><span>'+ccEsc(t.display_status.toUpperCase())+'</span></div><h3>'+ccEsc(t.summary||t.kind)+'</h3><p>'+(t.display_status==='blocked'?'WAITING FOR':'PREREQUISITE PROBLEM')+'</p>'+(t.blocked_by||[]).map(dep=>'<div class="mr-meta" style="margin:6px 0;padding:7px;border-left:2px solid '+(dep.status==='failed'||dep.status==='missing'?'#ef6464':'#e9b949')+'"><b>#'+ccEsc(dep.id)+' '+ccEsc(dep.bot)+' / '+ccEsc(dep.kind)+'</b><span>'+ccEsc(dep.status.toUpperCase())+'</span><span>'+ccEsc(dep.reason)+'</span></div>').join('')+('<p class="mr-muted">Waiting since '+ccEsc(t.waiting_since||t.created_at||'not recorded')+'</p>')+(t.error?'<p style="color:#fca5a5">'+ccEsc(t.error)+'</p>':'')+'<button class="mr-btn" onclick="showTaskTimeline('+Number(t.id)+')">VIEW DEPENDENCY TIMELINE</button></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO ACTIVE DEPENDENCY BLOCKERS ? ALL VISIBLE PREREQUISITES ARE CLEAR</div>')+'</div>';
const predictive=d.predictive||{},signals=predictive.alerts||[],profiles=predictive.specialists||[];
html+='<div class="mr-hero"><div><div class="mr-kicker">PREDICTIVE INTELLIGENCE / SPECIALIST HEALTH</div><h2>Performance signals</h2><p>Terminal-task history, retry pressure and elapsed completion trends. INSUFFICIENT means there is not enough history to assess reliably.</p></div></div>';
html+='<div class="mr-grid">'+(profiles.length?profiles.map(s=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+ccEsc(s.bot.toUpperCase())+'</span><span>'+ccEsc(s.risk_level.toUpperCase())+'</span></div><h3>'+ccEsc(s.terminal_tasks)+' terminal tasks observed</h3><div class="mr-meta"><span>'+ccEsc(s.success_rate)+'% success (done vs failed)</span><span>'+ccEsc(s.retry_rate)+'% needed retries</span></div><p class="mr-muted">Recent median elapsed: '+ccEsc(s.recent_median_seconds==null?'not enough completed samples':s.recent_median_seconds+'s')+' · baseline: '+ccEsc(s.baseline_median_seconds==null?'not available':s.baseline_median_seconds+'s')+'</p></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO SPECIALIST HISTORY AVAILABLE</div>')+'</div>';
html+='<div class="mr-hero"><div><div class="mr-kicker">PREDICTIVE INTELLIGENCE / EVIDENCE-BASED</div><h2>Specialist early warnings</h2><p>Trend checks use actual completed task records. Alerts require minimum sample sizes; limited history is shown as insufficient rather than guessed.</p></div><span class="mr-muted">'+ccEsc(predictive.coverage||'unavailable')+' DATA COVERAGE</span></div>';
html+='<div class="mr-grid">'+(signals.length?signals.map(a=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+ccEsc(a.severity.toUpperCase())+' RISK</span><span>'+ccEsc(a.bot.toUpperCase())+'</span><span>'+ccEsc(a.type.replace(/_/g,' ').toUpperCase())+'</span></div><h3>'+ccEsc(a.title)+'</h3><p>'+ccEsc(a.evidence)+'</p><p class="mr-muted">'+ccEsc(a.recommendation)+'</p>'+(a.task_ids&&a.task_ids.length?'<div class="mr-meta">Related tasks '+a.task_ids.map(x=>'#'+ccEsc(x)).join(', ')+'</div>':'')+'</article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">'+(predictive.coverage==='insufficient'?'NOT ENOUGH TASK HISTORY FOR RELIABLE PREDICTIONS':'NO EARLY-WARNING SIGNALS DETECTED')+'</div>')+'</div>';
html+='<div class="mr-meta" style="margin:8px 0 20px"><span>Specialists assessed: '+ccEsc((predictive.specialists||[]).length)+'</span><span>Warnings: '+ccEsc(predictive.alert_count||0)+'</span><span>'+ccEsc(predictive.method||'Read-only analysis')+'</span></div>';
html+='<div class="mr-hero"><div><div class="mr-kicker">EXECUTION CONTROL / READ-ONLY</div><h2>Task stream</h2><p>Inspect live, queued, failed and recently completed work. Dependency status is derived from explicit task references, not guesses.</p></div></div><div class="mr-toolbar"><select class="mr-select" onchange="setCommandFilter(this.value)"><option value="all" '+(commandCentreFilter==='all'?'selected':'')+'>ALL RECENT</option><option value="processing" '+(commandCentreFilter==='processing'?'selected':'')+'>PROCESSING</option><option value="pending" '+(commandCentreFilter==='pending'?'selected':'')+'>QUEUED</option><option value="blocked" '+(commandCentreFilter==='blocked'?'selected':'')+'>BLOCKED</option><option value="dependency_failed" '+(commandCentreFilter==='dependency_failed'?'selected':'')+'>DEPENDENCY FAILED</option><option value="stale" '+(commandCentreFilter==='stale'?'selected':'')+'>STALE</option><option value="failed" '+(commandCentreFilter==='failed'?'selected':'')+'>FAILED</option><option value="done" '+(commandCentreFilter==='done'?'selected':'')+'>COMPLETED</option></select><span class="mr-muted">Showing '+tasks.length+' of '+(d.tasks||[]).length+' recent task rows</span></div>';
html+='<div class="mr-grid">'+(tasks.length?tasks.map(t=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">#'+ccEsc(t.id)+'</span><span>'+ccEsc(t.bot)+'</span><span>'+ccEsc(t.kind)+'</span><span>'+ccEsc((t.display_status||t.status).toUpperCase())+'</span></div><h3>'+ccEsc(t.summary||'Task without a short description')+'</h3><div class="mr-meta"><span>Updated '+ccEsc(t.updated_at||'?')+'</span><span>Attempts '+ccEsc(t.attempts||0)+'</span></div>'+(t.blocked_by&&t.blocked_by.length?'<p style="color:#fbbf24">DEPENDENCIES: '+t.blocked_by.map(dep=>'#'+ccEsc(dep.id)+' '+ccEsc(dep.bot)+' ('+ccEsc(dep.status)+')').join(', ')+'</p>':'')+(t.recovery?'<div class="mr-meta" style="margin:8px 0;padding:8px;border-left:2px solid #e9b949"><b>RECOVERY / HUMAN REVIEW</b><span>'+ccEsc(t.recovery.detail)+'</span><span>'+ccEsc(t.recovery.assessed_at)+'</span></div>':'')+(t.error?'<p style="color:#fca5a5">'+ccEsc(t.error)+'</p>':'')+'<div class="mr-actions"><button class="mr-btn" onclick="showTaskTimeline('+Number(t.id)+')">EXECUTION TRACE</button></div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO TASKS MATCH THIS FILTER</div>')+'</div>';
html+='<div class="mr-muted">SOURCE: '+ccEsc(d.source||'local task database')+' ? SNAPSHOT '+ccEsc(d.ts||'')+' ? READ-ONLY VIEW ? NO TASKS WERE QUEUED, RESET OR MODIFIED</div>';host.innerHTML=html;}
let teamMemoryData=null,teamMemoryTab='memories',teamMemoryFilter='all',teamMemoryQuery='',teamMemoryEditingId=null,teamMemoryFormOpen=false,teamProjectPlan=null,teamProjectBrief='',teamProjectQueueKey='',teamProjectSpec={project_name:'',deliverables:[],acceptance_criteria:[]};
function tmEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function setOfficeSubtab(which){const ids={office:'office-cards',command:'command-room',memory:'memory-room'};Object.entries(ids).forEach(([k,id])=>{const el=document.getElementById(id);if(el)el.style.display=k===which?(k==='memory'?'block':''):'none';const tab=document.getElementById('mr-'+k+'-tab');if(tab)tab.classList.toggle('active',k===which);});}
function showOfficeRoom(){setOfficeSubtab('office');}
async function showCommandCentre(){setOfficeSubtab('command');await loadCommandCentre();}
async function showMemoryRoom(){setOfficeSubtab('memory');await loadTeamMemory();}
function showDockOfficeRoom(){const s=document.getElementById('starnet-scene'),v=document.getElementById('view-bots'),a=document.getElementById('dock-office-tab'),b=document.getElementById('dock-memory-tab');if(s)s.style.display='flex';if(v)v.style.display='none';if(a){a.style.background='rgba(125,211,252,.12)';a.style.borderColor='rgba(125,211,252,.65)';}if(b){b.style.background='rgba(240,98,146,.05)';b.style.borderColor='rgba(240,98,146,.25)';}}
async function showDockMemoryRoom(){const s=document.getElementById('starnet-scene'),v=document.getElementById('view-bots'),a=document.getElementById('dock-office-tab'),b=document.getElementById('dock-memory-tab');if(s)s.style.display='none';if(v)v.style.display='flex';if(a){a.style.background='rgba(125,211,252,.05)';a.style.borderColor='rgba(125,211,252,.25)';}if(b){b.style.background='rgba(240,98,146,.15)';b.style.borderColor='rgba(240,98,146,.65)';}await loadTeamMemory();}
async function loadTeamMemory(){const host=document.getElementById('memory-room');if(!host)return;host.innerHTML='<div class="mr-empty">SYNCING LOCAL TEAM MEMORY…</div>';try{const r=await fetch(BASE+'/team-memory',{cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Memory service unavailable');try{const xr=await fetch(BASE+'/team-memory/execution',{cache:'no-store'});d.execution=xr.ok?await xr.json():{ok:false,projects:[]};}catch(_){d.execution={ok:false,projects:[]};}try{const wf=await fetch(BASE+'/team-memory/workflow',{cache:'no-store'});d.workflow=wf.ok?await wf.json():{ok:false,projects:[],totals:{}};}catch(_){d.workflow={ok:false,projects:[],totals:{}};}try{const cr=await fetch(BASE+'/team-memory/completion',{cache:'no-store'});d.completion=cr.ok?await cr.json():{ok:false,projects:[]};}catch(_){d.completion={ok:false,projects:[]};}try{const qr=await fetch(BASE+'/team-memory/qa',{cache:'no-store'});d.qa=qr.ok?await qr.json():{ok:false,runs:[]};}catch(_){d.qa={ok:false,runs:[]};}try{const xr=await fetch(BASE+'/team-memory/changes',{cache:'no-store'});d.changes=xr.ok?await xr.json():{ok:false,projects:[]};}catch(_){d.changes={ok:false,projects:[]};}try{const rr=await fetch(BASE+'/team-memory/change-review',{cache:'no-store'});d.change_review=rr.ok?await rr.json():{ok:false,projects:[]};}catch(_){d.change_review={ok:false,projects:[]};}try{const hr=await fetch(BASE+'/team-memory/health',{cache:'no-store'});d.project_health=hr.ok?await hr.json():{ok:false,projects:[],totals:{}};}catch(_){d.project_health={ok:false,projects:[],totals:{}};}try{const ar=await fetch(BASE+'/team-memory/accountability',{cache:'no-store'});d.accountability=ar.ok?await ar.json():{ok:false,specialists:[]};}catch(_){d.accountability={ok:false,specialists:[]};}try{const ir=await fetch(BASE+'/team-memory/reliability',{cache:'no-store'});d.reliability=ir.ok?await ir.json():{ok:false,status:'unavailable',issues:[]};}catch(_){d.reliability={ok:false,status:'unavailable',issues:[]};}teamMemoryData=d;renderTeamMemory();}catch(e){host.innerHTML='<div class="mr-empty">MEMORY SERVICE UNAVAILABLE<br><br>'+tmEsc(e.message)+'<br><button class="mr-btn" style="margin-top:12px" onclick="loadTeamMemory()">RETRY</button></div>';}}
function setTeamMemoryTab(tab){teamMemoryTab=tab;teamMemoryFormOpen=false;teamMemoryEditingId=null;renderTeamMemory();}
async function loadProjectIntelMatches(){const q=document.getElementById('project-intel-query'),host=document.getElementById('project-intel-results');if(!host)return;const brief=(q?q.value:'').trim();if(!brief){host.innerHTML='<div class="mr-empty">Enter a project brief to compare it with archived work.</div>';return;}host.innerHTML='<div class="mr-empty">COMPARING LOCAL PROJECT HISTORY…</div>';try{const r=await fetch(BASE+'/team-project-intelligence?brief='+encodeURIComponent(brief),{cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Project comparison unavailable');const matches=d.similar_projects||[];host.innerHTML='<div class="mr-hero"><div><div class="mr-kicker">MATCHED ARCHIVED WORK</div><h2>'+matches.length+' relevant project(s)</h2><p>These are historical references, not guaranteed outcomes. Review the recorded team and result before using them.</p></div></div><div class="mr-grid">'+(matches.length?matches.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc((p.status||'unknown').toUpperCase())+'</span><span>Task #'+tmEsc(p.task_id)+'</span><span>Match '+Math.round((p.relevance||0)*100)+'%</span></div><h3>'+tmEsc(p.title)+'</h3><div class="mr-project-outcome"><div class="mr-meta">TEAM USED</div><p>'+tmEsc((p.team||[]).join(' → '))+'</p></div><p>'+tmEsc((p.brief||'').slice(0,500))+'</p><div class="mr-muted">Artifact verified: '+(p.artifact_verified?'YES':'NO')+'</div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO CLOSE MATCHES FOUND. Try a broader project description.</div>')+'</div>';}catch(e){host.innerHTML='<div class="mr-empty">PROJECT COMPARISON FAILED<br><br>'+tmEsc(e.message)+'</div>';}}
function renderTeamMemory(){const host=document.getElementById('memory-room');if(!host||!teamMemoryData)return;const d=teamMemoryData,c=d.counts||{};let body='';
 if(teamMemoryTab==='change-review'){
  const rv=d.change_review||{},projects=rv.projects||[];
  body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / CHANGE REVIEW INTELLIGENCE v3</div><h2>Change review inbox</h2><p>Changed deliverables are grouped by project and stage. Natrix explains why a test deserves attention using the captured file evidence and static dependency hints. Every recommendation requires your decision.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH INBOX</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">REVIEW POLICY</span><span>APPEND-ONLY DECISIONS · NO AUTO-TESTS</span></div><p>'+tmEsc(rv.policy||'Human review only. No tests, builds, repairs or queue changes are triggered.')+'</p><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(rv.pending_reviews||0)+'</strong><span>Pending recommendations</span></div><div class="mr-stat"><strong>'+tmEsc(projects.length)+'</strong><span>Tracked projects</span></div><div class="mr-stat"><strong>'+tmEsc(projects.reduce((n,p)=>n+(p.changed_files||[]).length,0))+'</strong><span>Changed files</span></div></div></div>';
  body+='<div class="mr-grid">'+(projects.length?projects.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(p.project_id)+'</span><span>'+tmEsc((p.changed_files||[]).length)+' changed files</span><span>'+tmEsc((p.recommendations||[]).length)+' review items</span></div><h3>'+tmEsc((p.brief||'').slice(0,150))+'</h3><div class="mr-project-outcome"><div class="mr-meta">CHANGED FILE EVIDENCE</div>'+((p.changed_files||[]).length?p.changed_files.map(f=>'<p><b>'+tmEsc(f.change_type.toUpperCase())+'</b> · '+tmEsc(f.bot)+' / stage '+tmEsc(f.stage)+' · task #'+tmEsc(f.task_id)+'<br>'+tmEsc(f.artifact_path)+'</p>').join(''):'<p class="mr-muted">No currently changed files in the latest captured state.</p>')+'</div>'+((p.recommendations||[]).length?p.recommendations.map(x=>'<div class="mr-project-outcome"><div class="mr-meta"><span class="mr-chip '+(x.review.decision==='pending'?'review':'')+'">'+tmEsc(x.review.decision.toUpperCase())+'</span><span>STAGE '+tmEsc(x.stage)+'</span><span>'+tmEsc(x.confidence.toUpperCase())+' CONFIDENCE</span></div><h3>Review stage '+tmEsc(x.stage)+' test coverage</h3><p>'+tmEsc(x.reason)+'</p><p class="mr-muted">'+tmEsc(x.recommendation)+'</p><div class="mr-meta">EVIDENCE</div>'+(x.evidence||[]).map(e=>'<p class="mr-muted">'+tmEsc(e.change_type.toUpperCase())+' · '+tmEsc(e.specialist)+' · task #'+tmEsc(e.task_id)+'<br>'+tmEsc(e.path)+'</p>').join('')+(x.review.note?'<p class="mr-muted">Last note: '+tmEsc(x.review.note)+'</p>':'')+(x.review.decision==='pending'?'<div class="mr-actions"><button class="mr-btn primary" onclick="decideChangeReview(\''+x.recommendation_key+'\',\'approved\')">APPROVE TEST RECOMMENDATION</button><button class="mr-btn" onclick="decideChangeReview(\''+x.recommendation_key+'\',\'dismissed\')">DISMISS</button><button class="mr-btn" onclick="decideChangeReview(\''+x.recommendation_key+'\',\'reviewed\')">MARK REVIEWED</button></div>':'<div class="mr-meta">Decision recorded · '+tmEsc(x.review.reviewed_at||'')+'</div>')+'</div>').join(''):'<p class="mr-muted">No test recommendations have been generated from captured changes yet.</p>')+'</article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO APPROVED PROJECTS TRACKED YET</div>')+'</div>';
 }else if(teamMemoryTab==='health'){
  const ph=d.project_health||{},projects=ph.projects||[],tot=ph.totals||{};
  const fmtHealthSeconds=v=>v==null?'Not measurable':v>=3600?(v/3600).toFixed(1)+'h':Math.round(v/60)+'m';
  body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / UNIFIED PROJECT HEALTH v1</div><h2>Project health overview</h2><p>One read-only view of execution progress, blockers, QA findings, regression comparisons, change-review decisions and handover approval. Natrix combines recorded evidence; it does not silently run or repair project work.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH PROJECT HEALTH</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">HEALTH POLICY</span><span>READ-ONLY AGGREGATION · NO AUTO-EXECUTION</span></div><p>'+tmEsc(ph.policy||'Health is calculated from recorded project evidence only. Missing measurements are never treated as passing.')+'</p><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(ph.count||0)+'</strong><span>Tracked projects</span></div><div class="mr-stat"><strong>'+tmEsc(tot.attention||0)+'</strong><span>Need attention</span></div><div class="mr-stat"><strong>'+tmEsc(tot.watch||0)+'</strong><span>On watch</span></div><div class="mr-stat"><strong>'+tmEsc(tot.qa_failed||0)+'</strong><span>QA failures</span></div><div class="mr-stat"><strong>'+tmEsc(tot.regressions||0)+'</strong><span>Regression alerts</span></div><div class="mr-stat"><strong>'+tmEsc(tot.pending_reviews||0)+'</strong><span>Pending change reviews</span></div></div></div>';
  body+='<div class="mr-grid">'+(projects.length?projects.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(p.status==='on_track'?'': 'review')+'">'+tmEsc(p.status.replaceAll('_',' ').toUpperCase())+'</span><span>'+tmEsc(p.project_id)+'</span><span>HANDOVER · '+tmEsc((p.handover_status||'unavailable').replaceAll('_',' ').toUpperCase())+'</span></div><h3>'+tmEsc((p.brief||'').slice(0,180))+'</h3><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(p.progress_percent)+'%</strong><span>Execution progress</span></div><div class="mr-stat"><strong>'+tmEsc(p.verified_completion_percent)+'%</strong><span>Verified requirements</span></div><div class="mr-stat"><strong>'+tmEsc(p.completed_stages)+' / '+tmEsc(p.stage_count)+'</strong><span>Stages complete</span></div><div class="mr-stat"><strong>'+tmEsc(p.blocked_stages+p.delayed_stages+p.failed_or_missing_stages)+'</strong><span>Blocked / delayed / failed</span></div><div class="mr-stat"><strong>'+tmEsc(p.pending_change_reviews)+'</strong><span>Pending change reviews</span></div><div class="mr-stat"><strong>'+tmEsc(fmtHealthSeconds(p.remaining_estimated_seconds))+'</strong><span>Estimated remaining workload</span></div></div><div class="mr-perfbar"><i style="width:'+Math.max(0,Math.min(100,p.progress_percent||0))+'%"></i></div><p class="mr-muted">Estimate confidence: '+tmEsc((p.remaining_estimate_confidence||'insufficient').replaceAll('_',' '))+' · '+tmEsc(p.changed_files)+' tracked changed/current files · '+tmEsc(p.capture_count)+' checkpoints</p><div class="mr-project-outcome"><div class="mr-meta">HEALTH FINDINGS</div>'+(p.reasons||[]).map((reason,i)=>'<p class="mr-muted">'+(i+1)+'. '+tmEsc(reason)+'</p>').join('')+'</div><div class="mr-project-outcome"><div class="mr-meta">STAGE HEALTH MATRIX</div>'+(p.stages||[]).map(s=>'<div class="mr-project-outcome"><div class="mr-meta"><span class="mr-chip '+(s.status==='done'?'':'review')+'">'+tmEsc(String(s.status||'unknown').toUpperCase())+'</span><span>STAGE '+tmEsc(s.stage)+' · '+tmEsc(String(s.bot||'').toUpperCase())+'</span><span>TASK #'+tmEsc(s.task_id)+'</span></div><p>Static QA: <b>'+tmEsc(s.qa.status.toUpperCase())+'</b> · Tests: <b>'+tmEsc(s.tests.latest_status.toUpperCase())+'</b> · Regression: <b>'+tmEsc(s.tests.regression_status.replaceAll('_',' ').toUpperCase())+'</b></p>'+(s.blocked_by&&s.blocked_by.length?'<p class="mr-muted">Blocked by '+s.blocked_by.map(x=>'task #'+tmEsc(x.task_id)+' ('+tmEsc(x.status)+')').join(', ')+'</p>':'')+(s.qa.findings||[]).slice(0,4).map(f=>'<p class="mr-muted">['+tmEsc(f.level.toUpperCase())+'] '+tmEsc(f.code)+': '+tmEsc(f.message)+'</p>').join('')+(s.tests.regression&&s.tests.regression.newly_failing&&s.tests.regression.newly_failing.length?'<p class="mr-muted">Newly failing tests: '+s.tests.regression.newly_failing.map(tmEsc).join(', ')+'</p>':'')+(s.tests.baseline?'<p class="mr-muted">Baseline '+tmEsc(s.tests.baseline.version_label)+' · '+tmEsc(s.tests.baseline.passing_tests)+' passing tests</p>':'')+'</div>').join('')+'</div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO APPROVED PROJECTS TRACKED YET<br><br>Once you approve a multi-agent project plan, Natrix will automatically show its real execution, quality and handover signals here. Existing tasks are not retroactively registered.</div>')+'</div>';
 }else if(teamMemoryTab==='workflow'){
  const wf=d.workflow||{},projects=wf.projects||[],tot=wf.totals||{};
  const actionLabel=v=>({continue_dependency_queue:'DEPENDENCY QUEUE CONTINUES',human_review_required:'HUMAN REVIEW REQUIRED',specialist_attention:'SPECIALIST ATTENTION',wait_for_specialist_or_dependency:'WAITING FOR SPECIALIST / DEPENDENCY',human_review_then_explicit_repair:'QA FAILED - DEPENDENT STAGES HELD',review_recommended_queue_continues:'REVIEW RECOMMENDED - QUEUE CONTINUES'}[v]||String(v||'UNKNOWN').replaceAll('_',' ').toUpperCase());
  body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / AUTONOMOUS PROJECT WORKFLOW v1</div><h2>Project workflow control</h2><p>When an approved specialist stage completes, Natrix automatically checkpoints its reported deliverables and runs bounded static QA. A failed static QA result holds dependent stages until the reported artifact is corrected and QA passes. Ambiguous results are clearly surfaced; runtime tests, repairs and deployment remain approval-gated.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH WORKFLOW</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">AUTOMATION POLICY</span><span>EVENT-DRIVEN · LOCAL · GUARDED</span></div><p>'+tmEsc(wf.policy||'Only approved project tasks are monitored. Static checks never execute project code. Runtime tests, repair, builds, deployment and handover acceptance require explicit approval.')+'</p><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(wf.count||0)+'</strong><span>Approved projects</span></div><div class="mr-stat"><strong>'+tmEsc(tot.waiting||0)+'</strong><span>Stages waiting</span></div><div class="mr-stat"><strong>'+tmEsc(tot.qa_passed||0)+'</strong><span>Automatic QA passed</span></div><div class="mr-stat"><strong>'+tmEsc(tot.qa_failed||0)+'</strong><span>Automatic QA failed</span></div><div class="mr-stat"><strong>'+tmEsc(tot.review_required||0)+'</strong><span>Human review needed</span></div><div class="mr-stat"><strong>'+tmEsc(tot.handover_ready||0)+'</strong><span>Handover ready</span></div></div></div>';
  body+='<div class="mr-grid">'+(projects.length?projects.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(p.status==='completed'?'':'review')+'">'+tmEsc(String(p.status||'').toUpperCase())+'</span><span>'+tmEsc(p.project_id)+'</span><span>ROOT TASK #'+tmEsc(p.root_task_id)+'</span></div><h3>'+tmEsc((p.brief||'').slice(0,180))+'</h3><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(p.progress_percent)+'%</strong><span>Project progress</span></div><div class="mr-stat"><strong>'+tmEsc(p.completed_stages)+' / '+tmEsc(p.stage_count)+'</strong><span>Stages completed</span></div><div class="mr-stat"><strong>'+tmEsc(p.requirements_approved)+' / '+tmEsc(p.requirements_total)+'</strong><span>Human-approved requirements</span></div><div class="mr-stat"><strong>'+tmEsc(p.handover_ready?'READY':'NOT READY')+'</strong><span>Handover gate</span></div></div><div class="mr-perfbar"><i style="width:'+Math.max(0,Math.min(100,p.progress_percent||0))+'%"></i></div><div class="mr-project-outcome"><div class="mr-meta">AUTOMATED STAGE PIPELINE</div>'+(p.stages||[]).map(s=>'<div class="mr-project-outcome"><div class="mr-meta"><span class="mr-chip '+(s.status==='done'&&s.qa.status==='passed'?'':'review')+'">'+tmEsc(String(s.status||'unknown').toUpperCase())+'</span><span>STAGE '+tmEsc(s.stage)+' · '+tmEsc(String(s.bot||'').toUpperCase())+'</span><span>TASK #'+tmEsc(s.task_id)+'</span></div><p>Artifact checkpoint: '+tmEsc((s.workflow_events||[]).some(e=>e.type==='artifact_checkpoint'&&e.status==='captured')?'CAPTURED':'PENDING / NOT RECORDED')+' · Automatic static QA: <b>'+tmEsc(String(s.qa.status||'not_run').toUpperCase())+'</b></p><p class="mr-muted">'+tmEsc(actionLabel(s.next_action))+'</p>'+(s.qa.findings||[]).slice(0,5).map(f=>'<p class="mr-muted">['+tmEsc(String(f.level||'').toUpperCase())+'] '+tmEsc(f.code)+': '+tmEsc(f.message)+'</p>').join('')+(s.error?'<p class="mr-muted">SPECIALIST ERROR: '+tmEsc(s.error)+'</p>':'')+'</div>').join('')+'</div><div class="mr-project-outcome"><div class="mr-meta">FINAL HANDOVER GATE</div><p>'+tmEsc(String(p.handover_status||'unavailable').replaceAll('_',' ').toUpperCase())+' · '+(p.handover_ready?'Ready for final human acceptance':'Requirement review or evidence still outstanding')+'</p><p class="mr-muted">Natrix never marks requirements accepted on your behalf.</p></div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO APPROVED PROJECTS TRACKED YET<br><br>Generate a plan in Project Planner and confirm queueing. The workflow engine attaches only to the exact specialist tasks created by that approval.</div>')+'</div>';
 }else if(teamMemoryTab==='execution'){
  const ex=d.execution||{},projects=ex.projects||[];body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / LIVE PROJECT EXECUTION</div><h2>Forecast vs actual progress</h2><p>Every approved planner project is linked to its real specialist task IDs. Natrix reconciles completion, measured elapsed time, dependency blockers and remaining workload from the live queue.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH LIVE DATA</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">MONITORING POLICY</span><span>READ-ONLY · NO AUTO-RETRY · NO REASSIGNMENT</span></div><p>'+tmEsc(ex.policy||'Project execution data is read from the local task database.')+'</p></div>';
  body+='<div class="mr-grid">'+(projects.length?projects.map(p=>{const rem=p.remaining_estimated_seconds==null?'Not measurable':(p.remaining_estimated_seconds>=3600?(p.remaining_estimated_seconds/3600).toFixed(1)+'h':Math.round(p.remaining_estimated_seconds/60)+'m');return '<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(p.status==='completed'?'':'review')+'">'+tmEsc(p.status.toUpperCase())+'</span><span>'+tmEsc(p.project_id)+'</span><span>Root task #'+tmEsc(p.root_task_id)+'</span></div><h3>'+tmEsc(p.project_name||((p.brief||'').slice(0,150)))+'</h3><p class="mr-muted">'+tmEsc((p.brief||'').slice(0,220))+'</p><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(p.progress_percent)+'%</strong><span>Completed stages</span></div><div class="mr-stat"><strong>'+tmEsc(p.completed_stages)+' / '+tmEsc(p.stage_count)+'</strong><span>Specialists complete</span></div><div class="mr-stat"><strong>'+tmEsc(rem)+'</strong><span>Expected remaining workload</span></div><div class="mr-stat"><strong>'+tmEsc(p.delayed_stages+p.blocked_stages+p.failed_or_missing_stages)+'</strong><span>Stages needing attention</span></div></div><div class="mr-perfbar"><i style="width:'+Math.max(0,Math.min(100,p.progress_percent||0))+'%"></i></div><p class="mr-muted">Remaining estimate: '+tmEsc((p.remaining_estimate_confidence||'insufficient').replaceAll('_',' '))+(p.actual_vs_forecast_ratio?' · observed timing factor '+tmEsc(p.actual_vs_forecast_ratio)+'×':'')+' · completed workload '+Math.round((p.actual_completed_work_seconds||0)/60)+' min</p><div class="mr-project-outcome"><div class="mr-meta">STAGE-BY-STAGE EXECUTION</div>'+(p.stages||[]).map(s=>'<div class="mr-project-outcome"><div class="mr-meta"><span class="mr-chip '+(s.display_status==='done'?'':'review')+'">'+tmEsc(s.display_status.toUpperCase())+'</span><span>STAGE '+tmEsc(s.stage)+' · '+tmEsc(s.bot.toUpperCase())+'</span><span>TASK #'+tmEsc(s.task_id)+'</span></div><p>'+tmEsc(s.role)+' · '+(s.actual_seconds!=null?'Actual '+Math.round(s.actual_seconds/60)+'m':s.elapsed_seconds!=null?'Elapsed '+Math.round(s.elapsed_seconds/60)+'m':'Not started')+(s.forecast&&s.forecast.median_seconds?' · Forecast '+Math.round(s.forecast.median_seconds/60)+'m':' · No reliable duration baseline')+'</p>'+(s.blocked_by&&s.blocked_by.length?'<p class="mr-muted">BLOCKED BY: '+s.blocked_by.map(b=>'#'+b.task_id+' ('+b.status+')').join(', ')+'</p>':'')+(s.error?'<p class="mr-muted">ERROR: '+tmEsc(s.error)+'</p>':'')+'</div>').join('')+'</div></article>';}).join(''):'<div class="mr-empty" style="grid-column:1/-1">NO APPROVED PROJECTS TRACKED YET<br><br>Generate a project plan and use CONFIRM &amp; QUEUE THIS PLAN. Tracking starts only after that approval action creates its specialist tasks.</div>')+'</div>';
 }else if(teamMemoryTab==='completion'){
  const cp=d.completion||{},qaRuns=(d.qa||{}).runs||[],testData=(d.qa||{}).tests||{},testProfiles=testData.profiles||[],testRuns=testData.runs||[],testBaselines=testData.baselines||[],projects=cp.projects||[];body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / PROJECT COMPLETION INTELLIGENCE</div><h2>Deliverable verification & handover</h2><p>Reported completion is kept separate from verified completion. Natrix checks only real artifact paths returned by specialists; file presence is evidence, not proof that the work meets the brief. Every requirement needs your review.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH VERIFICATION</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">VERIFICATION POLICY</span><span>READ-ONLY TASK DATA · HUMAN APPROVAL REQUIRED</span></div><p>'+tmEsc(cp.policy||'Artifact checks and handover reviews are local and read-only.')+'</p></div>';
  body+='<div class="mr-grid">'+(projects.length?projects.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(p.handover_ready?'':'review')+'">'+tmEsc(p.handover_status.replaceAll('_',' ').toUpperCase())+'</span><span>'+tmEsc(p.project_id)+'</span><span>Root task #'+tmEsc(p.root_task_id)+'</span></div><h3>'+tmEsc(p.project_name||((p.brief||'').slice(0,180)))+'</h3><p class="mr-muted">'+tmEsc((p.brief||'').slice(0,240))+'</p>'+(p.deliverables&&p.deliverables.length?'<div class="mr-project-outcome"><div class="mr-meta">APPROVED DELIVERABLES</div>'+p.deliverables.map(x=>'<p>• '+tmEsc(x)+'</p>').join('')+'</div>':'')+'<div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(p.reported_completion_percent)+'%</strong><span>Reported task completion</span></div><div class="mr-stat"><strong>'+tmEsc(p.verified_completion_percent)+'%</strong><span>Human-approved requirements</span></div><div class="mr-stat"><strong>'+tmEsc(p.requirements_approved)+' / '+tmEsc(p.requirements_total)+'</strong><span>Requirements approved</span></div></div><div class="mr-perfbar"><i style="width:'+Math.max(0,Math.min(100,p.verified_completion_percent||0))+'%"></i></div>'+(p.requirements||[]).map(q=>'<div class="mr-project-outcome"><div class="mr-meta"><span class="mr-chip '+(q.status==='approved'?'':'review')+'">'+tmEsc(q.status.replaceAll('_',' ').toUpperCase())+'</span><span>'+tmEsc(q.title)+'</span></div><p>'+tmEsc(q.description||'')+'</p><p class="mr-muted">Evidence: '+(q.evidence_ready?(q.requirement_id.includes(':criterion:')?'all stages done + reported artifacts; criterion still needs manual verification':'task done + at least one nonempty artifact file'):'not yet sufficient')+' · Task state: '+tmEsc(q.task_status)+'</p>'+(q.requirement_id.includes(':stage:')?(()=>{const n=Number(q.requirement_id.split(':stage:')[1]),qa=qaRuns.find(x=>x.project_id===p.project_id&&x.stage===n),st=(p.stages||[]).find(x=>x.stage===n),profile=testProfiles.find(x=>x.project_id===p.project_id&&x.stage===n),lastTest=testRuns.find(x=>x.project_id===p.project_id&&x.stage===n),baseline=testBaselines.find(x=>x.project_id===p.project_id&&x.stage===n);return '<div class="mr-project-outcome"><div class="mr-meta"><span>STATIC QA · '+tmEsc(qa?qa.status.toUpperCase():'NOT RUN')+'</span><span>Task #'+tmEsc(st?st.task_id:'')+'</span></div>'+(qa?(qa.findings||[]).map(f=>'<p class="mr-muted">['+tmEsc(f.level.toUpperCase())+'] '+tmEsc(f.code)+': '+tmEsc(f.message)+'</p>').join(''):'<p class="mr-muted">Run safe static validators against the exact artifact paths reported by this specialist.</p>')+'<div class="mr-actions"><button class="mr-btn" onclick="runProjectQA(&quot;'+encodeURIComponent(p.project_id)+'&quot;,'+n+')">RUN STATIC QA</button>'+(qa&&qa.status==='failed'&&st&&st.bot==='dexter'?'<button class="mr-btn primary" onclick="sendProjectRepair(&quot;'+encodeURIComponent(p.project_id)+'&quot;,'+n+')">SEND REPAIR TO DEXTER</button>':'')+'</div><div class="mr-meta"><span>RUNTIME TESTS · '+(profile&&profile.enabled?'PROFILE ENABLED':'NO APPROVED PROFILE')+'</span>'+(profile?' · '+tmEsc(profile.executable.split(/[\\\\/]/).pop())+' '+tmEsc(profile.argv.join(' ')):'')+'</div><div class="mr-actions"><button class="mr-btn" onclick="configureProjectTests(&quot;'+encodeURIComponent(p.project_id)+'&quot;,'+n+')">'+(profile?'EDIT TEST PROFILE':'CONFIGURE TEST PROFILE')+'</button>'+(profile&&profile.enabled&&(!profile.repair_task_id||profile.repair_status==='done')?'<button class="mr-btn primary" onclick="runProjectTests(&quot;'+encodeURIComponent(p.project_id)+'&quot;,'+n+')">RUN APPROVED TESTS</button>':profile&&profile.repair_task_id&&profile.repair_status!=='done'?'<span class="mr-muted">WAITING FOR DEXTER REPAIR #'+tmEsc(profile.repair_task_id)+'</span>':'')+'</div>'+(baseline?'<p class="mr-muted">BASELINE: '+tmEsc(baseline.version_label)+' · '+tmEsc(baseline.passing_tests)+' passing tests · '+tmEsc(baseline.created_at)+'</p>':'<p class="mr-muted">NO REGRESSION BASELINE SET</p>')+(lastTest?'<p class="mr-muted">LAST RUN: '+tmEsc(lastTest.status.toUpperCase())+' · exit '+tmEsc(lastTest.exit_code)+' · '+tmEsc(lastTest.duration_seconds)+'s · '+tmEsc(lastTest.finished_at)+' · '+tmEsc((lastTest.version_label||'unlabelled version'))+'</p>'+(lastTest.regression_status&&lastTest.regression_status!=='not_compared'?'<div class="mr-project-outcome"><b>REGRESSION CHECK: '+tmEsc(lastTest.regression_status.replaceAll('_',' ').toUpperCase())+'</b>'+(lastTest.regression&&lastTest.regression.baseline_version?'<p>Compared with '+tmEsc(lastTest.regression.baseline_version)+' · '+tmEsc(lastTest.regression.compared_tests)+' previously passing tests</p>':'')+(lastTest.regression&&lastTest.regression.newly_failing&&lastTest.regression.newly_failing.length?'<p style="color:#ff7777">NEW FAILURES: '+lastTest.regression.newly_failing.map(tmEsc).join(', ')+'</p>':'')+(lastTest.regression&&lastTest.regression.missing_previous_tests&&lastTest.regression.missing_previous_tests.length?'<p style="color:#f4c46b">MISSING TESTS: '+lastTest.regression.missing_previous_tests.map(tmEsc).join(', ')+'</p>':'')+'</div>':'')+'<pre class="mr-muted" style="white-space:pre-wrap;max-height:180px;overflow:auto">'+tmEsc((lastTest.stderr||lastTest.stdout||'No output').slice(-4000))+'</pre>'+(lastTest&&lastTest.status==='passed'?'<button class="mr-btn" onclick="setProjectTestBaseline(&quot;'+encodeURIComponent(p.project_id)+'&quot;,'+n+','+lastTest.id+')">SET / UPDATE PASSING BASELINE</button>':'')+(lastTest&&['failed','timed_out'].includes(lastTest.status)&&st&&st.bot==='dexter'?'<button class="mr-btn primary" onclick="sendTestRepair(&quot;'+encodeURIComponent(p.project_id)+'&quot;,'+n+')">SEND TEST FAILURE TO DEXTER</button>':''):'')+'</div>';})():'')+(q.artifacts||[]).map(a=>'<div class="mr-meta" style="align-items:center;word-break:break-all"><span>'+tmEsc(a.check.replaceAll('_',' '))+' · '+tmEsc(a.size_bytes==null?'size unknown':a.size_bytes+' bytes')+'</span>'+(a.exists?'<button class="mr-btn" onclick="openFolder(\''+encodeURIComponent(a.reported_path)+'\')">OPEN LOCATION</button>':'')+'</div><div class="mr-muted">'+tmEsc(a.reported_path)+'</div>').join('')+(q.review_note?'<p class="mr-muted">Review note: '+tmEsc(q.review_note)+'</p>':'')+(q.evidence_ready&&q.status!=='approved'?'<div class="mr-actions"><button class="mr-btn primary" onclick="reviewCompletionRequirement(\''+encodeURIComponent(p.project_id)+'\',\''+encodeURIComponent(q.requirement_id)+'\',\'approve\')">REVIEW & ACCEPT</button><button class="mr-btn" onclick="reviewCompletionRequirement(\''+encodeURIComponent(p.project_id)+'\',\''+encodeURIComponent(q.requirement_id)+'\',\'reject\')">REJECT</button></div>':'')+'</div>').join('')+'</article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO APPROVED PROJECTS TO VERIFY YET<br><br>New planner-approved projects will appear here after their specialist stages begin reporting results.</div>')+'</div>';

  const changeProjects=(d.changes||{}).projects||[];body+='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / PROJECT CHANGE INTELLIGENCE</div><h2>File history & impact analysis</h2><p>Natrix automatically captures a checkpoint when an approved specialist stage completes. You can also create a manual checkpoint. Natrix compares SHA-256 hashes of only the exact files reported by project tasks, then maps static imports between those reported files and suggests which approved stage tests deserve review.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH CHANGE DATA</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">CHANGE TRACKING POLICY</span><span>AUTOMATIC STAGE CHECKPOINTS · APPEND-ONLY · NO AUTO-TESTS</span></div><p>First capture establishes the starting point. Later captures identify added or modified content. Import links are static hints, not complete runtime dependency graphs; no files are edited and no test commands are run.</p></div><div class="mr-grid">'+(changeProjects.length?changeProjects.map(cp=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(cp.project_id)+'</span><span>'+(cp.captures||[]).length+' recent captures</span><span>'+(cp.files||[]).length+' tracked reported files</span></div><h3>'+tmEsc((cp.brief||'').slice(0,150))+'</h3><div class="mr-actions"><button class="mr-btn primary" onclick="captureProjectChanges(\''+encodeURIComponent(cp.project_id)+'\')" >CAPTURE MANUAL CHECKPOINT</button></div><div class="mr-project-outcome"><div class="mr-meta">LATEST FILE STATES</div>'+((cp.files||[]).length?cp.files.map(f=>'<p><b>'+tmEsc(f.change_type.toUpperCase())+'</b> · '+tmEsc(f.bot)+' / stage '+tmEsc(f.stage)+' · '+tmEsc(f.artifact_path)+'<br><span class="mr-muted">'+tmEsc(f.file_status)+' · '+tmEsc(f.size_bytes==null?'size unknown':f.size_bytes+' bytes')+' · '+tmEsc(f.captured_at)+'</span>'+(f.dependents&&f.dependents.length?'<br><span class="mr-muted">IMPORTERS: '+f.dependents.map(x=>tmEsc(x.dependent)).join(', ')+'</span>':'')+'</p>').join(''):'<p class="mr-muted">No checkpoints captured yet. Capture after the team reports its files.</p>')+'</div><div class="mr-project-outcome"><div class="mr-meta">STATIC DEPENDENCY LINKS · '+(cp.dependencies||[]).length+'</div>'+((cp.dependencies||[]).length?cp.dependencies.map(e=>'<p>'+tmEsc(e.dependent)+' → '+tmEsc(e.dependency)+' · '+tmEsc(e.confidence)+' confidence · '+tmEsc(e.method)+'</p>').join(''):'<p class="mr-muted">No dependency edges could be established between the currently reported files.</p>')+'</div><div class="mr-project-outcome"><div class="mr-meta">SUGGESTED TEST REVIEWS</div>'+((cp.test_suggestions||[]).length?cp.test_suggestions.map(s=>'<p><b>Stage '+tmEsc(s.stage)+'</b> · '+(s.profile_enabled?'APPROVED PROFILE ENABLED':'NO APPROVED PROFILE')+'<br>'+tmEsc(s.reason)+'<br><span class="mr-muted">'+tmEsc(s.recommendation)+'</span></p>').join(''):'<p class="mr-muted">No added or modified files detected in the latest checkpoint comparison.</p>')+'</div><div class="mr-project-outcome"><div class="mr-meta">CHECKPOINT HISTORY</div>'+((cp.captures||[]).length?cp.captures.map(c=>'<p>#'+tmEsc(c.id)+' · '+tmEsc(c.captured_at)+' · '+tmEsc(c.artifact_count)+' reported files · '+tmEsc(c.changed_count)+' added/modified · '+tmEsc(c.capture_source==='automatic_stage_completion'?'AUTOMATIC':'MANUAL')+'</p>').join(''):'<p class="mr-muted">No checkpoint history yet.</p>')+'</div><div class="mr-project-outcome"><div class="mr-meta">AUTOMATIC COMPLETION EVENTS</div>'+((cp.auto_events||[]).length?cp.auto_events.map(e=>'<p><b>'+tmEsc(e.state.toUpperCase())+'</b> · stage '+tmEsc(e.stage)+' · task #'+tmEsc(e.task_id)+' · '+tmEsc(e.attempted_at)+(e.error?'<br><span class="mr-muted">'+tmEsc(e.error)+'</span>':'')+'</p>').join(''):'<p class="mr-muted">No specialist stage has completed for this project yet.</p>')+'</div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO APPROVED PROJECTS TRACKED YET</div>')+'</div>';
 }else if(teamMemoryTab==='planner'){ 
  const plan=teamProjectPlan,stages=plan?(plan.stages||[]):[];
  body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / PROJECT PILOT LAUNCHER v1</div><h2>Define a project pilot</h2><p>Set the outcome, concrete deliverables and measurable acceptance criteria. Natrix will assemble a team using local memory and real specialist history, then wait for your approval before creating tasks.</p></div></div><div class="mr-card"><label class="mr-muted" for="team-project-name">PROJECT NAME</label><input id="team-project-name" maxlength="120" value="'+tmEsc(teamProjectSpec.project_name||'')+'" oninput="teamProjectSpec.project_name=this.value;teamProjectPlan=null;teamProjectQueueKey=null;" placeholder="e.g. Genesis Survival Prototype" style="width:100%;margin:8px 0 14px;background:#0b1018;border:1px solid #2b394c;border-radius:10px;color:#e5edf7;padding:11px;font:13px Inter,sans-serif"><label class="mr-muted" for="team-project-brief">PROJECT OBJECTIVE</label><textarea id="team-project-brief" maxlength="6000" oninput="teamProjectBrief=this.value;teamProjectPlan=null;teamProjectQueueKey=null;" style="width:100%;min-height:95px;margin-top:8px;background:#0b1018;border:1px solid #2b394c;border-radius:10px;color:#e5edf7;padding:12px;font:13px Inter,sans-serif;resize:vertical" placeholder="Describe the outcome and what problem this project solves.">'+tmEsc(teamProjectBrief)+'</textarea><div class="mr-grid" style="margin-top:12px"><div><label class="mr-muted" for="team-project-deliverables">DELIVERABLES · ONE PER LINE</label><textarea id="team-project-deliverables" oninput="teamProjectPlan=null;teamProjectQueueKey=null;" style="width:100%;min-height:105px;margin-top:7px;background:#0b1018;border:1px solid #2b394c;border-radius:10px;color:#e5edf7;padding:11px;font:13px Inter,sans-serif" placeholder="Playable prototype\nSetup guide\nSource project files">'+tmEsc((teamProjectSpec.deliverables||[]).join('\n'))+'</textarea></div><div><label class="mr-muted" for="team-project-criteria">ACCEPTANCE CRITERIA · ONE PER LINE</label><textarea id="team-project-criteria" oninput="teamProjectPlan=null;teamProjectQueueKey=null;" style="width:100%;min-height:105px;margin-top:7px;background:#0b1018;border:1px solid #2b394c;border-radius:10px;color:#e5edf7;padding:11px;font:13px Inter,sans-serif" placeholder="Project opens without errors\nCore gameplay loop is playable\nAll deliverables are documented">'+tmEsc((teamProjectSpec.acceptance_criteria||[]).join('\n'))+'</textarea></div></div><div class="mr-actions"><button class="mr-btn primary" id="team-plan-generate" onclick="generateTeamProjectPlan()">ASSEMBLE PILOT TEAM & PREVIEW</button><span class="mr-muted">Planning only · no tasks created</span></div></div>';
  if(plan){
   const retrieval=plan.retrieval||{};body+='<div class="mr-card"><div class="mr-meta"><span class="mr-chip">MEMORY RETRIEVAL</span><span>'+tmEsc((retrieval.mode||'keyword-fallback').toUpperCase())+'</span><span>'+tmEsc(retrieval.indexed_documents||0)+' indexed records</span></div><p>'+(retrieval.mode==='semantic+keyword'?'Local Nomic embeddings are finding related decisions and project outcomes by meaning, combined with keyword relevance.':'Semantic service is unavailable; keyword search is still active.')+'</p></div>';
   body+='<div class="mr-hero"><div><div class="mr-kicker">PILOT REVIEW / '+tmEsc((plan.pilot_spec||{}).project_name||'UNNAMED PROJECT')+'</div><h2>'+tmEsc(plan.route_type.replace('_',' ').toUpperCase())+'</h2><p>'+tmEsc(stages.length)+' specialist stage(s) detected. Check deliverables, criteria, stage order and risks before approval.</p></div><span class="mr-chip '+(plan.can_queue?'':'review')+'">'+(plan.can_queue?'READY FOR YOUR APPROVAL':'NEEDS A CLEARER BRIEF')+'</span></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">PILOT CONTRACT</span><span>REVIEWED BEFORE TASK CREATION</span></div><p><b>Deliverables</b></p>'+((plan.pilot_spec||{}).deliverables||[]).map(x=>'<p>• '+tmEsc(x)+'</p>').join('')+'<p style="margin-top:10px"><b>Acceptance criteria</b></p>'+((plan.pilot_spec||{}).acceptance_criteria||[]).map(x=>'<p>□ '+tmEsc(x)+'</p>').join('')+'</div>';
   const rd=plan.readiness||{status:'blocked',summary:'Launch preflight is unavailable.',checks:[],blockers:[],warnings:[]};
   body+='<div class="mr-card"><div class="mr-meta"><span class="mr-chip">LAUNCH INTEGRITY PREFLIGHT</span><span class="mr-chip '+(rd.status==='blocked'?'review':'')+'">'+tmEsc((rd.status||'unknown').toUpperCase())+'</span></div><h3>'+tmEsc(rd.summary||'Review launch checks')+'</h3>'+((rd.checks||[]).map(x=>'<p>✓ <b>'+tmEsc(x.label)+'</b> — '+tmEsc(x.detail)+'</p>').join(''))+((rd.blockers||[]).map(x=>'<p style="color:#f87171">× '+tmEsc(x.message)+'</p>').join(''))+((rd.warnings||[]).map(x=>'<p style="color:#fbbf24">! '+tmEsc(x.message)+'</p>').join(''))+'<p class="mr-muted" style="margin-top:8px">Forecast and history cautions are advisory. Structural errors block launch. The final queue action still requires your confirmation.</p></div>';
   if(stages.length){body+='<div class="mr-grid">'+stages.map(s=>{const h=s.history||{},rate=h.success_rate;return '<article class="mr-card"><div class="mr-meta"><span class="mr-chip">STAGE '+tmEsc(s.stage)+'</span><span>'+tmEsc(s.bot.toUpperCase())+'</span></div><h3>'+tmEsc(s.role)+'</h3><p>'+tmEsc(s.objective)+'</p><div class="mr-project-outcome"><div class="mr-meta">DEPENDENCIES</div><p>'+tmEsc((s.depends_on||[]).join(' → ')||'None · can start first')+'</p></div><div class="mr-project-outcome"><div class="mr-meta">RECORDED SPECIALIST HISTORY</div><p>'+(rate===null||rate===undefined?'No completed history recorded yet':tmEsc(rate)+'% success rate')+' · '+tmEsc(h.done||0)+' completed · '+tmEsc(h.failed||0)+' failed · '+tmEsc(h.active||0)+' queued/active</p></div><div class="mr-project-outcome"><div class="mr-meta">WORKLOAD FORECAST</div><p>'+(s.forecast&&s.forecast.duration_confidence==='measured'?'Median '+Math.round(s.forecast.median_seconds/60)+' min · upper observed '+Math.round(s.forecast.upper_observed_seconds/60)+' min · '+tmEsc(s.forecast.completed_duration_sample)+' completed timing samples':'Not enough completed timing samples for a reliable duration')+' · '+tmEsc(s.forecast?s.forecast.active_queue:0)+' currently queued/active</p></div></article>';}).join('')+'</div>';}
   const fc=plan.forecast||{},bh=fc.bottlenecks||[];body+='<div class="mr-card"><div class="mr-meta"><span class="mr-chip">PROJECT FORECAST</span><span class="mr-chip '+(fc.duration_confidence==='measured'?'':'review')+'">'+(fc.duration_confidence==='measured'?'MEASURED HISTORY':'INSUFFICIENT TIMING HISTORY')+'</span></div><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(fc.specialist_work_units||0)+'</strong><span>Specialist work units</span></div><div class="mr-stat"><strong>'+(fc.estimated_hours===null||fc.estimated_hours===undefined?'—':tmEsc(fc.estimated_hours)+'h')+'</strong><span>Measured sequential workload</span></div><div class="mr-stat"><strong>'+tmEsc(bh.length)+'</strong><span>Bottleneck signals</span></div><div class="mr-stat"><strong>'+tmEsc(fc.historical_project_matches||0)+'</strong><span>Similar archived projects</span></div></div><p>'+tmEsc(fc.policy||'Forecast uses measured local history only.')+'</p>'+(bh.length?'<div class="mr-project-outcome"><div class="mr-meta">BOTTLENECKS TO REVIEW</div>'+bh.map(x=>'<p><b>'+tmEsc(x.bot.toUpperCase())+' · '+tmEsc(x.type.replace('_',' ').toUpperCase())+'</b> — '+tmEsc(x.detail)+'</p>').join('')+'</div>':'<p>No current queue-pressure or sampled failure bottleneck was detected for these stages.</p>')+'</div>';
   if((plan.memory||[]).length){body+='<div class="mr-hero"><div><div class="mr-kicker">APPROVED KNOWLEDGE</div><h2>Relevant decisions & lessons</h2><p>These are retrieved from Natrix’s local memory. They do not override your current brief.</p></div></div><div class="mr-grid">'+plan.memory.map(m=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(m.type.toUpperCase())+'</span><span>'+tmEsc(m.confidence||'')+'</span><span>'+tmEsc(m.project||'GENERAL')+'</span><span>MATCH SCORE '+tmEsc(Math.round((m.relevance||0)*100))+'</span></div><h3>'+tmEsc(m.title)+'</h3><p>'+tmEsc(m.body)+'</p></article>').join('')+'</div>';}
   if((plan.similar_projects||[]).length){body+='<div class="mr-hero"><div><div class="mr-kicker">HISTORICAL REFERENCE</div><h2>Similar archived projects</h2></div></div><div class="mr-grid">'+plan.similar_projects.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc((p.status||'unknown').toUpperCase())+'</span></div><h3>'+tmEsc(p.title)+'</h3><p>'+tmEsc(p.plan.join(' → ')||'No plan recorded')+'</p>'+p.outcomes.map(o=>'<div class="mr-project-outcome"><div class="mr-meta">'+tmEsc(o.bot||'specialist')+' · '+tmEsc(o.status||'unknown')+'</div><p>'+tmEsc(o.error||JSON.stringify(o.result||{}).slice(0,250))+'</p></div>').join('')+'</article>').join('')+'</div>';}
   if((plan.patterns||[]).length){body+='<div class="mr-hero"><div><div class="mr-kicker">REPEATED RISK SIGNALS</div><h2>Patterns worth checking</h2></div></div><div class="mr-grid">'+plan.patterns.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip review">'+tmEsc(p.project_count)+' projects</span></div><h3>'+tmEsc(p.title)+'</h3><p>'+tmEsc(p.specialists.join(', '))+'</p></article>').join('')+'</div>';}
   if((plan.notes||[]).length)body+='<div class="mr-empty">'+plan.notes.map(tmEsc).join('<br>')+'</div>';
   body+='<div class="mr-card"><div class="mr-meta"><span class="mr-chip review">USER CONFIRMATION REQUIRED</span></div><p>'+plan.safety.map(tmEsc).join('<br>')+'</p><div class="mr-actions"><button id="team-plan-queue" class="mr-btn primary" '+(plan.can_queue&&plan.review_signature?'':'disabled')+' onclick="queueTeamProjectPlan()">CONFIRM & QUEUE THIS PLAN</button><button class="mr-btn" onclick="teamProjectPlan=null;renderTeamMemory()">DISCARD PREVIEW</button></div></div>';
  }
 }else if(teamMemoryTab==='memories'){
  let rows=(d.memories||[]).filter(m=>(teamMemoryFilter==='all'||m.kind===teamMemoryFilter)&&(!teamMemoryQuery||[m.title,m.body,m.project,(m.tags||[]).join(' ')].join(' ').toLowerCase().includes(teamMemoryQuery.toLowerCase())));
  body='<div class="mr-toolbar"><input class="mr-search" placeholder="Search decisions, lessons, projects or tags…" value="'+tmEsc(teamMemoryQuery)+'" oninput="teamMemoryQuery=this.value;renderTeamMemory();const s=document.querySelector(&quot;.mr-search&quot;);if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length)}"><select class="mr-select" onchange="teamMemoryFilter=this.value;renderTeamMemory()"><option value="all" '+(teamMemoryFilter==='all'?'selected':'')+'>All memory</option><option value="decision" '+(teamMemoryFilter==='decision'?'selected':'')+'>Decisions</option><option value="lesson" '+(teamMemoryFilter==='lesson'?'selected':'')+'>Lessons</option></select><button class="mr-btn primary" onclick="openTeamMemoryForm()">＋ ADD MEMORY</button></div>';
  if(teamMemoryFormOpen){const m=teamMemoryEditingId?(d.memories||[]).find(x=>x.id===teamMemoryEditingId):null;body+='<div class="mr-card"><h3>'+(m?'EDIT MEMORY':'SAVE NEW MEMORY')+'</h3><form id="tm-memory-form" class="mr-form" onsubmit="saveTeamMemory(event)"><label>TYPE<select name="kind"><option value="decision" '+((m?m.kind:'decision')==='decision'?'selected':'')+'>Decision</option><option value="lesson" '+((m?m.kind:'decision')==='lesson'?'selected':'')+'>Lesson learned</option></select></label><label>CONFIDENCE<select name="confidence"><option value="verified" '+((m?m.confidence:'verified')==='verified'?'selected':'')+'>Verified</option><option value="observed" '+((m?m.confidence:'')==='observed'?'selected':'')+'>Observed</option><option value="needs_review" '+((m?m.confidence:'')==='needs_review'?'selected':'')+'>Needs review</option></select></label><label class="wide">TITLE<input name="title" maxlength="120" required value="'+tmEsc(m?m.title:'')+'" placeholder="e.g. Approved Unreal character pipeline"></label><label class="wide">MEMORY / LESSON<textarea name="body" maxlength="3000" required placeholder="What should the team remember?">'+tmEsc(m?m.body:'')+'</textarea></label><label>PROJECT<input name="project" maxlength="160" value="'+tmEsc(m?m.project:'')+'" placeholder="Project name"></label><label>TAGS<input name="tags" value="'+tmEsc(m?(m.tags||[]).join(', '):'')+'" placeholder="unreal, assets, workflow"></label><div class="wide mr-actions"><button class="mr-btn primary" type="submit">SAVE MEMORY</button><button class="mr-btn" type="button" onclick="teamMemoryFormOpen=false;teamMemoryEditingId=null;renderTeamMemory()">CANCEL</button></div></form></div>';}
  body+='<div class="mr-grid">'+(rows.length?rows.map(m=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(m.kind==='lesson'?'lesson':'')+'">'+tmEsc(m.kind.toUpperCase())+'</span><span class="mr-chip '+(m.confidence==='needs_review'?'review':'')+'">'+tmEsc((m.confidence||'verified').replace('_',' ').toUpperCase())+'</span><span>'+tmEsc(m.project||'GENERAL')+'</span></div><h3>'+tmEsc(m.title)+'</h3><p>'+tmEsc(m.body)+'</p><div class="mr-meta" style="margin-top:10px">'+(m.tags||[]).map(t=>'<span class="mr-chip">#'+tmEsc(t)+'</span>').join('')+'<span>'+tmEsc(m.source||'local')+'</span></div><div class="mr-actions"><button class="mr-btn" onclick="editTeamMemory('+m.id+')">EDIT</button><button class="mr-btn" onclick="deleteTeamMemory('+m.id+')">DELETE</button></div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO MATCHING MEMORIES<br><br>Add a decision or lesson, or change your search.</div>')+'</div>';
 }else if(teamMemoryTab==='proposals'){
  const ps=(d.proposals||[]).filter(x=>x.status==='pending');body='<div class="mr-hero"><div><div class="mr-kicker">HUMAN-IN-THE-LOOP LEARNING</div><h2>Lesson proposals</h2><p>Natrix drafts these from concrete failed specialist outcomes. They are not used as memory until you review and approve them. Edit the wording into a reusable lesson first.</p></div></div><div class="mr-grid">'+(ps.length?ps.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip review">NEEDS REVIEW</span><span>Project #'+tmEsc(p.project_task_id)+'</span><span>'+tmEsc(p.specialist)+'</span></div><label class="mr-muted">LESSON TITLE<input id="proposal-title-'+p.id+'" maxlength="120" value="'+tmEsc(p.title)+'"></label><label class="mr-muted">REWRITE AS A REUSABLE LESSON<textarea id="proposal-body-'+p.id+'" maxlength="3000" style="width:100%;min-height:120px;margin-top:6px">'+tmEsc(p.body)+'</textarea></label><div class="mr-actions"><button class="mr-btn primary" onclick="reviewTeamProposal('+p.id+',\'approve\')">APPROVE INTO MEMORY</button><button class="mr-tab '+(teamMemoryTab==='learning'?'active':'')+'" onclick="setTeamMemoryTab(\'learning\')">✧ TEAM LEARNING LOOP</button><button class="mr-btn" onclick="reviewTeamProposal('+p.id+',\'reject\')">REJECT</button></div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO LESSON PROPOSALS WAITING<br><br>When a multi-agent project records a concrete specialist failure, Natrix will draft a lesson here. Successful work is still archived normally; no lesson is fabricated.</div>')+'</div>';
 }else if(teamMemoryTab==='patterns'){
  const patterns=d.patterns||[];body='<div class="mr-hero"><div><div class="mr-kicker">CROSS-PROJECT FAILURE INTELLIGENCE</div><h2>Recurring patterns</h2><p>Natrix compares recorded specialist failure details across separate projects. Only patterns repeated in at least two different projects appear here. These insights are advisory and do not automatically change team instructions.</p></div></div><div class="mr-grid">'+(patterns.length?patterns.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip review">REPEATED IN '+tmEsc(p.project_count)+' PROJECTS</span><span>'+tmEsc(p.occurrences)+' recorded failures</span></div><h3>'+tmEsc(p.title)+'</h3><p>Specialists involved: '+tmEsc((p.specialists||[]).join(', '))+'</p>'+((p.examples||[]).map(x=>'<div class="mr-project-outcome"><div class="mr-meta"><span>'+tmEsc(x.project)+'</span><span>'+tmEsc(x.specialist)+'</span><span>Task #'+tmEsc(x.task_id)+'</span></div><p>'+tmEsc(x.error)+'</p></div>').join(''))+'<div class="mr-muted" style="margin-top:10px">Review the related proposals before promoting a reusable lesson into memory.</div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO RECURRING FAILURE PATTERNS YET<br><br>Natrix needs matching failure evidence from at least two separate archived projects. One-off failures remain visible in Lesson Proposals and do not count as a recurring pattern.</div>')+'</div>';
 }else if(teamMemoryTab==='projects'){
  const ps=d.projects||[];body='<div class="mr-hero"><div><div class="mr-kicker">PROJECT KNOWLEDGE BASE</div><h2>Project &amp; task archive</h2><p>Past multi-agent project plans and direct specialist task outcomes. Only captured task results appear here.</p></div></div><div class="mr-grid">'+(ps.length?ps.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(String(p.status||'unknown').toUpperCase())+'</span><span>Task #'+tmEsc(p.task_id)+'</span><span>'+tmEsc(p.created_at||'')+'</span></div><h3>'+tmEsc(p.title)+'</h3><p>'+tmEsc(p.brief||'No brief recorded')+'</p><div class="mr-project-outcome"><div class="mr-meta">TEAM PLAN</div><p>'+tmEsc((p.plan||[]).join(' → ')||'No plan recorded')+'</p></div>'+((p.outcomes||[]).map(o=>'<div class="mr-project-outcome"><div class="mr-meta"><span class="mr-chip">'+tmEsc(o.bot||'specialist')+'</span><span>'+tmEsc(o.kind||'task')+'</span><span>'+tmEsc(o.status||'unknown')+'</span></div><p>'+(o.error?'ERROR: '+tmEsc(o.error):tmEsc(JSON.stringify(o.result||{}).slice(0,420)))+'</p></div>').join('')||'<p class="mr-muted">No specialist outcomes were attached.</p>')+'</article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO COMPLETED TEAM PROJECTS CAPTURED YET<br><br>Natrix will automatically add project records as multi-agent work finishes. Existing live task history remains untouched.</div>')+'</div>';
 }else if(teamMemoryTab==='intelligence'){
  const intel=d.project_intelligence||{},teams=intel.team_combinations||[],similar=intel.similar_projects||[];
  body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / PROJECT INTELLIGENCE</div><h2>Learn from complete projects</h2><p>Natrix compares the specialist combinations used across archived projects, checks whether each project actually completed, and verifies existing artifact paths. Small samples stay labelled as candidates—not proven teams.</p></div></div><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(intel.archived_projects||0)+'</strong><span>Archived projects analysed</span></div><div class="mr-stat"><strong>'+tmEsc(teams.length)+'</strong><span>Distinct team combinations</span></div><div class="mr-stat"><strong>'+tmEsc(teams.filter(x=>x.confidence==='observed').length)+'</strong><span>Observed combinations</span></div></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">EVIDENCE STANDARD</span><span>READ-ONLY · NO AUTO-ASSIGNMENT</span></div><p>'+tmEsc(intel.policy||'Team observations require multiple completed projects and existing artifact evidence.')+'</p></div><div class="mr-hero"><div><div class="mr-kicker">TEAM COMBINATIONS</div><h2>Which specialists have worked together?</h2></div></div><div class="mr-grid">'+(teams.length?teams.map(t=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(t.confidence==='observed'?'':'review')+'">'+(t.confidence==='observed'?'OBSERVED':'LOW SAMPLE')+'</span><span>'+tmEsc(t.projects)+' archived projects</span></div><h3>'+tmEsc((t.team||[]).map(x=>x.toUpperCase()).join(' + '))+'</h3><div class="mr-project-outcome"><div class="mr-meta">RECORDED OUTCOMES</div><p>'+tmEsc(t.completed)+' completed · '+tmEsc(t.failed)+' failed · '+tmEsc(t.artifact_verified_projects)+' projects with existing artifacts · '+tmEsc(t.success_rate)+'% fully completed</p></div><p>'+tmEsc(t.evidence)+'</p><div class="mr-project-outcome"><div class="mr-meta">PROJECT EVIDENCE</div><p>'+(t.project_examples||[]).map(x=>'#'+tmEsc(x.task_id)+' · '+tmEsc(x.title)+' · '+tmEsc(x.status)).join('<br>')+'</p></div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO TEAM COMBINATIONS FOUND YET</div>')+'</div><div class="mr-card"><label class="mr-muted" for="project-intel-query">FIND PAST PROJECTS LIKE THIS ONE</label><input id="project-intel-query" maxlength="2000" placeholder="e.g. Unreal survival game with autonomous NPCs" style="width:100%;margin-top:8px;background:#0b1018;border:1px solid #2b394c;border-radius:8px;color:#e5edf7;padding:10px;font:13px Inter,sans-serif"><div class="mr-actions"><button class="mr-btn primary" onclick="loadProjectIntelMatches()">MATCH ARCHIVED PROJECTS</button><span class="mr-muted">Local archive search · read-only</span></div></div><div id="project-intel-results"><div class="mr-hero"><div><div class="mr-kicker">RELATED PROJECT HISTORY</div><h2>Most recent archived projects</h2><p>Search above to find earlier projects with similar briefs and team combinations.</p></div></div><div class="mr-grid">'+(similar.length?similar.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(p.status.toUpperCase())+'</span><span>Task #'+tmEsc(p.task_id)+'</span></div><h3>'+tmEsc(p.title)+'</h3><p>'+tmEsc(p.team.join(' → '))+'</p><p>'+tmEsc(p.brief.slice(0,320))+'</p></article>').join(''):'<div class="mr-empty">NO ARCHIVED PROJECTS TO COMPARE</div>')+'</div></div>';
 }else if(teamMemoryTab==='learning'){
  const learning=d.learning_loop||{},profiles=learning.profiles||[];body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / CONTINUOUS TEAM LEARNING</div><h2>Team learning loop</h2><p>Verified artifact evidence, repeated specialist outcomes, recorded mistakes and approved lessons. Observations are not promoted into reusable instructions without review.</p></div></div><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(learning.source_projects||0)+'</strong><span>Archived projects</span></div><div class="mr-stat"><strong>'+tmEsc(profiles.length)+'</strong><span>Specialists with history</span></div><div class="mr-stat"><strong>'+tmEsc(learning.pending_proposals||0)+'</strong><span>Lessons awaiting review</span></div></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">LEARNING POLICY</span><span>READ-ONLY ANALYSIS</span></div><p>'+tmEsc(learning.policy||'No learning policy available')+'</p></div><div class="mr-grid">'+(profiles.length?profiles.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(p.specialist.toUpperCase())+'</span><span>'+tmEsc(p.total)+' archived outcomes</span><span>'+tmEsc(p.verified_artifacts)+' verified artifacts</span></div><h3>'+(p.success_rate==null?'INSUFFICIENT OUTCOME DATA':tmEsc(p.success_rate)+'% archived success rate')+'</h3><div class="mr-project-outcome"><div class="mr-meta">OBSERVED STRENGTHS</div><p>'+(p.strengths.length?p.strengths.map(s=>tmEsc(s.kind)+' · '+tmEsc(s.completed)+' completions · '+tmEsc(s.verified_artifacts)+' verified artifacts').join('<br>'):'No strength claim yet. Requires 3 completions and an existing artifact.')+'</p></div><div class="mr-project-outcome"><div class="mr-meta">RECORDED MISTAKES</div><p>'+(p.failure_examples.length?p.failure_examples.map(f=>'#'+tmEsc(f.task_id)+' · '+tmEsc(f.kind)+' · '+tmEsc(f.error)).join('<br>'):'No recorded failure examples')+'</p></div><div class="mr-project-outcome"><div class="mr-meta">APPROVED LESSONS</div><p>'+(p.approved_lessons.length?p.approved_lessons.map(l=>'<b>'+tmEsc(l.title)+'</b><br>'+tmEsc(l.body)).join('<br><br>'):'No approved lessons for this specialist')+'</p></div><div class="mr-project-outcome"><div class="mr-meta">TASK-TYPE HISTORY</div><p>'+p.task_kinds.map(k=>tmEsc(k.kind)+': '+tmEsc(k.done)+' done / '+tmEsc(k.failed)+' failed / '+tmEsc(k.verified_artifacts)+' verified artifacts').join('<br>')+'</p></div></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO ARCHIVED SPECIALIST OUTCOMES YET</div>')+'</div><div class="mr-hero"><div><div class="mr-kicker">RECURRING MISTAKES</div><h2>Cross-project failure patterns</h2></div></div><div class="mr-grid">'+((learning.recurring_failures||[]).length?learning.recurring_failures.map(p=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip review">'+tmEsc(p.project_count)+' projects</span><span>'+tmEsc(p.occurrences)+' occurrences</span></div><h3>'+tmEsc(p.title)+'</h3><p>'+tmEsc(p.specialists.join(', '))+'</p></article>').join(''):'<div class="mr-empty">No recurring failures supported by separate projects yet.</div>')+'</div>';
 }else if(teamMemoryTab==='reliability'){
  const rel=d.reliability||{},issues=rel.issues||[],tot=rel.totals||{},dbs=rel.databases||{},mods=rel.modules||[];
  const sev=v=>v==='attention'?'review':v==='watch'?'review':'';
  const statusLabel=v=>String(v||'unavailable').replaceAll('_',' ').toUpperCase();
  body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / INTEGRATION & RELIABILITY v1</div><h2>System integrity & cross-module audit</h2><p>One read-only diagnostic across the live task queue, project execution, workflow QA, regression testing, change intelligence and your canonical Second Brain. This panel reports issues; it never silently repairs or changes your data.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ RUN AUDIT AGAIN</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip '+sev(rel.status)+'">'+statusLabel(rel.status)+'</span><span>GENERATED '+tmEsc(rel.generated_at||'unknown')+'</span><span>READ-ONLY DIAGNOSTICS</span></div><p>'+tmEsc(rel.policy||'The audit checks database integrity and cross-module references without changing records.')+'</p><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(tot.tasks||0)+'</strong><span>Live queue tasks</span></div><div class="mr-stat"><strong>'+tmEsc(tot.projects||0)+'</strong><span>Approved projects</span></div><div class="mr-stat"><strong>'+tmEsc(tot.stages||0)+'</strong><span>Linked project stages</span></div><div class="mr-stat"><strong>'+tmEsc(tot.workflow_events||0)+'</strong><span>Workflow events</span></div><div class="mr-stat"><strong>'+tmEsc(tot.test_runs||0)+'</strong><span>Runtime test runs</span></div><div class="mr-stat"><strong>'+tmEsc(issues.length)+'</strong><span>Findings to review</span></div></div></div>';
  body+='<div class="mr-grid">'+Object.entries(dbs).map(([name,x])=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc(name.replaceAll('_',' ').toUpperCase())+'</span><span class="mr-chip '+(x.integrity==='ok'?'':'review')+'">INTEGRITY '+tmEsc(String(x.integrity||'unknown').toUpperCase())+'</span></div><h3>'+tmEsc(x.tables_present||0)+' / '+tmEsc(x.tables_expected||0)+' expected tables present</h3><p class="mr-muted">'+tmEsc(x.path||'')+'</p>'+(name==='company'&&x.task_status?'<div class="mr-project-outcome"><div class="mr-meta">LIVE TASK STATUS DISTRIBUTION</div>'+Object.entries(x.task_status).map(([k,v])=>'<p>'+tmEsc(k.toUpperCase())+' · '+tmEsc(v)+'</p>').join('')+'</div>':'')+'</article>').join('')+'</div>';
  body+='<div class="mr-hero"><div><div class="mr-kicker">INTEGRATION MAP</div><h2>Module availability</h2></div></div><div class="mr-grid">'+mods.map(m=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+(m.status==='ready'?'':'review')+'">'+tmEsc(m.status.toUpperCase())+'</span></div><h3>'+tmEsc(m.name)+'</h3></article>').join('')+'</div>';
  body+='<div class="mr-hero"><div><div class="mr-kicker">CROSS-MODULE FINDINGS</div><h2>Items requiring attention</h2></div></div><div class="mr-grid">'+(issues.length?issues.map(x=>'<article class="mr-card"><div class="mr-meta"><span class="mr-chip '+sev(x.severity)+'">'+tmEsc(String(x.severity||'info').toUpperCase())+'</span><span>'+tmEsc(x.code)+'</span><span>COUNT '+tmEsc(x.count||1)+'</span></div><h3>'+tmEsc(x.title)+'</h3><p>'+tmEsc(x.detail)+'</p></article>').join(''):'<div class="mr-empty" style="grid-column:1/-1">NO INTEGRATION FINDINGS<br><br>The current local database checks and cross-module references passed.</div>')+'</div>';
  body+='<div class="mr-card"><div class="mr-meta"><span class="mr-chip">SAFETY RECEIPT</span><span>NO AUTOMATIC REPAIR</span></div><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(rel.checks&&rel.checks.read_only?'YES':'UNKNOWN')+'</strong><span>Read-only audit</span></div><div class="mr-stat"><strong>'+tmEsc(rel.checks&&rel.checks.repairs_attempted||0)+'</strong><span>Repairs attempted</span></div><div class="mr-stat"><strong>'+tmEsc(rel.checks&&rel.checks.retries_attempted||0)+'</strong><span>Retries attempted</span></div><div class="mr-stat"><strong>'+tmEsc(rel.checks&&rel.checks.assignments_changed||0)+'</strong><span>Assignments changed</span></div></div></div>';
 }else{
  const acc=d.accountability||{},sp=acc.specialists||[],tot=acc.totals||{};
   const accConf=v=>v==='established_sample'?'ESTABLISHED SAMPLE':v==='early_signal'?'EARLY SIGNAL':'INSUFFICIENT SAMPLE';
   const accTime=v=>v==null?'NOT MEASURED':v<60?Math.round(v)+'s':v<3600?(v/60).toFixed(1)+'m':(v/3600).toFixed(1)+'h';
   body='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / SPECIALIST ACCOUNTABILITY v1</div><h2>Evidence-based specialist profiles</h2><p>Live task history and archived project outcomes are shown separately. This is an accountability record, not a leaderboard: sample size, retries, task types, completion time and existing deliverables are visible without automatically changing assignments.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH ACCOUNTABILITY</button></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">ACCOUNTABILITY POLICY</span><span>READ-ONLY · NO AUTO-RANKING · NO AUTO-ASSIGNMENT</span></div><p>'+tmEsc(acc.policy||'Metrics are based only on recorded local task and archive evidence.')+'</p><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(tot.specialists||0)+'</strong><span>Specialists with recorded history</span></div><div class="mr-stat"><strong>'+tmEsc(tot.terminal_tasks||0)+'</strong><span>Live terminal tasks</span></div><div class="mr-stat"><strong>'+tmEsc(tot.retry_tasks||0)+'</strong><span>Live tasks with retries</span></div><div class="mr-stat"><strong>'+tmEsc(tot.active_tasks||0)+'</strong><span>Queued / active</span></div><div class="mr-stat"><strong>'+tmEsc(tot.blocked_tasks||0)+'</strong><span>Explicitly blocked</span></div><div class="mr-stat"><strong>'+tmEsc(tot.dependency_blocked_tasks||0)+'</strong><span>Waiting on dependencies</span></div><div class="mr-stat"><strong>'+tmEsc(tot.blocking_dependents||0)+'</strong><span>Dependents blocked by specialists</span></div><div class="mr-stat"><strong>'+tmEsc(tot.archived_outcomes||0)+'</strong><span>Archived outcomes</span></div></div></div>';
   body+='<div class="mr-performance">'+(sp.length?sp.map(p=>{const l=p.live||{},a=p.archive||{},rate=l.success_rate,rr=l.retry_rate,kinds=l.task_kinds||[],archiveKinds=a.task_kinds||[],fails=l.failure_examples||[],afails=a.failure_examples||[];return '<article class="mr-card"><div class="mr-meta"><span class="mr-chip">'+tmEsc((p.bot||'').toUpperCase())+'</span><span>'+tmEsc(l.total||0)+' live records</span><span>'+tmEsc(a.total||0)+' archived outcomes</span><span class="mr-chip">'+tmEsc(accConf(l.confidence))+'</span></div><h3>'+(rate==null?'SUCCESS RATE NOT YET MEASURABLE':tmEsc(rate)+'% LIVE SUCCESS RATE')+'</h3><div class="mr-perfbar"><i style="width:'+(rate==null?0:Math.max(0,Math.min(100,rate)))+'%"></i></div><div class="mr-meta"><span>✓ '+tmEsc(l.done||0)+' completed</span><span>! '+tmEsc(l.failed||0)+' failed</span><span>− '+tmEsc(l.cancelled||0)+' cancelled</span><span>◷ '+tmEsc(l.active||0)+' queued / active</span><span>EXPLICIT BLOCKED '+tmEsc(l.blocked||0)+'</span><span>DEPENDENCY WAITING '+tmEsc(l.blocked_by_dependencies||0)+'</span><span>BLOCKING DEPENDENTS '+tmEsc(l.blocking_dependents||0)+'</span><span>FAILED PREREQUISITES '+tmEsc(l.failed_prerequisite_dependents||0)+'</span><span>MISSING DEPENDENCIES '+tmEsc(l.missing_dependency_tasks||0)+'</span></div><div class="mr-project-outcome"><div class="mr-meta">RELIABILITY & DELIVERY</div><p>Measured outcomes: '+tmEsc(l.measured_outcomes||0)+' · Sample: '+tmEsc(l.confidence_sample||0)+' · Retry rate: '+(rr==null?'not measurable':tmEsc(rr)+'%')+' · Tasks retried: '+tmEsc(l.retry_tasks||0)+' · Additional attempts: '+tmEsc(l.retry_attempts||0)+'</p><p>Median completion time: '+tmEsc(accTime(l.median_completion_seconds))+' · Completed tasks with an existing artifact: '+tmEsc(l.verified_artifacts||0)+'</p></div><div class="mr-project-outcome"><div class="mr-meta">TASK-TYPE PERFORMANCE · LIVE QUEUE</div>'+(kinds.length?kinds.map(k=>'<p><b>'+tmEsc(k.kind)+'</b> · '+tmEsc(k.done)+' done / '+tmEsc(k.failed)+' failed / '+tmEsc(k.cancelled)+' cancelled · '+(k.success_rate==null?'no measured success rate':tmEsc(k.success_rate)+'% success')+' · '+tmEsc(k.verified_artifacts)+' verified artifacts · '+tmEsc(accConf(k.confidence))+'</p>').join(''):'<p class="mr-muted">No live task-type history recorded.</p>')+'</div><div class="mr-project-outcome"><div class="mr-meta">ARCHIVED PROJECT EVIDENCE · SEPARATE SOURCE</div><p>'+tmEsc(a.total||0)+' archived outcomes · '+tmEsc(a.done||0)+' done · '+tmEsc(a.failed||0)+' failed · '+tmEsc(a.cancelled||0)+' cancelled · '+tmEsc(a.verified_artifacts||0)+' existing artifact paths verified · '+tmEsc(accConf(a.confidence))+'</p>'+(archiveKinds.length?archiveKinds.map(k=>'<p>'+tmEsc(k.kind)+': '+tmEsc(k.done)+' done / '+tmEsc(k.failed)+' failed / '+tmEsc(k.cancelled)+' cancelled</p>').join(''):'<p class="mr-muted">No archived outcome evidence for this specialist yet.</p>')+'</div><div class="mr-project-outcome"><div class="mr-meta">RECORDED FAILURE DETAILS</div>'+(fails.length?fails.map(f=>'<p>LIVE TASK #'+tmEsc(f.task_id)+' · '+tmEsc(f.kind)+' · '+tmEsc(f.error)+'</p>').join(''):'<p class="mr-muted">No live failure details recorded.</p>')+(afails.length?afails.map(f=>'<p>ARCHIVE #'+tmEsc(f.task_id)+' · '+tmEsc(f.project||'project')+' · '+tmEsc(f.error)+'</p>').join(''):'')+'</div></article>';}).join(''):'<div class="mr-empty" style="grid-column:1/-1">NO SPECIALIST HISTORY YET<br><br>Profiles appear as real task outcomes and archived project records accumulate. Small samples remain explicitly marked insufficient.</div>')+'</div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">HOW TO READ THIS</span></div><p>Success rate excludes cancellations and active tasks. Retry rate counts terminal tasks whose recorded attempt count exceeded one. Completion time is the median of completed live tasks with valid timestamps. Artifact evidence counts only paths that currently exist as files. Confidence labels describe sample volume only.</p><p>Explicit blocked counts use the recorded "blocked" status. Dependency wait and blocker impact use only declared task dependency IDs; missing or invalid references are shown separately. No automatic ranking, specialist reassignment, task edits, retries, or changes to Natrix instructions occur.</p></div>';
 }
 const sem=d.semantic_search||{};host.innerHTML='<div class="mr-hero"><div><div class="mr-kicker">NATRIX / SHARED KNOWLEDGE</div><h2>Memory Room</h2><p>Decisions, lessons, completed projects and specialist experience. This memory stays on your local machine.</p></div><button class="mr-btn" onclick="loadTeamMemory()">↻ REFRESH</button></div><div class="mr-stats"><div class="mr-stat"><strong>'+tmEsc(c.decisions||0)+'</strong><span>Decisions</span></div><div class="mr-stat"><strong>'+tmEsc(c.lessons||0)+'</strong><span>Lessons learned</span></div><div class="mr-stat"><strong>'+tmEsc(c.projects||0)+'</strong><span>Project records</span></div></div><div class="mr-card"><div class="mr-meta"><span class="mr-chip">SEMANTIC SEARCH</span><span>'+tmEsc(sem.model||'nomic-embed-text')+'</span><span>'+tmEsc(sem.indexed_documents||0)+' indexed documents</span></div><p>Local embedding engine · Ollama · no cloud processing. The index updates when memories or project records change; keyword search remains the fallback.</p></div><div class="mr-tabs"><button class="mr-tab '+(teamMemoryTab==='memories'?'active':'')+'" onclick="setTeamMemoryTab(\'memories\')">◈ MEMORIES</button><button class="mr-tab '+(teamMemoryTab==='planner'?'active':'')+'" onclick="setTeamMemoryTab(&#39;planner&#39;)">✦ PROJECT PLANNER</button><button class="mr-tab '+(teamMemoryTab==='workflow'?'active':'')+'" onclick="setTeamMemoryTab(&#39;workflow&#39;)">✦ AUTONOMOUS WORKFLOW · '+tmEsc((d.workflow||{}).count||0)+'</button><button class="mr-tab '+(teamMemoryTab==='execution'?'active':'')+'" onclick="setTeamMemoryTab(&#39;execution&#39;)">◉ LIVE EXECUTION · '+tmEsc((d.execution||{}).count||0)+'</button><button class="mr-tab '+(teamMemoryTab==='completion'?'active':'')+'" onclick="setTeamMemoryTab(&#39;completion&#39;)">✓ COMPLETION & HANDOVER · '+tmEsc((d.completion||{}).count||0)+'</button><button class="mr-tab '+(teamMemoryTab==='change-review'?'active':'')+'" onclick="setTeamMemoryTab(&#39;change-review&#39;)">⌕ CHANGE REVIEW · '+tmEsc((d.change_review||{}).pending_reviews||0)+'</button><button class="mr-tab '+(teamMemoryTab==='health'?'active':'')+'" onclick="setTeamMemoryTab(&#39;health&#39;)">◈ PROJECT HEALTH · '+tmEsc((d.project_health||{}).count||0)+'</button><button class="mr-tab '+(teamMemoryTab==='projects'?'active':'')+'" onclick="setTeamMemoryTab(\'projects\')">▤ PROJECT ARCHIVE</button><button class="mr-tab '+(teamMemoryTab==='intelligence'?'active':'')+'" onclick="setTeamMemoryTab(\'intelligence\')">✧ PROJECT INTELLIGENCE</button><button class="mr-tab '+(teamMemoryTab==='reliability'?'active':'')+'" onclick="setTeamMemoryTab(\'reliability\')">✦ INTEGRATION & RELIABILITY · '+tmEsc((d.reliability||{}).issues?.length||0)+'</button><button class="mr-tab '+(teamMemoryTab==='performance'?'active':'')+'" onclick="setTeamMemoryTab(\'performance\')">◉ SPECIALIST ACCOUNTABILITY</button><button class="mr-tab '+(teamMemoryTab==='patterns'?'active':'')+'" onclick="setTeamMemoryTab(&#39;patterns&#39;)">⌁ RECURRING PATTERNS · '+(d.patterns||[]).length+'</button><button class="mr-tab '+(teamMemoryTab==='proposals'?'active':'')+'" onclick="setTeamMemoryTab(\'proposals\')">✦ LESSON PROPOSALS · '+tmEsc(c.pending_proposals||0)+'</button></div>'+body+'<div class="mr-muted">LOCAL DATABASE · '+tmEsc(d.database||'team_memory.db')+'</div>';
}
async function decideChangeReview(recommendationKey,decision){const labels={approved:'Approve this suggested test review?',dismissed:'Dismiss this recommendation?',reviewed:'Mark this recommendation reviewed?'};if(!confirm((labels[decision]||'Save this review decision?')+' No tests will run and no tasks will be changed.'))return;const note=prompt('Optional review note:','');if(note===null)return;try{const r=await fetch(BASE+'/team-memory/change-review/decision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recommendation_key:recommendationKey,decision:decision,note:note})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Review decision failed');await loadTeamMemory();}catch(e){alert('Could not save change review: '+e.message);}}
async function captureProjectChanges(projectId){projectId=decodeURIComponent(projectId);if(!confirm('Capture a checkpoint of the exact files reported by this project\'s specialist tasks? The first capture creates the baseline; later captures show added or modified files. No tests will run.'))return;try{const r=await fetch(BASE+'/team-memory/changes/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'File checkpoint failed');alert('Checkpoint #'+d.capture_id+' saved. '+d.artifact_count+' reported files checked; '+d.changed_count+' added/modified.');await loadTeamMemory();}catch(e){alert('File checkpoint failed: '+e.message);}}
async function reviewCompletionRequirement(projectId,requirementId,decision){projectId=decodeURIComponent(projectId);requirementId=decodeURIComponent(requirementId);const action=decision==='approve'?'approve':'reject';if(!confirm((action==='approve'?'Accept':'Reject')+' this requirement after checking its listed deliverable?'))return;const note=prompt('Optional review note:','');if(note===null)return;try{const r=await fetch(BASE+'/team-memory/completion/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,requirement_id:requirementId,decision:action,note:note})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Review could not be saved');alert('Review saved. Verified completion: '+d.verified_completion_percent+'%. Handover: '+d.handover_status.replaceAll('_',' ').toUpperCase());await loadTeamMemory();}catch(e){alert('Completion review failed: '+e.message);}}
async function runProjectQA(projectId,stage){projectId=decodeURIComponent(projectId);if(!confirm('Run bounded static QA on the exact artifact paths reported by this specialist? No project code or test suite will be executed.'))return;try{const r=await fetch(BASE+'/team-memory/qa/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,stage:stage})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'QA run failed');alert('Static QA: '+d.status.toUpperCase()+'\\nPassed: '+d.summary.passed+' · Failed: '+d.summary.failed+' · Review: '+d.summary.review);await loadTeamMemory();}catch(e){alert('Static QA failed: '+e.message);}}
async function configureProjectTests(projectId,stage){projectId=decodeURIComponent(projectId);const root=prompt('Absolute project folder (must be inside C:\\Users\\GideoNatrix or D:\\mysecondbrain_gideonatrix):','');if(root===null||!root.trim())return;const exe=prompt('Approved test runner executable (python.exe or node.exe; must resolve locally):','python.exe');if(exe===null||!exe.trim())return;const rawArgs=prompt('Exact argv as JSON array. Python unittest example: ["-m","unittest","discover","-s","tests"]\nNode example: ["--test"]','["-m","unittest","discover","-s","tests"]');if(rawArgs===null)return;let argv;try{argv=JSON.parse(rawArgs);if(!Array.isArray(argv))throw new Error('Expected a JSON array');}catch(e){alert('Invalid arguments: '+e.message);return;}const timeout=Number(prompt('Hard timeout in seconds (1–300):','120'));if(!Number.isInteger(timeout)||timeout<1||timeout>300){alert('Timeout must be 1–300 seconds.');return;}const preview=[exe,...argv].join(' ');if(!confirm('Enable this exact test profile?\\n\\nProject: '+projectId+' / stage '+stage+'\\nWorking folder: '+root+'\\nCommand: '+preview+'\\nTimeout: '+timeout+'s\\n\\nThis saves the profile only. Running tests requires a separate confirmation.'))return;try{const r=await fetch(BASE+'/team-memory/qa/test-profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,stage:stage,project_root:root,executable:exe,argv:argv,timeout_seconds:timeout,approved:true})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Profile could not be saved');alert('Test profile enabled. No tests were run.');await loadTeamMemory();}catch(e){alert('Could not enable test profile: '+e.message);}}
async function runProjectTests(projectId,stage){projectId=decodeURIComponent(projectId);const qa=(teamMemoryData&&teamMemoryData.qa)||{},profiles=((qa.tests||{}).profiles)||[],p=profiles.find(x=>x.project_id===projectId&&x.stage===stage);if(!p){alert('No approved test profile found.');return;}const command=[p.executable,...p.argv].join(' '),version=prompt('Optional project version / commit label for this run:','');if(version===null)return;if(!confirm('Run this approved project test command now?\\n\\nWorking folder: '+p.project_root+'\\nCommand: '+command+'\\nTimeout: '+p.timeout_seconds+' seconds\\n\\nThis executes project test code. It does not change specialist task status or queue records.'))return;try{const r=await fetch(BASE+'/team-memory/qa/test-run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,stage:stage,version_label:version})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Test run failed');alert('Project tests: '+d.status.toUpperCase()+'\\nRegression check: '+(d.regression_status||'not compared').replaceAll('_',' ').toUpperCase()+(d.regression&&d.regression.newly_failing&&d.regression.newly_failing.length?'\\nNewly failing: '+d.regression.newly_failing.join(', '):'')+'\\nExit code: '+d.exit_code+'\\nDuration: '+d.duration_seconds+'s'+(d.timed_out?'\\nTIMEOUT':'')+'\\n\\n'+(d.stderr||d.stdout||'No output').slice(-2500));await loadTeamMemory();}catch(e){alert('Project test execution failed: '+e.message);}}
async function setProjectTestBaseline(projectId,stage,runId){projectId=decodeURIComponent(projectId);const version=prompt('Name this passing baseline (release, version, or commit):','v1.0');if(version===null||!version.trim())return;if(!confirm('Promote test run #'+runId+' as the new passing baseline for '+projectId+' / stage '+stage+'? Future test runs will be compared against these passing test IDs.'))return;try{const r=await fetch(BASE+'/team-memory/qa/baseline',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,stage:stage,run_id:runId,version_label:version})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Baseline could not be saved');alert('Regression baseline saved: '+d.version_label+' · '+d.passing_tests+' passing tests.');await loadTeamMemory();}catch(e){alert('Could not save regression baseline: '+e.message);}}
async function sendTestRepair(projectId,stage){projectId=decodeURIComponent(projectId);if(!confirm('Create a NEW Dexter build task using the captured runtime test failure? The original task will not be retried or overwritten. After Dexter completes, Natrix will allow a fresh verification run.'))return;const note=prompt('Optional instructions for Dexter:','');if(note===null)return;try{const r=await fetch(BASE+'/team-memory/qa/test-repair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,stage:stage,note:note})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Runtime repair task could not be created');alert('Runtime repair task #'+d.repair_task_id+' created for Dexter. Verification is locked until it completes.');await loadTeamMemory();}catch(e){alert('Runtime repair request failed: '+e.message);}}
async function sendProjectRepair(projectId,stage){projectId=decodeURIComponent(projectId);if(!confirm('Send the confirmed static-check failures to Dexter as a NEW build task? This will create one real task in your local queue; it will not retry or overwrite the original task.'))return;const note=prompt('Optional instructions for Dexter:','');if(note===null)return;try{const r=await fetch(BASE+'/team-memory/qa/repair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,stage:stage,note:note})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Repair task could not be created');alert('Repair task #'+d.repair_task_id+' created for Dexter. The original task is unchanged.');await loadTeamMemory();}catch(e){alert('Repair request failed: '+e.message);}}
function openTeamMemoryForm(){teamMemoryEditingId=null;teamMemoryFormOpen=true;renderTeamMemory();}
function editTeamMemory(id){teamMemoryEditingId=id;teamMemoryFormOpen=true;renderTeamMemory();const f=document.getElementById('tm-memory-form');if(f)f.scrollIntoView({behavior:'smooth',block:'center'});}
async function saveTeamMemory(ev){ev.preventDefault();const f=ev.currentTarget,fd=new FormData(f);const payload={id:teamMemoryEditingId,kind:fd.get('kind'),confidence:fd.get('confidence'),title:fd.get('title'),body:fd.get('body'),project:fd.get('project'),tags:String(fd.get('tags')||'').split(',').map(x=>x.trim()).filter(Boolean)};try{const r=await fetch(BASE+'/team-memory/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Save failed');teamMemoryFormOpen=false;teamMemoryEditingId=null;await loadTeamMemory();}catch(e){alert('Could not save memory: '+e.message);}}
async function deleteTeamMemory(id){if(!confirm('Delete this saved memory? It will no longer be used for future project context.'))return;try{const r=await fetch(BASE+'/team-memory/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Delete failed');await loadTeamMemory();}catch(e){alert('Could not delete memory: '+e.message);}}
async function reviewTeamProposal(id,action){const payload={id:id,action:action};if(action==='approve'){const t=document.getElementById('proposal-title-'+id),b=document.getElementById('proposal-body-'+id);payload.title=t?t.value:'';payload.body=b?b.value:'';if(!payload.title.trim()||!payload.body.trim()){alert('A lesson title and body are required.');return;}if(!confirm('Approve this reviewed lesson into Natrix long-term memory?'))return;}else if(!confirm('Reject this proposal? It will not be added to memory.'))return;try{const r=await fetch(BASE+'/team-memory/proposal-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Review failed');await loadTeamMemory();}catch(e){alert('Could not review proposal: '+e.message);}}
async function generateTeamProjectPlan(){const el=document.getElementById('team-project-brief'),nameEl=document.getElementById('team-project-name'),delEl=document.getElementById('team-project-deliverables'),critEl=document.getElementById('team-project-criteria');teamProjectBrief=(el?el.value:teamProjectBrief).trim();teamProjectSpec={project_name:(nameEl?nameEl.value:teamProjectSpec.project_name||'').trim(),deliverables:(delEl?delEl.value:(teamProjectSpec.deliverables||[]).join('\n')).split(/\r?\n/).map(x=>x.trim()).filter(Boolean),acceptance_criteria:(critEl?critEl.value:(teamProjectSpec.acceptance_criteria||[]).join('\n')).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};if(!teamProjectBrief||!teamProjectSpec.project_name||!teamProjectSpec.deliverables.length||!teamProjectSpec.acceptance_criteria.length){alert('Complete the project name, objective, at least one deliverable and at least one acceptance criterion.');return;}const btn=document.getElementById('team-plan-generate');if(btn){btn.disabled=true;btn.textContent='ANALYSING LOCAL TEAM HISTORY…';}teamProjectPlan=null;teamProjectQueueKey='';try{const r=await fetch(BASE+'/team-memory/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({brief:teamProjectBrief,pilot_spec:teamProjectSpec})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Planner failed');teamProjectPlan=d;teamProjectQueueKey='office-plan-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);renderTeamMemory();}catch(e){alert('Could not generate project plan: '+e.message);if(btn){btn.disabled=false;btn.textContent='ASSEMBLE PILOT TEAM & PREVIEW';}}}
async function queueTeamProjectPlan(){if(!teamProjectPlan||!teamProjectPlan.can_queue||!teamProjectPlan.review_signature||!teamProjectQueueKey)return;const names=(teamProjectPlan.stages||[]).map(s=>s.bot).join(' → ');if(!confirm('Approve and launch '+teamProjectSpec.project_name+'?\\n\\nSpecialist sequence: '+names+'\\nDeliverables: '+teamProjectSpec.deliverables.length+'\\nAcceptance criteria: '+teamProjectSpec.acceptance_criteria.length+'\\n\\nThis creates real tasks in your local queue and starts project tracking.'))return;try{const r=await fetch(BASE+'/team-memory/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({brief:teamProjectBrief,pilot_spec:teamProjectSpec,queue_key:teamProjectQueueKey,review_signature:teamProjectPlan.review_signature})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Queue request failed');if(d.duplicate){alert('This plan was already submitted. Existing task #'+d.task_id+' is still '+d.status+'.');}else if(d.queued){alert('Project queued successfully. Natrix task #'+d.task_id+'.\\nTeam: '+(d.plan||[]).join(' → ')+(d.execution_tracking&&d.execution_tracking.tracked?'\\nLive execution tracking enabled.':'\\nProject tracking could not be registered; check the execution tab.'));teamProjectQueueKey='';teamMemoryTab='execution';await loadTeamMemory();}else{alert('Natrix did not queue this request: '+(d.intent==='direct'?'No specialist task route was detected. Refine the project brief.':JSON.stringify(d)));}}catch(e){alert('Could not queue project: '+e.message);}}
async function clearBot(name,btn){if(!confirm('Reset '+name+' live queue to zero? Its live task rows will be removed, but a full local snapshot will be saved first in the reset archive. Continue?'))return;const old=btn.textContent;btn.disabled=true;btn.textContent='?';try{const r=await fetch(BASE+'/bots-clear',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bot:name})});const d=await r.json();if(!r.ok||!d.ok){alert('Reset failed: '+(d.error||'Unknown error'));}else{alert(name+': reset '+d.deleted+' live tasks. A snapshot of '+d.archived+' task records was preserved in the local reset archive.');loadBots();}}catch(e){alert('Reset failed: '+e);}finally{btn.disabled=false;btn.textContent=old;}}
async function loadAnalytics(){try{const d=await jfetch(BASE+'/analytics');
 document.getElementById('asvc').innerHTML=d.services.map(s=>`<div class="svc"><div class="nm">${s.name}</div><div class="st ${s.up?'up':'down'}">${s.up?'● ONLINE':'○ OFFLINE'}</div></div>`).join('');
 document.getElementById('aagents').innerHTML=d.agents.map(a=>{const c=a.counts;return `<div class="aagent"><div class="nm">${a.name}<div class="rl">${a.role}</div></div><div class="bar"><i style="width:${a.success_rate}%"></i></div><div class="pct">${a.success_rate}%</div><div class="cts">${c.done} done · ${c.pending} queued · ${c.processing} active · ${c.failed} failed</div></div>`}).join('');
 const fmt=s=>{s=Math.round(s||0);return Math.floor(s/60)+'m '+(s%60)+'s'};
 document.getElementById('avideos').innerHTML=d.videos.length?`<table class="vt"><tr><th>Video</th><th>Creator</th><th>Length</th><th>Clips</th><th>Status</th></tr>${d.videos.map(v=>`<tr><td>${v.title}</td><td>${v.creator}</td><td>${fmt(v.duration)}</td><td class="cl">${v.clips}</td><td>${v.status}</td></tr>`).join('')}</table>`:'<div class="perfbox">No videos in the engine yet.</div>';
 loadPlatforms();loadStudio();loadChannels();
}catch(e){document.getElementById('asvc').innerHTML='<div class="perfbox">analytics offline</div>';}}
const hesc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function openWorkflowSource(encoded){const rel=decodeURIComponent(encoded||'');if(!rel)return;fstate={root:'workspace',rel};showView('files');}
async function loadWorkflows(){try{const d=await jfetch(BASE+'/workflows');
 document.getElementById('wtasks').innerHTML=(d.live||[]).length?(d.live||[]).map(t=>`<div class="wjob"><div class="nm">${hesc(t.bot)} <span class="rl">${hesc(t.role)}</span><div class="sch">${hesc(t.kind)} · ${hesc(t.summary||'No task detail')} · ${(t.at||'').replace('T',' ').slice(0,16)}</div></div><span class="wstat ${hesc(t.status)}">${hesc(t.status)}</span>${t.source?`<button class="pbtn" onclick="openWorkflowSource('${encodeURIComponent(t.source)}')">source</button>`:''}</div>`).join(''):'<div class="perfbox">No live office tasks.</div>';
 document.getElementById('wcron').innerHTML=d.cron.length?d.cron.map(j=>`<div class="wjob"><div class="nm">${j.name}<div class="sch">${j.schedule} · ${j.runs} runs · next ${(j.next_run||'').slice(11,16)}</div></div><span class="wstat ${j.enabled?'ok':'off'}">${j.enabled?(j.last_status||'active'):'paused'}</span></div>`).join(''):'<div class="perfbox">No scheduled jobs.</div>';
 document.getElementById('wpipe').innerHTML=d.pipeline.map(p=>`<div class="pstage"><div class="nm">${p.stage}</div><div class="ds">${p.desc}</div><span class="wstat ok">${p.bot}</span></div>`).join('');
}catch(e){}}
let fstate={root:'workspace',rel:''},fentries=[];
async function loadFiles(){try{const r=await fetch(BASE+'/files?root='+fstate.root+'&rel='+encodeURIComponent(fstate.rel),{cache:'no-store'});const d=await r.json();
 document.getElementById('fpath').textContent=fstate.root+' / '+fstate.rel;const pv=document.getElementById('fpreview');
 if(d.error){document.getElementById('flist').innerHTML='<div class="perfbox">'+d.error+'</div>';return;}
 if(d.type==='file'){pv.style.display='block';pv.textContent=(d.content!=null?d.content:'(binary or empty file — no text preview)');document.getElementById('flist').innerHTML='<div class="frow" onclick="fUp()">⬅ back</div><div class="frow" style="color:#ff7ae0" onclick="window.open(BASE+\'/files?root='+fstate.root+'&rel='+encodeURIComponent(fstate.rel)+'\',\'_blank\')">↗ open raw in new tab</div>';return;}
 pv.style.display='none';fentries=d.entries;
 let h=fstate.rel?'<div class="frow" onclick="fUp()">⬅ up</div>':'';
 d.entries.forEach((e,i)=>{h+=`<div class="frow" onclick="fClick(${i})">${e.dir?'📁':'📄'} ${e.name}${e.size!=null?`<span class="fsz">${e.size} b</span>`:''}</div>`;});
 document.getElementById('flist').innerHTML=h;
}catch(e){}}
function fClick(i){const e=fentries[i];const rel=fstate.rel?fstate.rel+'/'+e.name:e.name;
 if(e.dir){fstate.rel=rel;loadFiles();}
 else{fstate.rel=rel;loadFiles();}}
function fUp(){const p=fstate.rel.split('/').filter(Boolean);p.pop();fstate.rel=p.join('/');loadFiles();}
function fRoot(r){fstate.root=r;fstate.rel='';document.querySelectorAll('.fr').forEach(b=>b.classList.toggle('on',b.dataset.r===r));loadFiles();}
async function loadAssistant(){try{const d=await jfetch(BASE+'/assistant');
 const rows=[['Model',d.model],['Provider',d.provider],['Voice (TTS)',d.tts_provider+' · '+(d.tts_voice||'default')],['Auto-read replies',d.auto_tts?'on':'off'],['Voice submit mode',d.submit_mode],['Speech-to-text',d.stt_provider+' · '+(d.stt_model||'')],['Wake word',d.wake_word?'enabled':'off']];
 document.getElementById('aset').innerHTML=rows.map(x=>`<div class="kv"><span class="k">${x[0]}</span><span class="v">${x[1]==null?'—':x[1]}</span></div>`).join('')+'<div class="perfbox" style="margin-top:12px">Live from Hermes config (secrets hidden). Ask me to change voice, model, or wake-word any time.</div>';
}catch(e){}}
async function loadAccount(){try{const d=await jfetch(BASE+'/account');
 document.getElementById('acprofile').innerHTML=`<div class="kv"><span class="k">Name</span><span class="v">${d.profile.name}</span></div><div class="kv"><span class="k">Scope</span><span class="v">${d.profile.scope}</span></div><div class="kv"><span class="k">Model</span><span class="v">${d.model}</span></div><div class="kv"><span class="k">Provider</span><span class="v">${d.provider}</span></div>`;
 document.getElementById('acconn').innerHTML=(d.connected.length?d.connected.map(c=>`<div class="kv"><span class="k">${c}</span><span class="v" style="color:#34d399">connected</span></div>`).join(''):'<div class="perfbox">No connectors linked yet.</div>')+(d.available.length?`<div class="perfbox" style="margin-top:10px">Available to link: ${d.available.join(', ')}</div>`:'');
}catch(e){}}
async function loadPlatforms(){try{const d=await jfetch(BASE+'/platforms');
 document.getElementById('aperf').innerHTML='<div class="perfbox" style="margin-bottom:12px">'+d.note+'</div><div class="pcards">'+d.platforms.map(p=>`<div class="pcard"><div class="pn"><span class="pd" style="background:${p.color}"></span>${p.name}</div><div class="ps">${p.connected?'Connected · synced '+(p.last_sync||''):'Not connected'}</div><button class="pbtn" onclick="window.open('${p.login}','_blank')">Log in</button> <button class="pbtn sync" onclick="alert('Log in first, then tell Natrix: sync ${p.name}. He pulls your real analytics through your logged-in browser — no API key.')">Sync</button>${p.videos.length?`<div class="ps">${p.videos.length} videos tracked</div>`:''}</div>`).join('')+'</div>';
}catch(e){}}
let studioData={videos:[],viral:{}};
async function loadStudio(){try{const d=await jfetch(BASE+'/studio');studioData=d;const cmap={};(d.channels||[]).forEach(c=>cmap[c.id]=c.name);const el=document.getElementById('vstudio');
 let h='<div style="margin-bottom:10px"><button class="pbtn sync" onclick="syncYouTube()">&#10227; Sync YouTube (live)</button> '+(d.youtube_key?'':'<span style="color:#888;font-size:11px">add YOUTUBE_API_KEY for live stats + thumbnails</span>')+'</div>';
 h+='<div class="pcards">'+d.videos.map(v=>{const b=d.viral[v.id]||{};const thumb=v.thumbnail?'<img src="'+v.thumbnail+'" style="width:100%;border-radius:8px;margin-bottom:8px">':'<div style="height:90px;background:#1a1a1a;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#555;margin-bottom:8px;font-size:11px">thumbnail after sync</div>';
 return '<div class="pcard">'+thumb+'<div class="pn" style="font-size:12px">'+v.title+'</div><div class="ps">'+(cmap[v.channel_id]?cmap[v.channel_id]+' · ':'')+v.views+' views · '+v.likes+' likes</div>'+(b.titles||[]).map(t=>'<div class="ps" style="color:#f0a0c0">&#9654; '+t+'</div>').join('')+(b.caption?'<div class="ps">'+b.caption+'</div>':'')+(b.hashtags?'<div class="ps" style="color:#34d399">'+b.hashtags+'</div>':'')+'<button class="pbtn" style="margin-top:6px" onclick="boostVideo(\''+v.id+'\')">&#10024; Regenerate viral boost</button></div>';}).join('')+'</div>';
 el.innerHTML=h;}catch(e){}}
async function boostVideo(id){const v=studioData.videos.find(x=>x.id===id);const el=document.getElementById('vstudio');el.innerHTML='<div class="perfbox">&#10024; Generating viral titles…</div>';try{await fetch(BASE+'/viral-boost',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({video_id:id,context:v?v.title:id})});loadStudio();}catch(e){loadStudio();}}
async function syncYouTube(){const el=document.getElementById('vstudio');el.innerHTML='<div class="perfbox">&#10227; Syncing YouTube…</div>';try{const r=await fetch(BASE+'/youtube-sync');const d=await r.json();if(d.error)alert(d.error);loadStudio();}catch(e){loadStudio();}}
async function loadChannels(){try{const ch=await jfetch(BASE+'/youtube-channels');const el=document.getElementById('ychannels');
 let h='<div style="margin-bottom:10px;display:flex;gap:6px;flex-wrap:wrap"><input id="chinput" placeholder="Paste channel URL or ID (UC…)" style="flex:1;min-width:200px;background:#141414;border:1px solid #333;color:#eee;border-radius:8px;padding:7px 10px;font-size:12px"><button class="pbtn" onclick="addChannel()">+ Link channel</button><button class="pbtn sync" onclick="syncAllChannels()">&#10227; Sync all</button></div>';
 h+='<div class="pcards">'+(ch.length?ch.map(c=>'<div class="pcard"><div class="pn">&#128250; '+c.name+'</div><div class="ps" style="font-size:10px">'+c.id+'</div><div class="ps">last sync '+(c.last_sync||'—').replace('T',' ')+'</div><button class="pbtn sync" onclick="syncOne(\''+c.id+'\')">&#10227; Sync</button> <button class="pbtn" onclick="removeChannel(\''+c.id+'\')">Unlink</button></div>').join(''):'<div class="perfbox">No channels linked yet. Paste a channel URL above.</div>')+'</div>';
 el.innerHTML=h;}catch(e){}}
async function addChannel(){const v=document.getElementById('chinput').value.trim();if(!v)return;try{const r=await fetch(BASE+'/youtube-add-channel?id='+encodeURIComponent(v));const d=await r.json();if(d.error)alert(d.error);else alert('Linked: '+d.channel);document.getElementById('chinput').value='';loadChannels();loadStudio();}catch(e){}}
async function removeChannel(id){if(!confirm('Unlink this channel and remove its tracked videos?'))return;await fetch(BASE+'/youtube-remove-channel?id='+encodeURIComponent(id));loadChannels();loadStudio();}
async function syncOne(id){await fetch(BASE+'/youtube-sync?channel='+encodeURIComponent(id));loadChannels();loadStudio();}
async function syncAllChannels(){try{await fetch(BASE+'/youtube-sync-all');loadChannels();loadStudio();}catch(e){}}
let voiceOn=true,curSession=null,jarvisAudio=null,curVoice='narrator',pendingModel=null,attachments=[],micOn=false,mediaRec=null,audioChunks=[],micStream=null;
// ---- speech-driven breathing: analyse Natrix's voice amplitude in real time ----
window.__speechLevel=0;let _speechCtx=null,_speechAnalyser=null,_speechBuf=null,_speechRAF=null;
function attachSpeechAnalyser(audio){
 try{
  if(_speechRAF)cancelAnimationFrame(_speechRAF);
  if(!_speechCtx)_speechCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(_speechCtx.state==='suspended')_speechCtx.resume();
  const src=_speechCtx.createMediaElementSource(audio);
  _speechAnalyser=_speechCtx.createAnalyser();_speechAnalyser.fftSize=512;
  src.connect(_speechAnalyser);_speechAnalyser.connect(_speechCtx.destination);
  _speechBuf=new Uint8Array(_speechAnalyser.fftSize);
  const tick=()=>{if(!_speechAnalyser){window.__speechLevel=0;return;}
   _speechAnalyser.getByteTimeDomainData(_speechBuf);
   let sum=0;for(let i=0;i<_speechBuf.length;i++){const v=(_speechBuf[i]-128)/128;sum+=v*v;}
   const rms=Math.sqrt(sum/_speechBuf.length);
   const target=Math.min(1,rms*4.5);
   window.__speechLevel+=(target-window.__speechLevel)*0.35;
   _speechRAF=requestAnimationFrame(tick);};
  tick();
  audio.addEventListener('ended',()=>{window.__speechLevel=0;});
 }catch(e){window.__speechLevel=0;}}
let thoughtVoiceOn=false,thoughtQueue=[],thoughtSpeaking=false;
function toggleThoughtVoice(){thoughtVoiceOn=!thoughtVoiceOn;document.getElementById('thoughtvoicebtn').classList.toggle('off',!thoughtVoiceOn);}
function stopThoughts(){thoughtQueue=[];}
async function speakThought(t){if(!thoughtVoiceOn||!t)return;thoughtQueue.push(t);if(thoughtSpeaking)return;thoughtSpeaking=true;
 while(thoughtQueue.length){const s=thoughtQueue.shift();
  try{const vr=await fetch(BASE+'/jarvis-voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:s,voice:curVoice})});
   if(vr.ok){const blob=await vr.blob();const url=URL.createObjectURL(blob);await new Promise(res=>{const a=new Audio(url);a.onended=res;a.onerror=res;a.play().catch(res);});URL.revokeObjectURL(url);}}catch(e){}}
 thoughtSpeaking=false;}
function addMsg(role,text){const d=document.createElement('div');d.className='msg '+role;d.textContent=text;const log=document.getElementById('chatlog');log.appendChild(d);log.scrollTop=log.scrollHeight;return d;}
function toggleVoice(){voiceOn=!voiceOn;document.getElementById('voicebtn').classList.toggle('off',!voiceOn);}
function normTxt(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,'');}
function trySwitchIntent(text){
 const t=text.toLowerCase(),nt=normTxt(text);
 const isSwitch=/\b(switch|change|use|set|speak|talk|sound|make|turn|give)\b/.test(t);
 // VOICE — match a preset name/alias, update the panel + remember it
 if(/voice|speak|sound|accent/.test(t)){
  const sel=document.getElementById('voicesel');const opts=[...sel.options].map(o=>o.value);
  let hit=null;
  for(const v of opts){if(nt.includes(normTxt(v))){hit=v;break;}}
  if(!hit){const al={'deepmale':'deep_male','britishmale':'british_male','britishfemale':'british_female','storyteller':'storyteller','whispermale':'whisper_male','assistantmale':'assistant_male','assistantfemale':'assistant_female','narrator':'narrator'};
   for(const k in al){if(nt.includes(k)&&opts.includes(al[k])){hit=al[k];break;}}}
  if(hit){curVoice=hit;sel.value=hit;try{localStorage.setItem('jarvisVoice',hit);}catch(e){}
   addMsg('sys','🔊 Voice switched to '+hit+' — panel updated.');return true;}
 }
 // MODEL — fuzzy-match a model name, switch it + update the panel
 if(/model/.test(t)&&isSwitch){
  const sel=document.getElementById('modelsel');const opts=[...sel.options].map(o=>o.value);
  let hit=null,best=0;
  for(const m of opts){const nm=normTxt(m.split('/').pop().replace(/:free|:latest|:beta/g,''));
   if(nm.length>3&&nt.includes(nm)&&nm.length>best){best=nm.length;hit=m;}}
  if(hit){sel.value=hit;changeModel(hit);return true;}
 }
 return false;
}
async function sendTalk(){const inp=document.getElementById('talkinput');const text=inp.value.trim();if(!text&&!attachments.length)return;inp.value='';
 const message=attachments.length?[{type:'text',text:text||'(see attached)'},...attachments]:text;
 const nAttach=attachments.length;attachments=[];document.getElementById('attachchips').innerHTML='';
 addMsg('user',text+(nAttach?'  [+'+nAttach+' attached]':''));if(trySwitchIntent(text)){setJarvisState('idle',true);return;}setJarvisState('working',true);const thinking=addMsg('sys','');thinking.classList.add('thoughtlog');thinking.innerHTML='<div class="thead">💭 Natrix is thinking…</div>';const seenSteps=[];stopThoughts();
 const actTimer=setInterval(async()=>{try{const a=await(await fetch(BASE+'/jarvis-activity',{cache:'no-store'})).json();if(a.steps&&a.steps.length){a.steps.forEach(st=>{if(seenSteps.includes(st))return;seenSteps.push(st);const dv=document.createElement('div');dv.className='thought';dv.textContent='→ '+st;thinking.appendChild(dv);thinking.scrollTop=thinking.scrollHeight;speakThought(st);});}}catch(e){}},500);
 try{const r=await fetch(BASE+'/jarvis-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,session_id:curSession})});const d=await r.json();clearInterval(actTimer);thinking.classList.add('done');stopThoughts();
  if(d.error){clearInterval(actTimer);addMsg('sys','⚠ '+d.error);setJarvisState('idle',true);return;}
  curSession=d.session_id;
  if(pendingModel){try{await fetch(BASE+'/jarvis-model',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:curSession,model:pendingModel})});}catch(e){}pendingModel=null;}
  if(d.route&&d.route.build_mode){if(d.route.error){addMsg('sys','⚠ '+d.route.error);}else{const crew=(d.route.specialists||[]).map(x=>x.toUpperCase()).join(' → ');addMsg('sys','🏗 '+(d.route.duplicate?'Existing build found':'Project created')+': '+(d.route.project_name||'New project')+' · Team: '+(crew||'Natrix')+' · '+(d.route.duplicate?'already tracked':'task #'+d.route.task_id+' queued')+'. Local execution only; external publishing remains approval-gated.');}loadWorkflows();loadBots();}else if(d.route&&d.route.queued){addMsg('sys','🏛 Natrix assigned this to '+d.route.bot.charAt(0).toUpperCase()+d.route.bot.slice(1)+' — task '+d.route.task_id+' is queued.');loadWorkflows();loadBots();}if(d.brain_hits&&d.brain_hits.length)addMsg('sys','📚 from your brain: '+d.brain_hits.join(' · '));addMsg('jarvis',d.reply);loadHistory();
  if(voiceOn&&d.reply){setJarvisState('speaking',true);
   try{const vr=await fetch(BASE+'/jarvis-voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:d.reply,voice:curVoice})});
    if(vr.ok){const blob=await vr.blob();const url=URL.createObjectURL(blob);if(jarvisAudio)jarvisAudio.pause();jarvisAudio=new Audio(url);attachSpeechAnalyser(jarvisAudio);jarvisAudio.onended=()=>setJarvisState('idle',true);jarvisAudio.play().catch(()=>setJarvisState('idle',true));}
    else setJarvisState('idle',true);}catch(e){setJarvisState('idle',true);}}
  else setJarvisState('idle',true);
 }catch(e){clearInterval(actTimer);thinking.classList.add('done');stopThoughts();addMsg('sys','⚠ Natrix is offline — is the gateway API up?');setJarvisState('idle',true);}}
async function newConversation(){try{const r=await fetch(BASE+'/jarvis-new',{method:'POST'});const d=await r.json();curSession=d.session_id;}catch(e){curSession=null;}
 document.getElementById('chatlog').innerHTML='<div class="msg sys">New conversation started.</div>';setJarvisState('idle',true);showView('talk');loadHistory();}
async function loadHistory(){try{const d=await jfetch(BASE+'/jarvis-history');const w=document.getElementById('histlist');if(!w)return;
 const convs=d.convs||[];const folders=d.folders||['General'];let h='';
 folders.forEach(f=>{const items=convs.filter(c=>(c.folder||'General')===f);if(!items.length)return;h+=`<div class="hfolder">${f}</div>`;
  items.forEach(c=>{h+=`<div class="hitem${c.id===curSession?' on':''}"><div class="t" onclick="resumeConv('${c.id}')">${c.title||'Untitled'}</div><div class="d">${(c.ts||'').slice(11,16)} · ${c.source==='dashboard'?'📊 dashboard':'🖥 hermes'}${c.message_count?` · ${c.message_count} msg`:''}</div><div class="hacts"><button class="hact" onclick="moveConv('${c.id}')">📁 folder</button><button class="hact" onclick="deleteConv('${c.id}')">✕ delete</button></div></div>`;});});
 w.innerHTML=h||'<div class="hitem"><div class="d">No conversations yet.</div></div>';}catch(e){}}
async function resumeConv(id){if(DOCK_MODE!=='ed'){sendToChat({type:'natrix-resume',id:id});return;}
 try{const r=await fetch(BASE+'/jarvis-resume?session_id='+encodeURIComponent(id));const d=await r.json();curSession=d.session_id;const log=document.getElementById('chatlog');log.innerHTML='';
 (d.messages||[]).forEach(m=>addMsg(m.role==='user'?'user':'jarvis',m.content));if(!(d.messages||[]).length)addMsg('sys','Resumed conversation.');showView('talk');loadHistory();}catch(e){}}
async function deleteConv(id){if(!confirm('Delete this conversation?'))return;try{await fetch(BASE+'/jarvis-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:id})});
 if(curSession===id){curSession=null;document.getElementById('chatlog').innerHTML='<div class="msg sys">Conversation deleted.</div>';}loadHistory();}catch(e){}}
async function moveConv(id){const f=prompt('Move to which project folder? (type a name, e.g. GTA Clips)');if(!f)return;
 try{await fetch(BASE+'/jarvis-folder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:id,folder:f})});loadHistory();}catch(e){}}
async function loadModels(){try{const d=await jfetch(BASE+'/jarvis-models');const sel=document.getElementById('modelsel');sel.innerHTML='';
 (d.providers||[]).forEach(p=>{const og=document.createElement('optgroup');og.label=p.name;(p.models||[]).forEach(m=>{const o=document.createElement('option');o.value=m;o.textContent=m;og.appendChild(o);});sel.appendChild(og);});
 if(d.model)sel.value=d.model;}catch(e){}}
async function changeModel(m){if(!m)return;if(curSession){try{await fetch(BASE+'/jarvis-model',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:curSession,model:m})});addMsg('sys','Model switched to '+m);}catch(e){addMsg('sys','⚠ Could not switch model');}}
 else{pendingModel=m;addMsg('sys','Model set to '+m+' (applies to your next message).');}}
async function loadVoices(){try{const v=await jfetch(BASE+'/jarvis-voices');const sel=document.getElementById('voicesel');sel.innerHTML='';
 v.forEach(x=>{const o=document.createElement('option');o.value=x;o.textContent=x;sel.appendChild(o);});try{curVoice=localStorage.getItem('jarvisVoice')||curVoice;}catch(e){}sel.value=curVoice;}catch(e){}}
async function toggleMic(){
 if(micOn){if(mediaRec&&mediaRec.state==='recording')mediaRec.stop();return;}
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){addMsg('sys','Mic not available in this browser.');return;}
 try{micStream=await navigator.mediaDevices.getUserMedia({audio:true});}catch(e){addMsg('sys','Mic permission denied: '+e.message);return;}
 audioChunks=[];mediaRec=new MediaRecorder(micStream);
 mediaRec.ondataavailable=e=>{if(e.data.size)audioChunks.push(e.data);};
 mediaRec.onstop=async()=>{
  micOn=false;document.getElementById('micbtn').classList.remove('on');
  if(micStream)micStream.getTracks().forEach(t=>t.stop());
  const blob=new Blob(audioChunks,{type:mediaRec.mimeType||'audio/webm'});
  setJarvisState('working',true);const th=addMsg('sys','Transcribing (local Whisper)…');
  try{const r=await fetch(BASE+'/jarvis-stt',{method:'POST',body:blob});const d=await r.json();th.remove();
   if(d.text){document.getElementById('talkinput').value=d.text;sendTalk();}
   else{addMsg('sys','Didn’t catch that — try again.');setJarvisState('idle',true);}
  }catch(e){th.remove();addMsg('sys','STT error — is the server up?');setJarvisState('idle',true);}};
 micOn=true;document.getElementById('micbtn').classList.add('on');setJarvisState('listening',true);
 mediaRec.start();addMsg('sys','Listening… tap the mic again to stop.');}
// ---- Wake word "yo Natrix" + double-clap -------------------------------------
let wakeOn=false,wakeStream=null,wakeCtx=null,wakeAnalyser=null,wakeRAF=null,wakeRec=null,wakeChunks=[];
let clapTimes=[],lastVoiceSTT=0;
const CLAP_THRESHOLD=0.42,CLAP_WINDOW=1600,WAKE_WORDS=['yo natrix','hey natrix','yo, natrix','natrix'];
async function toggleWake(){
 if(wakeOn){stopWake();addMsg('sys','Wake mode off.');return;}
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){addMsg('sys','Mic not available in this browser.');return;}
 try{wakeStream=await navigator.mediaDevices.getUserMedia({audio:true});}catch(e){addMsg('sys','Mic permission denied: '+e.message);return;}
 wakeOn=true;document.getElementById('wakebtn').classList.add('on');
 wakeCtx=new (window.AudioContext||window.webkitAudioContext)();
 const src=wakeCtx.createMediaStreamSource(wakeStream);
 wakeAnalyser=wakeCtx.createAnalyser();wakeAnalyser.fftSize=1024;src.connect(wakeAnalyser);
 setJarvisState('listening',true);
 addMsg('sys','\u{1F442} Wake mode on — say <b>yo Natrix</b> or clap twice, then speak your request.');
 monitorWake();}
function stopWake(){wakeOn=false;const wb=document.getElementById('wakebtn');if(wb)wb.classList.remove('on');
 if(wakeRAF)cancelAnimationFrame(wakeRAF);wakeRAF=null;
 if(wakeRec&&wakeRec.state==='recording'){try{wakeRec.stop();}catch(e){}}
 if(wakeStream)wakeStream.getTracks().forEach(t=>t.stop());
 if(wakeCtx){try{wakeCtx.close();}catch(e){}}}
function monitorWake(){
 if(!wakeOn)return;
 const buf=new Uint8Array(wakeAnalyser.fftSize);wakeAnalyser.getByteTimeDomainData(buf);
 let peak=0;for(let i=0;i<buf.length;i++){const v=Math.abs(buf[i]-128)/128;if(v>peak)peak=v;}
 const now=Date.now();
 if(peak>CLAP_THRESHOLD){
  if(!clapTimes.length||now-clapTimes[clapTimes.length-1]>260){
   clapTimes.push(now);clapTimes=clapTimes.filter(t=>now-t<CLAP_WINDOW);
   if(clapTimes.length>=2){clapTimes=[];triggerWake('clap');return;}}}
 if(peak>0.09&&now-lastVoiceSTT>3200){lastVoiceSTT=now;recordWakeChunk();}
 wakeRAF=requestAnimationFrame(monitorWake);}
function recordWakeChunk(){
 if(!wakeOn||!wakeStream)return;
 try{wakeChunks=[];wakeRec=new MediaRecorder(wakeStream);
  wakeRec.ondataavailable=e=>{if(e.data.size)wakeChunks.push(e.data);};
  wakeRec.onstop=async()=>{if(!wakeOn)return;
   const blob=new Blob(wakeChunks,{type:wakeRec.mimeType||'audio/webm'});if(blob.size<2500)return;
   try{const r=await fetch(BASE+'/jarvis-stt',{method:'POST',body:blob});const d=await r.json();
    const t=(d.text||'').toLowerCase();
    if(WAKE_WORDS.some(w=>t.includes(w)))triggerWake('voice');}catch(e){}};
  wakeRec.start();setTimeout(()=>{if(wakeRec&&wakeRec.state==='recording')wakeRec.stop();},2200);
 }catch(e){}}
function triggerWake(how){
 if(!wakeOn)return;stopWake();
 addMsg('sys',how==='clap'?'\u{1F44F}\u{1F44F} Heard the claps — Natrix is listening.':'\u{1F5E3} “yo Natrix” — Natrix is listening.');
 startWakeCommand();}
async function startWakeCommand(){
 let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true});}catch(e){addMsg('sys','Mic error: '+e.message);return;}
 micStream=stream;audioChunks=[];mediaRec=new MediaRecorder(stream);
 mediaRec.ondataavailable=e=>{if(e.data.size)audioChunks.push(e.data);};
 mediaRec.onstop=async()=>{micOn=false;document.getElementById('micbtn').classList.remove('on');
  if(micStream)micStream.getTracks().forEach(t=>t.stop());
  const blob=new Blob(audioChunks,{type:mediaRec.mimeType||'audio/webm'});
  setJarvisState('working',true);const th=addMsg('sys','Transcribing (local Whisper)…');
  try{const r=await fetch(BASE+'/jarvis-stt',{method:'POST',body:blob});const d=await r.json();th.remove();
   if(d.text){document.getElementById('talkinput').value=d.text;sendTalk();}
   else{addMsg('sys','Didn’t catch that — say yo Natrix or clap to try again.');setJarvisState('idle',true);}
  }catch(e){th.remove();addMsg('sys','STT error — is the server up?');setJarvisState('idle',true);}};
 micOn=true;document.getElementById('micbtn').classList.add('on');setJarvisState('listening',true);
 mediaRec.start();
 // auto-stop: after speech, 1.4s of silence ends it; hard cap 10s
 const ctx=new (window.AudioContext||window.webkitAudioContext)();
 const an=ctx.createAnalyser();an.fftSize=1024;ctx.createMediaStreamSource(stream).connect(an);
 const t0=Date.now();let spoke=false,silenceStart=0;
 const buf=new Uint8Array(an.fftSize);
 const iv=setInterval(()=>{
  if(!mediaRec||mediaRec.state!=='recording'){clearInterval(iv);try{ctx.close();}catch(e){}return;}
  an.getByteTimeDomainData(buf);let pk=0;for(let i=0;i<buf.length;i++){const v=Math.abs(buf[i]-128)/128;if(v>pk)pk=v;}
  const now=Date.now();
  if(pk>0.09){spoke=true;silenceStart=0;}
  else if(spoke){if(!silenceStart)silenceStart=now;else if(now-silenceStart>1400){clearInterval(iv);try{ctx.close();}catch(e){}if(mediaRec.state==='recording')mediaRec.stop();return;}}
  if(now-t0>10000){clearInterval(iv);try{ctx.close();}catch(e){}if(mediaRec.state==='recording')mediaRec.stop();}
 },120);}
function toggleAttach(){const m=document.getElementById('attachmenu');m.style.display=m.style.display==='none'?'flex':'none';}
function addChip(t){const c=document.createElement('span');c.className='achip';c.textContent=t;document.getElementById('attachchips').appendChild(c);}
function attachFile(kind){const inp=document.createElement('input');inp.type='file';inp.accept=kind==='image'?'image/*':'*/*';
 inp.onchange=()=>{const f=inp.files[0];if(!f)return;const rd=new FileReader();
  if(kind==='image'){rd.onload=()=>{attachments.push({type:'image_url',image_url:{url:rd.result}});addChip('🖼 '+f.name);};rd.readAsDataURL(f);}
  else{rd.onload=()=>{attachments.push({type:'text',text:'[File: '+f.name+']\n'+rd.result});addChip('📄 '+f.name);};rd.readAsText(f);}
  document.getElementById('attachmenu').style.display='none';};
 inp.click();}
function attachURL(){const u=prompt('Paste a URL:');if(!u)return;attachments.push({type:'text',text:'[URL] '+u});addChip('🔗 '+u);document.getElementById('attachmenu').style.display='none';}
function attachSnippet(){const s=prompt('Snippet text to add:');if(!s)return;attachments.push({type:'text',text:s});addChip('✂ snippet');document.getElementById('attachmenu').style.display='none';}
// ---- Agents Office task drill-down ---------------------------------------
function openFolder(enc){fetch(BASE+'/open-folder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:decodeURIComponent(enc)})}).then(r=>r.json()).then(d=>{if(!d.ok)alert(d.error||'Could not open folder');}).catch(()=>alert('Could not open folder'));}
async function showBotTasks(bot,status){
 let m=document.getElementById('btmodal');
 if(!m){m=document.createElement('div');m.id='btmodal';m.className='btmodal';m.onclick=e=>{if(e.target===m)m.remove();};document.body.appendChild(m);}
 const nm=bot.charAt(0).toUpperCase()+bot.slice(1);
 const lbl={done:'has done',pending:'has queued',processing:'is working on',failed:'failed'}[status]||status;
 m.innerHTML='<div class="btbox"><div class="bthead"><h3>'+nm+' — what '+lbl+'</h3><span class="x" onclick="document.getElementById(\'btmodal\').remove()">✕</span></div><div class="btlist" id="btlist"><div class="btitem">Loading…</div></div></div>';
 try{const d=await jfetch(BASE+'/bot-tasks?bot='+bot+'&status='+status+'&limit=30',0);
  const L=document.getElementById('btlist');
  if(!d.tasks||!d.tasks.length){L.innerHTML='<div class="btitem">No '+status+' tasks yet.</div>';return;}
  L.innerHTML=d.tasks.map((t,i)=>'<div class="btitem" style="animation-delay:'+(i*0.03)+'s"><span class="k">'+t.kind+'</span><span class="st '+t.status+'">'+t.status+'</span>'+(t.title?'<div class="ttl">🎬 '+t.title+'</div>':'')+(t.summary?'<div class="sum">'+t.summary+'</div>':'')+(t.error?'<div class="sum" style="color:#ef4444">⚠ '+t.error+'</div>':'')+(t.folder?'<div style="margin-top:6px"><button class="pbtn" onclick="openFolder(\''+encodeURIComponent(t.folder)+'\')">📂 open folder</button></div>':'')+(t.files&&t.files.length?'<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin-top:8px">'+t.files.filter(f=>/\.mp4$/i.test(f.name)).slice(0,6).map(f=>'<div><video controls preload="none" style="width:100%;border-radius:8px;background:#000" src="'+BASE+'/clips-media?path='+encodeURIComponent(f.path)+'"></video><span style="font-size:10px;color:#999;display:block;margin-top:2px">'+((f.title||f.name)+(f.score?' · score '+f.score:''))+'</span></div>').join('')+'</div>':'')+'<div class="at">#'+t.id+' · '+(t.at||'')+'</div><button class="pbtn" style="margin-top:7px" onclick="showTaskTimeline('+Number(t.id)+')">◷ VIEW EXECUTION TIMELINE</button></div>').join('');
 }catch(e){document.getElementById('btlist').innerHTML='<div class="btitem">Could not load tasks.</div>';}}
// ---- Natrix execution intelligence / per-task event timeline ------------
function taskTimelineEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function showTaskTimeline(taskId){
 let m=document.getElementById('btmodal');
 if(!m){m=document.createElement('div');m.id='btmodal';m.className='btmodal';m.onclick=e=>{if(e.target===m)m.remove();};document.body.appendChild(m);}
 m.innerHTML='<div class="btbox"><div class="bthead"><h3>NATRIX / EXECUTION TRACE · TASK #'+taskId+'</h3><span class="x" onclick="document.getElementById(\'btmodal\').remove()">✕</span></div><div class="btlist" id="bttimeline">Loading execution history…</div></div>';
 try{
  const d=await jfetch(BASE+'/task-timeline?task_id='+encodeURIComponent(taskId),0);
  if(!d.ok)throw new Error(d.error||'Timeline unavailable');
  const t=d.task||{},events=d.events||[],L=document.getElementById('bttimeline');if(!L)return;
  const status=taskTimelineEsc(t.status||'unknown');
  const result=t.result?'<div class="btitem"><b>FINAL RESULT</b><pre style="white-space:pre-wrap;overflow-wrap:anywhere;color:#aebdca;font-size:11px;margin:8px 0">'+taskTimelineEsc(typeof t.result==='string'?t.result:JSON.stringify(t.result,null,2))+'</pre></div>':'';
  L.innerHTML='<div class="btitem"><div class="k">'+taskTimelineEsc(t.bot)+' / '+taskTimelineEsc(t.kind)+'</div><span class="st '+status+'">'+status.toUpperCase()+'</span><div class="sum">Created '+taskTimelineEsc(t.created_at)+' · Updated '+taskTimelineEsc(t.updated_at)+' · Attempts '+taskTimelineEsc(t.attempts||0)+'</div>'+(t.error?'<div class="sum" style="color:#ef7777">LAST ERROR: '+taskTimelineEsc(t.error)+'</div>':'')+'</div>'
   +'<div class="btitem"><b>EXECUTION TIMELINE</b><div style="margin-top:12px;display:grid;gap:10px">'+events.map((e,i)=>'<div style="display:grid;grid-template-columns:14px 1fr;gap:9px"><div style="width:9px;height:9px;border-radius:50%;background:'+(e.to_status==='failed'?'#ef7777':e.to_status==='done'?'#57d6a0':e.to_status==='processing'?'#f4c46b':'#63b9e8')+';margin-top:4px;box-shadow:0 0 9px currentColor"></div><div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b>'+taskTimelineEsc(e.event)+'</b><span class="at">'+taskTimelineEsc(e.ts)+'</span></div><div class="sum">'+taskTimelineEsc(e.actor||'system')+(e.from_status?' · '+taskTimelineEsc(e.from_status)+' → ':'')+(e.to_status?taskTimelineEsc(e.to_status):'')+'</div>'+(e.detail?'<div class="sum" style="margin-top:3px;white-space:pre-wrap">'+taskTimelineEsc(e.detail)+'</div>':'')+'</div></div>').join('')+'</div></div>'+result+'<div class="btitem"><button class="pbtn" onclick="showTaskTimeline('+Number(taskId)+')">↻ REFRESH TIMELINE</button></div>';
 }catch(e){const L=document.getElementById('bttimeline');if(L)L.innerHTML='<div class="btitem" style="color:#ef7777">Could not load timeline: '+taskTimelineEsc(e.message)+'</div>';}
}
// ---- Live session activity (synced from Hermes) --------------------------
async function loadLiveSession(){const el=document.getElementById('livesession');if(!el)return;try{const d=await jfetch(BASE+'/session-activity',0);
 const ss=(d.sessions||[]).filter(x=>x.messages&&x.messages.length);
 if(!ss.length){el.innerHTML='';return;}
 const x=ss[0];const last=x.messages[x.messages.length-1];
 const who=last.role==='user'?'You':'Natrix';
 el.innerHTML='<div class="livesec"><div class="lh"><span class="ld"></span>LIVE NOW \u00B7 '+(x.source==='dashboard'?'\u{1F4CA} dashboard':'\u{1F5A5} hermes')+'<span class="lthink" onclick="showSessionStream(\''+x.id+'\')">\u{1F9E0} thoughts</span></div><div class="lt" onclick="resumeConv(\''+x.id+'\')">'+(x.title||'Untitled')+'</div><div class="lm"><b>'+who+':</b> '+(last.content||'').replace(/</g,'&lt;').slice(0,140)+'</div></div>';
}catch(e){}}
loadLiveSession();setInterval(loadLiveSession,5000);
// ---- Live thought/tool stream of a Hermes session ------------------------
let ssTimer=null,ssId=null;
const TOOL_IC={search_files:'\u{1F50D}',read_file:'\u{1F4C4}',execute_code:'\u26A1',terminal:'\u{1F4BB}',write_file:'\u{1F4DD}',patch:'\u{1FA79}',web_search:'\u{1F310}',web_extract:'\u{1F310}',browser_exec:'\u{1F5A5}',skill_view:'\u{1F9E0}',vision_analyze:'\u{1F441}',delegate_task:'\u{1F916}'};
function fmtTs(ts){if(!ts)return'';try{const d=new Date(typeof ts==='number'?ts*1000:ts);return d.toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});}catch(e){return'';}}
async function showSessionStream(id){
 ssId=id;let m=document.getElementById('ssmodal');
 if(!m){m=document.createElement('div');m.id='ssmodal';m.className='ssmodal';m.onclick=e=>{if(e.target===m)closeStream();};document.body.appendChild(m);}
 m.innerHTML='<div class="ssbox"><div class="sshead"><span class="ld"></span><h3 id="sstitle">Live thoughts</h3><span class="x" onclick="closeStream()">\u2715</span></div><div class="sslist" id="sslist">Loading\u2026</div></div>';
 await refreshStream();if(ssTimer)clearInterval(ssTimer);ssTimer=setInterval(refreshStream,2000);}
function closeStream(){if(ssTimer)clearInterval(ssTimer);ssTimer=null;ssId=null;const m=document.getElementById('ssmodal');if(m)m.remove();}
async function refreshStream(){
 if(!ssId)return;
 try{const d=await jfetch(BASE+'/session-stream?session_id='+encodeURIComponent(ssId)+'&limit=60',0);
  const L=document.getElementById('sslist');if(!L)return;
  const items=d.items||[];
  if(!items.length){L.innerHTML='<div class="ssitem result">No activity yet.</div>';return;}
  const esc=t=>(t||'').replace(/</g,'&lt;').replace(/\n/g,' ');
  L.innerHTML=items.map((it,i)=>{
   const tm='<span class="tm">'+fmtTs(it.ts)+'</span>';
   if(it.kind==='thought')return '<div class="ssitem thought" style="animation-delay:'+(i*0.015)+'s">\u{1F4AD} '+esc(it.text)+tm+'</div>';
   if(it.kind==='tool')return '<div class="ssitem tool">'+(TOOL_IC[it.tool]||'\u{1F527}')+' <span class="tn">'+it.tool+'</span> <span class="ar">'+esc(it.args).slice(0,110)+'</span>'+tm+'</div>';
   if(it.kind==='result')return '<div class="ssitem result">\u21B3 '+(it.tool?it.tool+': ':'')+esc(it.text).slice(0,150)+tm+'</div>';
   if(it.kind==='say')return '<div class="ssitem say">\u{1F5E3} '+esc(it.text)+tm+'</div>';
   if(it.kind==='user')return '<div class="ssitem user">\u{1F464} '+esc(it.text)+tm+'</div>';
   return '';}).join('');
  L.scrollTop=L.scrollHeight;
 }catch(e){}}
// ---- chat window routing (inline dock removed; chat lives in a floating window) ----
function sendToChat(data){openWin('ed');const w=document.getElementById('fwin-ed');const f=w&&w.querySelector('iframe');if(!f)return;
 const send=()=>{try{f.contentWindow.postMessage(data,'*');}catch(e){}};
 try{if(f.contentDocument&&f.contentDocument.readyState==='complete')send();else f.addEventListener('load',send,{once:true});}
 catch(e){f.addEventListener('load',send,{once:true});}}
function dockNewConv(){sendToChat({type:'natrix-new'});}
// ---- draggable Natrix dock ---------------------------------------------------
function dockEl(){return document.getElementById('ed-dock');}
function dockMin(){const d=dockEl();d.classList.remove('maximized','fullscreen');d.classList.toggle('minimized');}
function dockMax(){const d=dockEl();d.classList.remove('minimized','fullscreen');d.classList.toggle('maximized');if(window.tBrain)setTimeout(()=>tBrain.resize&&tBrain.resize(),80);}
function dockFull(){const d=dockEl();d.classList.remove('minimized','maximized');d.classList.toggle('fullscreen');}
function dockClose(){const d=dockEl();d.style.display='none';document.getElementById('dock-reopen').style.display='block';}
function dockOpen(){const d=dockEl();d.style.display='flex';d.classList.remove('minimized');document.getElementById('dock-reopen').style.display='none';}
(function initDockDrag(){
 const bar=document.getElementById('ed-dock-bar'),d=dockEl();if(!bar||!d)return;
 let sx,sy,ox,oy,drag=false;
 bar.addEventListener('pointerdown',e=>{
  if(e.target.closest('button'))return;
  if(d.classList.contains('maximized')||d.classList.contains('fullscreen'))return;
  drag=true;d.classList.add('dragging');bar.setPointerCapture(e.pointerId);
  const r=d.getBoundingClientRect();sx=e.clientX;sy=e.clientY;ox=r.left;oy=r.top;
  d.style.bottom='auto';d.style.right='auto';e.preventDefault();});
 bar.addEventListener('pointermove',e=>{
  if(!drag)return;
  const parent=d.offsetParent.getBoundingClientRect();
  let nx=ox+(e.clientX-sx)-parent.left, ny=oy+(e.clientY-sy)-parent.top;
  nx=Math.max(0,Math.min(nx,parent.width-d.offsetWidth));
  ny=Math.max(0,Math.min(ny,parent.height-d.offsetHeight));
  d.style.left=nx+'px';d.style.top=ny+'px';});
 const end=e=>{if(drag){drag=false;d.classList.remove('dragging');}};
 bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);
})();
// ---- floating app windows (brain / barehands / analytics / bots) ---------
let winZ=120,winCount=0;
// ---- Clips Kitty panel (:8765 is a headless FastAPI engine — it ships no UI,
// so this panel is its surface: real videos, real job state, real clips.) ----
const CK='/ck?path=';  // same-origin proxy to the :8765 engine (see server.py)
function ckCss(){if(document.getElementById('ck-style'))return;
 const st=document.createElement('style');st.id='ck-style';
 st.textContent=[
  '.ck{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;font-size:12px;color:#cfd6e0}',
  '.ck-bar{display:flex;align-items:center;gap:8px}',
  '.ck-src{font:11px monospace;color:#7dd3fc;background:#0d1420;padding:2px 6px;border-radius:4px}',
  '.ck-sum{color:#8b95a5;font-size:11px}','.ck-bar .sp{flex:1}',
  '.ck-btn{background:#16202c;border:1px solid #2b3442;color:#cfd6e0;border-radius:5px;padding:3px 9px;cursor:pointer;font-size:11px}',
  '.ck-btn:hover{background:#1d2a38}',
  '.ck-cols{display:flex;gap:8px;flex:1;min-height:0}',
  '.ck-vids{flex:1.2;overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding-right:4px}',
  '.ck-clips{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px}',
  '.ck-vid{background:#12161d;border:1px solid #232b36;border-left:2px solid #3a4757;border-radius:6px;padding:7px 9px;cursor:pointer}',
  '.ck-vid:hover{background:#171d26;border-left-color:#7dd3fc}',
  '.ck-vid.bad{border-left-color:#7a2f2f}',
  '.ck-vt{font-weight:600;color:#e6ecf4;line-height:1.25;margin-bottom:4px}',
  '.ck-vm{display:flex;gap:7px;align-items:center;color:#8b95a5;font-size:10.5px}',
  '.ck-vc{color:#6f7a8a;font-size:10.5px;margin-top:2px}',
  '.ck-nc{margin-left:auto;color:#a9b4c4}',
  '.ck-st{padding:1px 6px;border-radius:3px;background:#1b2430}',
  '.ck-st.done{color:#5fd0a0}.ck-st.failed{color:#e57373}.ck-st.transcribed{color:#7dd3fc}',
  '.ck-st.analyzed{color:#c5a2ff}.ck-st.processing{color:#ffd479}',
  '.ck-clip{background:#12161d;border:1px solid #232b36;border-radius:6px;padding:7px 9px}',
  '.ck-clip:hover{border-color:#3b4656}',
  '.ck-empty{color:#6f7a8a;padding:14px;text-align:center;font-style:italic}',
  '.ck-kv{display:flex;justify-content:space-between;color:#8b95a5;font-size:10.5px;margin-top:3px}'
 ].join('\n');document.head.appendChild(st);}
function ckEsc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function ckDur(s){s=+s||0;if(!s)return'—';var m=Math.floor(s/60),ss=Math.round(s%60);return m+':'+String(ss).padStart(2,'0');}
async function ckRefresh(){
 ckCss();
 var vids=document.getElementById('ck-vids'),sum=document.getElementById('ck-sum'),clips=document.getElementById('ck-clips');
 if(!vids)return;
 vids.innerHTML='Loading\u2026';
 var vs=[],js=[];
 try{var r=await Promise.all([fetch(CK+'videos').then(function(x){return x.json();}).catch(function(){return[];}),
                            fetch(CK+'jobs').then(function(x){return x.json();}).catch(function(){return[];})]);
      vs=r[0];js=r[1];}catch(e){vs=[];js=[];}
 if(!Array.isArray(vs)||!vs.length){vids.innerHTML='<div class="ck-empty">Clips Kitty unreachable \u2014 is :8765 up?</div>';return;}
 var clipsN=vs.reduce(function(a,v){return a+(+v.clip_count||0);},0);
 var done=(js||[]).filter(function(j){return j.status==='done';}).length;
 var failed=(js||[]).filter(function(j){return j.status==='failed';}).length;
 if(sum)sum.textContent=vs.length+' videos \u00b7 '+clipsN+' clips \u00b7 '+done+' done / '+failed+' failed jobs';
 vids.innerHTML=vs.map(function(v){
   var c=+v.clip_count||0;
   return '<div class="ck-vid'+(v.status==='failed'?' bad':'')+'" onclick="ckVideo(\''+ckEsc(v.video_id)+'\')">'
    +'<div class="ck-vt">'+ckEsc(v.title||v.video_id)+'</div>'
    +'<div class="ck-vm"><span class="ck-st '+ckEsc(v.status)+'">'+ckEsc(v.status)+'</span>'
    +'<span>'+ckDur(v.duration)+'</span><span class="ck-nc">'+c+' clips</span></div>'
    +(v.creator_name||v.channel_name?'<div class="ck-vc">'+ckEsc(v.creator_name||v.channel_name)+'</div>':'')
    +'</div>';}).join('');
 if(clips)clips.innerHTML='<div class="ck-empty">Select a video on the left.</div>';
}
async function ckVideo(id){
 var clips=document.getElementById('ck-clips');if(!clips)return;
 clips.innerHTML='Loading\u2026';
 var cs=[];try{cs=await fetch(CK+'videos/'+encodeURIComponent(id)+'/clips').then(function(x){return x.json();}).catch(function(){return[];});}catch(e){cs=[];}
 if(!Array.isArray(cs)||!cs.length){clips.innerHTML='<div class="ck-empty">No clips rendered for this video yet.</div>';return;}
 clips.innerHTML=cs.map(function(c){
   var t=c.title||c.hook||c.name||c.description||('clip '+c.id);
   var bits=[];
   if(c.score!=null)bits.push('<span>score '+ckEsc(c.score)+'</span>');
   if(c.status)bits.push('<span class="ck-st '+ckEsc(c.status)+'">'+ckEsc(c.status)+'</span>');
   if(c.duration!=null)bits.push('<span>'+ckDur(c.duration)+'</span>');
   if(c.start!=null&&c.end!=null)bits.push('<span>'+ckDur(c.start)+' \u2192 '+ckDur(c.end)+'</span>');
   return '<div class="ck-clip"><div class="ck-vt">'+ckEsc(t)+'</div>'
    +'<div class="ck-vm">'+bits.join('')+'<span class="ck-nc">#'+ckEsc(c.id)+'</span></div></div>';}).join('');
}
function loadClipsKitty(){ckCss();ckRefresh();}

/* ---- Clips review & upload dock (?dock=clips) -----------------------------
 * Every rendered clip across videos: WATCH FIRST (modal player) then UPLOAD
 * (engine publish), or tick AUTO and let a slow interval do it for you.
 * Uploads go through the same-origin POST proxy /ckx (CORS-free). */
var CKR={vids:[],clips:[],auto:{},uploaded:{},timer:null};
function ckrAutoLoad(){try{CKR.auto=JSON.parse(localStorage.getItem('ckauto.v1')||'{}');}catch(e){CKR.auto={};}}
function ckrAutoSave(){try{localStorage.setItem('ckauto.v1',JSON.stringify(CKR.auto));}catch(e){}}


async function ckrLoad(){
  ckrAutoLoad();
  var host=document.getElementById('ckr-list');if(!host)return;
  host.innerHTML='<div class="ck-empty">Loading clips…</div>';
  var vs=[];try{vs=await fetch(CK+'videos').then(r=>r.json()).catch(()=>[]);}catch(e){vs=[];}
  CKR.vids=vs||[];
  var all=[];
  for(var i=0;i<CKR.vids.length;i++){
    var v=CKR.vids[i];
    var cs=[];try{cs=await fetch(CK+'videos/'+encodeURIComponent(v.video_id)+'/clips').then(r=>r.json()).catch(()=>[]);}catch(e){cs=[];}
    (cs||[]).forEach(function(c){c._vid=v.video_id;c._vtitle=v.title||v.video_id;all.push(c);});
  }
  CKR.clips=all;
    ckrRender(host);
    ckrJobs();
    if(CKR.timer)clearInterval(CKR.timer);
    CKR.timer=setInterval(ckrTick,8000);   // live: clips + queue status refresh
    setInterval(ckrAutoTick,25000);        // slow: auto-uploads
  }
function ckrRender(host){
  if(!host)host=document.getElementById('ckr-list');
  if(!host)return;
  var sum=document.getElementById('ckr-sum');
  if(sum)sum.textContent=CKR.clips.length+' rendered · '+Object.keys(CKR.auto).filter(k=>CKR.auto[k]).length+' auto';
  if(!CKR.clips.length){host.innerHTML='<div class="ck-empty">No clips rendered yet — jobs must finish rendering before they can be watched or uploaded.</div>';return;}
  host.innerHTML=CKR.clips.map(function(c){
    var t=ckEsc(c.title||c.hook||('clip '+c.id));
    // identity from the rendered file's own range (clip_00000-00028.mp4)
    var m=/clip_(\d+)-(\d+)/.exec(String(c.path||''))||[];
    function mmss(s){s=+s||0;return Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');}
    var range=m.length?(mmss(m[1])+'-'+mmss(m[2])):'';
    var bits=[];
    if(m.length)bits.push('<b style="color:#7dd3fc">'+range+'</b>');
    if(c.score!=null)bits.push('score '+ckEsc(c.score));
    if(c.status)bits.push('<span class="ck-st '+ckEsc(c.status)+'">'+ckEsc(c.status)+'</span>');
    var up=CKR.uploaded[c.id]?'<span class="ck-st done">sent ✓</span>':'';
    var auto=CKR.auto[c.id]?' checked':'';
    return '<div class="ck-clip"><div style="display:flex;gap:8px;align-items:flex-start">'
      +'<video muted preload="metadata" style="width:84px;height:150px;object-fit:cover;border-radius:6px;background:#000;flex:none" src="'+CK+'media/'+encodeURIComponent(c.id)+'#t=1"></video>'
      +'<div style="flex:1;min-width:0"><div class="ck-vt">'+t+'</div>'
      +'<div class="ck-vm">'+bits.join('')+up+'<span class="ck-nc">'+ckEsc(c._vtitle.slice(0,34))+'</span></div>'
      +'<div class="ck-vm"><button class="ck-btn" onclick="ckrWatch('+ckEsc(c.id)+')">▶ watch</button>'
      +'<button class="ck-btn" onclick="ckrUpload('+ckEsc(c.id)+')">⬆ upload</button>'
      +'<label style="margin-left:auto;display:flex;gap:4px;align-items:center;color:#8b95a5">auto<input type="checkbox" data-ckr="'+ckEsc(c.id)+'"'+auto+' onchange="ckrToggleAuto(this)"></label></div></div>'
      +'</div></div>';
  }).join('');
}
function ckrToggleAuto(el){var id=el.getAttribute('data-ckr');CKR.auto[id]=el.checked?1:0;ckrAutoSave();ckrRender();}
/* ---- live activity: queue status + per-job log ("see everything") -------- */
CKR.prog={};
/* Stage weights kept IDENTICAL to the engine's server/jobs.py _STAGES and the
 * Electron UI's jobProgress.ts, so this dock shows the same percentage. */
var CKR_STAGES={download:[0,0.15,'Downloading video'],downloaded:[0.15,0,'Downloaded'],
  transcribe:[0.15,0.25,'Transcribing speech'],signals:[0.40,0.05,'Analyzing audio & visuals'],
  analyze:[0.45,0.20,'Finding the best moments'],ranking:[0.65,0.05,'Ranking the best moments'],
  understand:[0.65,0.05,'Understanding the moments'],reactions:[0.70,0.08,'Scoring on-screen reactions'],
  edit:[0.70,0.08,'Suggesting edits'],render:[0.78,0.22,'Rendering clips']};
function ckrFold(d){
  var st=CKR_STAGES[d.stage];if(!st)return null;
  var within=0.5;
  if(typeof d.fraction==='number')within=d.fraction;
  else if(d.current&&d.total)within=Math.max(0,(d.current-1)/d.total);
  else if(d.clip&&d.total)within=Math.max(0,(d.clip-1)/d.total);
  var f=Math.min(0.99,st[0]+st[1]*Math.min(1,Math.max(0,within)));
  var label=(d.stage==='render'&&d.clip&&d.total)?('Rendering clip '+d.clip+'/'+d.total):st[2];
  return {fraction:Math.round(f*100),label:label,stage:d.stage};
}
function ckrWs(){
  try{
    var w=new WebSocket('ws://127.0.0.1:8765/ws');
    w.onmessage=function(e){
      try{
        var d=JSON.parse(e.data);
        if(d&&d.type==='progress'&&d.job_id!=null){
          var p=ckrFold(d);
          if(p){
            var prev=CKR.prog[d.job_id];
            if(prev&&prev.fraction>p.fraction) p.fraction=prev.fraction; // never backwards
            CKR.prog[d.job_id]=p; ckrPaintBars();
          }
        }
      }catch(_){}
    };
    w.onclose=function(){setTimeout(ckrWs,4000);};
  }catch(e){}
}
function ckrPaintBars(){
  var rows=document.querySelectorAll('#ckr-jobs .ckr-job');
  rows.forEach(function(r){
    var id=r.getAttribute('data-job');var p=CKR.prog[id];
    var slot=r.querySelector('.ckr-slot');
    if(!slot)return;
    if(!p){return;}
    slot.style.width=p.fraction+'%';
    var lab=r.querySelector('.ckr-plabel');
    if(lab&&p.label)lab.textContent=p.label+' · '+p.fraction+'%';
  });
}
async function ckrJobs(){
  var host=document.getElementById('ckr-jobs');if(!host)return;
  var js=[];try{js=await fetch(CK+'jobs').then(r=>r.json()).catch(()=>[]);}catch(e){js=[];}
  js=(js||[]).slice().sort((a,b)=>b.id-a.id);
  CKR.jrunning=js.filter(j=>j.status==='running'||j.status==='processing').length;
  var sum=document.getElementById('ckr-jsum');
  if(sum)sum.textContent=js.length?js.filter(j=>j.status==='processing'||j.status==='queued').length+' active · '+js.length+' total':'';
  host.innerHTML=js.length?js.map(function(j){
    var st=j.status||'queued';
    var label=(j.video_id||(JSON.parse(safeParse(j.payload))||{}).url||j.type).toString();
    var p=CKR.prog[j.id];
    var pct=p?p.fraction:(st==='done'?100:0);
    var col=st==='failed'?'#ef4444':(st==='done'?'#34d399':'#7dd3fc');
    var bar='<div style="height:3px;background:#16202e;border-radius:2px;margin:3px 0 1px"><div class="ckr-slot" style="height:100%;width:'+pct+'%;background:'+col+';border-radius:2px;transition:width .4s"></div></div>'
      +'<div class="ckr-plabel" style="font-size:9.5px;color:#7c8ea3">'+(p&&p.label?ckEsc(p.label)+' · '+pct+'%':(st==='done'?'complete':(st==='queued'?'waiting in queue':'')))+'</div>';
    return '<div class="ck-vm ckr-job" data-job="'+j.id+'" onclick="ckrLog('+j.id+')" style="cursor:pointer;padding:3px 0;border-bottom:1px solid #16202e">'
      +'<span class="ck-st '+ckEsc(st)+'">'+ckEsc(st)+'</span>'
      +'<b style="color:#dfe8f2;margin-left:6px">#'+j.id+'</b>'
      +'<span style="color:#8b95a5;margin-left:6px">'+ckEsc(String(label).slice(0,42))+'</span>'
      +(j.error?'<span style="color:#ef4444;margin-left:6px">'+ckEsc(String(j.error).slice(0,60))+'</span>':'')
      +'<span style="margin-left:auto;color:#5c6f84">'+ckEsc(j.updated_at||'')+'</span>'+bar+'</div>';
  }).join(''):'<div class="ck-empty">Queue empty — add a link or file above.</div>';
  }
function safeParse(s){try{return JSON.parse(s);}catch(e){return {};}}
async function ckrLog(id){
  var el=document.getElementById('ckr-log');if(!el)return;
  el.style.display='block';el.textContent='loading log…';
  try{
    var d=await fetch(CK+'jobs/'+encodeURIComponent(id)+'/log').then(r=>r.json());
    var lines=String((d&&d.log)||'(no log yet)').split('\n');
    var btn='<button class="ck-btn" style="float:right" onclick="ckrRetry('+id+')">↻ retry this job</button>';
    el.innerHTML=btn+ckEsc(lines.slice(-60).join('\n'));
    el.scrollTop=el.scrollHeight;
  }catch(e){el.textContent='log unavailable: '+e.message;}
}
async function ckrRetry(id){
  var el=document.getElementById('ckr-log');
  try{
    var r=await fetch('/ckx?path=jobs/'+encodeURIComponent(id)+'/retry',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    var t=await r.text();
    if(el)el.textContent=(r.ok?'retry accepted ('+r.status+'):\n':'retry failed ('+r.status+'):\n')+t.slice(0,500);
    ckrJobs();
  }catch(e){if(el)el.textContent='retry error: '+e.message;}
}
function ckrTick(){ckrLoad();ckrJobs();}
/* The engine's queue is PAUSED by default on purpose: staged videos wait for
 * a human to press Start. Two explicit controls — no stateful toggle to
 * desync from the engine's real flag. */
async function ckrQueue(start){
  try{
    var r=await fetch('/ckx?path=queue/'+(start?'resume':'pause'),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!r.ok)alert('queue control failed: '+await r.text());
  }catch(e){alert('queue control error: '+e.message);}
  await ckrJobs();
}
async function ckrAddLink(){
  var url=(document.getElementById('ckr-url').value||'').trim();
  if(!url){alert('Paste a video link first.');return;}
  try{
    var r=await fetch('/ckx?path=jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:url})});
    var t=await r.text();
    alert(r.ok?'Job queued:\n'+t.slice(0,400):'Queue failed ('+r.status+'):\n'+t.slice(0,600));
    document.getElementById('ckr-url').value='';
  }catch(e){alert('Queue error: '+e.message);}
  ckrLoad();
}
async function ckrAddLocal(){
  var p=(document.getElementById('ckr-path').value||'').trim();
  if(!p){alert('Type the full path to the video file on this PC.');return;}
  try{
    var r=await fetch('/ckx?path=videos/local',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:p})});
    var t=await r.text();
    alert(r.ok?'Video added:\n'+t.slice(0,400):'Add failed ('+r.status+'):\n'+t.slice(0,600));
    document.getElementById('ckr-path').value='';
  }catch(e){alert('Add error: '+e.message);}
  ckrLoad();
}
async function ckrUpload(id){
  var c=CKR.clips.filter(x=>String(x.id)===String(id))[0];if(!c)return;
  var title=c.title||c.hook||('clip '+c.id);
  try{
    var r=await fetch('/ckx?path=clips/'+encodeURIComponent(c.id)+'/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title})});
    var txt=await r.text();
    CKR.uploaded[c.id]=r.ok;
    alert((r.ok?'Upload accepted:\n':'Upload failed ('+r.status+'):\n')+txt.slice(0,600));
  }catch(e){alert('Upload error: '+e.message);}
  ckrRender();
}
async function ckrAutoTick(){
  var due=CKR.clips.filter(c=>CKR.auto[c.id]&&!CKR.uploaded[c.id]);
  for(var i=0;i<due.length;i++){await ckrUpload(due[i].id);CKR.uploaded[due[i].id]=true;}
  ckrRender();
}
function ckrWatch(id){
  var old=document.getElementById('ckr-modal');if(old)old.remove();
  var m=document.createElement('div');m.id='ckr-modal';
  m.style.cssText='position:fixed;inset:0;z-index:4000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72)';
  m.innerHTML='<div style="background:#12161d;border:1px solid #2b3442;border-radius:12px;padding:12px;max-width:560px;width:92vw">'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="color:#e6ecf4">Preview before upload</b>'
    +'<button class="ck-btn" onclick="document.getElementById(\'ckr-modal\').remove()">✕ close</button></div>'
    +'<video controls autoplay style="width:100%;max-height:60vh;background:#000" src="'+CK+'media/'+encodeURIComponent(id)+'"></video></div>';
  m.addEventListener('click',function(e){if(e.target===m)m.remove();});
  document.body.appendChild(m);
}
function openWin(kind){
  const ex=document.getElementById('fwin-'+kind);if(ex){ex.style.zIndex=++winZ;return;}
  const w=document.createElement('div');w.className='fwin';w.id='fwin-'+kind;
  const off=(winCount++%5)*30;
  w.style.left=(110+off)+'px';w.style.top=(70+off)+'px';
  w.style.width=kind==='brain'?'460px':kind==='ed'?'480px':'660px';
  w.style.height=kind==='brain'?'560px':kind==='ed'?'580px':'500px';
  w.style.zIndex=++winZ;
  let title,body;
  if(kind==='brain'){title='{1F9E0} SECOND BRAIN';body='<div class="fwin-files" id="brainfiles">Loading vault...</div>';}
  else if(kind==='ed'){title='{1F916} NATRIX';body='<iframe src="'+BASE+'/app.html?dock=ed" style="flex:1;border:none"></iframe>';}
  else if(kind==='analytics'||kind==='bots'){title=kind==='analytics'?'{1F4CA} ANALYTICS':'{1F916} GideoNatrix Office';body='<iframe src="'+BASE+'/app.html?dock='+kind+'" style="flex:1;border:none"></iframe>';}
  else if(kind==='clips'){
      // launch the real Electron desktop app's renderer in a new window
      var appPath='file:///C:/Users/GideoNatrix/clips-studio-src/ui/out/renderer/index.html';
      try{window.open(appPath,'_blank','width=1000,height=700,scrollbars=yes');}catch(e){}
      // also try to launch the Electron process for true desktop experience
      try{require('child_process').execFile('cmd',['/c','start','','/min','electron','.',{cwd:'C:\\\\Users\\\\GideoNatrix\\\\clips-studio-src\\\\ui'}]);}catch(e){}
      return;
    }
  else{title='{1F590} BAREHANDS';body='<div class="fwin-url"><button onclick="window.open(\'http://127.0.0.1:4890/\',\'_blank\')">▷ Open board in new tab (best for camera)</button></div><iframe src="http://127.0.0.1:4890/" allow="camera; microphone"></iframe>';}
 w.innerHTML='<div class="fwin-bar"><span class="fwin-title">'+title+'</span><span class="fwin-btns"><button onclick="winMax(\''+kind+'\')" title="Maximize">\u25A1</button><button onclick="popOut(\''+kind+'\')" title="Pop out to its own window">\u2197</button><button onclick="closeWin(\''+kind+'\')" title="Close">\u2715</button></span></div><div class="fwin-body">'+body+'</div>';
 document.getElementById('winlayer').appendChild(w);
 makeWinDraggable(w);
 w.addEventListener('pointerdown',()=>{w.style.zIndex=++winZ;});
 if(kind==='brain')loadBrainFiles();
 if(kind==='clips')loadClipsKitty();
 if(kind==='bots')winMax(kind);}
function closeWin(kind){const w=document.getElementById('fwin-'+kind);if(w)w.remove();}
function winMax(kind){const w=document.getElementById('fwin-'+kind);if(!w)return;
 if(w.dataset.max==='1'){w.style.left=w.dataset.ol;w.style.top=w.dataset.ot;w.style.width=w.dataset.ow;w.style.height=w.dataset.oh;w.dataset.max='0';}
 else{w.dataset.ol=w.style.left;w.dataset.ot=w.style.top;w.dataset.ow=w.style.width;w.dataset.oh=w.style.height;
  w.style.left='10px';w.style.top='10px';w.style.width='calc(100vw - 20px)';w.style.height='calc(100vh - 90px)';w.dataset.max='1';}}
function makeWinDraggable(w){const bar=w.querySelector('.fwin-bar');let sx,sy,ox,oy,drag=false;
 bar.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;if(w.dataset.max==='1')return;
  drag=true;bar.setPointerCapture(e.pointerId);const r=w.getBoundingClientRect();sx=e.clientX;sy=e.clientY;ox=r.left;oy=r.top;e.preventDefault();});
 bar.addEventListener('pointermove',e=>{if(!drag)return;w.style.left=Math.max(0,ox+(e.clientX-sx))+'px';w.style.top=Math.max(0,oy+(e.clientY-sy))+'px';});
 const end=()=>{drag=false;};bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);}
async function loadBrainFiles(){const el=document.getElementById('brainfiles');if(!el)return;
 try{const r=await fetch(BASE+'/brain-files');const d=await r.json();
  let h='';(d||[]).forEach(orb=>{h+='<div class="fdir">\u{1F4C1} '+orb.name+' <span style="color:#888;font-size:10px">('+(orb.files||[]).length+')</span></div>';
   (orb.files||[]).forEach(f=>{h+='<div class="fnote" onclick="openBrainNote(this)" data-title="'+f.title.replace(/"/g,'&quot;')+'" data-root="'+f.root+'" data-rel="'+f.rel.replace(/"/g,'&quot;')+'">\u{1F4C4} '+f.title+'</div>';});});
  el.innerHTML=h||'No notes found.';
 }catch(e){el.innerHTML='Could not load brain files.';}}
function brainReaderHost(){const fw=document.getElementById('fwin-brain');if(fw)return fw.querySelector('.fwin-body');
 return document.getElementById('dockholder')||document.getElementById('brainfiles').parentElement;}
async function openBrainNote(elm){const host=brainReaderHost();if(!host)return;
 const title=elm.getAttribute('data-title'),root=elm.getAttribute('data-root'),rel=elm.getAttribute('data-rel');
 host.innerHTML='<div class="fwin-url"><button onclick="loadBrainFilesRestore()">\u2190 Back</button><span style="color:#f0f0f0;font-size:12px;align-self:center">'+title+'</span></div><div class="fwin-reader">Loading\u2026</div>';
 try{const r=await fetch(BASE+'/files?root='+encodeURIComponent(root)+'&rel='+encodeURIComponent(rel));const d=await r.json();
  host.querySelector('.fwin-reader').textContent=d.content||d.error||'(empty)';}catch(e){host.querySelector('.fwin-reader').textContent='Could not open file.';}}
function loadBrainFilesRestore(){const host=brainReaderHost();if(!host)return;host.innerHTML='<div class="fwin-files" id="brainfiles" style="flex:1">Loading\u2026</div>';loadBrainFiles();}
// ---- pop out to a standalone OS window (multi-monitor) -------------------
function popOut(kind){
 let url=BASE+'/app.html?dock='+kind;
 const w=window.open(url,'_blank','width=900,height=720,menubar=no,toolbar=no');
 // close the in-dashboard copy so it isn't duplicated
 if(kind==='ed'&&DOCK_MODE==='ed')dockClose();else closeWin(kind);}
// ---- dock mode: this page IS a single popped-out dock --------------------
const DOCK_MODE=new URLSearchParams(location.search).get('dock');
if(DOCK_MODE)bootDockMode();
window.addEventListener('message',e=>{const d=e.data;if(!d||DOCK_MODE!=='ed')return;
 if(d.type==='natrix-new')newConversation();else if(d.type==='natrix-resume'&&d.id)resumeConv(d.id);});
function mountOfficeWhenReady(scene,bots){if(window.StarnetOffice){window.StarnetOffice.mount(scene,bots||[]);return;}setTimeout(function(){mountOfficeWhenReady(scene,bots);},150);}
function bootDockMode(){
 document.body.classList.add('dockmode');
 document.title=(DOCK_MODE==='bots'?'GideoNatrix Office':'Natrix \u00B7 '+DOCK_MODE);
 if(DOCK_MODE==='ed'){
  const d=document.getElementById('ed-dock');document.body.appendChild(d);
  d.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;resize:none;border-radius:0;';
  d.classList.remove('minimized','maximized','fullscreen');
  const body=d.querySelector('.ed-dock-body');body.style.flex='1';
  const cl=document.getElementById('chatlog');cl.style.maxHeight='none';cl.style.flex='1';
 } else if(DOCK_MODE==='analytics'){
  const view=document.getElementById('view-analytics');document.body.appendChild(view);
  view.classList.add('on');view.style.cssText='position:fixed;inset:12px;display:flex;flex-direction:column;padding:16px;overflow:auto';
  loadAnalytics();
 } else if(DOCK_MODE==='bots'){
  const holder=document.createElement('div');holder.id='dockholder';
  holder.style.cssText='position:fixed;inset:0;display:flex;flex-direction:column;background:#05060a;overflow:hidden';
  document.body.appendChild(holder);
  const st=document.createElement('style');
  st.textContent=[
    '#starnet-scene{flex:1;min-width:0;min-height:0;display:flex}',
    '#dockholder .sn-panel{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) min(400px,34vw);grid-template-rows:auto auto auto minmax(0,1fr) auto;overflow:hidden}',
    '#dockholder .sn-head{grid-column:1/3;grid-row:1}',
    '#dockholder .sn-canvaswrap{grid-column:1;grid-row:2/6;display:grid;grid-template-rows:minmax(0,1fr);padding:12px;min-height:0}',
    '#dockholder .sn-canvas{width:100%;height:100%;min-height:0}',
    '#dockholder .sn-crew{grid-column:2;grid-row:2;flex-wrap:wrap;gap:6px;padding:8px 12px}',
    '#dockholder .sn-chip{padding:3px 8px;font-size:11px}',
    '#dockholder .sn-tools{grid-column:2;grid-row:3}',
    '#dockholder .sn-grid{grid-column:2;grid-row:4;max-height:none;min-height:0;overflow-y:auto;grid-template-columns:repeat(auto-fill,minmax(100px,1fr))}',
    '#dockholder .sn-grid::-webkit-scrollbar{width:10px}',
    '#dockholder .sn-grid::-webkit-scrollbar-thumb{background:#2a323d;border-radius:6px}',
    '#dockholder .sn-grid::-webkit-scrollbar-track{background:#0c1014}',
    '#dockholder .sn-hint{grid-column:2;grid-row:5}'
  ].join('\n');
  document.head.appendChild(st);
  const tabs=document.createElement('div');tabs.id='dock-memory-tabs';
  tabs.style.cssText='height:48px;flex:0 0 48px;display:flex;align-items:center;gap:8px;padding:7px 14px;background:#090c12;border-bottom:1px solid rgba(240,98,146,.28);z-index:10';
  tabs.innerHTML='<span style="font:700 10px Orbitron,sans-serif;letter-spacing:1.5px;color:#ff8cdb;margin-right:10px">GIDEONATRIX OFFICE</span><button id="dock-office-tab" onclick="showDockOfficeRoom()" style="border:1px solid rgba(125,211,252,.45);background:rgba(125,211,252,.12);color:#b9eaff;border-radius:9px;padding:7px 12px;font:700 10px Inter,sans-serif;letter-spacing:.8px;cursor:pointer">◈ 3D OFFICE</button><button id="dock-memory-tab" onclick="showDockMemoryRoom()" style="border:1px solid rgba(240,98,146,.3);background:rgba(240,98,146,.08);color:#ff9bdc;border-radius:9px;padding:7px 12px;font:700 10px Inter,sans-serif;letter-spacing:.8px;cursor:pointer">🧠 MEMORY ROOM</button><span style="margin-left:auto;color:#71869d;font:10px Inter,sans-serif">LOCAL KNOWLEDGE BASE</span>';
  const content=document.createElement('div');content.id='dock-content';content.style.cssText='flex:1;min-height:0;display:flex;overflow:hidden';
  const scene=document.createElement('div');scene.id='starnet-scene';
  content.appendChild(scene);
  const memoryView=document.getElementById('view-bots');
  memoryView.classList.add('on');
  memoryView.style.cssText='display:none;flex:1;min-height:0;overflow:hidden';
  const memoryOffice=memoryView.querySelector('#office');
  memoryOffice.innerHTML='<div id="memory-room"></div>';
  content.appendChild(memoryView);
  holder.appendChild(tabs);holder.appendChild(content);
  fetch(BASE+'/bots').then(r=>r.json()).then(d=>mountOfficeWhenReady(scene,(d&&d.bots)||[])).catch(function(){mountOfficeWhenReady(scene,[]);});
 } else if(DOCK_MODE==='clips'){
  const holder=document.createElement('div');holder.id='dockholder';
  holder.style.cssText='position:fixed;inset:0;display:flex;flex-direction:column;background:#05060a;overflow:hidden';
  document.body.appendChild(holder);
  holder.innerHTML='<div class="ck" style="flex:1;min-height:0;padding:14px">'
    +'<div class="ck-bar"><span class="ck-src">:8765 · review & upload</span><span class="ck-sum" id="ckr-sum"></span>'
    +'<span class="sp"></span>'
    +'<input id="ckr-url" placeholder="paste a video link…" style="background:#0d1420;border:1px solid #2b3442;color:#e6ecf4;border-radius:5px;padding:3px 8px;font-size:11px;width:180px">'
    +'<button class="ck-btn" onclick="ckrAddLink()">+ link</button>'
    +'<input id="ckr-path" placeholder="or local file path…" style="background:#0d1420;border:1px solid #2b3442;color:#e6ecf4;border-radius:5px;padding:3px 8px;font-size:11px;width:180px">'
    +'<button class="ck-btn" onclick="ckrAddLocal()">+ file</button>'
    +'<button class="ck-btn" id="ckr-start" onclick="ckrQueue(true)" style="border-color:#34d399;color:#34d399">▶ start</button>'
    +'<button class="ck-btn" id="ckr-pause" onclick="ckrQueue(false)" style="border-color:#f5c451;color:#f5c451">⏸ pause</button>'
    +'<button class="ck-btn" onclick="ckrLoad()">↻ refresh</button></div>'
    +'<div id="ckr-list" style="flex:1;min-height:0;overflow-y:auto;padding-right:4px"></div>'
    +'<div style="margin-top:10px;border-top:1px solid #22303f;padding-top:8px">'
    +'  <div class="ck-vm" style="margin-bottom:6px"><b style="color:#e6ecf4">ACTIVITY</b>'
    +'    <span class="ck-nc" id="ckr-jsum"></span>'
    +'    <span style="color:#5c6f84">· click a job for its live log</span></div>'
    +'  <div id="ckr-jobs" style="max-height:170px;overflow-y:auto"></div>'
    +'  <pre id="ckr-log" style="display:none;max-height:150px;overflow:auto;background:#0a0f16;border:1px solid #22303f;border-radius:6px;padding:8px;font:11px/1.5 monospace;color:#b9c9da;white-space:pre-wrap;margin-top:6px"></pre>'
    +'</div></div>';
  ckCss();ckrLoad();ckrWs();
 } else {
  const holder=document.createElement('div');holder.id='dockholder';
  holder.style.cssText='position:fixed;inset:0;display:flex;flex-direction:column;background:#0a0a0c';
  document.body.appendChild(holder);
  let inner;
  if(DOCK_MODE==='brain')inner='<div class="fwin-files" id="brainfiles" style="flex:1">Loading vault\u2026</div>';
  else inner='<iframe src="http://127.0.0.1:4890/" allow="camera; microphone" style="flex:1;border:none"></iframe>';
  holder.innerHTML=inner;
  if(DOCK_MODE==='brain')loadBrainFiles();
 }}
// ---- Revenue tracker -----------------------------------------------------
async function loadRevenue(){try{const d=await jfetch(BASE+'/revenue',0);
 const zar=d.zar_per_usd||0;const money=u=>'$'+(u||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
 document.getElementById('rev-cards').innerHTML=
  '<div class="rev-card hero"><div class="lbl">Total earned</div><div class="val">'+money(d.total_usd)+'</div><div class="sub">\u2248 R'+(d.total_zar||0).toLocaleString()+' @ R'+zar.toFixed(2)+'/$</div></div>'+
  '<div class="rev-card"><div class="lbl">This month</div><div class="val">'+money(d.this_month_usd)+'</div><div class="sub">'+(d.count||0)+' entries logged</div></div>'+
  '<div class="rev-card"><div class="lbl">Paid out</div><div class="val">'+money(d.paid_usd)+'</div><div class="sub">received</div></div>'+
  '<div class="rev-card"><div class="lbl">Pending</div><div class="val">'+money(d.pending_usd)+'</div><div class="sub">awaiting payout</div></div>';
 // platform bars
 const bp=d.by_platform||{};const mx=Math.max(1,...Object.values(bp));
 document.getElementById('rev-platforms').innerHTML=Object.keys(bp).map(k=>'<div class="rev-plat-row"><span class="nm">'+k+'</span><div class="bar"><i style="width:'+(bp[k]/mx*100)+'%"></i></div><span class="amt">'+money(bp[k])+'</span></div>').join('');
 // populate platform select
 const ps=document.getElementById('rev-plat');if(ps&&!ps.options.length)(d.platforms||[]).forEach(x=>{const o=document.createElement('option');o.value=x;o.textContent=x;ps.appendChild(o);});
 drawRevChart(d.series||[]);
 // entries
 document.getElementById('rev-entries').innerHTML=(d.entries||[]).length?(d.entries.map(e=>'<div class="rev-entry"><span class="pl">'+e.platform+'</span><span class="amt">'+money(e.amount_usd)+'</span><span class="dt">'+(e.date||'')+'</span><span class="nt">'+(e.note||e.source||'')+'</span><span class="st '+e.status+'">'+e.status+'</span><span class="del" onclick="delRevenue('+e.id+')">\u2715</span></div>').join('')):'<div class="perfbox">No earnings logged yet. Add your first payout above \u2014 YouTube AdSense, ContentRewards, TikTok, etc.</div>';
}catch(e){}}
function drawRevChart(series){const cv=document.getElementById('rev-chart');if(!cv)return;
 const dpr=Math.min(window.devicePixelRatio||1,2);const w=cv.clientWidth||600,h=120;cv.width=w*dpr;cv.height=h*dpr;
 const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 if(!series.length){ctx.fillStyle='#666';ctx.font='12px Inter';ctx.fillText('Log earnings to see your revenue trend',10,h/2);return;}
 const vals=series.map(s=>s.usd);const mx=Math.max(1,...vals);const bw=(w-20)/series.length;
 series.forEach((s,i)=>{const bh=(h-30)*(s.usd/mx);const x=10+i*bw,y=h-20-bh;
  const g=ctx.createLinearGradient(0,y,0,h-20);g.addColorStop(0,'#7dd3fc');g.addColorStop(1,'rgba(56,189,248,.3)');
  ctx.fillStyle=g;ctx.fillRect(x+2,y,bw-6,bh);
  ctx.fillStyle='#888';ctx.font='9px Inter';ctx.textAlign='center';ctx.fillText(s.month.slice(2),x+bw/2,h-6);});}
async function addRevenue(){const amt=document.getElementById('rev-amt').value;if(!amt){alert('Enter an amount');return;}
 const body={platform:document.getElementById('rev-plat').value,amount:amt,currency:document.getElementById('rev-cur').value,date:document.getElementById('rev-date').value,status:document.getElementById('rev-status').value,note:document.getElementById('rev-note').value};
 try{await fetch(BASE+'/revenue-add',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  document.getElementById('rev-amt').value='';document.getElementById('rev-note').value='';loadRevenue();}catch(e){}}
async function delRevenue(id){if(!confirm('Delete this entry?'))return;try{await fetch(BASE+'/revenue-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})});loadRevenue();}catch(e){}}
loadModels();loadVoices();
loadHistory();
tickNet();setInterval(tickNet,4000);
;
;
;
;
;

// Warm the complete StarNet Office while Hermes' dashboard is idle. Opening
// Office still uses its normal full renderer; its assets are already resident.
(function(){var warm=function(){try{if(window.StarnetOffice)window.StarnetOffice.preload();}catch(e){}};
 if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:1800});else setTimeout(warm,900);
})();
;

let oBrain=null,tBrain=null,manualUntil=0;
const SL={idle:'Idle',listening:'Listening',speaking:'Speaking',working:'Working'};
function setJarvisState(s,manual){if(oBrain)oBrain.setState(s);if(tBrain)tBrain.setState(s);if(window.edOrb)edOrb.setState(s);const os=document.getElementById('orb-state');if(os)os.textContent=s.toUpperCase();const ds=document.getElementById('dock-state');if(ds)ds.textContent=s.toUpperCase();try{fetch(BASE+'/ed-state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:s})});}catch(e){}
 if(manual)manualUntil=Date.now()+30000;
 const tl=document.getElementById('tstate-label');if(tl)tl.textContent=SL[s];}
window.oBrain=oBrain=makeBrain(document.getElementById('ograph'),{onReady:d=>{document.getElementById('ocount').textContent=d.notes+' notes · '+d.edges+' connections';
 const sel=document.getElementById('ocat');d.cats.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;sel.appendChild(o);});}});
window.tBrain=tBrain=makeBrain(document.getElementById('tbrain'),{onReady:d=>{const sel=document.getElementById('tcat');if(sel)d.cats.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;sel.appendChild(o);});}});
window.edOrb=makeOrb(document.getElementById('jarvis-orb'),{});
// ---- live side panels: clock, weather, system perf, currency ----
function tickClock(){const n=new Date();
 const ht=document.getElementById('holo-time');if(ht){const hh=String(n.getHours()).padStart(2,'0'),mm=String(n.getMinutes()).padStart(2,'0'),ss=String(n.getSeconds()).padStart(2,'0');ht.innerHTML=hh+':'+mm+':<span style="color:#facc15;text-shadow:0 0 12px rgba(250,204,21,.85),0 0 26px rgba(250,204,21,.4)">'+ss+'</span>';}
 const hd=document.getElementById('holo-date');if(hd)hd.textContent=n.toLocaleDateString('en-ZA',{weekday:'short',day:'numeric',month:'short',year:'numeric'});}
tickClock();setInterval(tickClock,1000);
async function loadWx(){try{const d=await jfetch(BASE+'/weather',60000);const w=document.getElementById('holo-wx');
 if(w&&d&&d.temp!==undefined)w.innerHTML='\u{1F321} '+Math.round(d.temp)+'\u00B0C \u00B7 '+(d.condition||'')+'<br><span style="opacity:.7">'+(d.city||'')+' \u00B7 feels '+Math.round(d.feels||d.temp)+'\u00B0</span>';
 else if(w)w.textContent='weather unavailable';}catch(e){}}
loadWx();setInterval(loadWx,300000);
async function loadPerf(){try{const d=await jfetch(BASE+'/system-perf',0);const el=document.getElementById('sysperf');if(!el)return;
 if(d.error){el.textContent='unavailable';return;}
 const row=(l,v)=>'<div class="perf-row"><span class="pl">'+l+'</span><div class="perf-bar"><i style="width:'+Math.min(100,v)+'%"></i></div><span class="pv">'+v+'%</span></div>';
 let h=row('CPU',d.cpu)+row('RAM',d.ram_percent)+row('DISK',d.disk_percent);
 if(d.gpu)h+=row('GPU',d.gpu.util);
 h+='<div style="font-size:10px;color:#666;margin-top:6px">'+d.ram_used_gb+'/'+d.ram_total_gb+' GB RAM'+(d.gpu?' \u00B7 '+d.gpu.mem_used+'/'+d.gpu.mem_total+' MB GPU':'')+'</div>';
 el.innerHTML=h;}catch(e){}}
loadPerf();setInterval(loadPerf,3000);
let curRate=null;
async function loadCur(){try{const d=await jfetch(BASE+'/currency',60000);if(d&&d.zar_per_usd){curRate=d.zar_per_usd;
 const cr=document.getElementById('cur-rate');if(cr)cr.textContent='$1 = R'+d.zar_per_usd.toFixed(2);calcCur();}}catch(e){}}
function calcCur(){if(!curRate)return;const amt=parseFloat(document.getElementById('cur-amt').value)||0;
 const dir=document.getElementById('cur-dir').value;const out=document.getElementById('cur-out');
 if(dir==='usd2zar')out.textContent='$'+amt.toFixed(2)+' = R'+(amt*curRate).toFixed(2);
 else out.textContent='R'+amt.toFixed(2)+' = $'+(amt/curRate).toFixed(2);}
document.getElementById('cur-amt').addEventListener('input',calcCur);
document.getElementById('cur-dir').addEventListener('change',calcCur);
loadCur();setInterval(loadCur,3600000);
// ---- orb <-> brain center swap -------------------------------------------
let centerMode='brain';
function toggleCenter(){
 centerMode=centerMode==='orb'?'brain':'orb';
 const ow=document.getElementById('orb-wrap'),bw=document.getElementById('brain-wrap'),btn=document.getElementById('orb-toggle');
 if(centerMode==='brain'){ow.style.display='none';bw.style.display='flex';btn.innerHTML='\u{1F52E} ORB';
  setTimeout(()=>{if(window.tBrain&&tBrain.resize)tBrain.resize();},60);}
 else{bw.style.display='none';ow.style.display='flex';btn.innerHTML='\u{1F9E0} BRAIN';
  setTimeout(()=>{if(window.edOrb)edOrb.resize();},60);}}
// ---- currency 30-day tracker graph ---------------------------------------
async function loadCurHist(){try{const d=await jfetch(BASE+'/currency-history?days=30',60000);
 if(d&&d.ok&&d.points&&d.points.length){drawCurGraph(d.points);
  const rg=document.getElementById('cur-range');if(rg)rg.textContent='low R'+d.min.toFixed(2)+' \u00B7 high R'+d.max.toFixed(2)+' \u00B7 '+d.points.length+' days';}
}catch(e){}}
function drawCurGraph(pts){
 const cv=document.getElementById('cur-graph');if(!cv)return;
 const dpr=Math.min(window.devicePixelRatio||1,2);const w=cv.clientWidth||260,h=70;
 cv.width=w*dpr;cv.height=h*dpr;const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.clearRect(0,0,w,h);
 const vals=pts.map(p=>p.zar);const mn=Math.min(...vals),mx=Math.max(...vals);const pad=(mx-mn)||1;
 const lo=mn-pad*0.15,hi=mx+pad*0.15;
 const X=i=>4+(w-8)*i/(pts.length-1);const Y=v=>h-6-(h-12)*(v-lo)/(hi-lo);
 // area fill
 ctx.beginPath();ctx.moveTo(X(0),h);pts.forEach((p,i)=>ctx.lineTo(X(i),Y(p.zar)));ctx.lineTo(X(pts.length-1),h);ctx.closePath();
 const gr=ctx.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(250,204,21,.32)');gr.addColorStop(1,'rgba(250,204,21,0)');ctx.fillStyle=gr;ctx.fill();
 // line
 ctx.beginPath();pts.forEach((p,i)=>{const x=X(i),y=Y(p.zar);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
 ctx.strokeStyle='#facc15';ctx.lineWidth=1.8;ctx.stroke();
 // last point dot
 const lx=X(pts.length-1),ly=Y(vals[vals.length-1]);
 ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(lx,ly,3,0,7);ctx.fill();}
loadCurHist();setInterval(loadCurHist,3600000);
window.addEventListener('resize',()=>{if(centerMode==='orb')loadCurHist();});
document.getElementById('oq').addEventListener('input',e=>oBrain.setFilter({q:e.target.value.toLowerCase()}));
document.getElementById('ocat').addEventListener('change',e=>oBrain.setFilter({cat:e.target.value}));
document.getElementById('otype').addEventListener('change',e=>oBrain.setFilter({type:e.target.value}));
document.getElementById('tq').addEventListener('input',e=>tBrain.setFilter({q:e.target.value.toLowerCase()}));
document.getElementById('tcat').addEventListener('change',e=>tBrain.setFilter({cat:e.target.value}));
document.getElementById('ttype').addEventListener('change',e=>tBrain.setFilter({type:e.target.value}));
setInterval(async()=>{if(Date.now()<manualUntil)return;try{const d=await jfetch(BASE+'/work',0);
 const busy=!!d.active;const cur=tBrain.getState();
 if(busy&&cur==='idle')setJarvisState('working');else if(!busy&&cur==='working')setJarvisState('idle');
 const wm=document.getElementById('workmode');if(wm){wm.className='wm mono '+(busy?'work':'idle');
  wm.textContent=(busy?'\u26A1 ':'')+d.label;wm.title=d.reasons.join(' \u00B7 ')||'';}}catch(e){}},8000);
async function voiceState(){try{const d=await(await fetch(BASE+'/voice-state',{cache:'no-store'})).json();const b=document.getElementById('voicetoggle');if(!b)return;
 b.classList.toggle('on',!!d.on);b.classList.toggle('off',!d.on);
 b.textContent=d.on?'\u25CF VOICE ON':(d.paused?'\u25CB VOICE OFF':'\u2026 STARTING');
 b.title=d.on?'OmniVoice is running \u2014 click to STOP it and free GPU/RAM':'OmniVoice is stopped \u2014 click to START it (model loads in ~60s)';}catch(e){}}
const _vb=document.getElementById('voicetoggle');if(_vb)_vb.addEventListener('click',async()=>{_vb.disabled=true;try{const r=await fetch(BASE+'/voice-toggle',{method:'POST'});const d=await r.json();if(d.error)alert('Voice toggle failed: '+d.error);}catch(e){alert('Voice toggle failed: '+e);}finally{_vb.disabled=false;voiceState();setTimeout(voiceState,5000);setTimeout(voiceState,20000);}});
voiceState();setInterval(voiceState,15000);
