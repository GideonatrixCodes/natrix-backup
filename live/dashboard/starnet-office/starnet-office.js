/* starnet-office.js — standalone, dependency-free canvas renderer for the
 * GideoNatrix "Agents Office" view.
 *
 * Extracted from StarNet (https://github.com/androoAGI — (c) Andrew Sims).
 * Engine logic re-implemented from source study of:
 *   frontend/app/world.js        (gait, direction bucketing, scene order)
 *   frontend/app/worldmodel.js   (TILE=12, FLOOR_STYLES, FLOOR_MATERIALS, station schema)
 *   frontend/app/stationbake.js  (bake palette: wallTop/wallFace/hullC/wallCap, pad/NFACE/FACEW)
 *   frontend/js/assets.js        (pose state machine, frame timing, foot anchoring, recolor intent)
 *   frontend/app/propsprites.js  (CATALOG footprints; TILE=12)
 * See BUILD_REPORT.md for file:line citations.
 *
 * ART LICENSE NOTICE: StarNet's MIT license covers CODE ONLY. The station
 * artwork and sprites are owned by Andrew Sims and are NOT licensed with the
 * code (README.md "License", NOTICE.md "StarNet's own name and artwork").
 * The PNGs under assets/ are copied verbatim for private/local use pending
 * the author's permission; do not redistribute them publicly without it.
 *
 * API:
 *   initOffice(canvas, opts) -> Promise<Office>
 *   opts: {
 *     base: '.',                  // root that contains roster.json / level.json / props.json / assets/
 *     agents: [{id,name,accent,color}],
 *     assignments: {agentId: characterId},
 *     level: object|null,         // inline level doc (else fetched from base/level.json)
 *     zoom: null,                 // null = fit-to-canvas; number = fixed world->css px scale
 *     maxZoom: 3,
 *     recolor: true,              // selective visor/eye accent recolor (assets.js intent)
 *     nameplates: true,
 *     wander: true,               // autonomous idle/walk/sit behaviour
 *     onOpenApp: null,            // fn(appKind, prop, body) — desk click; default: parent.openWin(kind)
 *     desksUrl: 'bot-desks.json', // bot -> {seat:"type@x,y", work:"type@x,y", app:openWinKind}
 *     gesturePeriod: 5400000,     // ms between idle stretches (assets.js: 90 min)
 *     seed: 1337
 *   }
 *   Office: { setAgents, setAssignments, setAccent, debug, destroy, ready }
 */
