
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
