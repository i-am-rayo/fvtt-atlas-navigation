import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

class MockApplicationV2 {
  constructor(options) { this.options = options; this.rendered = false;
    this.minimized=false;this.minCalls=0;this.maxCalls=0; }
  async render() { this.result = await this._renderHTML(); this.rendered = true; return this; }
  async minimize(){this.minimized=true;this.minCalls++;}
  async maximize(){this.minimized=false;this.maxCalls++;}
  async close() { this.rendered = false; this._onClose(); return this; }
}
globalThis.foundry = { applications: { api: { ApplicationV2: MockApplicationV2 } } };
const { AtlasSceneWorkspace, openAtlasSceneWorkspace, refreshAtlasSceneWorkspace,
  restoreAtlasSceneWorkspace, minimizeAtlasSceneWorkspace,captureAtlasWorkspaceFocus } =
  await import("../scripts/atlas-scene-workspace.js");

class Element {
  constructor(tag) {
    this.tag = tag; this.children = []; this.attributes = new Map();
    this.listeners = new Map(); this.style = {}; this.dataset = {};
  }
  setAttribute(key, value) { this.attributes.set(key, String(value)); }
  appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
  append(...children) { for (const child of children) this.appendChild(child); }
  replaceChildren(...children) { this.children=[]; this.append(...children); }
  prepend(...children) { this.children.unshift(...children); }
  insertBefore(child,reference){
    const index=this.children.indexOf(reference);
    if(index<0)return this.appendChild(child);
    this.children.splice(index,0,child);child.parentNode=this;return child;
  }
  remove(){
    if(!this.parentNode)return;
    this.parentNode.children=this.parentNode.children.filter(c=>c!==this);
    this.parentNode=null;
  }
  querySelector(){return null;}
  querySelectorAll(){return [];}
  get isConnected(){return true;}
  focus(){this.focused=true;}
  addEventListener(name, callback) { this.listeners.set(name, callback); }
}
function walk(root, predicate) {
  return [root, ...root.children.flatMap(child => walk(child, predicate))].filter(predicate);
}
const text = root => [root.textContent ?? "", ...root.children.map(text)].join(" ");
const buttons = root => walk(root, item => item.tag === "button");

async function enter(workspace,label) {
  const button=buttons(workspace.result).find(item=>item.textContent===label);
  assert.ok(button,"Workspace exposes "+label);
  await button.listeners.get("click")({preventDefault(){}});
}

function context() {
  const before = { game: globalThis.game, document: globalThis.document, ui: globalThis.ui,
    window: globalThis.window, Hooks:globalThis.Hooks, canvas:globalThis.canvas,
    PIXI:globalThis.PIXI };
  globalThis.document = { createElement: tag => new Element(tag),
    createTextNode: value => ({ textContent: value, children: [] }) };
  globalThis.window = { innerWidth: 1280, innerHeight: 900 };
  globalThis.ui = { notifications: { error(message) { throw Error(message); } } };
  globalThis.game = { user: { id: "gm", isGM: true },
    settings: { get: () => null }, i18n: { localize: key => key, lang: "en" } };
  const region = { id: "region-1", name: "Millstone", hidden: false, behaviors: [],
    getFlag: () => null, shapes: [], color: "#ff0000" };
  const regions = [region];
  regions.get = id => regions.find(item => item.id === id);
  regions.contents = regions;
  const scene = { id: "scene-1", name: "Valecor", regions,
    getFlag: () => null, canUserModify: () => true };
  const calls = [];
  const actions = { draft: () => null,
    createNativeTerritory: () => calls.push(["create-native"]),
    configureRegion: (_scene, id) => calls.push(["native", id]),
    smoothNativeRegion: (_scene, id) => calls.push(["smooth", id]),
    setNativeRegionLink: (_scene, id, linked) => calls.push(["link", id, linked]),
    configurePublicTerritory: (_scene, _refresh, id) => calls.push(["label", id]) };
  return { scene, calls, actions, restore: () => Object.assign(globalThis, before) };
}

test("GM-only standalone workspace reuses territory actions without writing on render", async () => {
  const ctx = context();
  try {
    const first = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    assert.ok(first instanceof AtlasSceneWorkspace);
    assert.equal(first.options.id, "atlas-scene-workspace-scene-1");
    assert.equal(first.options.position.left,24,"Atlas Workspace opens against the left edge");
    assert.match(text(first.result), /Scene Overview/);
    assert.match(text(first.result), /Roads/);
    const tasks=walk(first.result,item=>item.className==="atlas-workspace-note")[0];
    assert.deepEqual(buttons(tasks).map(item=>item.textContent),
      ["Browse map","Plan a route","Add Territory","Add Road","Add Map Marker"]);
    assert.ok(buttons(first.result).find(item=>item.textContent==="Plan a route").disabled);
    assert.deepEqual(ctx.calls,[]);
    const originalBody=first.result;
    const again = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    assert.equal(first, again, "per-Scene instance must be reused");
    assert.equal(again.result,originalBody,"reopen does not replace the existing body");
    await enter(first,"Map directory");
    await first._showSection("territories");
    assert.match(text(first.result), /Millstone/);
    const add=buttons(first.result).find(item=>
      item.title==="Create a Territory using Atlas nodes, native grid painting, or selected Blank Walls");
    assert.ok(add,"the Territory legend offers the authoring-method [+] button");
    await add.listeners.get("click")({preventDefault(){}});
    const row = walk(first.result, item => item.className?.includes?.("atlas-territory-row"))[0];
    assert.ok(row, "native Region has a compact workspace row");
    assert.match(row.children[1].className, /atlas-territory-actions/,
      "actions must be placed underneath the Region details");
    assert.equal(row.children[1].children.length, 2,
      "Territory Settings consolidates actions while Locate remains immediately accessible");
    assert.ok(row.children[1].children.every(item =>
      item.className?.includes?.("atlas-ui-icon-button")),
    "all Territory actions must share the same icon size");
    assert.ok(buttons(row).some(item=>item.title==="Open Millstone Territory Settings"));
    assert.ok(buttons(row).some(item =>
      item.title === "Locate this native Region on the map"));
    assert.deepEqual(ctx.calls, [["create-native"]],
      "Opening the Workspace never silently runs Territory actions");
    await refreshAtlasSceneWorkspace(ctx.scene);
    assert.match(text(first.result), /Millstone/);
    await first.close();
    const reopened = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    assert.notEqual(reopened, first,
      "closed instances must be discarded");
    await reopened.close();
  } finally { ctx.restore(); }
});

test("Workspace Exploration reuses Scene manual Fog handler without writing on render",async()=>{
  const ctx=context();
  try{
    ctx.scene.grid={type:1,size:100,distance:5,units:"km"};
    ctx.actions.saveManualFog=(scene,enabled)=>ctx.calls.push(["manual-fog",scene.id,enabled]);
    ctx.actions.openManualBrushPalette=()=>ctx.calls.push(["brush"]);
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    assert.ok(!buttons(ws.result).some(item=>item.textContent==="Exploration"));
    assert.equal(ws.activeSection,"overview");
    await enter(ws,"Settings");
    const panel=walk(ws.result,item=>
      item.attributes?.has("data-atlas-exploration-panel"))[0];
    assert.ok(panel,"Exploration is a dedicated Scene panel");
    assert.match(text(panel),/Manual exploration/);
    assert.match(text(panel),/Paint map/);
    assert.deepEqual(ctx.calls,[],"render is read-only");
    const brush=buttons(panel).find(item=>item.textContent==="Paint map");
    await brush.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,[["brush"]],"Workspace reuses existing native brush launcher");
    await ws.close();
  }finally{ctx.restore();}
});

