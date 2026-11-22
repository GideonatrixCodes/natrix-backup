const puppeteer=require("C:\\Users\\GideoNatrix\\AppData\\Local\\npm-cache\\_npx\\4b4c857f6efdfb61\\node_modules\\puppeteer");
(async()=>{const browser=await puppeteer.launch({headless:true,args:["--no-sandbox"]});try{const page=await browser.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));await page.goto("http://127.0.0.1:8768/starnet-office/test.html",{waitUntil:"networkidle2",timeout:20000});await page.waitForFunction(()=>typeof office!=="undefined"&&office&&office.debug().length===7,{timeout:15000});const result=await page.evaluate(async()=>{
 const o=office,ds=o.debug(),ids=ds.map(x=>x.id),traits=ds.map(x=>x.traits),archetypes=new Set(ds.map(x=>x.personality));
 const stable=JSON.stringify(ds.map(x=>[x.id,x.personality,x.traits]))===JSON.stringify(o.debug().map(x=>[x.id,x.personality,x.traits]));
 const b=o.bodies[0],props=o.level.props,catalog=o.catalog;
 const target=props.find(p=>{const u=(catalog[p.t]||{}).use;return u&&["arcade","juke","tv","coffee","bookshelf","couch","seat"].includes(u.kind)&&p!==b.desk&&p!==b.work;});
 if(!target)throw new Error("No curiosity-capable leisure prop in test layout");
 const keys=Object.keys(o.geo.walk),xy=keys.map(k=>k.split(",").map(Number)).sort((a,c)=>Math.abs(a[0]-target.x)+Math.abs(a[1]-target.y)-Math.abs(c[0]-target.x)-Math.abs(c[1]-target.y));
 const start=xy[0];b.tx=start[0];b.ty=start[1];b.px=(start[0]+.5)*12+o.geo.ox;b.py=(start[1]+.5)*12+o.geo.oy;b.desk=null;b.work=null;b.mustWork=false;b._agentBusy=false;b.state="idle";b.path=null;b.goalProp=null;b.activityProp=null;b.socialPartner=null;b.personality.curiosity=1;b.idleUntil=0;
 o.bodies.slice(1).forEach(x=>{x._agentBusy=true;x.mustWork=true;x.socialPartner=null;});
 let started=false,arrived=false,label=null;
 for(let i=0;i<220;i++){o.step(100);if(b.goalProp){started=true;}if(b.activityProp){arrived=true;label=b.activityLabel;break;}}
 const count=b.curiosityCount,visited=Object.keys(b.visitedProps).length,profile=b.personality;
 if(!started)throw new Error("Agent did not select a curiosity target");
 if(!arrived)throw new Error("Agent did not arrive at curiosity target within 22 seconds");
 const roster=o.bodies.map(x=>({id:x.id,name:x.name,accent:x.accent,busy:false}));
 o.setAgents(roster);
 const after=o.debug()[0];
 return {agents:ds.length,started,uniqueArchetypes:archetypes.size,traitsStable:stable,archetypes:ds.map(x=>({id:x.id,type:x.personality,traits:x.traits})),curiosityTarget:target.t,arrived,label,curiosityCount:count,visitedProps:visited,refreshPreservedProfile:JSON.stringify(profile)===JSON.stringify(o.bodies[0].personality),refreshPreservedMemory:after.curiosityCount===count&&Object.keys(o.bodies[0].visitedProps).length===visited};
 });
 console.log(JSON.stringify({...result,pageErrors:errors},null,2));if(errors.length||!result.started||!result.arrived||!result.refreshPreservedProfile||!result.refreshPreservedMemory)process.exitCode=1;
 }finally{await browser.close();}})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});