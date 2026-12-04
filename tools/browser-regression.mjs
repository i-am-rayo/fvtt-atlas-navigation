/** CI-only browser driver. No runtime dependencies and no virtual-time assumptions. */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, extname, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";

const browser=process.argv[2];
if(!browser)throw Error("Supply a Chromium-compatible browser executable.");
const root=process.cwd(), profile=await mkdtemp(resolve(tmpdir(),"atlas-browser-"));
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",
  ".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2",".woff":"font/woff"};
const server=createServer(async(req,res)=>{
  try{
    const path=resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
    if(!path.startsWith(root+sep)||(await stat(path)).isFile()!==true){res.writeHead(404).end();return;}
    res.writeHead(200,{"Content-Type":mime[extname(path)]??"application/octet-stream"});
    res.end(await readFile(path));
  }catch{res.writeHead(404).end();}
});
let child, socket;
let stderr="",last="not started";
const errors=[];
try{
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/tests/browser/transport-dialog.html";
  child=spawn(browser,["--headless","--disable-gpu","--no-sandbox","--disable-dev-shm-usage",
    "--disable-background-networking","--disable-features=MediaRouter","--password-store=basic","--no-first-run","--remote-debugging-port=0","--remote-debugging-address=127.0.0.1",
    "--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","pipe"]});
  child.stderr.on("data",chunk=>{stderr=(stderr+chunk).slice(-5000);});
  let spawnError;child.on("error",error=>{spawnError=error;});
  let port;
  for(let i=0;i<100&&!port;i++){
    if(spawnError)throw spawnError;
    if(child.exitCode!==null)throw Error("Browser exited before starting.");
    try{port=Number((await readFile(resolve(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]);}catch{}
    if(!port)await delay(100);
  }
  if(!port)throw Error("Browser debugging endpoint did not start.");
  const targets=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  const target=targets.find(item=>item.type==="page");
  if(!target)throw Error("Browser did not create a page.");
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await Promise.race([once(socket,"open"),delay(5000).then(()=>{throw Error("Browser socket timed out.");})]);
  const pending=new Map();let sequence=0;
  socket.addEventListener("message",event=>{
    const message=JSON.parse(event.data);
    if(message.id){const done=pending.get(message.id);if(done){pending.delete(message.id);
      message.error?done.reject(Error(message.error.message)):done.resolve(message.result);}}
    else if(message.method==="Runtime.exceptionThrown")errors.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);
    else if(message.method==="Log.entryAdded"&&message.params.entry.level==="error")errors.push(message.params.entry.text);
  });
  const command=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));
    const timer=setTimeout(()=>{if(pending.delete(id))reject(Error("Timed out: "+method));},5000);
    timer.unref();
  });
  await command("Runtime.enable");await command("Log.enable");await command("Page.enable");
  const nav=await command("Page.navigate",{url});
  if(nav.errorText)throw Error(nav.errorText);
  const deadline=Date.now()+30000;
  while(Date.now()<deadline){
    try{
      const state=await command("Runtime.evaluate",{expression:"document.querySelector('#result')?.textContent",returnByValue:true});
      last=state.result?.value??last;
    }catch(error){if(!/context|navigation/i.test(error.message))throw error;}
    if(last==="PASS: Atlas transport dialog browser regression"){console.log(last);break;}
    if(last.startsWith("FAIL:"))throw Error(last);
    await delay(100);
  }
  if(last!=="PASS: Atlas transport dialog browser regression")throw Error("Browser regression did not complete: "+last);
  await command("Emulation.setDeviceMetricsOverride",{width:1922,height:720,deviceScaleFactor:1,mobile:false});
  await command("Page.navigate",{url:url.replace("transport-dialog.html","appearance-layout.html")});
  const appearanceDeadline=Date.now()+15000;
  let appearanceResult="";
  while(Date.now()<appearanceDeadline){
    const state=await command("Runtime.evaluate",{expression:"document.querySelector('#result')?.textContent",returnByValue:true});
    appearanceResult=state.result?.value??"";
    if(appearanceResult.startsWith("FAIL:"))throw Error(appearanceResult);
    if(appearanceResult==="PASS: Atlas appearance layout browser regression")break;
    await delay(100);
  }
  if(appearanceResult!=="PASS: Atlas appearance layout browser regression")throw Error("Appearance layout did not complete.");
  const {mkdir,writeFile}=await import("node:fs/promises");
  const output=resolve(process.env.ATLAS_SCREENSHOT_DIR??"artifacts/appearance");
  await mkdir(output,{recursive:true});
  for(const state of ["open","collapsed"]){
    if(state==="collapsed"){
      const result=await command("Runtime.evaluate",{expression:"collapseAppearanceFixture()"});
      if(result.exceptionDetails)throw Error("Collapsed appearance geometry failed.");
    }
    const selectors=["territory","map-marker","road"];
    for(const [index,name] of selectors.entries()){
      const capture=await command("Page.captureScreenshot",{format:"png",
        clip:{x:index*646,y:0,width:630,height:720,scale:1}});
      await writeFile(resolve(output,name+"-"+state+".png"),Buffer.from(capture.data,"base64"));
    }
  }
  console.log(appearanceResult);

}catch(error){
  console.error(error.message);
  if(errors.length)console.error("Browser diagnostics:\n"+errors.slice(-20).join("\n"));
  if(stderr)console.error("Browser stderr:\n"+stderr);
  process.exitCode=1;
}finally{
  socket?.close();
  if(child&&child.exitCode===null){child.kill();await Promise.race([once(child,"exit"),delay(2000)]);}
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}
