/* Jarvis — Obsidian graph: 3D orbiting constellation of the real vault. */
window.OGraph = (function () {
  const cv = document.getElementById('ograph');
  if (!cv) return { resize() {} };
  const ctx = cv.getContext('2d');
  const BASE = (location.protocol === 'http:' || location.protocol === 'https:') ? '' : 'http://127.0.0.1:8768';
  let W = 0, H = 0, DPR = 1;
  let nodes = [], edges = [], byId = {};
  let yaw = 0.6, pitch = 0.42, zoom = 1, autoOrbit = true;
  let alpha = 1, hover = null, dragNode = null, rotating = false, last = null, loaded = false, raf = null;
  const PERSP = 520;

  function hue(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
  function color(g, a) { return `hsla(${hue(g)},82%,64%,${a == null ? 1 : a})`; }

  function resize() {
    const r = cv.getBoundingClientRect(); DPR = window.devicePixelRatio || 1;
    W = r.width; H = r.height; cv.width = W * DPR; cv.height = H * DPR;
    if (loaded && W > 0) zoom = Math.min(W, H) / 720;
    draw();
  }

  async function load() {
    try {
      const r = await fetch(BASE + '/obsidian', { cache: 'no-store' });
      const d = await r.json();
      nodes = d.nodes; edges = d.edges; byId = {};
      const groups = [...new Set(nodes.map(n => n.group))];
      // group centroids on a sphere (fibonacci) for 3D spread
      const gc = {}; const GA = Math.PI * (3 - Math.sqrt(5));
      groups.forEach((g, i) => { const y = 1 - (i / Math.max(1, groups.length - 1)) * 2;
        const rad = Math.sqrt(1 - y * y); const th = GA * i;
        gc[g] = { x: Math.cos(th) * rad * 300, y: y * 220, z: Math.sin(th) * rad * 300 }; });
      nodes.forEach(n => {
        byId[n.id] = n;
        const c = n.id === 'root' ? { x: 0, y: 0, z: 0 } : (gc[n.group] || { x: 0, y: 0, z: 0 });
        const sp = n.type === 'folder' ? 70 : 150;
        n.x = c.x + (Math.random() - 0.5) * sp; n.y = c.y + (Math.random() - 0.5) * sp; n.z = c.z + (Math.random() - 0.5) * sp;
        n.vx = 0; n.vy = 0; n.vz = 0; n.r = n.size;
      });
      edges = edges.filter(e => byId[e.s] && byId[e.t]).map(e => ({ a: byId[e.s], b: byId[e.t], wiki: !!e.wiki }));
      document.getElementById('ocount').textContent = `${nodes.filter(n => n.type === 'note').length} notes · ${edges.length} connections · 3D`;
      document.getElementById('olegend').innerHTML = groups.slice(0, 8).map(g => `<span><span class="sw" style="background:${color(g)}"></span>${g}</span>`).join('');
      loaded = true; alpha = 1; if (W > 0) zoom = Math.min(W, H) / 720;
      if (!raf) loop();
    } catch (e) { document.getElementById('ocount').textContent = 'vault offline'; }
  }

  function step() {
    if (alpha > 0.015) {
      const N = nodes.length;
      for (let i = 0; i < N; i++) { const a = nodes[i];
        for (let j = i + 1; j < N; j++) { const b = nodes[j];
          let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; let d2 = dx * dx + dy * dy + dz * dz; if (d2 < 1) d2 = 1;
          if (d2 > 60000) continue; const d = Math.sqrt(d2); const f = 1400 / d2 * alpha;
          dx /= d; dy /= d; dz /= d; a.vx += dx * f; a.vy += dy * f; a.vz += dz * f; b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
        } }
      edges.forEach(e => { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, dz = e.b.z - e.a.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const rest = e.wiki ? 150 : (e.a.type === 'folder' && e.b.type === 'folder' ? 180 : 55);
        const f = (d - rest) * 0.012 * alpha; const fx = dx / d * f, fy = dy / d * f, fz = dz / d * f;
        e.a.vx += fx; e.a.vy += fy; e.a.vz += fz; e.b.vx -= fx; e.b.vy -= fy; e.b.vz -= fz; });
      nodes.forEach(n => { n.vx += -n.x * 0.002 * alpha; n.vy += -n.y * 0.002 * alpha; n.vz += -n.z * 0.002 * alpha;
        n.vx *= 0.82; n.vy *= 0.82; n.vz *= 0.82;
        if (n !== dragNode) { n.x += n.vx; n.y += n.vy; n.z += n.vz; } });
      alpha *= 0.994;
    }
    if (autoOrbit && !rotating) { yaw += 0.005; pitch = 0.42 + Math.sin(yaw * 0.5) * 0.12; }   // continuous orbit + gentle tilt
  }

  function proj(n) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = n.x * cy - n.z * sy, z1 = n.x * sy + n.z * cy;
    const y1 = n.y * cp - z1 * sp, z2 = n.y * sp + z1 * cp;
    const s = PERSP / (PERSP + z2) * zoom;
    return { sx: W / 2 + x1 * s, sy: H / 2 + y1 * s, s, depth: z2 };
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!loaded) return;
    const P = nodes.map(n => { const p = proj(n); n._p = p; return p; });
    // edges (depth-faded)
    edges.forEach(e => {
      const a = e.a._p, b = e.b._p; const hot = hover && (e.a === hover || e.b === hover);
      const dep = Math.max(0.15, Math.min(1, 1 - ((a.depth + b.depth) / 2 + 300) / 900));
      ctx.strokeStyle = e.wiki ? `rgba(249,115,22,${hot ? 0.95 : 0.5 * dep})` : `rgba(120,200,170,${hot ? 0.8 : 0.16 * dep})`;
      ctx.lineWidth = (e.wiki ? 1.6 : 0.7) * ((a.s + b.s) / 2) / zoom;
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    });
    // nodes far -> near
    const order = nodes.slice().sort((a, b) => b._p.depth - a._p.depth);
    order.forEach(n => {
      const p = n._p; const isFolder = n.type === 'folder';
      const dep = Math.max(0.3, Math.min(1, 1 - (p.depth + 300) / 1000));
      const rr = Math.max(1.2, n.r * p.s);
      ctx.shadowColor = color(n.group); ctx.shadowBlur = (isFolder ? 18 : 9) * (hover === n ? 1.7 : 1) * dep;
      ctx.fillStyle = n.id === 'root' ? '#f97316' : color(n.group, (hover && hover !== n && !isFolder ? 0.4 : 0.95) * dep);
      ctx.beginPath(); ctx.arc(p.sx, p.sy, rr, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
      if ((isFolder && n.lvl <= 2) || hover === n) {
        ctx.fillStyle = hover === n ? '#fff' : `rgba(230,230,230,${0.85 * dep})`;
        ctx.font = `${isFolder ? '600 ' : ''}${Math.max(9, 12 * p.s / zoom)}px Inter,sans-serif`;
        ctx.textAlign = 'center'; ctx.fillText(n.label, p.sx, p.sy + rr + 13);
      }
    });
  }

  function loop() { step(); draw(); raf = requestAnimationFrame(loop); }
  function pick(mx, my) { let best = null, bd = 1e9;
    nodes.forEach(n => { const p = n._p; if (!p) return; const d = (p.sx - mx) ** 2 + (p.sy - my) ** 2;
      const rr = (Math.max(1.2, n.r * p.s) + 7) ** 2; if (d < rr && d < bd) { bd = d; best = n; } }); return best; }

  cv.addEventListener('mousedown', e => { const r = cv.getBoundingClientRect(); const n = pick(e.clientX - r.left, e.clientY - r.top);
    if (n) { dragNode = n; alpha = Math.max(alpha, 0.3); } else { rotating = true; } last = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect();
    if (dragNode && last) { const dx = e.clientX - last.x, dy = e.clientY - last.y;
      const cy = Math.cos(yaw), sy = Math.sin(yaw); dragNode.x += (dx * cy) / zoom; dragNode.z += (-dx * sy) / zoom; dragNode.y += dy / zoom;
      dragNode.vx = dragNode.vy = dragNode.vz = 0; alpha = Math.max(alpha, 0.2); last = { x: e.clientX, y: e.clientY }; }
    else if (rotating && last) { yaw += (e.clientX - last.x) * 0.005; pitch += (e.clientY - last.y) * 0.005;
      pitch = Math.max(-1.4, Math.min(1.4, pitch)); last = { x: e.clientX, y: e.clientY }; }
    else { hover = pick(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = hover ? 'pointer' : 'grab'; } });
  window.addEventListener('mouseup', () => { dragNode = null; rotating = false; last = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.3, Math.min(4, zoom * (e.deltaY < 0 ? 1.12 : 0.89))); }, { passive: false });
  window.addEventListener('resize', resize);

  resize(); load();
  return { resize, reload: load };
})();
