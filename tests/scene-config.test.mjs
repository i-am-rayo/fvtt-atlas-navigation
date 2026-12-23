import assert from "node:assert/strict";
import test from "node:test";
globalThis.foundry = { applications: { api: { DialogV2:{wait:async()=>"discard"}, ApplicationV2: class { constructor(options={}){this.options={...options,window:{...options.window}};this.position=options.position;} async close(){} } } } };
const { addAtlasRoadsToSceneConfig,
  filteredRoadIds, openAtlasRegionGenerator, createAtlasRoadsPanel,
  createAtlasTopologyPanel,createAtlasTerritoryPanel } =
  await import("../scripts/scene-config.js");

class Element {
  constructor(tag) { this.tag = tag; this.attributes = new Map(); this.children = []; this.listeners = new Map(); this.style = {}; this.dataset = {}; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  appendChild(child) {
    child.remove?.();
    child.parentNode = this; this.children.push(child); return child;
  }
  append(...children) { for (const child of children) this.appendChild(child); }
  replaceChildren(...children) {
    for(const child of this.children)child.parentNode=null;
    this.children=[];
    for(const child of children)this.appendChild(child);
  }
  prepend(...children) {
    for (const child of children) child.parentNode = this;
    this.children.unshift(...children);
  }
  insertBefore(child, reference) {
    const index = this.children.indexOf(reference);
    child.parentNode = this;
    if (index < 0) this.children.push(child);
    else this.children.splice(index, 0, child);
    return child;
  }
  remove() {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    if (index >= 0) siblings.splice(index, 1);
    this.parentNode = null;
  }
  get lastElementChild() { return this.children.at(-1); }
  querySelector(selector) {
    if(selector==="[data-atlas-terrain-preview]") {
      const find=element=>element.dataset?.atlasTerrainPreview!==undefined
        ? element : element.children?.map(find).find(Boolean);
      return find(this)??null;
    }
    return null;
  }
  querySelectorAll() { return []; }
  get ownerDocument() { return globalThis.document; }
  get options() { return this.tag==="select"?this.children:undefined; }
  get classList() { return {add:(...names)=>{
    this.className=[this.className??"",...names].filter(Boolean).join(" ");
  }}; }
  // Simulate EventTarget: registering the toggle sync listener must not
  // replace the existing select change handler that updates the draft.
  addEventListener(name, callback) {
    const previous=this.listeners.get(name);
    this.listeners.set(name,previous
      ? event=>{previous(event);callback(event);}
      : callback);
  }
  dispatchEvent(event) { this.listeners.get(event.type)?.(event);return true; }
}

function buttons(root) {
  const result = [];
  const visit = n => { if (n.tag === "button") result.push(n); for (const child of n.children) visit(child); };
  visit(root);
  return result;
}

function textContents(root) {
  return [root.textContent ?? "", ...root.children.map(textContents)].join(" ");
}

test("Scene Config remains native: Atlas no longer exports a tab installer",async()=>{
  // Foundry Scene Configuration owns the Scene Grid, Level, dimensions and
  // native PARTS. Atlas Workspace must not modify that class on module import.
  class SceneConfig {}
  SceneConfig.TABS={sheet:{initial:"basics",tabs:[
    {id:"basics"},{id:"grid"},{id:"levels"},{id:"misc"}
  ]}};
  SceneConfig.PARTS={
    tabs:{template:"tabs"},basics:{template:"basics"},
    grid:{template:"grid"},levels:{template:"levels"},
    misc:{template:"misc"},footer:{template:"footer"}
  };
  const beforeTabs=JSON.stringify(SceneConfig.TABS);
  const beforeParts=JSON.stringify(SceneConfig.PARTS);
  const sceneConfig=await import("../scripts/scene-config.js");
  assert.equal(sceneConfig.registerAtlasSceneTab,undefined,
    "there must be no public Atlas SceneConfig tab installer");
  assert.equal(JSON.stringify(SceneConfig.TABS),beforeTabs);
  assert.equal(JSON.stringify(SceneConfig.PARTS),beforeParts);
  assert.equal(SceneConfig.TABS.sheet.tabs.some(tab=>tab.id==="atlas"),false);
  assert.equal(Object.hasOwn(SceneConfig.PARTS,"atlas"),false);
});

test("Roads plus opens drawing against the configured Scene; no Configure dialog", async () => {
  const previous = { document: globalThis.document, game: globalThis.game, ui: globalThis.ui };
  let mounted = null;
  const nativeRoot = {
    querySelector: selector => selector === "[data-fvtt-atlas-setup]" ? mounted : null,
    appendChild(n) { mounted = n; n.remove = () => { mounted = null; }; }
  };
  const element = { matches: () => false, querySelector: selector =>
    selector === "[data-fvtt-atlas-scene-root]" ? nativeRoot : null };
  const scene = {
    id: "configured", grid: { size: 49, distance: 8, units: "km" },
    getFlag: () => null, canUserModify: () => true
  };
  let begun;
  const actions = {
    begin: (chosen, refresh) => { begun = { chosen, refresh }; },
    draft: () => null, finish() {}, cancel() {}, select() {}, rename() {}, remove() {}
  };
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null }, i18n: { localize: k => k, lang: "en" } };
    globalThis.ui = { notifications: { error: m => { throw Error(m); } } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, actions);
    assert.ok(mounted);
    assert.equal(mounted.attributes.has("data-fvtt-atlas-setup"), true);
    assert.ok(buttons(mounted).length >= 2,
      "empty Atlas controls were not rendered: " + textContents(mounted));
    const plus = buttons(mounted).find(item => item.title === "FVTTATLAS.Roads.Add");
    assert.ok(plus, "Roads has a creation control");
    assert.equal(plus.type, "button");
    await plus.listeners.get("click")({ preventDefault() {} });
    assert.equal(begun.chosen, scene);
    const old = mounted;
    begun.refresh();
    assert.notEqual(mounted, old, "refresh replaces the road panel");
    assert.doesNotMatch(textContents(mounted), /Configure Atlas|Use this Scene as an atlas/);

    globalThis.game.user.isGM = false;
    mounted = null;
    addAtlasRoadsToSceneConfig({ document: scene }, element, actions);
    assert.equal(mounted, null, "players cannot see authoring controls");
  } finally { Object.assign(globalThis, previous); }
});

test("Scene Atlas retains existing editors without a duplicate Workspace launcher", () => {
  const prior = { document: globalThis.document, game: globalThis.game, ui: globalThis.ui };
  let mounted;
  const scene = { id: "launcher-scene", grid: { size: 100, distance: 5, units: "km" },
    getFlag: () => null, canUserModify: () => true };
  const root = { querySelector: () => null, appendChild: child => { mounted = child; } };
  const element = { querySelector: selector =>
    selector === "[data-fvtt-atlas-scene-root]" ? root : null };
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null },
      i18n: { localize: key => key, lang: "en" } };
    globalThis.ui = { notifications: { error: message => { throw Error(message); } } };
    const actions = { begin() {}, draft: () => null,
      openAtlasWorkspace: () => { throw Error("Workspace should launch from Atlas canvas controls"); } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, actions);
    const launch = buttons(mounted).find(item => item.textContent === "Open Atlas Scene Workspace");
    assert.equal(launch, undefined, "Workspace opens only from the GM Atlas canvas toolbar");
    assert.match(textContents(mounted), /FVTTATLAS.Roads.Title/);
    globalThis.game.user.isGM = false;
    mounted = null;
    addAtlasRoadsToSceneConfig({ document: scene }, element, actions);
    assert.equal(mounted, null, "no player authoring launcher");
  } finally { Object.assign(globalThis, prior); }
});

test("a Scene with roads shows select, rename, delete without activation toggles", () => {
  const previous = { document: globalThis.document, game: globalThis.game };
  let mounted = null;
  const nativeRoot = {
    querySelector: () => null, appendChild: n => { mounted = n; }
  };
  const element = { querySelector: selector =>
    selector === "[data-fvtt-atlas-scene-root]" ? nativeRoot : null };
  const scene = {
    id: "filled", grid: { size: 100, distance: 5, units: "mi" },
    canUserModify: () => true,
    getFlag: (_scope, key) => key !== "atlas" ? null : ({
      schemaVersion: 1, revision: 2, enabled: false, calibration: null,
      nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 100, y: 0 }],
      segments: [{ id: "r1", from: "a", to: "b", via: [], name: "North Road", bidirectional: true }]
    })
  };
  let selected;
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null }, i18n: { localize: k => k, lang: "en" } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, {
      begin() {}, draft: () => null, finish() {}, cancel() {},
      select: (scene, id) => { selected = id; }, rename() {}, remove() {}
    });
    assert.ok(buttons(mounted).some(b => b.textContent === "FVTTATLAS.Roads.Anchor"),
      "legacy v1 remains locked behind explicit anchoring");
    assert.match(buttons(mounted).find(b => b.textContent === "FVTTATLAS.Roads.Anchor").textContent,
      /FVTTATLAS.Roads.Anchor/);
    assert.equal(buttons(mounted).filter(b=>b.title==="FVTTATLAS.Roads.Add" && !b.disabled).length,0,
      "legacy v1 cannot add or change roads before anchoring");
    assert.match(textContents(mounted), /North Road/);
    assert.doesNotMatch(textContents(mounted), /Configure Atlas/);
    assert.equal(selected, undefined, "locked legacy roads do not expose edit shortcuts");
  } finally { Object.assign(globalThis, previous); }
});

test("custom Scene sheet gets an in-sheet Misc fallback", () => {
  const previous = { document: globalThis.document, game: globalThis.game };
  let mounted = null;
  const misc = { querySelector: () => null, appendChild: n => { mounted = n; } };
  const element = { matches: () => false, querySelector: selector =>
    selector === '[data-tab="misc"]' ? misc : null };
  const scene = { id: "fallback", grid: { size: 100, distance: 5, units: "ft" },
    getFlag: () => null, canUserModify: () => true };
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null }, i18n: { localize: k => k, lang: "en" } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, {
      begin() {}, draft: () => null, finish() {}, cancel() {}, select() {}, rename() {}, remove() {}
    });
    assert.ok(mounted);
  } finally { Object.assign(globalThis, previous); }
});

test("anchored v2 road list explicitly offers organization before new editing", () => {
  const previous = { document: globalThis.document, game: globalThis.game };
  let mounted = null;
  const nativeRoot = { querySelector: () => null, appendChild: n => { mounted = n; } };
  const element = { querySelector: selector =>
    selector === "[data-fvtt-atlas-scene-root]" ? nativeRoot : null };
  const scene = {
    id: "v2", grid: { size: 100, distance: 5, units: "km" },
    canUserModify: () => true,
    getFlag: (_scope, key) => key !== "atlas" ? null : ({
      schemaVersion: 2, coordinateSpace: "image", revision: 3,
      enabled: true, calibration: null,
      nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 100, y: 0 }],
      segments: [{ id: "r", from: "a", to: "b", via: [], name: "South Road", bidirectional: true }]
    })
  };
  let organizeScene;
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null }, i18n: { localize: k => k, lang: "en" } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, {
      begin() {}, draft: () => null, finish() {}, cancel() {}, select() {}, rename() {}, remove() {},
      organize: chosen => { organizeScene = chosen; }
    });
    assert.ok(buttons(mounted).some(b => b.textContent === "FVTTATLAS.Roads.Organize"),
      "legacy v2 offers explicit organization before editing");
    assert.equal(buttons(mounted)[0].textContent, "FVTTATLAS.Roads.Organize");
    assert.ok(!buttons(mounted).some(b=>b.title==="FVTTATLAS.Roads.Add" && !b.disabled));
    buttons(mounted)[0].listeners.get("click")({ preventDefault() {} });
    assert.equal(organizeScene, scene);
  } finally { Object.assign(globalThis, previous); }
});

test("v3 named roads render once and expanded road tools target the selected road", async () => {
  const previous = { document: globalThis.document, game: globalThis.game };
  let mounted = null;
  const nativeRoot = { querySelector: () => null, appendChild: n => { mounted = n; } };
  const element = { querySelector: sel => sel === "[data-fvtt-atlas-scene-root]" ? nativeRoot : null };
  const scene = { id: "v3", grid: { size: 100, distance: 5, units: "km" },
    canUserModify: () => true, getFlag: (_scope, key) => key !== "atlas" ? null : ({
      schemaVersion: 3, coordinateSpace: "image", revision: 1, enabled: true,
      calibration: null,
      nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 50, y: 0 },
        { id: "c", x: 100, y: 0 }, { id: "d", x: 50, y: 70 }],
      roads: [{ id: "old", name: "Main Road" }, { id: "new", name: "Spur" }],
      segments: [
        { id: "a1", roadId: "old", from: "a", to: "b", via: [], bidirectional: true },
        { id: "a2", roadId: "old", from: "b", to: "c", via: [], bidirectional: true },
        { id: "s1", roadId: "new", from: "b", to: "d", via: [], bidirectional: true }
      ]
    }) };
  const rows = () => {
    const result = [];
    const visit = n => { if (n.attributes?.has("data-atlas-road-id")) result.push(n);
      for (const child of n.children ?? []) visit(child); };
    visit(mounted); return result;
  };
  let editedId, mergedId, connectionScene;
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null },
      i18n: { localize: k => k, lang: "en" } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, {
      begin() {}, draft: () => null, select() {}, rename() {}, remove() {},
      beginPointEdit: (_scene, id) => { editedId = id; },
      merge: (_scene, road) => { mergedId = road.id; },
      beginJunction: selected => { connectionScene = selected; }
    });
    assert.deepEqual(rows().map(row => row.attributes.get("data-atlas-road-id")), ["old", "new"]);
    const primary = rows()[0];
    primary.open = true;
    primary.listeners.get("toggle")();
    const controls = buttons(primary);
    for (const title of ["Road settings", "Edit road", "Add connection",
      "Merge connected roads", "Delete road"])
      assert.ok(controls.some(b => b.title === title), title + " is available when expanded");
    await controls.find(b => b.title === "Edit road").listeners.get("click")({ preventDefault() {} });
    await controls.find(b => b.title === "Merge connected roads").listeners.get("click")({ preventDefault() {} });
    await controls.find(b => b.title === "Add connection").listeners.get("click")({ preventDefault() {} });
    assert.deepEqual([editedId, mergedId], ["old", "old"]);
    assert.equal(connectionScene, scene);
    assert.equal(rows().length, 2, "opening tools does not duplicate road entries");
  } finally { Object.assign(globalThis, previous); }
});

