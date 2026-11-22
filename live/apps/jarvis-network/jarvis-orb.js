// Ed's elemental orb — layered magical sphere (bloom + living interior + rim + shards + sparkles).
// idle=nature(green), listening=water(cyan), speaking=arcane(magenta), working=molten(fire).
function makeOrb(canvas, opts){
  opts = opts || {};
  const ctx = canvas.getContext('2d');
  let W=0,H=0,DPR=Math.min(window.devicePixelRatio||1,2);
  let state='idle', t=0, running=false;
  const TAU=Math.PI*2;
  const COL={
    idle:     {hot:'#eaffb0', core:'#9bff5a', mid:'#37c837', edge:'#0c4a1c', halo:'55,220,90',  rim:'#d8ffc0', pattern:'veins'},
    listening:{hot:'#e6ffff', core:'#62e6ff', mid:'#1f9fe0', edge:'#06304f', halo:'60,190,255', rim:'#d6f6ff', pattern:'cells'},
    speaking: {hot:'#ffe2ff', core:'#ff6ae6', mid:'#c01fd0', edge:'#3c0648', halo:'235,70,225', rim:'#ffd9fb', pattern:'cracks'},
    working:  {hot:'#fff6c0', core:'#ffb03a', mid:'#f0501e', edge:'#5a0e06', halo:'255,120,40', rim:'#ffe9b0', pattern:'flow'}
  };
  function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
  let cells=[], cracks=[], veins=[], shards=[], sparks=[];
  function build(){
    const r=rng(1337);
    cells=[];for(let i=0;i<11;i++){const a=r()*TAU,d=Math.sqrt(r())*0.78;cells.push({x:Math.cos(a)*d,y:Math.sin(a)*d,r:0.16+r()*0.2,ph:r()*TAU});}
    cracks=[];for(let i=0;i<7;i++){const a=(i/7)*TAU+r()*0.5;const pts=[{x:0,y:0}];let ang=a,rad=0;
      for(let k=0;k<4;k++){rad+=0.22+r()*0.12;ang+=(r()-0.5)*0.7;pts.push({x:Math.cos(ang)*rad,y:Math.sin(ang)*rad});}
      cracks.push(pts);}
    veins=[];for(let i=0;i<6;i++){const a=(i/6)*TAU+r()*0.3;veins.push({a,len:0.7+r()*0.2,w:0.5+r()*0.5});}
    shards=[];for(let i=0;i<7;i++){shards.push({a:r()*TAU,d:1.12+r()*0.22,s:0.05+r()*0.07,spin:(r()-0.5)*2,kind:i%3,ph:r()*TAU});}
    sparks=[];for(let i=0;i<26;i++){const a=r()*TAU,d=0.4+r()*1.1;sparks.push({x:Math.cos(a)*d,y:Math.sin(a)*d,s:0.5+r()*1.6,ph:r()*TAU,tw:1+r()*3});}
  }
  function resize(){const b=canvas.getBoundingClientRect();W=b.width;H=b.height;
    canvas.width=Math.max(1,W*DPR);canvas.height=Math.max(1,H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);build();kick();}
  function kick(){if(!running){running=true;requestAnimationFrame(loop);}}
  function setState(s){if(COL[s])state=s;kick();}
  function getState(){return state;}
  function drawPattern(cx,cy,R,C){
    ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.clip();
    if(C.pattern==='flow'){
      for(let i=-6;i<=6;i++){const y0=cy+i*R*0.22;ctx.beginPath();
        for(let x=-R;x<=R;x+=4){const wob=Math.sin(x*0.045+t*2.2+i)*R*0.07+Math.sin(x*0.02-t*1.3)*R*0.05;
          const y=y0+wob+((t*18)%(R*0.22));x===-R?ctx.moveTo(cx+x,y):ctx.lineTo(cx+x,y);}
        ctx.strokeStyle='rgba(255,220,120,'+(0.10+0.05*Math.sin(i+t))+')';ctx.lineWidth=R*0.06;ctx.stroke();}
    } else if(C.pattern==='cells'){
      for(const c of cells){const px=cx+c.x*R,py=cy+c.y*R,rr=c.r*R*(1+0.06*Math.sin(t*1.5+c.ph));
        const g=ctx.createRadialGradient(px,py,rr*0.1,px,py,rr);
        g.addColorStop(0,'rgba(220,255,255,0.30)');g.addColorStop(0.7,'rgba(120,220,255,0.10)');g.addColorStop(1,'rgba(20,90,160,0)');
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,rr,0,TAU);ctx.fill();
        ctx.strokeStyle='rgba(180,240,255,0.18)';ctx.lineWidth=1;ctx.stroke();}
    } else if(C.pattern==='cracks'){
      const pulse=0.5+0.5*Math.pow(Math.max(0,Math.sin(t*5)),2);ctx.lineCap='round';
      for(const pts of cracks){ctx.beginPath();pts.forEach((p,i)=>{const x=cx+p.x*R,y=cy+p.y*R;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
        ctx.strokeStyle='rgba(255,220,255,'+(0.35+0.45*pulse)+')';ctx.lineWidth=R*0.035;
        ctx.shadowColor=C.core;ctx.shadowBlur=R*0.12;ctx.stroke();ctx.shadowBlur=0;}
    } else {
      ctx.lineCap='round';
      for(const v of veins){const ex=cx+Math.cos(v.a)*v.len*R,ey=cy+Math.sin(v.a)*v.len*R;
        ctx.beginPath();ctx.moveTo(cx,cy);
        ctx.quadraticCurveTo(cx+Math.cos(v.a+0.3)*v.len*R*0.5,cy+Math.sin(v.a+0.3)*v.len*R*0.5,ex,ey);
        ctx.strokeStyle='rgba(20,80,30,0.5)';ctx.lineWidth=R*0.04*v.w;ctx.stroke();
        const pp=(t*0.5+v.a)%1;const px=cx+(ex-cx)*pp,py=cy+(ey-cy)*pp;
        ctx.fillStyle='rgba(220,255,180,0.7)';ctx.beginPath();ctx.arc(px,py,R*0.03,0,TAU);ctx.fill();}
    }
    ctx.restore();
  }
  function loop(){
    if(canvas.offsetParent===null){running=false;setTimeout(kick,300);return;}
    t+=0.016;ctx.clearRect(0,0,W,H);
    const cx=W/2,cy=H/2,base=Math.min(W,H)*0.30,C=COL[state];
    let scale=1;
    if(state==='idle')scale=1+Math.sin(t*1.3)*0.03;
    else if(state==='speaking')scale=1+Math.pow(Math.max(0,Math.sin(t*5)),3)*0.12;
    else if(state==='listening')scale=1+Math.sin(t*3)*0.04;
    else scale=1+Math.sin(t*6)*0.05;
    const R=base*scale;
    ctx.globalCompositeOperation='lighter';
    const halo=ctx.createRadialGradient(cx,cy,R*0.5,cx,cy,R*2.1);
    halo.addColorStop(0,'rgba('+C.halo+',0.30)');halo.addColorStop(0.6,'rgba('+C.halo+',0.10)');halo.addColorStop(1,'rgba('+C.halo+',0)');
    ctx.fillStyle=halo;ctx.beginPath();ctx.arc(cx,cy,R*2.1,0,TAU);ctx.fill();
    ctx.globalCompositeOperation='source-over';
    if(state==='listening'){for(let k=0;k<3;k++){const rp=((t*0.6+k/3)%1);
      ctx.strokeStyle='rgba('+C.halo+','+(0.5*(1-rp))+')';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(cx,cy,R*(1+rp*0.9),0,TAU);ctx.stroke();}}
    const g=ctx.createRadialGradient(cx-R*0.32,cy-R*0.34,R*0.08,cx,cy,R);
    g.addColorStop(0,C.hot);g.addColorStop(0.35,C.core);g.addColorStop(0.72,C.mid);g.addColorStop(1,C.edge);
    ctx.save();ctx.shadowColor='rgba('+C.halo+',0.9)';ctx.shadowBlur=R*0.5;
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.fill();ctx.restore();
    drawPattern(cx,cy,R,C);
    ctx.strokeStyle=C.rim;ctx.lineWidth=Math.max(1.2,R*0.045);
    ctx.globalAlpha=0.85;ctx.beginPath();ctx.arc(cx,cy,R*0.985,0,TAU);ctx.stroke();ctx.globalAlpha=1;
    ctx.globalCompositeOperation='lighter';
    const sp=ctx.createRadialGradient(cx-R*0.34,cy-R*0.4,0,cx-R*0.34,cy-R*0.4,R*0.4);
    sp.addColorStop(0,'rgba(255,255,255,0.55)');sp.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=sp;ctx.beginPath();ctx.ellipse(cx-R*0.34,cy-R*0.4,R*0.34,R*0.2,-0.6,0,TAU);ctx.fill();
    const spin=state==='working'?t*1.4:t*0.35;
    for(const sh of shards){const a=sh.a+spin*sh.spin;const d=sh.d*R;const x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d;
      const s=sh.s*R*(1+0.15*Math.sin(t*2+sh.ph));
      ctx.save();ctx.translate(x,y);ctx.rotate(a+t*sh.spin);
      ctx.fillStyle=C.core;ctx.shadowColor=C.core;ctx.shadowBlur=s*2;ctx.beginPath();
      if(sh.kind===0){ctx.moveTo(0,-s);ctx.lineTo(s*0.6,0);ctx.lineTo(0,s);ctx.lineTo(-s*0.6,0);}
      else if(sh.kind===1){ctx.ellipse(0,0,s*0.7,s*0.4,0,0,TAU);}
      else {ctx.moveTo(0,-s);ctx.quadraticCurveTo(s*0.5,0,0,s);ctx.quadraticCurveTo(-s*0.5,0,0,-s);}
      ctx.closePath();ctx.fill();ctx.restore();}
    for(const p of sparks){const tw=0.3+0.7*Math.abs(Math.sin(t*p.tw+p.ph));
      const x=cx+p.x*R,y=cy+p.y*R,s=p.s*tw;
      ctx.fillStyle='rgba(255,255,255,'+(0.7*tw)+')';ctx.beginPath();ctx.arc(x,y,s,0,TAU);ctx.fill();
      if(p.s>1.6){ctx.strokeStyle='rgba(255,255,255,'+(0.4*tw)+')';ctx.lineWidth=0.6;
        ctx.beginPath();ctx.moveTo(x-s*3,y);ctx.lineTo(x+s*3,y);ctx.moveTo(x,y-s*3);ctx.lineTo(x,y+s*3);ctx.stroke();}}
    ctx.globalCompositeOperation='source-over';
    requestAnimationFrame(loop);
  }
  window.addEventListener('resize',resize);
  resize();
  return {setState,getState,resize};
}