test("Workspace Surfaces exposes existing native generator without creating Regions on read",async()=>{
  const ctx=context();
  try{
    ctx.scene.grid={type:1,size:100,distance:5,units:"km"};
    ctx.actions.linkRegion=()=>ctx.calls.push(["link-native"]);
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Settings");
    await buttons(ws.result).find(item=>item.textContent==="Surfaces")
      .listeners.get("click")({preventDefault(){}});
    assert.equal(ws.activeSection,"surfaces");
    const panel=walk(ws.result,item=>
      item.attributes?.has("data-atlas-surfaces-panel"))[0];
    assert.ok(panel,"Surfaces reuses legacy generator and Region-cost control family");
    assert.match(text(panel),/Create Terrain/);
    assert.match(text(panel),/Generated Terrain/);
    assert.match(text(panel),/FVTTATLAS.Generated.NoCheckpoints/);
    assert.deepEqual(ctx.calls,[],"displaying Surfaces does not authorize native Region writes");
    const link=buttons(panel).find(item=>item.title==="FVTTATLAS.Regions.Link");
    assert.ok(link,"Surfaces must retain the legacy native Region linking action");
    await link.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,[["link-native"]],
      "the Workspace uses the existing native Region association handler");
    await ws.close();
  }finally{ctx.restore();}
});

test("Workspace travel settings tabs link panels and preserve keyboard focus without writes",async()=>{
  const ctx=context();
  try{
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Settings");
    const nav=walk(ws.result,item=>item.attributes?.get("role")==="tablist"&&
      item.attributes.get("aria-label")==="World travel settings")[0];
    assert.ok(nav);
    const tabs=nav.children;
    const panels=walk(ws.result,item=>item.attributes?.get("role")==="tabpanel"&&
      item.className==="atlas-travel-settings-panel");
    assert.equal(tabs.length,2);
    assert.equal(panels.length,2);
    for(let i=0;i<tabs.length;i++){
      assert.equal(tabs[i].attributes.get("aria-controls"),panels[i].id);
      assert.equal(panels[i].attributes.get("aria-labelledby"),tabs[i].id);
    }
    nav.listeners.get("keydown")({key:"End",target:tabs[0],preventDefault(){}});
    assert.equal(tabs[1].focused,true);
    assert.equal(panels[1].hidden,false);
    nav.listeners.get("keydown")({key:"Home",target:tabs[1],preventDefault(){}});
    assert.equal(tabs[0].focused,true);
    assert.equal(panels[0].hidden,false);
    assert.equal(ws.travelSettingsTab,"rules");
    assert.deepEqual(ctx.calls,[],"settings navigation must not write Scene or World data");
    await ws.close();
  }finally{ctx.restore();}
});

test("Workspace Navigation launches the existing controller without committing or replacing drafts",async()=>{
  const ctx=context();
  try{
    ctx.scene.grid={type:1,size:100,distance:5,units:"km"};
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?
      {schemaVersion:10,coordinateSpace:"image",revision:2,
        enabled:true,calibration:null,roads:[{id:"road",name:"Main",travelPresetId:null,
          appearance:null,playerVisible:false}],
        nodes:[{id:"start",x:0,y:0},{id:"end",x:100,y:0}],
        segments:[{id:"segment",roadId:"road",from:"start",to:"end",
          via:[],bidirectional:true}],checkpoints:[]}:null;
    ctx.actions.openNavigation=()=>ctx.calls.push(["navigation"]);
    ctx.actions.openWorldTravelSettings=()=>ctx.calls.push(["world-rules"]);
    const workspace=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    assert.ok(!buttons(workspace.result).some(item=>item.textContent==="Navigation"));
    assert.equal(workspace.activeSection,"overview");
    assert.deepEqual(ctx.calls,[],"opening navigation's read model never approves travel");
    const launch=buttons(workspace.result).find(item=>item.textContent==="Plan a route");
    assert.ok(launch);
    assert.notEqual(launch.disabled,true,
      "valid graph and native Scene Grid allow the navigation launcher");
    await launch.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,[["navigation"]]);
    assert.equal(workspace.minimized,true);
    await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    assert.equal(workspace.minimized,false);
    await enter(workspace,"Settings");
    const settings=buttons(workspace.result).find(item=>
      item.textContent==="Transportation presets");
    await settings.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,[["navigation"],["world-rules"]]);
    await workspace.close();
  }finally{ctx.restore();}
});

test("Workspace Import / Export reports native dependencies without starting a migration",async()=>{
  const ctx=context();
  try{
    ctx.scene.grid={type:1,size:100,distance:5,units:"km"};
    ctx.scene.background={src:"worlds/paedor/background.webp"};
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Settings");
    const tab=buttons(ws.result).find(item=>item.textContent==="Import / Export");
    assert.ok(tab);
    await tab.listeners.get("click")({preventDefault(){}});
    const panel=walk(ws.result,item=>
      item.attributes?.has("data-atlas-portability-panel"))[0];
    assert.ok(panel);
    assert.match(text(panel),/native Scene/);
    assert.match(text(panel),/background.webp/);
    assert.match(text(panel),/external map assets and linked Journals separately/i);
    const diagnostics=panel.children.find(item=>item.tag==="details" &&
      item.children[0]?.textContent==="Advanced GM diagnostics");
    assert.ok(diagnostics);
    assert.ok(!diagnostics.open);
    assert.match(text(diagnostics),/Atlas graph revision/);
    assert.match(text(diagnostics),/Schema version/);
    assert.ok(panel.children.indexOf(diagnostics)>panel.children.indexOf(
      buttons(panel).find(item=>item.textContent==="Check linked Journals in this World")));
    assert.deepEqual(ctx.calls,[],"a dependency audit does not write to either World");
    ctx.scene.getFlag=(_scope,key)=>key==="territoryGridTransferIntent"
      ? {schemaVersion:999,records:[]} : null;
    await ws.render(true);
    const blocked=walk(ws.result,item=>
      item.attributes?.has("data-atlas-portability-blocked"))[0];
    assert.ok(blocked,"invalid native Region recovery ledger must block handoff");
    assert.ok(ws.result && walk(ws.result,item=>item.tag==="section" && item.children.includes(blocked)).length);
    assert.match(text(blocked),/STOP: The native Region recovery state is invalid/);
    assert.deepEqual(ctx.calls,[],"invalid recovery reporting never clears the ledger");
    await ws.close();
  }finally{ctx.restore();}
});

test("Checkpoint authoring minimizes existing Workspace; side tool restores without recreating or writing",async()=>{
  const ctx=context();
  try{
    const workspace=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    workspace.activeSection="checkpoints";
    await workspace.render(true);
    assert.equal(workspace.minimized,false);
    await minimizeAtlasSceneWorkspace(ctx.scene);
    assert.equal(workspace.minimized,true);
    assert.equal(workspace.minCalls,1);
    const again=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    assert.equal(again,workspace);
    assert.equal(again.minimized,false);
    assert.equal(again.maxCalls,1);
    assert.equal(again.activeSection,"checkpoints","native maximize retains tab and draft context");
    await again.close();
    await minimizeAtlasSceneWorkspace(ctx.scene);
    assert.equal(again.minCalls,1,"closed Workspace is not revived by minimize");
  }finally{ctx.restore();}
});

