import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

class MockApplicationV2{
  constructor(options={}){this.options=options;this.rendered=false;this.minimized=false;}
  async render(){
    if(this.constructor.name==="AtlasRegionGeneratorWindow"){
      this.rendered=true;return this;
    }
    this.result=await this._renderHTML();this.rendered=true;
    await this._onRender?.();return this;
  }
  async minimize(){this.minimized=true;}
  async maximize(){this.minimized=false;}
  async close(){this.rendered=false;return this;}
}
globalThis.foundry={applications:{api:{ApplicationV2:MockApplicationV2,DialogV2:{wait:async()=>"discard"}}}};
const {AtlasTerritorySettings,openAtlasTerritorySettings,territoryAlphabetGroups}=
  await import("../scripts/atlas-territory-settings.js");
const {openAtlasRegionGenerator,closeCheckpointRegionGenerator}=
  await import("../scripts/scene-config.js");

class Element{
  constructor(tag){
    this.tag=tag;this.children=[];this.listeners=new Map();this.dataset={};
    this.style={};this.attributes=new Map();this.classList={add:()=>{}};
  }
  setAttribute(key,value){this.attributes.set(key,String(value));}
  appendChild(child){this.children.push(child);return child;}
  append(...nodes){for(const node of nodes)this.appendChild(node);}
  replaceChildren(...nodes){this.children=[...nodes];}
  prepend(...nodes){this.children.unshift(...nodes);}
  addEventListener(type,fn){this.listeners.set(type,fn);}
}
const all=(root,predicate)=>[root,...root.children.flatMap(child=>all(child,predicate))]
  .filter(predicate);
const buttons=root=>all(root,node=>node.tag==="button");
const text=root=>[root.textContent??"",...root.children.map(text)].join(" ");
const click=async button=>button.listeners.get("click")({preventDefault(){},stopPropagation(){}});
const page=async(app,label)=>{
  await click(buttons(app.result).find(button=>
    button.dataset.atlasTerritoryPage===label));
  await new Promise(resolve=>setImmediate(resolve));
};
const action=(app,label)=>buttons(app.result).find(button=>button.textContent===label||
  button.attributes.get("aria-label")===label||
  (label==="Locate"&&button.attributes.get("aria-label")==="Locate Territory"));
const control=(app,label)=>all(app.result,node=>node.tag==="label"&&(node.textContent===label||node.children.some(child=>child.className==="atlas-settings-caption"&&child.textContent===label)))[0]?.children.find(node=>["input","select"].includes(node.tag))??
  buttons(app.result).find(node=>node.attributes.get("aria-label")?.startsWith(label));
const select=(app,label)=>all(app.result,node=>node.tag==="select"&&node.attributes.get("aria-label")===label)[0];

function fixture({linked=true,kind="town",checkpoint=null,polygon=true}={}){
  const previous={game:globalThis.game,document:globalThis.document,
    window:globalThis.window,ui:globalThis.ui};
  globalThis.document={createElement:tag=>new Element(tag)};
  globalThis.window={innerWidth:1280,innerHeight:950};
  globalThis.game={user:{isGM:true},i18n:{lang:"en",localize:k=>k},
    settings:{get:()=>null}};
  const errors=[];globalThis.ui={notifications:{error:msg=>errors.push(msg)}};
  const flags={atlas:linked?{schemaVersion:1,linked:true}:null,
    territoryGeography:linked?{schemaVersion:1,kind,parentRegionId:null,
      roadOverrides:{}}:null,
    territoryCheckpoint:checkpoint?{schemaVersion:1,checkpointId:checkpoint}:null};
  const region={canUserModify:()=>true,id:"r1",name:"Hearth's Heart",hidden:false,
    behaviors:[],color:"#aabbcc",shapes:polygon?[{type:"polygon",points:[0,0,20,0,20,20]}]:[],
    getFlag:(_module,key)=>flags[key]??null};
  const regions=[region];regions.get=id=>regions.find(item=>item.id===id);
  const scene={id:"s1",regions,getFlag:()=>null,canUserModify:()=>true};
  region.parent=scene;
  const calls=[];
  const track=name=>(...args)=>{calls.push([name,args[1]]);};
  const actions={draft:()=>null,
    configureRegion:track("native"),configureGeography:track("geography"),
    setNativeRegionLink:track("atlas-link"),
    configureTerritoryCheckpoint:track("checkpoint-link"),
    configurePublicTerritory:(...args)=>{calls.push(["public",args[2]]);},
    configureTerritorySharing:track("sharing"),
    editTerritoryBoundary:track("paint"),
    previewTerritoryGridConversion:track("convert"),
    restoreTerritoryPolygon:track("restore"),
    adoptNativeTerritoryBoundary:track("adopt"),smoothNativeRegion:track("smooth"),
    editCheckpointAppearance:track("checkpoint-appearance")};
  return {scene,region,flags,calls,errors,actions,
    restore:()=>Object.assign(globalThis,previous)};
}