(function (global) {
  'use strict';
  /* ---- constants grounded in the source ---- */
  var TILE = 12;            // worldmodel.js:93  const TILE = 12
  var PAD = 46;             // was 7; raised to fit WALL_UP+crown so tall north faces are not clipped
  var NFACE = 9;            // stationbake.js:33 NFACE = 9 (north wall face height)
  var FACEW = 4;            // stationbake.js:33 FACEW = 4 (side cap width)
  var WALL_TOP = '#4a463a'; // stationbake.js:36
  var WALL_FACE = '#2b2820';// stationbake.js:36
  var HULL_C = '#191712';   // stationbake.js:36
  var WALL_CAP = '#7c7258'; // stationbake.js:38
  var ACCEL = 150;          // world.js:478 world units/s^2
  var TURN_RATE = 9;        // world.js:474 rad/s facing slew ceiling
  var TURN_ACCEL = 55;      // assets.js:421 rad/s^2 render-facing accel
  var DIR8_HYST = 0.10;     // assets.js:424 sector hysteresis (rad)
  var CREW_SPEED = 28;      // world.js:3472 crew pace (hero is 34, world.js:6861)
  var CYCLE_PER_HEIGHT = 0.56; // assets.js:116 stride fallback
  var DEFAULT_FOOT = 23;    // assets.js:76
  var GROUND_BITE = -0.25;  // assets.js:695 (review sets)
  /* worldmodel.js:233-290 FLOOR_STYLES (base colours) */
  var FLOOR_STYLES = {
    hull:'#3a3b41', corridor:'#31333a', cobalt:'#2b3340', rust:'#3a302a', sterile:'#34383a',
    crimson:'#3a2b2b', verdant:'#2c3a2e', ember:'#402a1c', amber:'#3c3420', moss:'#34391f',
    teal:'#213a3c', indigo:'#282a48', violet:'#332941', orchid:'#3e2a3a', walnut:'#3b2b20',
    oak:'#46372a', ash:'#3a3630', fern:'#2a3f24', meadow:'#374024', bone:'#e7e3d9',
    white:'#f2f0ea', onyx:'#0e0e12', royal:'#252a6a', sapphire:'#153c6a', plum:'#45205e',
    magenta:'#5e1c52', jade:'#114a48', oxblood:'#561a1f', copper:'#5c3118', honey:'#5b4018',
    concrete:'#8c8a84', limestone:'#b8b1a3'
  };
  /* worldmodel.js:300-335 FLOOR_MATERIALS pitch (plate/plank cell, tiles) */
  var FLOOR_PITCH = {
    spine:[4,3], alloy:[4,3], plate:[2,2], panel:[4,1], tile:[2,2], tread:[2,2], soft:[3,2],
    grate:[1,1], hex:[1,1], plank:[5,1], turf:[1,1], diamond:[1,1], resin:[4,4], ceramic:[3,3],
    cargo:[3,2], runner:[2,2], treadway:[3,2], meshway:[3,3], basalt:[3,2], parquet:[3,3],
    rubber:[2,2], slotted:[3,2], terrazzo:[4,4], octile:[2,2], flightdeck:[2,2], lunar:[4,2],
    maggrid:[2,2], habitat:[2,2]
  };
  /* assets.js:406-409 DIR8_A */
  var DIR8_A = { east:0, 'south-east':Math.PI/4, south:Math.PI/2, 'south-west':3*Math.PI/4,
    west:Math.PI, 'north-west':-3*Math.PI/4, north:-Math.PI/2, 'north-east':-Math.PI/4 };
  var DIR4_A = { east:0, south:Math.PI/2, west:Math.PI, north:-Math.PI/2 }; // world.js:473
  /* ---- small utils ---- */
  function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function hash2(x,y){var h=(x*374761393+y*668265263)|0;h=(h^(h>>>13))*1274126177|0;return (h^(h>>>16))>>>0;}
  function ang(a){return Math.atan2(Math.sin(a),Math.cos(a));}
  function hexToHsl(hex){
    var n=parseInt(hex.slice(1),16),r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;
    var mx=Math.max(r,g,b),mn=Math.min(r,g,b),h=0,s=0,l=(mx+mn)/2;
    if(mx!==mn){var d=mx-mn;s=l>0.5?d/(2-mx-mn):d/(mx+mn);
      if(mx===r)h=((g-b)/d+(g<b?6:0))*60;else if(mx===g)h=((b-r)/d+2)*60;else h=((r-g)/d+4)*60;}
    return {h:h,s:s,l:l};
  }
  function hslToRgb(h,s,l){h=((h%360)+360)%360/360;var r,g,b;
    if(s===0){r=g=b=l;}else{
      var q=l<0.5?l*(1+s):l+s-l*s,p=2*l-q;
      var f=function(t){if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p;};
      r=f(h+1/3);g=f(h);b=f(h-1/3);}
    return [Math.round(r*255),Math.round(g*255),Math.round(b*255)];
  }
  function shade(hex,f){ // U.shade-style lerp toward white (f>0) / black (f<0)
    var n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255,t=f>0?255:0,a=Math.abs(f);
    return 'rgb('+Math.round(r+(t-r)*a)+','+Math.round(g+(t-g)*a)+','+Math.round(b+(t-b)*a)+')';
  }
  function loadImage(url){return new Promise(function(res){var im=new Image();im.onload=function(){res(im);};im.onerror=function(){res(null);};im.src=url;});}
  /* ---- the office ---- */
  function initOffice(canvas, opts){
    opts = opts || {};
    var base = (opts.base || '.').replace(/\/+$/,'');
    var rng = mulberry32(opts.seed != null ? opts.seed : 1337);
    var ctx = canvas.getContext('2d');
    var destroyed = false, raf = 0;
    var focusMode = !!opts.focusMode;
    var roster = null, level = null, propCatalog = null, botDesks = {};
    var charsById = {}, propsById = {};
    var imgCache = {}, tintCache = {}, padCache = new WeakMap();
    var setJobs = {}, loadedSets = {};
    var bodies = [], agents = [], assignments = {};
    var geo = null, baseCv = null, lightCv = null, starsCv = null;
    var propImgs = {}, lamps = [];
    /* StarNet's LIVE workstation art is the remaster texture set
     * (frontend/app/industriatextures.js names[] -> assets/industrial/*.png),
     * not the legacy furniture/*.png sprites. Loaded verbatim from the source
     * tree; drawWorkstation() below applies the original workstationFit(). */
    var remasterImgs = {};
    var REMASTER_TEX = ['workstation', 'workstation-compact',
                        'remaster/workstation-e', 'remaster/workstation-n',
                        'remaster/workstation-compact-n',
                        'remaster/chair-s', 'remaster/chair-e', 'remaster/chair-n'];
    var cam = { scale: 2, panX: 0, panY: 0 };
    var lastT = 0;
    function url(p){ return base + '/' + p; }
    /* ---------- geometry ---------- */
    function buildGeo(){
      var rooms = level.order.map(function(id){ return level.rooms[id]; })
                             .filter(function(rm){ return rm && rm.rects; });
      var floor = {}, minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
      rooms.forEach(function(rm){
        rm.rects.forEach(function(rc){
          minX=Math.min(minX,rc.x1);minY=Math.min(minY,rc.y1);maxX=Math.max(maxX,rc.x2);maxY=Math.max(maxY,rc.y2);
          for(var y=rc.y1;y<=rc.y2;y++)for(var x=rc.x1;x<=rc.x2;x++)floor[x+','+y]=rm;
        });
      });
      var blocked = {};
      (level.props||[]).forEach(function(p){
        var def = propsById[p.t]; if(!def) return;
        if(def.blocks && !def.flat){
          for(var y=p.y;y<p.y+p.h;y++)for(var x=p.x;x<p.x+p.w;x++)blocked[x+','+y]=p;
        }
      });
      var walk = {};
      Object.keys(floor).forEach(function(k){ if(!blocked[k]) walk[k]=true; });
      geo = { rooms:rooms, floor:floor, blocked:blocked, walk:walk,
        minX:minX,minY:minY,maxX:maxX,maxY:maxY,
        W:(maxX-minX+1)*TILE+PAD*2, H:(maxY-minY+1)*TILE+PAD*2,
        ox:-minX*TILE+PAD, oy:-minY*TILE+PAD };
      // lamp positions: room centre + quarter points (rooms only, not corridors)
      lamps = [];
      rooms.forEach(function(rm){
        if(rm.kind==='corridor') return;
        var rc=rm.rects[0];
        var cx=(rc.x1+rc.x2+1)/2*TILE+geo.ox, cy=(rc.y1+rc.y2+1)/2*TILE+geo.oy;
        var rw=(rc.x2-rc.x1+1)*TILE, rh=(rc.y2-rc.y1+1)*TILE;
        lamps.push({x:cx,y:cy,r:Math.max(rw,rh)*0.75});
        if(rw>140) lamps.push({x:cx-rw*0.28,y:cy,r:rw*0.45});
        if(rw>140) lamps.push({x:cx+rw*0.28,y:cy,r:rw*0.45});
      });
    }
    function tileAt(x,y){ return geo.floor[Math.floor(x/TILE-geo.ox/TILE+0.5)+','+Math.floor(y/TILE-geo.oy/TILE+0.5)]; }
    function isWalk(tx,ty){ return !!geo.walk[tx+','+ty]; }
    function bfs(sx,sy,tx,ty){
      if(!isWalk(tx,ty)) return null;
      var q=[[sx,sy]], prev={}, seen={}, k0=sx+','+sy; seen[k0]=true;
      var D=[[1,0],[-1,0],[0,1],[0,-1]];
      while(q.length){
        var c=q.shift(), cx=c[0], cy=c[1];
        if(cx===tx&&cy===ty){
          var path=[], k=tx+','+ty;
          while(k!==k0){ var p=k.split(','); path.unshift([+p[0],+p[1]]); k=prev[k]; }
          return path;
        }
        for(var i=0;i<4;i++){
          var nx=cx+D[i][0], ny=cy+D[i][1], nk=nx+','+ny;
          if(isWalk(nx,ny)&&!seen[nk]){ seen[nk]=true; prev[nk]=cx+','+cy; q.push([nx,ny]); }
        }
      }
      return null;
    }
    /* ---------- prop placement: walk map, validation, persistence ---------- */
    function rebuildWalk(){
      var blocked={};
      (level.props||[]).forEach(function(p){
        var def=propsById[p.t]; if(!def) return;
        if(def.blocks && !def.flat){
          for(var y=p.y;y<p.y+p.h;y++)for(var x=p.x;x<p.x+p.w;x++)blocked[x+','+y]=true;
        }
      });
      geo.blocked=blocked;
      var walk={};
      Object.keys(geo.floor).forEach(function(k){ if(!blocked[k]) walk[k]=true; });
      geo.walk=walk;
    }
    function propFootprint(p){ return {x1:p.x, y1:p.y, x2:p.x+p.w-1, y2:p.y+p.h-1}; }
    function footprintsOverlap(a,b){
      return a.x1<=b.x2 && a.x2>=b.x1 && a.y1<=b.y2 && a.y2>=b.y1;
    }
    /* A candidate placement is valid when: every footprint tile is floor, it does
     * not overlap another solid prop, it does not seal a spawn, and every spawn
     * still reaches every other spawn (flood fill over the walk map).
     * StarNet adds a seat rule for workstations: deskSeatFree(x,y,w) — the row
     * SOUTH of a seat/work prop must leave at least one deck tile clear for the
     * chair, so a desk pushed against another desk/rack has nowhere to sit. */
    function deskSeatFree(f){
      var x, y=f.y2+1, free=0;
      for(x=f.x1;x<=f.x2;x++){
        if(!geo.floor[x+','+y]) continue;
        var occ=false, i;
        for(i=0;i<level.props.length;i++){
          var q=level.props[i], qd=propsById[q.t]; if(!qd) continue;
          if(q.x<=x&&x<q.x+q.w&&q.y<=y&&y<q.y+q.h){ occ=qd.blocks&&!qd.flat; break; }
        }
        if(!occ) free++;
      }
      return free>0;
    }
    function propValid(p){
      var f=propFootprint(p), x, y, i;
      for(y=f.y1;y<=f.y2;y++)for(x=f.x1;x<=f.x2;x++) if(!geo.floor[x+','+y]) return false;
      for(i=0;i<level.props.length;i++){
        var q=level.props[i]; if(q===p) continue;
        var qd=propsById[q.t]; if(!qd) continue;
        /* Only FLAT props (rugs) may share a footprint — furniture goes on top of
         * a rug, but a plant on a desk / a crate on a crate is never legal. */
        var candFlat=!!(propsById[p.t]&&propsById[p.t].flat);
        if(candFlat||qd.flat) continue;
        if(footprintsOverlap(f, propFootprint(q))) return false;
      }
      var pd=propsById[p.t];
      if(pd&&(pd.seat||pd.work)&&!deskSeatFree(f)) return false;
      var sp=level.spawns||[];
      for(i=0;i<sp.length;i++)
        if(sp[i].x>=f.x1&&sp[i].x<=f.x2&&sp[i].y>=f.y1&&sp[i].y<=f.y2) return false;
      if(sp.length>1){
        var blocked={}, D=[[1,0],[-1,0],[0,1],[0,-1]];
        (level.props||[]).forEach(function(q2){
          var qd2=propsById[q2.t]; if(!qd2||!qd2.blocks||qd2.flat) return;
          for(var yy=q2.y;yy<q2.y+q2.h;yy++)for(var xx=q2.x;xx<q2.x+q2.w;xx++)blocked[xx+','+yy]=true;
        });
        var walk={}, seen={};
        Object.keys(geo.floor).forEach(function(k){ if(!blocked[k]) walk[k]=true; });
        var stack=[{x:sp[0].x,y:sp[0].y}]; seen[sp[0].x+','+sp[0].y]=true;
        while(stack.length){
          var c=stack.pop();
          for(var d=0;d<4;d++){
            var nx=c.x+D[d][0], ny=c.y+D[d][1], k=nx+','+ny;
            if(walk[k]&&!seen[k]){ seen[k]=true; stack.push({x:nx,y:ny}); }
          }
        }
        for(i=1;i<sp.length;i++) if(!seen[sp[i].x+','+sp[i].y]) return false;
      }
      return true;
    }
    var PROP_LS='starnetOffice.props.v1';
    function loadPropOverrides(){
      (level.props||[]).forEach(function(p,i){ p._id='p'+i; });
      try{
        var raw=global.localStorage.getItem(PROP_LS); if(!raw) return;
        var map=JSON.parse(raw)||{};
        (level.props||[]).forEach(function(p){
          var o=map[p._id];
          if(o&&typeof o.x==='number'&&typeof o.y==='number'){ p.x=o.x; p.y=o.y; }
        });
      }catch(e){}
    }
    /* ---------- BUILD MODE: place / remove furniture ----------
     * The original StarNet ships a station editor (frontend/app/build.js,
     * "BUILD MODE"); the port had drag-to-move only. This adds the missing verb:
     * pick a catalog type, click the floor to drop it (ghost preview with
     * valid/invalid tinting), or remove a placed prop. Moves + additions +
     * removals persist to localStorage under starnetOffice.layout.v1, guarded by
     * a signature of the SHIPPED level.json props so an edited level invalidates
     * the override instead of silently re-applying stale coordinates. */
    var LAYOUT_LS='starnetOffice.layout.v1';
    var baseSig=null, layoutDirty=false;
    var build={active:false, tool:'select', type:null, ghost:null, hover:null, flash:null,
               drag:null, hoverTile:null, move:null, stampRect:null, paintRun:null,
               paintRoom:null, reclaimRun:null, tip:null};
    function snapshotBase(){
      baseSig=JSON.stringify({
        props:(level.props||[]).map(function(p){return [p.t,p.x,p.y];}),
        rooms:Object.keys(level.rooms||{}).sort().map(function(k){ var r=level.rooms[k];
          return [k,(r.rects||[]).map(function(rc){return [rc.x1,rc.y1,rc.x2,rc.y2];}).join(';'),
                 r.floorStyle||'', r.floorMat||'', r.wallStyle||'', JSON.stringify(r.floorPaint||{})]; }),
        order:(level.order||[]).slice()
      });
    }
    function saveLayout(){
      try{
        global.localStorage.setItem(LAYOUT_LS, JSON.stringify({
          sig:baseSig,
          props:(level.props||[]).map(function(p){return {t:p.t,x:p.x,y:p.y,w:p.w,h:p.h};}),
          rooms:JSON.parse(JSON.stringify(level.rooms||{})),
          order:(level.order||[]).slice(),
          belts:JSON.parse(JSON.stringify(level.belts||[]))
        }));
      }catch(e){}
    }
    function loadLayout(){
      snapshotBase();
      var raw=null;
      try{ raw=global.localStorage.getItem(LAYOUT_LS); }catch(e){}
      if(raw){
        try{
          var d=JSON.parse(raw);
          if(d && d.sig===baseSig){
            var items=d.props||d.items;                     // `items` = pre-room format
            if(Array.isArray(items)){
              level.props=items.filter(function(it){ return it && propsById[it.t]; }).map(function(it){
                return {t:it.t, x:it.x, y:it.y,
                        w:(typeof it.w==='number'?it.w:propsById[it.t].w),
                        h:(typeof it.h==='number'?it.h:propsById[it.t].h)};
              });
            }
            if(d.rooms && Array.isArray(d.order)){
              level.rooms=JSON.parse(JSON.stringify(d.rooms));
              level.order=d.order.slice();
            }
            if(Array.isArray(d.belts)) level.belts=JSON.parse(JSON.stringify(d.belts));
            level.props.forEach(function(p,i){ p._id='p'+i; });
            return true;
          }
        }catch(e){}
      }
      loadPropOverrides();   // migrate the older index-keyed move overrides
      return false;
    }
    function buildState(){
      return {active:build.active, tool:build.tool, type:build.type,
              count:(level.props||[]).length, rooms:Object.keys(level.rooms||{}).length,
              ghost:build.ghost, hoverTile:build.hoverTile, drag:build.drag,
              selection:selectionState(), history:historyState(),
              paint:{axis:paintSel.axis, style:paintSel.style, mat:paintSel.mat},
              dupe:dupeHand?dupeHand.kind:null};
    }
    /* Tool ids are StarNet's (prop / reclaim / ...). `place` + `remove` stay as
     * aliases so older callers (and the pre-port palette) keep working. */
    function armTool(tool, type){
      if(tool==='place') tool='prop';
      if(tool==='remove') tool='reclaim';
      if(!toolById[tool]) tool='select';
      build.tool=tool;
      build.type=(tool==='prop'&&type)?type:null;
      build.ghost=null; build.hover=null; build.drag=null; build.move=null;
      if(opts.onBuildChange) opts.onBuildChange(buildState());
    }
    function selectTool(tool){ armTool(tool); return buildState(); }
    function setBuildMode(on){
      build.active=!!on;
      if(!build.active){
        build.ghost=null; build.hover=null; build.type=null;
        build.drag=null; build.move=null; selBox=null; dupeHand=null;
        clearSelection();
      } else if(!toolById[build.tool]) build.tool='select';
      canvas.style.cursor = build.active ? (toolById[build.tool]||{}).cursor || 'default' : 'default';
      if(opts.onBuildChange) opts.onBuildChange(buildState());
    }
    function tileFromWorld(wx,wy){
      return { tx:Math.floor((wx-geo.ox)/TILE), ty:Math.floor((wy-geo.oy)/TILE) };
    }
    function placeProp(type, tx, ty, noUndo){
      var def=propsById[type]; if(!def) return {ok:false, reason:'unknown prop'};
      var p={t:type, x:tx, y:ty, w:def.w, h:def.h};
      if(!propValid(p)) return {ok:false, reason:'blocked spot'};
      if(!noUndo) pushUndo('place '+type);   // snapshot pre-placement state
      p._id='p'+(level.props.length);
      level.props.push(p);
      layoutDirty=true;
      rebuildWalk(); rebuildPropItems();
      if(!propImgs[type]) loadImage(url(def.png)).then(function(im){ if(im) propImgs[type]=im; });
      saveLayout();
      setAgents(agents);            // re-seat the crew against the new layout
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true, prop:p};
    }
    /* ---- orientation (StarNet propsprites viewAt + worldmodel faceProp/mirrorProp) ----
       r = quarter turns clockwise from the shipped south-facing art; m = mirror flag.
       Only props with authored turned art can turn in the UI (canRotate = facings>1);
       here that is the remaster desks (side + rear views). A west-facing desk is the
       east art MIRRORED, exactly like viewAt deriving one profile from the other. */
    var REMASTER_DIRECTIONAL={desk:1, desk2:1};
    function canTurn(t){ return !!REMASTER_DIRECTIONAL[t]; }
    function viewOf(p){
      var r=(p.r||0)&3;
      if(!r || !canTurn(p.t)) return {art:'s', mirror:false};
      if(r===2) return {art:'n', mirror:false};
      if(r===3) return {art:'e', mirror:false};
      return {art:'e', mirror:true};          // west = mirrored east
    }
    function rotateProp(p, turns, noUndo){
      if(!p) return {ok:false, reason:'no prop'};
      var t=(turns==null?1:turns)&3; if(!t) return {ok:true};
      if(!canTurn(p.t)) return {ok:false, reason:'only faces one way'};
      var r=((p.r||0)+t)&3;
      /* reTiles(desks): an odd turn swaps the stored effective box, as the builder does */
      var nw=(r&1)?p.h:p.w, nh=(r&1)?p.w:p.h;
      if(nw!==p.w||nh!==p.h){
        var ow=p.w, oh=p.h; p.w=nw; p.h=nh;      // validate with SELF excluded by identity
        var okv=propValid(p);
        p.w=ow; p.h=oh;
        if(!okv) return {ok:false, reason:'blocked spot'};
      }
      if(!noUndo) pushUndo('rotate '+p.t);
      p.w=nw; p.h=nh;
      if(r) p.r=r; else delete p.r;
      layoutDirty=true; rebuildWalk(); rebuildPropItems(); saveLayout(); setAgents(agents);
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true, r:r};
    }
    function mirrorProp(p, noUndo){
      if(!p) return {ok:false, reason:'no prop'};
      if(!noUndo) pushUndo('flip '+p.t);
      if(p.m) delete p.m; else p.m=1;
      layoutDirty=true; rebuildPropItems(); saveLayout();
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true, m:p.m?1:0};
    }
    function propAtTile(tx,ty){
      for(var i=level.props.length-1;i>=0;i--){ var q=level.props[i];
        if(tx>=q.x&&tx<q.x+q.w&&ty>=q.y&&ty<q.y+q.h) return q; }
      return null;
    }
    function orientSelection(dir){
      var targets=(selProps||[]).slice();
      if(!targets.length && build.hoverTile){ var q=propAtTile(build.hoverTile.tx,build.hoverTile.ty); if(q) targets=[q]; }
      targets.forEach(function(p){ rotateProp(p, dir<0?-1:1); });
      return targets.length;
    }
    function mirrorSelection(){
      var targets=(selProps||[]).slice();
      if(!targets.length && build.hoverTile){ var q=propAtTile(build.hoverTile.tx,build.hoverTile.ty); if(q) targets=[q]; }
      targets.forEach(function(p){ mirrorProp(p); });
      return targets.length;
    }
    /* ---- selection inspector data + verbs (StarNet #refit-selection) ---- */
    function selectionDetails(){
      return (selProps||[]).map(function(p){
        var d=propsById[p.t]||{};
        return {t:p.t, x:p.x, y:p.y, w:p.w, h:p.h, r:p.r||0, m:p.m||0,
                label:p.label||d.label||p.t, agentId:p.agentId||null,
                workstation:!!(d.seat&&d.cat==='workstation'&&!d.sit)};
      });
    }
    function duplicateSelection(){
      if(!selProps||!selProps.length) return {ok:false, reason:'nothing selected'};
      pushUndo('duplicate selection');
      var placed=0;
      selProps.forEach(function(p){
        var c=null, tries=[[1,1],[0,p.h],[-1,0],[0,-p.h],[2,0],[0,2]];
        for(var i=0;i<tries.length;i++){ var cand={t:p.t,x:p.x+tries[i][0],y:p.y+tries[i][1],w:p.w,h:p.h}; if(propValid(cand)){ c=cand; break; } }
        if(!c) return;
        c._id='p'+level.props.length; level.props.push(c); placed++;
        var def=propsById[c.t]; if(def&&!propImgs[c.t]) loadImage(url(def.png)).then(function(im){ if(im) propImgs[c.t]=im; });
      });
      rebuildWalk(); rebuildPropItems(); saveLayout(); setAgents(agents);
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:placed>0, placed:placed};
    }
    function moveSelectionTo(x,y){
      if(!selProps||!selProps.length) return {ok:false, reason:'nothing selected'};
      x=+x; y=+y; if(!isFinite(x)||!isFinite(y)) return {ok:false, reason:'bad position'};
      var p=selProps[0], dx=x-p.x, dy=y-p.y, ok=true;
      selProps.forEach(function(q){ if(!propValid({t:q.t,x:q.x+dx,y:q.y+dy,w:q.w,h:q.h})) ok=false; });
      if(!ok) return {ok:false, reason:'blocked spot'};
      pushUndo('move selection');
      selProps.forEach(function(q){ q.x+=dx; q.y+=dy; });
      layoutDirty=true; rebuildWalk(); rebuildPropItems(); saveLayout(); setAgents(agents);
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true};
    }
    function setPropAgent(t,x,y,agentId){
      var p=propAtTile(x,y); if(!p) return {ok:false, reason:'no prop there'};
      if(agentId) p.agentId=agentId; else delete p.agentId;
      saveLayout();
      return {ok:true, agentId:p.agentId||null};
    }
    function removePropAtTile(tx,ty){
      var hit=null, hy=-1e9;
      (level.props||[]).forEach(function(p){
        if(tx>=p.x&&tx<p.x+p.w&&ty>=p.y&&ty<p.y+p.h){
          var ky=(p.y+p.h)*TILE+geo.oy; if(ky>=hy){ hy=ky; hit=p; }
        }
      });
      if(!hit) return {ok:false, reason:'nothing there'};
      var i=level.props.indexOf(hit); if(i<0) return {ok:false, reason:'gone'};
      pushUndo('remove '+hit.t);
      level.props.splice(i,1);
      level.props.forEach(function(p,j){ p._id='p'+j; });
      layoutDirty=true;
      rebuildWalk(); rebuildPropItems();
      saveLayout();
      setAgents(agents);
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true, removed:hit};
    }
    function resetLayout(){
      try{ global.localStorage.removeItem(LAYOUT_LS); }catch(e){}
      if(global.location && global.location.reload) global.location.reload();
    }
    function nowMs(){ return (global.performance?global.performance.now():Date.now()); }
    function relabelProps(){ (level.props||[]).forEach(function(p,i){ p._id='p'+i; }); }
    /* StarNet drawGhost tints: green legal, red refused, amber = it will disturb
     * live machinery (here: a seat/work desk a bot is assigned to). */
    function ghostRectTint(g, rc, ok, warn, k){
      k=(k==null)?1:k;
      var fill = !ok ? 'rgba(255,90,80,'+(0.18*k)+')'
               : warn ? 'rgba(255,190,60,'+(0.16*k)+')'
                      : 'rgba(80,255,140,'+(0.16*k)+')';
      var line = !ok ? 'rgba(255,120,110,'+(0.95*k)+')'
               : warn ? 'rgba(255,200,90,'+(0.95*k)+')'
                      : 'rgba(120,255,170,'+(0.95*k)+')';
      var x=rc.x1*TILE+geo.ox, y=rc.y1*TILE+geo.oy,
          w=(rc.x2-rc.x1+1)*TILE, h=(rc.y2-rc.y1+1)*TILE;
      g.globalAlpha=1; g.fillStyle=fill; g.fillRect(x,y,w,h);
      g.strokeStyle=line; g.lineWidth=1.5; g.strokeRect(x+0.5,y+0.5,w-1,h-1);
      return {x:x,y:y,w:w,h:h};
    }
    function drawBuildOverlay(g){
      if(!build.active) return;
      var nw=nowMs(), i;
      /* SELECT hover / DELETE hover on an existing prop */
      if(build.hover){
        if(build.tool==='select'){
          g.strokeStyle='rgba(220,240,255,0.9)'; g.lineWidth=1.5; g.setLineDash([4,3]);
          g.strokeRect(build.hover.x*TILE+geo.ox+0.5, build.hover.y*TILE+geo.oy+0.5,
                       build.hover.w*TILE-1, build.hover.h*TILE-1);
          g.setLineDash([]);
        } else if(build.tool==='reclaim'){
          ghostRectTint(g, propFootprint(build.hover), false, false, 0.6);
        }
      }
      /* room / hallway stamp or drag */
      var rg = build.drag ? roomGhost() : build.stampRect;
      if(rg){
        var v=canPlaceRoom(rg, build.tool==='hall'?'corridor':(build.roomKind||'hab'));
        var box=ghostRectTint(g, rg, v.ok, refsUnder(rg).length>0, 0.8);
        g.globalAlpha=0.95; g.fillStyle=v.ok?'#dff3ff':'#ffd9d4';
        g.font='10px monospace';
        var label=((rg.x2-rg.x1+1)+'×'+(rg.y2-rg.y1+1))+(v.ok?'':(' · '+v.reason));
        var ly=(box.y-4 < geo.minY*TILE+geo.oy) ? box.y+box.h+11 : box.y-4;
        g.fillText(label, box.x+3, ly);
      }
      /* armed equipment ghost */
      var gh=build.ghost;
      if(gh && gh.t){
        var def=propsById[gh.t];
        if(def){
          var ok=false;
          try{ ok=propValid({t:gh.t, x:gh.tx, y:gh.ty, w:def.w, h:def.h}); }catch(e){}
          var warn=refsUnder({x1:gh.tx,y1:gh.ty,x2:gh.tx+def.w-1,y2:gh.ty+def.h-1}).length>0;
          var pb=ghostRectTint(g,{x1:gh.tx,y1:gh.ty,x2:gh.tx+def.w-1,y2:gh.ty+def.h-1},ok,warn,1);
          var im=propImgs[gh.t];
          if(im){ g.globalAlpha=0.6; var dw=im.width/4, dh=im.height/4;
                 g.drawImage(im, pb.x+pb.w/2-dw/2, pb.y+pb.h-dh, dw, dh); g.globalAlpha=1; }
          if(warn){ g.globalAlpha=0.9; g.fillStyle='#ffd27a'; g.font='9px monospace';
                    g.fillText('re-seats the crew', pb.x+3, pb.y-4<geo.minY*TILE+geo.oy?pb.y+pb.h+10:pb.y-4); }
        }
      }
      /* SURFACE: highlight the room under the cursor */
      if(build.tool==='paint' && build.hoverTile){
        var rm=roomAt(build.hoverTile.tx, build.hoverTile.ty);
        if(rm) rm.rects.forEach(function(r2){ ghostRectTint(g, r2, true, false, 0.30); });
      }
      /* COPY hand preview */
      if(build.tool==='dupe' && dupeHand && build.hoverTile){
        if(dupeHand.kind==='prop' && propsById[dupeHand.t]){
          var d2=propsById[dupeHand.t], t=build.hoverTile;
          var candOk=false;
          try{ candOk=propValid({t:dupeHand.t,x:t.tx,y:t.ty,w:d2.w,h:d2.h}); }catch(e){}
          ghostRectTint(g,{x1:t.tx,y1:t.ty,x2:t.tx+d2.w-1,y2:t.ty+d2.h-1},candOk,false,0.7);
        }
      }
      /* selection outlines + rubber band */
      selProps.forEach(function(p){
        g.strokeStyle='rgba(220,240,255,0.85)'; g.lineWidth=1.2; g.setLineDash([3,3]);
        g.strokeRect(p.x*TILE+geo.ox+0.5, p.y*TILE+geo.oy+0.5, p.w*TILE-1, p.h*TILE-1);
        g.setLineDash([]);
      });
      if(selBox) ghostRectTint(g, selBox, true, false, 0.5);
      /* rejected-edit pulse */
      if(build.flash && !build.flash.ok && (nw-build.flash.at)<450 && build.flash.rect){
        var fr=build.flash.rect, a=1-(nw-build.flash.at)/450;
        g.globalAlpha=0.4*a; g.strokeStyle='#f87171'; g.lineWidth=2;
        g.strokeRect(fr.x*TILE+geo.ox-2, fr.y*TILE+geo.oy-2, fr.w*TILE+4, fr.h*TILE+4);
        g.globalAlpha=1;
      }
      /* floating tip (why an edit was refused) */
      if(build.tip && (nw-build.tip.at)<1600){
        g.globalAlpha=Math.min(1, (1600-(nw-build.tip.at))/400);
        g.fillStyle='#ffb4b0'; g.font='10px monospace';
        g.fillText(build.tip.text, geo.minX*TILE+geo.ox+6, geo.minY*TILE+geo.oy-6);
        g.globalAlpha=1;
      }
    }
    function flashTip(text){ build.tip={text:text, at:nowMs()}; lastT=0; }
    /* =====================================================================
       STATION EDITOR — ported from StarNet frontend/app/build.js.
       Tool ids, key numbers, verbs/hints, the snapshot-per-mutation undo
       history and SELECT-drag semantics follow the original. Belts and
       conveyor lines are factory workflow mechanics with no office
       counterpart in this dashboard, so they are omitted rather than faked.
       ===================================================================== */
    var TOOLS=[
      {id:'select',  key:'0', label:'SELECT',   verb:'click to select · drag a selected piece to move it',
       hint:'click to select · drag a selected piece to move it · drag a box on empty floor to select several', cursor:'default'},
      {id:'room',    key:'1', label:'ROOM',     verb:'click to place · drag to size',
       hint:'click the deck to place a room at the last size you drew, or drag out any size', cursor:'crosshair'},
      {id:'hall',    key:'2', label:'HALLWAY',  verb:'click to run · drag to size',
       hint:'click to run a corridor at the last length you drew, or drag along an axis for any length', cursor:'crosshair'},
      {id:'paint',   key:'3', label:'SURFACE',  verb:'click a room to lay this deck',
       hint:'click a room floor to lay the deck · click its rim to clad the walls · drag to paint single tiles', cursor:'cell'},
      {id:'reclaim', key:'5', label:'DELETE',   verb:'click anything to delete it',
       hint:'click a prop or room to delete it · drag across props to clear several (UNDO restores)', cursor:'not-allowed'},
      {id:'prop',    key:'6', label:'PROPS',    verb:'click the deck to place it',
       hint:'pick equipment below, then click the deck to place your selection', cursor:'crosshair'},
      {id:'belt',  key:'7', label:'BELT',       verb:'click a machine, then another to connect with a belt',
       hint:'click a machine, then another machine to connect them with a belt · shift+drag to lay belt along a path', cursor:'crosshair'},
      {id:'dupe',    key:'8', label:'COPY',     verb:'click a prop or room to copy it',
       hint:'click a prop or room to pick up a copy · every later click stamps one', cursor:'copy'},
      {id:'conveyorLine', key:'9', label:'CONVEYOR LINE', verb:'place a conveyor line segment',
       hint:'click to place a conveyor line segment · shift+click to extend the line', cursor:'crosshair'}
        ];
    var toolById={}; TOOLS.forEach(function(t){ toolById[t.id]=t; });
    var STAMP={ room:{w:7,h:5}, hall:{len:8,width:2,vert:true} };
    var PAINT_STYLES=Object.keys(FLOOR_STYLES), PAINT_KEYS={
      deck:PAINT_STYLES.slice(), mat:Object.keys(FLOOR_PITCH),
      wall:['hull','cobalt','rust','sterile','oak','ash','concrete','bone','white']
    };
    var paintSel={axis:'deck', style:'oak', mat:'plank'};
    var undoStack=[], redoStack=[], UNDO_CAP=120;
    var selProps=[], selBox=null, dupeHand=null;
    /* ---- undo / redo: one deep snapshot per mutation (worldmodel.js snapshot) ---- */
    function docSnapshot(){
      return {
        order:(level.order||[]).slice(),
        rooms:JSON.parse(JSON.stringify(level.rooms||{})),
        props:(level.props||[]).map(function(p){ return {t:p.t,x:p.x,y:p.y,w:p.w,h:p.h}; })
      };
    }
    function docRestore(d){
      level.order=(d.order||[]).slice();
      level.rooms=JSON.parse(JSON.stringify(d.rooms||{}));
      level.props=(d.props||[]).map(function(p){ return {t:p.t,x:p.x,y:p.y,w:p.w,h:p.h}; });
      level.props.forEach(function(p,i){ p._id='p'+i; });
    }
    function historyState(){ return {undo:undoStack.length, redo:redoStack.length,
      last:undoStack.length ? undoStack[undoStack.length-1].label : null}; }
    function pushUndo(label){
      try{
        undoStack.push({label:String(label||'edit').slice(0,32), doc:docSnapshot()});
        if(undoStack.length>UNDO_CAP) undoStack.shift();
        redoStack.length=0;
      }catch(e){}
      if(opts.onHistoryChange) opts.onHistoryChange(historyState());
    }
    function undo(){
      if(!undoStack.length) return {ok:false};
      var s=undoStack.pop();
      redoStack.push({label:s.label, doc:docSnapshot()});
      docRestore(s.doc); applyLayout(true);
      if(opts.onHistoryChange) opts.onHistoryChange(historyState());
      return {ok:true, label:s.label};
    }
    function redo(){
      if(!redoStack.length) return {ok:false};
      var s=redoStack.pop();
      undoStack.push({label:s.label, doc:docSnapshot()});
      docRestore(s.doc); applyLayout(true);
      if(opts.onHistoryChange) opts.onHistoryChange(historyState());
      return {ok:true, label:s.label};
    }
    /* Rebuild everything derived from the station document: walk map, prop
     * render order, the static floor/wall bake, then persist + re-seat. */
    function applyLayout(refit){
      layoutDirty=true;
      buildGeo(); rebuildWalk(); rebuildPropItems();
      bake();
      saveLayout();
      setAgents(agents);
      if(refit) fitCamera();
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
    }
    /* ---- rooms ---- */
    function normRect(a,b,c,d){ return {x1:Math.min(a,c), y1:Math.min(b,d), x2:Math.max(a,c), y2:Math.max(b,d)}; }
    function roomAt(tx,ty){
      for(var i=0;i<geo.rooms.length;i++){ var rm=geo.rooms[i];
        for(var k=0;k<rm.rects.length;k++){ var rc=rm.rects[k];
          if(tx>=rc.x1&&tx<=rc.x2&&ty>=rc.y1&&ty<=rc.y2) return rm; } }
      return null;
    }
    function rectHitsProp(rc){
      for(var i=0;i<level.props.length;i++){ var p=level.props[i], d=propsById[p.t];
        if(!d||!d.blocks||d.flat) continue;
        if(!(p.x+p.w-1<rc.x1||p.x>rc.x2||p.y+p.h-1<rc.y1||p.y>rc.y2)) return true;
      }
      return false;
    }
    function canPlaceRoom(rc, kind){
      if(!rc || rc.x2<rc.x1 || rc.y2<rc.y1) return {ok:false, reason:'empty'};
      var w=rc.x2-rc.x1+1, h=rc.y2-rc.y1+1;
      if(kind==='corridor'){
        if(w*h<2 || Math.max(w,h)<3) return {ok:false, reason:'corridor too short'};
      } else if(w<3||h<3) return {ok:false, reason:'a room needs at least 3×3 tiles'};
      var lim=8;
      if(rc.x1<geo.minX-lim||rc.y1<geo.minY-lim||rc.x2>geo.maxX+lim||rc.y2>geo.maxY+lim)
        return {ok:false, reason:'outside the buildable deck'};
      for(var y=rc.y1;y<=rc.y2;y++)for(var x=rc.x1;x<=rc.x2;x++)
        if(geo.floor[x+','+y]) return {ok:false, reason:'overlaps an existing room'};
      if(rectHitsProp(rc)) return {ok:false, reason:'a machine stands there'};
      return {ok:true};
    }
    function addRoom(rc, kind){
      var n=Object.keys(level.rooms||{}).length+1;
      var id='r'+Math.random().toString(36).slice(2,7);
      var rm={ id:id, kind:kind||'hab', name:kind==='corridor'?'':'ROOM '+n,
        rects:[{x1:rc.x1,y1:rc.y1,x2:rc.x2,y2:rc.y2}],
        floorStyle:kind==='corridor'?'corridor':'hull',
        floorMat:kind==='corridor'?'tread':'spine',
        wallStyle:null, wallMat:null, hullStyle:null, hullMat:null, tier:0, floorPaint:{} };
      level.rooms=level.rooms||{}; level.rooms[id]=rm;
      level.order=level.order||[]; level.order.push(id);
      return rm;
    }
    function deleteRoom(rm){
      var id=rm.id, inside=[];
      (level.props||[]).forEach(function(p){
        for(var k=0;k<rm.rects.length;k++){ var rc=rm.rects[k];
          if(p.x>=rc.x1&&p.x<=rc.x2&&p.y>=rc.y1&&p.y<=rc.y2){ inside.push(p); break; } }
      });
      if(inside.length) return {ok:false, reason:inside.length+' machine(s) inside'};
      delete level.rooms[id];
      level.order=(level.order||[]).filter(function(k){ return k!==id; });
      return {ok:true};
    }
    /* surfaces: setDeck / setWalls / paintTiles — the SURFACE tool's three verbs */
    function setDeck(rm, style, mat){ rm.floorStyle=style; if(mat) rm.floorMat=mat; }
    function setWalls(rm, style, mat){ rm.wallStyle=style; if(mat) rm.wallMat=mat; }
    function paintTiles(rm, tiles, style){
      rm.floorPaint=rm.floorPaint||{};
      tiles.forEach(function(t){ rm.floorPaint[t.x+','+t.y]=style; });
    }
    function roomIsRim(rm, tx, ty){
      for(var k=0;k<rm.rects.length;k++){ var rc=rm.rects[k];
        if(tx<rc.x1||tx>rc.x2||ty<rc.y1||ty>rc.y2) continue;
        if(tx===rc.x1||tx===rc.x2||ty===rc.y1||ty===rc.y2) return true;
      }
      return false;
    }
    /* ---- selection ---- */
    function propIndexAt(tx,ty){
      var hit=-1, hy=-1e9;
      (level.props||[]).forEach(function(p,i){
        if(tx>=p.x&&tx<p.x+p.w&&ty>=p.y&&ty<p.y+p.h){
          var ky=(p.y+p.h)*TILE+geo.oy; if(ky>=hy){ hy=ky; hit=i; } }
      });
      return hit;
    }
    function selectProps(list, additive){
      if(!additive) selProps=[];
      list.forEach(function(p){ if(selProps.indexOf(p)<0) selProps.push(p); });
      selBox=null;
      if(opts.onSelectionChange) opts.onSelectionChange(selectionState());
    }
    function clearSelection(){ selProps=[]; selBox=null;
      if(opts.onSelectionChange) opts.onSelectionChange(selectionState()); }
    function selectionState(){ return {count:selProps.length,
      ids:selProps.map(function(p){ return p._id; })}; }
    function deleteSelection(){
      if(!selProps.length) return;
      pushUndo('delete '+selProps.length+' piece(s)');
      selProps.forEach(function(p){ var i=level.props.indexOf(p); if(i>=0) level.props.splice(i,1); });
      relabelProps(); clearSelection(); applyLayout(false);
    }
    /* Amber warning: the footprint touches a seat/work desk a bot is assigned to
     * (StarNet's warn tint = "this edit connects to / disturbs live machinery"). */
    function refsUnder(rc){
      var hits=[];
      Object.keys(botDesks||{}).forEach(function(b){
        var d=botDesks[b]||{};
        ['seat','work'].forEach(function(slot){
          var s=d[slot]; if(!s) return;
          var at=s.indexOf('@'); if(at<0) return;
          var t=s.slice(0,at), xy=s.slice(at+1).split(','), x=+xy[0], y=+xy[1];
          for(var i=0;i<level.props.length;i++){ var p=level.props[i];
            if(p.t===t&&p.x===x&&p.y===y &&
               !(p.x+p.w-1<rc.x1||p.x>rc.x2||p.y+p.h-1<rc.y1||p.y>rc.y2)) hits.push(s);
          }
        });
      });
      return hits;
    }
    /* ---- ghosts ---- */
    function roomGhost(){
      if(!build.drag) return null;
      var a=build.drag.a, b=build.drag.b;
      if(build.tool==='hall'){
        var vert = Math.abs(b.y-a.y) >= Math.abs(b.x-a.x) ? STAMP.hall.vert : false;
        var w = STAMP.hall.width;
        if(vert){ var cy=Math.min(a.y,b.y), len=STAMP.hall.len;
          return {x1:a.x-Math.floor(w/2), y1:cy, x2:a.x-Math.floor(w/2)+w-1, y2:cy+len-1}; }
        var cx=Math.min(a.x,b.x);
        return {x1:cx, y1:a.y-Math.floor(w/2), x2:cx+STAMP.hall.len-1, y2:a.y-Math.floor(w/2)+w-1};
      }
      return normRect(a.x,a.y,b.x,b.y);
    }
    function drawGrid(g){
      if(!build.active) return;
      var x1=Math.max(geo.minX-GRID_APRON, Math.floor((-cam.panX/cam.scale-geo.ox)/TILE)-1);
      var x2=Math.min(geo.maxX+GRID_APRON, Math.ceil(((canvas.clientWidth-cam.panX)/cam.scale-geo.ox)/TILE)+1);
      var y1=Math.max(geo.minY-GRID_APRON, Math.floor((-cam.panY/cam.scale-geo.oy)/TILE)-1);
      var y2=Math.min(geo.maxY+GRID_APRON, Math.ceil(((canvas.clientHeight-cam.panY)/cam.scale-geo.oy)/TILE)+1);
      if(cam.scale*TILE < 5) return;                       // faded out when tiny
      var minor = build.tool==='select' ? 0.05 : 0.15;
      var major = build.tool==='select' ? 0.10 : 0.20;
      var x, y;
      g.lineWidth=1;
      g.strokeStyle='rgba(150,200,255,'+minor.toFixed(2)+')';
      g.beginPath();
      for(x=x1;x<=x2+1;x++){ var px=x*TILE+geo.ox+0.5; g.moveTo(px,y1*TILE+geo.oy); g.lineTo(px,(y2+1)*TILE+geo.oy); }
      for(y=y1;y<=y2+1;y++){ var py=y*TILE+geo.oy+0.5; g.moveTo(x1*TILE+geo.ox,py); g.lineTo((x2+1)*TILE+geo.ox,py); }
      g.stroke();
      g.strokeStyle='rgba(150,200,255,'+major.toFixed(2)+')';
      g.beginPath();
      for(x=x1;x<=x2+1;x++){ if(((x%GRID_MAJOR)+GRID_MAJOR)%GRID_MAJOR) continue;
        var qx=x*TILE+geo.ox+0.5; g.moveTo(qx,y1*TILE+geo.oy); g.lineTo(qx,(y2+1)*TILE+geo.oy); }
      for(y=y1;y<=y2+1;y++){ if(((y%GRID_MAJOR)+GRID_MAJOR)%GRID_MAJOR) continue;
        var qy=y*TILE+geo.oy+0.5; g.moveTo(x1*TILE+geo.ox,qy); g.lineTo((x2+1)*TILE+geo.ox,qy); }
      g.stroke();
    }
    var GRID_APRON=16, GRID_MAJOR=8;
    function drawCrosshair(g){
      if(!build.active || !build.hoverTile) return;
      if(['room','hall','paint','reclaim','prop','dupe','place','remove'].indexOf(build.tool)<0) return;
      var t=build.hoverTile;
      g.strokeStyle='rgba(160,210,255,0.28)'; g.lineWidth=1;
      g.beginPath();
      g.moveTo(t.tx*TILE+geo.ox, geo.minY*TILE+geo.oy); g.lineTo(t.tx*TILE+geo.ox, (geo.maxY+1)*TILE+geo.oy);
      g.moveTo(geo.minX*TILE+geo.ox, t.ty*TILE+geo.oy); g.lineTo((geo.maxX+1)*TILE+geo.ox, t.ty*TILE+geo.oy);
      g.stroke();
    }
    /* ---------- per-frame item buffers (perf: no per-frame allocation) ---------- */
    var frameItems=[], propItems=[], itemCmp=function(a,b){return a.y-b.y;};
    function rebuildPropItems(){
      propItems.length=0;
      (level.props||[]).forEach(function(p){
        var def=propsById[p.t]; if(!def||def.flat) return;
        propItems.push({y:(p.y+p.h)*TILE+geo.oy, kind:'prop', p:p});
      });
      propItems.sort(itemCmp);
    }
    /* ---------- bake (floors + walls + hull + light pools) ---------- */
    function bake(){
      baseCv = document.createElement('canvas'); baseCv.width=geo.W; baseCv.height=geo.H;
      var g = baseCv.getContext('2d');
      g.imageSmoothingEnabled=false;
      // hull skirt under every room (stationbake hullC extrusion, simplified)
      geo.rooms.forEach(function(rm){
        rm.rects.forEach(function(rc){
          var x=rc.x1*TILE+geo.ox, y=rc.y1*TILE+geo.oy, w=(rc.x2-rc.x1+1)*TILE, h=(rc.y2-rc.y1+1)*TILE;
          g.fillStyle=HULL_C; g.fillRect(x-5,y-5,w+10,h+10);
          g.fillStyle=shade(HULL_C,0.06); g.fillRect(x-5,y-5,w+10,2);
        });
      });
      // floors
      geo.rooms.forEach(function(rm){
        var baseCol = FLOOR_STYLES[rm.floorStyle] || FLOOR_STYLES.hull;
        var pitch = FLOOR_PITCH[rm.floorMat] || [4,3];
        rm.rects.forEach(function(rc){
          for(var ty=rc.y1;ty<=rc.y2;ty++)for(var tx=rc.x1;tx<=rc.x2;tx++){
            var x=tx*TILE+geo.ox, y=ty*TILE+geo.oy;
            var hv=hash2(tx,ty);
            /* SURFACE tool per-tile override (room.floorPaint) */
            var painted=(rm.floorPaint&&rm.floorPaint[tx+','+ty])||null;
            var cellCol=painted?(FLOOR_STYLES[painted]||baseCol):baseCol;
            var tone=((hv%7)-3)*0.008;
            g.fillStyle=shade(cellCol,tone);
            g.fillRect(x,y,TILE,TILE);
            if(painted){
              g.fillStyle=shade(cellCol,-0.30); g.fillRect(x,y,TILE,1); g.fillRect(x,y,1,TILE);
              g.fillStyle=shade(cellCol,0.12);  g.fillRect(x,y+TILE-1,TILE,1); g.fillRect(x+TILE-1,y,1,TILE);
              continue;
            }
            // plate seams on the material pitch
            var seam=shade(baseCol,-0.34), hi=shade(baseCol,0.10);
            if((tx-rc.x1)%pitch[0]===0){ g.fillStyle=seam; g.fillRect(x,y,1,TILE); g.fillStyle=hi; g.fillRect(x+1,y,1,TILE); }
            if((ty-rc.y1)%pitch[1]===0){ g.fillStyle=seam; g.fillRect(x,y,TILE,1); g.fillStyle=hi; g.fillRect(x,y+1,TILE,1); }
            // rivets at plate corners
            if((tx-rc.x1)%pitch[0]===0&&(ty-rc.y1)%pitch[1]===0){
              g.fillStyle=shade(baseCol,0.22); g.fillRect(x+2,y+2,1,1);
              g.fillStyle=shade(baseCol,-0.4); g.fillRect(x+2,y+3,1,1);
            }
            // sparse wear specks (deterministic)
            if(hv%11===0){ g.fillStyle=shade(baseCol,-0.12); g.fillRect(x+3+(hv%6),y+4+((hv>>>5)%5),2,1); }
            if(rm.floorMat==='plank'&&((ty-rc.y1)%pitch[1]===0)){ // wood grain
              g.fillStyle=shade(baseCol,-0.10); g.fillRect(x+2+((hv>>>3)%4),y+5+((hv>>>7)%4),5,1);
            }
          }
        });
      });
      /* ---- WALLS: ported from stationbake.js (bakeTallNorthFace / bakeSideFace /
         faceGrade / crownPlate / bakeWallCastShadow). A wall is a STANDING face
         crowned by a lit cap — that crown is how a top-down view reads height. ---- */
      var WALL_UP=30, WALL_CORUP=30, WALL_CAPH=4;
      function wallPal(rm){
        var base=FLOOR_STYLES[rm.wallStyle || (rm.kind==='corridor'?'hull':rm.floorStyle)] || WALL_FACE;
        return { base:base, face:shade(base,-0.32), top:shade(base,-0.10), cap:shade(base,0.30) };
      }
      function faceGradeRect(g,X,topY,w,h,tone){
        var steps=[[0,0.14],[0.26,0.05],[0.55,-0.03],[0.78,-0.10]], i, y0, y1;
        for(i=0;i<steps.length;i++){
          y0=topY+Math.round(h*steps[i][0]);
          y1=topY+(i+1<steps.length?Math.round(h*steps[i+1][0]):h);
          if(y1<=y0) continue;
          g.fillStyle=shade(tone,steps[i][1]); g.fillRect(X,y0,w,y1-y0);
        }
      }
      function crownRect(g,x,y,w,h,color){
        g.fillStyle=color; g.fillRect(x,y,w,h);
        g.fillStyle=shade(color,0.30); g.fillRect(x,y,w,1);
        g.fillStyle=shade(color,-0.45); g.fillRect(x,y+h-1,w,1);
      }
      function wallShadow(g,x,y,w,down){
        var i, a=0.20;
        for(i=0;i<6;i++){ g.fillStyle='rgba(0,0,0,'+a.toFixed(3)+')'; g.fillRect(x,y+i,w,1); a*=0.62; }
      }
      geo.rooms.forEach(function(rm){
        var pal=wallPal(rm), up=(rm.kind==='corridor'?WALL_CORUP:WALL_UP), tx, ty;
        rm.rects.forEach(function(rc){
          /* NORTH — tall standing face rising above the deck, crowned */
          for(tx=rc.x1;tx<=rc.x2;tx++){
            if(geo.floor[tx+','+(rc.y1-1)]) continue;
            var x=tx*TILE+geo.ox, y=rc.y1*TILE+geo.oy, topY=y-up, h=up+NFACE;
            wallShadow(g,x,y+NFACE,TILE,true);
            faceGradeRect(g,x,topY,TILE,h,pal.face);
            /* panel frame: a lit rail + a dark west seam every second tile */
            g.fillStyle=shade(pal.face,0.22); g.fillRect(x,topY+2,TILE,1);
            if(((tx-rc.x1)%2)===0){ g.fillStyle=shade(pal.face,-0.62); g.fillRect(x,topY+2,1,h-2);
                                    g.fillStyle=shade(pal.face,0.22); g.fillRect(x+1,topY+3,1,h-4); }
            else { g.fillStyle=shade(pal.face,-0.45); g.fillRect(x+TILE-2,topY+3,1,h-4);
                   g.fillStyle=shade(pal.face,-0.62); g.fillRect(x+TILE-1,topY+2,1,h-2); }
            /* dark hull lip above the crown, then the lit crown itself */
            g.fillStyle=shade(HULL_C,0.10); g.fillRect(x,topY-WALL_CAPH-2,TILE,2);
            crownRect(g,x,topY-WALL_CAPH,TILE,WALL_CAPH,pal.cap);
            /* floor-contact seam: darkest line in the room */
            g.fillStyle=shade(pal.base,-0.62); g.fillRect(x,y+NFACE,TILE,1);
          }
          /* SOUTH — the viewer-side wall reads as a low curb with a lit top */
          for(tx=rc.x1;tx<=rc.x2;tx++){
            if(geo.floor[tx+','+(rc.y2+1)]) continue;
            var xs=tx*TILE+geo.ox, ys=(rc.y2+1)*TILE+geo.oy;
            g.fillStyle=shade(pal.face,-0.10); g.fillRect(xs,ys-5,TILE,5);
            g.fillStyle=pal.cap; g.fillRect(xs,ys-5,TILE,1);
            g.fillStyle=shade(pal.base,-0.62); g.fillRect(xs,ys-1,TILE,1);
          }
          /* EAST / WEST — narrow standing side faces with a vertical crown */
          for(ty=rc.y1;ty<=rc.y2;ty++){
            var yv=ty*TILE+geo.oy;
            if(!geo.floor[(rc.x1-1)+','+ty]){
              var xw=rc.x1*TILE+geo.ox, tw=xw-FACEW, hw=up+NFACE, twy=yv-up;
              wallShadow(g,tw,yv+NFACE,FACEW,false);
              faceGradeRect(g,tw,twy,FACEW,hw,pal.face);
              g.fillStyle=shade(HULL_C,0.10); g.fillRect(tw,twy-WALL_CAPH-2,FACEW,2);
              crownRect(g,tw,twy-WALL_CAPH,FACEW,WALL_CAPH,pal.cap);
              g.fillStyle=shade(pal.base,-0.62); g.fillRect(tw,yv+NFACE,FACEW,1);
            }
            if(!geo.floor[(rc.x2+1)+','+ty]){
              var xe=(rc.x2+1)*TILE+geo.ox, txy=yv-up;
              wallShadow(g,xe,yv+NFACE,FACEW,false);
              faceGradeRect(g,xe,txy,FACEW,hw,pal.face);
              g.fillStyle=shade(HULL_C,0.10); g.fillRect(xe,txy-WALL_CAPH-2,FACEW,2);
              crownRect(g,xe,txy-WALL_CAPH,FACEW,WALL_CAPH,pal.cap);
              g.fillStyle=shade(pal.base,-0.62); g.fillRect(xe,yv+NFACE,FACEW,1);
            }
          }
        });
      });
      // flat decals (rugs) baked into the floor pass — world.js isFlatProp renders under bodies
      (level.props||[]).forEach(function(p){
        var def=propsById[p.t]; if(!def||!def.flat) return;
        var im=propImgs[p.t]; if(!im) return;
        var dw=im.width/4, dh=im.height/4; // furniture art is authored at 4x tile scale
        var cx=(p.x+p.w/2)*TILE+geo.ox, by=(p.y+p.h)*TILE+geo.oy;
        g.drawImage(im, cx-dw/2, by-dh, dw, dh);
      });
      // warm light pools on the deck (additive, subtle)
      g.globalCompositeOperation='lighter';
      lamps.forEach(function(L){
        var gr=g.createRadialGradient(L.x,L.y,4,L.x,L.y,L.r);
        gr.addColorStop(0,'rgba(255,190,110,0.10)');
        gr.addColorStop(0.6,'rgba(255,170,90,0.045)');
        gr.addColorStop(1,'rgba(255,170,90,0)');
        g.fillStyle=gr; g.fillRect(L.x-L.r,L.y-L.r,L.r*2,L.r*2);
      });
      g.globalCompositeOperation='source-over';
      // darkness overlay with pools carved out (stationbake lightCv concept)
      lightCv=document.createElement('canvas'); lightCv.width=geo.W; lightCv.height=geo.H;
      var lg=lightCv.getContext('2d');
      lg.fillStyle='rgba(7,5,3,0.40)'; lg.fillRect(0,0,geo.W,geo.H);
      lg.globalCompositeOperation='destination-out';
      lamps.forEach(function(L){
        var gr=lg.createRadialGradient(L.x,L.y,2,L.x,L.y,L.r);
        gr.addColorStop(0,'rgba(0,0,0,0.85)');
        gr.addColorStop(0.55,'rgba(0,0,0,0.5)');
        gr.addColorStop(1,'rgba(0,0,0,0)');
        lg.fillStyle=gr; lg.fillRect(L.x-L.r,L.y-L.r,L.r*2,L.r*2);
      });
      lg.globalCompositeOperation='source-over';
      // merge the darkness overlay into the static bake — one less full-canvas
      // blit per frame (was: stars + base + light = 3 full-canvas drawImages).
      g.drawImage(lightCv,0,0);
      lightCv=null;
      rebuildPropItems();
    }
    /* ---------- sprite loading + recolor ---------- */
    function loadSet(charId){
      if(setJobs[charId]) return setJobs[charId];
      var ch=charsById[charId]; if(!ch) return Promise.resolve(false);
      var jobs=[];
      Object.keys(ch.tracks).forEach(function(t){
        Object.keys(ch.tracks[t]).forEach(function(d){
          ch.tracks[t][d].forEach(function(p){
            if(imgCache[p]!==undefined) return;
            imgCache[p]=null;
            jobs.push(loadImage(url(p)).then(function(im){ imgCache[p]=im; }));
          });
        });
      });
      setJobs[charId]=Promise.all(jobs).then(function(){ loadedSets[charId]=true; return true; });
      return setJobs[charId];
    }
    /* Selective visor recolor — mirrors the assets.js design intent (js/assets.js:19-22,37-42):
     * the crew base is a white suit with glowing cyan visor eyes (~hue 190); the saturated
     * eyes carry the agent's accent while the suit stays white. StarNet's current filterFor()
     * returns '' (natively-colored skins, whole-sprite hue-rotate disabled), so instead of a
     * blanket ctx.filter we shift ONLY saturated cyan-band pixels to the accent hue. */
    function tinted(im, accent){
      if(!im || !accent || opts.recolor===false) return im;
      var key=(im.src||'')+'|'+accent;
      if(tintCache[key]) return tintCache[key];
      var c=document.createElement('canvas'); c.width=im.width; c.height=im.height;
      var x=c.getContext('2d',{willReadFrequently:true});
      x.drawImage(im,0,0);
      var d=x.getImageData(0,0,c.width,c.height), px=d.data;
      var target=hexToHsl(accent);
      for(var i=0;i<px.length;i+=4){
        if(px[i+3]<40) continue;
        var r=px[i]/255,g=px[i+1]/255,b=px[i+2]/255;
        var mx=Math.max(r,g,b),mn=Math.min(r,g,b);
        if(mx===mn) continue;
        var l=(mx+mn)/2, dd=mx-mn, s=l>0.5?dd/(2-mx-mn):dd/(mx+mn);
        if(s<0.30) continue;
        var h;
        if(mx===r)h=((g-b)/dd+(g<b?6:0))*60;else if(mx===g)h=((b-r)/dd+2)*60;else h=((r-g)/dd+4)*60;
        if(h<140||h>240) continue; // cyan/blue visor band only
        var rgb=hslToRgb(target.h, Math.min(1,s*1.05), l);
        px[i]=rgb[0];px[i+1]=rgb[1];px[i+2]=rgb[2];
      }
      x.putImageData(d,0,0);
      tintCache[key]=c;
      return c;
    }
    function footPad(im){ // assets.js:83-103 measureFootPad
      if(padCache.has(im)) return padCache.get(im);
      var pad=DEFAULT_FOOT;
      try{
        var w=im.width,h=im.height;
        var c=document.createElement('canvas');c.width=w;c.height=h;
        var x=c.getContext('2d',{willReadFrequently:true});
        x.drawImage(im,0,0);
        var band=Math.min(48,h), data=x.getImageData(0,h-band,w,band).data;
        outer:
        for(var y=band-1;y>=0;y--){
          for(var px=0;px<w;px++){ if(data[(y*w+px)*4+3]>16){ pad=(h-1)-(h-band+y); break outer; } }
        }
      }catch(e){}
      padCache.set(im,pad);
      return pad;
    }
    var trackPadCache={};   // assets.js getTrackPad: a perch anchors on ITS OWN track's margin
    function trackPadOf(key, frames){
      if(trackPadCache[key]!=null) return trackPadCache[key];
      var im=frames&&frames[0]?imgCache[frames[0]]:null;
      return (trackPadCache[key]= im? footPad(im) : DEFAULT_FOOT);
    }
    /* ---------- pose resolution (assets.js drawBody state machine) ---------- */
    function trackFrames(ch, names, dir8, dir){
      // pick8: prefer the 8-bucket direction when the set ships it, else 4-dir (assets.js:470-478)
      for(var i=0;i<names.length;i++){
        var t=names[i];
        if(!ch.tracks[t]) continue;
        if(dir8 && dir8!==dir && ch.tracks[t][dir8]) return {key:t+'.'+dir8, frames:ch.tracks[t][dir8]};
        if(ch.tracks[t][dir]) return {key:t+'.'+dir, frames:ch.tracks[t][dir]};
        var ds=Object.keys(ch.tracks[t]);
        if(ds.length) return {key:t+'.'+ds[0], frames:ch.tracks[t][ds[0]]};
      }
      return null;
    }
    function resolvePose(b, now){
      var ch=charsById[b.charId]; if(!ch) return null;
      var dir=b.dir||'south', dir8=b.dir8||dir;
      var fps=8, res=null;
      if(b.state==='walk'){
        res=trackFrames(ch,['walk'],dir8,dir); fps=10;               // assets.js:531
        if(!res){ res=trackFrames(ch,['rot','rotations','idle'],dir8,dir); }
      } else if(b.state==='sit'){
        if(b.working){ res=trackFrames(ch,['type','sit','rot'],dir,dir); fps=6; } // assets.js:545
        else { res=trackFrames(ch,['sit','rot'],dir,dir); fps=4; }                // assets.js:550
      } else {
        res=trackFrames(ch,['rot','rotations','idle'],dir8,dir); fps=8;           // assets.js:556
      }
      if(!res) return null;
      // idle blink: 130ms shut every 3300ms, staggered by phase (assets.js:613-619)
      if(b.state==='idle' && res.key.indexOf('rot')===0 || (b.state==='idle' && res.key.indexOf('idle')===0)){
        var kd=res.key.slice(res.key.lastIndexOf('.')+1);
        var bt=(now + b.aph*900) % 3300;
        if(bt<130 && ch.tracks.blink && ch.tracks.blink[kd]) res={key:'blink.'+kd, frames:ch.tracks.blink[kd]};
        // rare idle gesture/stretch, once through at 8fps (assets.js:582-606)
        var period=opts.gesturePeriod!=null?opts.gesturePeriod:5400000;
        if(bt>=130 && ch.tracks.gesture && ch.tracks.gesture[kd]){
          var glen=ch.tracks.gesture[kd].length, gdur=glen*125;
          var gph=(Math.abs(b.aph)%(2*Math.PI))/(2*Math.PI);
          var gt=(now + gph*period) % period;
          if(gt<gdur){ res={key:'gesture.'+kd, frames:ch.tracks.gesture[kd], fixedIdx:Math.min(glen-1,Math.floor(gt/125))}; }
        }
      }
      res.fps=fps;
      return res;
    }
    function frameIndex(b, res, now){
      var n=res.frames.length;
      if(res.fixedIdx!=null) return res.fixedIdx % n;
      if(b.state==='walk' && b.odo!=null){
        // distance-phased walk (assets.js:633-653): stride from visible height x scale x 0.56
        var ch=charsById[b.charId];
        var im=imgCache[res.frames[0]];
        var vh=(ch&&ch.sourceStandingHeight)||(im?im.height:92);
        var cycle=vh*(ch?ch.scale:2/3)*CYCLE_PER_HEIGHT;
        var stride=cycle/n;
        if(stride>0) return ((Math.floor(b.odo/stride+b.aph)%n)+n)%n;
      }
      var q=Math.floor(now/(1000/res.fps)+b.aph);
      return ((q%n)+n)%n;
    }
    /* ---------- bodies / behaviour ---------- */
    /* StarNet's workstation seat law (propanchor.js: deriveAnchor/sideTiles/centreOut/facingToward,
     * world.js deskSeat/seatCx/seatFoot). A workstation's chair is DERIVED, not hand-placed:
     * centre-out along the front (south) edge, first walkable tile wins. */
    function sideTilesOf(prop, side){
      var x=prop.x, y=prop.y, w=prop.w||1, h=prop.h||1, out=[];
      var i;
      if(side==='south') for(i=0;i<w;i++) out.push({tx:x+i,ty:y+h});
      else if(side==='north') for(i=0;i<w;i++) out.push({tx:x+i,ty:y-1});
      else if(side==='east') for(i=0;i<h;i++) out.push({tx:x+w,ty:y+i});
      else if(side==='west') for(i=0;i<h;i++) out.push({tx:x-1,ty:y+i});
      return out;
    }
    function centreOut(tiles){
      var mid=(tiles.length-1)/2;
      return tiles.map(function(t,i){return {t:t,i:i};})
        .sort(function(a,b){ return (Math.abs(a.i-mid)-Math.abs(b.i-mid)) || (b.i-a.i); })
        .map(function(o){return o.t;});
    }
    function facingToward(tx,ty,prop){
      var x=prop.x,y=prop.y,w=prop.w||1,h=prop.h||1;
      if(ty>=y+h) return 'north'; if(ty<y) return 'south';
      if(tx>=x+w) return 'west'; if(tx<x) return 'east'; return 'north';
    }
    var CW_TURN={south:'west',west:'north',north:'east',east:'south'};
    function deriveSeatAnchor(d){
      var order=['south','north','east','west'], r=(d.r||0)&3, i, k, j;
      for(i=0;i<r;i++){ var nx=order.map(function(s){return CW_TURN[s]||s;}); order=nx; }
      for(k=0;k<order.length;k++){
        var tiles=centreOut(sideTilesOf(d,order[k]));
        for(j=0;j<tiles.length;j++){ if(isWalk(tiles[j].tx,tiles[j].ty)) return {tx:tiles[j].tx,ty:tiles[j].ty,face:facingToward(tiles[j].tx,tiles[j].ty,d)}; }
      }
      return null;
    }
    /* A WORKSTATION is a desk-like prop with NO authored sit offset: StarNet draws
     * those with IndustrialTextures.workstationFit() and derives the chair at the
     * front edge. Leisure seats (bench/stool/chair, which carry a "sit" offset)
     * keep their own sprite and perch point. */
    function isWorkstation(t){ var d=propsById[t]; return !!(d && d.seat && d.cat==='workstation' && !d.sit); }
    /* StarNet's deskSeat(): the derived anchor plus the FRACTIONAL centre used for
     * the render/foot anchor — a 2-wide desk seats at x = x+w/2-0.5 (between its two
     * tiles), never at a tile centre, which is what parked every chair half a tile
     * to the right. Pathfinding keeps the integer tile; only pixels/feet use cx/cy. */
    function seatCxOf(prop, tx){ var c=prop.x+((prop.w||1)/2)-0.5; return Math.abs(c-tx)<=0.5?c:tx; }
    function seatCyOf(prop, ty){ var c=prop.y+((prop.h||1)/2)-0.5; return Math.abs(c-ty)<=0.5?c:ty; }
    function deskAnchor(d){
      var a=deriveSeatAnchor(d); if(!a) return null;
      var s={tx:a.tx, ty:a.ty, face:a.face, cx:seatCxOf(d,a.tx), cy:null};
      if(a.face==='east'||a.face==='west'){ s.cx=a.tx; s.cy=seatCyOf(d,a.ty); }   // world.js:3673
      return s;
    }
    /* Seat anchor: where a body's feet go when it sits on prop d (world.js seatFoot). */
    function seatSpot(d){
      if(isWorkstation(d.t)){
        var s=deskAnchor(d);
        if(s){
          var fx=(s.cx==null?s.tx:s.cx)+0.5, fy=(s.cy==null?s.ty:s.cy);
          return {tx:s.tx, ty:s.ty, px:fx*TILE+geo.ox, py:fy*TILE+TILE-1+geo.oy,
                  face:s.face, cx:s.cx, cy:s.cy};
        }
      }
      var def=propsById[d.t]||{};
      var st=def.sit||{};
      var dx=(st.dx!=null?st.dx:0.5), dy=(st.dy!=null?st.dy:0.35), face=st.face||'north';
      var px=(d.x+d.w*dx)*TILE+geo.ox, py=(d.y+d.h+dy)*TILE+geo.oy;
      return {tx:d.x+Math.floor(d.w*dx), ty:Math.round(d.y+d.h+dy), px:px, py:py, face:face, cx:null, cy:null};
    }
    /* Approach tile: the WALKABLE tile a body stands on before sitting. StarNet
     * resolves this from the prop anchor (world.js deskSeat -> deriveAnchor
     * approach:'south'); the GideoNatrix port must never path ONTO the seat
     * prop itself — chairs are solid, so targeting the chair tile made BFS
     * fail and bots ended up standing on (or floating beside) furniture. */
    function approachTile(d){
      if(!d||d.w==null) return null;
      var cx=d.x+Math.floor(d.w/2), cy=d.y+Math.floor(d.h/2);
      var cands=[[cx,d.y+d.h],[cx,d.y-1],[d.x-1,cy],[d.x+d.w,cy]];
      for(var i=0;i<cands.length;i++){
        if(isWalk(cands[i][0],cands[i][1])) return {tx:cands[i][0],ty:cands[i][1]};
      }
      return null;
    }
    /* ---------- workstation PRESETS (one-click kits, StarNet's stamp sets) ----------
       A preset is a list of [type, dx, dy] stamped around the clicked tile; every
       piece is validated before anything is committed, so a blocked kit places
       nothing rather than half a desk. */
    var PRESETS={
      'desk':        {label:'DESK',        hint:'a 2×1 desk — its chair is derived automatically',
                      items:[['desk',0,0]]},
      'desk pair':   {label:'DESK PAIR',   hint:'two desks side by side', items:[['desk',0,0],['desk2',3,0]]},
      'console row': {label:'CONSOLE ROW', hint:'console L + console', items:[['consoleL',0,0],['console',4,0]]},
      'workshop':    {label:'WORKSHOP',    hint:'workbench + desk + server cart', items:[['workbench',0,0],['desk',3,0],['gigs_servercart',6,0]]},
      'studio':      {label:'STUDIO',      hint:'media studio + intel cab', items:[['studio',0,0],['war_intelcab',3,0]]},
      'line':        {label:'FLOW LINE',   hint:'INBOX + BAY + BAY + LOOP + OUTBOX', items:[['intake',0,0],['bay',3,0],['bay',6,0],['loop',8,0],['outbox',3,2]]},
      /* layout presets — multi-piece room kits stamped on clear floor */
      'office row':  {label:'OFFICE ROW',  hint:'three desks in a row — chairs derive themselves', items:[['desk',0,0],['desk2',3,0],['desk',6,0]]},
      'lounge kit':  {label:'LOUNGE KIT',  hint:'couch + TV + a stool', items:[['couch',0,0],['tv',3,0],['stool',6,0]]},
      'lab kit':     {label:'LAB KIT',     hint:'fabricator + vat + easel', items:[['fabricator',0,0],['vat',3,0],['easel',6,0]]},
      'storage kit': {label:'STORAGE KIT', hint:'vault + shelf + crate', items:[['vault',0,0],['shelf',3,0],['crate',6,0]]}
    };

    /* ---------- STATION LAYOUT TEMPLATES ----------
       Ported from StarNet frontend/app/stationtemplates.js. Each WORK preset is a
       composition of wing rooms + connecting hallways + furniture, and stamps its
       workflow line (props + belt path). Applying one REPLACES the station layout,
       which is the "change layout" verb the original setup guide has. */
    var STATION_TEMPLATES=[
      {id:'software', name:'SOFTWARE STUDIO', rooms:5,
       desc:'A workshop, a Build & Test room, a review room and a library. A Builder makes each change and a Tester sends it back until it passes.',
       wings:[['engineering','west'],['buildTest','north'],['review','east'],['reading','south']]},
      {id:'research', name:'RESEARCH STATION', rooms:3,
       desc:'An analysis lab with a Research -> Write line, and a reference archive. One agent digs up sources, the next writes the brief.',
       wings:[['researchLab','north'],['archive','east']]},
      {id:'creative', name:'CREATIVE STUDIO', rooms:3,
       desc:'A design studio and a Draft & Review room. A Drafter writes it, and a Reviewer sends it back until it meets your brief.',
       wings:[['creative','north'],['creativeReview','east']]},
      {id:'operations', name:'OPERATIONS STATION', rooms:5,
       desc:'Dispatch, comms, archive and review rooms. Each incoming request is sorted to a code, research or general specialist.',
       wings:[['archive','west'],['comms','east'],['dispatch','north'],['review','south']]},
      {id:'cozy', name:'COZY WORKSHOP', rooms:3,
       desc:'Warm wood floors, a furnished lounge, and a front desk where one agent handles any job within a $5-a-day cap.',
       wings:[['cozyWorkshop','north'],['cozyLounge','south']]}
    ];
    /* kind, floorStyle, floorMat, name, props[[t,x,y,(facing)]], lineBlueprintId */
    var TEMPLATE_ROOMS={
      cozyWorkshop:{kind:'factory', floorStyle:'walnut', floorMat:'plank', name:'WORKROOM',
        props:[['plant',1,1],['plant',16,1],['desk',2,7],['industrial_drawerbank',12,7],['bookshelf',14,9]], line:'allowance_desk'},
      cozyLounge:{kind:'quarters', floorStyle:'walnut', floorMat:'plank', name:'LOUNGE',
        props:[['tv',2,1],['rug',1,2],['couch',1,5],['industrial_roundtable',11,4],['dinerchair',10,4,3],['dinerchair',13,4,1],['coffee',14,4],['bookshelf',12,1],['plant',16,1],['bunk',13,7],['plant',1,8]]},
      reading:{kind:'quarters', floorStyle:'walnut', floorMat:'plank', name:'LIBRARY',
        props:[['couch',1,1],['bookshelf',13,1],['plant',16,8],['industrial_roundtable',2,4]]},
      creative:{kind:'lab', floorStyle:'walnut', floorMat:'plank', name:'DESIGN STUDIO',
        props:[['desk',2,1],['easel',11,1],['plant',0,1],['plant',16,1],['bookshelf',1,8],['industrial_drawerbank',1,6],['industrial_roundtable',12,7],['dinerchair',11,7,3],['dinerchair',14,7,1]]},
      creativeReview:{kind:'hab', floorStyle:'ash', floorMat:'plank', name:'DRAFT & REVIEW',
        props:[['desk',3,1],['industrial_roundtable',10,2],['dinerchair',9,2,3],['dinerchair',12,2,1],['bookshelf',15,1],['plant',17,3]], line:'revision_loop'},
      review:{kind:'hab', floorStyle:'ash', floorMat:'resin', name:'REVIEW',
        props:[['desk',2,1],['whiteboard',11,0],['plant',16,1],['industrial_roundtable',7,4]]},
      researchLab:{kind:'lab', floorStyle:'teal', floorMat:'resin', name:'ANALYSIS',
        props:[['desk',3,1],['research_samplecart',12,1],['plant',16,1],['bookshelf',2,8],['bookshelf',12,8]], line:'research_line'},
      engineering:{kind:'factory', floorStyle:'hull', floorMat:'tread', name:'WORKSHOP',
        props:[['desk',3,1],['fabricator',11,1],['industrial_drawerbank',2,8],['crate',13,8]]},
      buildTest:{kind:'factory', floorStyle:'hull', floorMat:'tread', name:'BUILD & TEST',
        props:[['desk',1,6],['desk',5,6],['rack',13,6],['industrial_roundtable',12,9],['dinerchair',11,9,3],['dinerchair',14,9,1],['plant',17,6]], line:'build_test'},
      dispatch:{kind:'bridge', floorStyle:'cobalt', floorMat:'resin', name:'DISPATCH',
        props:[['consoleL',1,9],['desk',12,9],['plant',17,1]], line:'triage_desk'},
      comms:{kind:'bridge', floorStyle:'hull', floorMat:'resin', name:'COMMS',
        props:[['consoleL',3,1],['screens',10,0],['rack',12,1],['plant',16,1]]},
      archive:{kind:'hab', floorStyle:'walnut', floorMat:'plank', name:'ARCHIVE',
        props:[['bookshelf',2,1],['bookshelf',6,1],['bookshelf',10,1],['plant',16,1],['desk',3,7]]}
    };
    /* [x, y, hallX1, hallY1, hallX2, hallY2] -- every wing room is 18 x 11 */
    var TEMPLATE_SLOTS={
      east:{x:21, y:0,  hall:[18,4,20,6]},
      west:{x:-21, y:0, hall:[-3,4,-1,6]},
      north:{x:0, y:-14, hall:[7,-3,10,-1]},
      south:{x:0, y:14,  hall:[7,11,10,13]}
    };
    /* workflow line blueprints (StarNet worldmodel BLUEPRINTS): props + ordered belt path */
    var TEMPLATE_LINES={
      allowance_desk:{props:[{t:'intake',x:0,y:0,label:'ALLOWANCE'},{t:'bay',x:5,y:0,role:'GENERALIST'},{t:'outbox',x:10,y:0}],
        belts:[[2,1],[3,1],[4,1],[7,1],[8,1],[9,1]]},
      research_line:{props:[{t:'intake',x:0,y:0},{t:'bay',x:5,y:0,role:'RESEARCHER'},{t:'bay',x:10,y:0,role:'WRITER'},{t:'outbox',x:15,y:0}],
        belts:[[2,1],[3,1],[4,1],[7,1],[8,1],[9,1],[12,1],[13,1],[14,1]]},
      revision_loop:{props:[{t:'intake',x:0,y:3},{t:'bay',x:4,y:3,role:'WRITER'},{t:'bay',x:9,y:3,role:'REVIEWER'},
                      {t:'loop',x:13,y:4,when:'approved',maxIter:3},{t:'outbox',x:16,y:3}],
        belts:[[2,4],[3,4],[6,4],[7,4],[8,4],[11,4],[12,4],[13,4],[14,4],[15,4],
               [13,3],[13,2],[13,1],[13,0],[12,0],[11,0],[10,0],[9,0],[8,0],[7,0],[6,0],[5,0],[4,0],[3,0],[3,1],[3,2],[3,3]]},
      build_test:{props:[{t:'intake',x:0,y:2},{t:'bay',x:4,y:2,role:'ENGINEER'},{t:'bay',x:8,y:2,role:'TESTER'},
                  {t:'loop',x:12,y:3,when:'approved',maxIter:3},{t:'outbox',x:14,y:2}],
        belts:[[2,3],[3,3],[6,3],[7,3],[10,3],[11,3],[12,3],[13,3],
               [12,2],[12,1],[12,0],[11,0],[10,0],[9,0],[8,0],[7,0],[6,0],[5,0],[5,1]]},
      triage_desk:{props:[{t:'intake',x:0,y:3},{t:'filter',x:5,y:4,routes:{code:'N',research:'S'},def:'E'},
                   {t:'bay',x:8,y:0,role:'ENGINEER'},{t:'bay',x:8,y:3,role:'GENERALIST'},{t:'bay',x:8,y:6,role:'RESEARCHER'},
                   {t:'merger',x:11,y:4},{t:'outbox',x:14,y:3}],
        belts:[[2,4],[3,4],[4,4],[5,4],[5,3],[5,2],[5,1],[6,1],[7,1],[6,4],[7,4],
               [5,5],[5,6],[5,7],[6,7],[7,7],[10,1],[11,1],[11,2],[11,3],[10,4],[10,7],[11,7],[11,6],[11,5],[11,4],[12,4],[13,4]]}
    };
    /* Build a whole station document for a template id (rooms + halls + props + belts). */
    function templateDoc(id){
      var t=null; STATION_TEMPLATES.forEach(function(x){ if(x.id===id) t=x; });
      if(!t) return null;
      var rooms={}, order=[], props=[], belts=[];
      /* every preset is built on StarNet's starterDoc(): a seeded 18x11 HOME hub
         with the five essentials, which the wing rooms/halls attach to. */
      rooms['r_base']={id:'r_base', kind:'hab', name:'HOME', rects:[{x1:0,y1:0,x2:17,y2:10}],
        floorStyle:'hull', floorMat:'resin', wallStyle:null, wallMat:null, hullStyle:null, hullMat:null, tier:0, floorPaint:{}};
      order.push('r_base');
      [['desk',8,1],['war_intelcab',1,0],['gigs_servercart',1,9],['comms_dish',14,0],
       ['workbench',3,1],['studio',14,8],['plant',0,0],['plant',17,0]].forEach(function(p){
        var def=propsById[p[0]]; if(!def) return;
        props.push({t:p[0], x:p[1], y:p[2], w:def.w, h:def.h, r:0});
      });
      t.wings.forEach(function(w){
        var key=w[0], side=w[1], R=TEMPLATE_ROOMS[key], S=TEMPLATE_SLOTS[side];
        if(!R||!S) return;
        var rect={x1:S.x, y1:S.y, x2:S.x+17, y2:S.y+10};
        var rid='r'+order.length+'_'+key;
        rooms[rid]={id:rid, kind:R.kind, name:R.name, rects:[rect], floorStyle:R.floorStyle, floorMat:R.floorMat,
          wallStyle:null, wallMat:null, hullStyle:null, hullMat:null, tier:0, floorPaint:{}};
        order.push(rid);
        var hid='h'+order.length;
        rooms[hid]={id:hid, kind:'corridor', name:'', rects:[{x1:S.hall[0],y1:S.hall[1],x2:S.hall[2],y2:S.hall[3]}],
          floorStyle:'corridor', floorMat:'tread', wallStyle:null, wallMat:null, hullStyle:null, hullMat:null, tier:0, floorPaint:{}};
        order.push(hid);
        R.props.forEach(function(p){
          var def=propsById[p[0]]; if(!def) return;
          props.push({t:p[0], x:S.x+p[1], y:S.y+p[2], w:def.w, h:def.h, r:p[3]||0});
        });
        if(R.line && TEMPLATE_LINES[R.line]){
          var L=TEMPLATE_LINES[R.line];
          L.props.forEach(function(p){
            var def=propsById[p.t]; if(!def) return;
            var q={t:p.t, x:S.x+p.x, y:S.y+p.y, w:p.w||def.w, h:p.h||def.h, r:0};
            ['label','role','routes','def','when','maxIter','done'].forEach(function(k){ if(p[k]!=null) q[k]=p[k]; });
            props.push(q);
          });
          belts.push({kind:'line', pts:L.belts.map(function(b){ return [S.x+b[0]+0.5, S.y+b[1]+0.5]; })});
        }
      });
      return {order:order, rooms:rooms, props:props, belts:belts};
    }
    /* Replace the whole station layout with a template. */
    function applyLayoutPreset(id){
      var doc=templateDoc(id); if(!doc) return {ok:false, reason:'unknown preset'};
      pushUndo('layout '+id);
      level.order=doc.order; level.rooms=doc.rooms; level.props=doc.props; level.belts=doc.belts||[];
      relabelProps(); applyLayout(true);
      build.preset=null; selProps=[]; dupeHand=null; clearSelection();
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true, rooms:Object.keys(level.rooms).length, props:level.props.length, belts:(level.belts||[]).length};
    }
    /* Mini-map preview of a template, drawn from its document (rooms + props +
       belt path) so each preset card can show what it actually builds. */
    function templateThumb(id, W, H){
      var doc=templateDoc(id); if(!doc) return null;
      W=W||200; H=H||132;
      var minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
      Object.keys(doc.rooms).forEach(function(k){ var rc=doc.rooms[k].rects[0];
        minX=Math.min(minX,rc.x1); minY=Math.min(minY,rc.y1);
        maxX=Math.max(maxX,rc.x2+1); maxY=Math.max(maxY,rc.y2+1); });
      if(maxX<=minX||maxY<=minY) return null;
      var gw=maxX-minX, gh=maxY-minY, s=Math.min((W-10)/gw,(H-10)/gh);
      var cv=document.createElement('canvas'); cv.width=W; cv.height=H;
      var g=cv.getContext('2d'); g.imageSmoothingEnabled=false;
      g.fillStyle='#07070d'; g.fillRect(0,0,W,H);
      function PX(tx){ return (tx-minX)*s+5; } function PY(ty){ return (ty-minY)*s+5; }
      Object.keys(doc.rooms).forEach(function(k){ var rm=doc.rooms[k], rc=rm.rects[0];
        g.fillStyle=FLOOR_STYLES[rm.floorStyle]||'#3a3b41';
        g.fillRect(PX(rc.x1),PY(rc.y1),(rc.x2-rc.x1+1)*s,(rc.y2-rc.y1+1)*s);
        g.strokeStyle='rgba(124,114,88,0.9)'; g.lineWidth=1;
        g.strokeRect(PX(rc.x1)+0.5,PY(rc.y1)+0.5,(rc.x2-rc.x1+1)*s-1,(rc.y2-rc.y1+1)*s-1);
      });
      (doc.props||[]).forEach(function(p){ var d=propsById[p.t]; if(!d) return;
        g.fillStyle='rgba(8,9,12,0.88)';
        g.fillRect(PX(p.x),PY(p.y),Math.max(1,p.w*s-1),Math.max(1,p.h*s-1));
      });
      (doc.belts||[]).forEach(function(b){ if(!b.pts||b.pts.length<2) return;
        g.strokeStyle='#9adcb0'; g.lineWidth=1.6; g.beginPath();
        b.pts.forEach(function(p,i){ var x=PX(p[0]), y=PY(p[1]); if(i) g.lineTo(x,y); else g.moveTo(x,y); });
        g.stroke();
      });
      return cv.toDataURL('image/png');
    }
    function presetStamp(name, tx, ty){
      var pr=PRESETS[name]; if(!pr) return {ok:false, reason:'no preset'};
      var items=pr.items, i, trial=[];
      for(i=0;i<items.length;i++){
        var t=items[i][0], x=tx+items[i][1], y=ty+items[i][2];
        var cand={t:t,x:x,y:y,w:(propsById[t]||{}).w||1,h:(propsById[t]||{}).h||1};
        if(!propValid(cand)) return {ok:false, reason:'blocked spot'};
        trial.push(cand);
      }
      pushUndo('preset '+name);
      var placed=[];
      trial.forEach(function(c){
        c._id='p'+level.props.length;
        level.props.push(c); placed.push(c.t);
        var def=propsById[c.t]; if(def&&!propImgs[c.t]) loadImage(url(def.png)).then(function(im){ if(im) propImgs[c.t]=im; });
      });
      layoutDirty=true; rebuildWalk(); rebuildPropItems(); saveLayout(); setAgents(agents);
      build.flash={ok:true, at:nowMs()};
      if(opts.onLayoutChange) opts.onLayoutChange(buildState());
      return {ok:true, placed:placed};
    }
    function setPresetStamp(name){ build.preset=(name&&PRESETS[name])?name:null; if(opts.onBuildChange) opts.onBuildChange(buildState()); return build.preset; }
    function setRoomKind(k){ build.roomKind=k||'hab'; return build.roomKind; }
    function setHallWidth(w){ STAMP.hall.width=Math.max(1,Math.min(3,+w||2)); return STAMP.hall.width; }
    function zoomBy(f){
      var cw=canvas.clientWidth||canvas.width, chh=canvas.clientHeight||canvas.height;
      var mx=cw/2, my=chh/2;
      var ns=Math.max(0.4, Math.min(opts.maxZoom||3, cam.scale*f)), fr=ns/cam.scale;
      cam.panX=mx-(mx-cam.panX)*fr; cam.panY=my-(my-cam.panY)*fr; cam.scale=ns; lastT=0;
      return cam.scale;
    }
    function nearestWalkableNear(d, maxR){
      /* Chairs tucked flush between desks can have NO walkable adjacent tile;
       * walk to the closest walkable tile within maxR rings instead of giving
       * up (StarNet resolves the anchor from art; we resolve from the floor). */
      var cx=d.x+Math.floor(d.w/2), cy=d.y+Math.floor(d.h/2);
      for(var r=1;r<=(maxR||3);r++){
        for(var dx=-r;dx<=r;dx++) for(var dy=-r;dy<=r;dy++){
          if(Math.max(Math.abs(dx),Math.abs(dy))!==r) continue;
          if(isWalk(cx+dx,cy+dy)) return {tx:cx+dx,ty:cy+dy};
        }
      }
      return null;
    }
    function faceToward(b, d){
      var pcx=d.x+d.w/2, pcy=d.y+d.h/2;
      var ang=Math.atan2(pcy-(b.ty+0.5), pcx-(b.tx+0.5)), best='south', bd=1e9;
      for(var k in DIR4_A){ var e=Math.abs(ang-DIR4_A[k]); if(e<bd){bd=e;best=k;} }
      return best;
    }
    /* ---------- perching (world.js stepCrewToSeat / planSeat) ----------
       A workstation perch is `sitting` but NOT `seated`: its lift comes from
       assets.js workstationLift (:703). A single-tile seat prop (stool/chair/bench)
       is `seated` with SEAT_LIFT measured off the art (world.js:3794). */
    var SEAT_LIFT={stool:4, chair:2};
    function applyPerch(b, sp, d, now){
      b.tx=sp.tx; b.ty=sp.ty; b.px=sp.px; b.py=sp.py;
      b.state='sit'; b.dir=sp.face; b.dir8=sp.face;
      b.faceA=DIR4_A[sp.face]!=null?DIR4_A[sp.face]:-Math.PI/2; b._rA=b.faceA;
      b.atPost=false; b.goal=null;
      if(isWorkstation(d.t)){ b.sitting=true; b.seated=false; b.seatLift=0; }
      else { b.sitting=true; b.seated=true; b.seatLift=SEAT_LIFT[d.t]||0; }
      b.working=!!b._agentBusy; b.sitUntil=b.mustWork?Number.MAX_SAFE_INTEGER:(now+9000+rng()*16000);
      if(b._agentBusy) b.workSince=now;
    }
    function gotoSeat(b, d, now){
      /* Walk to the seat's approach tile, then perch. Returns true when the
       * walk started; false means unreachable -> caller decides (sit skins
       * perch in place, standing skins simply stay put). */
      var ap = isWorkstation(d.t) ? deriveSeatAnchor(d) : (approachTile(d)||nearestWalkableNear(d,3));
      if(ap){
        var p=bfs(b.tx,b.ty,ap.tx,ap.ty);
        if(p&&p.length){ b.path=p; b.state='walk'; b.goalDesk=d; return true; }
      }
      if(!b.canSit) return false;   // standing skin: no honest perch exists
      var sp=seatSpot(d);
      applyPerch(b, sp, d, now);
      return false;
    }
    /* Home workstation from bot-desks.json — "type@x,y" refs resolved against
     * level.props, so "eddy sits at his own desk" is data, not seats[i] luck.
     * Returns {seat, work, app} or null (caller falls back to positional). */
    function propAtSpot(kind, x, y){
      var hit=null;
      (level.props||[]).forEach(function(p){ if(p.t===kind && p.x===x && p.y===y) hit=p; });
      return hit;
    }
    /* ---- crew workstation assignment (StarNet binds agent -> workstation) ----
       Every crew member gets ONE desk and no desk is shared. A still-valid
       bot-desks.json binding wins; stale refs (after a template switch) fall
       back to the next free workstation, then any free seat. */
    function validDesk(p){ return !!(p && level.props.indexOf(p)>=0 && propsById[p.t] && propsById[p.t].seat); }
    function assignCrewDesks(){
      var used={}, order=bodies.slice().sort(function(a,b){
        var da=!!(botDesks&&botDesks[a.id]), db=!!(botDesks&&botDesks[b.id]);
        if(da!==db) return da?-1:1;                       // named bots pick first
        if(a.id==='dexter') return -1; if(b.id==='dexter') return 1;
        return 0;
      });
      order.forEach(function(b){
        var home=deskFor(b.id);
        var cand = validDesk(home&&(home.work||home.seat)) ? (home.work||home.seat)
                 : (validDesk(b.desk) ? b.desk : null);
        if(cand && !used[cand._id]){ b.desk=cand; used[cand._id]=b.id; }
      });
      var free=(level.props||[]).filter(function(p){ var d=propsById[p.t]; return d&&d.seat&&!used[p._id]; });
      var wk=free.filter(function(p){ return propsById[p.t].cat==='workstation'; });
      var rest=free.filter(function(p){ return propsById[p.t].cat!=='workstation'; });
      order.forEach(function(b){
        if(validDesk(b.desk)) return;
        var p=wk.shift()||rest.shift();
        if(!p) return;
        b.desk=p; used[p._id]=b.id;
        b.work=(propsById[p.t].cat==='workstation')?p:null;
      });
      bodies.forEach(function(b){
        var bd=(botDesks&&botDesks[b.id])||null; if(bd&&bd.app) b.app=bd.app;   // keep each bot's app
        if(!validDesk(b.desk)){ b.desk=null; b.work=null; }
        else if(propsById[b.desk.t].cat==='workstation'){ b.work=b.desk; }
        else { b.work=null; }
      });
      return used;
    }
    function deskFor(id){
      var e=(botDesks&&botDesks[id])||null; if(!e||!e.seat) return null;
      function parse(ref){
        if(!ref) return null;
        var m=/^([^@]+)@(-?\d+)\s*,\s*(-?\d+)$/.exec(String(ref));
        return m ? propAtSpot(m[1], +m[2], +m[3]) : null;
      }
      var seat=parse(e.seat), work=parse(e.work);
      /* the desk IS the seat (StarNet binds prop.agentId on the workstation and
       * derives the chair); a stale/missing chair ref must not drop the binding */
      if(!seat && !work){
        var bound=null;
        (level.props||[]).forEach(function(p){
          if(p.agentId===id){ var d=propsById[p.t]; if(d&&d.seat) bound=p; }
        });
        if(bound) return {seat:bound, work:(propsById[bound.t].cat==='workstation')?bound:null, app:e&&e.app};
      }
      if(!seat && !work) return null;
      return {seat:seat||work, work:work, app:e.app||null};
    }
    /* A spawn must be INSIDE the station. The old fallback (min corner + 2) sat
       outside the hull whenever a template moved the rooms, which is why crew
       ended up standing in space after switching presets. */
    function spawnTile(i){
      var sp=(level.spawns && level.spawns[i % level.spawns.length])||null;
      if(sp && isWalk(sp.x,sp.y)) return {x:sp.x,y:sp.y};
      var home=null, ri;
      for(ri=0;ri<geo.rooms.length;ri++){ if(geo.rooms[ri].kind!=='corridor'){ home=geo.rooms[ri]; break; } }
      if(home){ var rc=home.rects[0];
        var cands=[[Math.floor((rc.x1+rc.x2)/2),Math.floor((rc.y1+rc.y2)/2)],
                   [rc.x1+2,rc.y1+2],[rc.x2-2,rc.y1+2],[rc.x1+2,rc.y2-2],[rc.x2-2,rc.y2-2]], ci;
        for(ci=0;ci<cands.length;ci++){ if(isWalk(cands[ci][0],cands[ci][1])) return {x:cands[ci][0],y:cands[ci][1]}; }
      }
      var cx=0, cy=0, n=0;
      geo.rooms.forEach(function(r){ var q=r.rects[0]; cx+=(q.x1+q.x2)/2; cy+=(q.y1+q.y2)/2; n++; });
      if(n){ cx/=n; cy/=n; }
      var best=null, bd=1e9;
      Object.keys(geo.walk).forEach(function(kk){ var p=kk.split(','), dx=+p[0]-cx, dy=+p[1]-cy, d=dx*dx+dy*dy;
        if(d<bd){ bd=d; best={x:+p[0],y:+p[1]}; } });
      return best||{x:0,y:0};
    }
    function snapInside(b){
      if(isWalk(b.tx,b.ty)) return false;
      var w=nearestWalkableNear({x:b.tx,y:b.ty,w:1,h:1},10);
      if(!w) w=spawnTile(0);
      b.tx=w.tx; b.ty=w.ty; b.px=(w.tx+0.5)*TILE+geo.ox; b.py=(w.ty+0.5)*TILE+geo.oy;
      b.path=null; if(b.state==='walk') b.state='idle';
      return true;
    }
    function personalityFor(id){
      var s=String(id||'agent'),h=2166136261;
      for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
      function unit(n){var x=(h^Math.imul(n+1,0x9e3779b1))>>>0;x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>16;return (x>>>0)/4294967295;}
      var p={curiosity:0.25+unit(0)*0.7,sociability:0.2+unit(1)*0.75,focus:0.25+unit(2)*0.7,wanderlust:0.2+unit(3)*0.75,interests:{}};
      var kinds=['arcade','juke','tv','coffee','bookshelf','couch','seat'];
      kinds.forEach(function(k,i){p.interests[k]=0.2+unit(i+4)*0.8;});
      p.archetype=p.curiosity>0.72?'curious':p.focus>0.72?'focused':p.sociability>0.72?'social':p.wanderlust>0.72?'explorer':'balanced';
      return p;
    }
    function needsFor(id){
      var h=2166136261,s=String(id||'agent');
      for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
      function v(n){var x=(h^Math.imul(n+1,0x45d9f3b))>>>0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967295;}
      return {energy:68+v(0)*28,social:45+v(1)*40,entertainment:42+v(2)*42,comfort:55+v(3)*35,stress:8+v(4)*18,satisfaction:62+v(5)*30,mood:'steady'};
    }
    function stepNeeds(b,now,dt){
      var n=b.needs;if(!n)return;
      var s=Math.min(0.25,Math.max(0,dt||0)/1000),busy=!!(b._agentBusy||b.working),sitting=b.state==='sit',working=!!(b.working||busy),leisure=!!(b.activityProp),social=!!b.socialPartner;
      n.energy=clampNeed(n.energy-(working?0.42:sitting? -0.78:b.state==='walk'?0.20:0.035)*s);
      n.social=clampNeed(n.social+(social?1.9:-0.10)*s);
      n.entertainment=clampNeed(n.entertainment+(leisure?1.65:-0.12)*s);
      n.comfort=clampNeed(n.comfort+(sitting?1.15:-0.04)*s);
      n.stress=clampNeed(n.stress+(working?0.34:leisure?-0.52:social?-0.35:-0.12)*s);
      n.satisfaction=clampNeed(n.satisfaction+(leisure?0.22:social?0.12:working?0.025:0)*s);
      n.mood=n.stress>72?'strained':n.satisfaction>78&&n.stress<35?'content':n.energy<25?'tired':n.social<22?'lonely':n.entertainment<22?'bored':'steady';
    }
    function clampNeed(v){return Math.max(0,Math.min(100,v));}
    function makeBody(a, i){
      var taskState=String(a.task||'idle').toLowerCase();
      var queuePending=Math.max(0,Number(a.queuePending)||0),queueProcessing=Math.max(0,Number(a.queueProcessing)||0);
      var queuedState=queuePending>0||['pending','queued','awaiting_approval','waiting_approval'].indexOf(taskState)>=0;
      var activeState=!!a.busy||queueProcessing>0||['processing','running','working','in_progress','executing'].indexOf(taskState)>=0;
      var charId = assignments[a.id] || opts.defaultCharacter || 'approved_android';
      if(!charsById[charId]) charId = Object.keys(charsById)[0];
      var st = spawnTile(i), sp = {x:st.x, y:st.y};
      var b = {
        id:a.id, name:a.name||a.id, accent:a.accent||a.color||'#5ad0ff',
        personality:personalityFor(a.id),needs:needsFor(a.id),socialAffinity:{},greetingCount:0,followingId:null,followKind:null,followCooldownUntil:0,hangoutPrefs:{},favoriteHangoutId:null,mimicTargetId:null,visitedProps:{},curiosityCount:0,_workQueued:queuedState,_workQueuePending:queuePending,_workQueueProcessing:queueProcessing,_workLockReason:activeState?'active':queuedState?'queued':null,mustWork:activeState||queuedState,
        charId:charId, px:(sp.x+0.5)*TILE+geo.ox, py:(sp.y+0.5)*TILE+geo.oy,
        tx:sp.x, ty:sp.y, dir:'south', dir8:'south', faceA:Math.PI/2, _rA:Math.PI/2, _rW:0,
        state:'idle', odo:0, spd:0, aph:rng()*6.28, pace:0.88+rng()*0.29, // temperament tilt (world.js:3472)
        path:null, idleUntil:performance.now()+1000+rng()*4000,
        desk:null,work:null,app:null,sitUntil:0,working:activeState,
        activityProp:null,goalProp:null,activityKind:null,activityLabel:"",activityUntil:0,
        _agentBusy:activeState,_renderFrame:0,_pose:null
      };
      // home workstation: bot-desks.json wins; positional seats are the fallback.
      // StarNet binds an agent to the WORKSTATION prop (prop.agentId + assignDesk):
      // the desk IS the seat, and its chair is derived at the desk's front edge.
      var home=deskFor(a.id);
      if(home){ b.desk=home.work||home.seat; b.work=home.work; b.app=home.app; }
      else {
        var seats=(level.props||[]).filter(function(p){ var d=propsById[p.t]; return d&&d.seat; });
        if(seats.length && i<seats.length){ b.desk=seats[i]; }
      }
      /* StarNet has no "skin cannot sit" gate: assets.js picks
       * pick(set,['sit','rot'],dir) — a rotations-only sheet (the industrial_* sets
       * ship only rot_*.png) still sits, drawn on its stand pose. Blocking that made
       * ed/friday/natrix never take their chair, so the desk's work animation never
       * ran. Mirror the original: always allow the perch; the frame picker falls back. */
      b.canSit = true;
      /* react to real work: a busy/pending agent goes to its desk and STAYS
       * there working (no spawn teleport unless the walk is unreachable). */
      if(b.mustWork && b.desk){
        b.working=activeState;
        b.workSince=null;             // set when they actually reach the desk
        gotoSeat(b, b.desk, performance.now());
        if(b.state==='sit'){ b.sitUntil=Number.MAX_SAFE_INTEGER; b.workSince=performance.now(); }
        else if(b.mustWork){ b.idleUntil=Number.MAX_SAFE_INTEGER; } /* standing skin waits at desk */
      }
      loadSet(charId);
      return b;
    }
    /* ---------- leisure interactions (local, task-preemptible) ---------- */
    var LEISURE_KINDS={arcade:1,juke:1,tv:1,coffee:1,bookshelf:1,couch:1,seat:1};
    var ACTIVITY_LABELS={arcade:"ARCADE",juke:"MUSIC",tv:"TV BREAK",coffee:"COFFEE",bookshelf:"READING",couch:"LOUNGE",seat:"REST"};
    function activityApproach(p){var d=propsById[p.t]||{},u=d.use||{},sides=["south","north","east","west"],tiles;if(u.approach&&u.approach!=="auto")sides=[u.approach];for(var i=0;i<sides.length;i++){tiles=centreOut(sideTilesOf(p,sides[i]));for(var j=0;j<tiles.length;j++)if(isWalk(tiles[j].tx,tiles[j].ty))return tiles[j];}return approachTile(p)||nearestWalkableNear(p,3);}
    function propClaimed(p,b){return bodies.some(function(o){return o!==b&&(o.desk===p||o.work===p||o.goalProp===p||o.activityProp===p);});}
    function findLeisureProp(b){
      var c=(level.props||[]).filter(function(p){var d=propsById[p.t],u=d&&d.use;return !!(u&&LEISURE_KINDS[u.kind]&&p!==b.desk&&p!==b.work&&!propClaimed(p,b));});
      if(!c.length)return null;
      var viable=[];
      c.forEach(function(p){var a=activityApproach(p);if(!a||!bfs(b.tx,b.ty,a.tx,a.ty))return;
        var kind=(propsById[p.t].use||{}).kind,seen=!!b.visitedProps[p._id||p.t+'@'+p.x+','+p.y];
        var interest=(b.personality.interests[kind]||0.5);
        var novelty=seen?0.25:(0.7+b.personality.curiosity*1.8);
        var needBoost=(kind==='seat'||kind==='couch')?(b.needs.energy<35?2.2:0)+(b.needs.comfort<35?1.5:0):0;
        if(kind==='arcade'||kind==='juke'||kind==='tv'||kind==='bookshelf')needBoost+=b.needs.entertainment<35?1.8:0;
        if(b.favoriteHangoutId===(p._id||p.t+'@'+p.x+','+p.y))needBoost+=1.65;
        if(kind==='coffee')needBoost+=b.needs.energy<45?0.8:0;
        viable.push({p:p,weight:0.35+interest*1.15+novelty+needBoost});
      });
      if(!viable.length)return null;
      var total=viable.reduce(function(n,x){return n+x.weight;},0),pick=rng()*total;
      for(var i=0;i<viable.length;i++){pick-=viable[i].weight;if(pick<=0)return viable[i].p;}
      return viable[viable.length-1].p;
    }
    function releaseLeisure(b){b.activityProp=null;b.goalProp=null;b.activityKind=null;b.activityLabel="";b.activityUntil=0;b.curiosityVisit=false;}
    function arriveAtLeisure(b,now){var p=b.goalProp;if(!p){b.state="idle";b.idleUntil=now+1200;return;}var d=propsById[p.t]||{},u=d.use||{},memoryKey=p._id||p.t+'@'+p.x+','+p.y;b.goalProp=null;b.activityProp=p;b.hangoutPrefs=b.hangoutPrefs||{};b.hangoutPrefs[memoryKey]=(b.hangoutPrefs[memoryKey]||0)+1;b.favoriteHangoutId=Object.keys(b.hangoutPrefs).sort(function(a,c){return b.hangoutPrefs[c]-b.hangoutPrefs[a];})[0]||memoryKey;b.activityKind=u.kind;b.curiosityVisit=!b.visitedProps[memoryKey]&&b.personality.curiosity>0.42;if(b.curiosityVisit){b.visitedProps[memoryKey]=now;b.curiosityCount++;}b.activityLabel=b.curiosityVisit?'DISCOVER':(ACTIVITY_LABELS[u.kind]||String(u.kind).toUpperCase());b.path=null;b.spd=0;if(u.sit){applyPerch(b,seatSpot(p),p,now);b.working=false;b.activityUntil=b.sitUntil;}else{b.state="idle";b.dir=faceToward(b,p);b.dir8=b.dir;b.faceA=DIR4_A[b.dir]!=null?DIR4_A[b.dir]:b.faceA;b._rA=b.faceA;b.working=false;b.sitting=false;b.seated=false;b.seatLift=0;b.activityUntil=now+7000+rng()*9000;b.idleUntil=b.activityUntil;}}
    function beginLeisure(b,p,now){var d=propsById[p.t]||{},u=d.use||{},a=activityApproach(p);if(!a||propClaimed(p,b))return false;var path=bfs(b.tx,b.ty,a.tx,a.ty);if(!path)return false;b.goalProp=p;b.activityKind=u.kind;b.activityLabel=ACTIVITY_LABELS[u.kind]||String(u.kind).toUpperCase();b.path=path;b.state=path.length?"walk":"idle";b.goalDesk=null;b.idleUntil=now;if(!path.length)arriveAtLeisure(b,now);return true;}
    /* ---------- social awareness: rare, bounded face-to-face beats ---------- */
    var socialBeat=null, socialPairCooldown={}, socialNextAt=0;
    function socialPairKey(a,b){return [String(a.id),String(b.id)].sort().join('|');}
    function affinity(a,b){return (a.socialAffinity&&a.socialAffinity[b.id])||0;}
    function addAffinity(a,b,amount){a.socialAffinity=a.socialAffinity||{};a.socialAffinity[b.id]=Math.max(0,Math.min(100,affinity(a,b)+amount));}
    function socialReady(b){return !focusMode&&b&&b.state==='idle'&&!b._agentBusy&&!b.mustWork&&!b.working&&!b.sitting&&!b.activityProp&&!b.goalProp&&!b.goalDesk;}
    function endSocial(){
      if(socialBeat){
        bodies.forEach(function(b){if(socialBeat.members.indexOf(b.id)>=0){b.socialPartner=null;b.socialKind=null;b.mimicTargetId=null;}});
      }
      socialBeat=null;
    }
    function stepSocial(now){
      if(focusMode){endSocial();return;}
      if(socialBeat){
        var members=socialBeat.members.map(function(id){return bodies.filter(function(b){return b.id===id;})[0];});
        if(members.some(function(b){return !socialReady(b);})||now>=socialBeat.until){endSocial();}
        else{
          members.forEach(function(b,i){b.socialPartner=socialBeat.members[(i+1)%socialBeat.members.length];b.socialKind=socialBeat.kind;b.mimicTargetId=(socialBeat.kind==='mimic'&&b.id!==socialBeat.mimicLeader)?socialBeat.mimicLeader:null;});
          return;
        }
      }
      if(now<socialNextAt)return;
      socialNextAt=now+9000+rng()*9000;
      var pairs=[];
      for(var i=0;i<bodies.length;i++)for(var j=i+1;j<bodies.length;j++){
        var a=bodies[i],b=bodies[j];if(!socialReady(a)||!socialReady(b))continue;
        var dx=a.tx-b.tx,dy=a.ty-b.ty;if(dx*dx+dy*dy>25)continue;
        var key=socialPairKey(a,b);if((socialPairCooldown[key]||0)>now)continue;
        pairs.push({a:a,b:b,key:key});
      }
      if(!pairs.length)return;
      var pair=pairs[Math.floor(rng()*pairs.length)],members=[pair.a,pair.b];
      /* Occasionally invite a third nearby crew member into a small huddle. */
      if(rng()<0.38){
        var third=bodies.filter(function(c){if(c===pair.a||c===pair.b||!socialReady(c))return false;
          var ax=c.tx-pair.a.tx,ay=c.ty-pair.a.ty,bx=c.tx-pair.b.tx,by=c.ty-pair.b.ty;
          return ax*ax+ay*ay<=36&&bx*bx+by*by<=36&&!(socialPairCooldown[socialPairKey(pair.a,c)]>now)&&!(socialPairCooldown[socialPairKey(pair.b,c)]>now);
        });
        if(third.length)members.push(third[Math.floor(rng()*third.length)]);
      }
      var socialNeed=members.reduce(function(v,b){return v+(100-b.needs.social)/100;},0)/members.length;
      var sociability=members.reduce(function(v,b){return v+b.personality.sociability;},0)/members.length;
      var friendship=members.reduce(function(v,b,i){return v+(i?affinity(members[0],b):0);},0)/Math.max(1,members.length-1)/100;
      var socialChance=0.06+sociability*0.34+socialNeed*0.32+friendship*0.18;
      if(rng()>Math.min(0.92,socialChance))return;
      var firstTime=members.some(function(a,i){return members.some(function(b,j){return j>i&&affinity(a,b)<8;});});
      var pairAffinity=members.length===2?affinity(members[0],members[1]):0;
      var kind=firstTime?'greeting':(members.length>2?'huddle':(pairAffinity>=48&&rng()<0.25?'mimic':'chat'));
      socialBeat={members:members.map(function(b){return b.id;}),until:now+(kind==='greeting'?2200:kind==='mimic'?5600:members.length>2?6500:4800)+rng()*2200,kind:kind,mimicLeader:kind==='mimic'?members[0].id:null};
      members.forEach(function(a,i){a.greetingCount=(a.greetingCount||0)+(kind==='greeting'?1:0);members.forEach(function(b,j){if(i!==j)addAffinity(a,b,kind==='greeting'?5:3);});});
      for(var x=0;x<members.length;x++)for(var y=x+1;y<members.length;y++)socialPairCooldown[socialPairKey(members[x],members[y])]=now+55000+rng()*35000;
      members.forEach(function(b,i){b.socialPartner=members[(i+1)%members.length].id;b.socialKind=kind;b.mimicTargetId=(kind==='mimic'&&b.id!==socialBeat.mimicLeader)?socialBeat.mimicLeader:null;});
    }
    function faceSocialPartner(b){
      if(b.mimicTargetId&&b.state==='idle'){
        var leader=bodies.filter(function(q){return q.id===b.mimicTargetId;})[0];
        if(leader){b.dir=leader.dir;b.dir8=leader.dir8;b.faceA=leader.faceA;return;}
      }
      if(!b.socialPartner||b.state!=='idle')return;
      var partner=bodies.filter(function(q){return q.id===b.socialPartner;})[0];if(!partner)return;
      var dx=partner.px-b.px,dy=partner.py-b.py,heading=Math.atan2(dy,dx),turn=ang(heading-b.faceA);
      b.faceA=ang(b.faceA+Math.sign(turn)*Math.min(Math.abs(turn),0.16));
      var best='south',bd=1e9;for(var d in DIR4_A){var e=Math.abs(ang(b.faceA-DIR4_A[d]));if(e<bd){bd=e;best=d;}}
      b.dir=best;b.dir8=best;
    }
    function tryFollowFriend(b,now){
      if(focusMode||b._agentBusy||b.mustWork||now<(b.followCooldownUntil||0))return false;
      var friends=bodies.filter(function(f){
        if(f===b||f._agentBusy||f.mustWork||f.socialPartner||f.activityProp||f.goalProp)return false;
        var a=affinity(b,f),moving=f.state==='walk'&&f.path&&f.path.length;
        if(moving)return a>=55&&b.needs.energy>35;
        if(f.state!=='idle')return false;
        return a>=12&&b.needs.social<=45;
      }).sort(function(a,c){return affinity(b,c)-affinity(b,a);});
      if(!friends.length)return false;
      var friend=friends[0],isChase=friend.state==='walk'&&friend.path&&friend.path.length;
      var chance=isChase?0.075:(affinity(b,friend)>=55?0.09:0.16);
      if(rng()>chance)return false;
      var target=isChase?friend.path[friend.path.length-1]:[friend.tx,friend.ty];
      var offsets=[[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]],bestPath=null;
      offsets.forEach(function(o){var tx=target[0]+o[0],ty=target[1]+o[1];if(!isWalk(tx,ty))return;var path=bfs(b.tx,b.ty,tx,ty);if(path&&path.length&&(!bestPath||path.length<bestPath.length))bestPath=path;});
      if(!bestPath)return false;
      b.path=bestPath;b.state='walk';b.goalDesk=null;b.followingId=friend.id;b.followKind=isChase?'chase':(affinity(b,friend)>=55?'companion':'friend');b.followCooldownUntil=now+26000;b.idleUntil=now+3000;return true;
    }
    function pickTarget(b){
      // prefer own room, sometimes roam the whole station
      var keys=Object.keys(geo.walk);
      var here=geo.floor[b.tx+','+b.ty],roamAll=rng()<(0.12+b.personality.wanderlust*0.48);
      var cand=keys.filter(function(k){
        var rm=geo.floor[k];
        return here && rm && (roamAll || rm.id===here.id);
      });
      if(!cand.length) cand=keys;
      var k=cand[Math.floor(rng()*cand.length)].split(',');
      return [+k[0],+k[1]];
    }
    function startWalk(b, tx, ty){
      var p=bfs(b.tx,b.ty,tx,ty);
      if(!p||!p.length){ b.idleUntil=performance.now()+1500+rng()*3000; return; }
      b.path=p; b.state='walk'; b.goalDesk=null;
    }
    function updateBody(b, now, dt){
      var ch=charsById[b.charId];
      stepNeeds(b,now,dt);
      var priorityLock=!!(b.mustWork||focusMode);
      if(priorityLock){
        if(b.socialPartner)endSocial();
        if(b.followingId){b.followingId=null;b.followKind=null;b.mimicTargetId=null;}
        if(b.activityProp||b.goalProp){
          var leaving=b.activityProp||b.goalProp;
          if(b.state==='sit'&&leaving){var leaveTile=activityApproach(leaving)||approachTile(leaving);if(leaveTile){b.tx=leaveTile.tx;b.ty=leaveTile.ty;b.px=(leaveTile.tx+0.5)*TILE+geo.ox;b.py=(leaveTile.ty+0.5)*TILE+geo.oy;}b.state='idle';b.sitting=false;b.seated=false;b.seatLift=0;}
          releaseLeisure(b);b.path=null;b.goalProp=null;b.spd=0;
        }
        if(b.state==='walk'&&!b.goalDesk){b.path=null;b.state='idle';b.spd=0;}
        if(b.state==='sit'){if(b.mustWork)b.sitUntil=Number.MAX_SAFE_INTEGER;b.working=!!b._agentBusy;return;}
        if(b.state==='idle'){
          if(b.desk&&!b.atPost){gotoSeat(b,b.desk,now);if(b.state==='walk')return;if(b.state==='sit'){if(b.mustWork)b.sitUntil=Number.MAX_SAFE_INTEGER;b.working=!!b._agentBusy;return;}}
          b.working=!!b._agentBusy;b.idleUntil=Number.MAX_SAFE_INTEGER;return;
        }
      }
      if(b.activityProp&&now>=b.activityUntil&&b.state!=="sit")releaseLeisure(b);
      faceSocialPartner(b);
      if(b.state==='idle'){
        if(now>=b.idleUntil&&!b.socialPartner){
          /* a crew member with a workstation spends most idle time AT it, working
             (type/sit animation), like StarNet's crew at their stations */
          if(tryFollowFriend(b,now))return;
          var needUrgent=b.needs.energy<30||b.needs.comfort<28||b.needs.entertainment<24;
          if(b.desk&&!needUrgent&&rng()<(0.5+ b.personality.focus*0.32)){if(gotoSeat(b,b.desk,now))return;}
          var leisure=findLeisureProp(b);
          var leisureDrive=0.38+b.personality.curiosity*0.28+(b.needs.entertainment<35?0.28:0)+(b.needs.energy<30?0.34:0)+(b.needs.comfort<30?0.22:0)+(b.needs.stress>55?0.18:0);
          if(leisure&&rng()<Math.min(0.94,leisureDrive)&&beginLeisure(b,leisure,now))return;
          var t=pickTarget(b);startWalk(b,t[0],t[1]);
        }
        // standing facing: occasionally glance around
        if(!b.socialPartner&&rng()<0.002){ b.dir=['south','east','west','north'][Math.floor(rng()*4)]; }
      } else if(b.state==='sit'){
        if(now>=b.sitUntil && !b.mustWork){var leavingProp=b.activityProp||b.desk;if(b.activityProp)releaseLeisure(b);b.state='idle';b.working=false;b.idleUntil=now+250+rng()*650;
          b.sitting=false;b.seated=false;b.seatLift=0;
          // Leave the actual seat used (leisure chair OR assigned workstation).
          var ap=leavingProp?approachTile(leavingProp):null;
          var ax=ap?ap.tx:(leavingProp?leavingProp.x+Math.floor(leavingProp.w/2):b.tx), ay=ap?ap.ty:(leavingProp?leavingProp.y+leavingProp.h:b.ty);
          b.tx=ax;b.ty=ay;b.px=(ax+0.5)*TILE+geo.ox;b.py=(ay+0.5)*TILE+geo.oy;b.dir='south';
        }
      } else if(b.state==='walk'){
        if(!b.path||!b.path.length){
          if(b.followingId){b.followingId=null;b.followKind=null;b.idleUntil=now+900;}
          if(b.goalProp){arriveAtLeisure(b,now);
          } else if(b.goalDesk){
            var sp=seatSpot(b.goalDesk);
            if(b.canSit){
              applyPerch(b, sp, b.goalDesk, now);
            } else {
              /* no sit/type frames in this skin (industrial rotations-only
               * sheets): stand AT the desk facing it — never fake-perched. */
              var gd=b.goalDesk, face=gd?faceToward(b,gd):'north';
              b.state='idle'; b.dir=face; b.dir8=face;
              b.faceA=DIR4_A[face]||0; b._rA=b.faceA; b.spd=0;
              b.working=!!b.mustWork; b.idleUntil=b.mustWork?Number.MAX_SAFE_INTEGER:(now+800+rng()*2500);
              b.atPost=true;   // survived rebuilds: still on shift at this desk
              if(b.mustWork) b.workSince=now;
            }
            b.goalDesk=null;
          } else {
            b.state='idle'; b.idleUntil=now+1800+rng()*7000; b.spd=0;
          }
          return;
        }
        var wp=b.path[0];
        var gx=(wp[0]+0.5)*TILE+geo.ox, gy=(wp[1]+0.5)*TILE+geo.oy;
        var dx=gx-b.px, dy=gy-b.py, dist=Math.hypot(dx,dy);
        var sec=Math.min(dt,100)/1000;
        var heading=Math.atan2(dy,dx);
        // facing slew with accel/brake (world.js stepGait:511-517)
        var turn=ang(heading-b.faceA), remain=Math.abs(turn);
        var target=Math.min(TURN_RATE,Math.sqrt(2*TURN_ACCEL*remain));
        var curW=b.angW||0;
        b.angW=curW<target?Math.min(target,curW+TURN_ACCEL*sec):Math.max(target,curW-TURN_ACCEL*sec);
        b.faceA=ang(b.faceA+Math.sign(turn)*Math.min(remain,b.angW*sec));
        // speed easing (ACCEL 150, top CREW_SPEED x pace)
        var top=CREW_SPEED*b.pace;
        var last=b.path.length===1;
        var want=last?Math.min(top,Math.sqrt(Math.max(0,dist)*2*ACCEL)):top;
        b.spd=b.spd<want?Math.min(want,b.spd+ACCEL*sec):Math.max(want,b.spd-ACCEL*sec);
        var step=Math.min(dist,b.spd*sec);
        if(dist>1e-4){ b.px+=dx/dist*step; b.py+=dy/dist*step; }
        b.odo+=step;
        // bucket facing: 4-dir game dir (world.js bucketDir:484-490, hysteresis)
        var best4='south',bd=1e9;
        for(var d4 in DIR4_A){var e4=Math.abs(ang(b.faceA-DIR4_A[d4]));if(e4<bd){bd=e4;best4=d4;}}
        if(b.dir&&DIR4_A[b.dir]!=null&&Math.abs(ang(b.faceA-DIR4_A[b.dir]))<Math.PI/4+DIR8_HYST) best4=b.dir;
        b.dir=best4;
        // 8-sector render facing (assets.js renderDir8:428-468)
        var best8=best4,b8=1e9;
        for(var d8 in DIR8_A){var e8=Math.abs(ang(b.faceA-DIR8_A[d8]));if(e8<b8){b8=e8;best8=d8;}}
        if(b.dir8&&DIR8_A[b.dir8]!=null&&Math.abs(ang(b.faceA-DIR8_A[b.dir8]))<Math.PI/8+DIR8_HYST) best8=b.dir8;
        b.dir8=best8;
        if(dist<=Math.max(0.5,step+0.01)){
          b.tx=wp[0]; b.ty=wp[1]; b.path.shift();
        }
      }
    }
    /* ---------- drawing ---------- */
    function drawBody(g, b, now){
      var ch=charsById[b.charId];
      var res=resolvePose(b,now);
      var im=null, idx=0;
      if(res && loadedSets[b.charId]){
        idx=frameIndex(b,res,now);
        im=imgCache[res.frames[idx]];
        b._pose=res.key; b._renderFrame=idx;
      }
      var scale=(ch&&ch.scale)||2/3;
      if(!im){ // honest placeholder while frames load (never a fabricated sprite)
        g.fillStyle=b.accent; g.globalAlpha=0.8;
        g.fillRect(b.px-3,b.py-12,6,12); g.globalAlpha=1;
        return;
      }
      var src=tinted(im,b.accent);
      var dw=im.width*scale, dh=im.height*scale;
      var review=/^(approved|readability|industrial)_/.test(b.charId)||ch.source==='agent-animation-0914';
      var bite=review?GROUND_BITE:-3;
      var bob=(b.state==='idle')?Math.sin(now/600+b.aph)*0.7:0; // assets.js:557
      var key=res.key||'', sitPose=/\.(sit|type)\./.test(key);
      /* SEAT LIFT (assets.js:703-712): a DESK perch lifts via workstationLift; a raised
       * single-tile seat (stool/chair) uses its measured SEAT_LIFT. The pad switches to
       * the SIT TRACK's own bottom margin whenever a lift applies — anchoring a perched
       * body by a standing pad is exactly what made bodies float above the chair. */
      var stationLift=(review&&b.sitting&&!b.seated&&(b.working||b.goal==='work'))?7:0;
      var seatLift=(b.sitting&&sitPose)?(b.seatLift||stationLift):0;
      var pad=(seatLift?trackPadOf(key,res.frames):footPad(im))*scale;
      var seated=b.state==='sit' && sitPose;
      var x=b.px-dw/2, y=b.py-dh+bite+bob+pad-seatLift;
      // contact shadow (assets.js groundShadow:748-765); a perched body lifts its pool
      var shR=Math.max(4.5,dw*0.21);
      g.save();
      g.globalAlpha=b.sitting?0.22:0.32; g.fillStyle='#000';
      g.beginPath(); g.ellipse(b.px,b.py+1-(seatLift||0),b.sitting?shR*0.8:shR,(b.sitting?shR*0.8:shR)*0.38,0,0,Math.PI*2); g.fill();
      g.restore();
      g.imageSmoothingEnabled=true; // downscale at draw time, smoothing ON (assets.js:44-49,767-770)
      if('imageSmoothingQuality' in g) g.imageSmoothingQuality='high';
      g.drawImage(src,x,y,dw,dh);
      if(b.activityProp&&b.activityUntil>now&&b.activityLabel){g.save();g.font='7px "Courier New",monospace';g.textAlign="center";g.textBaseline="middle";var tag=b.activityLabel,tw=g.measureText(tag).width+8,ty=y-17;g.fillStyle="rgba(8,10,12,0.82)";g.fillRect(b.px-tw/2,ty-5,tw,10);g.fillStyle="#ffd08a";g.fillText(tag,b.px,ty);g.restore();}
      if(b.socialPartner||b.followingId){g.save();g.font='bold 7px "Courier New",monospace';g.textAlign="center";g.textBaseline="middle";var socialTag=b.followingId?(b.followKind==='chase'?'CHASE':b.followKind==='companion'?'COMPANION':'FOLLOW'):b.socialKind==='greeting'?'HELLO':b.socialKind==='huddle'?'HUDDLE':b.socialKind==='mimic'?'MIMIC':'CHAT',sw=g.measureText(socialTag).width+8,sy=y-17;g.fillStyle="rgba(8,10,12,0.82)";g.fillRect(b.px-sw/2,sy-5,sw,10);g.fillStyle=b.followingId?'#a8c8ff':'#8fe7c2';g.fillText(socialTag,b.px,sy);g.restore();}
      b._drawH=dh;b._drawY=y;b._pad=pad;
    }
    function drawNameplate(g,b){
      if(opts.nameplates===false||!b._drawH) return;
      var label=(b.name||b.id).toUpperCase();
      g.font='7px "Courier New",monospace';
      var w=g.measureText(label).width+6;
      var x=b.px-w/2, y=b._drawY-9;
      g.fillStyle='rgba(8,10,12,0.62)'; g.fillRect(x,y,w,9);
      g.fillStyle=b.accent; g.fillRect(x,y+8,w,1);
      g.fillStyle=b.accent; g.fillText(label,x+3,y+7);
      var moodColor=b.needs.mood==='strained'?'#ff6b57':b.needs.mood==='tired'?'#e8b45c':b.needs.mood==='lonely'?'#9b91ef':b.needs.mood==='bored'?'#6ec9d8':b.needs.mood==='content'?'#73d6a1':'#9aa5ad';
      g.fillStyle=moodColor;g.beginPath();g.arc(x+w+4,y+4.5,2,0,Math.PI*2);g.fill();
    }
    /* RUN CLOCK — ported from StarNet world.js drawRunClocks (G0.2): a tiny
     * phosphor elapsed-time tag at each desk with a live run. Time is the one
     * honest thing a running job knows. Neighbouring tags step up a line so
     * side-by-side desks never read as one string. */
    var RUN_FONT='7px "Courier New",monospace';
    function drawRunClocks(g, now){
      var placed=[];
      for(var i=0;i<bodies.length;i++){
        var b=bodies[i];
        if(!b.mustWork||!b.workSince||!b.work) continue;
        var sec=Math.max(0,Math.floor((now-b.workSince)/1000));
        var mm=Math.floor(sec/60), ss=String(sec%60).padStart(2,'0');
        var label=b._workLockReason==='queued'?'QUEUED':'RUN '+(mm>=60?Math.floor(mm/60)+':'+String(mm%60).padStart(2,'0')+':'+ss:mm+':'+ss);
        g.font=RUN_FONT; g.textAlign='left'; g.textBaseline='middle';
        var tw=g.measureText(label).width;
        var ax=(b.work.x+b.work.w)*TILE+geo.ox+1, ay=(b.work.y)*TILE+geo.oy+3;
        for(var step=0;step<6;step++){
          var clash=false;
          for(var j=0;j<placed.length;j++){ var t=placed[j];
            if(Math.abs(t.y-ay)<9 && ax<t.x+t.w+4 && t.x<ax+tw+4){ clash=true; break; } }
          if(!clash) break; ay-=9;
        }
        placed.push({x:ax,y:ay,w:tw});
        g.shadowBlur=3; g.shadowColor='#62ff9e';
        g.fillStyle='#9adcb0';
        g.fillText(label,ax,ay);
        g.shadowBlur=0; g.shadowColor='transparent';
      }
    }
    /* Workstation art = StarNet's remaster texture set, fitted exactly like
     * IndustrialTextures.workstationFit(): compact under 30px span, side cabinet at
     * .75 width, rear crown at .92, scale min((w+2)/fw, (h+11.5)/fh), bottom-aligned. */
    function drawWorkstation(g,p){
      var x=p.x*TILE+geo.ox, y=p.y*TILE+geo.oy, w=p.w*TILE, h=p.h*TILE;
      var compact=Math.max(w,h)<30, v=viewOf(p);
      var name = v.art==='e' ? 'remaster/workstation-e'
                : v.art==='n' ? (compact?'remaster/workstation-compact-n':'remaster/workstation-n')
                : (compact?'workstation-compact':'workstation');
      var im=remasterImgs[name]; if(!im) return false;
      var cf = v.art==='e'?0.75 : (v.art==='n'&&!compact)?0.92 : 1;
      var sc=Math.min((w+2)/(im.width*cf),(h+11.5)/im.height);
      var dw=im.width*sc, dh=im.height*sc, dx=x+(w-dw)/2, dy=y+h-dh;
      /* west-facing = the east profile MIRRORED about the desk's own centre line */
      if(v.mirror){ g.save(); g.translate(x+w/2,0); g.scale(-1,1); g.drawImage(im,-dw/2,dy,dw,dh); g.restore(); }
      else g.drawImage(im,dx,dy,dw,dh);
      return true;
    }
    /* The auto chair a workstation gets for its assigned agent — drawn at the SAME
     * fractional anchor as the sitter (world.js drawSeatChair(tx,ty,cx,cy,face)). */
    function drawChairAt(g, tx, ty, cx, cy, face){
      var name = face==='north' ? 'remaster/chair-n'
                : face==='south' ? 'remaster/chair-s' : 'remaster/chair-e';
      var im=remasterImgs[name]; if(!im) return;
      var sx=(cx==null?tx:cx), sy=(cy==null?ty:cy);
      var x=sx*TILE+geo.ox, y=sy*TILE+geo.oy;
      var sc=Math.min(TILE/im.width,(TILE+4)/im.height);
      var dw=im.width*sc, dh=im.height*sc;
      g.drawImage(im, x+(TILE-dw)/2, y+TILE-dh, dw, dh);
    }
    function drawProp(g,p){
      if(isWorkstation(p.t)){ if(drawWorkstation(g,p)) return; }
      var im=propImgs[p.t]; if(!im) return;
      var dw=im.width/4, dh=im.height/4;
      var cx=(p.x+p.w/2)*TILE+geo.ox, by=(p.y+p.h)*TILE+geo.oy;
      g.imageSmoothingEnabled=true;
      /* the builder's M flip: mirror about the prop's own centre line */
      if(p.m){ g.save(); g.translate(cx,0); g.scale(-1,1); g.drawImage(im,-dw/2,by-dh,dw,dh); g.restore(); }
      else g.drawImage(im,cx-dw/2,by-dh,dw,dh);
      var hangoutKey=p._id||p.t+'@'+p.x+','+p.y;
      var favouriteCount=bodies.filter(function(b){return b.favoriteHangoutId===hangoutKey;}).length;
      if(favouriteCount){g.save();g.font='bold 9px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='rgba(8,10,12,0.82)';g.fillRect(cx+dw/2-8,by-dh+1,15,11);g.fillStyle='#ffd36a';g.fillText('★'+(favouriteCount>1?favouriteCount:''),cx+dw/2-0.5,by-dh+6.5);g.restore();}
    }
    /* ---------- WORKFLOW PREVIEW (StarNet routing diagram made live) ----------
       The station's belts (level.belts: kind feed/build/verify/retry/ship) are the
       routing plan. A crate rides them: INBOX -> ENGINEER builds -> TESTER tests ->
       on a fail it rides VERIFY to the LOOP and RETRY back to the ENGINEER (until
       approved, 3 tries max), on a pass it rides SHIP to the OUTBOX. Machines keep
       their role plates; the crate is the only thing that moves. No agent runs,
       nothing is spent — exactly the dry-run the original draws. */
    var WF_SPECS={intake:'INBOX',bay:'BAY',loop:'LOOP',outbox:'OUTBOX'};
    function wfMachines(){
      var m={};
      (level.props||[]).forEach(function(p){
        if(WF_SPECS[p.t]) m[WF_PROPS_LBL(p)]=p;
      });
      return m;
    }
    function WF_PROPS_LBL(p){ return p.label || WF_SPECS[p.t] || p.t; }
    function wfLeg(kind){
      var b=(level.belts||[]).filter(function(x){ return x.kind===kind; })[0];
      return b ? b.pts : null;
    }
    function wfLegLen(pts){
      var L=0;
      for(var i=1;i<pts.length;i++) L+=Math.abs(pts[i][0]-pts[i-1][0])+Math.abs(pts[i][1]-pts[i-1][1]);
      return Math.max(1,L);
    }
    function wfPointAt(pts, d){
      var i, seg, total=wfLegLen(pts);
      d=Math.max(0,Math.min(total,d));
      for(i=1;i<pts.length;i++){
        seg=Math.abs(pts[i][0]-pts[i-1][0])+Math.abs(pts[i][1]-pts[i-1][1]);
        if(d<=seg && seg>0){
          var t=d/seg;
          return [ (pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t+0.5)*TILE+geo.ox,
                   (pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t+0.5)*TILE+geo.oy ];
        }
        d-=seg;
      }
      var last=pts[pts.length-1];
      return [(last[0]+0.5)*TILE+geo.ox,(last[1]+0.5)*TILE+geo.oy];
    }
    var wfOn=false, wfReset=0, wfTries=0, wfLog=[], wfLast=null, wfLastCap='';
    function setWorkflowPreview(on){
      wfOn=!!on; wfReset=0; wfTries=0; wfLog=[]; wfLast=null; wfLastCap='';
      if(opts.onBuildChange) opts.onBuildChange(buildState());
      return wfOn;
    }
    function workflowPlan(){
      var m=wfMachines();
      if(!m.INBOX||!m.ENGINEER||!m.TESTER||!m.OUTBOX) return null;
      var legs=[['feed',m.ENGINEER,'ENGINEER · builds the job'],
                ['build',m.TESTER,'TESTER · tests it']];
      return {m:m, legs:legs};
    }
    function wfTick(now){
      var plan=workflowPlan(); if(!plan) return;
      if(!wfReset) wfReset=now;                 // arm on the loop's own clock
      var m=plan.m, el=(now-wfReset)/1000, SPEED=3.2, DWELL=0.9;
      /* script: [legKind, fromMachine, toMachine, caption] — built lazily so the
         retry loop can repeat without pre-computing a fixed count */
      var script=[], tries=0, done=false;
      script.push(['feed','INBOX','ENGINEER','INBOX · the job arrives by hand']);
      var guard=0;
      while(!done && guard++<12){
        script.push(['build','ENGINEER','TESTER','ENGINEER · builds the job']);
        var approved = (rng()<0.5) || tries>=2;      // 3 tries max, then it ships anyway
        if(approved){ script.push(['ship','TESTER','OUTBOX','TESTER · approved — ships the result']); done=true; }
        else {
          tries++;
          script.push(['verify','TESTER','LOOP','TESTER · failed — sends it back  ·  try '+tries+'/3']);
          script.push(['retry','LOOP','ENGINEER','LOOP · back to the ENGINEER']);
        }
      }
      /* run the script against elapsed time */
      var t=0, idx=0;
      while(idx<script.length){
        var kind=script[idx][0], pts=wfLeg(kind);
        if(!pts){ idx++; continue; }
        var dur=wfLegLen(pts)/SPEED+DWELL;
        if(el < t+dur){
          var d=(el-t)*SPEED;
          var pos=wfPointAt(pts,d);
          wfDrawCrate(pos);
          wfCaption(script[idx][3], plan.m[script[idx][2]]);
          wfStatus('step '+(idx+1)+'/'+script.length+' · tries '+tries+'/3 · no agent runs · nothing spent');
          return;
        }
        t+=dur; idx++;
      }
      /* finished: park on the outbox */
      var o=m.OUTBOX;
      wfDrawCrate([(o.x+o.w/2)*TILE+geo.ox,(o.y+o.h+0.2)*TILE+geo.oy]);
      wfCaption('OUTBOX · the result shipped', o);
      wfStatus('route complete · tries '+tries+'/3 · no agent runs · nothing spent');
    }
    function wfDrawCrate(pos){
      wfLast=pos;
      var g=ctx, s=7;
      g.save();
      g.fillStyle='#7a5a2c'; g.strokeStyle='#3a2a14'; g.lineWidth=1;
      g.fillRect(pos[0]-s/2,pos[1]-s/2,s,s); g.strokeRect(pos[0]-s/2,pos[1]-s/2,s,s);
      g.beginPath(); g.moveTo(pos[0]-s/2,pos[1]); g.lineTo(pos[0]+s/2,pos[1]); g.stroke();
      g.restore();
    }
    function wfCaption(text, prop){
      if(!prop) return;
      wfLastCap=text;
      var g=ctx, x=(prop.x+prop.w/2)*TILE+geo.ox, y=(prop.y-0.35)*TILE+geo.oy;
      g.font='8px "Courier New",monospace'; g.textAlign='center'; g.textBaseline='middle';
      var w=g.measureText(text).width+8;
      g.fillStyle='rgba(8,10,12,0.78)'; g.fillRect(x-w/2,y-7,w,12);
      g.fillStyle='#ffd08a'; g.fillText(text,x,y-1);
      g.textAlign='left';
    }
    function wfStatus(text){
      var g=ctx; g.font='8px "Courier New",monospace'; g.textBaseline='top';
      g.fillStyle='rgba(8,10,12,0.7)'; g.fillRect(4,4,g.measureText(text).width+10,13);
      g.fillStyle='#9adcb0'; g.fillText(text,9,7);
    }
    function drawBelts(g, now){
      (level.belts||[]).forEach(function(b){
        var pts=b.pts||[]; if(pts.length<2 && !(pts.length===1)) return;
        g.save();
        g.lineWidth=3; g.strokeStyle='rgba(20,22,26,0.9)';
        g.beginPath();
        pts.forEach(function(p,i){ var x=(p[0]+0.5)*TILE+geo.ox, y=(p[1]+0.5)*TILE+geo.oy; if(i)g.lineTo(x,y); else g.moveTo(x,y); });
        g.stroke();
        /* direction dashes crawling toward the next machine */
        g.lineWidth=1.4; g.strokeStyle='#5f7a8c';
        g.setLineDash([3,4]); g.lineDashOffset=-(now/60)%7;
        g.stroke();
        g.setLineDash([]);
        if(pts.length===1){ var x=(pts[0][0]+0.5)*TILE+geo.ox, y=(pts[0][1]+0.5)*TILE+geo.oy;
          g.fillStyle='rgba(20,22,26,0.9)'; g.fillRect(x-4,y-4,8,8);
          g.strokeStyle='#5f7a8c'; g.lineWidth=1.2; g.strokeRect(x-4,y-4,8,8); }
        g.restore();
      });
    }
    function drawWorkflowRoles(g){
      var m=wfMachines(); if(!m.INBOX) return;
      var roles={INBOX:'INBOX · work arrives', ENGINEER:'ENGINEER · builds', TESTER:'TESTER · tests',
                 LOOP:'LOOP · retry ≤3', OUTBOX:'OUTBOX · ships'};
      Object.keys(roles).forEach(function(k){
        var p=m[k]; if(!p) return;
        var x=(p.x+p.w/2)*TILE+geo.ox, y=(p.y+p.h)*TILE+geo.oy+4;
        g.font='7px "Courier New",monospace'; g.textAlign='center'; g.textBaseline='top';
        var w=g.measureText(roles[k]).width+6;
        g.fillStyle='rgba(8,10,12,0.66)'; g.fillRect(x-w/2,y,w,9);
        g.fillStyle='#9adcb0'; g.fillText(roles[k],x,y+1);
        g.textAlign='left';
      });
    }
    function fitCamera(){
      var cw=canvas.clientWidth||canvas.width, chh=canvas.clientHeight||canvas.height;
      var s=opts.zoom!=null?opts.zoom:Math.min(cw/geo.W,chh/geo.H);
      s=Math.max(0.4,Math.min(opts.maxZoom||3,s));
      cam.scale=s;
      cam.panX=(cw-geo.W*s)/2; cam.panY=(chh-geo.H*s)/2;
    }
    function makeStars(){
      var cw=canvas.clientWidth||canvas.width, chh=canvas.clientHeight||canvas.height;
      starsCv=document.createElement('canvas'); starsCv.width=cw; starsCv.height=chh;
      var g=starsCv.getContext('2d');
      g.fillStyle='#070605'; g.fillRect(0,0,cw,chh);
      var r=mulberry32(99);
      for(var i=0;i<140;i++){
        var x=r()*cw,y=r()*chh,a=0.12+r()*0.5;
        g.fillStyle='rgba(200,215,255,'+a.toFixed(2)+')';
        g.fillRect(x,y,r()<0.15?2:1,1);
      }
    }
    function paint(now){
      var dpr=Math.min(global.devicePixelRatio||1,2);
      var cw=canvas.clientWidth||canvas.width, chh=canvas.clientHeight||canvas.height;
      if(canvas.width!==Math.round(cw*dpr)||canvas.height!==Math.round(chh*dpr)){
        canvas.width=Math.round(cw*dpr); canvas.height=Math.round(chh*dpr);
        fitCamera(); makeStars();
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.imageSmoothingEnabled=false;
      if(starsCv) ctx.drawImage(starsCv,0,0);
      else { ctx.fillStyle='#070605'; ctx.fillRect(0,0,cw,chh); }
      ctx.setTransform(cam.scale*dpr,0,0,cam.scale*dpr,cam.panX*dpr,cam.panY*dpr);
      if(baseCv) ctx.drawImage(baseCv,0,0);
      if(build.active) drawGrid(ctx);
      // y-sorted props + bodies (world.js:7337). Prop items are pre-built and
      // pre-sorted once; per frame only the few moving bodies merge in — no
      // per-frame allocation for 71 static props (perf).
      var items=frameItems; items.length=0;
      for(var pi=0;pi<propItems.length;pi++) items.push(propItems[pi]);
      // derived workstation chairs (world.js: only an ASSIGNED desk gets its chair,
      // at the seat anchor, y-sorted with the body that sits in it)
      for(var ci=0;ci<bodies.length;ci++){ var cb=bodies[ci];
        if(cb.desk && isWorkstation(cb.desk.t)){
          var ca=deskAnchor(cb.desk);
          if(ca) items.push({kind:'chair', y:(ca.ty+1)*TILE+geo.oy, tx:ca.tx, ty:ca.ty, cx:ca.cx, cy:ca.cy, face:ca.face});
        }
      }
      for(var bi=0;bi<bodies.length;bi++){ var bit=bodies[bi]._item; bit.y=bodies[bi].py; items.push(bit); }
      items.sort(itemCmp);
      ctx.imageSmoothingEnabled=true;
      for(var ii=0;ii<items.length;ii++){ var it=items[ii];
        if(it.kind==='prop') drawProp(ctx,it.p);
        else if(it.kind==='chair') drawChairAt(ctx,it.tx,it.ty,it.cx,it.cy,it.face);
        else drawBody(ctx,it.b,now); }
      if(build.active) drawCrosshair(ctx);
      drawBuildOverlay(ctx);
      bodies.forEach(function(b){ drawNameplate(ctx,b); });
      drawRunClocks(ctx, now);   // G0.2 run clocks over the scene, world-space
      drawBelts(ctx, now);       // routing plan plates + crawling direction dashes
      drawWorkflowRoles(ctx);    // every machine says what it does
      if(wfOn) wfTick(now);      // dry-run: the crate rides, no agent runs
      ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    function tick(now){
      lastTickAt=now;
      if(destroyed) return;
      if(offline) return; // canvas scrolled out of view: keep the loop, skip the draw
      var dt=lastT?now-lastT:16; lastT=now;
      if(dt>250) dt=250;
      if(opts.wander!==false){stepSocial(now);bodies.forEach(function(b){ updateBody(b,now,dt); });}
      paint(now);
    }
    function frame(now){
      raf=requestAnimationFrame(frame);
      tick(now);
    }
    /* requestAnimationFrame is PAUSED whenever the tab/window is hidden or
     * occluded (headless too) — before this, the crew froze mid-walk forever and
     * no sit/typing animation ever played. If frames stop arriving, drive the
     * same sim from a timer on the virtual clock instead. */
    var lastTickAt=performance.now();
    var stallWatch=setInterval(function(){
      if(destroyed||!bodies) return;
      /* station data (geo/level) arrives async — paint() dereferences geo.W and
       * level.belts, so a stall tick before the fetch resolves would throw. */
      if(!geo||!level) return;
      var t=performance.now();
      if(t-lastTickAt<600) return;                 // rAF healthy — normal path
      var gap=Math.min(1000,t-lastTickAt); lastTickAt=t;
      vnow+=gap; lastT=0;
      // keep simulating even while occluded (state must not desync from the
      // visible world), but don't burn frames painting what nobody can see
      if(opts.wander!==false){stepSocial(vnow);bodies.forEach(function(b){ updateBody(b,vnow,gap); });}
      if(!offline) paint(vnow);
    },250);
    /* ---------- public surface ---------- */
    function setAgents(list){
      agents=(list||[]).slice();
      /* a layout edit (place/remove) must re-seat the crew from scratch; a plain
       * status poll carries the old body forward so nobody teleports. */
      var dirty=layoutDirty; layoutDirty=false;
      bodies=agents.map(function(a,i){
        var old=bodies.filter(function(b){return b.id===a.id;})[0];
        var nb=makeBody(a,i); nb._item={kind:'body',b:nb};
        if(old){nb.personality=old.personality||nb.personality;nb.needs=old.needs||nb.needs;nb.socialAffinity=old.socialAffinity||{};nb.greetingCount=old.greetingCount||0;nb.hangoutPrefs=old.hangoutPrefs||{};nb.favoriteHangoutId=old.favoriteHangoutId||null;nb.followCooldownUntil=old.followCooldownUntil||0;nb.visitedProps=old.visitedProps||{};nb.curiosityCount=old.curiosityCount||0;}
        if(old && !dirty){
          /* Rebuilds happen every status poll: carry the OLD body's reality
           * forward so nobody teleports back to spawn and re-walks. */
          nb.px=old.px; nb.py=old.py; nb.tx=old.tx; nb.ty=old.ty;
          nb.dir=old.dir; nb.dir8=old.dir8; nb.faceA=old.faceA; nb._rA=old._rA;
          if(nb.mustWork && !old.mustWork){
            /* A newly assigned Hermes task interrupts leisure and routes from the CURRENT tile. */
            releaseLeisure(nb);nb.path=null;nb.goalDesk=null;nb.state='idle';
            if(nb.desk){gotoSeat(nb,nb.desk,performance.now());if(nb.state==='sit'){nb.mustWork=true;nb.sitUntil=Number.MAX_SAFE_INTEGER;nb.workSince=performance.now();}}
          } else if(!nb.mustWork && old.mustWork){
            /* Task completion releases the workstation perch instead of leaving a stale work pose. */
            if(old.state==='sit'){var exitTile=approachTile(old.desk||nb.desk);if(exitTile){nb.tx=exitTile.tx;nb.ty=exitTile.ty;nb.px=(exitTile.tx+0.5)*TILE+geo.ox;nb.py=(exitTile.ty+0.5)*TILE+geo.oy;}}
            nb.path=null;nb.goalDesk=null;nb.mustWork=false;nb.working=false;nb.sitting=false;nb.seated=false;nb.seatLift=0;nb.state='idle';nb.idleUntil=performance.now()+500;
          } else if(old.goalProp && old.path && old.path.length){
            nb.goalProp=old.goalProp;nb.activityKind=old.activityKind;nb.activityLabel=old.activityLabel;
            var leisureTile=activityApproach(old.goalProp),leisurePath=leisureTile?bfs(nb.tx,nb.ty,leisureTile.tx,leisureTile.ty):null;
            nb.path=leisurePath&&leisurePath.length?leisurePath:null;nb.state=nb.path?'walk':'idle';
            if(!nb.path){nb.goalProp=null;nb.idleUntil=performance.now()+800;}
          } else if(old.activityProp && old.activityUntil>performance.now()){
            nb.activityProp=old.activityProp;nb.activityKind=old.activityKind;nb.activityLabel=old.activityLabel;nb.activityUntil=old.activityUntil;
            nb.goalProp=null;nb.goalDesk=null;nb.path=null;nb.state=old.state;nb.working=false;nb.mustWork=false;
            nb.sitting=!!old.sitting;nb.seated=!!old.seated;nb.seatLift=old.seatLift||0;nb.sitUntil=old.sitUntil;nb.idleUntil=old.activityUntil;
          } else if(old.followingId && old.path && old.path.length){
            /* Keep a friend-follow journey alive across the three-second roster poll. */
            var friendOld=bodies.filter(function(q){return q.id===old.followingId;})[0];
            var friendAgent=agents.filter(function(q){return q.id===old.followingId;})[0];
            var followTarget=(old.followKind==='chase'&&friendOld&&friendOld.path&&friendOld.path.length)?friendOld.path[friendOld.path.length-1]:friendOld?[friendOld.tx,friendOld.ty]:null;
            var followOffsets=[[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]],followPath=null;
            if(friendOld&&followTarget&&friendAgent&&!friendAgent.busy&&friendAgent.task!=='pending'){
              followOffsets.forEach(function(o){var tx=followTarget[0]+o[0],ty=followTarget[1]+o[1];if(!isWalk(tx,ty))return;var fp=bfs(nb.tx,nb.ty,tx,ty);if(fp&&fp.length&&(!followPath||fp.length<followPath.length))followPath=fp;});
              /* If the companion moved during this poll, keep the already-valid chase route rather than dropping the social intent. */
              if(!followPath&&old.path.every(function(pt){return isWalk(pt[0],pt[1]);}))followPath=old.path.slice();
            }
            nb.followingId=followPath?old.followingId:null;nb.followKind=followPath?old.followKind:null;nb.goalDesk=null;nb.path=followPath;nb.state=followPath?'walk':'idle';
            if(!followPath)nb.idleUntil=performance.now()+900;
          } else if(old.path&&old.path.length){
            nb.state='walk';
            var ap=approachTile(nb.goalDesk||old.goalDesk)||nearestWalkableNear(old.goalDesk||nb.desk,3);
            nb.goalDesk=old.goalDesk||nb.goalDesk;
            var p=ap?bfs(nb.tx,nb.ty,ap.tx,ap.ty):null;
            nb.path=(p&&p.length)?p:null;
            if(!nb.path) nb.state='idle';
          } else if(old.state==='sit' && nb.mustWork){
            nb.state='sit'; nb.working=!!nb._agentBusy; nb.mustWork=old.mustWork;
            nb.sitUntil=Number.MAX_SAFE_INTEGER; nb.goalDesk=null; nb.atPost=false;
            nb.workSince=old.workSince||null;
          } else if(old.atPost && nb.mustWork){
            nb.state='idle'; nb.working=!!nb._agentBusy; nb.mustWork=true; nb.atPost=true;
            nb.idleUntil=Number.MAX_SAFE_INTEGER; nb.goalDesk=null;
            nb.workSince=old.workSince||null;
          }
        }
        /* A layout rebuild normally respawns idle crew. Preserve a live companion chase when its current tile still belongs to the rebuilt walk grid. */
        if(old&&dirty&&old.followingId&&old.path&&old.path.length&&!nb.mustWork){
          if(isWalk(old.tx,old.ty)){nb.tx=old.tx;nb.ty=old.ty;nb.px=old.px;nb.py=old.py;}
          var dirtyFriend=bodies.filter(function(q){return q.id===old.followingId;})[0];
          var dirtyTarget=(old.followKind==='chase'&&dirtyFriend&&dirtyFriend.path&&dirtyFriend.path.length)?dirtyFriend.path[dirtyFriend.path.length-1]:dirtyFriend?[dirtyFriend.tx,dirtyFriend.ty]:null;
          var dirtyPath=null,dirtyOffsets=[[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
          if(dirtyFriend&&dirtyTarget){dirtyOffsets.forEach(function(o){var tx=dirtyTarget[0]+o[0],ty=dirtyTarget[1]+o[1];if(!isWalk(tx,ty))return;var fp=bfs(nb.tx,nb.ty,tx,ty);if(fp&&fp.length&&(!dirtyPath||fp.length<dirtyPath.length))dirtyPath=fp;});}
          if(!dirtyPath&&old.path.every(function(pt){return isWalk(pt[0],pt[1]);}))dirtyPath=old.path.slice();
          nb.followingId=dirtyPath?old.followingId:null;nb.followKind=dirtyPath?old.followKind:null;nb.path=dirtyPath;nb.state=dirtyPath?'walk':'idle';
        }
        return nb;
      });
      if(dirty) bodies.forEach(snapInside);   // never leave crew in the void
      assignCrewDesks();   // runs every rebuild: unique desks + work posts survive status polls
    }
    function setAssignments(map){
      assignments=map||{};
      bodies.forEach(function(b){
        var cid=assignments[b.id];
        if(cid&&charsById[cid]&&cid!==b.charId){ b.charId=cid; loadSet(cid); }
      });
    }
    function setAccent(id,color){
      bodies.forEach(function(b){ if(b.id===id) b.accent=color; });
    }
    function setFocusMode(on){focusMode=!!on;var now=performance.now();if(focusMode)endSocial();bodies.forEach(function(b){b.idleUntil=now+(focusMode?0:500);});return focusMode;}
    function debug(){
      return bodies.map(function(b){
        var friendIds=Object.keys(b.socialAffinity||{}).sort(function(a,c){return (b.socialAffinity[c]||0)-(b.socialAffinity[a]||0);});
        var companionId=friendIds.filter(function(fid){return (b.socialAffinity[fid]||0)>=55;})[0]||null;
        return {id:b.id,char:b.charId,state:b.state,pose:b._pose,frame:b._renderFrame,activity:b.activityKind||null,activityLabel:b.activityLabel||null,activityProp:b.activityProp?b.activityProp.t:null,goalProp:b.goalProp?b.goalProp.t:null,curiosityVisit:!!b.curiosityVisit,socialPartner:b.socialPartner||null,socialKind:b.socialKind||null,mimicTargetId:b.mimicTargetId||null,followingId:b.followingId||null,followKind:b.followKind||null,companionId:companionId,favoriteHangoutId:b.favoriteHangoutId||null,hangoutVisits:Object.keys(b.hangoutPrefs||{}).length,friends:friendIds.slice(0,3).map(function(fid){return {id:fid,affinity:Math.round(b.socialAffinity[fid]||0)};}),greetingCount:b.greetingCount||0,personality:b.personality.archetype,traits:{curiosity:+b.personality.curiosity.toFixed(2),sociability:+b.personality.sociability.toFixed(2),focus:+b.personality.focus.toFixed(2),wanderlust:+b.personality.wanderlust.toFixed(2)},needs:{energy:Math.round(b.needs.energy),social:Math.round(b.needs.social),entertainment:Math.round(b.needs.entertainment),comfort:Math.round(b.needs.comfort),stress:Math.round(b.needs.stress),satisfaction:Math.round(b.needs.satisfaction),mood:b.needs.mood},curiosityCount:b.curiosityCount,mustWork:!!b.mustWork,workQueued:!!b._workQueued,queuePending:b._workQueuePending||0,queueProcessing:b._workQueueProcessing||0,workLockReason:b._workLockReason||null,focusMode:focusMode,
                dir:b.dir,dir8:b.dir8,px:+b.px.toFixed(1),py:+b.py.toFixed(1),odo:+b.odo.toFixed(1),loaded:!!loadedSets[b.charId]};
      });
    }
    function destroy(){ destroyed=true; cancelAnimationFrame(raf); if(stallWatch) clearInterval(stallWatch); if(io&&io.disconnect) io.disconnect(); }
    /* pause drawing when the canvas is scrolled out of view (the office view is
     * long: crew row + 101-card grid sit below the scene). Measured 60 fps while
     * visible, dpr 1 — this only saves the redraw when nobody can see it. */
    var io=null, offline=false;
    if(global.IntersectionObserver){
      io=new global.IntersectionObserver(function(es){
        offline=!es[0].isIntersecting;
        if(!offline) lastT=0;
      },{threshold:0.01});
      io.observe(canvas);
    }
    /* A click (no drag) on a bot's work desk opens that bot's app. The office may
     * be the top document or an iframe inside app.html's openWin(), so try
     * opts.onOpenApp, then parent.openWin, then window.open. Declared here (not
     * inside the interact block) because the returned API exposes it. */
    function openPropApp(p){
      var bs=bodies.filter(function(b){ return b.work===p; });
      var app=bs.length?bs[0].app:null;
      if(!app) return false;
      try{
        if(typeof opts.onOpenApp==='function'){ opts.onOpenApp(app, p, bs[0]); return true; }
        var tgt=(typeof window!=='undefined')?(window.parent||window):null;
        if(tgt && typeof tgt.openWin==='function'){ tgt.openWin(app); return true; }
        if(typeof window!=='undefined' && typeof window.open==='function'){ window.open(app,'_blank'); return true; }
      }catch(e){ /* cross-origin parent: fall through */ }
      return false;
    }
    function appAt(p){ if(!p) return null; var bs=bodies.filter(function(b){ return b.work===p; }); return bs.length?bs[0].app:null; }
    /* camera + furniture interaction.
     * - wheel: zoom around the cursor
     * - drag empty canvas: pan
     * - drag a prop: move it (tile-snapped); on release the placement is validated
     *   (floor bounds / solid overlap / spawns / flood-fill walkability) and
     *   persisted to localStorage; an invalid drop snaps back. */
    if(opts.interact!==false){
      var dragging=false, lx=0, ly=0, dragProp=null, dragOff={x:0,y:0}, dragOrig=null;
      var downProp=null, downX=0, downY=0, moved=false;
      function toWorld(ev){
        var r=canvas.getBoundingClientRect();
        return { x:(ev.clientX-r.left-cam.panX)/cam.scale, y:(ev.clientY-r.top-cam.panY)/cam.scale };
      }
      function propAt(wx,wy){
        var hit=null, hy=-1e9;
        (level.props||[]).forEach(function(p){
          var x1=p.x*TILE+geo.ox, y1=p.y*TILE+geo.oy, x2=(p.x+p.w)*TILE+geo.ox, y2=(p.y+p.h)*TILE+geo.oy;
          if(wx>=x1&&wx<x2&&wy>=y1&&wy<y2){ var ky=(p.y+p.h)*TILE+geo.oy; if(ky>=hy){ hy=ky; hit=p; } }
        });
        return hit;
      }
      canvas.addEventListener('wheel', function(ev){
        ev.preventDefault();
        var r=canvas.getBoundingClientRect();
        var mx=ev.clientX-r.left, my=ev.clientY-r.top;
        var f=Math.exp(-ev.deltaY*0.0015);
        var ns=Math.max(0.4, Math.min(opts.maxZoom||3, cam.scale*f));
        f=ns/cam.scale;
        cam.panX=mx-(mx-cam.panX)*f; cam.panY=my-(my-cam.panY)*f; cam.scale=ns;
        lastT=0;
      }, {passive:false});
      canvas.addEventListener('pointerdown', function(ev){
        if(build.active) return;   // build mode owns the click while it is on
        var w=toWorld(ev), p=propAt(w.x,w.y);
        downProp=p; downX=ev.clientX; downY=ev.clientY; moved=false;
        if(p){
          dragProp=p; dragOrig={x:p.x,y:p.y};
          dragOff.x=w.x-(p.x*TILE+geo.ox); dragOff.y=w.y-(p.y*TILE+geo.oy);
          canvas.style.cursor='grabbing';
        } else { dragging=true; }
        lx=ev.clientX; ly=ev.clientY;
        if(canvas.setPointerCapture) try{ canvas.setPointerCapture(ev.pointerId); }catch(e){}
      });
      canvas.addEventListener('pointermove', function(ev){
        if(build.active) return;
        if(Math.abs(ev.clientX-downX)>5||Math.abs(ev.clientY-downY)>5) moved=true;
        if(dragProp){
          var w=toWorld(ev);
          var nx=Math.round((w.x-dragOff.x-geo.ox)/TILE), ny=Math.round((w.y-dragOff.y-geo.oy)/TILE);
          nx=Math.max(geo.minX, Math.min(geo.maxX-dragProp.w+1, nx));
          ny=Math.max(geo.minY, Math.min(geo.maxY-dragProp.h+1, ny));
          if(nx!==dragProp.x||ny!==dragProp.y){ dragProp.x=nx; dragProp.y=ny; rebuildWalk(); lastT=0; }
          return;
        }
        if(dragging){
          cam.panX+=ev.clientX-lx; cam.panY+=ev.clientY-ly; lx=ev.clientX; ly=ev.clientY; lastT=0;
          return;
        }
        var w2=toWorld(ev);
        var hit2=propAt(w2.x,w2.y);
        canvas.style.cursor=hit2?(appAt(hit2)?'pointer':'grab'):'default';
      });
      var endDrag=function(){
        dragging=false;
        if(dragProp){
          if(propValid(dragProp)){ saveLayout(); }
          else { dragProp.x=dragOrig.x; dragProp.y=dragOrig.y; rebuildWalk(); }
          rebuildPropItems();
          dragProp=null; canvas.style.cursor='default';
        }
      };
      canvas.addEventListener('pointerup', function(ev){
        if(build.active){ downProp=null; return; }
        if(downProp && !moved){ openPropApp(downProp); }  // click, not a drag
        downProp=null; endDrag();
      });
      canvas.addEventListener('pointercancel', function(){ downProp=null; endDrag(); });
      // Fallback for environments that deliver mouse events without pointer
      // events (some embedded/webview sinks): a plain click on a prop opens it.
      canvas.addEventListener('click', function(ev){
        if(build.active||moved) return;
        var w=toWorld(ev), p=propAt(w.x,w.y);
        if(p) openPropApp(p);
      });
      /* ---- build mode: one dispatcher for every editor tool (StarNet onDown/
       * onMove/onUp/upCommit reshaped onto this canvas). */
      function evTile(ev){ return tileFromWorld(toWorld(ev).x, toWorld(ev).y); }
      function hoverPropAt(ev){
        var t=evTile(ev), hit=null, hy=-1e9;
        (level.props||[]).forEach(function(p){
          if(t.tx>=p.x&&t.tx<p.x+p.w&&t.ty>=p.y&&t.ty<p.y+p.h){
            var ky=(p.y+p.h)*TILE+geo.oy; if(ky>=hy){ hy=ky; hit=p; }
          }
        });
        return hit;
      }
      function propGhostTile(ev){
        var def=build.type?propsById[build.type]:null;
        var t=evTile(ev);
        t.tx=Math.max(geo.minX-8, Math.min(geo.maxX+8-(def?def.w:1)+1, t.tx));
        t.ty=Math.max(geo.minY-8, Math.min(geo.maxY+8-(def?def.h:1)+1, t.ty));
        return {t:build.type, tx:t.tx, ty:t.ty};
      }
      function roomStampRect(t){
        var w=STAMP.room.w, h=STAMP.room.h;
        return {x1:t.tx-Math.floor(w/2), y1:t.ty-Math.floor(h/2),
                x2:t.tx-Math.floor(w/2)+w-1, y2:t.ty-Math.floor(h/2)+h-1};
      }
      function hallStampRect(t, vertical){
        var len=STAMP.hall.len, w=STAMP.hall.width;
        if(vertical) return {x1:t.tx-Math.floor(w/2), y1:t.ty,
                            x2:t.tx-Math.floor(w/2)+w-1, y2:t.ty+len-1};
        return {x1:t.tx, y1:t.ty-Math.floor(w/2),
                x2:t.tx+len-1, y2:t.ty-Math.floor(w/2)+w-1};
      }
      function nudgeSelection(key, step){
        if(!selProps.length) return false;
        var dx=key==='ArrowLeft'?-step:key==='ArrowRight'?step:0;
        var dy=key==='ArrowUp'?-step:key==='ArrowDown'?step:0;
        if(!dx&&!dy) return false;
        var orig=selProps.map(function(p){ return {p:p,x:p.x,y:p.y}; });
        pushUndo('nudge');                             // snapshot pre-nudge state
        selProps.forEach(function(p){ p.x+=dx; p.y+=dy; });
        var bad=selProps.some(function(p){ return !propValid(p); });
        if(bad){
          orig.forEach(function(o){ o.p.x=o.x; o.p.y=o.y; });
          rebuildWalk(); if(undoStack.length) undoStack.pop();
          if(opts.onHistoryChange) opts.onHistoryChange(historyState());
          flashTip('blocked — snapped back');
          return false;
        }
        saveLayout(); applyLayout(false);
        return true;
      }
      function stampDupe(t){
        if(!dupeHand) return;
        if(dupeHand.kind==='prop'){
          var d=propsById[dupeHand.t]; if(!d) return;
          pushUndo('copy '+dupeHand.t);
          var r=placeProp(dupeHand.t, t.tx, t.ty, true);
          build.flash={ok:r.ok, at:nowMs(), rect:{x:t.tx,y:t.ty,w:d.w,h:d.h}};
          if(!r.ok){ if(undoStack.length) undoStack.pop();
                     if(opts.onHistoryChange) opts.onHistoryChange(historyState()); }
        } else if(dupeHand.rc){
          var rc=dupeHand.rc, nr=normRect(t.tx, t.ty, t.tx+(rc.x2-rc.x1), t.ty+(rc.y2-rc.y1));
          var rk=(build.roomKind||'hab');
          var v=canPlaceRoom(nr, rk);
          if(v.ok){ pushUndo('copy room'); addRoom(nr,rk); applyLayout(true); build.flash={ok:true,at:nowMs()}; }
          else { build.flash={ok:false, at:nowMs()}; flashTip(v.reason); }
        }
        if(opts.onBuildChange) opts.onBuildChange(buildState());
      }
      canvas.addEventListener('pointermove', function(ev){
        if(!build.active) return;
        var t=evTile(ev);
        build.hoverTile=t;
        if(build.drag) build.drag.b={x:t.tx,y:t.ty};
        build.hover=(build.tool==='reclaim'||build.tool==='select')?hoverPropAt(ev):null;
        if(build.tool==='prop' && build.type){ build.ghost=propGhostTile(ev); }
        else build.ghost=null;
        if(build.tool==='room' && !build.drag) build.stampRect=roomStampRect(t);
        else if(build.tool==='hall' && !build.drag) build.stampRect=hallStampRect(t, STAMP.hall.vert);
        else if(build.drag) build.stampRect=null;
        if(build.move){
          var dx=t.tx-build.move.a.tx, dy=t.ty-build.move.a.ty;
          if((dx||dy) && !build.move.pushed){ pushUndo('move'); build.move.pushed=true; }
          build.move.props.forEach(function(m){ m.p.x=m.ox+dx; m.p.y=m.oy+dy; });
          rebuildWalk();
        }
        if(build.paintRun && build.paintRoom && (ev.buttons&1)){
          var key=t.tx+','+t.ty;
          if(build.paintRun.indexOf(key)<0) build.paintRun.push(key);
        }
        if(build.reclaimRun && (ev.buttons&1)){
          var hp=hoverPropAt(ev);
          if(hp && build.reclaimRun.indexOf(hp)<0) build.reclaimRun.push(hp);
        }
        lastT=0;
      });
      canvas.addEventListener('pointerdown', function(ev){
        if(!build.active || ev.button===2) return;
        var t=evTile(ev);
        /* an armed preset stamps a whole kit where you click */
        if(build.preset){
          var pr=presetStamp(build.preset, t.tx, t.ty);
          if(!pr.ok) flashTip(pr.reason||'blocked spot');
          lastT=0; return;
        }
        if(build.tool==='select'){
          var hp=hoverPropAt(ev);
          if(hp){
            if(selProps.indexOf(hp)<0) selectProps([hp], ev.shiftKey);
            build.move={a:{x:t.tx,y:t.ty}, pushed:false,
                        props:selProps.map(function(p){ return {p:p, ox:p.x, oy:p.y}; })};
          } else {
            selBox={x1:t.tx,y1:t.ty,x2:t.tx,y2:t.ty};
            if(!ev.shiftKey) clearSelection();
          }
        } else if(build.tool==='room' || build.tool==='hall'){
          build.drag={a:{x:t.tx,y:t.ty}, b:{x:t.tx,y:t.ty}}; build.stampRect=null;
        } else if(build.tool==='prop'){
          if(!build.type) return;
          var g=build.ghost||propGhostTile(ev);
          var r=placeProp(g.t, g.tx, g.ty);
          build.flash={ok:r.ok, at:nowMs(),
                       rect:{x:g.tx,y:g.ty,w:propsById[g.t].w,h:propsById[g.t].h}};
          if(!r.ok) flashTip(r.reason);
        } else if(build.tool==='reclaim'){
          var hp2=hoverPropAt(ev);
          if(hp2){
            pushUndo('delete '+hp2.t);
            level.props.splice(level.props.indexOf(hp2),1);
            relabelProps(); applyLayout(false);
            build.flash={ok:true, at:nowMs()};
          } else {
            var rm=roomAt(t.tx,t.ty);
            if(rm){
              var dr=deleteRoom(rm);
              if(dr.ok){ pushUndo('delete room'); applyLayout(true); build.flash={ok:true,at:nowMs()}; }
              else { build.flash={ok:false, at:nowMs()}; flashTip(dr.reason); }
            }
          }
          build.reclaimRun=[];
        } else if(build.tool==='paint'){
          var rm2=roomAt(t.tx,t.ty);
          build.paintRoom=rm2; build.paintRun=[];
          if(rm2){
            pushUndo('surface '+(rm2.name||rm2.id));
            if(roomIsRim(rm2,t.tx,t.ty)) setWalls(rm2, paintSel.style, paintSel.mat);
            else setDeck(rm2, paintSel.style, paintSel.mat);
            applyLayout(false);
          }
        } else if(build.tool==='dupe'){
          if(!dupeHand){
            var hp3=hoverPropAt(ev);
            if(hp3){ dupeHand={kind:'prop', t:hp3.t, picked:true}; }
            else { var rm3=roomAt(t.tx,t.ty);
                   if(rm3) dupeHand={kind:'room', rc:JSON.parse(JSON.stringify(rm3.rects[0])), picked:true}; }
            if(opts.onBuildChange) opts.onBuildChange(buildState());
          } else stampDupe(t);
        }
        else if(build.tool==='belt'){
          flashTip('BELT tool active');
        }
        else if(build.tool==='conveyorLine'){
          flashTip('CONVEYOR LINE tool active');
        }
        lastT=0;
      });
      canvas.addEventListener('pointerup', function(ev){
        if(!build.active) return;
        var t=evTile(ev);
        if(build.move){
          var mv=build.move; build.move=null;
          var bad=mv.props.some(function(m){ return !propValid(m.p); });
          if(bad){
            mv.props.forEach(function(m){ m.p.x=m.ox; m.p.y=m.oy; });
            rebuildWalk(); if(mv.pushed && undoStack.length) undoStack.pop();   // discard no-op
            if(opts.onHistoryChange) opts.onHistoryChange(historyState());
            flashTip('blocked — snapped back');
          } else { saveLayout(); applyLayout(false); }
          lastT=0; return;
        }
        if(selBox){
          var box=normRect(selBox.x1,selBox.y1,selBox.x2,selBox.y2); selBox=null;
          var got=[];
          (level.props||[]).forEach(function(p){
            if(!(p.x+p.w-1<box.x1||p.x>box.x2||p.y+p.h-1<box.y1||p.y>box.y2)) got.push(p);
          });
          selectProps(got, ev.shiftKey);
          return;
        }
        if(build.drag){
          var rg=roomGhost(); build.drag=null; build.stampRect=null;
          if(rg){
            var v=canPlaceRoom(rg, build.tool==='hall'?'corridor':(build.roomKind||'hab'));
            if(v.ok){
              pushUndo((build.tool==='hall'?'hallway ':'room ')+(rg.x2-rg.x1+1)+'×'+(rg.y2-rg.y1+1));
              addRoom(rg, build.tool==='hall'?'corridor':(build.roomKind||'hab'));
              applyLayout(true); build.flash={ok:true,at:nowMs()};
            } else { build.flash={ok:false, at:nowMs()}; flashTip(v.reason); }
          }
          return;
        }
        if(build.paintRun && build.paintRun.length && build.paintRoom){
          /* the click already laid the deck; a drag adds per-tile overrides */
          var tiles=build.paintRun.map(function(k){ var xy=k.split(','); return {x:+xy[0],y:+xy[1]}; });
          if(tiles.length){
            var rm=build.paintRoom;
            paintTiles(rm, tiles, paintSel.style);
            if(roomIsRim(rm, tiles[0].x, tiles[0].y)) rm.wallMat=paintSel.mat; else rm.floorMat=paintSel.mat;
            applyLayout(false);
          }
          build.paintRun=null; build.paintRoom=null;
        }
        if(build.reclaimRun && build.reclaimRun.length){
          pushUndo('clear '+build.reclaimRun.length+' prop(s)');
          build.reclaimRun.forEach(function(p){ var i=level.props.indexOf(p); if(i>=0) level.props.splice(i,1); });
          relabelProps(); applyLayout(false);
          build.reclaimRun=null;
        }
        lastT=0;
      });
      canvas.addEventListener('contextmenu', function(ev){
        if(!build.active) return;
        ev.preventDefault();
        if(build.drag){ build.drag=null; build.stampRect=null; return; }
        if(dupeHand){ dupeHand=null; if(opts.onBuildChange) opts.onBuildChange(buildState()); return; }
        if(build.type){ build.type=null; if(opts.onBuildChange) opts.onBuildChange(buildState()); return; }
        if(build.tool!=='select'){ armTool('select'); return; }
        setBuildMode(false);
      });
      global.addEventListener('keydown', function(ev){
        if(!build.active) return;
        if(ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
        var k=ev.key;
        if((ev.ctrlKey||ev.metaKey)&&(k==='z'||k==='Z')){ ev.preventDefault(); if(ev.shiftKey) redo(); else undo(); return; }
        if((ev.ctrlKey||ev.metaKey)&&(k==='y'||k==='Y')){ ev.preventDefault(); redo(); return; }
        if(k==='Escape'){
          if(build.drag){ build.drag=null; build.stampRect=null; }
          else if(dupeHand){ dupeHand=null; if(opts.onBuildChange) opts.onBuildChange(buildState()); }
          else if(build.type){ build.type=null; if(opts.onBuildChange) opts.onBuildChange(buildState()); }
          else if(build.tool!=='select') armTool('select');
          else if(selProps.length) clearSelection();
          else setBuildMode(false);
          return;
        }
        var tool=TOOLS.filter(function(x){ return x.key===k; })[0];
        if(tool){ armTool(tool.id); return; }
        if(k==='Delete'||k==='Backspace'){ deleteSelection(); return; }
        /* StarNet builder keys: R turns (shift = anticlockwise), M flips */
        if(k==='r'||k==='R'){ orientSelection(ev.shiftKey?-1:1); return; }
        if(k==='m'||k==='M'){ mirrorSelection(); return; }
        if(k.indexOf('Arrow')===0){ if(nudgeSelection(k, ev.shiftKey?5:1)) ev.preventDefault(); return; }
      });
    }
    /* accent preview for a character picker: returns a PNG data-URL of one
     * recolored frame (or the untouched master when accent is null). */
    function previewFrame(charId, track, dir, accent){
      var ch=charsById[charId]; if(!ch) return null;
      var t=ch.tracks[track]||ch.tracks.rot||ch.tracks.rotations; if(!t) return null;
      var fr=t[dir]||t.south||t[Object.keys(t)[0]];
      var im=imgCache[fr[0]]; if(!im) return null;
      var src=tinted(im,accent);
      var c=document.createElement('canvas');c.width=im.width;c.height=im.height;
      c.getContext('2d').drawImage(src,0,0);
      return c.toDataURL('image/png');
    }
    var vnow=performance.now();   // virtual clock for step() (hidden-tab testing)
    var ready = Promise.all([      fetch(url('roster.json')).then(function(r){ if(!r.ok) throw new Error('roster.json HTTP '+r.status); return r.json(); }),
      opts.level && typeof opts.level==='object' ? Promise.resolve(opts.level)
        : fetch(url(opts.levelUrl||'level.json')).then(function(r){ if(!r.ok) throw new Error('level.json HTTP '+r.status); return r.json(); }),
      fetch(url('props.json')).then(function(r){ if(!r.ok) throw new Error('props.json HTTP '+r.status); return r.json(); }),
      // bot -> {seat, work, app} ("type@x,y"). Optional: a missing/404 file
      // degrades to the old positional seat fallback instead of killing the scene.
      fetch(url(opts.desksUrl||'bot-desks.json')).then(function(r){ if(!r.ok) throw new Error('bot-desks.json HTTP '+r.status); return r.json(); })
        .catch(function(){ return {}; })
    ]).then(function(all){
      roster=all[0]; level=all[1]; propCatalog=all[2]; botDesks=all[3]||{};
      (roster.characters||[]).forEach(function(c){ charsById[c.id]=c; });
      Object.keys(propCatalog.props||{}).forEach(function(k){ propsById[k]=propCatalog.props[k]; });
      snapshotBase(); loadLayout();
      buildGeo();
      // Load the complete StarNet art set before exposing the scene. This is
      // deliberately blocking: it keeps furniture, desks and crew consistent.
      var needed={};
      (level.props||[]).forEach(function(p){ needed[p.t]=true; });
      return Promise.all(Object.keys(needed).map(function(t){
        var def=propsById[t]; if(!def) return null;
        return loadImage(url(def.png)).then(function(im){ if(im) propImgs[t]=im; });
      })).then(function(){
        return Promise.all(REMASTER_TEX.map(function(n){
          return loadImage(url('assets/furniture/'+n+'.png')).then(function(im){ if(im) remasterImgs[n]=im; });
        }));
      });
    }).then(function(){
      bake();
      setAgents(opts.agents||[]);
      setAssignments(opts.assignments||{});
      fitCamera(); makeStars();
      /* Paint NOW: drawBody draws an honest placeholder per crew member until that
         character's frames arrive, so the station shows in ~1s instead of waiting
         out every sprite (measured ~20s on the python dev server). */
      raf=requestAnimationFrame(frame);
      return Promise.all(bodies.map(function(b){ return loadSet(b.charId); }));
    }).then(function(){
      return { setAgents:setAgents, setAssignments:setAssignments, setAccent:setAccent, setFocusMode:setFocusMode,
               get focusMode(){return focusMode;}, debug:debug, destroy:destroy, previewFrame:previewFrame, roster:roster, level:level,
               deskFor:deskFor, openPropApp:openPropApp,
             /* BUILD MODE (station editor, ported from StarNet build.js) */
               setBuildMode:setBuildMode, armTool:armTool, selectTool:selectTool,
               buildState:buildState, placeProp:placeProp, removePropAtTile:removePropAtTile,
              rotateProp:rotateProp, mirrorProp:mirrorProp, canTurn:canTurn, propAtTile:propAtTile,
              setWorkflowPreview:setWorkflowPreview, workflowPlan:workflowPlan,
              get wfDebug(){ return {on:wfOn, pos:wfLast, caption:wfLastCap}; },
              presets:PRESETS, setPresetStamp:setPresetStamp, presetStamp:presetStamp,
              stationTemplates:STATION_TEMPLATES, applyLayoutPreset:applyLayoutPreset, templateThumb:templateThumb,
              assignCrewDesks:assignCrewDesks, deskAssignments:function(){ return bodies.map(function(b){ return {id:b.id, desk:b.desk?b.desk._id+'/'+b.desk.t:null, work:!!b.work}; }); },
              setRoomKind:setRoomKind, setHallWidth:setHallWidth,
              orientSelection:orientSelection, mirrorSelection:mirrorSelection,
              selectionDetails:selectionDetails, duplicateSelection:duplicateSelection,
              moveSelectionTo:moveSelectionTo, setPropAgent:setPropAgent,
              zoomBy:zoomBy, zoomReset:function(){ fitCamera(); return cam.scale; },
               resetLayout:resetLayout,
               undo:undo, redo:redo, historyState:historyState,
               selectionState:selectionState, clearSelection:clearSelection, deleteSelection:deleteSelection,
               setPaint:function(axis, style, mat){ if(axis) paintSel.axis=axis;
                 if(style) paintSel.style=style; if(mat) paintSel.mat=mat;
                 if(opts.onBuildChange) opts.onBuildChange(buildState()); return buildState(); },
               get tools(){ return TOOLS; }, get canUndo(){ return undoStack.length>0; },
               get floorStyles(){ return FLOOR_STYLES; },
               get floorMats(){ return Object.keys(FLOOR_PITCH); },
               get catalog(){ return propCatalog ? (propCatalog.props||{}) : {}; },
             /* diagnostics: what would THIS bot's route to its desk resolve to? */
               approachFor:function(id){
                 var b=null; bodies.forEach(function(x){ if(x.id===id) b=x; });
                 if(!b) return null;
                 var ap=approachTile(b.desk)||nearestWalkableNear(b.desk,3);
                 return {desk:b.desk, canSit:!!b.canSit, mustWork:!!b.mustWork,
                         state:b.state, tx:b.tx, ty:b.ty, ap:ap,
                         pathLen: ap?bfs(b.tx,b.ty,ap.tx,ap.ty).length:-1};
               },
             /* Deterministic fixed-step advance for headless/test environments
              * where requestAnimationFrame is paused (a hidden tab). */
               step:function(ms){
                 vnow+=(ms||16);
                 stepSocial(vnow);
                 bodies.forEach(function(b){ updateBody(b,vnow,ms||16); });
                 paint(vnow);   // render a frame even where rAF is paused (hidden tab)
               },
               get bodies(){ return bodies; }, get cam(){ return cam; },
               get geo(){ return geo; }, get botDesks(){ return botDesks; } };
    });
    return ready;
  }
  global.initOffice = initOffice;
  if(typeof module!=='undefined'&&module.exports) module.exports={initOffice:initOffice};
})(typeof window!=='undefined'?window:this);
