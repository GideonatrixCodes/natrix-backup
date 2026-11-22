const puppeteer = require("C:\\Users\\GideoNatrix\\AppData\\Local\\npm-cache\\_npx\\4b4c857f6efdfb61\\node_modules\\puppeteer");
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("http://127.0.0.1:8768/starnet-office/test.html", { waitUntil: "networkidle2", timeout: 20000 });
    await page.waitForFunction(() => typeof office !== "undefined" && office && office.debug().length === 7, { timeout: 15000 });
    const result = await page.evaluate(() => {
      const o = office, walk = Object.keys(o.geo.walk).map(k => k.split(",").map(Number));
      let pair = null;
      for (let i = 0; i < walk.length && !pair; i++) {
        for (let j = i + 1; j < walk.length; j++) {
          const d = Math.abs(walk[i][0] - walk[j][0]) + Math.abs(walk[i][1] - walk[j][1]);
          if (d > 0 && d <= 5) { pair = [walk[i], walk[j]]; break; }
        }
      }
      if (!pair) throw new Error("No nearby walkable test tiles found");
      const a = o.bodies[0], b = o.bodies[1], ox = o.geo.ox, oy = o.geo.oy;
      [a,b].forEach((x,i) => {
        const t = pair[i]; x.tx=t[0]; x.ty=t[1]; x.px=(t[0]+0.5)*12+ox; x.py=(t[1]+0.5)*12+oy;
        x.state="idle"; x.path=null; x.goalDesk=null; x.goalProp=null; x.activityProp=null;
        x.mustWork=false; x._agentBusy=false; x.working=false; x.sitting=false; x.idleUntil=Number.MAX_SAFE_INTEGER;
      });
      let started = false, participants = null;
      for (let i=0; i<40; i++) {
        o.step(25000);
        const d=o.debug(), social=d.filter(x=>x.socialPartner);
        if (social.length===2 && social[0].socialPartner===social[1].id && social[1].socialPartner===social[0].id) {
          started=true; participants=social.map(x=>x.id); break;
        }
      }
      if (!started) throw new Error("Social encounter did not start in 40 deterministic test windows");
      a._agentBusy=true;
      o.step(16);
      const cleared=o.debug().filter(x=>x.socialPartner).length===0;
      return {started,participants,taskPreemptionCleared:cleared,agents:o.debug().length};
    });
    console.log(JSON.stringify({ ...result, pageErrors: errors }, null, 2));
    if (errors.length || !result.started || !result.taskPreemptionCleared) process.exitCode=1;
  } finally { await browser.close(); }
})().catch(e => { console.error(e.stack || e); process.exitCode=1; });