test("modeless Territory Settings uses approved tabs, staging, footer and menu without navigation writes",async()=>{
  const f=fixture();
  try{
    const app=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{},()=>f.calls.push(["locate"]));
    await app.render();
    assert.equal(app.options.window.title,"Atlas — Hearth's Heart — Territory Settings");
    assert.equal(app.options.id,"fvtt-atlas-territory-settings-s1-r1");
    assert.equal(AtlasTerritorySettings.DEFAULT_OPTIONS.window.minimizable,true);
    assert.equal(AtlasTerritorySettings.DEFAULT_OPTIONS.window.resizable,true);
    assert.deepEqual(buttons(app.result).filter(btn=>btn.dataset.atlasTerritoryPage)
      .map(btn=>btn.dataset.atlasTerritoryPage),["Details","Appearance","Map Markers & Roads","Visibility"]);
    assert.equal(select(app,"Territory Type").disabled,false);
    assert.ok(action(app,"Change preset…"));
    assert.ok(select(app,"Territory Journal source"));
    assert.ok(action(app,"Locate"));
    assert.ok(buttons(app.result).some(btn=>btn.attributes.get("aria-label")==="More Territory actions"));
    assert.ok(action(app,"Native Region settings"));
    assert.ok(action(app,"Delete Territory…"));
    assert.equal(action(app,"Smooth native polygon"),undefined);
    await page(app,"Appearance");
    assert.ok(control(app,"Region color"));
    assert.equal(control(app,"Border outline"),undefined);
    assert.ok(control(app,"Border"));
    assert.equal(action(app,"Inherit from Map Marker"),undefined);
    assert.ok(select(app,"Banner display"));
    await page(app,"Map Markers & Roads");
    assert.equal(all(app.result,node=>node.tag==="input"&&node.attributes.get("type")==="search").length,0,"Territory directory no longer requires a search box");
    assert.equal(text(app.result).includes("Membership for"),false);
    await page(app,"Visibility");
    assert.equal(control(app,"Publish Territory name").disabled,false);
    assert.equal(control(app,"Share explored Territory boundary").disabled,true);
    assert.deepEqual(f.calls,[],"navigation and previews never save");
    await page(app,"Details");
    const kind=select(app,"Territory Type");
    kind.value="city";await kind.listeners.get("change")();
    assert.equal(app.identityDraft.geography.kind,"city");
    await click(action(app,"Cancel"));
    assert.equal(app.identityDraft,null);
    assert.deepEqual(f.errors,[]);
    await app.close();
  }finally{f.restore();}
});

test("Territory Settings refreshes external native name and supports keyboard tabs without writes",async()=>{
  const f=fixture();
  try{
    const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",
      actions:f.actions,refresh:()=>{}});
    app.window={title:{textContent:"Previous title"}};
    await app.render();
    assert.equal(app.window.title.textContent,
      "Atlas — Hearth's Heart — Territory Settings");
    const tabs=all(app.result,node=>node.dataset?.atlasTerritoryPage);
    const nav=all(app.result,node=>node.tag==="nav")[0];
    assert.equal(nav.attributes.get("role"),"tablist");
    const panel=all(app.result,node=>node.attributes?.get("role")==="tabpanel")[0];
    assert.ok(panel,"active Territory tab has an accessible content panel");
    assert.equal(panel.attributes.get("aria-labelledby"),tabs[0].id);
    assert.ok(tabs.every(tab=>tab.attributes.get("aria-controls")===panel.id));
    assert.equal(tabs[0].attributes.get("aria-selected"),"true");
    assert.equal(tabs[0].tabIndex,0);
    assert.equal(tabs[1].tabIndex,-1);
    let stopped=0;
    nav.listeners.get("keydown")({key:"ArrowRight",target:tabs[0],
      preventDefault(){stopped++;}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(app.activePage,"Appearance");
    assert.equal(stopped,1);
    const nextTabs=all(app.result,node=>node.dataset?.atlasTerritoryPage);
    assert.equal(nextTabs[1].attributes.get("aria-selected"),"true");
    assert.equal(nextTabs[1].tabIndex,0);
    const nextPanel=all(app.result,node=>node.attributes?.get("role")==="tabpanel")[0];
    assert.equal(nextPanel.attributes.get("aria-labelledby"),nextTabs[1].id);
    f.region.name="West Hearth";
    await app.render();
    assert.equal(app.window.title.textContent,
      "Atlas — West Hearth — Territory Settings",
      "external committed native rename refreshes header without reassigning document name");
    assert.equal(f.region.name,"West Hearth");
    assert.deepEqual(f.calls,[],"title and tab navigation never call native writers");
    await app.close();
  }finally{f.restore();}
});

