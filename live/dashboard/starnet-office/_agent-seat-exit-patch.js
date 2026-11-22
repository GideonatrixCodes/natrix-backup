const fs=require("fs"),p="C:\\Users\\GideoNatrix\\jarvis-network\\starnet-office\\starnet-office.js";let s=fs.readFileSync(p,"utf8").replace(/\r\n/g,"\n");
const a="        if(now>=b.sitUntil && !b.mustWork){if(b.activityProp)releaseLeisure(b);b.state='idle';b.working=false;b.idleUntil=now+250+rng()*650;\n"+
"          b.sitting=false;b.seated=false;b.seatLift=0;\n"+
"          // stand up on the WALKABLE approach tile, never inside the chair\n"+
"          var ap=approachTile(b.desk);\n"+
"          var ax=ap?ap.tx:b.desk.x+Math.floor(b.desk.w/2), ay=ap?ap.ty:b.desk.y+b.desk.h;\n"+
"          b.tx=ax; b.ty=ay; b.px=(ax+0.5)*TILE+geo.ox; b.py=(ay+0.5)*TILE+geo.oy; b.dir='south';\n";
const b="        if(now>=b.sitUntil && !b.mustWork){var leavingProp=b.activityProp||b.desk;if(b.activityProp)releaseLeisure(b);b.state='idle';b.working=false;b.idleUntil=now+250+rng()*650;\n"+
"          b.sitting=false;b.seated=false;b.seatLift=0;\n"+
"          // Leave the actual seat used (leisure chair OR assigned workstation).\n"+
"          var ap=leavingProp?approachTile(leavingProp):null;\n"+
"          var ax=ap?ap.tx:(leavingProp?leavingProp.x+Math.floor(leavingProp.w/2):b.tx), ay=ap?ap.ty:(leavingProp?leavingProp.y+leavingProp.h:b.ty);\n"+
"          b.tx=ax;b.ty=ay;b.px=(ax+0.5)*TILE+geo.ox;b.py=(ay+0.5)*TILE+geo.oy;b.dir='south';\n";
if(s.split(a).length-1!==1)throw Error("seat-exit block mismatch after newline normalization");
s=s.replace(a,b);fs.writeFileSync(p,s,"utf8");console.log("Leisure sit exit now returns to the used prop's walkable approach.");