test("focused Workspace Roads panel shares real road commands without building unrelated panels", async () => {
  const previous = { document: globalThis.document, game: globalThis.game, ui: globalThis.ui };
  const scene = { id: "workspace-roads", grid: { size: 100, distance: 5, units: "km" },
    canUserModify: () => true, getFlag: (_scope, key) => key !== "atlas" ? null : ({
      schemaVersion: 3, coordinateSpace: "image", revision: 1, enabled: true,
      calibration: null,
      nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 100, y: 0 }],
      roads: [{ id: "main", name: "River Road" }],
      segments: [{ id: "s", roadId: "main", from: "a", to: "b", via: [], bidirectional: true }]
    }) };
  let began, edited, linked;
  const actions = { draft: () => null, begin: chosen => { began = chosen; },
    beginPointEdit: (_scene, id) => { edited = id; },
    beginJunction: chosen => { linked = chosen; } };
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => null },
      i18n: { localize: key => key, lang: "en" } };
    globalThis.ui = { notifications: { error: message => { throw Error(message); } } };
    const panel = createAtlasRoadsPanel(scene, actions, () => {});
    assert.match(textContents(panel), /River Road/);
    assert.doesNotMatch(textContents(panel), /Manual exploration|Territories & custom native Regions/);
    assert.equal(buttons(panel).filter(item => item.textContent === "+").length, 1);
    const add = buttons(panel).find(item => item.textContent === "+");
    await add.listeners.get("click")({ preventDefault() {} });
    assert.equal(began, scene);
    const road = (function find(root) {
      if (root.attributes?.get("data-atlas-road-id") === "main") return root;
      for (const child of root.children ?? []) { const hit = find(child); if (hit) return hit; }
      return null;
    })(panel);
    assert.ok(road);
    road.open = true;
    road.listeners.get("toggle")();
    const controls = buttons(road);
    for (const title of ["Road settings", "Edit road", "Add connection", "Delete road"])
      assert.ok(controls.some(item => item.title === title));
    await controls.find(item => item.title === "Edit road")
      .listeners.get("click")({ preventDefault() {} });
    await controls.find(item => item.title === "Add connection")
      .listeners.get("click")({ preventDefault() {} });
    assert.equal(edited, "main");
    assert.equal(linked, scene);
    globalThis.game.user.isGM = false;
    assert.throws(() => createAtlasRoadsPanel(scene, actions, () => {}),
      /Only a Scene-authorized GM/);
  } finally { Object.assign(globalThis, previous); }
});

test("standalone Topology panel reads native Levels without writing them", () => {
  const previous = { document: globalThis.document, game: globalThis.game };
  try {
    globalThis.document = { createElement: tag => new Element(tag),
      createTextNode: text => ({ textContent: text, children: [] }) };
    globalThis.game = { user: { isGM: true }, settings: { get: () => true } };
    let writes = 0;
    const scene = { id: "native-topology", levels: { contents: [] },
      canUserModify: () => true, getFlag: () => false,
      setFlag: () => { writes++; } };
    const panel = createAtlasTopologyPanel(scene, () => {});
    assert.match(textContents(panel), /Native Scene Levels/);
    assert.equal(writes, 0, "rendering does not opt in to native Level writes");
    globalThis.game.user.isGM = false;
    assert.throws(() => createAtlasTopologyPanel(scene, () => {}), /Scene-authorized GM/);
  } finally { Object.assign(globalThis, previous); }
});

test("Workspace Roads shows a geographic multi-territory directory, not the flat Road picker", async()=>{
  const previous={document:globalThis.document,game:globalThis.game,canvas:globalThis.canvas};
  try {
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},settings:{get:()=>null},
      i18n:{localize:key=>key,lang:"en"}};
    const atlas={schemaVersion:3,coordinateSpace:"image",revision:1,enabled:true,
      calibration:null,nodes:[{id:"a",x:0,y:10},{id:"b",x:100,y:10},
        {id:"c",x:0,y:200},{id:"d",x:100,y:200}],
      roads:[{id:"bridge",name:"Millstone-Dirwest Road"},
        {id:"ocean",name:"Nix Ocean Route"}],
      segments:[{id:"bridge-segment",roadId:"bridge",from:"a",to:"b",via:[],bidirectional:true},
        {id:"ocean-segment",roadId:"ocean",from:"c",to:"d",via:[],bidirectional:true}]};
    const geographic=(id,name,kind,parentRegionId,points)=>({id,name,
      shapes:[{type:"polygon",points}],behaviors:[],hidden:false,
      getFlag:(_scope,key)=>key==="atlas"?{schemaVersion:1,linked:true}:
        key==="territoryGeography"?{schemaVersion:1,kind,parentRegionId,roadOverrides:{}}:null});
    const regions=[geographic("valecor","Valecor","continent",null,
      [0,0,150,0,150,100,0,100]),
    geographic("dirwest","Dirwest","city","valecor",[60,0,120,0,120,50,60,50]),
    geographic("millstone","Millstone","city","valecor",[0,0,40,0,40,50,0,50])];
    const scene={id:"geographic-roads",regions,
      canUserModify:()=>true,getFlag:(_scope,key)=>key==="atlas"?atlas:null};
    globalThis.canvas={scene,ready:true,dimensions:{sceneX:0,sceneY:0,size:100}};
    const actions={draft:()=>null,begin() {}};
    let panel;
    const refresh=()=>{panel=createAtlasRoadsPanel(scene,actions,refresh);};
    refresh();
    assert.match(textContents(panel),/Valecor · Continent/);
    assert.match(textContents(panel),/Dirwest · City/);
    assert.doesNotMatch(textContents(panel),/Show road/);
    const rowIds=()=>{
      const found=[];
      const scan=entry=>{if(entry.attributes?.has("data-atlas-road-id"))
        found.push(entry.attributes.get("data-atlas-road-id"));
        for(const child of entry.children??[])scan(child);};
      scan(panel);return found;
    };
    assert.deepEqual(rowIds(),["bridge","ocean"]);
    const choose=caption=>buttons(panel).find(item=>item.textContent?.startsWith(caption));
    await choose("Dirwest · City").listeners.get("click")({preventDefault(){}});
    assert.deepEqual(rowIds(),["bridge"]);
    await choose("Millstone · City").listeners.get("click")({preventDefault(){}});
    assert.deepEqual(rowIds(),["bridge"],"same Road belongs to both City directories");
    await choose("Unclassified").listeners.get("click")({preventDefault(){}});
    assert.deepEqual(rowIds(),["ocean"]);
    await choose("All Roads").listeners.get("click")({preventDefault(){}});
    assert.deepEqual(rowIds(),["bridge","ocean"]);
  } finally {Object.assign(globalThis,previous);}
});

test("connection picking and point edits stay in the road authoring controls", async () => {
  const previous = { document: globalThis.document, game: globalThis.game };
  let mounted = null;
  const nativeRoot = { querySelector: () => null, appendChild: n => { mounted = n; } };
  const element = { querySelector: sel => sel === "[data-fvtt-atlas-scene-root]" ? nativeRoot : null };
  const scene = { id: "connection-controls", grid: { size: 100, distance: 5, units: "km" },
    canUserModify: () => true, getFlag: (_scope, key) => key !== "atlas" ? null : ({
      schemaVersion: 3, coordinateSpace: "image", revision: 1, enabled: true,
      calibration: null, nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 100, y: 0 }],
      roads: [{ id: "main", name: "Main" }],
      segments: [{ id: "s1", roadId: "main", from: "a", to: "b", via: [], bidirectional: true }]
    }) };
  const roadControls = () => mounted.children.find(child => child.tag === "fieldset" &&
    textContents(child).includes("FVTTATLAS.Roads.Title"));
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true }, i18n: { localize: k => k, lang: "en" } };
    let state = { mode: "junction", points: 0 };
    let canceled = 0, saved = 0, undone = 0;
    const actions = { begin() {}, draft: () => state, select() {}, rename() {}, remove() {},
      cancel: () => { canceled++; }, finish: () => { saved++; },
      undo: () => { undone++; } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, actions);
    assert.ok(buttons(roadControls()).some(b => b.textContent === "Cancel"),
      "connection cancellation belongs in the Roads panel");
    state = { mode: "points", source: "junction", dirty: true, canUndo: true };
    addAtlasRoadsToSceneConfig({ document: scene }, element, actions);
    const controls = buttons(roadControls());
    for (const name of ["Save", "Undo", "Cancel"]) {
      const action = controls.find(b => b.textContent === name);
      assert.ok(action, name + " is available during connection-point editing");
      await action.listeners.get("click")({ preventDefault() {} });
    }
    assert.deepEqual([saved, undone, canceled], [1, 1, 1]);
  } finally { Object.assign(globalThis, previous); }
});

test("Junctions list excludes plain subdivisions, supports one-hop filters and caps long results", () => {
 const previous={document:globalThis.document,game:globalThis.game};
 let mounted=null;
 const nativeRoot={querySelector:()=>null,appendChild:n=>{mounted=n;}};
 const element={querySelector:sel=>sel==='[data-fvtt-atlas-scene-root]'?nativeRoot:null};
 const nodes=Array.from({length:32},(_,i)=>({id:"n"+i,x:i*20,y:0}));
 const branches=Array.from({length:30},(_,i)=>({id:"b"+i,x:(i+1)*20,y:40}));
 const segments=Array.from({length:31},(_,i)=>({
   id:"seg"+i,roadId:"road",from:"n"+i,to:"n"+(i+1),
   via:[],bidirectional:true
 }));
 segments.push(...branches.map((node,i)=>({
   id:"spur"+i,roadId:"road",from:"n"+(i+1),to:node.id,
   via:[],bidirectional:true
 })));
 const scene={id:"big-junctions",grid:{size:100,distance:5,units:"mi"},
   canUserModify:()=>true,getFlag:(_scope,key)=>key!=="atlas"?null:({
     schemaVersion:3,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
     roads:[{id:"road",name:"Long Road"}],
     nodes:[...nodes,...branches,{id:"unused",x:1000,y:1000}],segments
   })};
 try {
  globalThis.document={createElement:tag=>new Element(tag)};
  globalThis.game={user:{isGM:true},i18n:{localize:k=>k,lang:"en"}};
  addAtlasRoadsToSceneConfig({document:scene},element,{
   begin(){},draft:()=>null,select(){},rename(){},remove(){},selectJunction(){}
  });
  const rows=[];
  const scan=v=>{if(v.attributes?.has("data-atlas-junction-id"))rows.push(v);
    v.children?.forEach(scan);};
  scan(mounted);
  assert.equal(rows.length,0,"old internal junction ID list is no longer exposed");
  assert.match(textContents(mounted),/Long Road/);
  assert.doesNotMatch(textContents(mounted),/FVTTATLAS.Junctions.Recent/);
 } finally {Object.assign(globalThis,previous);}
});

test("the named-road picker filters and restores all roads", () => {
 const previous={document:globalThis.document,game:globalThis.game};
 let mounted=null;
 const nativeRoot={querySelector:()=>null,appendChild:n=>{
   mounted=n;n.remove=()=>{mounted=null;};}};
 const element={querySelector:sel=>sel==='[data-fvtt-atlas-scene-root]'?nativeRoot:null};
 const graph={
  schemaVersion:3,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
  roads:[{id:"main",name:"Main"},{id:"spur",name:"Spur"},{id:"other",name:"Other"},
    {id:"remote",name:"Remote"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:50,y:0},{id:"c",x:100,y:0},
    {id:"d",x:50,y:60},{id:"e",x:100,y:60},
    {id:"r1",x:200,y:0},{id:"r2",x:230,y:0},
    {id:"r3",x:260,y:0},{id:"r4",x:230,y:40}],
  segments:[
    ["m1","main","a","b"],["m2","main","b","c"],
    ["s","spur","b","d"],["o","other","d","e"],
    ["r1s","remote","r1","r2"],["r2s","remote","r2","r3"],
    ["r3s","remote","r2","r4"]
  ].map(([id,roadId,from,to])=>({id,roadId,from,to,via:[],bidirectional:true}))
 };
 const scene={id:"filter-scene",grid:{size:100,distance:5,units:"mi"},
   canUserModify:()=>true,getFlag:(_scope,key)=>key!=="atlas"?null:graph};
 const rows=()=>{const result=[];const scan=n=>{if(n.attributes?.has("data-atlas-road-id"))
   result.push(n.attributes.get("data-atlas-road-id"));n.children?.forEach(scan);};
   scan(mounted);return result;};
 const selects=()=>{const list=[];const scan=n=>{if(n.tag==="select")list.push(n);
   n.children?.forEach(scan);};scan(mounted);return list;};
 try {
   globalThis.document={createElement:tag=>new Element(tag)};
   globalThis.game={user:{isGM:true},i18n:{localize:k=>k,lang:"en"}};
   const actions={begin(){},draft:()=>null,select(){},rename(){},remove(){}};
   addAtlasRoadsToSceneConfig({document:scene,rendered:true},element,actions);
   assert.deepEqual(rows(),["main","spur","other","remote"],
     "all named roads are initially visible");
   let controls=selects();assert.ok(controls.length>=1);
   controls[0].value="remote";controls[0].listeners.get("change")();
   assert.deepEqual(rows(),["remote"],"selection filters named roads");
   controls=selects();controls[0].value="";controls[0].listeners.get("change")();
   assert.deepEqual(rows(),["main","spur","other","remote"],
     "All roads restores the list");
 } finally {Object.assign(globalThis,previous);}
});