test("native Region rename updates the open Territory header without forcing a tab render",async()=>{
  const f=fixture(),original=globalThis.Hooks;
  const hooks=new Map();
  globalThis.Hooks={on:(name,handler)=>{hooks.set(name,handler);return handler;},
    off:(name,handler)=>{if(hooks.get(name)===handler)hooks.delete(name);}};
  try{
    const app=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{});
    app.window={title:{textContent:"Original"}};
    await app.render();
    assert.equal(app.activePage,"Details");
    assert.equal(app.window.title.textContent,
      "Atlas — Hearth's Heart — Territory Settings");
    assert.ok(hooks.has("updateRegion"));
    const oldRoot=app.result;
    hooks.get("updateRegion")({id:"r1",name:"Updated Hearth",
      parent:{id:"other-scene"}});
    assert.equal(app.window.title.textContent,
      "Atlas — Hearth's Heart — Territory Settings",
      "an identically named Region in another Scene cannot update this header");
    hooks.get("updateRegion")({id:"r1",name:"Updated Hearth",
      parent:{id:"s1"}});
    assert.equal(app.window.title.textContent,
      "Atlas — Updated Hearth — Territory Settings");
    assert.equal(app.result,oldRoot,
      "native rename updates only title, not panel state or draft");
    assert.deepEqual(f.calls,[],"native title events cannot write Atlas flags");
    await app.close();
    assert.equal(hooks.size,0,"close releases existing Region listeners");
  }finally{globalThis.Hooks=original;f.restore();}
});

test("unlinked or unauthorized Territories fail closed without side effects",async()=>{
  const f=fixture({linked:false});
  try{
    const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions,refresh:()=>{}});
    await app.render();
    assert.equal(select(app,"Territory Type"),undefined);
    assert.match(text(app.result),/Link this Region to Atlas/);
    await page(app,"Visibility");
    assert.equal(control(app,"Share explored Territory boundary").disabled,true);
    await page(app,"Appearance");
    assert.equal(action(app,"Edit Territory boundary").disabled,true);
    assert.equal(f.calls.length,0);
    globalThis.game.user.isGM=false;
    await assert.rejects(()=>app.render(),/GM/);
    assert.throws(()=>openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{}),/GM/);
  }finally{f.restore();}
});

test("Locate minimizes Territory Settings without refreshing a minimized Workspace",async()=>{
  const f=fixture();
  try{
    let refreshes=0,locates=0;
    const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",
      actions:f.actions,refresh:()=>refreshes++,onLocate:async()=>{locates++;}});
    await app.render();
    await click(action(app,"Locate"));
    assert.equal(locates,1);
    assert.equal(refreshes,0,"Locate is visual-only and must not restore the Workspace");
    assert.equal(app.minimized,true);
    assert.equal(action(app,"Locate").disabled,false);
    assert.deepEqual(f.errors,[]);
  }finally{f.restore();}
});

