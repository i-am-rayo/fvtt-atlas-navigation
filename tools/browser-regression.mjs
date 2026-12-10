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
let child;
let stderr="",last="not started";
const errors=[];
try{
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/tests/browser/transport-dialog.html";
  const env={...process.env};delete env.DBUS_SESSION_BUS_ADDRESS;
  child=spawn(browser,["--headless","--disable-gpu","--no-sandbox","--disable-dev-shm-usage",
    "--disable-background-networking","--disable-features=MediaRouter","--password-store=basic","--no-first-run",
    "--remote-debugging-pipe","--user-data-dir="+profile,"about:blank"],
    {stdio:["ignore","ignore","pipe","pipe","pipe"],env});
  child.stderr.on("data",chunk=>{stderr=(stderr+chunk).slice(-5000);});
  const pending=new Map();let sequence=0,sessionId,buffer="";
  const rejectPending=error=>{
    for(const entry of pending.values()){clearTimeout(entry.timer);entry.reject(error);}
    pending.clear();
  };
  child.on("error",rejectPending);
  child.on("exit",()=>rejectPending(Error("Chromium exited.")));
  child.stdio[3].on("error",rejectPending);
  child.stdio[4].setEncoding("utf8");
  child.stdio[4].on("data",chunk=>{
    buffer+=chunk;
    for(let i=buffer.indexOf("\0");i>=0;i=buffer.indexOf("\0")){
      const message=JSON.parse(buffer.slice(0,i));buffer=buffer.slice(i+1);
      if(message.id){
        const done=pending.get(message.id);
        if(done){pending.delete(message.id);clearTimeout(done.timer);
          message.error?done.reject(Error(message.error.message)):done.resolve(message.result);}
      }else if(message.method==="Runtime.exceptionThrown")
        errors.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);
      else if(message.method==="Log.entryAdded"&&message.params.entry.level==="error")
        errors.push(message.params.entry.text);
    }
  });
  const command=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;
    const timer=setTimeout(()=>{if(pending.delete(id))reject(Error("Timed out: "+method));},15000);
    timer.unref();pending.set(id,{resolve,reject,timer});
    child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+"\0");
  });
  const targets=await command("Target.getTargets");
  const target=targets.targetInfos.find(item=>item.type==="page");
  if(!target)throw Error("Chromium did not create a page.");
  ({sessionId}=await command("Target.attachToTarget",{targetId:target.targetId,flatten:true}));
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
  const metrics=await command("Runtime.evaluate",{
    expression:"JSON.stringify({costGrids:globalThis.measuredAtlasCostGrids,primary:globalThis.measuredAtlasPrimaryButtons})",
    returnByValue:true});
  if(metrics.exceptionDetails||!metrics.result?.value)throw Error("Missing Handoff 23 measured browser geometry.");
  console.log("H23 rendered geometry and computed colours:",metrics.result.value);
  const {mkdir,writeFile}=await import("node:fs/promises");
  const output=resolve(process.env.ATLAS_SCREENSHOT_DIR??"artifacts/appearance");
  await mkdir(output,{recursive:true});
  const comparison=await command("Page.captureScreenshot",{format:"png",
    clip:{x:0,y:0,width:1276,height:720,scale:1}});
  await writeFile(resolve(output,"include-in-banner-comparison.png"),Buffer.from(comparison.data,"base64"));
  for(const state of ["open","collapsed","menu"]){
    if(state==="collapsed"){
      const result=await command("Runtime.evaluate",{expression:"collapseAppearanceFixture()"});
      if(result.exceptionDetails)throw Error("Collapsed appearance geometry failed.");
    }
    const selectors=["territory","map-marker","road"];
    for(const [index,name] of selectors.entries()){
      if(state==="menu"){
        const opened=await command("Runtime.evaluate",{expression:`openAppearanceMenu(${index})`});
        if(opened.exceptionDetails)throw Error("Appearance menu failed for "+name+": "+(opened.exceptionDetails.exception?.description??opened.exceptionDetails.text));
      }
      const capture=await command("Page.captureScreenshot",{format:"png",
        clip:{x:index*646,y:0,width:630,height:720,scale:1}});
      await writeFile(resolve(output,name+"-"+state+".png"),Buffer.from(capture.data,"base64"));
      if(state==="menu"){
        await command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
        await command("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
      }
    }
  }
  for(const [tab,state] of [["details","clean"],["location","clean"],["details","edited"],["details","saved"]]){
    const result=await command("Runtime.evaluate",{expression:`showRecordFixture(${JSON.stringify(tab)},${JSON.stringify(state)})`});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    for(const [index,name] of ["territory","map-marker","road"].entries()){
      const capture=await command("Page.captureScreenshot",{format:"png",
        clip:{x:index*646,y:0,width:630,height:720,scale:1}});
      await writeFile(resolve(output,name+"-"+tab+"-"+state+".png"),Buffer.from(capture.data,"base64"));
    }
  }
  await delay(3100);
  const cleared=await command("Runtime.evaluate",{expression:"assertSavedCleared()"});
  if(cleared.exceptionDetails)throw Error(cleared.exceptionDetails.exception?.description??cleared.exceptionDetails.text);
  const icons=await command("Runtime.evaluate",{expression:"showHeaderIconsFixture()",awaitPromise:true});
  if(icons.exceptionDetails)throw Error(icons.exceptionDetails.exception?.description??icons.exceptionDetails.text);
  for(const [index,name] of ["territory","map-marker","road"].entries()){
    const capture=await command("Page.captureScreenshot",{format:"png",
      clip:{x:index*646,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,name+"-header-icons.png"),Buffer.from(capture.data,"base64"));
  }
  for(const visible of [true,false]){
    const state=await command("Runtime.evaluate",{
      expression:`showReview20RoadHeaderEye(${visible})`,returnByValue:true});
    if(state.exceptionDetails||state.result?.value!==true)
      throw Error("Road header eye did not render "+visible);
    const eyeShot=await command("Page.captureScreenshot",{
      format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-settings-header-eye-"+(visible?"shown":"hidden")+".png"),
      Buffer.from(eyeShot.data,"base64"));
  }
  for(const state of ["land","water","air","none","custom"]){
    const result=await command("Runtime.evaluate",{expression:`showReview14("${state}")`});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    const capture=await command("Page.captureScreenshot",{format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-identity-"+state+".png"),Buffer.from(capture.data,"base64"));
    if(state==="custom"){
      await writeFile(resolve(output,"road-details-custom-costs.png"),
        Buffer.from(capture.data,"base64"));
      const reset=await command("Runtime.evaluate",{expression:
        '(function(){const section=document.querySelector(".atlas-road-movement-cost");'+
        'const button=section.querySelector("button.atlas-road-reset-cost");'+
        'button.click();return section.querySelector(".atlas-road-custom-cost-badge").textContent;})()',
        returnByValue:true});
      if(reset.exceptionDetails||reset.result?.value!=="Inherited from Road type")
        throw Error("Road Reset to type did not restore inherited draft");
      const resetShot=await command("Page.captureScreenshot",{
        format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
      await writeFile(resolve(output,"road-details-cost-reset.png"),
        Buffer.from(resetShot.data,"base64"));
    }
  }
  const detailsCheck=await command("Runtime.evaluate",{expression:
    '(function(){const body=document.querySelectorAll("article")[2].querySelector(".atlas-record-test-body");'+
    'return body.querySelector(".atlas-road-type-edit")===null;})()',returnByValue:true});
  if(detailsCheck.result?.value!==true)
    throw Error("Removed Road Details type Edit button is still rendered");
  const detailsScreen=await command("Page.captureScreenshot",{format:"png",
    clip:{x:1292,y:0,width:630,height:720,scale:1}});
  await writeFile(resolve(output,"road-details-without-type-edit.png"),
    Buffer.from(detailsScreen.data,"base64"));
  const narrow=await command("Runtime.evaluate",{expression:
    '(function(){const article=document.querySelectorAll("article")[2];article.style.width="420px";'+
    'const grid=article.querySelector(".atlas-road-cost-grid");'+
    'return getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;})()',returnByValue:true});
  if(narrow.result?.value!==1)throw Error("Road Movement cost does not stack below 480px");
  const narrowShot=await command("Page.captureScreenshot",{format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
  await writeFile(resolve(output,"road-review15-cost-grid-narrow.png"),Buffer.from(narrowShot.data,"base64"));
  await command("Runtime.evaluate",{expression:'document.querySelectorAll("article")[2].style.width=""'});
  const sortedSelect=await command("Runtime.evaluate",{expression:"showReview15Sorted()"});
  if(sortedSelect.exceptionDetails)throw Error(sortedSelect.exceptionDetails.exception?.description??sortedSelect.exceptionDetails.text);
  const sortedCapture=await command("Page.captureScreenshot",{format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
  await writeFile(resolve(output,"road-review15-sorted-groups.png"),Buffer.from(sortedCapture.data,"base64"));
  const clean=await command("Runtime.evaluate",{expression:"verifyReview15Clean()"});
  if(clean.exceptionDetails)throw Error(clean.exceptionDetails.exception?.description??clean.exceptionDetails.text);
  const marker=await command("Runtime.evaluate",{expression:"showReview14Marker()"});
  if(marker.exceptionDetails)throw Error(marker.exceptionDetails.exception?.description??marker.exceptionDetails.text);
  const markerCapture=await command("Page.captureScreenshot",{format:"png",clip:{x:646,y:0,width:630,height:720,scale:1}});
  await writeFile(resolve(output,"marker-identity-and-land-glyphs.png"),Buffer.from(markerCapture.data,"base64"));
  for(const [state,tab] of [["inherited","details"],["custom","details"],["inherited","appearance"],["custom","appearance"]]){
    const result=await command("Runtime.evaluate",{expression:`showRoadLookFixture("${state}","${tab}")`});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    const capture=await command("Page.captureScreenshot",{format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-type-"+tab+"-"+state+".png"),Buffer.from(capture.data,"base64"));
  }
  for(const mode of ["land","water","air"]){
    const result=await command("Runtime.evaluate",{expression:`showRoadTypesFixture(${JSON.stringify(mode)})`,awaitPromise:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    const capture=await command("Page.captureScreenshot",{format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-types-"+mode+".png"),Buffer.from(capture.data,"base64"));
    const listPrep=await command("Runtime.evaluate",{
      expression:"showReview15RoadTypesList()",returnByValue:true});
    if(listPrep.exceptionDetails||!listPrep.result?.value)
      throw Error("Road Types list screenshot fixture failed");
    const list=await command("Page.captureScreenshot",{format:"png",
      clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-types-"+mode+"-list.png"),Buffer.from(list.data,"base64"));
  }
  // Stage 2 Phase A: actual shared picker and World editor render fixtures.
  for(const id of ["land-desert-open-terrain","land-forest-trail",
    "land-plains-paved-road","water-rough","air-turbulent"]){
    const view=await command("Runtime.evaluate",{
      expression:`showStage2Road(${JSON.stringify(id)})`,returnByValue:true});
    if(view.exceptionDetails)throw Error("Stage 2 Road picker: "+
      (view.exceptionDetails.exception?.description??view.exceptionDetails.text));
    const screen=await command("Page.captureScreenshot",{format:"png",
      clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"stage2-road-"+id+".png"),Buffer.from(screen.data,"base64"));
  }
  const menuState=await command("Runtime.evaluate",{
    expression:"showStage2RoadMenu()",returnByValue:true});
  if(menuState.exceptionDetails||menuState.result?.value!==true)
    throw Error("Road type Edit menu did not open with shared controls");
  const menuScreen=await command("Page.captureScreenshot",{format:"png",
    clip:{x:1292,y:0,width:630,height:720,scale:1}});
  await writeFile(resolve(output,"road-menu-type-edit.png"),
    Buffer.from(menuScreen.data,"base64"));
  for(const mode of ["land","water","air"]){
    for(const selectedView of ["terrain","appearance"]){
      const view=await command("Runtime.evaluate",{
        expression:`showStage2WorldTypes(${JSON.stringify(mode)},${JSON.stringify(selectedView)})`,
        returnByValue:true,awaitPromise:true});
      if(view.exceptionDetails)throw Error("Stage 2 World Road Types: "+
        (view.exceptionDetails.exception?.description??view.exceptionDetails.text));
      const image=await command("Page.captureScreenshot",{format:"png",
        clip:{x:1292,y:0,width:630,height:720,scale:1}});
      await writeFile(resolve(output,"stage2-road-types-"+mode+"-"+selectedView+".png"),
        Buffer.from(image.data,"base64"));
    }
  }
  for(const mode of ["land","water","air"]){
    const editor=await command("Runtime.evaluate",{
      expression:`showStage2TypeEditor(${JSON.stringify(mode)})`,
      returnByValue:true,awaitPromise:true});
    if(editor.exceptionDetails)throw Error("Road type "+mode+" editor: "+
      (editor.exceptionDetails.exception?.description??editor.exceptionDetails.text));
    const image=await command("Page.captureScreenshot",{format:"png",
      clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-type-editor-"+mode+".png"),
      Buffer.from(image.data,"base64"));
  }
  for(const custom of ["environment","variant","both"]){
    const editor=await command("Runtime.evaluate",{
      expression:`showStage2TypeEditor("water",${JSON.stringify(custom)})`,
      returnByValue:true,awaitPromise:true});
    if(editor.exceptionDetails)throw Error("Road type Custom... "+custom+": "+
      (editor.exceptionDetails.exception?.description??editor.exceptionDetails.text));
    const image=await command("Page.captureScreenshot",{format:"png",
      clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"road-type-add-custom-"+custom+".png"),
      Buffer.from(image.data,"base64"));
  }
  // Capture the actual editor at a narrow container width, then restore the
  // wide Chromium baseline. Layout is governed by CSS, never inline styles.
  const narrowEditor=await command("Runtime.evaluate",{expression:
    'document.querySelectorAll("article")[2].style.width="430px";showStage2TypeEditor("land")',
    returnByValue:true,awaitPromise:true});
  if(narrowEditor.exceptionDetails)throw Error("Narrow Road type editor: "+
    (narrowEditor.exceptionDetails.exception?.description??narrowEditor.exceptionDetails.text));
  const narrowFields=await command("Runtime.evaluate",{expression:
    '(function(){const editor=document.querySelector(".atlas-road-type-editor");'+
    'const env=editor.querySelector("[name=atlasPresetGroup]").getBoundingClientRect();'+
    'const type=editor.querySelector("[name=atlasPresetVariant]").getBoundingClientRect();'+
    'return env.bottom<=type.top&&Math.abs(env.left-type.left)<2;})()',returnByValue:true});
  if(narrowFields.result?.value!==true)
    throw Error("Narrow editor Environment and Road type fields must stack vertically");
  const narrowOverflow=await command("Runtime.evaluate",{expression:
    '(function(){const content=document.querySelectorAll("article")[2].querySelector(".window-content");'+
    'const grid=content.querySelector(".atlas-road-type-cost-grid");'+
    'return {content:content.scrollWidth-content.clientWidth,'+
    'grid:grid.scrollWidth-grid.clientWidth};})()',returnByValue:true});
  const overflow=narrowOverflow.result?.value;
  if(!overflow||overflow.content>1||overflow.grid>1)
    throw Error("Narrow Road type editor has horizontal overflow: "+JSON.stringify(overflow));
  const narrowImage=await command("Page.captureScreenshot",{format:"png",
    clip:{x:1292,y:0,width:460,height:720,scale:1}});
  await writeFile(resolve(output,"road-type-editor-narrow.png"),
    Buffer.from(narrowImage.data,"base64"));
  await command("Runtime.evaluate",{expression:
    'document.querySelectorAll("article")[2].style.removeProperty("width")'});
  const finalMetrics=await command("Runtime.evaluate",{
    expression:"JSON.stringify({costGrids:globalThis.measuredAtlasCostGrids,primary:globalThis.measuredAtlasPrimaryButtons})",
    returnByValue:true});
  if(finalMetrics.exceptionDetails||!finalMetrics.result?.value)
    throw Error("Missing final Handoff 23 geometry metrics.");
  console.log("H24 measured cost grid geometry and primary colours:",finalMetrics.result.value);
  const h24=await command("Runtime.evaluate",{
    expression:"JSON.stringify(showH24DirectionsBreakdown())",returnByValue:true});
  if(h24.exceptionDetails||!h24.result?.value)
    throw Error("H24 cost breakdown screenshot fixture failed.");
  console.log("H24 Directions cost breakdown:",h24.result.value);
  const h24Shot=await command("Page.captureScreenshot",{
    format:"png",clip:{x:1292,y:0,width:630,height:720,scale:1}});
  await writeFile(resolve(output,"handoff24-directions-cost-breakdown.png"),
    Buffer.from(h24Shot.data,"base64"));
  for(const state of ["edit","create-corridor","node-lists","node-chosen","node-ghost",
    "cross-road","row-layout","grid-0","grid","grid-3",
    "grid-hex-0","grid-hex","grid-hex-3","linear-1","linear-15"]){
    const metrics=await command("Runtime.evaluate",{
      expression:"JSON.stringify(showH26Terrain("+JSON.stringify(state)+"))",
      returnByValue:true});
    if(metrics.exceptionDetails||!metrics.result?.value)
      throw Error("H26 Terrain fixture failed "+state+": "+
        (metrics.exceptionDetails?.exception?.description??"missing geometry"));
    const data=JSON.parse(metrics.result.value);
    if(!data.polygonCount||!data.rows?.length)
      throw Error("H29 "+state+" has no measured polygons or field rows");
    if(data.rows.some(row=>row.children!==2||Math.abs(row.topDelta)>2))
      throw Error("H29 "+state+" row has an empty extra box or misaligned caption");
    if(state!=="edit"&&!state.startsWith("grid")&&data.fixedWidth!==.5)
      throw Error("H29 "+state+" preview width is not fixed at 0.5 cells");
    if(state==="node-lists"&&data.chooseButtons?.length!==2)
      throw Error("H29 Choose buttons missing");
    if(["node-chosen","node-ghost","cross-road"].includes(state)&&
       !data.chooseButtons?.every(button=>button.text==="Change…"))
      throw Error("H29 Change controls missing");
    console.log("H26 measured Terrain "+state+":",metrics.result.value);
    const image=await command("Page.captureScreenshot",{format:"png",
      clip:{x:1292,y:0,width:630,height:720,scale:1}});
    await writeFile(resolve(output,"handoff26-terrain-"+state+".png"),
      Buffer.from(image.data,"base64"));
  }
  console.log(appearanceResult);

}catch(error){
  console.error(error.message);
  if(errors.length)console.error("Browser diagnostics:\n"+errors.slice(-20).join("\n"));
  if(stderr)console.error("Browser stderr:\n"+stderr);
  process.exitCode=1;
}finally{
  if(child&&child.exitCode===null){child.kill();await Promise.race([once(child,"exit"),delay(2000)]);}
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}
