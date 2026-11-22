const fs=require("fs"),p="C:\\Users\\GideoNatrix\\jarvis-network\\starnet-office\\starnet-office.js";let s=fs.readFileSync(p,"utf8").replace(/\r\n/g,"\n");
function rep(a,b){const n=s.split(a).length-1;if(n!==1)throw Error("poll branch expected 1 match, got "+n);s=s.replace(a,b);}
rep(
"          if(old.path&&old.path.length){\n"+
"            nb.state='walk';\n"+
"            var ap=approachTile(nb.goalDesk||old.goalDesk)||nearestWalkableNear(old.goalDesk||nb.desk,3);\n"+
"            nb.goalDesk=old.goalDesk||nb.goalDesk;\n"+
"            var p=ap?bfs(nb.tx,nb.ty,ap.tx,ap.ty):null;\n"+
"            nb.path=(p&&p.length)?p:null;\n"+
"            if(!nb.path) nb.state='idle';\n"+
"          } else if(old.state==='sit' && (a.busy||a.task==='pending')){\n"+
"            nb.state='sit'; nb.working=old.working; nb.mustWork=old.mustWork;\n"+
"            nb.sitUntil=old.sitUntil; nb.goalDesk=null; nb.atPost=false;\n"+
"            nb.workSince=old.workSince||null;\n"+
"          } else if(old.atPost && (a.busy||a.task==='pending')){\n"+
"            nb.state='idle'; nb.working=!!a.busy; nb.mustWork=true; nb.atPost=true;\n"+
"            nb.idleUntil=Number.MAX_SAFE_INTEGER; nb.goalDesk=null;\n"+
"            nb.workSince=old.workSince||null;\n"+
"          }\n",
"          if(nb.mustWork && !old.mustWork){\n"+
"            /* New Hermes work interrupts leisure and routes from the CURRENT tile. */\n"+
"            releaseLeisure(nb);nb.path=null;nb.goalDesk=null;nb.state='idle';\n"+
"            if(nb.desk){gotoSeat(nb,nb.desk,performance.now());if(nb.state==='sit'){nb.mustWork=true;nb.sitUntil=Number.MAX_SAFE_INTEGER;nb.workSince=performance.now();}}\n"+
"          } else if(!nb.mustWork && old.mustWork){\n"+
"            /* Task completion releases the workstation perch. */\n"+
"            if(old.state==='sit'){var exitTile=approachTile(old.desk||nb.desk);if(exitTile){nb.tx=exitTile.tx;nb.ty=exitTile.ty;nb.px=(exitTile.tx+0.5)*TILE+geo.ox;nb.py=(exitTile.ty+0.5)*TILE+geo.oy;}}\n"+
"            nb.path=null;nb.goalDesk=null;nb.mustWork=false;nb.working=false;nb.sitting=false;nb.seated=false;nb.seatLift=0;nb.state='idle';nb.idleUntil=performance.now()+500;\n"+
"          } else if(old.goalProp && old.path && old.path.length){\n"+
"            nb.goalProp=old.goalProp;nb.activityKind=old.activityKind;nb.activityLabel=old.activityLabel;\n"+
"            var leisureTile=activityApproach(old.goalProp),leisurePath=leisureTile?bfs(nb.tx,nb.ty,leisureTile.tx,leisureTile.ty):null;\n"+
"            nb.path=leisurePath&&leisurePath.length?leisurePath:null;nb.state=nb.path?'walk':'idle';\n"+
"            if(!nb.path){nb.goalProp=null;nb.idleUntil=performance.now()+800;}\n"+
"          } else if(old.activityProp && old.activityUntil>performance.now()){\n"+
"            nb.activityProp=old.activityProp;nb.activityKind=old.activityKind;nb.activityLabel=old.activityLabel;nb.activityUntil=old.activityUntil;\n"+
"            nb.goalProp=null;nb.goalDesk=null;nb.path=null;nb.state=old.state;nb.working=false;nb.mustWork=false;\n"+
"            nb.sitting=!!old.sitting;nb.seated=!!old.seated;nb.seatLift=old.seatLift||0;nb.sitUntil=old.sitUntil;nb.idleUntil=old.activityUntil;\n"+
"          } else if(old.path&&old.path.length){\n"+
"            nb.state='walk';var ap=approachTile(nb.goalDesk||old.goalDesk)||nearestWalkableNear(old.goalDesk||nb.desk,3);nb.goalDesk=old.goalDesk||nb.goalDesk;var p=ap?bfs(nb.tx,nb.ty,ap.tx,ap.ty):null;nb.path=(p&&p.length)?p:null;if(!nb.path)nb.state='idle';\n"+
"          } else if(old.state==='sit' && (a.busy||a.task==='pending')){\n"+
"            nb.state='sit';nb.working=old.working;nb.mustWork=old.mustWork;nb.sitUntil=old.sitUntil;nb.goalDesk=null;nb.atPost=false;nb.workSince=old.workSince||null;\n"+
"          } else if(old.atPost && (a.busy||a.task==='pending')){\n"+
"            nb.state='idle';nb.working=!!a.busy;nb.mustWork=true;nb.atPost=true;nb.idleUntil=Number.MAX_SAFE_INTEGER;nb.goalDesk=null;nb.workSince=old.workSince||null;\n"+
"          }\n");
fs.writeFileSync(p,s,"utf8");console.log("Added task pre-emption and polling continuity.");