test("open Checkpoint membership report refreshes after saved Region/Scene changes and unhooks on close",async()=>{
  const f=fixture(),priorHooks=globalThis.Hooks,priorCanvas=globalThis.canvas;
  const handlers=new Map();let added=0,removed=0;
  globalThis.Hooks={on(event,fn){handlers.set(event,fn);added++;return fn;},
    off(event,fn){if(handlers.get(event)===fn){handlers.delete(event);removed++;}}};
  globalThis.canvas={ready:true,scene:f.scene};
  try{
    const app=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{});
    await app.render();await page(app,"Map Markers & Roads");
    assert.equal(added,4,"one set of membership lifecycle hooks");
    let refreshes=0;
    const original=app.render.bind(app);
    app.render=async(...args)=>{refreshes++;return original(...args);};
    handlers.get("updateRegion")({parent:{id:f.scene.id}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(refreshes,1,"native Region update refreshes the active inspector");
    handlers.get("updateScene")({id:"another-scene"});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(refreshes,1,"unrelated Scene changes do not refresh");
    await app.close();
    assert.equal(removed,4,"closing Settings removes registered hooks");
  }finally{globalThis.Hooks=priorHooks;globalThis.canvas=priorCanvas;f.restore();}
});

test("auto generator lifecycle closes only the checkpoint that completed a link",async()=>{
  const f=fixture();
  try{
    // The generator's full UI is heavyweight; verify only its app lifecycle.
    const first=openAtlasRegionGenerator(f.scene,"road-a",f.actions,()=>{},"cp-a");
    const second=openAtlasRegionGenerator(f.scene,"road-a",f.actions,()=>{},"cp-b");
    assert.equal(await closeCheckpointRegionGenerator(f.scene,"cp-a"),true);
    assert.equal(first.rendered,false);
    assert.equal(await closeCheckpointRegionGenerator(f.scene,"cp-a"),false);
    assert.equal(await closeCheckpointRegionGenerator(f.scene,"cp-b"),true);
    assert.equal(second.rendered,false);
    assert.equal(AtlasTerritorySettings.DEFAULT_OPTIONS.window.minimizable,true);
  }finally{f.restore();}
});

test("Milestone 01 Territory tabs match their selected styling and reflow by actual editor width",()=>{
  const css=readFileSync(new URL("../styles/atlas-territory-settings.css",import.meta.url),"utf8");
  assert.match(css,/\.atlas-territory-settings-tabs button\[aria-selected="true"\]/,
    "CSS highlights the actual role=tab selected attribute");
  assert.doesNotMatch(css,/tabs button\[aria-current="true"\]/,
    "aria-current is not the setting used on Territory tabs");
  assert.match(css,/grid-template-columns: repeat\(auto-fit,minmax\(min\(100%,8rem\),1fr\)\)/,
    "tabs must wrap by window width, regardless of browser viewport and 200% text scaling");
  assert.match(css,/\.atlas-territory-settings-tabs button:focus-visible/,
    "focus is visible for keyboard navigation");
  assert.match(css,/grid-template-columns: repeat\(auto-fit,minmax\(min\(100%,13rem\),1fr\)\)/,
    "action controls stack by narrow editor width, not global media query");
});

test("Territory Settings matches Map Marker Cartography window and control states",()=>{
  const css=readFileSync(new URL("../styles/atlas-territory-settings.css",import.meta.url),"utf8");
  const source=readFileSync(new URL("../scripts/atlas-territory-settings.js",import.meta.url),"utf8");
  assert.match(css,/\.atlas-cartography \.atlas-territory-settings\s*\{[^}]*background:\s*var\(--atlas-marker-bg\)/s,
    "Territory content uses the same navy surface as Map Marker Settings");
  assert.match(css,/\.atlas-territory-settings-tabs button\[aria-selected="true"\][^{]*\{[^}]*background:\s*var\(--atlas-marker-active\)[^}]*color:\s*var\(--atlas-marker-gold\)/s,
    "selected Territory tabs use the shared brass-on-active treatment");
  assert.match(css,/\.atlas-territory-settings[^}]*input[^}]*background:\s*var\(--atlas-marker-field\)/s,
    "Territory fields use the shared inset field surface");
  assert.match(css,/\.atlas-territory-settings[^}]*:focus-visible[^}]*outline:\s*2px solid var\(--atlas-marker-gold\)/s,
    "keyboard focus uses the shared gold focus ring");
  assert.match(css,/\.atlas-territory-settings[^}]*:hover[^}]*border-color:\s*var\(--atlas-marker-gold\)/s,
    "hover uses the shared gold border treatment");
  assert.match(css,/\.atlas-territory-settings[^}]*:disabled[^}]*opacity:\s*\.55/s,
    "disabled controls use the shared disabled treatment");
  assert.match(source,/createSettingsSaveButton\("Save Territory"\)/);
  assert.match(source,/save\.classList\.add\(["']atlas-territory-save["']\)/,
    "the authoritative Save Territory control opts into the primary action style");
});