test("Checkpoint Workspace has one [+] placement action and compact searchable rows", async () => {
  const ctx = context();
  try {
    ctx.actions.beginCheckpoint = () => ctx.calls.push(["checkpoint"]);
    ctx.actions.beginIndependentCheckpoint = () => ctx.calls.push(["unexpected-legacy"]);
    ctx.scene.getFlag = (_scope, flag) => flag === "atlas" ? {
      schemaVersion: 10, coordinateSpace: "image", revision: 3,
      enabled: false, calibration: null, roads: [], segments: [],
      nodes: [{ id: "node", x: 10, y: 20 }],
      checkpoints: [{ id: "cp", roadId: null, nodeId: "node",
        name: "Free Village", elevationMeters: null,
        appearance: null, playerVisible: false }]
    } : null;
    ctx.actions.selectCheckpoint = (_scene, id) => ctx.calls.push(["locate", id]);
    ctx.actions.editCheckpoint = () => ctx.calls.push(["edit"]);
    ctx.actions.editCheckpointAppearance = () => ctx.calls.push(["settings"]);
    ctx.actions.manageCheckpointRoad = () => ctx.calls.push(["link"]);
    ctx.actions.removeCheckpoint = () => ctx.calls.push(["remove"]);
    const workspace = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    await enter(workspace,"Map directory");
    await workspace._showSection("checkpoints");
    const panel = walk(workspace.result, item =>
      item.attributes?.get("data-atlas-checkpoint-manager") === "")[0];
    assert.ok(panel, "Checkpoint Workspace is a dedicated manager");
    const add = buttons(panel).filter(item => item.textContent === "+");
    assert.equal(add.length, 1, "there is one Checkpoints [+] authoring entrypoint");
    assert.equal(buttons(panel).filter(item => item.textContent === "+ Independent Checkpoint" ||
      item.textContent === "+ Road Checkpoint").length, 0);
    await add[0].listeners.get("click")({ preventDefault() {} });
    assert.deepEqual(ctx.calls, [["checkpoint"]]);
    const row = walk(panel, item => item.className === "atlas-checkpoint-row")[0];
    assert.ok(row);
    assert.equal(row.children[0].className, "atlas-checkpoint-info");
    assert.equal(row.children[1].className, "atlas-checkpoint-actions");
    assert.equal(row.children[2].className, "atlas-checkpoint-details");
    assert.equal(row.children[1].children.every(item =>
      item.className?.includes?.("atlas-ui-icon-button")), true);
    const search = walk(panel, item => item.tag === "input" &&
      item.type === "search")[0];
    assert.ok(search);
    search.value = "not present";
    search.listeners.get("input")();
    assert.equal(row.hidden, true);
    search.value = "Free Village";
    search.listeners.get("input")();
    assert.equal(row.hidden, false);
    await workspace.close();
  } finally { ctx.restore(); }
});

test("isolated Checkpoint in Workspace offers explicit Road connection action", async () => {
  const ctx = context();
  try {
    ctx.scene.getFlag = (_scope, flag) => flag === "atlas" ? {
      schemaVersion: 10, coordinateSpace: "image", revision: 3,
      enabled: false, calibration: null, roads: [], segments: [],
      nodes: [{ id: "node", x: 10, y: 20 }],
      checkpoints: [{ id: "cp", roadId: null, nodeId: "node",
        name: "Free Village", elevationMeters: null,
        appearance: null, playerVisible: false }]
    } : null;
    ctx.actions.manageCheckpointRoad = (_scene, id) => ctx.calls.push(["connect", id]);
    const workspace = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    await enter(workspace,"Map directory");
    await workspace._showSection("checkpoints");
    assert.match(text(workspace.result), /Free Village/);
    const connect = buttons(workspace.result).find(item =>
      item.title === "Connect this isolated Map Marker to a Road endpoint");
    assert.ok(connect);
    await connect.listeners.get("click")({ preventDefault() {} });
    assert.deepEqual(ctx.calls, [["connect", "cp"]]);
    await workspace.close();
  } finally { ctx.restore(); }
});

test("workspace refuses non-GM and unauthorized Scenes, including after open", async () => {
  const ctx = context();
  try {
    globalThis.game.user.isGM = false;
    assert.throws(() => openAtlasSceneWorkspace(ctx.scene, ctx.actions), /Only a GM/);
    globalThis.game.user.isGM = true;
    ctx.scene.canUserModify = () => false;
    assert.throws(() => openAtlasSceneWorkspace(ctx.scene, ctx.actions), /Only a GM/);
    ctx.scene.canUserModify = () => true;
    const workspace = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    globalThis.game.user.isGM = false;
    await assert.rejects(() => workspace.render(true), /Only a GM/);
    await workspace.close();
  } finally { ctx.restore(); }
});

test("returning from batch painting fully restores the existing minimized Workspace",async()=>{
  const ctx=context();
  try{
    const workspace=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    workspace.activeSection="territories";
    await workspace.minimize();
    await restoreAtlasSceneWorkspace(ctx.scene);
    assert.equal(workspace.minimized,false);
    assert.equal(workspace.maxCalls,1);
    assert.equal(workspace.activeSection,"territories");
    assert.match(text(workspace.result),/Territories/);
    await workspace.minimize();
    const reopened=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    assert.equal(reopened,workspace);
    assert.equal(workspace.minimized,false);
    assert.equal(workspace.maxCalls,2);
    await workspace.close();
    await restoreAtlasSceneWorkspace(ctx.scene);
    assert.equal(workspace.rendered,false,
      "closing a Workspace deliberately must not reopen it");
  }finally{ctx.restore();}
});

test("Roads tab is a working Workspace view with legacy Scene settings unaffected", async () => {
  const ctx = context();
  try {
    const workspace = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    await enter(workspace,"Map directory");
    await workspace._showSection("roads");
    assert.equal(workspace.activeSection, "roads");
    assert.match(text(workspace.result), /Roads/);
    assert.match(text(workspace.result), /Add a road to begin/);
    assert.doesNotMatch(text(workspace.result), /Territories & custom native Regions/,
      "Roads view does not construct the Territory manager");
    await workspace.close();
  } finally { ctx.restore(); }
});

test("native Levels are isolated in Topology and never constructed inside Roads", async () => {
  const ctx = context();
  try {
    globalThis.game.settings.get = (_scope, key) =>
      key === "nativeLevelPlannerEnabled" ? true : null;
    const workspace = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    await enter(workspace,"Settings");
    const topology = buttons(workspace.result).find(item => item.textContent === "Topology & Levels");
    assert.ok(topology);
    await topology.listeners.get("click")({ preventDefault() {} });
    assert.equal(workspace.activeSection, "topology");
    assert.match(text(workspace.result), /Native Scene Levels/);
    assert.doesNotMatch(text(workspace.result), /Territories & custom native Regions/);
    await enter(workspace,"Map directory");
    await workspace._showSection("roads");
    assert.doesNotMatch(text(workspace.result), /Native Scene Levels/);
    await workspace.close();
  } finally { ctx.restore(); }
});

test("Territory action row stays right-aligned alongside the Region label", () => {
  const css = readFileSync(new URL("../styles/atlas-scene-workspace.css", import.meta.url), "utf8");
  assert.match(css, /\.atlas-territory-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/s);
  assert.match(css, /\.atlas-territory-actions\s*\{[^}]*justify-self:\s*end/s);
});