test("v0.2.18 downstream filters share selected, direct-neighbor and scene-wide road scope",()=>{
 const atlas={
   roads:[{id:"main"},{id:"spur"},{id:"other"},{id:"remote"}],
   segments:[
     {roadId:"main",from:"a",to:"b"},
     {roadId:"spur",from:"b",to:"c"},
     {roadId:"other",from:"c",to:"d"},
     {roadId:"remote",from:"x",to:"y"}
   ]
 };
 assert.deepEqual([...filteredRoadIds(atlas,{roadId:"main",scope:"selected"})],["main"]);
 assert.deepEqual([...filteredRoadIds(atlas,{roadId:"main",scope:"connected"})],
   ["main","spur"]);
 assert.deepEqual([...filteredRoadIds(atlas,{roadId:"main",scope:"scene"})],
   ["main","spur","other","remote"]);
 assert.deepEqual([...filteredRoadIds(atlas,{roadId:"deleted",scope:"selected"})],[]);
});

test("native Region creation is offered from a road without legacy inline cost controls",()=>{
 const saved={document:globalThis.document,game:globalThis.game,
   CONFIG:globalThis.CONFIG,ui:globalThis.ui};
 class NativeModel {
   static schema={fields:{difficulties:{}}};
   constructor(data){this.data=data;}
   validate(){return true;}
   toObject(){return structuredClone(this.data);}
 }
 const preset={
   id:"land-stone",mode:"land",name:"Stone Road",color:"#9CA3AF",
   movementCostMultiplier:1,movementCosts:{walk:1.5}
 };
 const world={schemaVersion:4,presets:[preset]};
 const atlas={
   schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
   roads:[{id:"bridge",name:"Stone Bridge",travelPresetId:"land-stone"}],
   nodes:[{id:"n1",x:0,y:0},{id:"n2",x:100,y:0}],
   segments:[{id:"edge",roadId:"bridge",from:"n1",to:"n2",
     via:[],bidirectional:true}],
   checkpoints:[
     {id:"c1",roadId:"bridge",nodeId:"n1",name:"East",elevationMeters:0},
     {id:"c2",roadId:"bridge",nodeId:"n2",name:"West",elevationMeters:5}
   ]
 };
 const scene={id:"opt-in-scene",grid:{size:100,distance:5,units:"ft"},
   regions:new Map(),canUserModify:()=>true,getFlag:(_scope,key)=>key!=="atlas"?null:atlas};
 let mounted=null;
 const nativeRoot={querySelector:()=>null,appendChild:element=>{
   mounted=element;element.remove=()=>{mounted=null;};
 }};
 const element={querySelector:selector=>
   selector==="[data-fvtt-atlas-scene-root]"?nativeRoot:null};
 const visit=(root,predicate)=>{
   if(predicate(root))return root;
   for(const child of root.children??[]){
     const match=visit(child,predicate);
     if(match)return match;
   }
   return null;
 };
 try {
   globalThis.document={createElement:tag=>new Element(tag)};
   globalThis.game={user:{isGM:true},
     settings:{get:(_scope,key)=>key==="corridorTravelPresets"?world:undefined},
     i18n:{localize:k=>k,lang:"en"}};
   globalThis.CONFIG={
     RegionBehavior:{dataModels:{modifyMovementCost:NativeModel}},
     Token:{movement:{actions:{walk:{label:"Walk"}}}}
   };
   globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
   const actions={draft:()=>null,begin(){},select(){},rename(){},remove(){},
     generateRegion(){}};
   addAtlasRoadsToSceneConfig({document:scene,rendered:true},element,actions);
   assert.ok(mounted);
   const road=visit(mounted,e=>e.attributes?.get("data-atlas-road-id")==="bridge");
    assert.ok(road,"the configured road is listed");
    road.open=true;road.listeners.get("toggle")();
   assert.ok(visit(road,e=>e.tag==="button"&&e.title==="Road settings"),
      "current road settings remain available");
   assert.ok(visit(road,e=>e.tag==="button"&&e.title==="Add Terrain Region"),
      "native Region generation is reached from the road, not an embedded Scene form");
    assert.doesNotMatch(textContents(mounted),/perMode is not defined/);
  } finally {
   for(const [key,value] of Object.entries(saved))globalThis[key]=value;
 }
});