test("inline identity draft survives tabs, cancel is read-only and save rejects stale native state",async()=>{
  const f=fixture();
  try{
    f.region.canUserModify=()=>true;
    f.region.update=async changes=>{f.calls.push(["update",changes]);Object.assign(f.region,changes);};
    const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
    await app.render();
    const edit=value=>{const input=all(app.result,n=>n.tag==="input"&&n.type==="text")[0];input.value=value;input.listeners.get("input")();};
    edit("New Hearth");
    await page(app,"Map Markers & Roads");await page(app,"Details");
    assert.equal(all(app.result,n=>n.tag==="input"&&n.type==="text")[0].value,"New Hearth");
    assert.equal(f.calls.length,0);
    await click(action(app,"Cancel"));assert.equal(f.calls.length,0);
    await app.render();edit("New Hearth");f.region.name="External rename";
    await click(action(app,"Save Territory"));assert.equal(f.calls.length,0);
    assert.match(all(app.result,n=>n.className==="atlas-record-save-status")[0]?.textContent,/changed/);assert.equal(app.identityDraft.name,"New Hearth");
    await click(action(app,"Cancel"));await app.render();edit("New Hearth");await click(action(app,"Save Territory"));
    assert.deepEqual(f.calls,[["update",{name:"New Hearth"}]]);
    assert.equal(app.identityDraft,null);
  }finally{f.restore();}
});

test("save locks drafts and tab changes until native update settles",async()=>{
 const f=fixture();
 try{
  let resolveWrite;
  f.region.update=changes=>new Promise(resolve=>{resolveWrite=()=>{Object.assign(f.region,changes);resolve();};});
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();
  const input=all(app.result,n=>n.tag==="input"&&n.type==="text")[0];
  input.value="New name";input.listeners.get("input")();
  const pending=click(action(app,"Save Territory"));
  assert.equal(app.busy,true);assert.equal(app.result.inert,true);
  input.value="Unwanted edit";input.listeners.get("input")();
  await page(app,"Map Markers & Roads");assert.equal(app.activePage,"Details");
  assert.equal(app.identityDraft.name,"New name");
  resolveWrite();await pending;
  assert.equal(f.region.name,"New name");assert.equal(app.identityDraft,null);
 }finally{f.restore();}
});

test("combined Territory save emits one scoped native Region update and explicit Road override deletion",async()=>{
 const f=fixture();
 try{
  f.flags.territoryGeography.roadOverrides={retiredRoad:"include"};
  f.region.update=async changes=>{f.calls.push(["update",structuredClone(changes)]);Object.assign(f.region,changes);};
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();
  const name=control(app,"Name");name.value="Renamed";name.listeners.get("input")();
  const kind=select(app,"Territory Type");kind.value="city";await kind.listeners.get("change")();
  await click(action(app,"Change preset…"));
  await page(app,"Appearance");
  // A removed Road may leave an orphaned override; clear the staged record.
  app.identityDraft.geography={...app.identityDraft.geography,roadOverrides:{}};
  await page(app,"Visibility");
  const publish=control(app,"Publish Territory name");publish.checked=true;await publish.listeners.get("change")();
  assert.deepEqual(f.calls,[]);
  await click(action(app,"Save Territory"));
  assert.deepEqual(f.errors,[]);
  assert.equal(f.calls.length,1);
  const update=f.calls[0][1],prefix="flags.fvtt-atlas-navigation.";
  assert.equal(update.name,"Renamed");
  assert.deepEqual(update[prefix+"territoryGeography"],{schemaVersion:1,kind:"city",parentRegionId:null,roadOverrides:{"-=retiredRoad":null}});
  assert.equal(update[prefix+"territoryAppearance"].fontSize,24);
  assert.deepEqual(update[prefix+"publicTerritory"],{schemaVersion:1,enabled:true,label:"Renamed"});
  assert.deepEqual(Object.keys(update).sort(),["name",prefix+"territoryGeography",prefix+"territoryAppearance",prefix+"publicTerritory"].sort());
  assert.equal(app.identityDraft,null);
 }finally{f.restore();}
});
test("stale detail publication rejects unrelated identity save without dropping draft",async()=>{
 const f=fixture();
 try{
  f.region.update=async changes=>f.calls.push(["update",changes]);
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();
  const name=control(app,"Name");name.value="Renamed";name.listeners.get("input")();
  f.flags.territoryPublicDetails={schemaVersion:1,parent:false,area:true};
  await click(action(app,"Save Territory"));
  assert.equal(f.calls.length,0);
  assert.match(all(app.result,n=>n.className==="atlas-record-save-status")[0]?.textContent,/publication changed/);
  assert.equal(app.identityDraft.name,"Renamed");
 }finally{f.restore();}
});