test("GM Territory directory remains accessible; Atlas Layers owns persistent map visibility", async () => {
  const ctx = context();
  try {
    const flag = (kind,parentRegionId=null) => (_scope, key) => key === "atlas" ?
      {schemaVersion:1,linked:true} : key === "territoryGeography" ?
        {schemaVersion:1,kind,parentRegionId,roadOverrides:{}} : null;
    ctx.scene.regions[0].name = "Unclassified native Region";
    ctx.scene.regions.push({id:"continent-1",name:"Valecor",parent:{id:ctx.scene.id},
      hidden:false,shapes:[],behaviors:[],getFlag:flag("continent")});
    ctx.scene.regions.push({id:"settlement-1",name:"Dirwest",parent:{id:ctx.scene.id},
      hidden:false,shapes:[],behaviors:[],getFlag:flag("city","continent-1")});
    const workspace = await openAtlasSceneWorkspace(ctx.scene, ctx.actions);
    await enter(workspace,"Map directory");
    const boundary=buttons(workspace.result).find(item=>item.title==="Share boundary with players; currently hidden: Dirwest");
    assert.ok(boundary);
    assert.equal(boundary.disabled,true,"Region permission is required to offer sharing");
    ctx.scene.regions.get("settlement-1").canUserModify=()=>true;
    await workspace.render(true);
    let sharedId;
    ctx.actions.configureTerritorySharing=(_scene,id)=>{sharedId=id;};
    const allowed=buttons(workspace.result).find(item=>item.title==="Share boundary with players; currently hidden: Dirwest");
    assert.equal(allowed.disabled,false);
    await allowed.listeners.get("click")({preventDefault(){}});
    assert.equal(sharedId,"settlement-1");
    await enter(workspace,"Map directory");
    await workspace._showSection("territories");
    const rows = () => walk(workspace.result,item=>item.attributes?.has("data-atlas-native-region-id"));
    assert.deepEqual(rows().map(item=>item.attributes.get("data-atlas-native-region-id")),
      ["continent-1","settlement-1","region-1"],
      "Combined directory groups Continent rows ahead of their children and uncategorized Regions");
    assert.equal(walk(workspace.result,item=>item.attributes?.has("data-atlas-territory-view")).length,0,
      "Workspace must not own competing map-view settings");
    assert.equal(rows().length,3,"native-only Regions remain available in Combined");
    assert.match(text(workspace.result),/Atlas Layers toolbar button/);
    assert.deepEqual(ctx.calls,[],"read-only views must never commit native or Atlas data");
    await workspace.close();
  } finally { ctx.restore(); }
});

test("Locate uses public canvas bounds and workspace does not own canvas preview Hooks", async () => {
  const ctx=context();
  try {
    const subscriptions=new Map(),removed=[];
    let next=1;
    globalThis.Hooks={
      on(event,handler){const id=next++;subscriptions.set(id,{event,handler});return id;},
      off(event,id){removed.push([event,id]);subscriptions.delete(id);}
    };
    const moves=[];
    ctx.scene.regions[0].parent={id:ctx.scene.id};
    ctx.scene.regions[0].bounds={x:100,y:240,width:300,height:100};
    ctx.scene.regions[0].polygons=[{points:[100,240,400,240,400,340,100,340]}];
    class Container {
      constructor(){this.children=[];this.parent=null;this.alpha=1;}
      addChild(item){this.children.push(item);item.parent=this;return item;}
      removeChild(item){this.children=this.children.filter(child=>child!==item);item.parent=null;}
      destroy(){this.destroyed=true;}
    }
    class Graphics {
      poly(){return this;}
      stroke(){return this;}
      destroy(){}
    }
    globalThis.PIXI={Container,Graphics};
    globalThis.canvas={ready:true,scene:ctx.scene,
      app:{renderer:{screen:{width:1000,height:800}}},
      stage:{scale:{x:1}},interface:new Container(),
      animatePan:async options=>{moves.push(options);}};
    const workspace=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    assert.equal(subscriptions.size,0,"persistent Atlas Layers controller owns canvas hooks");
    await enter(workspace,"Map directory");
    await workspace._showSection("territories");
    const locate=buttons(workspace.result).find(item=>
      item.title==="Locate this native Region on the map");
    await locate.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(moves,[{x:250,y:290,scale:2.25,duration:750}]);
    assert.equal(globalThis.canvas.interface.children.length,1,
      "Locate draws only the selected Region even when persistent Layers are off");
    assert.equal(workspace.minimized,false,"Locate preserves the expanded Workspace");
    assert.deepEqual(ctx.calls,[],"Locate never writes a Scene or native Region");
    await workspace.close();
    assert.equal(subscriptions.size,0);
    assert.equal(removed.length,0);
  } finally {ctx.restore();}
});

test("Directory filters keep independent choices and row expansion across refresh",async()=>{
  const ctx=context();
  try {
    const graph={schemaVersion:10,coordinateSpace:"image",revision:2,enabled:true,calibration:null,
      roads:[{id:"road",name:"Coast Road",travelPresetId:null,appearance:null,playerVisible:false}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:10,y:10}],
      segments:[{id:"s",roadId:"road",from:"a",to:"b",via:[],bidirectional:true}],
      checkpoints:[{id:"cp",name:"Bridge",roadId:"road",nodeId:"a",
        elevationMeters:null,appearance:null,playerVisible:false}]};
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?graph:null;
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    assert.match(text(ws.result),/Outside classified territories/);
    await enter(ws,"All Roads");
    let row=walk(ws.result,e=>e.tag==="details" && text(e.children[0]).includes("Coast Road")&&text(e.children[0]).includes("Land"))[0];
    row.open=true;
    row.listeners.get("toggle")();
    await ws.render(true);
    row=walk(ws.result,e=>e.tag==="details" && text(e.children[0]).includes("Coast Road")&&text(e.children[0]).includes("Land"))[0];
    assert.equal(row.open,true);
    const type=walk(ws.result,e=>e.tag==="select")[0];
    type.value="air";
    type.listeners.get("change")();
    assert.doesNotMatch(text(ws.result),/Coast Road/);
    assert.match(text(ws.result),/No matching entries/);
    await enter(ws,"All Map Markers");
    await enter(ws,"All Roads");
    assert.equal(walk(ws.result,e=>e.tag==="select")[0].value,"air");
    assert.deepEqual(ctx.calls,[]);
    await ws.close();
  } finally {ctx.restore();}
});

test("Named destination resolves current coordinates and blocks a stale selection during travel",async()=>{
  const ctx=context();
  try {
    const {checkpointDestinationControl}=await import("../scripts/navigation-checkpoint-destination.js");
    const graph={nodes:[{id:"n",x:12,y:34}], checkpoints:[{id:"c",nodeId:"n",name:"Pier"}]};
    const view={ready:true,scene:ctx.scene};
    const calls=[];
    const planner={scene:ctx.scene,start:{x:0,y:0},atlasProvider:()=>graph,canvasProvider:()=>view,
      calculateRoute:(v,a)=>calls.push(v===view && a===graph),draw:()=>{},render:()=>{}};
    const controls=checkpointDestinationControl(planner);
    const select=controls.children[1].children[0].children.find(node=>node.tag==="select");
    select.value="c";
    graph.nodes[0].x=99;
    await select.listeners.get("change")();
    assert.deepEqual(planner.end,{x:99,y:34});
    planner.travelSession={};
    await select.listeners.get("change")();
    assert.deepEqual(calls,[true]);
    assert.equal(checkpointDestinationControl(planner),null);
  } finally {ctx.restore();}
});

test("Workspace travel tabs switch without saving or clearing unsaved World drafts",async()=>{
  const ctx=context();
  try{
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Settings");
    const tabs=walk(ws.result,node=>node.attributes?.get("role")==="tab");
    const panels=walk(ws.result,node=>node.className==="atlas-travel-settings-panel");
    assert.equal(tabs.length,2);
    assert.equal(panels.length,2);
    assert.equal(tabs[0].attributes.get("aria-selected"),"true");
    assert.equal(panels[0].hidden,false);
    assert.equal(panels[1].hidden,true);
    const firstDraft=walk(panels[0],node=>node.tag==="input")[0];
    assert.ok(firstDraft);
    firstDraft.value="13";
    await tabs[1].listeners.get("click")({preventDefault(){}});
    assert.equal(tabs[1].attributes.get("aria-selected"),"true");
    assert.equal(panels[1].hidden,false);
    assert.equal(panels[0].hidden,true);
    await tabs[0].listeners.get("click")({preventDefault(){}});
    assert.equal(panels[0].hidden,false);
    assert.equal(walk(panels[0],node=>node.tag==="input")[0],firstDraft);
    assert.equal(firstDraft.value,"13","switching tabs retains staged values");
    assert.deepEqual(ctx.calls,[],"tab changes do not authorize World writes");
    await ws.close();
  }finally{ctx.restore();}
});

