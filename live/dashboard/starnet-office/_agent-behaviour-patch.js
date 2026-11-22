const fs=require("fs");
const p="C:\\Users\\GideoNatrix\\jarvis-network\\starnet-office\\starnet-office.js";
let s=fs.readFileSync(p,"utf8");
function rep(a,b,label){a=a.replace(/\n/g,String.fromCharCode(13,10));const n=s.split(a).length-1;if(n!==1)throw Error(label+": expected 1 match, got "+n);s=s.replace(a,b);}
rep("    function pickTarget(b){\n",
"    /* ---------- leisure interactions (local, task-preemptible) ---------- */\n"+
"    var LEISURE_KINDS={arcade:1,juke:1,tv:1,coffee:1,bookshelf:1,couch:1,seat:1};\n"+
"    var ACTIVITY_LABELS={arcade:\"ARCADE\",juke:\"MUSIC\",tv:\"TV BREAK\",coffee:\"COFFEE\",bookshelf:\"READING\",couch:\"LOUNGE\",seat:\"REST\"};\n"+
"    function activityApproach(p){var d=propsById[p.t]||{},u=d.use||{},sides=[\"south\",\"north\",\"east\",\"west\"],tiles;if(u.approach&&u.approach!==\"auto\")sides=[u.approach];for(var i=0;i<sides.length;i++){tiles=centreOut(sideTilesOf(p,sides[i]));for(var j=0;j<tiles.length;j++)if(isWalk(tiles[j].tx,tiles[j].ty))return tiles[j];}return approachTile(p)||nearestWalkableNear(p,3);}\n"+
"    function propClaimed(p,b){return bodies.some(function(o){return o!==b&&(o.goalProp===p||o.activityProp===p);});}\n"+
"    function findLeisureProp(b){var c=(level.props||[]).filter(function(p){var d=propsById[p.t],u=d&&d.use;return !!(u&&LEISURE_KINDS[u.kind]&&p!==b.desk&&p!==b.work&&!propClaimed(p,b));});if(!c.length)return null;var start=Math.floor(rng()*c.length);for(var i=0;i<c.length;i++){var p=c[(start+i)%c.length],a=activityApproach(p);if(a&&bfs(b.tx,b.ty,a.tx,a.ty))return p;}return null;}\n"+
"    function releaseLeisure(b){b.activityProp=null;b.goalProp=null;b.activityKind=null;b.activityLabel=\"\";b.activityUntil=0;}\n"+
"    function arriveAtLeisure(b,now){var p=b.goalProp;if(!p){b.state=\"idle\";b.idleUntil=now+1200;return;}var d=propsById[p.t]||{},u=d.use||{};b.goalProp=null;b.activityProp=p;b.activityKind=u.kind;b.activityLabel=ACTIVITY_LABELS[u.kind]||String(u.kind).toUpperCase();b.path=null;b.spd=0;if(u.sit){applyPerch(b,seatSpot(p),p,now);b.working=false;b.activityUntil=b.sitUntil;}else{b.state=\"idle\";b.dir=faceToward(b,p);b.dir8=b.dir;b.faceA=DIR4_A[b.dir]!=null?DIR4_A[b.dir]:b.faceA;b._rA=b.faceA;b.working=false;b.sitting=false;b.seated=false;b.seatLift=0;b.activityUntil=now+7000+rng()*9000;b.idleUntil=b.activityUntil;}}\n"+
"    function beginLeisure(b,p,now){var d=propsById[p.t]||{},u=d.use||{},a=activityApproach(p);if(!a||propClaimed(p,b))return false;var path=bfs(b.tx,b.ty,a.tx,a.ty);if(!path)return false;b.goalProp=p;b.activityKind=u.kind;b.activityLabel=ACTIVITY_LABELS[u.kind]||String(u.kind).toUpperCase();b.path=path;b.state=path.length?\"walk\":\"idle\";b.goalDesk=null;b.idleUntil=now;if(!path.length)arriveAtLeisure(b,now);return true;}\n"+
"    function pickTarget(b){\n",
"leisure helpers");
rep("      if(b.state==='idle'){\n        if(now>=b.idleUntil){\n",
"      if(b._agentBusy&&(b.activityProp||b.goalProp)){releaseLeisure(b);b.path=null;b.goalDesk=null;if(b.desk){b.state=\"idle\";gotoSeat(b,b.desk,now);}}\n"+
"      if(b.activityProp&&now>=b.activityUntil&&b.state!==\"sit\")releaseLeisure(b);\n"+
"      if(b.state==='idle'){\n        if(now>=b.idleUntil){\n",
"idle state entry");
rep("          if(b.desk && rng()<0.97){\n            if(gotoSeat(b, b.desk, now)) return;   // stroll over and perch\n          }\n          var t=pickTarget(b); startWalk(b,t[0],t[1]);\n",
"          if(b.desk&&rng()<0.72){if(gotoSeat(b,b.desk,now))return;}\n"+
"          var leisure=findLeisureProp(b);\n"+
"          if(leisure&&rng()<0.68&&beginLeisure(b,leisure,now))return;\n"+
"          var t=pickTarget(b);startWalk(b,t[0],t[1]);\n",
"leisure scheduling");
rep("      } else if(b.state==='sit'){\n        if(now>=b.sitUntil && !b.mustWork){ b.state='idle'; b.working=false; b.idleUntil=now+250+rng()*650;   // straight back to the post\n          b.sitting=false; b.seated=false; b.seatLift=0;\n",
"      } else if(b.state==='sit'){\n        if(now>=b.sitUntil && !b.mustWork){if(b.activityProp)releaseLeisure(b);b.state='idle';b.working=false;b.idleUntil=now+250+rng()*650;\n          b.sitting=false;b.seated=false;b.seatLift=0;\n",
"sit release");
rep("          if(b.goalDesk){\n            var sp=seatSpot(b.goalDesk);\n",
"          if(b.goalProp){arriveAtLeisure(b,now);\n          } else if(b.goalDesk){\n            var sp=seatSpot(b.goalDesk);\n",
"arrival branch");
rep("        desk:null, work:null, app:null, sitUntil:0, working:false, _renderFrame:0, _pose:null\n",
"        desk:null,work:null,app:null,sitUntil:0,working:false,\n"+
"        activityProp:null,goalProp:null,activityKind:null,activityLabel:\"\",activityUntil:0,\n"+
"        _agentBusy:!!(a.busy||a.task==='pending'),_renderFrame:0,_pose:null\n",
"body fields");
rep("      g.drawImage(src,x,y,dw,dh);\n      b._drawH=dh; b._drawY=y; b._pad=pad;\n",
"      g.drawImage(src,x,y,dw,dh);\n"+
"      if(b.activityProp&&b.activityUntil>now&&b.activityLabel){g.save();g.font='7px \"Courier New\",monospace';g.textAlign=\"center\";g.textBaseline=\"middle\";var tag=b.activityLabel,tw=g.measureText(tag).width+8,ty=y-17;g.fillStyle=\"rgba(8,10,12,0.82)\";g.fillRect(b.px-tw/2,ty-5,tw,10);g.fillStyle=\"#ffd08a\";g.fillText(tag,b.px,ty);g.restore();}\n"+
"      b._drawH=dh;b._drawY=y;b._pad=pad;\n",
"activity tag");
rep("        return {id:b.id,char:b.charId,state:b.state,pose:b._pose,frame:b._renderFrame,\n"+
"                dir:b.dir,dir8:b.dir8,px:+b.px.toFixed(1),py:+b.py.toFixed(1),odo:+b.odo.toFixed(1),\n"+
"                loaded:!!loadedSets[b.charId]};\n",
"        return {id:b.id,char:b.charId,state:b.state,pose:b._pose,frame:b._renderFrame,activity:b.activityKind||null,activityProp:b.activityProp?b.activityProp.t:null,goalProp:b.goalProp?b.goalProp.t:null,mustWork:!!b.mustWork,\n"+
"                dir:b.dir,dir8:b.dir8,px:+b.px.toFixed(1),py:+b.py.toFixed(1),odo:+b.odo.toFixed(1),loaded:!!loadedSets[b.charId]};\n",
"debug details");
fs.writeFileSync(p,s,"utf8");console.log("Patched",p,"bytes",Buffer.byteLength(s));