test("Territory editor uses the Map Marker shell, overflow actions and a persistent boundary footer",async()=>{
  const f=fixture();
  try{
    const app=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{},()=>f.calls.push(["locate"]));
    await app.render();
    assert.deepEqual(buttons(app.result).filter(button=>button.dataset.atlasTerritoryPage)
      .map(button=>button.dataset.atlasTerritoryPage),
      ["Details","Appearance","Map Markers & Roads","Visibility"]);
    assert.ok(action(app,"Locate"),"Locate is a named header action");
    assert.ok(buttons(app.result).some(button=>button.attributes.get("aria-label")==="More Territory actions"));
    assert.ok(action(app,"Save as preset…"));
    assert.ok(action(app,"Native Region settings"));
    assert.ok(action(app,"Convert polygon to hex/grid"));
    assert.ok(action(app,"Adopt native boundary"));
    assert.ok(action(app,"Delete Territory…"));
    assert.equal(action(app,"Smooth native polygon"),undefined);
    for(const tab of ["Details","Appearance","Map Markers & Roads","Visibility"]){
      await page(app,tab);
      assert.ok(action(app,"Edit Territory boundary"),"boundary editing stays in the footer on "+tab);
      assert.ok(action(app,"Cancel"));
      assert.ok(action(app,"Save Territory"));
    }
  }finally{f.restore();}
});
test("Territory Map Markers & Roads uses alphabetical directory without search or manual Road overrides",async()=>{
  const f=fixture();
  try{
    const app=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{});
    await app.render();await page(app,"Map Markers & Roads");
    assert.equal(all(app.result,node=>node.tag==="input"&&node.attributes.get("type")==="search").length,0,"Territory directory no longer requires a search box");
    assert.equal(text(app.result).includes("Membership for"),false);
    assert.equal(text(app.result).includes("Include Road"),false);
    assert.equal(text(app.result).includes("Exclude Road"),false);
  }finally{f.restore();}
});

test("Territory Journal source stages without writes and commits through the Scene Journal authority",async()=>{
 const f=fixture();
 const previousUtils=globalThis.foundry.utils;
 try{
  const uuid="JournalEntry.1234567890123456";
  let links=null;
  f.scene.getFlag=(_module,key)=>key==="atlasJournalLinks"?links:null;
  f.scene.setFlag=async(_module,key,value)=>{
   assert.equal(key,"atlasJournalLinks");links=value;f.calls.push(["journal",structuredClone(value)]);
  };
  globalThis.foundry.utils={fromUuid:async id=>id===uuid?
    {documentName:"JournalEntry",sheet:{render:async()=>{}}}:null};
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();
  const source=select(app,"Territory Journal source");
  source.value="direct";await source.listeners.get("change")();
  const input=all(app.result,n=>n.tag==="input"&&n.name==="atlasJournalUuid")[0];
  assert.ok(input,"direct source shows native UUID input");
  input.value=uuid;input.listeners.get("input")();
  assert.deepEqual(f.calls,[],"journal edits remain transient until Save Territory");
  assert.equal(action(app,"Save Territory").disabled,false);
  await click(action(app,"Save Territory"));
  assert.deepEqual(f.errors,[]);
  assert.equal(f.calls.length,1,"Journal-only Save does not update the native Region");
  assert.deepEqual(links.territories.r1,{source:"direct",uuid});
  assert.equal(app.identityDraft,null);
  assert.equal(app.journalDraft,undefined);
  const change=select(app,"Territory Journal source");
  change.value="";await change.listeners.get("change")();
  assert.equal(f.calls.length,1,"clearing a Journal link is a staged operation");
  await click(action(app,"Save Territory"));
  assert.deepEqual(links.territories,{},"removal clears only the Territory association");
  assert.equal(f.calls.length,2);
 }finally{globalThis.foundry.utils=previousUtils;f.restore();}
});
test("invalid or stale Territory Journal draft cannot commit or override Scene links",async()=>{
 const f=fixture();
 try{
  let links=null;
  f.scene.getFlag=(_module,key)=>key==="atlasJournalLinks"?links:null;
  f.scene.setFlag=async()=>f.calls.push(["unexpected-journal-write"]);
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();
  const source=select(app,"Territory Journal source");source.value="direct";
  await source.listeners.get("change")();
  const input=all(app.result,n=>n.name==="atlasJournalUuid")[0];
  input.value="not-a-journal";input.listeners.get("input")();
  await click(action(app,"Save Territory"));
  assert.match(all(app.result,n=>n.className==="atlas-record-save-status")[0]?.textContent,/valid Journal/);
  assert.deepEqual(f.calls,[]);
  links={schemaVersion:1,roads:{},checkpoints:{},territories:{
    other:{source:"direct",uuid:"JournalEntry.1111111111111111"}}};
  await click(action(app,"Save Territory"));
  assert.match(all(app.result,n=>n.className==="atlas-record-save-status")[0]?.textContent,/associations changed/);
  assert.deepEqual(f.calls,[]);
  assert.equal(app.journalDraft.uuid,"not-a-journal","failure preserves unsaved draft");
 }finally{f.restore();}
});