test("Directory keeps Create/View commands and moves unique management into Settings",async()=>{
  const ctx=context();
  try{
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?{
      schemaVersion:10,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
      roads:[{id:"road",name:"Coast Road",travelPresetId:null,appearance:null,playerVisible:false}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:10,y:10}],
      segments:[{id:"s",roadId:"road",from:"a",to:"b",via:[],bidirectional:true}],
      checkpoints:[]}:null;
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    for(const className of ["atlas-directory-toolbar","atlas-directory-creation",
      "atlas-directory-views"])
      assert.ok(walk(ws.result,item=>item.className===className)[0],className+" is present");
    assert.ok(!walk(ws.result,item=>item.tag==="summary"&&
      item.textContent==="Manage map records").length,
      "redundant management disclosure is removed");
    await enter(ws,"All Roads");
    const directory=walk(ws.result,item=>item.className==="atlas-map-directory")[0];
    assert.ok(directory);
    const roadRow=walk(directory,item=>item.dataset?.atlasDirectoryKey==="all/road/road")[0];
    assert.ok(roadRow);
    assert.equal(roadRow.tag,"div","Road without Map Markers is not expandable");
    assert.doesNotMatch(text(roadRow.children[0]),/\bHidden\b/,
      "visibility is conveyed by the existing accessible eye action");
    const summary=roadRow.children[0];
    assert.equal(summary.tag,"div");
    assert.ok(summary.children.some(child=>child.className==="atlas-directory-actions"),
      "actions remain beside the item label even when its details are collapsed");
    const display=walk(directory,item=>item.title?.includes?.("Show Road to players; currently hidden: Coast Road"))[0];
    assert.ok(display,"directory action explains both operation and current Road visibility");
    assert.equal(display.attributes.get("aria-pressed"),"false");
    let toggles=0,finish;
    const blocked=new Promise(resolve=>{finish=resolve;});
    ctx.actions.toggleRoadPlayerVisibility=async()=>{toggles++;await blocked;};
    const event={preventDefault(){},stopPropagation(){}};
    const first=display.listeners.get("click")(event);
    const duplicate=display.listeners.get("click")(event);
    await Promise.resolve();
    assert.equal(toggles,1,"double-click cannot dispatch two visibility writes");
    finish();
    await Promise.all([first,duplicate]);
    assert.equal(display.disabled,false,"visibility action re-enables after completion");
    await enter(ws,"Settings");
    assert.equal(walk(ws.result,item=>item.className==="atlas-workspace-advanced-management").length,0,
      "obsolete Advanced Map Operations disclosure is gone from Settings");
    await enter(ws,"Map directory");
    assert.ok(!buttons(ws.result).some(item=>/^(Territory|Road|Map Marker) tools$/.test(item.textContent)),
      "duplicate management navigation is absent from all directory views");
    assert.deepEqual(ctx.calls,[],"moving tools into Map Directory never writes Scene data");
    await ws.close();
  }finally{ctx.restore();}
});

test("Map Marker directory shares category taxonomy and sorts display copies only",async()=>{
  const ctx=context();
  try{
    const graph={schemaVersion:10,coordinateSpace:"image",revision:3,enabled:true,calibration:null,
      roads:[{id:"r",name:"Coast Road",travelPresetId:null,appearance:null,playerVisible:false}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:10,y:10},{id:"c",x:20,y:20}],
      segments:[{id:"s",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
      checkpoints:[
        {id:"z",name:"Zeta",roadId:"r",nodeId:"a",elevationMeters:null,
          appearance:null,playerVisible:false},
        {id:"a",name:"Álpha",roadId:null,nodeId:"c",elevationMeters:null,
          appearance:null,playerVisible:false}
      ]};
    const original=structuredClone(graph.checkpoints);
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?graph:
      key==="checkpointCategories"?{z:"security"}:null;
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    await enter(ws,"All Map Markers");
    const findDirectory=()=>walk(ws.result,item=>item.className==="atlas-map-directory")[0];
    const rows=()=>findDirectory().children[1].children.filter(item=>
      Boolean(item.dataset?.atlasDirectoryKey?.startsWith("all/checkpoint/")));
    assert.deepEqual(rows().map(item=>text(item.children[0]).includes("Álpha")?"a":"z"),["a","z"]);
    const category=walk(findDirectory(),node=>node.tag==="optgroup"&&
      node.label==="Infrastructure")[0];
    assert.ok(category,"type filters share the marker Settings domain taxonomy");
    assert.ok(category.children.some(item=>item.value==="security"&&
      item.textContent==="Security Checkpoint"));
    const sort=walk(findDirectory(),node=>node.tag==="select"&&
      node.attributes?.get("aria-label")==="Sort by name")[0];
    assert.ok(sort);
    sort.value="za";sort.listeners.get("change")();
    assert.deepEqual(rows().map(item=>text(item.children[0]).includes("Álpha")?"a":"z"),["z","a"]);
    assert.deepEqual(graph.checkpoints,original,"sorting never changes the stored graph");
    await enter(ws,"All Roads");
    const roadRow=walk(findDirectory(),node=>node.tag==="details"&&
      text(node.children[0]).includes("Coast Road"))[0];
    assert.ok(roadRow);
    assert.ok(text(roadRow).includes("Map Markers (1)"),
      "Road displays only its explicitly associated Map Markers");
    assert.deepEqual(ctx.calls,[],"directory filtering, sorting and child previews are read-only");
    await ws.close();
  }finally{ctx.restore();}
});

test("Map Directory renders Road marker counts with browser-like HTMLCollection children",async()=>{
  const ctx=context();
  try{
    // HTMLElement.children is an HTMLCollection: iterable and indexed, but has no slice().
    const originalCreate=document.createElement;
    document.createElement=tag=>{
      const node=originalCreate(tag);
      if(tag==="details")node.children=new Proxy(node.children,{
        get(items,key,receiver){
          return key==="slice"?undefined:Reflect.get(items,key,receiver);
        }
      });
      return node;
    };
    const graph={schemaVersion:10,coordinateSpace:"image",revision:2,
      enabled:true,calibration:null,
      roads:[{id:"road",name:"Coast Road",travelPresetId:null,
        appearance:null,playerVisible:false}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:20,y:20}],
      segments:[{id:"segment",roadId:"road",from:"a",to:"b",
        via:[],bidirectional:true}],
      checkpoints:[{id:"cp",name:"Bridge",roadId:"road",nodeId:"a",
        elevationMeters:null,appearance:null,playerVisible:false}]};
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?graph:null;
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    assert.match(text(ws.result),/Map Markers \(1\)/);
    await enter(ws,"All Roads");
    const road=walk(ws.result,item=>item.tag==="details"&&
      text(item.children[0]).includes("Coast Road"))[0];
    assert.ok(road,"linked Road remains available");
    assert.match(text(road),/Map Markers \(1\)/);
    assert.match(text(road),/Bridge/);
    assert.deepEqual(ctx.calls,[],"directory render must not write graph or Region data");
    await ws.close();
  }finally{ctx.restore();}
});

