/* Jarvis — living brain: 3D orbiting vault constellation with reactive states + filters.
   States: idle / listening / speaking / working. Factory: makeBrain(canvas, opts). */
window.makeBrain = function (canvas, opts) {
  opts = opts || {};
  const ctx = canvas.getContext('2d');
  const BASE = (location.protocol === 'http:' || location.protocol === 'https:') ? '' : 'http://127.0.0.1:8768';
  let W = 0, H = 0, DPR = 1;
  let nodes = [], edges = [], byId = {}, cats = [];
  let yaw = 0.6, pitch = 0.42, zoom = 1;
  let state = 'idle', stateT = 0, clock = 0;
  let filter = { cat: 'all', type: 'all', q: '' };
  let alpha = 1, hover = null, selected = null, dragNode = null, rotating = false, last = null, downPos = null, movedDist = 0, loaded = false, raf = null;
  const PERSP = 520;

  const STATES = {
    idle:      { orbit: 0.0022, core: '#34d399', coreR: 18, label: 'Idle' },
    listening: { orbit: 0.0007, core: '#22d3ee', coreR: 24, label: 'Listening' },
    speaking:  { orbit: 0.0042, core: '#f97316', coreR: 27, label: 'Speaking' },
    working:   { orbit: 0.0120, core: '#f59e0b', coreR: 23, label: 'Working' }
  };

  function hue(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
  function color(g, a) { return `hsla(${hue(g)},82%,64%,${a == null ? 1 : a})`; }
  function heartbeat(t) { const p = ((t / 0.9) % 1 + 1) % 1;   // lub-dub, ~67 bpm
    return Math.exp(-Math.pow((p - 0.10) / 0.045, 2)) + 0.6 * Math.exp(-Math.pow((p - 0.30) / 0.055, 2)); }
  function setState(s) { if (STATES[s]) { state = s; stateT = 0; if (opts.onState) opts.onState(s); } }
  // elemental core palette (matches Ed's standalone orb)
  const ELEM = {
    idle:     {hot:'#eaffb0',core:'#9bff5a',mid:'#37c837',edge:'#0c4a1c',halo:'55,220,90', rim:'#d8ffc0',pat:'veins'},
    listening:{hot:'#e6ffff',core:'#62e6ff',mid:'#1f9fe0',edge:'#06304f',halo:'60,190,255',rim:'#d6f6ff',pat:'cells'},
    speaking: {hot:'#ffe2ff',core:'#ff6ae6',mid:'#c01fd0',edge:'#3c0648',halo:'235,70,225',rim:'#ffd9fb',pat:'cracks'},
    working:  {hot:'#fff6c0',core:'#ffb03a',mid:'#f0501e',edge:'#5a0e06',halo:'255,120,40',rim:'#ffe9b0',pat:'flow'}
  };
  function drawElementalCore(cx, cy, R, st, clk) {
    const C = ELEM[st] || ELEM.idle, TAU = 6.283;
    // bloom halo
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, R*0.5, cx, cy, R*2.4);
    halo.addColorStop(0,'rgba('+C.halo+',0.32)'); halo.addColorStop(0.6,'rgba('+C.halo+',0.10)'); halo.addColorStop(1,'rgba('+C.halo+',0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R*2.4, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // hot-core sphere
    const g = ctx.createRadialGradient(cx-R*0.32, cy-R*0.34, R*0.08, cx, cy, R);
    g.addColorStop(0,C.hot); g.addColorStop(0.35,C.core); g.addColorStop(0.72,C.mid); g.addColorStop(1,C.edge);
    ctx.save(); ctx.shadowColor='rgba('+C.halo+',0.9)'; ctx.shadowBlur=R*0.6;
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(cx,cy,R,0,TAU); ctx.fill(); ctx.restore();
    // living interior (clipped)
    ctx.save(); ctx.beginPath(); ctx.arc(cx,cy,R,0,TAU); ctx.clip();
    if (C.pat==='flow') {
      for (let i=-4;i<=4;i++){const y0=cy+i*R*0.26;ctx.beginPath();
        for(let x=-R;x<=R;x+=4){const w=Math.sin(x*0.05+clk*2.2+i)*R*0.08;const y=y0+w+((clk*18)%(R*0.26));x===-R?ctx.moveTo(cx+x,y):ctx.lineTo(cx+x,y);}
        ctx.strokeStyle='rgba(255,220,120,0.14)';ctx.lineWidth=R*0.07;ctx.stroke();}
    } else if (C.pat==='cells') {
      for(let i=0;i<8;i++){const a=i*0.785,d=R*0.5;const px=cx+Math.cos(a+clk*0.3)*d,py=cy+Math.sin(a+clk*0.3)*d,rr=R*0.28;
        const cg=ctx.createRadialGradient(px,py,rr*0.1,px,py,rr);cg.addColorStop(0,'rgba(220,255,255,0.3)');cg.addColorStop(1,'rgba(20,90,160,0)');
        ctx.fillStyle=cg;ctx.beginPath();ctx.arc(px,py,rr,0,TAU);ctx.fill();}
    } else if (C.pat==='cracks') {
      const pulse=0.5+0.5*Math.pow(Math.max(0,Math.sin(clk*5)),2);ctx.lineCap='round';
      for(let i=0;i<6;i++){const a=i*1.047;ctx.beginPath();ctx.moveTo(cx,cy);
        let ang=a,rad=0,px=cx,py=cy;for(let k=0;k<3;k++){rad+=R*0.3;ang+=Math.sin(i+k)*0.4;px=cx+Math.cos(ang)*rad;py=cy+Math.sin(ang)*rad;ctx.lineTo(px,py);}
        ctx.strokeStyle='rgba(255,220,255,'+(0.35+0.45*pulse)+')';ctx.lineWidth=R*0.04;ctx.shadowColor=C.core;ctx.shadowBlur=R*0.12;ctx.stroke();ctx.shadowBlur=0;}
    } else {
      ctx.lineCap='round';
      for(let i=0;i<6;i++){const a=i*1.047;const ex=cx+Math.cos(a)*R*0.8,ey=cy+Math.sin(a)*R*0.8;
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.quadraticCurveTo(cx+Math.cos(a+0.3)*R*0.4,cy+Math.sin(a+0.3)*R*0.4,ex,ey);
        ctx.strokeStyle='rgba(20,80,30,0.5)';ctx.lineWidth=R*0.05;ctx.stroke();
        const pp=(clk*0.5+i*0.16)%1;ctx.fillStyle='rgba(220,255,180,0.7)';ctx.beginPath();ctx.arc(cx+(ex-cx)*pp,cy+(ey-cy)*pp,R*0.04,0,TAU);ctx.fill();}
    }
    ctx.restore();
    // rim light
    ctx.strokeStyle=C.rim;ctx.lineWidth=Math.max(1.2,R*0.05);ctx.globalAlpha=0.85;
    ctx.beginPath();ctx.arc(cx,cy,R*0.985,0,TAU);ctx.stroke();ctx.globalAlpha=1;
    // specular gloss
    ctx.globalCompositeOperation='lighter';
    const sp=ctx.createRadialGradient(cx-R*0.34,cy-R*0.4,0,cx-R*0.34,cy-R*0.4,R*0.4);
    sp.addColorStop(0,'rgba(255,255,255,0.55)');sp.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=sp;ctx.beginPath();ctx.ellipse(cx-R*0.34,cy-R*0.4,R*0.34,R*0.2,-0.6,0,TAU);ctx.fill();
    // sparkles
    for(let i=0;i<10;i++){const a=i*0.628+clk*0.2,d=R*(1.1+0.2*Math.sin(i*2.1));const tw=0.3+0.7*Math.abs(Math.sin(clk*2+i));
      ctx.fillStyle='rgba(255,255,255,'+(0.6*tw)+')';ctx.beginPath();ctx.arc(cx+Math.cos(a)*d,cy+Math.sin(a)*d,1.2*tw,0,TAU);ctx.fill();}
    ctx.globalCompositeOperation='source-over';
  }
  // magnetic pulse: the core's heartbeat reaches each node delayed by its graph hops,
  // so the beat ripples outward through the connected network like a magnetic wave.
  function magPulse(n) { return heartbeat(clock - (n.hop || 0) * 0.11); }
  function speechBreath(){ const live=(window.__speechLevel||0)>0.02; return live ? (window.__speechLevel||0) : 0.35+0.3*Math.sin(clock*2.4); }
  let compactCur = 1;   // eased radial scale: speaking gathers the network tight toward the core
  function setFilter(f) { filter = Object.assign({}, filter, f); }
  function visible(n) {
    if (filter.cat !== 'all' && n.cat !== filter.cat) return false;
    if (filter.type !== 'all' && n.type !== filter.type) return false;
    if (filter.q && n.label.toLowerCase().indexOf(filter.q) === -1) return false;
    return true;
  }

  function resize() {
    const r = canvas.getBoundingClientRect(); DPR = window.devicePixelRatio || 1;
    W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
    if (loaded && W > 0) zoom = Math.min(W, H) / 720;
    draw();
    if (loaded && !raf) loop();
  }

  async function load() {
    try {
      const r = await fetch(BASE + '/obsidian', { cache: 'no-store' });
      const d = await r.json();
      nodes = d.nodes; edges = d.edges; byId = {};
      cats = [...new Set(nodes.map(n => n.cat))].filter(Boolean).sort();
      const groups = [...new Set(nodes.map(n => n.group))];
      const gc = {}; const GA = Math.PI * (3 - Math.sqrt(5));
      groups.forEach((g, i) => { const y = 1 - (i / Math.max(1, groups.length - 1)) * 2;
        const rad = Math.sqrt(1 - y * y); const th = GA * i;
        gc[g] = { x: Math.cos(th) * rad * 300, y: y * 220, z: Math.sin(th) * rad * 300 }; });
      nodes.forEach(n => { byId[n.id] = n;
        const c = n.id === 'root' ? { x: 0, y: 0, z: 0 } : (gc[n.group] || { x: 0, y: 0, z: 0 });
        const sp = n.type === 'folder' ? 70 : 150;
        n.x = c.x + (Math.random() - .5) * sp; n.y = c.y + (Math.random() - .5) * sp; n.z = c.z + (Math.random() - .5) * sp;
        n.vx = 0; n.vy = 0; n.vz = 0; n.r = n.size; n.vis = true; });
      edges = edges.filter(e => byId[e.s] && byId[e.t]).map(e => ({ a: byId[e.s], b: byId[e.t], wiki: !!e.wiki }));
      // graph hop-distance from the core, for the magnetic heartbeat wave
      const adj = {}; nodes.forEach(n => adj[n.id] = []);
      edges.forEach(e => { adj[e.a.id].push(e.b); adj[e.b.id].push(e.a); });
      nodes.forEach(n => n.hop = 99);
      const root = byId['root']; if (root) { root.hop = 0; const q = [root];
        while (q.length) { const cur = q.shift(); adj[cur.id].forEach(nb => { if (nb.hop > cur.hop + 1) { nb.hop = cur.hop + 1; q.push(nb); } }); } }
      nodes.forEach(n => { if (n.hop === 99) n.hop = 6; });
      loaded = true; alpha = 1; if (W > 0) zoom = Math.min(W, H) / 720;
      if (opts.onReady) opts.onReady({ cats, notes: nodes.filter(n => n.type === 'note').length, edges: edges.length });
      if (!raf) loop();
    } catch (e) { if (opts.onError) opts.onError(e); }
  }

  function step() {
    clock += 1 / 60; stateT += 1 / 60;
    nodes.forEach(n => { n.vis = visible(n); });
    if (alpha > 0.015) {
      const N = nodes.length;
      for (let i = 0; i < N; i++) { const a = nodes[i];
        for (let j = i + 1; j < N; j++) { const b = nodes[j];
          let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; let d2 = dx * dx + dy * dy + dz * dz; if (d2 < 1) d2 = 1;
          if (d2 > 60000) continue; const d = Math.sqrt(d2); const f = 1400 / d2 * alpha;
          dx /= d; dy /= d; dz /= d; a.vx += dx * f; a.vy += dy * f; a.vz += dz * f; b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f; } }
      edges.forEach(e => { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, dz = e.b.z - e.a.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const rest = e.wiki ? 150 : (e.a.type === 'folder' && e.b.type === 'folder' ? 180 : 55);
        const f = (d - rest) * 0.012 * alpha; const fx = dx / d * f, fy = dy / d * f, fz = dz / d * f;
        e.a.vx += fx; e.a.vy += fy; e.a.vz += fz; e.b.vx -= fx; e.b.vy -= fy; e.b.vz -= fz; });
      nodes.forEach(n => { n.vx += -n.x * .002 * alpha; n.vy += -n.y * .002 * alpha; n.vz += -n.z * .002 * alpha;
        n.vx *= .82; n.vy *= .82; n.vz *= .82;
        if (n !== dragNode) { n.x += n.vx; n.y += n.vy; n.z += n.vz; } });
      alpha *= .994;
    }
    const st = STATES[state];
    if (!rotating) { yaw += st.orbit; pitch = 0.42 + Math.sin(yaw * .5) * .12; }
    // listening: gently draw nodes toward the core (attentive)
    if (state === 'listening') nodes.forEach(n => { if (n.id !== 'root') { n.x *= .9992; n.y *= .9992; n.z *= .9992; } });
    // speaking: NO outward spread — nodes stay compact at their rest positions.
    // the breath is a tiny symmetric render-time pulse (see draw), so nothing drifts apart.
  }

  function proj(x, y, z) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
    const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    const s = PERSP / (PERSP + z2) * zoom;
    return { sx: W / 2 + x1 * s, sy: H / 2 + y1 * s, s, depth: z2 };
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!loaded) return;
    const st = STATES[state];
    const core = proj(0, 0, 0);
    // speaking gathers the constellation compact toward the core; the core's heartbeat then
    // PUSHES each node outward just 3% (delayed by hops) and it returns back to rest on the off-beat.
    compactCur += ((state === 'speaking' ? 0.68 : 1) - compactCur) * 0.06;
    nodes.forEach(n => { n._p = proj(n.x, n.y, n.z);
      if (n.id !== 'root') {
        const push = (state === 'speaking') ? 0.03 * magPulse(n) : 0;   // +3% on the beat, back to 0 after
        const rad = compactCur + push;
        n._p.sx = core.sx + (n._p.sx - core.sx) * rad; n._p.sy = core.sy + (n._p.sy - core.sy) * rad; } });
    // edges
    edges.forEach(e => {
      if (!e.a.vis || !e.b.vis) return;
      const a = e.a._p, b = e.b._p; const hot = (hover && (e.a === hover || e.b === hover)) || (selected && (e.a === selected || e.b === selected));
      const dep = Math.max(.15, Math.min(1, 1 - ((a.depth + b.depth) / 2 + 300) / 900));
      ctx.strokeStyle = e.wiki ? `rgba(249,115,22,${hot ? .95 : .5 * dep})` : `rgba(120,200,170,${hot ? .8 : .15 * dep})`;
      ctx.lineWidth = (e.wiki ? 1.6 : .7) * ((a.s + b.s) / 2) / zoom;
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    });
    // working: amber data packets streaming along edges
    if (state === 'working') {
      ctx.fillStyle = '#fbbf24';
      for (let i = 0; i < edges.length; i += 3) { const e = edges[i]; if (!e.a.vis || !e.b.vis) continue;
        const t = (clock * 1.4 + i * .07) % 1; const a = e.a._p, b = e.b._p;
        const x = a.sx + (b.sx - a.sx) * t, y = a.sy + (b.sy - a.sy) * t;
        ctx.globalAlpha = .8; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
    }
    // nodes far -> near
    const order = nodes.slice().sort((a, b) => b._p.depth - a._p.depth);
    order.forEach(n => {
      if (!n.vis) return;
      const p = n._p; const isFolder = n.type === 'folder';
      const dep = Math.max(.3, Math.min(1, 1 - (p.depth + 300) / 1000));
      let rr = Math.max(1.2, n.r * p.s);
      if (state === 'idle') rr *= 1 + .04 * Math.sin(clock * 1.5 + n.x * .01);   // breathing
      if (state === 'speaking') rr *= 1 + .18 * magPulse(n);  // swell as the core's beat reaches this node
      const isSel = selected === n, isHov = hover === n;
      ctx.shadowColor = color(n.group); ctx.shadowBlur = (isFolder ? 18 : 9) * (isHov ? 1.8 : isSel ? 2.1 : 1) * dep * (state === 'speaking' ? 1 + 0.9 * magPulse(n) : 1);
      ctx.fillStyle = n.id === 'root' ? st.core : color(n.group, ((hover || selected) && !isHov && !isSel && !isFolder ? .35 : .95) * dep);
      ctx.beginPath(); ctx.arc(p.sx, p.sy, rr, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
      if (isHov && !isSel) { ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, rr + 4, 0, 6.283); ctx.stroke(); }
      if (isSel) { const pu = 1 + .12 * Math.sin(clock * 4);
        ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, (rr + 6) * pu, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(249,115,22,.4)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, (rr + 11) * pu, 0, 6.283); ctx.stroke(); }
      if ((isFolder && n.lvl <= 2) || isHov || isSel) {
        ctx.fillStyle = (isHov || isSel) ? '#fff' : `rgba(230,230,230,${.85 * dep})`;
        ctx.font = `${isFolder ? '600 ' : ''}${Math.max(9, 12 * p.s / zoom)}px Inter,sans-serif`;
        ctx.textAlign = 'center'; ctx.fillText(n.label, p.sx, p.sy + rr + 13);
      }
    });
    // ---- state core + overlays ----
    const hb = heartbeat(clock);
    const breathe = state === 'speaking' ? 1 + .5 * hb : state === 'idle' ? 1 + .12 * Math.sin(clock * 1.2) : state === 'listening' ? 1 + .18 * Math.sin(clock * 3) : 1 + .1 * Math.sin(clock * 5);
    const cr = st.coreR * breathe * core.s;
    if (state === 'speaking') core.sy -= 7 * hb * core.s;   // bounce up on the beat
    const g = ctx.createRadialGradient(core.sx, core.sy, 0, core.sx, core.sy, cr * 3);
    g.addColorStop(0, st.core); g.addColorStop(.4, st.core + 'aa'); g.addColorStop(1, 'transparent');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(core.sx, core.sy, cr * 3, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(core.sx, core.sy, cr * .45, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
    if (state === 'listening') {           // expanding attention ripples
      for (let k = 0; k < 3; k++) { const r = ((stateT * 55 + k * 45) % 135); const a = Math.max(0, 1 - r / 135);
        ctx.strokeStyle = `rgba(34,211,238,${a * .7})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(core.sx, core.sy, (cr + r) * 1.2, 0, 6.283); ctx.stroke(); }
    }
    if (state === 'speaking') {            // heartbeat shockwaves + voice pulses
      const beat = ((clock / 0.9) % 1 + 1) % 1;
      for (const off of [0.10, 0.30]) { const age = ((beat - off) % 1 + 1) % 1;
        if (age < 0.55) { const rr = cr + age * 150; const a = Math.max(0, 1 - age / 0.55);
          ctx.strokeStyle = `rgba(235,70,225,${a * .55})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(core.sx, core.sy, rr, 0, 6.283); ctx.stroke(); } }
      ctx.fillStyle = '#ff9ae6';
      const vis = nodes.filter(n => n.vis && n.id !== 'root');
      for (let i = 0; i < Math.min(26, vis.length); i++) { const n = vis[(i * 7) % vis.length];
        const t = (stateT * .9 + i * .13) % 1; const p = n._p;
        const x = core.sx + (p.sx - core.sx) * t, y = core.sy + (p.sy - core.sy) * t;
        ctx.globalAlpha = (1 - t) * .9; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
    }
    // selected info tag — shows what you've selected
    if (selected && selected.vis && selected._p) {
      const p = selected._p; const tag = selected.label + '  ·  ' + selected.type;
      ctx.font = '600 12px Inter,sans-serif'; const tw = ctx.measureText(tag).width;
      const bx = p.sx - tw / 2 - 9, by = p.sy - Math.max(1.2, selected.r * p.s) - 36;
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, tw + 18, 22, 7); else ctx.rect(bx, by, tw + 18, 22);
      ctx.fillStyle = 'rgba(26,16,6,.92)'; ctx.fill(); ctx.strokeStyle = '#f97316'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffd7ef'; ctx.textAlign = 'center'; ctx.fillText(tag, p.sx, by + 15);
    }
  }

  function loop() {
    if (canvas.offsetParent === null) { raf = null; setTimeout(() => { if (!raf) loop(); }, 300); return; }
    step(); draw(); raf = requestAnimationFrame(loop);
  }
  function pick(mx, my) { let best = null, bd = 1e9;
    nodes.forEach(n => { if (!n.vis) return; const p = n._p; if (!p) return; const d = (p.sx - mx) ** 2 + (p.sy - my) ** 2;
      const rr = (Math.max(1.2, n.r * p.s) + 7) ** 2; if (d < rr && d < bd) { bd = d; best = n; } }); return best; }

  canvas.addEventListener('mousedown', e => { const r = canvas.getBoundingClientRect(); const n = pick(e.clientX - r.left, e.clientY - r.top);
    if (n) { dragNode = n; alpha = Math.max(alpha, .3); } else { rotating = true; } last = { x: e.clientX, y: e.clientY }; downPos = { x: e.clientX, y: e.clientY }; movedDist = 0; });
  window.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect();
    if (downPos) movedDist = Math.max(movedDist, Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y));
    if (dragNode && last) { const dx = e.clientX - last.x, dy = e.clientY - last.y; const cy = Math.cos(yaw), sy = Math.sin(yaw);
      dragNode.x += dx * cy / zoom; dragNode.z += -dx * sy / zoom; dragNode.y += dy / zoom;
      dragNode.vx = dragNode.vy = dragNode.vz = 0; alpha = Math.max(alpha, .2); last = { x: e.clientX, y: e.clientY }; }
    else if (rotating && last) { yaw += (e.clientX - last.x) * .005; pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - last.y) * .005)); last = { x: e.clientX, y: e.clientY }; }
    else { hover = pick(e.clientX - r.left, e.clientY - r.top); canvas.style.cursor = hover ? 'pointer' : 'grab'; } });
  window.addEventListener('mouseup', e => {
    if (downPos && movedDist < 6) { const r = canvas.getBoundingClientRect(); const n = pick(e.clientX - r.left, e.clientY - r.top);
      selected = (n && n !== selected) ? n : null; if (opts.onSelect) opts.onSelect(selected); }
    dragNode = null; rotating = false; last = null; downPos = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.3, Math.min(4, zoom * (e.deltaY < 0 ? 1.12 : .89))); }, { passive: false });

  resize(); load();
  return { resize, setState, setFilter, reload: load, getState: () => state, getCats: () => cats };
};