test("native Region visibility is a guarded, staged native document update",async()=>{
 const f=fixture();
 try{
  f.region.update=async changes=>{f.calls.push(["update",changes]);Object.assign(f.region,changes);};
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();await page(app,"Visibility");
  const visible=control(app,"Native Region visible");
  assert.equal(visible.checked,true);
  visible.checked=false;await visible.listeners.get("change")();
  assert.equal(app.identityDraft.hidden,true);
  assert.deepEqual(f.calls,[],"visibility preview does not mutate RegionDocument");
  await click(action(app,"Save Territory"));
  assert.deepEqual(f.calls,[["update",{hidden:true}]]);
  assert.equal(f.region.hidden,true);
 }finally{f.restore();}
});

test("Territory directory omits empty alphabetical ranges and sorts accented names",()=>{
  const groups=territoryAlphabetGroups([
    {id:"z",name:"Zebra"},{id:"a",name:"Árbol"},{id:"f",name:"Fir"},
    {id:"e",name:"Éclair"},{id:"symbol",name:"⚑ Harbor"}
  ]);
  assert.deepEqual(groups.map(group=>group.range),["A–E","F–J","U–Z","#"]);
  assert.deepEqual(groups[0].items.map(item=>item.id),["a","e"]);
  assert.deepEqual(territoryAlphabetGroups([]),[]);
});

test("Territory appearance combines color, component and size edits without writing before Save",async()=>{
 const f=fixture();
 try{
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();await page(app,"Appearance");
  const size=all(app.result,node=>node.tag==="input"&&node.attributes.get("aria-label")==="Font size (px) slider")[0];
  size.value="30";size.listeners.get("input")();
  const color=control(app,"Region color");color.value="#123456";color.listeners.get("change")();
  const type=control(app,"Territory Type");type.checked=true;type.listeners.get("change")();
  assert.equal(app.identityDraft.appearance.fontSize,30);
  assert.equal(app.identityDraft.appearance.regionColor,"#123456");
  assert.equal(app.identityDraft.appearance.components.includes("name"),true);
  assert.equal(app.identityDraft.appearance.components.includes("kind"),true);
  assert.equal(app.identityDraft.color,"#123456");
  assert.deepEqual(f.calls,[]);
  await click(action(app,"Cancel"));
  assert.equal(app.identityDraft,null);
 }finally{f.restore();}
});

test("Territory opacity and border pattern stage, validate, and clear through Save",async()=>{
 const f=fixture();
 try{
  f.region.update=async changes=>f.calls.push(["update",structuredClone(changes)]);
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();await page(app,"Appearance");
  const opacity=all(app.result,node=>node.attributes.get("aria-label")==="Opacity slider")[0];
  assert.equal(Number(opacity.value),12);
  opacity.value="40";opacity.listeners.get("input")();
  await click(action(app,"Dashed"));
  assert.equal(app.identityDraft.appearance.fillOpacity,.4);
  assert.equal(app.identityDraft.appearance.linePattern,"dashed");
  assert.deepEqual(f.calls,[]);
  await click(action(app,"Save Territory"));
  const flag="flags.fvtt-atlas-navigation.territoryAppearance";
  f.flags.territoryAppearance=f.calls[0][1][flag];
  assert.equal(f.flags.territoryAppearance.fillOpacity,.4);
  assert.equal(f.flags.territoryAppearance.linePattern,"dashed");
  await app.render();
  assert.equal(action(app,"Use default"),undefined);
  await click(action(app,"Solid"));
  await click(action(app,"Save Territory"));
  assert.equal(f.calls[1][1][flag].fillOpacity,.4);
  assert.equal(f.calls[1][1][flag]["-=linePattern"],null);
  assert.deepEqual(f.errors,[]);
 }finally{f.restore();}
});