test("Directory exposes one accessible creation group without repeated nested Plus actions",async()=>{
  const ctx=context();
  try{
    const graph={schemaVersion:10,coordinateSpace:"image",revision:1,enabled:true,
      calibration:null,roads:[{id:"r",name:"Coast Road",appearance:null,
        travelPresetId:null,playerVisible:false}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:20,y:20}],
      segments:[{id:"s",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
      checkpoints:[{id:"m",name:"Bridge",roadId:"r",nodeId:"a",
        appearance:null,playerVisible:false,elevationMeters:null}]};
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?graph:null;
    ctx.actions.beginCheckpoint=()=>ctx.calls.push("marker");
    ctx.actions.begin=()=>ctx.calls.push("road");
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    const creation=walk(ws.result,item=>item.className==="atlas-directory-creation");
    assert.equal(creation.length,1,"one consistent creation area");
    assert.deepEqual(buttons(creation[0]).map(item=>item.textContent),
      ["Add Territory","Add Road","Add Map Marker"]);
    assert.equal(walk(ws.result,item=>item.className?.includes?.("atlas-directory-shortcut")).length,0,
      "nested directory groups no longer repeat creation controls");
    await buttons(creation[0]).find(item=>item.textContent==="Add Road")
      .listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,["road"]);
    ctx.calls.length=0;
    await enter(ws,"All Roads");
    const add=buttons(ws.result).find(item=>item.textContent==="Add Map Marker");
    await add.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,["marker"],"adding from Workspace does not infer a Road");
    assert.deepEqual(graph.checkpoints.map(item=>item.roadId),["r"]);
    await ws.close();
  }finally{ctx.restore();}
});

test("late canvas editor refresh never reopens a GM-closed or minimized Workspace",async()=>{
  const ctx=context();
  try{
    let refresh;
    ctx.actions.beginCheckpoint=(_scene,callback)=>{refresh=callback;};
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    const add=buttons(ws.result).find(button=>button.textContent==="Add Map Marker");
    assert.ok(add);
    await add.listeners.get("click")({preventDefault(){}});
    assert.equal(typeof refresh,"function");
    await ws.minimize();
    await refresh();
    assert.equal(ws.minimized,true,"a background draft refresh must not expand Workspace");
    await ws.close();
    assert.equal(ws.rendered,false);
    await refresh();
    assert.equal(ws.rendered,false,"late close must not resurrect a user-closed Workspace");
    assert.deepEqual(ctx.calls,[],"refresh is a client-only presentation action");
  }finally{ctx.restore();}
});


test("Map Directory keeps derived counts next to names, before actions, without writes (#408)",async()=>{
  const ctx=context();
  try{
    const geography=(kind,parentRegionId=null)=>(_scope,key)=>key==="atlas"?
      {schemaVersion:1,linked:true}:key==="territoryGeography"?
      {schemaVersion:1,kind,parentRegionId,roadOverrides:{}}:null;
    const continent=ctx.scene.regions[0];
    continent.name="A Very Long Continent Name For Narrow Screens";
    continent.parent={id:ctx.scene.id};
    continent.getFlag=geography("continent");
    continent.canUserModify=()=>true;
    ctx.scene.regions.push({id:"town-1",name:"Harbor Town",parent:{id:ctx.scene.id},
      hidden:false,behaviors:[],shapes:[],getFlag:geography("town",continent.id),
      canUserModify:()=>true});
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    const findRow=key=>walk(ws.result,item=>
      item.tag==="details"&&item.dataset?.atlasDirectoryKey===key)[0];
    const assertSummary=(row,label,actionsLast)=>{
      assert.ok(row,"the expected native directory row remains present");
      const summary=row.children[0];
      assert.equal(summary.children[0].className,"fa-solid fa-chevron-right atlas-directory-chevron");
      const identity=summary.children[1];
      assert.equal(identity.className,"atlas-directory-identity");
      assert.ok(identity.children.some(item=>item.textContent===label),
        "name stays with icon and derived counts before actions");
      const count=identity.children.find(item=>item.className==="atlas-directory-counts");
      assert.ok(count,"counts sit inside the title/metadata group");
      assert.match(count.textContent,/^Map Markers \(\d+\) \| Roads \(\d+\)$/);
      assert.equal(summary.children.indexOf(count),-1,"counts do not follow the action bar");
      assert.ok(identity.children.indexOf(count)>0);
      if(actionsLast)assert.equal(summary.children.at(-1).className,"atlas-directory-actions");
      else assert.equal(summary.children.at(-1),identity,
        "collection headings keep counts but no longer repeat the top Create commands");
      return count.textContent;
    };
    const continents=findRow("continents");
    assert.equal(assertSummary(continents,"Continents (1)",false),
      "Map Markers (0) | Roads (0)");
    const continentRow=findRow("territory/"+continent.id);
    assert.equal(assertSummary(continentRow,continent.name,true),
      "Map Markers (0) | Roads (0)");
    assert.ok(continentRow.children[0].children[1].children.some(item=>
      item.textContent==="Continent"),"Territory type remains beside its label");
    assert.equal(continentRow.children[0].children[1].children[0].className,
      "atlas-directory-symbol","native territory color precedes its name");
    assert.deepEqual(ctx.calls,[],"displaying labels and derived counts never writes");
    continents.open=true;
    continents.listeners.get("toggle")();
    await ws.render(true);
    assert.equal(findRow("continents").open,true,"native disclosure state survives refresh");
    assertSummary(findRow("continents"),"Continents (1)",false);
    assert.deepEqual(ctx.calls,[]);
    await ws.close();
  }finally{ctx.restore();}
});

test("Map Directory metadata layout wraps without moving actions ahead of counts (#408)",()=>{
  const css=readFileSync(new URL("../styles/atlas-scene-workspace.css",import.meta.url),"utf8");
  assert.match(css,/\.atlas-map-directory \.atlas-directory-identity\s*\{[^}]*flex-wrap:wrap/s);
  assert.match(css,/\.atlas-map-directory \.atlas-directory-actions\s*\{[^}]*margin-inline-start:auto/s);
});

test("Workspace Presets opens four GM-only World editors without Scene writes",async()=>{
  const ctx=context();
  let ws;
  try{
    ctx.actions.openWorldPresetEditor=kind=>ctx.calls.push(["world-preset",kind]);
    ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Settings");
    await enter(ws,"Presets");
    assert.equal(ws.activeSection,"presets");
    const choices=walk(ws.result,node=>
      node.className==="atlas-workspace-preset-shortcuts")[0];
    assert.ok(choices);
    assert.deepEqual(buttons(choices).map(node=>node.textContent),
      ["Map Marker Presets","Territory Presets","Transportation Presets","Road Types"]);
    assert.deepEqual(ctx.calls,[],"opening World shortcuts never saves a Scene");
    for(const [kind,label] of [
      ["markers","Map Marker Presets"],["territories","Territory Presets"],["transport","Transportation Presets"],
      ["surfaces","Road Types"]
    ]){
      const control=buttons(choices).find(node=>node.textContent===label);
      assert.equal(control.title,"Open World "+label);
      await control.listeners.get("click")({preventDefault(){}});
      assert.deepEqual(ctx.calls.at(-1),["world-preset",kind],
        "the Workspace delegates to the existing registered World editor action");
      assert.equal(ws.activeSection,"presets",
        "opening a World editor must leave the Workspace on Presets");
      assert.equal(ws.rendered,true);
    }
    assert.equal(ctx.calls.length,4);
    assert.equal(ctx.scene.id,"scene-1");
    const source=readFileSync(new URL("../scripts/main.js",import.meta.url),"utf8");
    assert.ok(source.includes("roadActions.openWorldPresetEditor=async (kind,category,presetId)=>"));
    assert.ok(source.includes('if(!game.user?.isGM)throw Error("Only a GM may open World preset editors.")'));
    assert.ok(source.includes('roadActions.openWorldTravelSettings=()=>'),
      "legacy Transportation shortcut routes through same editor opener");
  }finally{try{await ws?.close();}finally{ctx.restore();}}
});