test("Region generator submits the displayed corridor half-width without a stale width reference",async()=>{
  const saved={document:globalThis.document,game:globalThis.game,
    CONFIG:globalThis.CONFIG,ui:globalThis.ui,window:globalThis.window,
    canvas:globalThis.canvas};
  const base=globalThis.foundry.applications.api.ApplicationV2.prototype;
  const previousRender=base.render,previousClose=base.close;
  const previousInstances=globalThis.foundry.applications.instances;
  const apps=new Map();
  const framed=(minimized=false)=>({rendered:true,hasFrame:true,minimized,
    async minimize(){this.minimized=true;},async maximize(){this.minimized=false;}});
  const other=framed(),preMinimized=framed(true);
  apps.set("other",other);apps.set("pre",preMinimized);
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  let generator=null,pickDock=null;
  const errors=[];
  const submissions=[];
  const located=[];
  const atlas={schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,
    calibration:null,
    roads:[{id:"road",name:"Sea Route",travelPresetId:"water-calm"}],
    nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0}],
    segments:[{id:"segment",roadId:"road",from:"a",to:"b",via:[],bidirectional:true}],
    checkpoints:[
      {id:"start",roadId:"road",nodeId:"a",name:"Deep Sea",elevationMeters:null},
      {id:"end",roadId:"road",nodeId:"b",name:"Deep sea",elevationMeters:null}
    ]};
  const scene={id:"width-regression",grid:{size:100,distance:5,units:"mi"},
    regions:{contents:[],values:()=>[].values(),[Symbol.iterator]:function*(){}},
    getFlag:(_scope,key)=>key==="atlas"?atlas:null};
  const visit=(root,predicate)=>{
    if(predicate(root))return root;
    for(const child of root.children??[]){const found=visit(child,predicate);if(found)return found;}
    return null;
  };
  try{
    base.render=function(){
      if(this.terrainPick)return this._renderHTML().then(root=>{
        pickDock=this;this.element=root;globalThis.document.body.append(root);return this;
      });
      generator=this;
      if(!apps.has(this)){Object.assign(this,framed());apps.set(this,this);}
      return this;
    };
    base.close=function(){
      if(this.terrainPick){this.element?.remove();this._onClose();}
      else this.rendered=false;
      return Promise.resolve(this);
    };
    globalThis.foundry.applications.instances=apps;
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.document.body=new Element("body");
    globalThis.window={innerWidth:1280,innerHeight:900};
    globalThis.game={user:{isGM:true},users:[],
      settings:{get:()=>null},i18n:{localize:key=>key,lang:"en"}};
    globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:class{
      static schema={fields:{difficulties:{}}};
      constructor(data){this.data=data;}
      validate(){return true;}
      toObject(){return this.data;}
    }}},Token:{movement:{actions:{
      walk:{label:"Walk"},fly:{label:"Fly"},swim:{label:"Swim"},burrow:{label:"Burrow"}
    }}}};
    globalThis.ui={notifications:{error:message=>errors.push(message)}};
    openAtlasRegionGenerator(scene,"road",{draft:()=>null,selectCheckpoint:(_scene,id)=>located.push(id),generateRegion:(_scene,settings)=>{
      submissions.push(settings);
    }},()=>{});
    assert.ok(generator,"native Region generator window opened");
    let body=await generator._renderHTML();
    const click=async b=>b.listeners.get("click")({preventDefault(){},stopPropagation(){}});
    await click(buttons(body).find(b=>b.title==="Locate Deep Sea"));
    assert.deepEqual(located,["start"]);
    const markerSelect=visit(body,e=>e.tag==="select"&&e.children?.some(c=>c.value==="start")&&e.children?.some(c=>c.value==="end"));
    assert.ok(markerSelect);
    markerSelect.value="end";markerSelect.listeners.get("change")();
    body=await generator._renderHTML();
    await click(buttons(body).find(b=>b.title==="Locate Deep sea"));
    assert.deepEqual(located,["start","end"]);
    markerSelect.value="start";markerSelect.listeners.get("change")();
    body=await generator._renderHTML();
    const shape=visit(body,e=>e.tag==="select"&&e.children?.some(option=>
      option.value==="corridor"));
    assert.ok(shape,"the native Region shape selector is rendered");
    shape.value="corridor";
    shape.listeners.get("change")();
    body=await generator._renderHTML();
    assert.match(textContents(body),/Start node/);
    assert.ok(buttons(body).some(b=>b.attributes?.get("aria-label")==="Choose start node on map"));
    assert.match(textContents(body),/End node/);
    assert.ok(buttons(body).some(b=>b.attributes?.get("aria-label")==="Choose end node on map"));
    assert.doesNotMatch(textContents(body),/From Map Marker|To Map Marker|Terrain anchor/);
    let save=visit(body,e=>e.tag==="button"&&e.textContent==="Save Terrain");
    assert.ok(save?.disabled,"unselected Along road anchors keep Save disabled");
    assert.doesNotMatch(textContents(body),/Saving is enabled in the next build/);
    const areaChoice=visit(body,e=>e.tag==="select"&&e.children?.some(c=>c.value==="checkpoint"));
    areaChoice.value="checkpoint";areaChoice.listeners.get("change")();
    body=await generator._renderHTML();
    const areaShape=visit(body,e=>e.tag==="select"&&
      e.children?.some(c=>c.value==="grid")&&e.children?.some(c=>c.value==="linear"));
    assert.ok(areaShape,"Grid cells and Linear are the only new area choices");
    assert.equal(areaShape.children.length,2);
    const ring=visit(body,e=>e.tag==="input"&&e.type==="range"&&
      e.attributes?.get("aria-label")?.includes("Rings around the center cell"));
    assert.ok(ring,"Grid cells uses shared slider/number control");
    assert.equal(ring.min,"0");assert.equal(ring.max,"8");
    ring.value="3";ring.listeners.get("input")();
    assert.match(textContents(body),/across/);
    save=visit(body,e=>e.tag==="button"&&e.textContent==="Save Terrain");
    assert.ok(save?.disabled);
    areaShape.value="linear";areaShape.listeners.get("change")();
    body=await generator._renderHTML();
    assert.match(textContents(body),/Length/);
    assert.doesNotMatch(textContents(body),/Width: 0.5 cells each side/);
    assert.doesNotMatch(textContents(body),
      /Overlapping native Terrain effects|Unsupported native movement actions|All costs are ×1/);
    const allVisible=(root,predicate)=>{
      const seen=new Set(),found=[];
      const walk=item=>{
        if(seen.has(item))return;seen.add(item);
        if(predicate(item))found.push(item);
        for(const child of item.children??[])walk(child);
      };walk(root);return found;
    };
    assert.equal(allVisible(body,e=>e.textContent==="Saving is enabled in the next build").length,0,
      "B4a removes the general lock message");
    const lengthRange=visit(body,e=>e.tag==="input"&&e.type==="range"&&
      e.attributes?.get("aria-label")==="Length slider");
    const lengthNumber=visit(body,e=>e.tag==="input"&&e.type==="number"&&
      e.attributes?.get("aria-label")==="Length number");
    assert.ok(lengthRange&&lengthNumber,"Linear length shares range and number");
    assert.equal(lengthRange.min,"0.5","slider starts at 0.1 native Scene cells");
    assert.equal(lengthRange.max,"50","slider ends at 10 native Scene cells");
    assert.equal(lengthNumber.max,"200","number can reach 40 cells under v2 validator");
    const fieldRows=[];
    const collectRows=e=>{
      if(String(e.className??"").includes("atlas-terrain-field-row"))
        fieldRows.push(textContents(e).trim());
      for(const child of e.children??[])collectRows(child);
    };
    collectRows(body);
    assert.deepEqual(fieldRows.slice(0,5).map(text=>
      ["Name","Terrain coverage","Map Marker","Area shape","Length"].find(
        label=>text.startsWith(label))),[
      "Name","Terrain coverage","Map Marker","Area shape","Length"]);
    assert.match(fieldRows[4],/≈ 2 cells/);
    assert.doesNotMatch(textContents(body),/Reach each side/);
    assert.doesNotMatch(textContents(body),/Diamond|Square/);
    assert.doesNotMatch(textContents(body),/Show road nodes|Map overlay/);
    assert.doesNotMatch(textContents(body),/Terrain anchor|Center node/);
    assert.match(textContents(body),/Map Marker/);
    assert.ok(buttons(body).some(b=>b.textContent==="Pick on map"));
    assert.equal(visit(body,e=>e.tag==="select"&&e.children?.some(c=>c.value==="a")),
      null,"Road-node IDs never appear in a selector");
    const rows=body.children?.flatMap(section=>section.children??[])??[];
    assert.ok(rows.length>0);
    const kindChoice=visit(body,e=>e.tag==="select"&&
      e.children?.some(c=>c.value==="corridor")&&e.children?.some(c=>c.value==="checkpoint"));
    kindChoice.value="corridor";kindChoice.listeners.get("change")();
    body=await generator._renderHTML();
    assert.match(textContents(body),/Start node/);
    assert.ok(buttons(body).some(b=>b.attributes?.get("aria-label")==="Choose start node on map"));
    assert.match(textContents(body),/End node/);
    assert.ok(buttons(body).some(b=>b.attributes?.get("aria-label")==="Choose end node on map"));
    const unchosenName=visit(body,e=>e.tag==="input"&&
      e.attributes?.get("aria-label")==="Terrain name");
    assert.equal(unchosenName?.value??"","",
      "new node-anchored Terrain remains unnamed until both endpoints are picked");
    assert.doesNotMatch(textContents(body),/→ Road node/);
    assert.equal(submissions.length,0,"previewing does not write a new v2 Region");
    // The directory also shows markers incident to another road's segments.
    // That does not make them authored anchors of the other road.
    atlas.roads.push({id:"other",name:"Other Road"});
    atlas.nodes.push({id:"c",x:50,y:100});
    atlas.segments.push(
      {id:"other1",roadId:"other",from:"a",to:"c",via:[],bidirectional:true},
      {id:"other2",roadId:"other",from:"c",to:"b",via:[],bidirectional:true});
    await generator.close();
    openAtlasRegionGenerator(scene,"other",{draft:()=>null},()=>{});
    body=await generator._renderHTML();
    assert.doesNotMatch(textContents(body),/Terrain anchor|Center node/);
    assert.match(textContents(body),/Map Marker/);
    assert.ok(visit(body,e=>e.tag==="button"&&e.textContent==="Save Terrain")?.disabled);
    const chooseCoverage=visit(body,e=>e.tag==="select"&&e.children?.some(c=>c.value==="corridor"));
    chooseCoverage.value="corridor";chooseCoverage.listeners.get("change")();
    body=await generator._renderHTML();
    assert.equal(submissions.length,0,"unapproved v2 previews do not write a Region");
    // H28 Pick on map owns the canvas click and never touches Token/Region/Scene.
    const canvasListeners=new Map(),keyListeners=new Map(),classes=new Set();
    const activePointerBindings=new Set();
    const actualCanvasTarget=new EventTarget();
    const canvasEl={
      addEventListener:(name,handler,capture)=>{
        if(name==="pointerdown")activePointerBindings.add(handler);
        canvasListeners.set(name,handler);
        actualCanvasTarget.addEventListener(name,handler,{capture});
      },
      removeEventListener:(name,handler,capture)=>{
        if(name==="pointerdown")activePointerBindings.delete(handler);
        if(canvasListeners.get(name)===handler)canvasListeners.delete(name);
        actualCanvasTarget.removeEventListener(name,handler,{capture});
      },
      dispatchEvent:event=>actualCanvasTarget.dispatchEvent(event),
      classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}
    };
    const dispatchPointer=(x,y,when)=>{
      const event=new Event("pointerdown",{cancelable:true,bubbles:true});
      Object.defineProperties(event,{
        button:{value:0},clientX:{value:x},clientY:{value:y},
        timeStamp:{value:when}
      });
      canvasEl.dispatchEvent(event);
      return event;
    };
    scene.canUserModify=()=>true;
    globalThis.canvas={ready:true,scene,stage:{scale:{x:1}},
      dimensions:{sceneX:0,sceneY:0},app:{canvas:canvasEl},
      canvasCoordinatesFromClient:({x,y})=>({x,y})};
    globalThis.window.addEventListener=(name,handler,capture)=>{
      assert.equal(capture,true,"Escape must be captured on window before Foundry");
      keyListeners.set(name,handler);
    };
    globalThis.window.removeEventListener=(name,handler,capture)=>{
      assert.equal(capture,true);
      if(keyListeners.get(name)===handler)keyListeners.delete(name);
    };
    const pick=buttons(body).find(b=>b.attributes?.get("aria-label")==="Change node"||
      b.attributes?.get("aria-label")==="Choose start node on map");
    assert.ok(pick,"Road-node anchors offer a legible Choose node button");
    await pick.listeners.get("click")({preventDefault(){},stopPropagation(){}});
    assert.ok(canvasListeners.has("pointerdown"));
    assert.ok(canvasListeners.has("dblclick"));
    assert.ok(classes.has("atlas-terrain-pick-active"));
    const pickPanels=()=>globalThis.document.body.children.filter(e=>
      String(e.className??"").includes("atlas-terrain-pick-panel"));
    const shortcutKeys=panel=>{
      const list=visit(panel,e=>String(e.className??"").includes("atlas-road-editor-gestures"));
      return list.children.map(row=>row.children[0].textContent);
    };
    assert.equal(pickPanels().length,1);
    assert.deepEqual(pickDock.position,{width:360,height:"auto",left:24,top:90});
    assert.equal(generator.minimized,true,"Terrain owner is minimized, not closed");
    assert.equal(other.minimized,true);
    assert.equal(preMinimized.minimized,true);
    assert.equal(pickPanels()[0].attributes.get("aria-label"),"Pick start node");
    assert.deepEqual(shortcutKeys(pickPanels()[0]),["Click","Double-click","Esc"]);
    let interrupted=false;
    canvasListeners.get("pointerdown")({
      button:0,clientX:50,clientY:100,preventDefault(){},
      stopImmediatePropagation(){interrupted=true;}
    });
    assert.equal(interrupted,true,"map pick blocks native Token/object handlers");
    body=await generator._renderHTML();
    const oneNodeName=visit(body,e=>e.tag==="input"&&
      e.attributes?.get("aria-label")==="Terrain name");
    assert.equal(oneNodeName?.value??"","",
      "choosing only one endpoint must not generate a placeholder name");
    const selectedRow=(()=> {
      const visitRow=root=>{
        if(String(root.className??"").includes("atlas-terrain-field-row")&&
           root.children?.[0]?.textContent==="Start node")return root;
        for(const child of root.children??[]){
          const match=visitRow(child);if(match)return match;
        }
        return null;
      };
      return visitRow(body);
    })();
    assert.ok(selectedRow,"Start node row exists");
    assert.equal(selectedRow.children.length,2,"caption above the full-width controls");
    assert.ok(selectedRow.className.includes("form-group"),
      "Terrain selected node uses the same native stacked field as Road Settings");
    assert.ok(!selectedRow.className.includes("atlas-settings-field-grid"),
      "Terrain no longer creates the caption-left 1fr/1.5fr grid");
    assert.equal(selectedRow.children[0].textContent,"Start node");
    const control=selectedRow.children[1];
    assert.equal(control.children.length,2,"identity 3/4 and action icons 1/4");
    assert.ok(control.className.includes("atlas-terrain-pick-split"));
    const [identity,actions]=control.children;
    assert.equal(identity.children.length,2);
    assert.equal(actions.children.length,2);
    const [chosen,locate]=identity.children;
    const [change,clear]=actions.children;
    assert.ok(chosen.className.includes("atlas-terrain-selected-node"));
    assert.equal(chosen.attributes.get("title"),chosen.textContent,
      "long label is available as full text tooltip");
    assert.match(locate.attributes.get("aria-label")??locate.title??"",/Locate/);
    assert.equal(change.attributes.get("aria-label")??change.title,"Change node");
    assert.match(clear.attributes.get("aria-label")??clear.title??"",/Clear start node/);
    assert.equal(canvasListeners.has("pointerdown"),false,"one pick ends the mode");
    assert.equal(classes.size,0,"crosshair is restored");
    await settle();
    assert.equal(generator.minimized,false,"successful pick restores the same Terrain owner");
    assert.equal(other.minimized,false);assert.equal(preMinimized.minimized,true);
    assert.equal(submissions.length,0,"Pick must not create a Region");
    body=await generator._renderHTML();
    await buttons(body).find(b=>b.attributes?.get("aria-label")==="Change node"||
      b.attributes?.get("aria-label")==="Choose start node on map")
      .listeners.get("click")({preventDefault(){},stopPropagation(){}});
    assert.ok(canvasListeners.has("pointerdown"));
    let escapeStopped=false,escapePrevented=false;
    keyListeners.get("keydown")({key:"Escape",preventDefault(){escapePrevented=true;},
      stopImmediatePropagation(){escapeStopped=true;}});
    assert.ok(escapeStopped&&escapePrevented,"Escape is consumed before native close-windows");
    assert.equal(canvasListeners.has("pointerdown"),false,"Escape detaches listener");
    assert.equal(pickPanels().length,0,"Escape also removes the floating shortcuts");
    await settle();assert.equal(generator.minimized,false);assert.equal(other.minimized,false);
    assert.equal(preMinimized.minimized,true);
    assert.equal(keyListeners.has("keydown"),false,"Escape restores key handling");
    assert.equal(submissions.length,0,"neither pick nor cancel writes native data");
    // H28-3: picking a Road interior stages an unsaved node in the list.
    body=await generator._renderHTML();
    await buttons(body).find(b=>b.attributes?.get("aria-label")==="Change node"||
      b.attributes?.get("aria-label")==="Choose start node on map")
      .listeners.get("click")({preventDefault(){},stopPropagation(){}});
    const firstDown=dispatchPointer(25,50,1000);
    assert.ok(firstDown.defaultPrevented,
      "real pointer event must be consumed before Foundry Token handlers");
    assert.ok(canvasListeners.has("pointerdown"),
      "single-click on a plain road must remain in pick mode");
    dispatchPointer(26,50,1180);
    assert.equal(canvasListeners.has("pointerdown"),false,
      "two real pointer-down events stage a node without a dblclick event");
    assert.equal(activePointerBindings.size,0,
      "successful selection detaches every historical canvas capture listener");
    assert.equal(pickPanels().length,0,"successful node pick removes the panel");
    body=await generator._renderHTML();
    assert.match(textContents(body),/New point on Other Road/);
    assert.doesNotMatch(textContents(body),/→ Road node/);
    assert.ok(buttons(body).some(b=>
      b.attributes?.get("aria-label")==="Change node"||b.title==="Change node"));
    assert.ok(buttons(body).some(b=>/Clear (start|center) node/.test(b.title??"")));
    assert.match(textContents(body),/A road node will be added when you save/);
    assert.ok(visit(body,e=>e.tag==="button"&&e.textContent==="Save Terrain")?.disabled);
    assert.doesNotMatch(textContents(body),/Adding road nodes is enabled in the next build/);
    assert.equal(submissions.length,0,"staged junction and Terrain do not write");
    await generator.close();
    const pendingLocated=[];
    openAtlasRegionGenerator(scene,"other",{
      draft:()=>null,
      selectTerrainNode:(_scene,id,pending)=>pendingLocated.push({id,pending})
    },()=>{});
    body=await generator._renderHTML();
    assert.doesNotMatch(textContents(body),/New point on Other Road/,
      "a closed window discards its pending junction");
    const reopenedCoverage=visit(body,e=>e.tag==="select"&&e.children?.some(c=>c.value==="corridor"));
    reopenedCoverage.value="corridor";reopenedCoverage.listeners.get("change")();
    // H32: Bend picking uses real captured events; no Road graph write.
    const savedNodes=atlas.nodes.length;
    atlas.segments.find(item=>item.id==="other1").via=[{x:25,y:50}];
    for(const [zoom,x,when] of [[1,25,2100],[2,27,2500]]){
      globalThis.canvas.stage.scale.x=zoom;
      body=await generator._renderHTML();
      const chooseBend=buttons(body).find(b=>
        b.attributes?.get("aria-label")==="Choose start node on map");
      assert.ok(chooseBend);
      await chooseBend.listeners.get("click")({preventDefault(){},stopPropagation(){}});
      assert.equal(pickPanels()[0].attributes.get("aria-label"),"Pick start node");
      const bendPress=dispatchPointer(x,50,when);
      assert.equal(bendPress.defaultPrevented,true);
      assert.equal(canvasListeners.has("pointerdown"),false,
        "one bend press should select immediately at zoom "+zoom);
      body=await generator._renderHTML();
      assert.match(textContents(body),/New point on Other Road/);
      assert.equal(atlas.nodes.length,savedNodes,"bend selection never writes graph");
      if(zoom===1){
        const locatePending=buttons(body).find(b=>
          String(b.title??"").startsWith("Locate New point on Other Road"));
        assert.ok(locatePending,"pending node has a Locate action");
        await locatePending.listeners.get("click")({preventDefault(){},stopPropagation(){}});
        assert.equal(pendingLocated.length,1);
        assert.equal(pendingLocated[0].pending[0].x,25);
        assert.equal(pendingLocated[0].pending[0].y,50);
        const clearPending=buttons(body).find(b=>
          /Clear start node/.test(b.title??""));
        await clearPending.listeners.get("click")({preventDefault(){},stopPropagation(){}});
        body=await generator._renderHTML();
        assert.doesNotMatch(textContents(body),/New point on Other Road/,
          "Clear disposes the pending node");
      }else{
        const changePending=buttons(body).find(b=>
          b.attributes?.get("aria-label")==="Change node");
        await changePending.listeners.get("click")({preventDefault(){},stopPropagation(){}});
        body=await generator._renderHTML();
        assert.doesNotMatch(textContents(body),/New point on Other Road/,
          "Change disposes the prior pending node");
        assert.ok(canvasListeners.has("pointerdown"),"Change opens picker");
        keyListeners.get("keydown")({key:"Escape",
          preventDefault(){},stopImmediatePropagation(){}});
        assert.equal(canvasListeners.has("pointerdown"),false);
      }
    }
    globalThis.canvas.stage.scale.x=1;
    const markerCoverage=visit(body,e=>e.tag==="select"&&
      e.children?.some(c=>c.value==="checkpoint")&&e.children?.some(c=>c.value==="corridor"));
    markerCoverage.value="checkpoint";
    markerCoverage.listeners.get("change")();
    body=await generator._renderHTML();
    const markerButton=buttons(body).find(b=>b.textContent==="Pick on map");
    assert.ok(markerButton,"Map Marker picker has short visible button text");
    assert.equal(markerButton.attributes.get("aria-pressed"),"false");
    await markerButton.listeners.get("click")({preventDefault(){},stopPropagation(){}});
    assert.equal(pickPanels().length,1,"Map Marker button starts a visible picker");
    assert.equal(pickPanels()[0].attributes.get("aria-label"),"Pick Map Marker");
    assert.deepEqual(shortcutKeys(pickPanels()[0]),["Click","Esc"]);
    assert.equal(canvasListeners.has("pointerdown"),true,
      "marker pick attaches real capture-phase canvas pointer listener");
    const {terrainCanvasMarkerPick}=await import("../scripts/terrain-map-pick.js");
    const {sceneImageOrigin}=await import("../scripts/road-coordinates.js");
    assert.equal(terrainCanvasMarkerPick(atlas,{x:100,y:0},{
      origin:sceneImageOrigin(globalThis.canvas),zoom:1})?.markerId,"end",
      "the visible Map Marker target should resolve end at its saved position");
    // Capture the preview/error branch explicitly: the picker removes its
    // panel on both success and error, so panel cleanup alone is insufficient.
    generator._showPreviewError=message=>errors.push("picker: "+message);
    const markerPointer=dispatchPointer(100,0,3500);
    assert.deepEqual(errors,[],"the marker pointer must not enter the catch branch");
    assert.equal(markerPointer.defaultPrevented,true);
    assert.equal(pickPanels().length,0,"marker pick disposes the panel");
    assert.equal(canvasListeners.has("pointerdown"),false);
    body=await generator._renderHTML();
    const chosenMarker=visit(body,e=>e.tag==="select"&&
      e.children?.some(c=>c.value==="end")&&e.children?.some(c=>c.value==="start"));
    assert.equal(chosenMarker?.value,"end","Map Marker click updates Terrain selection");
    assert.equal(errors.length,0,"Map Marker selection must not throw a preview error");
    await buttons(body).find(b=>b.textContent==="Pick on map")
      .listeners.get("click")({preventDefault(){},stopPropagation(){}});
    const cancel=visit(pickPanels()[0],e=>e.tag==="button"&&e.textContent==="Cancel");
    assert.ok(cancel);
    await cancel.listeners.get("click")({preventDefault(){},stopPropagation(){}});
    assert.equal(pickPanels().length,0,"Cancel removes panel and capture listener");
    await settle();assert.equal(generator.minimized,false);assert.equal(other.minimized,false);
    assert.equal(preMinimized.minimized,true);
    assert.equal(canvasListeners.has("pointerdown"),false);
    assert.equal(activePointerBindings.size,0,
      "Escape, Change, Cancel and marker selection leave no canvas listeners");
    assert.equal(submissions.length,0,"marker selection and cancel stay read-only");
    body=await generator._renderHTML();
    await buttons(body).find(b=>b.textContent==="Pick on map").listeners.get("click")();
    assert.equal(other.minimized,true);
    atlas.revision++;
    dispatchPointer(100,0,4000);
    await settle();assert.equal(other.minimized,false);
    assert.equal(generator.minimized,false);assert.equal(pickPanels().length,0);
    assert.match(errors.at(-1),/Roads changed/);
    body=await generator._renderHTML();
    await buttons(body).find(b=>b.textContent==="Pick on map").listeners.get("click")();
    assert.equal(other.minimized,true);
    generator._clearLivePreview();
    await settle();assert.equal(other.minimized,false);assert.equal(generator.minimized,false);
    assert.equal(preMinimized.minimized,true);assert.equal(pickPanels().length,0);
    body=await generator._renderHTML();
    await buttons(body).find(b=>b.textContent==="Pick on map").listeners.get("click")();
    await generator.close();await settle();
    assert.equal(other.minimized,false);assert.equal(preMinimized.minimized,true);
    assert.equal(pickPanels().length,0);

    // Regression from PO's v14 runtime log: an absent Scene grid distance
    // must not crash render or later reopen, and km wins over D&D 5e's miles.
    const initialGrid=scene.grid;
    scene.grid={size:100,units:"km"};
    scene.dimensions={distance:5,units:"km"};
    globalThis.game.system={id:"dnd5e"};
    globalThis.game.settings.get=(ns,key)=>
      ns==="fvtt-atlas-navigation"&&key==="measuringUnits"?"system":
      ns==="dnd5e"&&key==="metricLengthUnits"?false:null;
    body=await generator._renderHTML();
    const mode=visit(body,e=>e.tag==="select"&&
      e.children?.some(c=>c.value==="checkpoint")&&
      e.children?.some(c=>c.value==="corridor"));
    mode.value="checkpoint";mode.listeners.get("change")();
    body=await generator._renderHTML();
    const linear=visit(body,e=>e.tag==="select"&&
      e.children?.some(c=>c.value==="linear")&&e.children?.some(c=>c.value==="grid"));
    linear.value="linear";linear.listeners.get("change")();
    body=await generator._renderHTML();
    assert.match(textContents(body),/km/,"Linear Length honors native Scene km instead of D&D miles");
    scene.dimensions={distance:0,units:"km"};
    body=await generator._renderHTML();
    assert.match(textContents(body),/no positive grid distance/);
    assert.match(textContents(body),/grid cells/);
    assert.ok(visit(body,e=>e.tag==="button"&&e.textContent==="Save Terrain")?.disabled);
    openAtlasRegionGenerator(scene,"other",{draft:()=>null},()=>{});
    body=await generator._renderHTML();
    assert.match(textContents(body),/no positive grid distance/,
      "reopening the same Scene remains recoverable");
    scene.grid={size:100,distance:5,units:"km"};
    body=await generator._renderHTML();
    assert.match(textContents(body),/km/);
    scene.grid=initialGrid;
    assert.equal(Object.hasOwn(scene,"setFlag"),false,"no Scene write during recovery");
    await generator.close();
  }finally{
    base.render=previousRender;base.close=previousClose;
    globalThis.foundry.applications.instances=previousInstances;
    for(const [key,value] of Object.entries(saved))globalThis[key]=value;
  }
});


