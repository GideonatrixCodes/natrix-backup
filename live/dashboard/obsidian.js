/* Jarvis — Obsidian graph: force-directed constellation of the real vault. */
window.OGraph = (function () {
  const cv = document.getElementById('ograph');
  if (!cv) return { resize() {} };
  const ctx = cv.getContext('2d');
  const BASE = (location.protocol === 'http:' || location.protocol === 'https:') ? '' : 'http://127.0.0.1:8768';
  let W = 0, H = 0, DPR = 1;
  let nodes = [], edges = [], byId = {};
  let view = { x: 0, y: 0, k: 1 };
  let alpha = 1, hover = null, dragNode = null, panning = false, last = null, loaded = false, raf = null;

  function hue(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
  function color(g, a) { return `hsla(${hue(g)},80%,64%,${a == null ? 1 : a})`; }

  function resize() {
    const r = cv.getBoundingClientRect(); DPR = window.devicePixelRatio || 1;
    W = r.width; H = r.height; cv.width = W * DPR; cv.height = H * DPR;
    if (!loaded) { view.x = W / 2; view.y = H / 2; }
    else if (view.k < 0.05 && W > 0) { view.x = W / 2; view.y = H / 2; view.k = Math.min(W, H) / 760; alpha = Math.max(alpha, 0.3); }
    draw();
  }

  async function load() {
    try {
      const r = await fetch(BASE + '/obsidian', { cache: 'no-store' });
      const d = await r.json();
      nodes = d.nodes; edges = d.edges; byId = {};
      // group centroids on a ring for instant cluster structure
      const groups = [...new Set(nodes.map(n => n.group))];
      const gc = {}; groups.forEach((g, i) => { const a = (i / groups.length) * Math.PI * 2; gc[g] = { x: Math.cos(a) * 260, y: Math.sin(a) * 200 }; });
      nodes.forEach(n => {
        byId[n.id] = n;
        const c = n.id === 'root' ? { x: 0, y: 0 } : (gc[n.group] || { x: 0, y: 0 });
        const spread = n.type === 'folder' ? 60 : 130;
        n.x = c.x + (Math.random() - 0.5) * spread; n.y = c.y + (Math.random() - 0.5) * spread;
        n.vx = 0; n.vy = 0; n.r = n.size;
      });
      edges = edges.filter(e => byId[e.s] && byId[e.t]).map(e => ({ a: byId[e.s], b: byId[e.t], wiki: !!e.wiki }));
      document.getElementById('ocount').textContent = `${nodes.filter(n => n.type === 'note').length} notes · ${edges.length} connections`;
      const leg = document.getElementById('olegend');
      leg.innerHTML = groups.slice(0, 8).map(g => `<span><span class="sw" style="background:${color(g)}"></span>${g}</span>`).join('');
      loaded = true; alpha = 1; view.x = W / 2; view.y = H / 2; view.k = Math.min(W, H) / 760;
      if (!raf) loop();
    } catch (e) { document.getElementById('ocount').textContent = 'vault offline'; }
  }

  function step() {
    if (alpha < 0.015) return;
    const N = nodes.length;
    for (let i = 0; i < N; i++) { const a = nodes[i];
      for (let j = i + 1; j < N; j++) { const b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y; let d2 = dx * dx + dy * dy; if (d2 < 1) d2 = 1;
        if (d2 > 40000) continue; const f = 900 / d2 * alpha; const d = Math.sqrt(d2);
        dx /= d; dy /= d; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      } }
    edges.forEach(e => { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const rest = e.wiki ? 120 : (e.a.type === 'folder' && e.b.type === 'folder' ? 150 : 46);
      const f = (d - rest) * 0.012 * alpha; const fx = dx / d * f, fy = dy / d * f;
      e.a.vx += fx; e.a.vy += fy; e.b.vx -= fx; e.b.vy -= fy; });
    nodes.forEach(n => { n.vx += -n.x * 0.002 * alpha; n.vy += -n.y * 0.002 * alpha;
      n.vx *= 0.82; n.vy *= 0.82; if (n !== dragNode) { n.x += n.vx; n.y += n.vy; } });
    alpha *= 0.994;
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.translate(view.x, view.y); ctx.scale(view.k, view.k);
    // edges
    edges.forEach(e => {
      const hot = hover && (e.a === hover || e.b === hover);
      ctx.strokeStyle = e.wiki ? 'rgba(249,115,22,' + (hot ? 0.95 : 0.5) + ')' : 'rgba(120,200,170,' + (hot ? 0.7 : 0.14) + ')';
      ctx.lineWidth = (e.wiki ? 1.6 : 0.7) / view.k;
      ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); ctx.stroke();
    });
    // nodes
    nodes.forEach(n => {
      const isFolder = n.type === 'folder'; const c = color(n.group);
      ctx.shadowColor = c; ctx.shadowBlur = (isFolder ? 16 : 8) * (hover === n ? 1.6 : 1);
      ctx.fillStyle = n.id === 'root' ? '#f97316' : c;
      ctx.globalAlpha = hover && hover !== n && !isFolder ? 0.55 : 1;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      if ((isFolder && n.lvl <= 2) || hover === n) {
        ctx.fillStyle = hover === n ? '#fff' : 'rgba(230,230,230,.85)';
        ctx.font = (isFolder ? '600 12px' : '11px') + ' Inter,sans-serif';
        ctx.textAlign = 'center'; ctx.fillText(n.label, n.x, n.y + n.r + 13);
      }
    });
  }

  function loop() { step(); draw(); raf = requestAnimationFrame(loop); }
  function toWorld(mx, my) { return { x: (mx - view.x) / view.k, y: (my - view.y) / view.k }; }
  function pick(mx, my) { const w = toWorld(mx, my); let best = null, bd = 1e9;
    nodes.forEach(n => { const d = (n.x - w.x) ** 2 + (n.y - w.y) ** 2; const rr = (n.r + 6) ** 2; if (d < rr && d < bd) { bd = d; best = n; } }); return best; }

  cv.addEventListener('mousedown', e => { const r = cv.getBoundingClientRect(); const n = pick(e.clientX - r.left, e.clientY - r.top);
    if (n) { dragNode = n; alpha = Math.max(alpha, 0.3); } else { panning = true; } last = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect();
    if (dragNode) { const w = toWorld(e.clientX - r.left, e.clientY - r.top); dragNode.x = w.x; dragNode.y = w.y; dragNode.vx = 0; dragNode.vy = 0; alpha = Math.max(alpha, 0.2); }
    else if (panning && last) { view.x += e.clientX - last.x; view.y += e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; }
    else { hover = pick(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = hover ? 'pointer' : 'grab'; } });
  window.addEventListener('mouseup', () => { dragNode = null; panning = false; last = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = e.deltaY < 0 ? 1.12 : 0.89; const nk = Math.max(0.2, Math.min(4, view.k * f));
    view.x = mx - (mx - view.x) * (nk / view.k); view.y = my - (my - view.y) * (nk / view.k); view.k = nk; }, { passive: false });
  window.addEventListener('resize', resize);

  resize(); load();
  return { resize, reload: load };
})();
