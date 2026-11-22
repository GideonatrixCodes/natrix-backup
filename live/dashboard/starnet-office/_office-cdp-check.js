const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const port=59694;
 const ver=await (await fetch("http://127.0.0.1:"+port+"/json/version")).json();
 const bws=new WebSocket(ver.webSocketDebuggerUrl);
 await new Promise((ok,no)=>{bws.addEventListener("open",ok,{once:true});bws.addEventListener("error",no,{once:true});});
 let seq=0;const pending=new Map();
 bws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}});
 const send=(method,params={})=>{const id=++seq;return new Promise(resolve=>{pending.set(id,resolve);bws.send(JSON.stringify({id,method,params}));});};
 const created=await send("Target.createTarget",{url:"http://127.0.0.1:8768/app.html?dock=bots&agentbehaviourtest=1"});
 const targetId=created.result.targetId;await wait(1200);
 const tabs=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
 const tab=tabs.find(x=>x.id===targetId);if(!tab)throw Error("New Office test tab not found");
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((ok,no)=>{ws.addEventListener("open",ok,{once:true});ws.addEventListener("error",no,{once:true});});
 let n=0;const waits=new Map(),events=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&waits.has(m.id)){waits.get(m.id)(m);waits.delete(m.id);}else if(m.method==="Runtime.exceptionThrown"||m.method==="Log.entryAdded"){events.push(m);}});
 const call=(method,params={})=>{const id=++n;return new Promise(resolve=>{waits.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});};
 await call("Runtime.enable");await call("Log.enable");await call("Page.enable");await wait(9000);
 const expr='(()=>{const fs=[...document.querySelectorAll("iframe")].map(f=>({src:f.src,title:(()=>{try{return f.contentDocument.title}catch(e){return "cross-origin"}})(),canvases:(()=>{try{return f.contentDocument.querySelectorAll("canvas").length}catch(e){return -1}})(),globals:(()=>{try{return Object.keys(f.contentWindow).filter(k=>/office|starnet/i.test(k))}catch(e){return []}})()}));return {title:document.title,url:location.href,text:(document.body.innerText||"").slice(0,1000),canvases:document.querySelectorAll("canvas").length,iframes:fs,globals:Object.keys(window).filter(k=>/office|starnet/i.test(k)),scripts:[...document.scripts].map(x=>x.src).filter(Boolean)};})()';
 const result=await call("Runtime.evaluate",{expression:expr,returnByValue:true,awaitPromise:true});
 console.log("PAGE",JSON.stringify(result.result&&result.result.result&&result.result.result.value));
 console.log("EVENTS",JSON.stringify(events.map(x=>x.params&&x.params.exceptionDetails?{exception:x.params.exceptionDetails.text,description:x.params.exceptionDetails.exception&&x.params.exceptionDetails.exception.description}:{entry:x.params.entry&&x.params.entry.text,level:x.params.entry&&x.params.entry.level})));
 await call("Page.close");bws.close();ws.close();
}
main().catch(e=>{console.error("CDP_TEST_ERROR",e.stack||e);process.exitCode=1;});