test("Terrain canvas preview is read-only, shares the Save planner and clears on Scene change",async()=>{
 const saved={document:globalThis.document,game:globalThis.game,
  CONFIG:globalThis.CONFIG,canvas:globalThis.canvas,window:globalThis.window};
 const original=globalThis.foundry.applications.api.ApplicationV2.prototype.render;
 let app=null;const calls=[];
 const atlas={schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,
  calibration:null,roads:[{id:"terrain-road",name:"Sample road",travelPresetId:"land-plains-paved-road"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:50,y:0}],
  segments:[{id:"s",roadId:"terrain-road",from:"a",to:"b",via:[],bidirectional:true}],
  checkpoints:[{id:"start",roadId:"terrain-road",nodeId:"a",name:"Start",elevationMeters:null},
   {id:"end",roadId:"terrain-road",nodeId:"b",name:"End",elevationMeters:null}]};
 const scene={id:"preview-regression",grid:{size:100,distance:5,units:"km",type:1},canUserModify:()=>true,getFlag:(_scope,key)=>key==="atlas"?atlas:null};
 try{
  globalThis.document={createElement:tag=>new Element(tag)};
  globalThis.game={user:{isGM:true},settings:{get:()=>null},
   i18n:{localize:key=>key,lang:"en"}};
  globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:class{
   static schema={fields:{difficulties:{}}};constructor(data){this.data=data;}
   validate(){return true;}toObject(){return this.data;}
  }}},Token:{movement:{actions:{walk:{label:"Walk"}}}}};
  globalThis.canvas={ready:true,scene,dimensions:{sceneX:0,sceneY:0},grid:{
  getOffset:()=>({i:0,j:0}),getAdjacentOffsets:({i,j})=>
    [{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1}],
  getVertices:({i,j})=>[{x:i*100,y:j*100},{x:(i+1)*100,y:j*100},
    {x:(i+1)*100,y:(j+1)*100},{x:i*100,y:(j+1)*100}]
 }};
  globalThis.window={innerWidth:1200,innerHeight:900};
  globalThis.foundry.applications.api.ApplicationV2.prototype.render=function(){app=this;return this;};
  openAtlasRegionGenerator(scene,"terrain-road",{
   draft:()=>null,
   planTerrain:(_scene,settings)=>{calls.push({kind:"plan",settings});return {shapes:[],points:[],radius:50};},
   showTerrainPreview:(_scene,plan,color)=>calls.push({kind:"show",plan,color}),
   clearTerrainPreview:()=>calls.push({kind:"clear"})
  },()=>{});
  const initialBody=await app._renderHTML();app._refreshLivePreview();
  assert.equal(buttons(initialBody).find(b=>b.textContent==="Save Terrain").disabled,false,
    "B4a valid Grid cells enables Save without graph changes");
  assert.equal(calls.some(call=>call.kind==="plan"),false,
    "new v2 never calls the legacy v1 Save planner");
  const preview=calls.find(call=>call.kind==="show");
  assert.ok(preview&&/^#[A-Fa-f0-9]{6}$/.test(preview.color));
  assert.equal(preview.plan.terrainV2,true);
  assert.equal(preview.plan.shapes[0].type,"grid");
  assert.equal(preview.plan.selectedFlag.roadId,"terrain-road");
  assert.equal(preview.plan.selectedFlag.nodeIds[0],"a");
  app.minimized=true;app._refreshLivePreview();
  assert.equal(calls.at(-1).kind,"show","native minimize leaves the Terrain preview visible");
  app.minimized=false;
  // A new node pick has no complete Terrain shape yet. Its preview error
  // must never tear down the picker or hide the selectable graph nodes.
  const body=await app._renderHTML();
  const seek=(root,predicate)=>predicate(root)?root:
    root.children?.map(child=>seek(child,predicate)).find(Boolean);
  const markerChoice=seek(body,e=>e.tag==="select"&&
    e.children?.some(c=>c.value==="start")&&e.children?.some(c=>c.value===""));
  assert.ok(markerChoice);
  markerChoice.value="";markerChoice.listeners.get("change")();
  const invalid=await app._renderHTML();
  const nameInput=seek(invalid,e=>e.tag==="input"&&
    e.attributes?.get("aria-label")==="Terrain name");
  assert.ok(nameInput);
  nameInput.value="";nameInput.listeners.get("input")();
  const unique=new Set(),messages=[];
  const visitUnique=element=>{
    if(unique.has(element))return;unique.add(element);
    if(element.tag==="p"&&
       element.textContent==="Enter a Terrain name of 1–120 characters.")
      messages.push(element);
    for(const child of element.children??[])visitUnique(child);
  };
  visitUnique(invalid);
  assert.equal(messages.length,1,"one Name validation message per invalid field");
  const label=seek(invalid,e=>String(e.className??"").includes("atlas-terrain-field-row")&&
    e.children?.[0]?.textContent==="Name");
  assert.ok(label);
  assert.equal(label.children.length,2,"Name keeps caption and control in stacked order");
  assert.ok(label.className.includes("form-group"));
  assert.ok(!label.className.includes("atlas-settings-field-grid"));
  assert.ok(label.children[1].children.includes(messages[0]),
    "Name message is directly under its input in the control column");
  assert.equal(messages[0].hidden,false);
  const bottom={textContent:"",hidden:true};
  app.element={querySelector:()=>bottom,querySelectorAll:()=>[messages[0],bottom]};
  app._showPreviewError("Enter a Terrain name of 1–120 characters.");
  assert.equal(bottom.hidden,true,"field error never repeats in bottom preview line");
  app._pickMode={field:"marker",sceneId:scene.id,revision:atlas.revision};
  app._refreshLivePreview();
  assert.equal(app._pickMode.field,"marker","incomplete area cannot cancel marker pick");
  const nodeOnly=calls.at(-1);
  assert.equal(nodeOnly.kind,"show");
  assert.equal(nodeOnly.plan.shapes.length,1,
    "default saved marker still previews a valid grid with invalid Name");
  assert.equal(nodeOnly.plan.nodeOverlay.length,2);
  globalThis.canvas={ready:false,scene:{id:"other-scene"}};
  app._refreshLivePreview();
  assert.equal(calls.at(-1).kind,"clear","Scene change discards the transient preview");
  assert.equal(Object.hasOwn(scene,"setFlag"),false,"preview cannot write Scene data");
 }finally{
  await app?.close();
  globalThis.foundry.applications.api.ApplicationV2.prototype.render=original;
  for(const [key,value] of Object.entries(saved))globalThis[key]=value;
 }
});

test("native Region generation stays separate from Atlas line styling",async()=>{
  const saved={document:globalThis.document,game:globalThis.game,
    CONFIG:globalThis.CONFIG,ui:globalThis.ui};
  class NativeModel {
    static schema={fields:{difficulties:{}}};
    constructor(source){this.data=source;}
    validate(){return true;}
    toObject(){return structuredClone(this.data);}
  }
  const preset={id:"land-stone",mode:"land",name:"Stone Road",color:"#9CA3AF",
    movementCostMultiplier:1,movementCosts:{walk:0.75}};
  const atlas={
    schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
    roads:[{id:"bridge",name:"Bridge",travelPresetId:"land-stone"}],
    nodes:[{id:"n1",x:0,y:0},{id:"n2",x:100,y:0}],
    segments:[{id:"edge",roadId:"bridge",from:"n1",to:"n2",
      via:[],bidirectional:true}],
    checkpoints:[{id:"c1",roadId:"bridge",nodeId:"n1",name:"East",elevationMeters:0},
      {id:"c2",roadId:"bridge",nodeId:"n2",name:"West",elevationMeters:5}]
  };
  const cost={id:"cost1",type:"modifyMovementCost",name:"Atlas · Stone",
    system:{difficulties:{walk:0.75}},disabled:false,
    flags:{"fvtt-atlas-navigation":{nativeMovementCost:{schemaVersion:2,
      presetId:"land-stone",movementCosts:{walk:0.75}}}}};
  const region={id:"native",name:"Bridge corridor",color:"#9CA3AF",
    shapes:[],behaviors:[cost],
    flags:{"fvtt-atlas-navigation":{atlas:{schemaVersion:1,linked:true},
      travelPreset:{schemaVersion:1,presetId:"land-stone"},
      generatedRegion:{schemaVersion:1,kind:"corridor",roadId:"bridge",
        checkpointIds:["c1","c2"],widthCells:0.5,gridSize:100,
        shapeSignature:"00000000"}}},
    getFlag(scope,key){return this.flags[scope]?.[key];}};
  const scene={id:"update-surface-scene",grid:{size:100,distance:5,units:"ft"},
    regions:new Map([[region.id,region]]),canUserModify:()=>true,getFlag:(_scope,key)=>key!=="atlas"?null:atlas};
  let mounted=null, updatedId=null;
  const nativeRoot={querySelector:()=>null,appendChild:element=>{
    mounted=element;element.remove=()=>{mounted=null;};
  }};
  const element={querySelector:selector=>
    selector==="[data-fvtt-atlas-scene-root]"?nativeRoot:null};
  const visit=(root,predicate)=>{
    if(predicate(root))return root;
    for(const child of root.children??[]){
      const result=visit(child,predicate);
      if(result)return result;
    }
    return null;
  };
  try {
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},
      settings:{get:(_scope,key)=>key==="corridorTravelPresets"
        ? {schemaVersion:4,presets:[preset]} : undefined},
      i18n:{localize:key=>key,lang:"en"}};
    globalThis.CONFIG={
      RegionBehavior:{dataModels:{modifyMovementCost:NativeModel}},
      Token:{movement:{actions:{walk:{label:"Walk"}}}}
    };
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const actions={draft:()=>null,begin(){},select(){},rename(){},remove(){},
      generateRegion(){},updateGeneratedRegionCost(_scene,entry){updatedId=entry.id;}};
    addAtlasRoadsToSceneConfig({document:scene,rendered:true},element,actions);
    const road=visit(mounted,e=>e.attributes?.get("data-atlas-road-id")==="bridge");
    assert.ok(road);
    road.open=true;road.listeners.get("toggle")();
    assert.ok(visit(road,e=>e.tag==="button"&&e.title==="Road settings"),
      "Atlas line appearance is edited through Road Settings");
    assert.ok(visit(road,e=>e.tag==="button"&&e.title==="Add Terrain Region"),
      "native Region generation remains a per-road action");
    assert.ok(visit(road,e=>e.tag==="button"&&e.title==="Public Journey label"),
      "Road-generated Regions retain direct public-name editing after the duplicate panel is removed");
    assert.doesNotMatch(textContents(mounted),/REGION SETTINGS/,
      "the native-cost form is no longer embedded in Scene Atlas");
  } finally {
    for(const [key,value] of Object.entries(saved))globalThis[key]=value;
  }
});

