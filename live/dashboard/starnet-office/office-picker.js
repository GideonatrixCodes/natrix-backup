/* office-picker.js — Phase 2: Agents Office scene + character picker + persistence.
 * Mounts the starnet-office canvas renderer into the dashboard's #office view,
 * adds a crew "shift" row (on/off + select), a searchable 101-character picker
 * grid built from REAL roster frames (rot_* preview, walk_* cycle on hover),
 * and persists assignments/shift state to localStorage.
 *
 * Card spec per ed's design pass: sprite frame (92x92 source, scaled) + name +
 * role/source + status badge. Badges are never painted statically: READY only
 * after the preview image actually loads; ON DUTY only when assigned.
 * Art (c) Andrew Sims — personal/non-commercial use per user decision 2026-11-20.
 */
(function (global) {
  'use strict';
  var BASE = '/starnet-office';
  var LS_KEY = 'starnetOffice.v1';
  var ACCENTS = {
    natrix: '#5ad0ff', ed: '#ffb347', edd: '#7cfc00', eddy: '#ff5ad0',
    didi: '#b48cff', dexter: '#ff6b57', friday: '#4de3c1', hermes: '#f5d76e'
  };
  var DEFAULT_ASSIGN = {
    /* animated skins only — a static sheet has no walk/sit frames and the body
       slides in a T-pose (that was ed/friday/natrix on the industrial_* set). */
    natrix: 'approved_endoskeleton', ed: 'approved_crthead', edd: 'approved_android',
    eddy: 'approved_capybara', didi: 'approved_animegirl', dexter: 'approved_drevil',
    friday: 'approved_baddie', hermes: 'approved_station_minion'
  };
  var S = { office: null, container: null, bots: [], roster: null, catalog: {},
            assignments: {}, active: {}, selected: 'dexter',
            query: '', filter: 'all', collapsed: false, built: false, buildOn: false,
            flowOn: false, mode: 'characters', theme: 'natrix', focusMode: false, _taskBaseline: null, _notice: null, _historyByBot: {}, handoffs: [] };

  function load() {
    try {
      var raw = global.localStorage.getItem(LS_KEY);
      if (raw) { var p = JSON.parse(raw);
        S.assignments = p.assignments || {}; S.active = p.active || {};
        S.selected = p.selected || 'dexter'; S.collapsed = !!p.collapsed; S.theme = p.theme || 'natrix'; S.focusMode = !!p.focusMode; }
    } catch (e) { /* private mode etc. — fall through to defaults */ }
    Object.keys(DEFAULT_ASSIGN).forEach(function (id) {
      if (!S.assignments[id]) S.assignments[id] = DEFAULT_ASSIGN[id];
      if (S.active[id] == null) S.active[id] = true;
    });
    /* self-heal: a saved pick on a static skin becomes an animated one (same bot,
     * deterministic pick) so nobody keeps sliding in a T-pose after an update */
    var repaired = false;
    Object.keys(S.assignments).forEach(function (id) {
      var c = charsById[S.assignments[id]];
      if (c && !isAnimatedChar(c)) { S.assignments[id] = animatedDefault(id) || S.assignments[id]; repaired = true; }
    });
    if (repaired) try { global.localStorage.setItem(LS_KEY, JSON.stringify({
      assignments: S.assignments, active: S.active, selected: S.selected, collapsed: S.collapsed, theme: S.theme, focusMode: S.focusMode })); } catch (e) {}
  }
  function save() {
    try { global.localStorage.setItem(LS_KEY, JSON.stringify({
      assignments: S.assignments, active: S.active,
      selected: S.selected, collapsed: S.collapsed, theme: S.theme, focusMode: S.focusMode })); } catch (e) {}
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function agents() {
    return S.bots.map(function (b) {
      return { id: b.name, name: cap(b.name), accent: ACCENTS[b.name] || '#9ab0c0',
               role: b.role || '', busy: !!b.busy, task: b.task || '', counts: b.counts || {}, active: b.active || null, last: b.last || null, last_error: b.last_error || null, queuePending: Number((b.counts||{}).pending)||0, queueProcessing: Number((b.counts||{}).processing)||0 };
    });
  }
  function hasWork(a){var t=String(a.task||'idle').toLowerCase();return !!(a.busy||a.queuePending>0||a.queueProcessing>0||['pending','queued','awaiting_approval','waiting_approval','processing','running','working','in_progress','executing'].indexOf(t)>=0);}
  function activeAgents() { return agents().filter(function (a) { return S.active[a.id] !== false; }); }
  function activeAssignments() {
    var m = {}; activeAgents().forEach(function (a) { if (S.assignments[a.id]) m[a.id] = S.assignments[a.id]; });
    return m;
  }
  function assignedAgent(cid) {
    var hit = null;
    Object.keys(S.assignments).forEach(function (aid) {
      if (S.assignments[aid] === cid && S.active[aid] !== false) hit = aid;
    });
    return hit;
  }

  /* ---------- styles (injected once; keeps app.html edits minimal) ---------- */
  function css() {
    if (document.getElementById('sn-office-css')) return;
    var st = document.createElement('style'); st.id = 'sn-office-css';
    st.textContent = [
      '.sn-panel{background:#101418;border:1px solid #232a33;border-radius:12px;overflow:hidden}',
      '.sn-head{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#0c1014;border-bottom:1px solid #232a33;flex-wrap:wrap}',
      '.sn-title{font-size:13px;letter-spacing:2px;color:#7dd3fc;font-weight:700;text-shadow:0 0 10px rgba(125,211,252,.5)}',
      '.sn-logo{height:22px;width:auto;border-radius:5px;background:#000;box-shadow:0 0 12px rgba(90,208,255,.55)}',
      '.sn-status{font-size:11px;color:#8a8870}',
      '.sn-head .sp{flex:1}',
      '.sn-btn{background:#171c22;color:#cfd6dd;border:1px solid #333c47;border-radius:6px;font-size:11px;padding:4px 10px;cursor:pointer}',
      '.sn-btn:hover{border-color:#5ad0ff;color:#fff}',
      '.sn-btn.sn-focus.on{background:#16271e;border-color:#34d399;color:#86efac;box-shadow:0 0 9px rgba(52,211,153,.15)}',
      '.sn-canvaswrap{padding:10px 14px 0}',
      '.sn-canvas{width:100%;height:430px;display:block;background:#070605;border:1px solid #2b2820;border-radius:8px}',
      '.sn-crew{display:flex;gap:8px;padding:10px 14px;flex-wrap:wrap}',
      '.sn-chip{display:flex;align-items:center;gap:7px;background:#151a20;border:1px solid #2a323d;border-radius:20px;padding:5px 10px;cursor:pointer;font-size:12px;color:#cfd6dd;transition:border-color .15s,transform .15s}',
      '.sn-chip:hover{transform:translateY(-1px)}',
      '.sn-chip.sel{border-color:var(--ac,#5ad0ff);box-shadow:0 0 0 1px var(--ac,#5ad0ff)}',
      '.sn-chip.off{opacity:.45}',
      '.sn-dot{width:9px;height:9px;border-radius:50%;background:var(--ac,#9ab);box-shadow:0 0 6px var(--ac,#9ab)}',
      '.sn-chip .who{font-weight:600}',
      '.sn-chip .as{color:#8a94a0;font-size:10px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sn-chip .busy{color:#7dd3fc;font-size:9px}',
      '.sn-workboard{margin:0 14px 10px;padding:10px;background:#0d1217;border:1px solid #26313b;border-radius:9px}',
      '.sn-wb-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}',
      '.sn-wb-title{font-size:10px;letter-spacing:.15em;color:#9adcb0;font-weight:700}',
      '.sn-wb-totals{font-size:9px;color:#8a94a0}',
      '.sn-wb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:7px}',
      '.sn-wb-agent{min-width:0;padding:8px;background:#141a20;border:1px solid #28323d;border-radius:7px}',
      '.sn-wb-row{display:flex;align-items:center;gap:6px;justify-content:space-between}',
      '.sn-wb-name{font-size:11px;color:#e6e8ea;font-weight:700}',
      '.sn-wb-state{font-size:8px;letter-spacing:.1em;color:#9aa4af}',
      '.sn-wb-state.processing{color:#5ad0ff}.sn-wb-state.pending{color:#fbbf24}.sn-wb-state.failed{color:#fb7185}.sn-wb-state.done{color:#34d399}',
      '.sn-wb-summary{font-size:9px;color:#8a94a0;overflow-wrap:anywhere;min-height:13px;margin:5px 0}',
      '.sn-wb-counts{display:flex;gap:8px;flex-wrap:wrap;font-size:8px;color:#697783}',
      '.sn-wb-track{height:3px;background:#252e38;border-radius:4px;overflow:hidden;margin-top:7px}',
      '.sn-wb-track i{display:block;width:35%;height:100%;background:#5ad0ff;animation:sn-wb-pulse 1.5s ease-in-out infinite alternate}',
      '.sn-wb-track.pending i{width:100%;background:#d6a84a;animation:none;opacity:.6}',
      '@keyframes sn-wb-pulse{from{transform:translateX(-35%);opacity:.45}to{transform:translateX(190%);opacity:1}}',
      '.sn-wb-collab{font-size:9px;color:#8a94a0;margin-top:8px;padding-top:7px;border-top:1px solid #222c35;line-height:1.5}',
      '.sn-wb-toast{display:none;margin-top:8px;padding:7px 9px;border-radius:6px;font-size:10px;background:#14251d;border:1px solid #28543d;color:#9be4b6}',
      '.sn-wb-toast.show{display:block}.sn-wb-toast.fail{background:#2a171a;border-color:#63333a;color:#ffabb3}',
      '.sn-pwr{background:none;border:none;color:#8a94a0;cursor:pointer;font-size:13px;padding:0 2px}',
      '.sn-pwr:hover{color:#fff}',
      '.sn-tools{display:flex;gap:8px;padding:0 14px 10px;align-items:center;flex-wrap:wrap}',
      '.sn-search{flex:1;min-width:160px;background:#0c1014;border:1px solid #2a323d;border-radius:6px;color:#cfd6dd;font-size:12px;padding:6px 10px}',
      '.sn-sel{background:#0c1014;border:1px solid #2a323d;border-radius:6px;color:#cfd6dd;font-size:12px;padding:5px 8px}',
      '.sn-count{font-size:11px;color:#8a94a0}',
      '.sn-gh{grid-column:1/-1;display:flex;justify-content:space-between;align-items:baseline;font-size:9px;letter-spacing:.12em;color:#6b7683;padding-top:8px;border-bottom:1px solid #1d242c;margin-bottom:2px}',
      '.sn-ghc{color:#5ad0ff;letter-spacing:.04em}',
      '.sn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:10px;padding:0 14px 14px;max-height:340px;overflow-y:auto}',
      '.sn-card{background:#141920;border:1px solid #262e39;border-radius:10px;padding:8px 6px 7px;text-align:center;cursor:pointer;position:relative;transition:transform .12s,border-color .12s,box-shadow .12s}',
      '.sn-card:hover{transform:translateY(-3px);border-color:#4a5563;box-shadow:0 6px 16px rgba(0,0,0,.45)}',
      '.sn-card.duty{border-color:var(--ac,#34d399)}',
      '.sn-card.static{opacity:.72;border-style:dashed}',
      '.sn-card img{width:64px;height:64px;object-fit:contain;image-rendering:pixelated;display:block;margin:0 auto 4px}',
      '.sn-card .nm{font-size:11px;color:#e6e8ea;font-weight:600;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sn-card .rl{font-size:9px;color:#7d8794;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sn-badge{display:inline-block;margin-top:4px;font-size:8px;letter-spacing:1px;border-radius:8px;padding:2px 7px;background:#1c232c;color:#69737f}',
      '.sn-badge.ready{background:#12241c;color:#34d399}',
      '.sn-badge.duty{background:#0f2a22;color:#34d399;font-weight:700}',
      '.sn-badge.noart{background:#2a1414;color:#f87171}',
      '.sn-hint{font-size:10px;color:#69737f;padding:0 14px 10px}',
      '.sn-collapsed .sn-canvaswrap,.sn-collapsed .sn-crew,.sn-collapsed .sn-workboard,.sn-collapsed .sn-tools,.sn-collapsed .sn-grid,.sn-collapsed .sn-hint{display:none}',
      /* BUILD MODE palette (station editor) */
      '.sn-palette{flex-basis:100%;min-width:0;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:2px 0 8px}',
      '.sn-palette[hidden]{display:none}',
      '.sn-pbtn{background:#171c22;color:#cfd6dd;border:1px solid #333c47;border-radius:6px;font-size:11px;padding:4px 9px;cursor:pointer}',
      '.sn-pbtn:hover{border-color:#5ad0ff;color:#fff}',
      '.sn-pbtn.on{background:#12241c;border-color:#34d399;color:#34d399}',
      '.sn-pcount{font-size:10px;color:#69737f;margin-left:auto}',
      /* LAYOUT PRESETS panel (scrollable card list) */
      '.sn-presets,.sn-themes{flex-basis:100%;min-width:0;max-height:430px;overflow-y:auto;overflow-x:hidden;padding:2px 6px 8px 0;scrollbar-width:thin}',
      '.sn-presets[hidden],.sn-themes[hidden]{display:none}',
      '.sn-ps-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:#8a94a0;padding:2px 0 6px}',
      '.sn-ps-head strong{font-size:11px;letter-spacing:.12em;color:#5ad0ff}',
      '.sn-ps-bar{display:flex;gap:6px;flex-wrap:wrap}',
      '.sn-ps-sub{display:block;width:100%;font-size:10px;color:#69737f;margin-top:4px}',
      '.sn-ps-card{background:#141920;border:1px solid #262e39;border-radius:10px;padding:9px;margin:0 0 10px;text-align:left}',
      '.sn-ps-nm{font-size:12px;color:#e6e8ea;font-weight:600}',
      '.sn-ps-ds{font-size:10.5px;color:#7d8794;line-height:1.45;margin:4px 0 8px}',
      '.sn-ps-thumb{border:1px solid #232a33;background:#07070d}',
      '.sn-ps-card .sn-pbtn{margin-top:2px}',
      '.sn-strip{display:flex;flex-direction:column;gap:4px;overflow-y:auto;overflow-x:hidden;flex:1 1 auto;min-width:0;max-height:190px;padding:2px 4px 2px 0;scrollbar-width:thin}',
      '.sn-tier{font-size:9px;letter-spacing:.1em;color:#6b7683;padding-top:3px}',
      '.sn-cat{font-size:9px;letter-spacing:.08em;color:#5ad0ff;padding-top:2px}',
      '.sn-chiprow{display:flex;flex-wrap:wrap;gap:4px}',
      '.sn-pchip{display:flex;flex-direction:column;align-items:center;gap:2px;background:#141920;border:1px solid #262e39;border-radius:8px;padding:4px 5px;cursor:pointer;min-width:50px}',
      '.sn-pchip:hover{border-color:#4a5563}',
      '.sn-pchip.sel{border-color:#34d399;box-shadow:0 0 0 1px #34d399}',
      '.sn-pchip img{height:26px;max-width:46px;object-fit:contain;image-rendering:pixelated}',
      '.sn-pnm{font-size:9px;color:#8a94a0}',
      '.sn-pbtn.dim{opacity:.4;cursor:default}',
      '.sn-prow{display:flex;gap:4px;align-items:center;flex-wrap:wrap;flex-basis:100%;padding-top:2px}',
      '.sn-plab{font-size:9px;color:#7d8794;letter-spacing:1px;text-transform:uppercase;margin-right:2px}',
      '.sn-swatch{width:16px;height:16px;border-radius:4px;border:1px solid #333c47;cursor:pointer;padding:0}',
      '.sn-swatch.sel{border-color:#fff;box-shadow:0 0 0 1px #fff}',
      '.sn-mini{background:#171c22;color:#9aa4af;border:1px solid #2b333d;border-radius:5px;font-size:9px;padding:2px 6px;cursor:pointer}',
      '.sn-mini.sel{border-color:#34d399;color:#34d399}',
      '.sn-btn.on{background:#12241c;border-color:#34d399;color:#34d399}',
      '.sn-topbar{flex-basis:100%;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-bottom:4px;border-bottom:1px solid #1d242c}',
      '.sn-btitle{font-size:10px;letter-spacing:.14em;color:#9adcb0;font-weight:700}',
      '.sn-readout{font-size:9px;letter-spacing:.08em;color:#6b7683}',
      '.sn-spacer{flex:1}',
      '.sn-tabs{flex-basis:100%;display:flex;gap:4px;padding:2px 0}',
      '.sn-tab{background:#10151a;color:#8a94a0;border:1px solid #232b34;border-radius:6px;font-size:10px;letter-spacing:.1em;padding:3px 10px;cursor:pointer}',
      '.sn-tab.on{background:#12241c;border-color:#34d399;color:#34d399}',
      '.sn-insp{flex-basis:100%;background:#10151a;border:1px solid #232b34;border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:4px}',
      '.sn-insp-h{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#e6e8ea}',
      '.sn-insp-m{font-size:9px;color:#7d8794;line-height:1.35}',
      '.sn-num{width:44px;background:#0c1014;border:1px solid #2a323d;border-radius:5px;color:#cfd6dd;font-size:10px;padding:3px 5px}',
      '.sn-note{flex-basis:100%;font-size:9px;color:#69737f;line-height:1.35}',
      '.sn-psearch{flex:1;min-width:200px}',
      /* StarNet station skin: the office controls are part of the same CRT
       * cabinet as the source renderer, not a separate rounded dashboard. */
      '.sn-panel{--ph:#8b5cf6;--dim:#51406f;background:#0a0712 !important;border:2px solid #5b3c91 !important;border-radius:0 !important;box-shadow:inset 0 0 0 1px #1a1030,0 0 24px rgba(139,92,246,.18);font-family:VT323,"Courier New",monospace !important}',
      '.sn-head{background:linear-gradient(180deg,#1a1030,#0b0715) !important;border-bottom:2px solid #5b3c91 !important;padding:8px 12px !important}',
      '.sn-title{color:#d8c7ff !important;font-size:16px !important;letter-spacing:3px !important;text-shadow:0 0 10px rgba(139,92,246,.8) !important}',
      '.sn-status,.sn-count,.sn-hint,.sn-readout,.sn-note,.sn-ps-sub{color:#9d8bbb !important}',
      '.sn-btn,.sn-pbtn,.sn-tab,.sn-mini{background:linear-gradient(180deg,#1c1233,#0b0715) !important;border:1px solid #694ca3 !important;border-radius:0 !important;color:#d1c4ef !important;font-family:inherit !important;letter-spacing:1px !important}',
      '.sn-btn:hover,.sn-pbtn:hover,.sn-tab:hover,.sn-mini:hover{border-color:#67e8f9 !important;color:#e9feff !important;box-shadow:0 0 10px rgba(103,232,249,.35) !important}',
      '.sn-btn.on,.sn-pbtn.on,.sn-tab.on,.sn-mini.sel{background:#302052 !important;border-color:#67e8f9 !important;color:#d9fbff !important}',
      '.sn-canvas{background:#07050d !important;border:2px solid #513878 !important;border-radius:0 !important;box-shadow:inset 0 0 22px #000,0 0 18px rgba(139,92,246,.18)}',
      '.sn-chip,.sn-card,.sn-ps-card,.sn-insp{background:#0d0918 !important;border:1px solid #513878 !important;border-radius:0 !important;color:#d7d0ef !important;box-shadow:inset 0 0 14px rgba(0,0,0,.55)}',
      '.sn-chip.sel,.sn-card.duty{border-color:#67e8f9 !important;box-shadow:inset 0 0 0 1px #67e8f9,0 0 12px rgba(103,232,249,.28) !important}',
      '.sn-search,.sn-sel,.sn-num{background:#040208 !important;border:1px solid #694ca3 !important;border-radius:0 !important;color:#e8e1ff !important;font-family:inherit !important}',
      '.sn-gh,.sn-tier{color:#9d8bbb !important;border-bottom-color:#30204f !important}.sn-ghc,.sn-cat,.sn-btitle{color:#67e8f9 !important}',
      '.sn-card .nm,.sn-ps-nm,.sn-insp-h{color:#eee9ff !important}.sn-card .rl,.sn-ps-ds,.sn-insp-m{color:#9d8bbb !important}',
      '.sn-badge.ready,.sn-badge.duty{background:#27204a !important;color:#8be9fd !important;border-radius:0 !important}',
      /* Build-catalog previews expand above neighbouring controls instead of
       * cropping large furniture art inside the small equipment rail. */
      '.sn-pchip{position:relative;overflow:visible;transition:transform .14s ease,border-color .14s;z-index:1}',
      '.sn-pchip:hover{transform:scale(1.65);z-index:20;background:#171025 !important;border-color:#67e8f9 !important;box-shadow:0 0 18px rgba(103,232,249,.4)}',
      '.sn-pchip:hover img{height:52px;max-width:92px}.sn-pchip:hover .sn-pnm{max-width:100px;white-space:normal;color:#e9feff}',
      /* Theme variables and variants. Natrix is the default; no green is forced. */
      '.sn-panel[data-theme="natrix"]{--th-bg:#0a0712;--th-panel:#0d0918;--th-edge:#5b3c91;--th-field:#040208;--th-main:#d8c7ff;--th-sub:#9d8bbb;--th-hit:#67e8f9}',
      '.sn-panel[data-theme="midnight"]{--th-bg:#060b16;--th-panel:#091225;--th-edge:#315b91;--th-field:#02060d;--th-main:#bddcff;--th-sub:#7f9cc4;--th-hit:#60a5fa}',
      '.sn-panel[data-theme="ember"]{--th-bg:#13070a;--th-panel:#1a0b10;--th-edge:#a34b67;--th-field:#090204;--th-main:#ffd1dc;--th-sub:#c38a9b;--th-hit:#fb7185}',
      '.sn-panel[data-theme]{background:var(--th-bg)!important;border-color:var(--th-edge)!important}.sn-panel[data-theme] .sn-head{background:linear-gradient(180deg,var(--th-panel),var(--th-bg))!important;border-color:var(--th-edge)!important}.sn-panel[data-theme] .sn-title,.sn-panel[data-theme] .sn-ghc,.sn-panel[data-theme] .sn-cat,.sn-panel[data-theme] .sn-btitle{color:var(--th-main)!important}.sn-panel[data-theme] .sn-status,.sn-panel[data-theme] .sn-count,.sn-panel[data-theme] .sn-hint,.sn-panel[data-theme] .sn-readout,.sn-panel[data-theme] .sn-note,.sn-panel[data-theme] .sn-ps-sub,.sn-panel[data-theme] .sn-gh,.sn-panel[data-theme] .sn-tier,.sn-panel[data-theme] .sn-card .rl,.sn-panel[data-theme] .sn-ps-ds,.sn-panel[data-theme] .sn-insp-m{color:var(--th-sub)!important}.sn-panel[data-theme] .sn-btn,.sn-panel[data-theme] .sn-pbtn,.sn-panel[data-theme] .sn-tab,.sn-panel[data-theme] .sn-mini,.sn-panel[data-theme] .sn-search,.sn-panel[data-theme] .sn-sel,.sn-panel[data-theme] .sn-num{border-color:var(--th-edge)!important}.sn-panel[data-theme] .sn-chip,.sn-panel[data-theme] .sn-card,.sn-panel[data-theme] .sn-ps-card,.sn-panel[data-theme] .sn-insp{background:var(--th-panel)!important;border-color:var(--th-edge)!important}.sn-panel[data-theme] .sn-search,.sn-panel[data-theme] .sn-sel,.sn-panel[data-theme] .sn-num{background:var(--th-field)!important;color:var(--th-main)!important}.sn-panel[data-theme] .sn-btn:hover,.sn-panel[data-theme] .sn-pbtn:hover,.sn-panel[data-theme] .sn-tab:hover,.sn-panel[data-theme] .sn-mini:hover,.sn-panel[data-theme] .sn-chip.sel,.sn-panel[data-theme] .sn-card.duty{border-color:var(--th-hit)!important;box-shadow:0 0 12px color-mix(in srgb,var(--th-hit) 35%,transparent)!important}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------- picker grid ---------- */
  function walkFrames(c) {
    var w = c.tracks && c.tracks.walk; if (!w) return null;
    var dirs = Object.keys(w); if (!dirs.length) return null;
    var fr = w.south || w[dirs[0]];
    return (fr && fr.length > 1) ? fr : null;
  }
  function badgeFor(card, c) {
    var b = card.querySelector('.sn-badge');
    var aid = assignedAgent(c.id);
    card.classList.toggle('duty', !!aid);
    if (aid) {
      b.className = 'sn-badge duty';
      b.textContent = 'ON DUTY · ' + cap(aid);
      card.style.setProperty('--ac', ACCENTS[aid] || '#34d399');
    } else if (card.dataset.art === 'ok') {
      b.className = 'sn-badge ready'; b.textContent = 'READY';
      card.style.removeProperty('--ac');
    } else if (card.dataset.art === 'bad') {
      b.className = 'sn-badge noart'; b.textContent = 'NO ART';
    } else { b.className = 'sn-badge'; b.textContent = '…'; }
  }
  /* Lazy-load picker previews: don't set img.src until the card nears the grid
   * viewport — cold load fetched all 101 up front and saturated the main thread
   * (~14s to READY). */
  var gridIO = null;
  function ensureGridIO(grid) {
    if (gridIO || !global.IntersectionObserver) return gridIO;
    gridIO = new global.IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (en.isIntersecting) { var im = en.target; im.src = im.dataset.src; gridIO.unobserve(im); }
      });
    }, { root: grid, rootMargin: '240px 0px' });
    return gridIO;
  }
  function buildGrid() {
    var grid = S.container.querySelector('.sn-grid'); if (!grid) return;
    grid.innerHTML = '';
    var io = ensureGridIO(grid);
    var q = S.query.toLowerCase();
    /* characters ORGANISED like the original picker: shelves per source, each
       shelf's cards sorted A→Z, with a live count on the shelf header. */
    var SHELF_LABEL = {
      sprites: 'APPROVED · SPRITES', 'agent-animation-0914': 'FULL ANIMATION SETS',
      demo: 'DEMO SETS', other: 'OTHER'
    };
    var matches = S.roster.filter(function (c) {
      if (q && c.label.toLowerCase().indexOf(q) < 0 && c.id.toLowerCase().indexOf(q) < 0) return false;
      if (S.filter === 'animated' && !isAnimatedChar(c)) return false;
      if (S.filter === 'duty' && !assignedAgent(c.id)) return false;
      return true;
    });
    var groups = {};
    matches.forEach(function (c) { var k = c.source || 'other'; (groups[k] = groups[k] || []).push(c); });
    var shown = 0;
    Object.keys(groups).sort().forEach(function (k) {
      var list = groups[k].slice().sort(function (a, b) { return a.label.localeCompare(b.label); });
      if (!list.length) return;
      var h = document.createElement('div'); h.className = 'sn-gh';
      h.textContent = SHELF_LABEL[k] || String(k).toUpperCase();
      var hc = document.createElement('span'); hc.className = 'sn-ghc';
      hc.textContent = list.length + (list.length === 1 ? ' character' : ' characters');
      h.appendChild(hc); grid.appendChild(h);
      list.forEach(function (c) {
      shown++;
      var card = document.createElement('div'); card.className = 'sn-card' + (isAnimatedChar(c) ? '' : ' static'); card.dataset.cid = c.id;
      var img = document.createElement('img');
      img.loading = 'lazy'; img.alt = c.label; img.width = 64; img.height = 64;
      /* card height keyed off the roster's `scale` (101/101 coverage, hermes's
       * phase-2 ask) but BOUNDED so the grid stays uniform: 0.25 -> 56px,
       * mid -> 60px, 0.67 -> 64px. sourceStandingHeight is 63/101 only, so it
       * is deliberately not used (would silently shrink 38 cards). */
      var sc = (typeof c.scale === 'number' && c.scale > 0) ? c.scale : 0.25;
      var ih = sc <= 0.25 ? 56 : (sc <= 0.6 ? 60 : 64);
      img.style.height = ih + 'px'; img.style.width = 'auto';
      img.dataset.src = BASE + '/' + c.preview;
      img.onload = function () { card.dataset.art = 'ok'; badgeFor(card, c); };
      img.onerror = function () { card.dataset.art = 'bad'; badgeFor(card, c); };
      if (io) io.observe(img); else img.src = img.dataset.src;
      var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.label; nm.title = c.id;
      var rl = document.createElement('div'); rl.className = 'rl';
      rl.textContent = (c.source === 'agent-animation-0914' ? 'full-anim' : c.source) + (c.animated ? ' · animated' : ' · static');
      var bd = document.createElement('span'); bd.className = 'sn-badge'; bd.textContent = '…';
      card.appendChild(img); card.appendChild(nm); card.appendChild(rl); card.appendChild(bd);
      /* hover: lift (CSS) + walk cycle for animated chars */
      var wf = c.animated ? walkFrames(c) : null, hv = null, i = 0;
      if (wf) {
        var walkStart = 0, walking = true;
        card.addEventListener('mouseenter', function () {
          walkStart = performance.now();
          walking = true;
          requestAnimationFrame(function tickWalk() {
            if (!walking) return;
            var now = performance.now();
            if (now - walkStart >= 180) {
              i = (i + 1) % wf.length;
              img.src = BASE + '/' + wf[i];
              walkStart = now;
            }
            requestAnimationFrame(tickWalk);
          });
        });
        card.addEventListener('mouseleave', function () {
          walking = false;
          clearInterval(hv); hv = null;
          img.src = BASE + '/' + c.preview;
        });
      }
      card.addEventListener('click', function () { assign(c.id); });
      grid.appendChild(card);
      if (card.dataset.art) badgeFor(card, c);
      });
    });
    var cnt = S.container.querySelector('.sn-count');
    if (cnt) cnt.textContent = shown + ' / ' + S.roster.length + ' characters';
  }
  function refreshBadges() {
    var cards = S.container.querySelectorAll('.sn-card');
    cards.forEach(function (card) {
      var c = charsById[card.dataset.cid]; if (c) badgeFor(card, c);
    });
  }
  var charsById = {};

  /* ---------- crew row ---------- */
  function buildCrew() {
    var row = S.container.querySelector('.sn-crew'); if (!row) return;
    row.innerHTML = '';
    agents().forEach(function (a) {
      var chip = document.createElement('div');
      chip.className = 'sn-chip' + (S.selected === a.id ? ' sel' : '') + (S.active[a.id] === false ? ' off' : '');
      chip.style.setProperty('--ac', a.accent);
      chip.title = a.name + ' — ' + a.role + ' (click to select, ⏻ toggles shift)';
      var dot = document.createElement('span'); dot.className = 'sn-dot';
      var who = document.createElement('span'); who.className = 'who'; who.textContent = a.name;
      var as = document.createElement('span'); as.className = 'as';
      var cid = S.assignments[a.id];
      as.textContent = cid ? ((charsById[cid] || {}).label || cid) : 'unassigned';
      chip.appendChild(dot); chip.appendChild(who); chip.appendChild(as);
      if (a.busy || a.queueProcessing>0) { var bz = document.createElement('span'); bz.className = 'busy'; bz.textContent = '● WORKING'; chip.appendChild(bz); }
      else if (a.queuePending>0 || a.task==='pending' || a.task==='queued') { var qz = document.createElement('span'); qz.className = 'busy'; qz.textContent = '● QUEUED'; chip.appendChild(qz); }
      var pwr = document.createElement('button'); pwr.className = 'sn-pwr'; pwr.textContent = '⏻';
      pwr.title = 'toggle ' + a.name + ' on/off shift';
      pwr.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if(S.active[a.id]!==false&&hasWork(a)){setHint(a.name+' cannot be taken off shift while work is queued or running.');return;}
        S.active[a.id] = S.active[a.id] === false;
        save(); syncScene(); buildCrew(); refreshBadges();
        if (S.filter === 'duty') buildGrid();
      });
      chip.appendChild(pwr);
      chip.addEventListener('click', function () {
        S.selected = a.id; save(); buildCrew();
        setHint('Assigning for ' + a.name + ' — click a character card.');
      });
      row.appendChild(chip);
    });
  }
  function taskStatus(a){var c=a.counts||{},t=String(a.task||'idle').toLowerCase();if(a.busy||Number(c.processing)>0)return 'processing';if(Number(c.pending)>0||t==='pending'||t==='queued')return 'pending';if(Number(c.stale)>0||t==='stale')return 'stale';if(t==='processing')return 'processing';if(Number(c.failed)>0&&a.last&&a.last.status==='failed')return 'failed';if(a.last&&a.last.status==='done')return 'done';return t==='unknown'?'unknown':'idle';}
  function showTaskNotice(message,failed){
    S._notice={message:message,failed:!!failed,until:Date.now()+9000};var el=S.container&&S.container.querySelector('.sn-wb-toast');if(el){el.textContent=message;el.classList.toggle('fail',!!failed);el.classList.add('show');}if(S._toastTimer)clearTimeout(S._toastTimer);S._toastTimer=setTimeout(function(){S._notice=null;var live=S.container&&S.container.querySelector('.sn-wb-toast');if(live)live.classList.remove('show');},9000);
    if(global.Notification&&global.Notification.permission==='granted'){try{new global.Notification(failed?'Hermes task failed':'Hermes task completed',{body:message,tag:'hermes-office-task'});}catch(e){}}
  }
  function trackTaskChanges(list){
    if(!S._taskBaseline){S._taskBaseline={};list.forEach(function(a){var c=a.counts||{};S._taskBaseline[a.name]={done:Number(c.done)||0,failed:Number(c.failed)||0};});return;}
    list.forEach(function(a){var c=a.counts||{},now={done:Number(c.done)||0,failed:Number(c.failed)||0},old=S._taskBaseline[a.name];if(old){var d=now.done-old.done,f=now.failed-old.failed;if(d>0)showTaskNotice(cap(a.name)+' completed '+d+' task'+(d===1?'':'s')+'.',false);if(f>0)showTaskNotice(cap(a.name)+' reported '+f+' failed task'+(f===1?'':'s')+'. Check its task log.',true);}S._taskBaseline[a.name]=now;});
  }
  function buildWorkboard(){
    var box=S.container&&S.container.querySelector('.sn-workboard');if(!box)return;
    var crew=agents(),handoffs=S.handoffs||[],tot={pending:0,processing:0,done:0,failed:0,stale:0},workers=0,dispatch=false;
    crew.forEach(function(a){var c=a.counts||{};Object.keys(tot).forEach(function(k){tot[k]+=Number(c[k])||0;});if(a.busy||Number(c.processing)>0)workers++;if(a.id==='natrix'&&a.active&&String(a.active.kind||'').toLowerCase()==='dispatch')dispatch=true;});
    box.innerHTML='';var head=document.createElement('div');head.className='sn-wb-head';
    var title=document.createElement('span');title.className='sn-wb-title';title.textContent='LIVE TASK BOARD';head.appendChild(title);
    if(global.Notification){var alertBtn=document.createElement('button');alertBtn.className='sn-mini';alertBtn.textContent=global.Notification.permission==='granted'?'DESKTOP ALERTS ON':'ENABLE DESKTOP ALERTS';alertBtn.addEventListener('click',function(){if(global.Notification.permission==='granted'){alertBtn.textContent='DESKTOP ALERTS ON';return;}global.Notification.requestPermission().then(function(v){alertBtn.textContent=v==='granted'?'DESKTOP ALERTS ON':'ALERTS BLOCKED';});});head.appendChild(alertBtn);}
    var totals=document.createElement('span');totals.className='sn-wb-totals';totals.textContent=tot.pending+' QUEUED  ·  '+tot.processing+' RUNNING  ·  '+tot.done+' DONE  ·  '+tot.failed+' FAILED';head.appendChild(totals);box.appendChild(head);
    var grid=document.createElement('div');grid.className='sn-wb-grid';
    crew.forEach(function(a){var c=a.counts||{},state=taskStatus(a),card=document.createElement('div');card.className='sn-wb-agent';
      var row=document.createElement('div');row.className='sn-wb-row';var name=document.createElement('span');name.className='sn-wb-name';name.textContent=a.name;name.style.color=a.accent;row.appendChild(name);
      var badge=document.createElement('span');badge.className='sn-wb-state '+state;badge.textContent=state.toUpperCase();row.appendChild(badge);card.appendChild(row);
      var summary=document.createElement('div');summary.className='sn-wb-summary';var active=a.active&&a.active.summary? a.active.summary:'';var kind=a.active&&a.active.kind?a.active.kind:(a.last&&a.last.kind?a.last.kind:'');summary.textContent=active|| (kind?kind.replace(/[_-]/g,' '):'No current task');card.appendChild(summary);
      var counts=document.createElement('div');counts.className='sn-wb-counts';counts.textContent='Q '+(c.pending||0)+'  ·  RUN '+(c.processing||0)+'  ·  ✓ '+(c.done||0)+'  ·  ! '+(c.failed||0);card.appendChild(counts);
      var histBtn=document.createElement('button');histBtn.className='sn-mini';histBtn.textContent='TASK LOG';histBtn.style.marginTop='6px';histBtn.addEventListener('click',function(ev){ev.stopPropagation();histBtn.textContent='LOADING…';fetch('/bot-tasks?bot='+encodeURIComponent(a.id)+'&status=all&limit=5').then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(d){S._historyByBot[a.id]=(d.tasks||[]);buildWorkboard();}).catch(function(){histBtn.textContent='LOG UNAVAILABLE';});});card.appendChild(histBtn);
      var hist=S._historyByBot[a.id];if(hist){var hbox=document.createElement('div');hbox.className='sn-wb-summary';if(!hist.length)hbox.textContent='No task records returned for this agent.';else hist.forEach(function(task){var line=document.createElement('div');line.textContent='#'+task.id+' · '+String(task.kind||'task')+' · '+String(task.status||'unknown')+(task.summary?' · '+task.summary:'');hbox.appendChild(line);if(task.result&&Array.isArray(task.result.children)){task.result.children.forEach(function(child){var sub=document.createElement('div');sub.style.paddingLeft='12px';sub.style.color=child.status==='done'?'#83cfa5':'#f0a0a8';var cr=child.result||{};var detail=cr.summary||cr.saved||(cr.source_count?cr.source_count+' sources':'');sub.textContent='↳ '+cap(child.bot)+' · '+String(child.status||'unknown')+(detail?' · '+String(detail).slice(0,100):'')+(child.error?' · '+String(child.error).slice(0,80):'');hbox.appendChild(sub);});}});card.appendChild(hbox);}
      if(state==='processing'||state==='pending'){var track=document.createElement('div');track.className='sn-wb-track '+state;var fill=document.createElement('i');track.appendChild(fill);card.appendChild(track);}
      if(a.last_error){var err=document.createElement('div');err.className='sn-wb-summary';err.style.color='#fb8792';err.textContent='Latest error: '+String(a.last_error).slice(0,110);card.appendChild(err);}
      grid.appendChild(card);
    });box.appendChild(grid);
    if(handoffs.length){handoffs.forEach(function(h){var collab=document.createElement('div');collab.className='sn-wb-collab';var parts=(h.tasks||[]).map(function(t){return cap(t.bot)+' / '+String(t.kind||'task')+' ['+String(t.status||'unknown')+']';});var summaries=(h.tasks||[]).map(function(t){return t.summary;}).filter(Boolean);collab.textContent='CONFIRMED HANDOFF '+String(h.route_key||'').slice(0,12)+' · '+parts.join(' → ')+(summaries.length?' · '+summaries[0]:'');box.appendChild(collab);});}
    else{var collab=document.createElement('div');collab.className='sn-wb-collab';if(dispatch)collab.textContent='ORCHESTRATION · Natrix reports a dispatch, but the linked specialist task is not currently visible.';else if(workers>1)collab.textContent='TEAM ACTIVITY · '+workers+' agents report active work. No shared route key is currently exposed for these jobs.';else collab.textContent='COLLABORATION · Waiting for a confirmed Hermes dispatch or shared task link. No work is assigned by this visual board.';box.appendChild(collab);}
    var foot=document.createElement('div');foot.className='sn-wb-totals';foot.textContent='Activity bars show queued/running state only. Hermes does not currently publish percentage progress; confirmed handoffs use the router shared route key.';foot.style.marginTop='6px';box.appendChild(foot);
    var toast=document.createElement('div');toast.className='sn-wb-toast';toast.setAttribute('aria-live','polite');if(S._notice&&S._notice.until>Date.now()){toast.textContent=S._notice.message;toast.classList.add('show');toast.classList.toggle('fail',S._notice.failed);}else if(S._notice){S._notice=null;}box.appendChild(toast);
  }
  function setHint(t) { var h = S.container.querySelector('.sn-hint'); if (h) h.textContent = t; }

  /* ---------- top-level sections: characters · build · presets · flow ---------- */
  function setMode(m) {
    S.mode = m;
    if (m === 'build') { S.buildOn = true; if (S.office) S.office.setBuildMode(true); }
    if (m === 'flow') { S.flowOn = true; if (S.office) S.office.setWorkflowPreview(true); }
    else if (S.office) S.office.setWorkflowPreview(false);
    applyMode();
  }
  function setTheme(theme) {
    S.theme = theme || 'natrix';
    var panel = S.container && S.container.querySelector('.sn-panel');
    if (panel) panel.dataset.theme = S.theme;
    save();
  }
  function renderThemes() {
    var box = S.container.querySelector('.sn-themes'); if (!box) return;
    box.innerHTML = '<div class="sn-ps-head"><strong>OFFICE THEMES</strong><span class="sn-ps-sub">Choose the station palette. Your choice stays saved here.</span></div>';
    [{id:'natrix',name:'NATRIX',desc:'Purple cabinet with cyan instrument highlights'},
     {id:'midnight',name:'MIDNIGHT',desc:'Deep navy station with electric blue controls'},
     {id:'ember',name:'EMBER',desc:'Dark plum station with rose signal lights'}].forEach(function(t){
      var card=document.createElement('div'); card.className='sn-ps-card';
      card.innerHTML='<div class="sn-ps-nm">'+t.name+'</div><div class="sn-ps-ds">'+t.desc+'</div>';
      var btn=document.createElement('button'); btn.className='sn-pbtn'+(S.theme===t.id?' on':''); btn.textContent=S.theme===t.id?'ACTIVE':'APPLY';
      btn.addEventListener('click',function(){setTheme(t.id);renderThemes();}); card.appendChild(btn); box.appendChild(card);
    });
  }
  function applyMode() {
    var m = S.mode || 'characters';
    var c = S.container;
    function show(sel, on) { var el = c.querySelector(sel); if (el) { el.style.display = on ? '' : 'none'; el.hidden = !on; } }
    show('.sn-crew', m === 'characters');
    show('.sn-grid', m === 'characters');
    show('.sn-search', m === 'characters');
    show('.sn-sel', m === 'characters');
    show('.sn-themes', m === 'themes');
    show('.sn-palette', m === 'build');
    show('.sn-presets', m === 'presets');
    if (m !== 'build') { var p = c.querySelector('.sn-palette'); if (p) p.hidden = true; }
    else if (S.buildOn) { var p2 = c.querySelector('.sn-palette'); if (p2) p2.hidden = false; }
    c.querySelectorAll('.sn-mode').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
    var bb = c.querySelector('.sn-build'), fb = c.querySelector('.sn-flow');
    if (bb) bb.classList.toggle('on', m === 'build');
    if (fb) fb.classList.toggle('on', m === 'flow');
    if (m === 'presets') renderPresets();
    if (m === 'themes') renderThemes();
    setHint(m === 'characters' ? 'CHARACTERS · pick a crew chip, then a character card. ⏻ toggles a shift.' :
            m === 'build' ? 'BUILD · choose a section tab below the canvas.' :
            m === 'presets' ? 'PRESETS · arm a layout kit, then click the deck to stamp it.' :
            m === 'themes' ? 'THEMES · choose a saved visual palette for your office.' :
            'FLOW · dry-run: INBOX → ENGINEER → TESTER → LOOP (≤3) → OUTBOX. No agent runs, nothing is spent.');
  }
  function renderPresets() {
    var box = S.container.querySelector('.sn-presets'); if (!box || !S.office) return;
    box.innerHTML = '';
    var head = document.createElement('div'); head.className = 'sn-ps-head';
    head.innerHTML = '<strong>LAYOUT PRESETS</strong>' +
      '<div class="sn-ps-bar">' +
      '<button class="sn-pbtn" id="snPsSoftware">SET UP SOFTWARE STUDIO</button>' +
      '<button class="sn-pbtn" id="snPsRestore">RESTORE LAST SAVED</button>' +
      '</div>' +
      '<span class="sn-ps-sub">pick a station template — it replaces the whole layout</span>';
    box.appendChild(head);
    head.querySelector('#snPsSoftware').addEventListener('click', function () { applyStation('software', 'SOFTWARE STUDIO'); });
    head.querySelector('#snPsRestore').addEventListener('click', function () {
      if (!global.confirm('Restore the last saved layout? Unsaved edits are lost.')) return;
      try { S.office.resetLayout(); } catch (e) {}
    });
    var templates = (S.office.stationTemplates || []);
    if (!templates.length) {
      var p0 = document.createElement('div'); p0.className = 'sn-ps-sub';
      p0.textContent = 'no station templates loaded'; box.appendChild(p0); return;
    }
    templates.forEach(function (t) {
      var card = document.createElement('div'); card.className = 'sn-ps-card';
      var nm = document.createElement('div'); nm.className = 'sn-ps-nm';
      nm.textContent = t.name + ' \u00b7 ' + t.rooms + (t.rooms === 1 ? ' room' : ' rooms');
      var ds = document.createElement('div'); ds.className = 'sn-ps-ds'; ds.textContent = t.desc || '';
      var use = document.createElement('button'); use.className = 'sn-pbtn';
      use.textContent = 'USE ' + t.name;
      use.addEventListener('click', function () { applyStation(t.id, t.name); });
      var th = document.createElement('img'); th.className = 'sn-ps-thumb'; th.alt = t.name;
      try { var tu = S.office.templateThumb ? S.office.templateThumb(t.id) : null; if (tu) th.src = tu; } catch (e) {}
      th.style.width = '100%'; th.style.display = 'block'; th.style.borderRadius = '6px'; th.style.margin = '2px 0 4px';
      card.appendChild(nm); card.appendChild(th); card.appendChild(ds); card.appendChild(use);
      box.appendChild(card);
    });
  }
  function applyStation(id, label) {
    var r = (S.office && S.office.applyLayoutPreset) ? S.office.applyLayoutPreset(id) : null;
    if (!r || !r.ok) { setHint('PRESET ' + (label || id) + ' failed: ' + ((r && r.reason) || 'not available')); return; }
    setMode('build');
    setHint('LAYOUT ' + (label || id) + ' applied \u2014 ' + r.rooms + ' rooms \u00b7 ' + r.props +
            ' pieces \u00b7 ' + r.belts + ' line(s). Saved to this browser.');
  }

  /* ---------- BUILD MODE (station editor) ----------
   * The original StarNet's signature verb: drop furniture from the catalog onto
   * the grid, or pull a placed prop back out. Palette lives inside .sn-tools so
   * the dock grid CSS in app.html needs no change. */
  function firstCatalogType() {
    var k = Object.keys(S.catalog || {}); return k.length ? k[0] : null;
  }
  function syncBuildUI() {
    if (!S.container) return;
    var btn = S.container.querySelector('.sn-build');
    if (btn) { btn.classList.toggle('on', !!S.buildOn); btn.textContent = S.buildOn ? 'build ✓' : 'build'; }
    var bar = S.container.querySelector('.sn-palette');
    if (!bar) return;
    if (!S.buildOn || !S.office) { bar.hidden = true; bar.innerHTML = ''; return; }
    var st = S.office.buildState();
    bar.hidden = false;
    bar.innerHTML = '';
    var tools = S.office.tools || [];
    var cur = tools.filter(function (t) { return t.id === st.tool; })[0];
    function mk(label, cls, title, fn) {
      var b = document.createElement('button');
      b.className = 'sn-pbtn ' + cls; b.textContent = label; b.title = title || '';
      b.addEventListener('click', fn); bar.appendChild(b); return b;
    }
    if (!S.tab) S.tab = 'props';
    /* ---- BUILD MODE top bar (StarNet #refit): title · readout · zoom · history · fit · save ---- */
    var tb = document.createElement('div'); tb.className = 'sn-topbar'; bar.appendChild(tb);
    var ttl = document.createElement('span'); ttl.className = 'sn-btitle'; ttl.textContent = 'BUILD MODE'; tb.appendChild(ttl);
    var rooms = Object.keys((S.office.level && S.office.level.rooms) || {}).filter(function (k) {
        return ((S.office.level.rooms[k].kind) !== 'corridor'); }).length;
    var halls = Object.keys((S.office.level && S.office.level.rooms) || {}).length - rooms;
    var tiles = Object.keys(S.office.geo.floor || {}).length;
    var read = document.createElement('span'); read.className = 'sn-readout';
    read.textContent = 'OUTPOST · ' + rooms + ' ROOMS · ' + halls + ' HALLS · ' + tiles + ' TILES · ' + st.count + ' OBJECTS';
    tb.appendChild(read);
    var zsp = document.createElement('span'); zsp.className = 'sn-spacer'; tb.appendChild(zsp);
    mk('−', '', 'zoom out (or scroll the wheel)', function () { S.office.zoomBy(1 / 1.25); });
    var zlvl = mk(Math.round((S.office.cam.scale || 1) * 100) + '%', '', 'reset zoom to 1 tile = 1 tile',
                  function () { S.office.zoomReset(); });
    mk('+', '', 'zoom in (or scroll the wheel)', function () { S.office.zoomBy(1.25); });
    mk('↶ UNDO', st.history.undo ? '' : 'dim', 'Undo · Ctrl+Z', function () { S.office.undo(); });
    mk('↷ REDO', st.history.redo ? '' : 'dim', 'Redo · Ctrl+Shift+Z', function () { S.office.redo(); });
    mk('⊹ FIT', '', 'frame the station', function () { S.office.zoomReset(); });
    mk('SAVE & EXIT', '', 'finish + save (or press Esc twice)', function () {
      S.buildOn = false; S.office.setBuildMode(false); syncBuildUI();
      setHint('Saved. Reopen BUILD any time.');
    });

    /* ---- section tabs (BUILD LIBRARY: Props · Rooms · Surfaces · Conveyors · Edit) ---- */
    var TABS = [['props', 'Props'], ['rooms', 'Rooms'], ['surfaces', 'Surfaces'], ['conveyors', 'Conveyors'], ['edit', 'Edit']];
    var trow = document.createElement('div'); trow.className = 'sn-tabs'; bar.appendChild(trow);
    TABS.forEach(function (tb2) {
      var t = document.createElement('button');
      t.className = 'sn-tab' + (S.tab === tb2[0] ? ' on' : '');
      t.textContent = tb2[1];
      t.title = 'BUILD LIBRARY · ' + tb2[1];
      t.addEventListener('click', function () { S.tab = tb2[0]; syncBuildUI(); });
      trow.appendChild(t);
    });
    /* tool row — StarNet's ids, labels and key numbers */
    tools.forEach(function (t) {
      mk(t.label, st.tool === t.id ? 'on' : '', t.verb + '  ·  key ' + t.key, function () {
        S.office.selectTool(t.id);
        S.tab = (t.id === 'prop') ? 'props' : (t.id === 'room' || t.id === 'hall') ? 'rooms'
              : (t.id === 'paint') ? 'surfaces' : 'edit';
        syncBuildUI();
        setHint('BUILD · ' + t.label + ' — ' + t.hint);
      });
    });
    mk('↶ undo', st.history.undo ? '' : 'dim', 'Undo · Ctrl+Z', function () { S.office.undo(); });
    mk('↷ redo', st.history.redo ? '' : 'dim', 'Redo · Ctrl+Shift+Z', function () { S.office.redo(); });

    /* workstation PRESETS — Edit tab: arm a kit, then click the deck to stamp it */
    if (S.tab === 'edit') {
    var vrow = document.createElement('div'); vrow.className = 'sn-prow'; bar.appendChild(vrow);
    var vlab = document.createElement('span'); vlab.className = 'sn-plab'; vlab.textContent = 'presets';
    vrow.appendChild(vlab);
    Object.keys(S.office.presets || {}).forEach(function (name) {
      var pr = S.office.presets[name];
      mk(pr.label || name, '', (pr.hint || name) + ' — click the deck to stamp it', function () {
        S.office.setPresetStamp(name);
        setHint('PRESET ' + name + ' armed — click the deck to stamp it (right-click or Esc cancels).');
      });
    });
    }

    /* viewport controls live in the top bar (zoom cluster) */

    /* ---- SELECTION INSPECTOR (StarNet #refit-selection) ---- */
    var sel = (S.office.selectionDetails ? S.office.selectionDetails() : []);
    if (sel.length) {
      var irow = document.createElement('div'); irow.className = 'sn-insp'; bar.appendChild(irow);
      function mki(row, label, cls, title, fn) {
        var b = document.createElement('button');
        b.className = 'sn-pbtn ' + (cls || ''); b.textContent = label; b.title = title || '';
        b.addEventListener('click', fn); row.appendChild(b); return b;
      }
      var ih = document.createElement('div'); ih.className = 'sn-insp-h'; irow.appendChild(ih);
      var tt = document.createElement('strong'); tt.textContent = sel.length === 1 ? sel[0].label : ('N SELECTED · ' + sel.length);
      ih.appendChild(tt);
      mki(ih, '✕', '', 'Deselect · Esc', function () { S.office.clearSelection(); syncBuildUI(); });
      var meta = document.createElement('div'); meta.className = 'sn-insp-m'; irow.appendChild(meta);
      if (sel.length === 1) {
        var s = sel[0], FACE = ['south', 'west', 'north', 'east'];
        meta.textContent = s.t + ' · ' + s.w + '×' + s.h + ' tiles · facing ' + FACE[s.r & 3] +
                           (s.m ? ' · flipped' : '') + ' · drag it to move · arrows nudge';
        var brow = document.createElement('div'); brow.className = 'sn-prow'; irow.appendChild(brow);
        mki(brow, 'TURN', '', 'Turn clockwise · R', function () { S.office.orientSelection(1); });
        mki(brow, 'FLIP', '', 'Mirror · M', function () { S.office.mirrorSelection(); });
        mki(brow, 'DUPLICATE', '', 'Duplicate · Ctrl+D', function () { S.office.duplicateSelection(); syncBuildUI(); });
        mki(brow, 'COPY', '', 'Copy · Ctrl+C (then COPY tool stamps)', function () { setHint('Copy stored — use COPY (8) to stamp it.'); });
        mki(brow, 'DELETE', '', 'Delete · Del', function () { S.office.deleteSelection(); syncBuildUI(); });
        var prow2 = document.createElement('div'); prow2.className = 'sn-prow'; irow.appendChild(prow2);
        var pl = document.createElement('span'); pl.className = 'sn-plab'; pl.textContent = 'position';
        prow2.appendChild(pl);
        var xi = document.createElement('input'); xi.className = 'sn-num'; xi.value = s.x; xi.title = 'X tile';
        var yi = document.createElement('input'); yi.className = 'sn-num'; yi.value = s.y; yi.title = 'Y tile';
        prow2.appendChild(xi); prow2.appendChild(yi);
        mki(prow2, 'APPLY POSITION', '', 'Move the selection to that tile', function () {
          var r = S.office.moveSelectionTo(xi.value, yi.value);
          if (!r.ok) setHint(r.reason || 'blocked spot');
          syncBuildUI();
        });
        if (s.workstation) {
          var wrow = document.createElement('div'); wrow.className = 'sn-prow'; irow.appendChild(wrow);
          var wl = document.createElement('span'); wl.className = 'sn-plab'; wl.textContent = 'who sits here';
          wrow.appendChild(wl);
          mki(wrow, 'NOBODY', '', 'Nobody sits here', function () { S.office.setPropAgent(s.t, s.x, s.y, null); syncBuildUI(); });
          (S.bots || []).forEach(function (b) {
            mki(wrow, cap(b.name), s.agentId === b.name ? 'on' : '',
                'Assign ' + cap(b.name) + ' to this desk', function () {
                  S.office.setPropAgent(s.t, s.x, s.y, b.name); syncBuildUI();
                });
          });
        }
      } else {
        meta.textContent = sel.length + ' selected · Del removes all · arrows nudge (Shift ×5)';
        var brow2 = document.createElement('div'); brow2.className = 'sn-prow'; irow.appendChild(brow2);
        mki(brow2, 'DUPLICATE', '', 'Duplicate every selected piece', function () { S.office.duplicateSelection(); syncBuildUI(); });
        mki(brow2, 'DELETE', '', 'Delete every selected piece', function () { S.office.deleteSelection(); syncBuildUI(); });
      }
    }

    /* room / hall panel (Rooms tab) */
    if (S.tab === 'rooms') {
      var KIND_LABEL = { hab: 'HAB', bridge: 'BRIDGE', lab: 'LAB', factory: 'FOUNDRY', quarters: 'QUARTERS', storage: 'STORAGE' };
      var krow = document.createElement('div'); krow.className = 'sn-prow'; bar.appendChild(krow);
      var klab = document.createElement('span'); klab.className = 'sn-plab'; klab.textContent = 'room ▸ type';
      krow.appendChild(klab);
      Object.keys(KIND_LABEL).forEach(function (k) {
        mk(KIND_LABEL[k], (S.roomKind === k) ? 'on' : '', KIND_LABEL[k] + ' room',
           function () { S.office.setRoomKind(k); S.roomKind = k; S.office.selectTool('room'); syncBuildUI(); });
      });
      var note = document.createElement('div'); note.className = 'sn-note';
      note.textContent = 'A type is just the deck it starts with — SURFACE (3) re-lays any room later.';
      bar.appendChild(note);
      var hrow = document.createElement('div'); hrow.className = 'sn-prow'; bar.appendChild(hrow);
      var hlab = document.createElement('span'); hlab.className = 'sn-plab'; hlab.textContent = 'hallway ▸ width';
      hrow.appendChild(hlab);
      [1, 2, 3].forEach(function (w) {
        mk(w + (w === 1 ? ' tile' : ' tiles'), (S.hallWidth === w) ? 'on' : '', 'Hallway width',
           function () { S.office.setHallWidth(w); S.hallWidth = w; S.office.selectTool('hall'); syncBuildUI(); });
      });
    }

    /* conveyors tab: hotbar 1–8 machines (the line's parts) */
    if (S.tab === 'conveyors') {
      var crow = document.createElement('div'); crow.className = 'sn-prow'; bar.appendChild(crow);
      var clab = document.createElement('span'); clab.className = 'sn-plab'; clab.textContent = 'machines';
      crow.appendChild(clab);
      [['bay', 'BAY', 1], ['intake', 'INBOX', 2], ['outbox', 'OUTBOX', 3], ['splitter', 'SPLITTER', 4],
       ['merger', 'MERGER', 5], ['joiner', 'JOINER', 6], ['filter', 'FILTER', 7], ['loop', 'LOOP', 8]]
        .forEach(function (m) {
          mk(m[1], '', 'key ' + m[2] + ' · place a ' + m[1], function () {
            S.office.armTool('prop', m[0]); S.tab = 'conveyors'; syncBuildUI();
            setHint('CONVEYORS · ' + m[1] + ' armed — click clear floor to place it.');
          });
        });
      var cnote = document.createElement('div'); cnote.className = 'sn-note';
      cnote.textContent = 'Machines link with belts: select a machine and drag onto another to belt them (SELECT tool).';
      bar.appendChild(cnote);
    }

    if (S.tab === 'props') {
      /* search: name / id, like the original's "Search <N> props" */
      var srow = document.createElement('div'); srow.className = 'sn-prow'; bar.appendChild(srow);
      var si = document.createElement('input'); si.className = 'sn-search sn-psearch';
      si.placeholder = 'Search ' + Object.keys(S.catalog || {}).length + ' props · name or category';
      si.value = S.buildQuery || '';
      si.addEventListener('input', function () { S.buildQuery = si.value; syncBuildUI(); });
      srow.appendChild(si);
      /* StarNet's palette shelves: TIER_LABEL (⚙ SYSTEMS / ✦ DECOR), each holding
         CAT_LABEL groups (WORKSTATIONS, STORAGE, LOUNGE, …). */
      var TIER_LABEL = { functional: '⚙ SYSTEMS', cosmetic: '✦ DECOR' };
      var CAT_LABEL = {
        workstation: 'WORKSTATIONS', workflow: 'WORKFLOW', capability: 'CAPABILITY',
        isolation: 'ISOLATION', command: 'COMMAND', screens: 'SCREENS', lab: 'LAB',
        storage: 'STORAGE', comms: 'COMMS', lounge: 'LOUNGE', decor: 'DECOR'
      };
      var bq = (S.buildQuery || '').toLowerCase();
      var groups = {};
      Object.keys(S.catalog || {}).forEach(function (t) {
        var d = S.catalog[t];
        if (bq && t.toLowerCase().indexOf(bq) < 0 && (d.cat || '').toLowerCase().indexOf(bq) < 0 &&
            (d.label || '').toLowerCase().indexOf(bq) < 0) return;
        var k = (d.tier || 'functional') + '|' + (d.cat || 'decor');
        (groups[k] = groups[k] || []).push(t);
      });
      var strip = document.createElement('div'); strip.className = 'sn-strip'; bar.appendChild(strip);
      ['functional', 'cosmetic'].forEach(function (tier) {
        var keys = Object.keys(groups).filter(function (k) { return k.indexOf(tier + '|') === 0; });
        if (!keys.length) return;
        var th = document.createElement('div'); th.className = 'sn-tier'; th.textContent = TIER_LABEL[tier] || tier.toUpperCase();
        strip.appendChild(th);
        keys.forEach(function (k) {
          var catName = k.slice(k.indexOf('|') + 1);
          var ch = document.createElement('div'); ch.className = 'sn-cat'; ch.textContent = CAT_LABEL[catName] || catName.toUpperCase();
          strip.appendChild(ch);
          var row = document.createElement('div'); row.className = 'sn-chiprow';
          groups[k].forEach(function (t) {
            var d = S.catalog[t];
            var c = document.createElement('button');
            c.className = 'sn-pchip' + (st.type === t ? ' sel' : '');
            c.title = t + ' · ' + d.w + '×' + d.h + (d.blocks ? ' · solid' : '') +
                      (d.seat ? ' · seat' : '') + (d.work ? ' · workstation' : '') +
                      (d.surface ? ' · surface' : '') + (d.stack ? ' · stacks' : '') +
                      (d.mount ? ' · mounts ' + d.mount : '');
            var im = document.createElement('img'); im.src = BASE + '/' + d.png; im.alt = ''; im.loading = 'lazy';
            var nm = document.createElement('span'); nm.className = 'sn-pnm'; nm.textContent = t;
            c.appendChild(im); c.appendChild(nm);
            c.addEventListener('click', function () { S.office.armTool('prop', t); });
            row.appendChild(c);
          });
          strip.appendChild(row);
        });
      });
    }

    if (S.tab === 'surfaces') {
      if (!S.surfAxis) S.surfAxis = 'deck';
      var axRow = document.createElement('div'); axRow.className = 'sn-prow'; bar.appendChild(axRow);
      var axLab = document.createElement('span'); axLab.className = 'sn-plab'; axLab.textContent = 'target';
      axRow.appendChild(axLab);
      [['deck', '▧ DECK'], ['wall', '▤ WALLS'], ['shell', '▥ SHELL']].forEach(function (a) {
        mk(a[1], S.surfAxis === a[0] ? 'on' : '', 'Re-lay the ' + a[0],
           function () { S.surfAxis = a[0]; S.office.setPaint(a[0], null, null); syncBuildUI(); });
      });
      var row = document.createElement('div'); row.className = 'sn-prow'; bar.appendChild(row);
      var lab = document.createElement('span'); lab.className = 'sn-plab'; lab.textContent = S.surfAxis;
      row.appendChild(lab);
      Object.keys(S.office.floorStyles || {}).forEach(function (k) {
        var s = document.createElement('button'); s.className = 'sn-swatch' + (st.paint.style === k ? ' sel' : '');
        s.style.background = S.office.floorStyles[k]; s.title = k;
        s.addEventListener('click', function () { S.office.setPaint(null, k, null); });
        row.appendChild(s);
      });
      var mrow = document.createElement('div'); mrow.className = 'sn-prow'; bar.appendChild(mrow);
      var mlab = document.createElement('span'); mlab.className = 'sn-plab'; mlab.textContent = 'material';
      mrow.appendChild(mlab);
      (S.office.floorMats || []).forEach(function (m) {
        var b = document.createElement('button');
        b.className = 'sn-mini' + (st.paint.mat === m ? ' sel' : '');
        b.textContent = m; b.title = 'floor material ' + m;
        b.addEventListener('click', function () { S.office.setPaint(null, null, m); });
        mrow.appendChild(b);
      });
    }

    if (st.tool === 'select' || st.tool === 'reclaim') {
      var info = document.createElement('span'); info.className = 'sn-pcount';
      info.textContent = st.selection.count
        ? st.selection.count + ' selected · Del removes · arrows nudge (Shift ×5)'
        : 'click a machine to select it · drag a box on empty floor for several';
      bar.appendChild(info);
    }
    if (st.tool === 'dupe') {
      var dinfo = document.createElement('span'); dinfo.className = 'sn-pcount';
      dinfo.textContent = st.dupe
        ? 'copying ' + st.dupe + ' — click stamps one · right-click puts it down'
        : 'click a prop or a room to pick up a copy';
      bar.appendChild(dinfo);
    }

    var cnt = document.createElement('span'); cnt.className = 'sn-pcount';
    cnt.textContent = st.count + ' props · ' + st.rooms + ' rooms';
    bar.appendChild(cnt);
    mk('⟲ reset layout', '', 'Discard every edit and reload the shipped level', function () {
      if (!global.confirm('Reset the whole office to the shipped level?')) return;
      S.office.resetLayout();
    });
    if (st.history.last) {
      var h = document.createElement('span'); h.className = 'sn-pcount dim';
      h.textContent = 'last: ' + st.history.last; bar.appendChild(h);
    }
    setHint('BUILD · ' + (cur ? cur.label + ' — ' + cur.hint : ''));
  }

  function isAnimatedChar(c){
    if (!c || !c.tracks) return false;
    var wk = c.tracks.walk, sk = c.tracks.sit, tk = c.tracks.type;
    var w = wk ? Object.keys(wk).length : 0;
    var s = sk ? Object.keys(sk).length : 0;
    var t = tk ? Object.keys(tk).length : 0;
    return w > 1 && (s > 0 || t > 0);
  }
  function animatedChars(){ return (S.roster || []).filter(isAnimatedChar); }
  function animatedDefault(name){
    var list = animatedChars(); if (!list.length) return null;
    var h = 0; String(name).split('').forEach(function (ch) { h = (h * 31 + ch.charCodeAt(0)) >>> 0; });
    return list[h % list.length].id;
  }
  function assign(cid) {
    var aid = S.selected;
    if (!aid) { setHint('Select a crew member first.'); return; }
    /* a static skin has no walk/sit/type art: the body would slide in a T-pose and
       stand on its chair. Refuse it here rather than letting the floor look broken. */
    var cc = charsById[cid];
    if (cc && !isAnimatedChar(cc)) {
      var alt = animatedDefault(aid);
      setHint((cc.label || cid) + ' ships no walk/sit frames — that is the floating T-pose. ' +
              (alt ? 'Pick an animated character instead (try ' + ((charsById[alt] || {}).label || alt) + ').' : ''));
      buildGrid();
      return;
    }
    if (S.active[aid] === false) { S.active[aid] = true; }
    S.assignments[aid] = cid; save();
    syncScene(); buildCrew(); refreshBadges();
    if (S.filter === 'duty') buildGrid();
    var c = charsById[cid];
    setHint(cap(aid) + ' is now ' + ((c && c.label) || cid) + '. Saved to this browser.');
  }
  function syncScene() {
    if (!S.office) return;
    S.office.setFocusMode(S.focusMode);
    S.office.setAgents(activeAgents());
    S.office.setAssignments(activeAssignments());
  }

  /* ---------- mount ---------- */
  function mount(container, bots) {
    if (!container) return;
    css(); load();
    S.bots = bots || [];
    /* keep the crew in sync with real bot state (busy -> types, pending -> waits) */
    function pollStatus(){
      try{
        Promise.all([
          fetch('/bots').then(function(r){return r.json();}).catch(function(){return null;}),
          fetch('/active-tasks').then(function(r){return r.json();}).catch(function(){return null;})
        ]).then(function(m){
          var d=m[0], t=m[1]||{};
          if(d&&Array.isArray(d.bots)){S.bots=d.bots;S.handoffs=Array.isArray(d.handoffs)?d.handoffs:[];trackTaskChanges(S.bots);}
          if(m[1]&&typeof m[1]==='object')S.bots.forEach(function(b){ b.task=Object.prototype.hasOwnProperty.call(t,b.name)?t[b.name]:'idle';if(Number((b.counts||{}).stale)>0&&!b.busy&&!(Number((b.counts||{}).processing)>0)&&!(Number((b.counts||{}).pending)>0))b.task='stale'; });
          var restoredShift=false;S.bots.forEach(function(b){if(hasWork({busy:b.busy,task:b.task,queuePending:Number((b.counts||{}).pending)||0,queueProcessing:Number((b.counts||{}).processing)||0})&&S.active[b.name]===false){S.active[b.name]=true;restoredShift=true;}});if(restoredShift)save();
          if(S.office) S.office.setAgents(activeAgents()); buildCrew(); buildWorkboard();
        }).catch(function(){});
      }catch(e){}
    }
    if (S._poll) clearInterval(S._poll);
    pollStatus();
    S._poll = setInterval(pollStatus, 3000);
    if (S.built && S.container === container && S.office) {
      S.office.setFocusMode(S.focusMode);
      /* fast path: scene persists across loadBots() refreshes */
      syncScene(); buildCrew(); buildWorkboard(); refreshBadges();
      return;
    }
    if (S.office && S.office.destroy) { try { S.office.destroy(); } catch (e) {} }
    S.container = container; S.built = true;
    container.innerHTML =
      '<div class="sn-panel' + (S.collapsed ? ' sn-collapsed' : '') + '" data-theme="' + S.theme + '">' +
      '  <div class="sn-head"><img class="sn-logo" src="dock/gideonatrix-office.png" alt=""/><span class="sn-title">GideoNatrix Office</span>' +
      '    <span class="sn-status">loading station…</span><span class="sp"></span>' +
      '    <button class="sn-btn sn-reset" title="Restore default crew assignments">reset</button>' +
      '    <button class="sn-btn sn-focus' + (S.focusMode ? ' on' : '') + '" title="Focus Mode: pause optional social and leisure behaviour; task priority is always enforced">' + (S.focusMode ? 'FOCUS: ON' : 'FOCUS: OFF') + '</button>' +
      '    <span class="sn-modes" id="snModes">' +
      '      <button class="sn-btn sn-mode" data-mode="characters" title="Characters: assign skins to your crew">characters</button>' +
      '      <button class="sn-btn sn-mode" data-mode="build" title="Build mode: place or remove furniture">build</button>' +
      '      <button class="sn-btn sn-mode" data-mode="presets" title="Layout presets: stamp a whole room kit">presets</button>' +
      '      <button class="sn-btn sn-mode" data-mode="themes" title="Themes: change the office palette">themes</button>' +
      '      <button class="sn-btn sn-mode" data-mode="flow" title="Workflow dry-run: a crate rides the belts (INBOX→ENGINEER→TESTER→LOOP→OUTBOX). No agent runs, nothing is spent.">flow</button>' +
      '    </span>' +
      '    <button class="sn-fold">collapse</button></div>' +
      '  <div class="sn-canvaswrap"><canvas class="sn-canvas"></canvas></div>' +
      '  <div class="sn-crew"></div>' +
      '  <section class="sn-workboard" aria-label="Live Hermes task board"></section>' +
      '  <div class="sn-tools"><div class="sn-palette" hidden></div><div class="sn-presets" hidden></div><div class="sn-themes" hidden></div><input class="sn-search" placeholder="search 101 characters…">' +
      '    <select class="sn-sel"><option value="all">all</option><option value="animated">animated</option><option value="duty">on duty</option></select>' +
      '    <span class="sn-count"></span></div>' +
      '  <div class="sn-grid"></div>' +
      '  <div class="sn-hint">Select a crew chip, then click a character to assign. ⏻ toggles an agent\'s shift. Picks persist in this browser.</div>' +
      '</div>';
    var panel = container.querySelector('.sn-panel');
    var status = container.querySelector('.sn-status');
    var canvas = container.querySelector('.sn-canvas');
    container.querySelector('.sn-fold').addEventListener('click', function () {
      S.collapsed = !S.collapsed; save();
      panel.classList.toggle('sn-collapsed', S.collapsed);
      this.textContent = S.collapsed ? 'expand' : 'collapse';
    });
    if (S.collapsed) container.querySelector('.sn-fold').textContent = 'expand';
    var focusBtn = container.querySelector('.sn-focus');
    function refreshFocusButton(){if(!focusBtn)return;focusBtn.textContent=S.focusMode?'FOCUS: ON':'FOCUS: OFF';focusBtn.classList.toggle('on',S.focusMode);focusBtn.title=S.focusMode?'Focus Mode ON: agents stay at their workstations; optional social/leisure is paused.':'Focus Mode OFF: task priority remains enforced; free agents may socialise.';}
    if(focusBtn)focusBtn.addEventListener('click',function(){S.focusMode=!S.focusMode;save();if(S.office)S.office.setFocusMode(S.focusMode);refreshFocusButton();setHint(S.focusMode?'Focus Mode enabled. Agents will prioritise their workstations; social and leisure behaviour is paused.':'Focus Mode disabled. Work priority remains active; agents with no queued work may socialise.');});
    container.querySelector('.sn-reset').addEventListener('click', function () {
      if (!global.confirm('Restore default character assignments and shifts?')) return;
      S.assignments = JSON.parse(JSON.stringify(DEFAULT_ASSIGN));
      S.active = {}; Object.keys(DEFAULT_ASSIGN).forEach(function (k) { S.active[k] = true; });
      save(); syncScene(); buildCrew(); buildGrid();
      setHint('Defaults restored.');
    });
    /* top-level section buttons: characters / build / presets / flow */
    container.querySelectorAll('.sn-mode').forEach(function (btn) {
      btn.addEventListener('click', function () { setMode(btn.dataset.mode); });
    });
    var search = container.querySelector('.sn-search');
    search.value = S.query;
    search.addEventListener('input', function () { S.query = this.value; buildGrid(); });
    var sel = container.querySelector('.sn-sel');
    sel.value = S.filter;
    sel.addEventListener('change', function () { S.filter = this.value; buildGrid(); });

    if (typeof global.initOffice !== 'function') {
      status.textContent = 'FAILED: starnet-office.js not loaded';
      return;
    }
    global.initOffice(canvas, {
      base: BASE, agents: activeAgents(), assignments: activeAssignments(), focusMode: S.focusMode,
      seed: 20261120, gesturePeriod: 120000,
      // desk click -> open that bot's app window in THIS dashboard (works the
      // same as a top document or an iframe: always resolve the real parent).
      onOpenApp: function(app, prop, body){
        try{
          var tgt=(window.parent&&window.parent!==window)?window.parent:window;
          if(tgt&&typeof tgt.openWin==='function'){ tgt.openWin(app); return; }
        }catch(e){}
        try{ if(typeof window.openWin==='function'){ window.openWin(app); return; } }catch(e){}
      },
      // build mode (station editor): the renderer is the source of truth for
      // which tool/prop is armed — mirror it into the palette.
      onBuildChange: function(){ if (S.buildOn) syncBuildUI(); },
      onLayoutChange: function(){ if (S.buildOn) syncBuildUI(); },
      onHistoryChange: function(){ if (S.buildOn) syncBuildUI(); },
      onSelectionChange: function(){ if (S.buildOn) syncBuildUI(); }
    }).then(function (o) {
      S.office = o;
      o.setFocusMode(S.focusMode); refreshFocusButton();
      S.roster = o.roster.characters || [];
      S.catalog = o.catalog || {};
      if (S.buildOn) { o.setBuildMode(true); syncBuildUI(); }
      charsById = {}; S.roster.forEach(function (c) { charsById[c.id] = c; });
      /* roster is known only now: repair any saved pick still sitting on a static skin */
      var fix = false;
      Object.keys(S.assignments).forEach(function (id) {
        var c = charsById[S.assignments[id]];
        if (c && !isAnimatedChar(c)) { S.assignments[id] = animatedDefault(id) || S.assignments[id]; fix = true; }
      });
      if (fix) { save(); o.setAssignments(activeAssignments()); buildCrew(); }
      /* the first pollStatus() can resolve before the scene is ready; re-apply
       * the crew now so task state (busy/pending/idle) is never lost to the race */
      o.setAgents(activeAgents());
      status.textContent = 'ONLINE — ' + S.roster.length + ' characters · ' +
        activeAgents().length + ' crew on shift';
      buildCrew(); buildWorkboard(); buildGrid();
    }).catch(function (e) {
      status.textContent = 'FAILED: ' + e.message;
      if (global.console) console.error('[starnet-office]', e);
    });
  }

  /* Warm the complete, normal-load asset set when the Hermes dashboard opens.
   * This keeps the scene's full quality contract while moving its cost before
   * the user opens Office. It does not create a hidden canvas or animate. */
  function preload() {
    if (S._preload) return S._preload;
    var img = function (src) { return new Promise(function (done) { var i = new Image(); i.onload=i.onerror=function(){done();}; i.src=src; }); };
    S._preload = Promise.all([fetch(BASE+'/roster.json').then(function(r){return r.json();}),
      fetch(BASE+'/level.json').then(function(r){return r.json();}),
      fetch(BASE+'/props.json').then(function(r){return r.json();})]).then(function(all){
        var roster=all[0], level=all[1], props=all[2].props||{}, urls={}, chosen={};
        (level.props||[]).forEach(function(p){if(props[p.t]) urls[props[p.t].png]=true;});
        ['workstation','workstation-compact','remaster/workstation-e','remaster/workstation-n','remaster/workstation-compact-n','remaster/chair-s','remaster/chair-e','remaster/chair-n'].forEach(function(n){urls['assets/furniture/'+n+'.png']=true;});
        load(); Object.keys(S.assignments).forEach(function(id){chosen[S.assignments[id]]=true;});
        (roster.characters||[]).forEach(function(c){if(!chosen[c.id])return;Object.keys(c.tracks||{}).forEach(function(t){Object.keys(c.tracks[t]).forEach(function(d){(c.tracks[t][d]||[]).forEach(function(p){urls[p]=true;});});});});
        return Promise.all(Object.keys(urls).map(function(p){return img(BASE+'/'+p);}));
      }).catch(function(){ /* Office will perform its ordinary load if warming fails. */ });
    return S._preload;
  }
  global.StarnetOffice = { mount: mount, preload: preload, state: S, setFocusMode: function(on){S.focusMode=!!on;save();if(S.office)S.office.setFocusMode(S.focusMode);var b=S.container&&S.container.querySelector('.sn-focus');if(b){b.textContent=S.focusMode?'FOCUS: ON':'FOCUS: OFF';b.classList.toggle('on',S.focusMode);}return S.focusMode;}, setMode: setMode, applyMode: applyMode, renderPresets: renderPresets, renderThemes: renderThemes, setTheme: setTheme };
})(typeof window !== 'undefined' ? window : this);