test("Map Directory tools retain batch, recovery entry and contextual native management without Advanced disclosure",async()=>{
  const ctx=context();
  let ws;
  try{
    ctx.actions.startTerritoryBatch=()=>ctx.calls.push(["batch"]);
    ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Settings");
    assert.equal(walk(ws.result,node=>node.className==="atlas-workspace-advanced-management").length,0);
    assert.doesNotMatch(text(ws.result),/Advanced map operations/);
    await enter(ws,"Map directory");
    assert.ok(!buttons(ws.result).some(item=>/^(Territory|Road|Map Marker) tools$/.test(item.textContent)),
      "no duplicate Tools navigation remains");
    assert.equal(ctx.calls.length,0,"opening Map Directory is read-only");
    const batch=buttons(ws.result).find(item=>item.textContent==="Start Batch Edit");
    assert.ok(batch,"unique native batch action is available directly in By Territory");
    await batch.listeners.get("click")({preventDefault(){}});
    assert.deepEqual(ctx.calls,[["batch"]],"batch invokes existing guarded action");
    await enter(ws,"All Roads");
    assert.ok(!buttons(ws.result).some(item=>/^(Territory|Road|Map Marker) tools$/.test(item.textContent)));
    await enter(ws,"All Map Markers");
    assert.ok(!buttons(ws.result).some(item=>/^(Territory|Road|Map Marker) tools$/.test(item.textContent)));
    assert.deepEqual(ctx.calls,[["batch"]],
      "changing directory views never writes, starts drawing or advances Journeys");
  }finally{try{await ws?.close();}finally{ctx.restore();}}
});



test("Map Directory shows authored colors/icons, transportation methods and only meaningful disclosures",async()=>{
  const ctx=context();
  let ws;
  try{
    globalThis.game.system={id:"dnd5e"};
    const {DEFAULT_CHECKPOINT_APPEARANCE}=await import("../scripts/checkpoint-appearance.js");
    const {DEFAULT_ROAD_APPEARANCE}=await import("../scripts/road-appearance.js");
    const graph={schemaVersion:10,coordinateSpace:"image",revision:1,
      enabled:true,calibration:null,
      roads:[{id:"road-1",name:"Coastal Road",travelPresetId:null,
        appearance:{...DEFAULT_ROAD_APPEARANCE,color:"#278ace"},playerVisible:false},
        {id:"road-2",name:"Unconnected Road",travelPresetId:null,
        appearance:null,playerVisible:false}],
      nodes:[{id:"n1",x:0,y:0},{id:"n2",x:10,y:0},{id:"n3",x:40,y:0},
        {id:"n4",x:50,y:0},{id:"n5",x:60,y:0}],
      segments:[{id:"edge",roadId:"road-1",from:"n1",to:"n2",via:[],bidirectional:true}],
      checkpoints:[{id:"harbor",name:"Harbor",roadId:"road-1",nodeId:"n1",
        elevationMeters:null,playerVisible:false,
        appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,type:"fa",icon:"solid:ship",
          color:"#ab12cd"}},
        {id:"lookout",name:"Lookout",roadId:null,nodeId:"n3",
          elevationMeters:null,playerVisible:false,appearance:null},
        {id:"image",name:"Image Site",roadId:null,nodeId:"n4",
          elevationMeters:null,playerVisible:false,
          appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,type:"image",
            image:"worlds/paedor/img/castle.webp"}},
        {id:"classic",name:"Classic Site",roadId:null,nodeId:"n5",
          elevationMeters:null,playerVisible:false,
          appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,type:"fa",
            icon:"house",color:"#1a9e44"}}]};
    const offers={schemaVersion:1,entries:{harbor:[
      {methodId:"carriage",mode:"land",overrides:{}},
      {methodId:"coach-hire",mode:"land",overrides:{}}]}};
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?graph:
      key==="checkpointTransportOffers"?offers:null;
    ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    assert.ok(!buttons(ws.result).some(item=>/^(Territory|Road|Map Marker) tools$/.test(item.textContent)));
    await enter(ws,"All Roads");
    const directory=()=>walk(ws.result,item=>item.className==="atlas-map-directory")[0];
    const road=walk(directory(),item=>item.dataset?.atlasDirectoryKey==="all/road/road-1")[0];
    const empty=walk(directory(),item=>item.dataset?.atlasDirectoryKey==="all/road/road-2")[0];
    assert.equal(road.tag,"details","Road with Map Markers can expand");
    assert.equal(empty.tag,"div","Road with no markers has no chevron or disclosure");
    assert.match(text(road.children[0]),/Map Markers \(1\)/);
    assert.match(text(empty.children[0]),/Map Markers \(0\)/);
    const roadSymbol=walk(road.children[0],item=>item.className==="atlas-directory-color-dot")[0];
    assert.equal(roadSymbol.style.backgroundColor,"#278ace",
      "Road swatch uses the authored appearance override");
    const inherited=walk(empty.children[0],item=>item.className==="atlas-directory-color-dot")[0];
    assert.equal(inherited.style.backgroundColor,"#35c9ef",
      "Road without an override inherits its configured World color");
    await enter(ws,"All Map Markers");
    const marker=walk(directory(),item=>item.dataset?.atlasDirectoryKey==="all/checkpoint/harbor")[0];
    const plain=walk(directory(),item=>item.dataset?.atlasDirectoryKey==="all/checkpoint/lookout")[0];
    assert.equal(marker.tag,"details","marker with transport offers can expand");
    assert.equal(plain.tag,"div","marker with no offers cannot expand");
    assert.match(text(marker.children[0]),/Transportation \(2\): Carriage, Coach ride between towns/);
    assert.match(text(marker),/Carriage · Land/);
    assert.match(text(marker),/Coach ride between towns · Land/);
    assert.match(text(plain.children[0]),/No transportation/);
    const glyph=walk(marker.children[0],item=>item.className==="atlas-directory-symbol")[0];
    assert.ok(glyph);
    assert.equal(glyph.children[0].style.color,"#ab12cd",
      "selected Font Awesome marker glyph uses authored color");
    assert.ok(!walk(plain,item=>item.className==="atlas-directory-chevron").length);
    const imageRow=walk(directory(),item=>item.dataset?.atlasDirectoryKey==="all/checkpoint/image")[0];
    assert.equal(imageRow.tag,"div");
    const image=walk(imageRow,item=>item.tag==="img")[0];
    assert.equal(image.src,"worlds/paedor/img/castle.webp",
      "validated local Map Marker artwork is shown rather than a generic icon");
    const classic=walk(directory(),item=>item.dataset?.atlasDirectoryKey==="all/checkpoint/classic")[0];
    const mask=walk(classic,item=>item.className==="atlas-directory-masked-icon")[0];
    assert.ok(mask,"classic Atlas SVG uses the selected icon silhouette");
    assert.equal(mask.style.backgroundColor,"#1a9e44");
    assert.ok(mask.style.maskImage.includes("house.svg"));
    const dot=walk(plain,item=>item.className==="atlas-directory-color-dot")[0];
    assert.equal(dot.style.backgroundColor,DEFAULT_CHECKPOINT_APPEARANCE.color);
    assert.deepEqual(ctx.calls,[],"all indicators and transport summaries are read-only");
  }finally{try{await ws?.close();}finally{ctx.restore();}}
});