test("Atlas exploration panel exposes persistent manual painting controls", async () => {
  const previous = { document: globalThis.document, game: globalThis.game,
    ui: globalThis.ui };
  let mounted = null;
  const nativeRoot = { querySelector: () => null, appendChild: n => { mounted = n; } };
  const element = { querySelector: selector =>
    selector === "[data-fvtt-atlas-scene-root]" ? nativeRoot : null };
  const scene = {
    id: "manual-exploration", grid: { size: 100, distance: 7.5, units: "km" },
    canUserModify: () => true, getFlag: () => null
  };
  let opened = 0;
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = { user: { isGM: true },
      settings: { get: () => null }, i18n: { localize: k => k, lang: "en" } };
    globalThis.ui = { notifications: { error: message => { throw Error(message); } } };
    addAtlasRoadsToSceneConfig({ document: scene }, element, {
      draft: () => null, begin() {}, select() {}, rename() {}, remove() {},
      openManualBrushPalette() { opened++; }
    });
    assert.match(textContents(mounted), /Manual exploration/);
    const paint = buttons(mounted).find(b => b.textContent === "Paint map");
    assert.ok(paint, "brush controls are reachable from Scene Atlas");
    await paint.listeners.get("click")({ preventDefault() {} });
    assert.equal(opened, 1);
  } finally { Object.assign(globalThis, previous); }
});

test("GM edits public Region naming inside territory management without a duplicate fieldset",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,
    ui:globalThis.ui};
  let mounted=null,opened=null;
  const nativeRoot={querySelector:()=>null,appendChild:n=>{mounted=n;}};
  const element={querySelector:selector=>
    selector==="[data-fvtt-atlas-scene-root]"?nativeRoot:null};
  const region={id:"territory",name:"Private native Region",hidden:false,
    behaviors:[],shapes:[],elevation:{bottom:0,top:20},
    getFlag:()=>null};
  const scene={id:"territory-scene",grid:{size:100,distance:5,units:"mi"},
    canUserModify:()=>true,getFlag:()=>null,
    regions:{contents:[region],values:function*(){yield region;},
      [Symbol.iterator]:function*(){yield region;}}};
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},settings:{get:()=>null},
      i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    addAtlasRoadsToSceneConfig({document:scene},element,{
      draft:()=>null,begin(){},select(){},rename(){},remove(){},
      configurePublicTerritory:(selected,_refresh,id)=>{opened=[selected,id];}});
    assert.match(textContents(mounted),/Territories & custom native Regions/);
    assert.doesNotMatch(textContents(mounted),/Public territory names · Journey banners/);
    const control=buttons(mounted).find(b=>
      b.title==="Open Private native Region Territory Settings");
    assert.ok(control,"one Territory Settings entry replaces inline public-name editing");
    assert.ok(!control.disabled);
    assert.equal(opened,null,"the public-name editor opens from the settings window, not on render");
    assert.equal(region.name,"Private native Region");
    assert.deepEqual(region.shapes,[]);
    assert.deepEqual(region.behaviors,[]);
  }finally{Object.assign(globalThis,previous);}
});

test("Scene Atlas manages native Regions across roads and exposes safe boundary preview",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  let mounted=null,preview=null,opened=null,link=null,publicName=null,created=false,
    analyzed=false;
  const nativeRoot={querySelector:()=>null,appendChild:n=>{mounted=n;}};
  const element={querySelector:selector=>
    selector==="[data-fvtt-atlas-scene-root]"?nativeRoot:null};
  const region={id:"r1",name:"Valecor",hidden:false,behaviors:[],shapes:[],
    getFlag:()=>null};
  const scene={id:"world",grid:{size:100,distance:1,units:"km"},
    canUserModify:()=>true,getFlag:()=>null,
    regions:{contents:[region],values:function*(){yield region;},
      [Symbol.iterator]:function*(){yield region;}}};
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},settings:{get:()=>null},
      i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    addAtlasRoadsToSceneConfig({document:scene},element,{
      draft:()=>null,begin(){},select(){},rename(){},remove(){},
      configureRegion:(_s,id)=>{opened=id;},
      createNativeTerritory:()=>{created=true;},
      reconcileTerritoryBorders:()=>{analyzed=true;},
      smoothNativeRegion:(_s,id)=>{preview=id;},
      configurePublicTerritory:(_s,_refresh,id)=>{publicName=id;},
      setNativeRegionLink:(_s,id,enabled)=>{link=[id,enabled];}
    });
    assert.match(textContents(mounted),/Territories & custom native Regions/);
    assert.match(textContents(mounted),/Native only/);
    const controls=buttons(mounted);
    const plus=controls.find(b=>b.title===
      "Create a Territory using Atlas nodes, native grid painting, or selected Blank Walls");
    assert.ok(plus,"Territory panel includes the authoring-method [+] control");
    await plus.listeners.get("click")({preventDefault(){}});
    assert.equal(created,true);
    const borders=controls.find(b=>b.title===
      "Analyze peer Territory overlaps and preview a native border correction");
    assert.ok(borders,"Territory panel includes the bounded reconciliation action");
    await borders.listeners.get("click")({preventDefault(){}});
    assert.equal(analyzed,true);
    const settings=controls.find(b=>b.title==="Open Valecor Territory Settings");
    assert.ok(settings,"the native, boundary, public and link editors share one Settings entry");
    assert.equal(controls.some(b=>b.title==="Link this native Region to Atlas"),false);
    assert.equal(opened,null);assert.equal(preview,null);
    assert.equal(publicName,null);assert.equal(link,null);
    assert.deepEqual(region.shapes,[],"rendering and actions cannot rewrite native geometry");
  }finally{Object.assign(globalThis,previous);}
});

test("selected polygon offers staged native grid conversion and saved grid offers restore",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  const region={id:"Reshara",name:"Reshara",hidden:false,behaviors:[],
    shapes:[{type:"polygon",points:[0,0,20,0,20,20,0,20]}],
    getFlag(_scope,key){return key==="atlas"?{schemaVersion:1,linked:true}:
      key==="territoryGeography"?{schemaVersion:1,kind:"continent",
        parentRegionId:null,roadOverrides:{}}:null;}};
  const regions=[region];regions.get=id=>id===region.id?region:null;
  regions.contents=regions;
  const scene={id:"scene1",regions,getFlag:()=>null};
  let selected=null,restored=null;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const panel=createAtlasTerritoryPanel(scene,{draft:()=>null,
      previewTerritoryGridConversion:(_scene,id)=>{selected=id;},
      restoreTerritoryPolygon:(_scene,id)=>{restored=id;}},()=>{},
    {generated:[],nativeRegions:[{id:region.id,name:region.name,linked:true,
      invalidLink:false,hidden:false}],publicById:new Map()});
    const control=buttons(panel).find(b=>b.title==="Open Reshara Territory Settings");
    assert.ok(control,"grid conversion is available in the consolidated Territory Settings");
    assert.ok(!control.disabled);
    assert.equal(selected,null,"Settings is read-only until an explicit conversion is chosen");
    assert.equal(region.shapes[0].type,"polygon","opening the preview shortcut cannot alter native Shapes");
    region.shapes=[{type:"grid",offsets:[{i:0,j:0}]}];
    const originalGetFlag=region.getFlag;
    region.getFlag=(scope,key)=>key==="territoryGridConversionBackup"?
      {schemaVersion:1}:originalGetFlag(scope,key);
    const savedPanel=createAtlasTerritoryPanel(scene,{draft:()=>null,
      restoreTerritoryPolygon:(_scene,id)=>{restored=id;}},()=>{},
    {generated:[],nativeRegions:[{id:region.id,name:region.name,linked:true,
      invalidLink:false,hidden:false}],publicById:new Map()});
    const restore=buttons(savedPanel).find(b=>b.title==="Open Reshara Territory Settings");
    assert.ok(restore,"the saved grid Region keeps a Settings entry for restoring its polygon");
    assert.equal(restored,null,"no Restore runs on panel render");
    assert.equal(region.shapes[0].type,"grid","rendering restore controls never alters a native Shape");
  }finally{Object.assign(globalThis,previous);}
});

test("Territory Workspace groups children beneath continent rows with all actions retained",()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  const mk=(id,kind,parentRegionId=null)=>({id,name:id,hidden:false,
    shapes:[],behaviors:[],getFlag:(_scope,key)=>key==="atlas"?
      {schemaVersion:1,linked:true}:key==="territoryGeography"?
      {schemaVersion:1,kind,parentRegionId,roadOverrides:{}}:null});
  const documents=[mk("Valecor","continent"),mk("Dirwest","town","Valecor"),
    mk("Reshara","continent"),mk("The Eyrie","city","Reshara"),
    mk("Unassigned","village")];
  const byId=new Map(documents.map(doc=>[doc.id,doc]));
  const scene={id:"test-scene",regions:byId,getFlag:()=>null};
  const nativeRegions=documents.map(doc=>({id:doc.id,name:doc.name,hidden:false,
    linked:true,invalidLink:false}));
  const nested=(parent,id)=>{
    const visit=node=>{
      if(node.attributes?.get("data-atlas-native-region-id")===id)return true;
      return node.children.some(visit);
    };
    return visit(parent);
  };
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const panel=createAtlasTerritoryPanel(scene,{draft:()=>null},()=>{},
      {generated:[],nativeRegions,publicById:new Map()});
    const groups=panel.children.filter(n=>n.tag==="details");
    const valecor=groups.find(g=>g.attributes.get("data-atlas-territory-group")==="Valecor");
    const resh=groups.find(g=>g.attributes.get("data-atlas-territory-group")==="Reshara");
    const other=groups.find(g=>g.attributes.get("data-atlas-territory-group")==="uncategorized");
    assert.ok(valecor&&resh&&other);
    assert.ok(valecor.open&&resh.open,"continent groups default expanded");
    assert.ok(nested(valecor,"Valecor")&&nested(valecor,"Dirwest"));
    assert.ok(nested(resh,"Reshara")&&nested(resh,"The Eyrie"));
    assert.ok(nested(other,"Unassigned"));
    assert.equal(buttons(panel).filter(b=>b.title?.endsWith(" Territory Settings")).length,5);
  }finally{Object.assign(globalThis,previous);}
});

test("pending multi-Region transfer exposes an explicit GM recovery action",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  const scene={id:"scene1",regions:new Map(),getFlag:(_scope,key)=>
    key==="territoryGridTransferIntent"?{schemaVersion:2,sceneId:"scene1",
      sourceIds:["a","c"],targetId:"b",gridIdentity:"grid",
      records:[{id:"a"},{id:"c"},{id:"b"}]}:null};
  let invoked=false;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const panel=createAtlasTerritoryPanel(scene,{draft:()=>null,
      resolveTerritoryCellTransfer:()=>{invoked=true;}},()=>{},
      {generated:[],nativeRegions:[],publicById:new Map()});
    const recovery=buttons(panel).find(b=>b.title===
      "Review the persisted native grid transfer recovery plan");
    assert.ok(recovery);
    assert.match(textContents(panel),/interrupted 3-Region cell transfer/);
    await recovery.listeners.get("click")({preventDefault(){}});
    assert.equal(invoked,true);
  }finally{Object.assign(globalThis,previous);}
});

test("Territories Workspace starts batch selection before painting and tracks each target",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  let reviewed=0,discarded=0,edited=null,started=0;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const common={draft:()=>null,startTerritoryBatch:()=>{started++;},
      commitTerritoryBatch:()=>{reviewed++;},discardTerritoryBatch:()=>{discarded++;},
      editTerritoryBoundary:(_scene,id)=>{edited=id;}};
    const before=createAtlasTerritoryPanel({id:"scene1",regions:new Map()},
      {...common,territoryBatchState:()=>null},()=>{},
      {generated:[],nativeRegions:[],publicById:new Map()});
    const start=buttons(before).find(button=>button.textContent==="Start Batch Edit");
    assert.ok(start&&!start.disabled);
    await start.listeners.get("click")({preventDefault(){}});
    assert.equal(started,1);
    const panel=createAtlasTerritoryPanel({id:"scene1",regions:new Map()},
      {...common,territoryBatchState:()=>({count:1,total:2,targets:[
        {id:"dirwest",name:"Dirwest",staged:true},
        {id:"valecor",name:"Valecor",staged:false}]})},
      ()=>{}, {generated:[],nativeRegions:[],publicById:new Map()});
    assert.match(textContents(panel),/1 of 2 Territories staged/);
    const review=buttons(panel).find(button=>button.textContent==="Review & Apply Batch");
    const discard=buttons(panel).find(button=>button.textContent==="Discard Staged Batch");
    const edit=buttons(panel).find(button=>button.textContent==="Valecor — Not staged");
    assert.ok(review&&review.disabled&&discard&&!discard.disabled&&edit);
    await edit.listeners.get("click")({preventDefault(){}});
    assert.equal(edited,"valecor");
    await discard.listeners.get("click")({preventDefault(){}});
    assert.equal(reviewed,0);assert.equal(discarded,1);
    const ready=createAtlasTerritoryPanel({id:"scene1",regions:new Map()},
      {...common,territoryBatchState:()=>({count:2,total:2,targets:[
        {id:"dirwest",name:"Dirwest",staged:true},
        {id:"valecor",name:"Valecor",staged:true}]})},
      ()=>{}, {generated:[],nativeRegions:[],publicById:new Map()});
    const readyReview=buttons(ready).find(b=>b.textContent==="Review & Apply Batch");
    assert.ok(readyReview&&!readyReview.disabled);
    await readyReview.listeners.get("click")({preventDefault(){}});
    assert.equal(reviewed,1);
  }finally{Object.assign(globalThis,previous);}
});