test("Territory icon source and banner details follow staged Appearance controls",async()=>{
 const f=fixture();
 try{
  const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
  await app.render();await page(app,"Appearance");
  const iconGroup=()=>all(app.result,node=>node.attributes.get("aria-label")==="Icon source"&&node.tag==="div")[0];
  const iconChoice=label=>buttons(iconGroup()).find(button=>button.textContent===label);
  const row=()=>all(app.result,node=>node.className?.split(" ").includes("atlas-territory-icon-row"))[0];
  assert.equal(iconChoice("Inherit from Map Marker"),undefined);
  assert.equal(row().hidden,true);
  await click(iconChoice("Custom Foundry image"));
  assert.equal(row().hidden,false);
  assert.equal(app.identityDraft.appearance.iconSource,"foundry");
  const iconRow=row();
  assert.equal(iconRow.children.length,2,"chooser and icon size are one row");
  assert.equal(iconRow.children[0].children[0].textContent,"Image file");
  assert.equal(iconRow.children[1].children[0].textContent,"Icon size (px)");
  const sizeSlider=iconRow.children[1].children[1].children[0];
  sizeSlider.value="34";sizeSlider.listeners.get("input")();
  assert.equal(app.identityDraft.appearance.iconSize,34,
    "icon size stages independently beside the selected Foundry image");
  assert.equal(control(app,"Show icon to players"),undefined);
  assert.notEqual(app.identityDraft.appearance.iconPlayerVisible,true,
    "switching source must not publish an icon");
  await page(app,"Details");await page(app,"Appearance");
  assert.equal(row().children.length,2,"tab switch preserves compact related row");
  assert.equal(app.identityDraft.appearance.iconSize,34,
    "switching tabs preserves the unsaved size draft");
  const bannerGroup=all(app.result,node=>node.attributes.get("aria-label")==="Banner display"&&node.tag==="div")[0];
  await click(buttons(bannerGroup).find(button=>button.textContent==="Off"));
  assert.equal(all(app.result,node=>node.className?.split(" ").includes("atlas-territory-banner-details"))[0].hidden,true);
  assert.deepEqual(f.calls,[]);
  await click(action(app,"Cancel"));
  assert.equal(app.identityDraft,null);
 }finally{f.restore();}
});

test("Territory Name and Locate use the shared record controls without persistence",async()=>{
  const f=fixture();
  try{
    const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions,onLocate:()=>{}});
    await app.render();
    const name=control(app,"Name");
    assert.equal(name.required,true);
    assert.equal(name.attributes.get("aria-label"),"Territory name");
    const locate=action(app,"Locate");
    assert.equal(locate.attributes.get("aria-label"),"Locate Territory");
    assert.equal(locate.children.filter(node=>node.tag==="i").length,1,
      "Locate must render one shared pin icon, not duplicated glyphs");
    assert.deepEqual(f.calls,[]);
  }finally{f.restore();}
});

test("Territory menu uses native light-dismiss popover and concise accessible action names",async()=>{
  const f=fixture();
  try{
    const app=new AtlasTerritorySettings({scene:f.scene,regionId:"r1",actions:f.actions});
    await app.render();
    const trigger=action(app,"More Territory actions");
    const menu=all(app.result,node=>node.className==="atlas-record-menu-popover")[0];
    assert.ok(menu,"Territory overflow exists");
    assert.equal(menu.popover,"auto","browser dismisses on outside click or Escape");
    assert.equal(trigger.popoverTargetElement,menu,"trigger targets its own popover");
    assert.equal(trigger.attributes.get("aria-expanded"),"false");
    menu.listeners.get("toggle")({newState:"open"});
    assert.equal(trigger.attributes.get("aria-expanded"),"true");
    menu.listeners.get("toggle")({newState:"closed"});
    assert.equal(trigger.attributes.get("aria-expanded"),"false");
    assert.ok(menu.children.some(node=>node.children.at(-1)?.textContent==="Change preset…"));
    assert.ok(menu.children.some(node=>node.children.at(-1)?.textContent==="Delete Territory…"));
    assert.equal(all(menu,node=>node.tag==="small").length,0,
      "visible descriptions were removed without changing action permissions");
    assert.deepEqual(f.calls,[]);
  }finally{f.restore();}
});

test("H33 Territory reopen restores the window without replacing the current draft body",async()=>{
  const f=fixture();
  try{
    const app=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{});
    await app._initialRecordRender;
    await app.minimize();
    const original=app.result;
    const again=openAtlasTerritorySettings(f.scene,"r1",f.actions,()=>{});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(again,app);
    assert.equal(app.minimized,false);
    assert.equal(app.result,original);
    await app.close();
  }finally{f.restore();}
});