test("Milestone 01 Workspace icon targets use one shared 2rem action sizing rule",()=>{
  const css=readFileSync(new URL("../styles/atlas-scene-workspace.css",import.meta.url),"utf8");
  assert.doesNotMatch(css,/\.atlas-territory-actions button\s*\{[^}]*\b2\.3rem/s,
    "Territory workspace icons must not override shared action dimensions");
  assert.doesNotMatch(css,/\.atlas-checkpoint-actions \.atlas-ui-icon-button\s*\{/,
    "Map Marker workspace actions must use shared icon sizing");
  const shared=readFileSync(new URL("../styles/atlas-ui.css",import.meta.url),"utf8");
  assert.match(shared,/\.atlas-ui-icon-button,[\s\S]*?width:\s*2rem;/,
    "one component sets the accessible shared 2rem icon target");
});


test("Workspace refresh retains directory focus, caret and scroll; switching views resets scroll",async()=>{
  const ctx=context();
  try{
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    const content=new Element("div");
    content.contains=node=>walk(content,e=>e===node).length>0;
    content.querySelector=selector=>walk(content,e=>
      selector==="[data-atlas-workspace-scroll]"&&e.attributes?.has("data-atlas-workspace-scroll"))[0]??null;
    content.querySelectorAll=selector=>walk(content,e=>
      selector==="[data-atlas-workspace-focus]"&&e.dataset?.atlasWorkspaceFocus);
    const install=()=>ws._replaceHTML(ws.result,content);
    install();
    const search=()=>walk(content,e=>e.tag==="input"&&e.type==="search")[0];
    const old=search();
    old.value="Millstone";old.listeners.get("input")();
    old.selectionStart=2;old.selectionEnd=5;old.selectionDirection="forward";
    document.activeElement=old;
    content.querySelector("[data-atlas-workspace-scroll]").scrollTop=185;
    const create=document.createElement;
    document.createElement=tag=>{
      const node=create(tag);
      node.setSelectionRange=(start,end,direction)=>{
        node.selectionStart=start;node.selectionEnd=end;node.selectionDirection=direction;
      };
      return node;
    };
    await ws.render(true);install();
    assert.notEqual(search(),old);
    assert.equal(search().value,"Millstone");
    assert.equal(search().focused,true,"replacement search restores keyboard focus");
    assert.equal(search().selectionStart,2);
    assert.equal(search().selectionEnd,5);
    assert.equal(content.querySelector("[data-atlas-workspace-scroll]").scrollTop,185);
    const allRoads=buttons(content).find(e=>e.textContent==="All Roads");
    document.activeElement=allRoads;
    await enter(ws,"All Roads");install();
    assert.equal(content.querySelector("[data-atlas-workspace-scroll]").scrollTop,0,
      "new directory view begins at the top");
    assert.equal(buttons(content).find(e=>e.textContent==="All Roads").focused,true);
    const outside=new Element("button");document.activeElement=outside;
    await ws.render(true);install();
    assert.ok(!buttons(content).some(e=>e.focused),"background refresh never steals external focus");
    assert.deepEqual(ctx.calls,[],"UI restoration never writes Scene data");
    await ws.close();
  }finally{ctx.restore();}
});

test("Workspace adapts to its own window width, not only the browser viewport",()=>{
  const css=readFileSync(new URL("../styles/atlas-scene-workspace.css",import.meta.url),"utf8");
  assert.match(css,/container-type:\s*inline-size/);
  assert.match(css,/@container\s+atlas-workspace\s*\(max-width:\s*670px\)/);
});

test("Directory retains the focused record action across refresh and clears only current filters",async()=>{
  const ctx=context();
  try{
    const graph={schemaVersion:10,coordinateSpace:"image",revision:2,enabled:true,calibration:null,
      roads:[{id:"road",name:"Coast Road",travelPresetId:null,appearance:null,playerVisible:false},
        {id:"other",name:"Coast Road",travelPresetId:null,appearance:null,playerVisible:false}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:10,y:10},{id:"c",x:20,y:20}],
      segments:[{id:"s",roadId:"road",from:"a",to:"b",via:[],bidirectional:true},
        {id:"t",roadId:"other",from:"b",to:"c",via:[],bidirectional:true}],
      checkpoints:[{id:"cp",name:"Bridge",roadId:"road",nodeId:"a",
        elevationMeters:null,appearance:null,playerVisible:false}]};
    ctx.scene.getFlag=(_scope,key)=>key==="atlas"?graph:null;
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");await enter(ws,"All Roads");
    const content=new Element("div");
    content.contains=node=>walk(content,e=>e===node).length>0;
    content.querySelector=selector=>walk(content,e=>
      selector==="[data-atlas-workspace-scroll]"&&e.attributes?.has("data-atlas-workspace-scroll"))[0]??null;
    content.querySelectorAll=selector=>walk(content,e=>
      selector==="[data-atlas-workspace-focus]"&&e.dataset?.atlasWorkspaceFocus);
    const install=()=>ws._replaceHTML(ws.result,content);
    install();
    const row=id=>walk(content,e=>e.dataset?.atlasDirectoryKey==="all/road/"+id)[0];
    const locate=id=>buttons(row(id)).find(b=>b.title==="Locate Coast Road");
    const old=locate("other");assert.ok(old);
    document.activeElement=old;
    await ws.render(true);install();
    assert.equal(locate("other").focused,true,"restore by record identity, not duplicate name");
    assert.notEqual(locate("road").focused,true);
    const search=()=>walk(content,e=>e.tag==="input"&&e.type==="search")[0];
    const selects=()=>walk(content,e=>e.tag==="select");
    selects()[1].value="za";selects()[1].listeners.get("change")();
    ws.directoryState.filters.allCheckpoints={query:"Bridge",type:"",place:"",sort:"az"};
    search().value="not found";search().listeners.get("input")();
    selects()[0].value="air";selects()[0].listeners.get("change")();
    const clear=buttons(content).find(b=>b.textContent==="Clear filters");
    assert.ok(clear,"filtered directory exposes an accessible reset");
    assert.match(text(content),/No matching entries/);
    await clear.listeners.get("click")({preventDefault(){}});
    assert.equal(search().value,"");assert.equal(selects()[0].value,"");
    assert.equal(selects()[1].value,"za","sort is not a filter");
    assert.equal(ws.directoryState.filters.allCheckpoints.query,"Bridge");
    assert.ok(row("road"));assert.equal(search().focused,true);
    assert.deepEqual(ctx.calls,[]);
    await ws.close();
  }finally{ctx.restore();}
});

test("canvas authoring restores the originating Workspace control by stable key, never reopens closed windows",async()=>{
  const ctx=context();
  try{
    const ws=await openAtlasSceneWorkspace(ctx.scene,ctx.actions);
    await enter(ws,"Map directory");
    const original=buttons(ws.result).find(b=>b.textContent==="Add Map Marker");
    assert.equal(original.dataset.atlasWorkspaceFocus,"create:beginCheckpoint");
    ws.element=ws.result;
    ws.element.contains=node=>walk(ws.result,e=>e===node).length>0;
    ws.element.querySelectorAll=()=>walk(ws.result,e=>Boolean(e.dataset?.atlasWorkspaceFocus));
    document.activeElement=original;
    const restore=captureAtlasWorkspaceFocus(ctx.scene);
    await ws.minimize();
    restore();
    assert.equal(original.focused,undefined,"do not focus a minimized Workspace");
    await ws.maximize();
    await ws.render(true);
    const replacement=buttons(ws.result).find(b=>b.textContent==="Add Map Marker");
    ws.element=ws.result;
    ws.element.querySelectorAll=()=>walk(ws.result,e=>Boolean(e.dataset?.atlasWorkspaceFocus));
    restore();
    assert.equal(replacement.focused,true,"return focus to the replaced initiating control");
    assert.equal(ws.activeSection,"directory");
    await ws.close();
    replacement.focused=false;restore();
    assert.equal(replacement.focused,false,"closed Workspace is not revived");
  }finally{ctx.restore();}
});