test("Territory rows show stable Checkpoint association with a GM link editor",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const native={id:"city",name:"Dirwest City",hidden:false,shapes:[],behaviors:[],
      getFlag:(_module,key)=>key==="atlas"?{schemaVersion:1,linked:true}:
        key==="territoryCheckpoint"?{schemaVersion:1,checkpointId:"cp-dirwest"}:null};
    const scene={id:"paedor",regions:new Map([[native.id,native]]),getFlag:()=>null};
    let opened=null;
    const panel=createAtlasTerritoryPanel(scene,{draft:()=>null,
      configureTerritoryCheckpoint:(_scene,id)=>{opened=id;}},()=>{},
    {generated:[],nativeRegions:[{id:native.id,name:native.name,linked:true,
      invalidLink:false,hidden:false}],publicById:new Map()});
    assert.match(textContents(panel),/Linked Map Marker missing — choose another/);
    const action=buttons(panel).find(b=>b.title==="Open Dirwest City Territory Settings");
    assert.ok(action&&!action.disabled);
    assert.equal(opened,null,"the link picker waits until opened from Territory Settings");
  }finally{Object.assign(globalThis,previous);}
});

test("Territory directory shows an accessible, permission-checked Checkpoint Journal action",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,
    ui:globalThis.ui,fromUuid:globalThis.foundry.utils?.fromUuid};
  const journal="JournalEntry.abcdefghijklmnop.JournalEntryPage.ABCDEFGHIJKLMNOP";
  const gm={id:"gm",isGM:true},observer={id:"p1",isGM:false},guest={id:"p2",isGM:false};
  const atlas={schemaVersion:4,coordinateSpace:"image",revision:1,enabled:true,
    calibration:null,roads:[{id:"road",name:"Road"}],
    nodes:[{id:"a",x:0,y:0},{id:"b",x:10,y:0}],
    segments:[{id:"segment",roadId:"road",from:"a",to:"b",via:[],bidirectional:true}],
    checkpoints:[{id:"cp",roadId:"road",nodeId:"a",name:"Genasi Village",elevationMeters:null}]};
  let linked=true,resolvable=true,opened=0;
  const native={id:"r1",name:"Genasi Village",hidden:false,shapes:[],behaviors:[],
    getFlag:(_mod,key)=>key==="atlas"?{schemaVersion:1,linked:true}:
      key==="territoryGeography"?{schemaVersion:1,kind:"village",
        parentRegionId:null,roadOverrides:{}}:
      key==="territoryCheckpoint"&&linked?{schemaVersion:1,checkpointId:"cp"}:null};
  const scene={id:"scene",regions:new Map([["r1",native]]),
    getFlag:(_mod,key)=>key==="atlas"?atlas:key==="atlasJournalLinks"?
      {schemaVersion:1,roads:{},checkpoints:{cp:journal}}:null};
  const opts={generated:[],nativeRegions:[{id:"r1",name:"Genasi Village",linked:true,
    hidden:false,invalidLink:false}],publicById:new Map()};
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:gm,users:[gm,observer,guest],
      i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    globalThis.foundry.utils={fromUuid:async uuid=>uuid===journal&&resolvable?
      {documentName:"JournalEntryPage",testUserPermission:user=>user.id==="p1",
        id:"ABCDEFGHIJKLMNOP",parent:{sheet:{render:async()=>opened++,goToPage:async()=>{}}}}:null};
    const panel=createAtlasTerritoryPanel(scene,{draft:()=>null},()=>{},opts);
    const findSlot=root=>root.attributes?.get("data-atlas-territory-journal")==="r1"?
      root:root.children.map(findSlot).find(Boolean);
    findSlot(panel).isConnected=false; // Native ApplicationV2 mounts after rendering.
    await new Promise(resolve=>setImmediate(resolve));
    const badge=buttons(panel).find(b=>b.className==="atlas-territory-journal-action");
    assert.ok(badge,"a resolved Page association gets a direct Journal action");
    assert.equal(badge.textContent,"📖 ◐");
    assert.match(badge.title,/1 of 2 players have Observer access/);
    assert.match(badge.attributes.get("aria-label"),/Open Genasi Village linked Map Marker Journal/);
    await badge.listeners.get("click")({preventDefault(){}});
    assert.equal(opened,1,"the native Journal Page opens without creating a new link");
    assert.equal(scene.getFlag(null,"atlasJournalLinks").checkpoints.cp,journal);
    linked=false;
    await badge.listeners.get("click")({preventDefault(){}}).catch(()=>{});
    const unlinked=createAtlasTerritoryPanel(scene,{draft:()=>null},()=>{},opts);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(buttons(unlinked).some(b=>b.className==="atlas-territory-journal-action"),false);
    linked=true;resolvable=false;
    const missing=createAtlasTerritoryPanel(scene,{draft:()=>null},()=>{},opts);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(buttons(missing).some(b=>b.className==="atlas-territory-journal-action"),false,
      "stale native Journal links must not display a working-book glyph");
    resolvable=true;globalThis.game.user=guest;
    const player=createAtlasTerritoryPanel(scene,{draft:()=>null},()=>{},opts);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(buttons(player).some(b=>b.className==="atlas-territory-journal-action"),false,
      "GM Directory Journal metadata never appears on a player UI");
  }finally{
    Object.assign(globalThis,{document:previous.document,game:previous.game,ui:previous.ui});
    if(previous.fromUuid)globalThis.foundry.utils.fromUuid=previous.fromUuid;
    else delete globalThis.foundry.utils.fromUuid;
  }
});

test("interrupted native batch disables staged draft discard until recovery",()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
    const scene={id:"scene1",regions:new Map(),getFlag:(_scope,key)=>
      key==="territoryGridTransferIntent"?{schemaVersion:3,sceneId:"scene1",
        sourceIds:[],targetIds:["a","b"],gridIdentity:"grid",
        records:[{id:"a"},{id:"b"}]}:null};
    const panel=createAtlasTerritoryPanel(scene,{draft:()=>null,
      territoryBatchState:()=>({count:2,total:2,targets:[
        {id:"a",name:"First",staged:true},{id:"b",name:"Second",staged:true}]}),
      discardTerritoryBatch:()=>{throw Error("must stay disabled");}},()=>{},
      {generated:[],nativeRegions:[],publicById:new Map()});
    const controls=buttons(panel);
    assert.ok(controls.find(b=>b.textContent==="Discard Staged Batch")?.disabled);
    assert.ok(controls.find(b=>b.textContent==="Review & Apply Batch")?.disabled);
    assert.ok(controls.find(b=>b.textContent==="Resume / Roll Back Transfer"),
      "the only active recovery flow remains visible");
  }finally{Object.assign(globalThis,previous);}
});

test("road-generated native Regions are excluded from the geographic boundary manager",()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  let mounted=null;
  const nativeRoot={querySelector:()=>null,appendChild:n=>{mounted=n;}};
  const element={querySelector:key=>key==="[data-fvtt-atlas-scene-root]"?nativeRoot:null};
  const generatedFlag={schemaVersion:1,kind:"checkpoint",roadId:"road-a",
    checkpointIds:["cp-a"],widthCells:.5,gridSize:100,shapeSignature:"00000000"};
  const manual={id:"dirwest",name:"Dirwest",hidden:false,behaviors:[],shapes:[],
    getFlag:()=>null};
  const corridor={id:"road-region",name:"Road corridor",hidden:false,
    behaviors:[],shapes:[],getFlag:(_scope,key)=>
      key==="generatedRegion"?generatedFlag:null};
  const regions=[manual,corridor];
  const scene={id:"test",grid:{size:100,distance:1,units:"km"},
    canUserModify:()=>true,getFlag:()=>null,
    regions:{contents:regions,values:function*(){yield* regions;},
      [Symbol.iterator]:function*(){yield* regions;}}};
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},settings:{get:()=>null},
      i18n:{localize:key=>key,lang:"en"}};
    globalThis.ui={notifications:{error:m=>{throw Error(m);}}};
    addAtlasRoadsToSceneConfig({document:scene},element,{
      draft:()=>null,begin(){},select(){},rename(){},remove(){}});
    const regionRows=[];
    const walk=n=>{
      if(n.attributes?.has("data-atlas-native-region-id"))regionRows.push(n);
      for(const child of n.children)walk(child);
    };
    walk(mounted);
    assert.deepEqual(regionRows.map(row=>row.attributes.get("data-atlas-native-region-id")),
      ["dirwest"]);
    assert.doesNotMatch(textContents(regionRows[0]),/Road corridor/);
  }finally{Object.assign(globalThis,previous);}
});

test("Edit Terrain Save goes through scoped native validation and leaves anchors read-only",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../scripts/scene-config.js",import.meta.url),"utf8");
 assert.match(source,/return actions\.generateRegion\(scene, \{/);
 assert.match(source,/this\.editEntry\?\s*await this\.actions\.saveEditedTerrain/);
 assert.match(source,/\{generatorOnly:true,editEntry:this\.editEntry,/);
 assert.match(source,/anchorControl/,"Terrain read-only anchors retain Locate controls");
 assert.match(source,/anchorControl/,"Terrain read-only anchors retain Locate controls");
});

test("Edit Terrain generator prefills native values and shows the fixed coverage/anchors read-only",async()=>{
 const saved={document:globalThis.document,game:globalThis.game,
  CONFIG:globalThis.CONFIG,ui:globalThis.ui,window:globalThis.window};
 const base=globalThis.foundry.applications.api.ApplicationV2.prototype;
 const previousRender=base.render,previousOptions=base.options;
 let app=null;
 const {defaultTravelPresets}=await import("../scripts/travel-preset-model.js");
 const world=defaultTravelPresets();
 const scene={id:"edit-forms",grid:{size:100},regions:{contents:[],values:()=>[].values()},
  canUserModify:()=>true,
  getFlag:(_scope,key)=>key==="atlas"?{
   schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
   roads:[{id:"r",name:"Ridge",travelPresetId:"land-plains-paved-road"}],
   nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0}],
   segments:[{id:"segment",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
   checkpoints:[{id:"first",roadId:"r",nodeId:"a",name:"First",elevationMeters:null},
    {id:"last",roadId:"r",nodeId:"b",name:"Last",elevationMeters:null}]
  }:null};
 const entry={id:"terrain1",name:"Existing terrain",color:"#FFCC77",
  presetId:"land-plains-paved-road",modified:false,invalid:false,
  nativeCost:{existing:false,managed:false,detail:null},
  metadata:{kind:"corridor",roadId:"r",checkpointIds:["first","last"],widthCells:1}};
 const visit=(root,predicate)=>{
  if(predicate(root))return root;
  for(const child of root.children??[]){const found=visit(child,predicate);if(found)return found;}
  return null;
 };
 try{
  base.render=function(){app=this;return this;};
  base.options={window:{title:"Atlas — Generate Terrain"}};
  globalThis.document={createElement:tag=>new Element(tag)};
  globalThis.game={user:{isGM:true},settings:{get:(_scope,key)=>
    key==="corridorTravelPresets"?world:null},
   i18n:{localize:k=>k,lang:"en"}};
  globalThis.window={innerWidth:1200,innerHeight:900};
  globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:class{
    static schema={fields:{difficulties:{}}};constructor(data){this.data=data;}
    validate(){return true;}toObject(){return this.data;}
   }}},Token:{movement:{actions:{walk:{label:"Walk"},fly:{label:"Fly"}}}}};
  globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
  openAtlasRegionGenerator(scene,"r",{draft:()=>null,
    generateRegion:()=>{throw Error("New Terrain creation must not run in edit mode");},
    saveEditedTerrain:()=>({updated:true})},()=>{},null,entry);
  const body=await app._renderHTML();
  assert.equal(app.options.window.title,"Edit Terrain");
  const name=visit(body,e=>e.tag==="input"&&e.attributes?.get("aria-label")==="Terrain name");
  assert.equal(name?.value,"Existing terrain");
  const save=visit(body,e=>e.tag==="button"&&e.textContent==="Save Terrain");
  assert.ok(save,"shared Save Terrain primary exists");
  assert.match(textContents(body),/Along road/);
  assert.match(textContents(body),/First/);
  assert.match(textContents(body),/Last/);
  assert.equal(visit(body,e=>e.tag==="select"&&e.children?.some(c=>c.value==="corridor")),null);
  const rows=[];
  const gather=n=>{if(n.className?.includes?.("atlas-terrain-readonly-row"))rows.push(n);for(const c of n.children??[])gather(c);};
  gather(body);
  assert.equal(rows.length,3);
  assert.ok(rows.every(row=>row.children.length===2&&row.children[0].className==="atlas-settings-caption"&&
    row.children[1].className.includes("atlas-settings-readonly-value")));
  assert.ok(buttons(body).some(b=>b.title==="Locate First"));
  assert.ok(buttons(body).some(b=>b.title==="Locate Last"));
  await app.close();
 }finally{
  base.render=previousRender;
  if(previousOptions===undefined)delete base.options;else base.options=previousOptions;
  for(const [key,value] of Object.entries(saved))globalThis[key]=value;
 }
});

