const fs=require('fs');
const p="C:\\Users\\GideoNatrix\\jarvis-network\\starnet-office\\starnet-office.js";
let s=fs.readFileSync(p,'utf8');
function rep(oldText,newText,label){
 const n=s.split(oldText).length-1;
 if(n!==1) throw new Error(label+': expected one match, got '+n);
 s=s.replace(oldText,newText);
}
rep('    function pickTarget(b){\n',
'    /* ---------- leisure interactions (local, task-preemptible) ---------- */\n'+
'    var LEISURE_KINDS={arcade:1,juke:1,tv:1,coffee:1,bookshelf:1,couch:1,seat:1};\n'+
'    var ACTIVITY_LABELS={arcade:"ARCADE",juke:"MUSIC",tv:"TV BREAK",coffee:"COFFEE",bookshelf:"READING",couch:"LOUNGE",seat:"REST"};\n'+
'    function activityApproach(p){\n'+
'      var d=propsById[p.t]||{}, u=d.use||{}, sides=["south","north","east","west"], i, tiles;\n'+
'      if(u.approach && u.approach!=="auto") sides=[u.approach];\n'+
'      for(i=0;i<sides.length;i++){ tiles=centreOut(sideTilesOf(p,sides[i])); for(var j=0;j<tiles.length;j++) if(isWalk(tiles[j].tx,tiles[j].ty)) return tiles[j]; }\n'+
'      return approachTile(p)||nearestWalkableNear(p,3);\n'+
'    }\n'+
'    function propClaimed(p,body){ return bodies.some(function(o){ return o!==body && (o.goalProp===p || o.activityProp===p); }); }\n'+
'    function findLeisureProp(b){\n'+
'      var c=(level.props||[]).filter(function(p){ var d=propsById[p.t],u=d&&d.use; return !!(u&&LEISURE_KINDS[u.kind]&&p!==b.desk&&p!==b.work&&!propClaimed(p,b)); });\n'+
'      if(!c.length) return null; var start=Math.floor(rng()*c.length);\n'+
'      for(var i=0;i<c.length;i++){ var p=c[(start+i)%c.length],a=activityApproach(p); if(a&&bfs(b.tx,b.ty,a.tx,a.ty)) return p; }\n'+
'      return null;\n'+
'    }\n'+
'    function releaseLeisure(b){ b.activityProp=null;b.goalProp=null;b.activityKind=null;b.activityLabel="";b.activityUntil=0; }\n'+
'    function arriveAtLeisure(b,now){\n'+
'      var p=b.goalProp; if(!p){b.state="idle";b.idleUntil=now+1200;return;}\n'+
'      var d=propsById[p.t]||{},u=d.use||{}; b.goalProp=null;b.activityProp=p;b.activityKind=u.kind;b.activityLabel=ACTIVITY_LABELS[u.kind]||String(u.kind).toUpperCase();b.path=null;b.spd=0;\n'+
'      if(u.sit){ applyPerch(b,seatSpot(p),p,now);b.activityUntil=b.sitUntil; }\n'+
'      else { b.state="idle";b.dir=faceToward(b,p);b.dir8=b.dir;b.faceA=DIR4_A[b.dir]!=null?DIR4_A[b.dir]:b.faceA;b._rA=b.faceA;b.working=false;b.sitting=false;b.seated=false;b.seatLift=0;b.activityUntil=now+7000+rng()*9000;b.idleUntil=b.activityUntil; }\n'+
'    }\n'+
'    function beginLeisure(b,p,now){\n'+
'      var d=propsById[p.t]||{},u=d.use||{},a=activityApproach(p);if(!a||propClaimed(p,b))return false;\n'+
'      var path=bfs(b.tx,b.ty,a.tx,a.ty);if(!path)return false;\n'+
'      b.goalProp=p;b.activityKind=u.kind;b.activityLabel=ACTIVITY_LABELS[u.kind]||String(u.kind).toUpperCase();b.path=path;b.state=path.length?"walk":"idle";b.goalDesk=null;b.idleUntil=now;\n'+
'      if(!path.length)arriveAtLeisure(b,now);return true;\n'+
'    }\n'+
'    function pickTarget(b){\n',
'leisure helpers');
rep('      if(b.state===\\'idle\\'){\n        if(now>=b.idleUntil){\n',
'      if(b._agentBusy && (b.activityProp||b.goalProp)){ releaseLeisure(b);b.path=null;b.goalDesk=null;if(b.desk){b.state="idle";gotoSeat(b,b.desk,now);} }\n'+
'      if(b.activityProp && now>=b.activityUntil && b.state!=="sit") releaseLeisure(b);\n'+
'      if(b.state===\\'idle\\'){\n        if(now>=b.idleUntil){\n',
'update idle header');
rep('          if(b.desk && rng()<0.97){\n            if(gotoSeat(b, b.desk, now)) return;   // stroll over and perch\n          }\n          var t=pickTarget(b); startWalk(b,t[0],t[1]);\n',
'          if(b.desk && rng()<0.72){ if(gotoSeat(b,b.desk,now)) return; }\n'+
'          var leisure=findLeisureProp(b);\n'+
'          if(leisure && rng()<0.68 && beginLeisure(b,leisure,now)) return;\n'+
'          var t=pickTarget(b); startWalk(b,t[0],t[1]);\n',
'leisure selection');
rep('      } else if(b.state===\\'sit\\'){\n        if(now>=b.sitUntil && !b.mustWork){ b.state=\\'idle\\'; b.working=false; b.idleUntil=now+250+rng()*650;   // straight back to the post\n          b.sitting=false; b.seated=false; b.seatLift=0;\n',
'      } else if(b.state===\\'sit\\'){\n        if(now>=b.sitUntil && !b.mustWork){ if(b.activityProp) releaseLeisure(b); b.state=\\'idle\\'; b.working=false; b.idleUntil=now+250+rng()*650;\n          b.sitting=false; b.seated=false; b.seatLift=0;\n',
'sit activity release');
rep('          if(b.goalDesk){\n            var sp=seatSpot(b.goalDesk);\n',
'          if(b.goalProp){ arriveAtLeisure(b,now);\n          } else if(b.goalDesk){\n            var sp=seatSpot(b.goalDesk);\n',
'arrival dispatch');
rep('        desk:null, work:null, app:null, sitUntil:0, working:false, _renderFrame:0, _pose:null\n',
'        desk:null, work:null, app:null, sitUntil:0, working:false,\n'+
'        activityProp:null,goalProp:null,activityKind:null,activityLabel:"",activityUntil:0,\n'+
'        _agentBusy:!!(a.busy||a.task==="pending"),_renderFrame:0,_pose:null\n',
'body activity fields');
rep('      g.drawImage(src,x,y,dw,dh);\n      b._drawH=dh; b._drawY=y; b._pad=pad;\n',
'      g.drawImage(src,x,y,dw,dh);\n'+
'      if(b.activityProp && b.activityUntil>now && b.activityLabel){ g.save();g.font=\\'7px "Courier New",monospace\\';g.textAlign="center";g.textBaseline="middle";var tag=b.activityLabel,tw=g.measureText(tag).width+8,ty=y-17;g.fillStyle="rgba(8,10,12,0.82)";g.fillRect(b.px-tw/2,ty-5,tw,10);g.fillStyle="#ffd08a";g.fillText(tag,b.px,ty);g.restore(); }\n'+
'      b._drawH=dh; b._drawY=y; b._pad=pad;\n',
'activity tag');
rep('        if(old && !dirty){\n'+
'          /* Rebuilds happen every status poll: carry the OLD body\\'s reality\\n           * forward so nobody teleports back to spawn and re-walks. */\n'+
'          nb.px=old.px; nb.py=old.py; nb.tx=old.tx; nb.ty=old.ty;\n'+
'          nb.dir=old.dir; nb.dir8=old.dir8; nb.faceA=old.faceA; nb._rA=old._rA;\n'+
'          if(old.path&&old.path.length){\n'+
'            nb.state=\\'walk\\';\n'+
'            var ap=approachTile(nb.goalDesk||old.goalDesk)||nearestWalkableNear(old.goalDesk||nb.desk,3);\n'+
'            nb.goalDesk=old.goalDesk||nb.goalDesk;\n'+
'            var p=ap?bfs(nb.tx,nb.ty,ap.tx,ap.ty):null;\n'+
'            nb.path=(p&&p.length)?p:null;\n'+
'            if(!nb.path) nb.state=\\'idle\\';\n'+
'          } else if(old.state===\\'sit\\' && (a.busy||a.task===\\'pending\\')){\n'+
'            nb.state=\\'sit\\'; nb.working=old.working; nb.mustWork=old.mustWork;\n'+
'            nb.sitUntil=old.sitUntil; nb.goalDesk=null; nb.atPost=false;\n'+
'            nb.workSince=old.workSince||null;\n'+
'          } else if(old.atPost && (a.busy||a.task===\\'pending\\')){\n'+
'            nb.state=\\'idle\\'; nb.working=!!a.busy; nb.mustWork=true; nb.atPost=true;\n'+
'            nb.idleUntil=Number.MAX_SAFE_INTEGER; nb.goalDesk=null;\n'+
'            nb.workSince=old.workSince||null;\n'+
'          }\n'+
'        }\n',
'        if(old && !dirty){\n'+
'          /* Preserve current position, but a newly active Hermes task always pre-empts leisure. */\n'+
'          nb.px=old.px;nb.py=old.py;nb.tx=old.tx;nb.ty=old.ty;nb.dir=old.dir;nb.dir8=old.dir8;nb.faceA=old.faceA;nb._rA=old._rA;\n'+
'          if(nb.mustWork){\n'+
'            nb.activityProp=null;nb.goalProp=null;nb.activityKind=null;nb.activityLabel="";nb.activityUntil=0;\n'+
'            if(old.mustWork && old.state==="sit"){nb.state="sit";nb.working=!!a.busy;nb.mustWork=true;nb.sitUntil=Number.MAX_SAFE_INTEGER;nb.goalDesk=null;nb.atPost=false;nb.sitting=true;nb.seated=old.seated;nb.seatLift=old.seatLift||0;nb.workSince=old.workSince||performance.now();}\n'+
'            else if(old.mustWork && old.atPost){nb.state="idle";nb.working=!!a.busy;nb.mustWork=true;nb.atPost=true;nb.idleUntil=Number.MAX_SAFE_INTEGER;nb.goalDesk=null;nb.workSince=old.workSince||null;}\n'+
'            else if(nb.desk){nb.state="idle";nb.path=null;nb.goalDesk=null;gotoSeat(nb,nb.desk,performance.now());if(nb.state==="sit"){nb.mustWork=true;nb.sitUntil=Number.MAX_SAFE_INTEGER;nb.workSince=performance.now();}}\n'+
'          } else if(old.activityProp && old.activityUntil>performance.now()){\n'+
'            nb.activityProp=old.activityProp;nb.activityKind=old.activityKind;nb.activityLabel=old.activityLabel;nb.activityUntil=old.activityUntil;nb.goalProp=null;nb.goalDesk=null;\n'+
'            if(old.state==="sit"){nb.state="sit";nb.sitting=true;nb.seated=old.seated;nb.seatLift=old.seatLift||0;nb.working=false;nb.mustWork=false;nb.sitUntil=old.sitUntil;}\n'+
'            else {nb.state="idle";nb.working=false;nb.sitting=false;nb.seated=false;nb.idleUntil=old.activityUntil;}\n'+
'          } else if(old.goalProp){\n'+
'            nb.goalProp=old.goalProp;nb.activityKind=old.activityKind;nb.activityLabel=old.activityLabel;var lap=activityApproach(old.goalProp),lp=lap?bfs(nb.tx,nb.ty,lap.tx,lap.ty):null;nb.path=lp||null;nb.state=lp&&lp.length?"walk":"idle";if(!nb.path){nb.goalProp=null;nb.idleUntil=performance.now()+800;}\n'+
'          } else if(old.path&&old.path.length){\n'+
'            nb.state="walk";var ap=approachTile(nb.goalDesk||old.goalDesk)||nearestWalkableNear(old.goalDesk||nb.desk,3);nb.goalDesk=old.goalDesk||nb.goalDesk;var p=ap?bfs(nb.tx,nb.ty,ap.tx,ap.ty):null;nb.path=(p&&p.length)?p:null;if(!nb.path)nb.state="idle";\n'+
'          } else if(old.mustWork && old.state==="sit" && !nb.mustWork){\n'+
'            var exitTile=approachTile(old.desk||nb.desk);if(exitTile){nb.tx=exitTile.tx;nb.ty=exitTile.ty;nb.px=(exitTile.tx+0.5)*TILE+geo.ox;nb.py=(exitTile.ty+0.5)*TILE+geo.oy;}nb.state="idle";nb.path=null;nb.mustWork=false;nb.working=false;nb.sitting=false;nb.seated=false;nb.seatLift=0;nb.idleUntil=performance.now()+500;\n'+
'          }\n'+
'        }\n',
'poll state preservation');
rep('        return {id:b.id,char:b.charId,state:b.state,pose:b._pose,frame:b._renderFrame,\n'+
'                dir:b.dir,dir8:b.dir8,px:+b.px.toFixed(1),py:+b.py.toFixed(1),odo:+b.odo.toFixed(1),\n'+
'                loaded:!!loadedSets[b.charId]};\n',
'        return {id:b.id,char:b.charId,state:b.state,pose:b._pose,frame:b._renderFrame,activity:b.activityKind||null,activityProp:b.activityProp?b.activityProp.t:null,goalProp:b.goalProp?b.goalProp.t:null,mustWork:!!b.mustWork,\n'+
'                dir:b.dir,dir8:b.dir8,px:+b.px.toFixed(1),py:+b.py.toFixed(1),odo:+b.odo.toFixed(1),loaded:!!loadedSets[b.charId]};\n',
'debug details');
fs.writeFileSync(p,s,'utf8');
console.log('Patched',p,'bytes',Buffer.byteLength(s));