test("H25 preview owner: a second Terrain window clears the first, close paths release only their owner",async()=>{
 const previousGame=globalThis.game;
 const proto=globalThis.foundry.applications.api.ApplicationV2.prototype;
 const originalRender=proto.render,originalClose=proto.close;
 const releases=[],shows=[];
 const scene={id:"h25-owner"};
 const actions={
  showTerrainPreview:(_scene,plan,color,owner)=>shows.push({plan,color,owner}),
  clearTerrainPreview:owner=>releases.push(owner)
 };
 try{
  globalThis.game={user:{isGM:true}};
  proto.render=function(){return this;};
  proto.close=async function(){return this;};
  const first=openAtlasRegionGenerator(scene,"road",actions,()=>{});
  assert.ok(first._previewOwner);
  first._shownPlan={points:[{x:1,y:1}]};
  const reopened=openAtlasRegionGenerator(scene,"road",actions,()=>{});
  assert.equal(reopened,first,"same record preserves the current preview owner");
  assert.equal(first._closed,false);
  const second=openAtlasRegionGenerator(scene,"other-road",actions,()=>{});
  assert.notEqual(second,first);
  assert.equal(first._closed,true);
  assert.ok(releases.includes(first._previewOwner));
  assert.equal(second._closed,false);
  await first.close();
  assert.ok(!releases.includes(second._previewOwner),
    "late cleanup from the previous window cannot clear its successor");
  await second.close();
  assert.ok(releases.includes(second._previewOwner));
  const edit=openAtlasRegionGenerator(scene,"road",actions,()=>{},null,{id:"region-a"});
  const editAgain=openAtlasRegionGenerator(scene,"road",actions,()=>{},null,{id:"region-a"});
  assert.equal(editAgain,edit,"same existing Terrain Region retains its edit draft");
  await edit.close();
  const freshEdit=openAtlasRegionGenerator(scene,"road",actions,()=>{},null,{id:"region-a"});
  assert.notEqual(freshEdit,edit,"closed Terrain record opens fresh");
  await freshEdit.close();
  assert.equal(shows.length,0,"no preview is written before a valid plan");
 }finally{
  proto.render=originalRender;proto.close=originalClose;globalThis.game=previousGame;
 }
});

test("H25 preview cleanup runs if Foundry's close throws",async()=>{
 const original=globalThis.game,proto=globalThis.foundry.applications.api.ApplicationV2.prototype;
 const render=proto.render,close=proto.close;
 const calls=[];
 try{
  globalThis.game={user:{isGM:true}};
  proto.render=function(){return this;};
  proto.close=async function(){throw Error("Native close failed");};
  const app=openAtlasRegionGenerator({id:"h25-error"},"road",{
   clearTerrainPreview:owner=>calls.push(owner)
  },()=>{});
  await assert.rejects(()=>app.close(),/Native close failed/);
  assert.ok(calls.includes(app._previewOwner));
  assert.equal(app._closed,true);
 }finally{
  proto.render=render;proto.close=close;globalThis.game=original;
 }
});

test("H30 selecting a Map Marker from another Road keeps its identity across render",async()=>{
 const {terrainV2DraftFlag}=await import("../scripts/terrain-v2-draft.js");
 const atlas={roads:[{id:"road",name:"North Road"}],
   nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0}],
   segments:[{id:"s",roadId:"road",from:"a",to:"b",via:[]}],
   checkpoints:[{id:"independent",roadId:null,nodeId:"b",name:"West Gate"}]};
 const selected={roadId:"road",kind:"checkpoint",first:"independent",
   areaShape:"grid",gridRings:0};
 const flag=terrainV2DraftFlag(atlas,selected,100);
 assert.deepEqual(flag.nodeIds,["b"]);
 assert.deepEqual(flag.checkpointIds,["independent"]);
 assert.equal(flag.kind,"checkpoint");
});

test("H32 Terrain pick tracks have 75/25 proportions",async()=>{
 const {readFileSync}=await import("node:fs");
 const css=readFileSync(new URL("../styles/atlas-components.css",import.meta.url),"utf8");
 const rule=css.match(/\.atlas-terrain-pick-split\s*\{([^}]+)\}/)?.[1]??"";
 assert.match(rule,/grid-template-columns:minmax\(0,3fr\) minmax\(0,1fr\)/);
 assert.equal(3/4,.75);
 assert.equal(1/4,.25);
});

test("B4a eligible Terrain form submits v2 draft through normal Save and never writes road data",async()=>{
 const previous={document:globalThis.document,canvas:globalThis.canvas,game:globalThis.game,
  CONFIG:globalThis.CONFIG,window:globalThis.window,ui:globalThis.ui};
 const base=globalThis.foundry.applications.api.ApplicationV2.prototype;
 const nativeRender=base.render;
 const {planSceneGeneratedRegion,saveGeneratedNativeRegion}=await import("../scripts/generated-region.js");
 const {captureGeneratedTerrainEdit,saveEditedGeneratedTerrain}=await import("../scripts/generated-terrain-editor.js");
 const atlas={schemaVersion:5,coordinateSpace:"image",revision:3,enabled:true,calibration:null,
  roads:[{id:"r",name:"Road",travelPresetId:"land-plains-paved-road"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:200,y:0}],
  segments:[{id:"s",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
  checkpoints:[{id:"m",roadId:"r",nodeId:"a",name:"Marker",elevationMeters:null}]};
 const writes=[],regions=new Map();
 const scene={id:"b4a-form",grid:{type:1,size:100,distance:5,units:"km"},regions,
  canUserModify:()=>true,getFlag:(_scope,key)=>key==="atlas"?atlas:null,
  setFlag:()=>{throw Error("No road graph writes");},
  async createEmbeddedDocuments(type,items){
   writes.push({type,items});
   const item=items[0],region={id:regions.size?"new-region-"+regions.size:"new-region",name:item.name,color:item.color,shapes:item.shapes,
    behaviors:item.behaviors,canUserModify:()=>true,
    getFlag:(scope,key)=>item.flags[scope]?.[key],
    async update(patch){
      writes.push({type:"Region update",patch});
      for(const [key,value] of Object.entries(patch)){
        if(key.startsWith("flags.")){
          const [,scope,flag]=key.split(".");item.flags[scope][flag]=value;
        }else this[key]=value;
      }
      return this;
    }};
   regions.set(region.id,region);return [region];
  }};
 let app=null;
 try{
  globalThis.document={createElement:tag=>new Element(tag)};
  globalThis.game={user:{isGM:true},settings:{get:()=>null},i18n:{localize:key=>key,lang:"en"}};
  globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:class{
   static schema={fields:{difficulties:{}}};constructor(source){this.source=source;}
   validate(){return true;}toObject(){return this.source;}
  }}},Token:{movement:{actions:{walk:{label:"Walk"}}}}};
  globalThis.window={innerWidth:1200,innerHeight:900};
  globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
  globalThis.canvas={ready:true,scene,dimensions:{sceneX:0,sceneY:0},
   grid:{getOffset:()=>({i:0,j:0}),getAdjacentOffsets:({i,j})=>
    [{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1}]}};
  base.render=function(){app=this;return this;};
  openAtlasRegionGenerator(scene,"r",{draft:()=>null,
   generateRegion:(_scene,settings)=>{
    const plan=planSceneGeneratedRegion(scene,settings);
    return saveGeneratedNativeRegion(scene,plan,{regionName:settings.terrainName,
     presetId:settings.presetId,costSnapshot:settings.movementCosts,
     applyNativeCost:settings.applyNativeCost,
     expectedCosts:settings.applyNativeCost?settings.movementCosts:null});
   }},()=>{});
  const body=await app._renderHTML();
  const save=buttons(body).find(b=>b.textContent==="Save Terrain");
  assert.equal(save.disabled,false);assert.equal(writes.length,0);
  await save.listeners.get("click")(new Event("click",{cancelable:true}));
  assert.equal(writes.length,1);
  assert.equal(writes[0].type,"Region");
  assert.equal(writes[0].items[0].flags["fvtt-atlas-navigation"].generatedRegion.schemaVersion,2);
  assert.equal(app._closed,true);
  // B4b: reopen the same native Region, fixed marker and coverage, update only through explicit Save.
  const snapshot=captureGeneratedTerrainEdit(scene,"new-region");
  openAtlasRegionGenerator(scene,"r",{draft:()=>null,
    generateRegion:()=>{throw Error("Edit must not create a second Region");},
    saveEditedTerrain:(_scene,id,settings,expected)=>
      saveEditedGeneratedTerrain(scene,id,settings,expected)},()=>{},null,snapshot);
  const edit=await app._renderHTML();
  assert.match(textContents(edit),/Marker/);
  assert.equal(buttons(edit).some(b=>b.textContent==="Pick on map"||b.textContent==="Choose"),false);
  const find=(root,predicate)=>predicate(root)?root:
    (root.children??[]).map(child=>find(child,predicate)).find(Boolean);
  const name=find(edit,e=>e.tag==="input"&&e.attributes?.get("aria-label")==="Terrain name");
  name.value="Renamed Terrain";name.listeners.get("input")();
  const editSave=buttons(edit).find(b=>b.textContent==="Save Terrain");
  assert.equal(editSave.disabled,false);
  assert.equal(writes.length,1);
  await editSave.listeners.get("click")(new Event("click",{cancelable:true}));
  assert.equal(writes.length,2);assert.equal(writes[1].type,"Region update");
  assert.deepEqual(writes[1].patch,{name:"Renamed Terrain"});
  assert.equal(regions.size,1);assert.equal(app._closed,true);
  // A fixed stand-alone Grid area has one shape, not an invalid one-option segmented control.
  const independent={...snapshot,metadata:{...snapshot.metadata,roadId:null}};
  openAtlasRegionGenerator(scene,null,{draft:()=>null},()=>{},null,independent);
  const standalone=await app._renderHTML();
  assert.match(textContents(standalone),/Grid cells/);
  assert.equal(buttons(standalone).some(b=>b.textContent==="Linear"),false);
  assert.equal(buttons(standalone).some(b=>b.textContent==="Pick on map"),false);
  await app.close();
  // B4c: real pointer dispatch, explicit Save, failed Region creation after
  // graph commit; the same window must retain committed anchors and retry.
  const originalCreate=scene.createEmbeddedDocuments;
  let failRegion=true,graphWrites=0,idSequence=0,blockedByJourney=false;
  scene.setFlag=async(_scope,key,value)=>{
    assert.equal(key,"atlas");graphWrites++;Object.assign(atlas,value);
  };
  scene.createEmbeddedDocuments=async(type,items)=>{
    if(failRegion){failRegion=false;throw Error("Native test creation failure");}
    return originalCreate.call(scene,type,items);
  };
  const priorUtils=globalThis.foundry.utils;
  globalThis.foundry.utils={...priorUtils,randomID:()=>("test_node_"+(++idSequence))};
  try{
    const canvasTarget=new EventTarget(),keyTarget=new EventTarget();
    canvasTarget.classList={add(){},remove(){}};
    Object.assign(globalThis.canvas,{stage:{scale:{x:1}},app:{canvas:canvasTarget},
      canvasCoordinatesFromClient:({x,y})=>({x,y})});
    Object.assign(globalThis.window,{
      addEventListener:keyTarget.addEventListener.bind(keyTarget),
      removeEventListener:keyTarget.removeEventListener.bind(keyTarget)
    });
    base.render=function(){if(!this.terrainPick)app=this;return this;};
    const sendPointer=(x,time)=>{
      const event=new Event("pointerdown",{cancelable:true});
      Object.defineProperties(event,{button:{value:0},clientX:{value:x},clientY:{value:0},
        timeStamp:{value:time}});
      canvasTarget.dispatchEvent(event);assert.equal(event.defaultPrevented,true);
    };
    openAtlasRegionGenerator(scene,"r",{draft:()=>null,
      stagedTerrainSaveBlock:()=>blockedByJourney?"Finish the recoverable Journey first.":"",
      generateRegion:(_scene,settings)=>{
        const plan=planSceneGeneratedRegion(scene,settings);
        return saveGeneratedNativeRegion(scene,plan,{regionName:settings.terrainName,
          presetId:settings.presetId,costSnapshot:settings.movementCosts,
          applyNativeCost:settings.applyNativeCost,
          expectedCosts:settings.applyNativeCost?settings.movementCosts:null,
          onNodesCommitted:settings.onNodesCommitted});
      }},()=>{});
    let corridor=await app._renderHTML();
    const coverage=find(corridor,e=>e.tag==="select"&&e.children?.some(c=>c.value==="corridor"));
    coverage.value="corridor";coverage.listeners.get("change")();
    corridor=await app._renderHTML();
    await buttons(corridor).find(b=>b.attributes.get("aria-label")==="Choose start node on map").listeners.get("click")();
    sendPointer(50,1000);sendPointer(50,1100);
    corridor=await app._renderHTML();
    await buttons(corridor).find(b=>b.attributes.get("aria-label")==="Choose end node on map").listeners.get("click")();
    sendPointer(200,1500);
    corridor=await app._renderHTML();
    assert.match(textContents(corridor),/A road node will be added when you save/);
    blockedByJourney=true;corridor=await app._renderHTML();
    assert.equal(buttons(corridor).find(b=>b.textContent==="Save Terrain").disabled,true);
    assert.match(textContents(corridor),/Finish the recoverable Journey first/);
    assert.equal(graphWrites,0);
    blockedByJourney=false;corridor=await app._renderHTML();
    const reviewedName=find(corridor,e=>e.tag==="input"&&e.attributes.get("aria-label")==="Terrain name").value;
    let corridorSave=buttons(corridor).find(b=>b.textContent==="Save Terrain");
    assert.equal(corridorSave.disabled,false);assert.equal(graphWrites,0);
    await corridorSave.listeners.get("click")(new Event("click",{cancelable:true}));
    assert.equal(graphWrites,1);assert.equal(app._closed,false);
    corridor=await app._renderHTML();
    assert.match(textContents(corridor),/nodes? (?:were |was )?added|nodes? (?:are |is )?saved/i);
    assert.doesNotMatch(textContents(corridor),/A road node will be added when you save/);
    assert.equal(find(corridor,e=>e.tag==="input"&&e.attributes.get("aria-label")==="Terrain name").value,reviewedName);
    const real=atlas.nodes.find(n=>n.x===50&&n.y===0);
    assert.ok(real&&!real.id.startsWith("atlas_pending_"));
    corridorSave=buttons(corridor).find(b=>b.textContent==="Save Terrain");
    assert.equal(corridorSave.disabled,false);
    await corridorSave.listeners.get("click")(new Event("click",{cancelable:true}));
    assert.equal(graphWrites,1,"retry does not split twice");
    assert.equal(app._closed,true);
    const added=writes.at(-1).items[0].flags["fvtt-atlas-navigation"].generatedRegion;
    assert.equal(added.nodeIds[0],real.id);
  }finally{globalThis.foundry.utils=priorUtils;}
 }finally{
  if(app&&!app._closed)await app.close();
  base.render=nativeRender;
  for(const [key,value] of Object.entries(previous))globalThis[key]=value;
 }
});
