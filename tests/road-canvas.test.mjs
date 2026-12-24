import { nativeFogCells } from "../scripts/atlas-manual-fog-geometry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { RoadCanvasController } from "../scripts/road-canvas.js";
import {TerritoryViewOverlay} from "../scripts/territory-view-overlay.js";
import {getGmAtlasCanvasLayers} from "../scripts/atlas-gm-canvas-stack.js";
import { readAtlas } from "../scripts/atlas-storage.js";
import { createEmptyAtlas, upgradeAtlasRoadAppearance, upgradeAtlasRoadTextAppearance } from "../scripts/atlas-model.js";
import { addRoad } from "../scripts/road-model.js";
import { addRoadCheckpoint, addIndependentCheckpoint, editCheckpointAppearance } from "../scripts/checkpoint-model.js";
import { DEFAULT_CHECKPOINT_APPEARANCE } from "../scripts/checkpoint-appearance.js";
import { saveNewIndependentCheckpoint, saveRelocatedIndependentCheckpoint } from "../scripts/road-storage.js";
import { setRoadPlayerVisibility, setCheckpointPlayerVisibility }
  from "../scripts/player-visibility.js";
import { defaultPartyExploration, setCheckpointKnowledge }
  from "../scripts/party-exploration-model.js";
import { DEFAULT_ROAD_APPEARANCE, DEFAULT_WORLD_ROAD_APPEARANCE, ROAD_CURVE_SETTING,
  ROAD_APPEARANCE_SETTING } from "../scripts/road-appearance.js";

function setup() {
  const listeners = new Map();
  const docListeners = new Map();
  const element = {
    addEventListener: (key, handler) => listeners.set(key, handler),
    removeEventListener: (key, handler) => { if (listeners.get(key) === handler) listeners.delete(key); }
  };
  const doc = {
    addEventListener: (key, handler) => docListeners.set(key, handler),
    removeEventListener: (key, handler) => {
      if (docListeners.get(key) === handler) docListeners.delete(key);
    }
  };
  let saved;
  const scene = {
    id: "canvas-scene",
    canUserModify: () => true,
    getFlag: (_scope, key) => key === "atlas" ? saved : null,
    async setFlag(_module, _flag, value) { saved = value; }
  };
  class Graphics {
    destroyed = false;
    strokes = 0;
    drawn = [];
    clear() { this.strokes = 0; this.drawn = []; }
    moveTo(x, y) { this.drawn.push({ x, y }); return this; }
    lineTo(x, y) { this.drawn.push({ x, y }); return this; }
    stroke() { this.strokes++; return this; }
    circle() { return this; }
    fill() { return this; }
    destroy() { this.destroyed = true; }
  }
  const canvas = {
    ready: true,
    scene,
    dimensions: { sceneX: 10, sceneY: 30, sceneRect: { contains: () => true } },
    app: { canvas: element },
    canvasCoordinatesFromClient: ({ x, y }) => ({ x: x * 2, y: y * 2 }),
    interface: {
      addChild(g) { g.parent = this; },
      removeChild(g) { g.parent = null; }
    },
    primary: {
      addChild(g) { g.parent = this; },
      removeChild(g) { g.parent = null; }
    }
  };
  const notifications = { info: [], error: [], warn: [] };
  const notify = {};
  for (const name of Object.keys(notifications)) {
    notify[name] = message => notifications[name].push(message);
  }
  let n = 0;
  const prompts = [];
  const detachPrompts = [];
  let approve = true;
  let detachApproved = true;
  const controller = new RoadCanvasController({
    canvasProvider: () => canvas, doc: () => doc,
    idFactory: () => "node" + ++n, notify: () => notify,
    confirmAttach: async details => { prompts.push(details); return approve; },
    confirmDetach: async details => { detachPrompts.push(details); return detachApproved; }
  });
  return { controller, scene, canvas, doc, listeners, docListeners, notifications, Graphics,
    prompts, approve: value => { approve = value; },
    detachPrompts, approveDetach: value => { detachApproved = value; } };
}

function pointEvent(x, y) {
  let prevented = false;
  return {
    button: 0, clientX: x, clientY: y,
    preventDefault() { prevented = true; },
    stopImmediatePropagation() {},
    get prevented() { return prevented; }
  };
}

test("Atlas Road layer modes are distinct and switching never commits Scene state",()=>{
  const m=setup();let repaints=0;
  m.controller.refresh=()=>{repaints++;};
  assert.equal(m.controller.viewMode,"roads");
  assert.equal(m.controller.setViewMode("terrain"),true);
  assert.equal(m.controller.viewMode,"terrain");
  assert.equal(m.controller.setViewMode("corridors"),true);
  assert.equal(m.controller.viewMode,"corridors");
  assert.equal(m.controller.setViewMode("corridors"),false);
  assert.equal(m.controller.setViewMode("roads"),true);
  assert.throws(()=>m.controller.setViewMode("other"),/Unsupported/);
  assert.equal(repaints,3,"identical preferences must not trigger redundant repaints");
  assert.equal(m.scene.getFlag("fvtt-atlas-navigation","atlas"),undefined,
    "changing the view must never persist Road/Region geometry");
  m.controller.tearDown();
});

test("v0.2.22 idle GM Shift-click opens a road without requiring label visibility", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.canvas.stage = { scale: { x: 1 } };
    let id = 0;
    const saved = addRoad(createEmptyAtlas(), {
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      name: "Quiet road", idFactory: () => "shift" + ++id
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", saved);
    const hits = [];
    m.controller.setShortcutHandler((scene, target) => hits.push({ scene, target }));
    assert.ok(m.listeners.has("pointerdown"));
    const ordinary = { ...pointEvent(25, 15), shiftKey: false };
    m.listeners.get("pointerdown")(ordinary);
    await Promise.resolve();
    assert.equal(hits.length, 0);
    const selected = { ...pointEvent(25, 15), shiftKey: true };
    m.listeners.get("pointerdown")(selected);
    await Promise.resolve();
    assert.deepEqual(hits.map(hit => hit.target),
      [{ kind: "road", id: saved.roads[0].id }]);
    m.controller.tearDown();
    assert.equal(m.listeners.has("pointerdown"), false);
  } finally { Object.assign(globalThis, previous); }
});

test("idle Shift-click on a Road and Map Marker reuses minimized record instances",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try{
    globalThis.game={user:{isGM:true}};
    globalThis.PIXI={Graphics:m.Graphics};
    m.canvas.stage={scale:{x:1}};
    let id=0;const idFactory=()=>"reopen"+ ++id;
    let atlas=addRoad(createEmptyAtlas(),{name:"Road",points:[{x:0,y:0},{x:200,y:0}],idFactory});
    atlas=addRoadCheckpoint(atlas,{roadId:atlas.roads[0].id,
      candidate:{kind:"node",nodeId:atlas.segments[0].from},name:"Marker",idFactory});
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    const {createAtlasRecordWindows}=await import("../scripts/atlas-record-window.js");
    const registry=createAtlasRecordWindows(),calls=[];
    for(const [kind,record] of [["road",atlas.roads[0]],["checkpoint",atlas.checkpoints[0]]]){
      const app={minimized:true,draft:{name:record.name+" edited"},activePage:"Appearance",
        async maximize(){this.minimized=false;calls.push(kind+":maximize");},
        bringToFront(){calls.push(kind+":raise");},
        element:{focus(){calls.push(kind+":focus");}}};
      await registry.track(record.id,app,()=>{calls.push(kind+":render");});
    }
    m.controller.setShortcutHandler((_scene,target)=>registry.focus(target.id));
    for(const [x,y] of [[80,15],[5,15]]){
      m.listeners.get("pointerdown")({...pointEvent(x,y),shiftKey:true});
      await new Promise(resolve=>setImmediate(resolve));
    }
    assert.deepEqual(calls,["road:render","checkpoint:render","road:maximize","road:raise","road:focus",
      "checkpoint:maximize","checkpoint:raise","checkpoint:focus"]);
    for(const record of [atlas.roads[0],atlas.checkpoints[0]]){
      const app=registry.get(record.id);
      assert.equal(app.minimized,false);
      assert.equal(app.draft.name,record.name+" edited");
      assert.equal(app.activePage,"Appearance");
    }
    assert.equal(m.scene.getFlag("fvtt-atlas-navigation","atlas"),atlas);
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("Navigation and Paint Territory reserve road/checkpoint Shift-click without consuming the pointer", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.canvas.stage = { scale: { x: 1 } };
    let id = 0;
    const idFactory = () => "reserved" + ++id;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      name: "Reserved road", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      roadId: atlas.roads[0].id, name: "Reserved checkpoint",
      elevationMeters: null, idFactory
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    let navigationActive = true;
    let territoryPainting = false;
    const hits = [];
    m.controller.setShortcutHandler((scene, target) => hits.push(target), {
      isReserved: () => navigationActive || territoryPainting
    });
    const click = (x, y) => {
      const event = pointEvent(x, y);
      event.shiftKey = true;
      m.listeners.get("pointerdown")(event);
      return event;
    };
    const roadWhileNavigating = click(25, 15);
    const checkpointWhileNavigating = click(5, 15);
    await Promise.resolve();
    assert.equal(roadWhileNavigating.prevented, false);
    assert.equal(checkpointWhileNavigating.prevented, false);
    assert.deepEqual(hits, [], "road/checkpoint editors must not open during Navigation");
    assert.deepEqual(m.notifications.info, [], "Navigation must also reserve cluster warnings");

    navigationActive = false;
    territoryPainting = true;
    const roadWhilePainting = click(25, 15);
    const checkpointWhilePainting = click(5, 15);
    await Promise.resolve();
    assert.equal(roadWhilePainting.prevented, false);
    assert.equal(checkpointWhilePainting.prevented, false);
    assert.deepEqual(hits, [], "Shift+erase must not open road or checkpoint editors");
    assert.deepEqual(m.notifications.info, [], "painting must not trigger cluster warnings");

    territoryPainting = false;
    assert.equal(click(25, 15).prevented, true);
    assert.equal(click(5, 15).prevented, true);
    await Promise.resolve();
    assert.deepEqual(hits.map(target => target.kind), ["road", "checkpoint"],
      "idle Shift-click must immediately return to its usual editing behavior");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("v0.2.22 canvas zoom redraws checkpoint overlay after a short debounce", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.canvas.stage = { scale: { x: 1 } };
    m.controller.refresh();
    assert.equal(m.controller.lastZoom, 1);
    m.canvas.stage.scale.x = 3;
    m.controller.onCanvasPan(m.canvas);
    await new Promise(resolve => setTimeout(resolve, 85));
    assert.equal(m.controller.lastZoom, 3);
    m.controller.tearDown();
  } finally { Object.assign(globalThis, previous); }
});

test("canvas teardown cancels Locate Road pulse timer before it can redraw", () => {
  const previous = {game:globalThis.game,PIXI:globalThis.PIXI,
    setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
  const m=setup();
  const intervals=new Map();
  let serial=0;
  try {
    globalThis.game={user:{isGM:true}};
    globalThis.PIXI={Graphics:m.Graphics};
    globalThis.setInterval=callback=>{
      const id=++serial;intervals.set(id,callback);return id;
    };
    globalThis.clearInterval=id=>intervals.delete(id);
    m.canvas.stage={scale:{x:1}};
    m.controller.focusOn(m.scene,"road","road-1");
    assert.equal(intervals.size,1,"Locate Road schedules one temporary pulse");
    const queued=intervals.values().next().value;
    m.controller.tearDown();
    assert.equal(intervals.size,0,"teardown clears the temporary pulse interval");
    assert.equal(m.controller.focusTarget,null,"teardown clears stale focus state");
    assert.equal(m.controller.focusTimer,null,"there is no timer to redraw a torn-down canvas");
    const count=m.controller.getOverlayDiagnostics().refreshes;
    queued();
    assert.equal(m.controller.getOverlayDiagnostics().refreshes,count,
      "an already queued pulse callback cannot recreate a torn-down overlay");
  } finally {Object.assign(globalThis,previous);}
});

test("overlay diagnostics count redraw/graphics lifecycle without touching Scene data",()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try {
    globalThis.game={user:{isGM:true}};
    globalThis.PIXI={Graphics:m.Graphics};
    m.canvas.stage={scale:{x:1}};
    m.controller.refresh();m.controller.refresh();
    const before=m.controller.getOverlayDiagnostics();
    assert.equal(before.refreshes,2);
    assert.equal(before.graphicsCreated,1,"one graphics instance survives redraw");
    assert.equal(before.graphicsDestroyed,0);
    assert.equal(before.last.sceneId,m.scene.id);
    m.controller.onCanvasPan(m.canvas);
    assert.equal(m.controller.getOverlayDiagnostics().panRequests,1);
    m.controller.tearDown();
    const after=m.controller.getOverlayDiagnostics();
    assert.equal(after.graphicsDestroyed,1);
    assert.equal(after.teardowns,1);
    assert.equal(m.controller.graphics,null);
    assert.equal(Object.hasOwn(m.scene,"flags"),false);
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("stale pan and fog callbacks cannot refresh graphics after teardown",()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI,
    setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  const m=setup();
  const callbacks=new Map();
  let serial=0;
  try {
    globalThis.game={user:{isGM:false}};
    globalThis.PIXI={Graphics:m.Graphics};
    globalThis.setTimeout=callback=>{
      const id=++serial;callbacks.set(id,callback);return id;
    };
    globalThis.clearTimeout=id=>callbacks.delete(id);
    m.canvas.stage={scale:{x:1}};
    m.controller.onCanvasPan(m.canvas);
    m.controller.onFogRefresh();
    assert.equal(callbacks.size,2);
    const queued=[...callbacks.values()];
    m.controller.tearDown();
    assert.equal(callbacks.size,0,"both scheduled draws are canceled");
    const count=m.controller.getOverlayDiagnostics().refreshes;
    queued.forEach(callback=>callback());
    assert.equal(m.controller.getOverlayDiagnostics().refreshes,count,
      "callbacks already queued by the event loop cannot resurrect the overlay");
    assert.equal(m.controller.graphics,null);
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("invalid player fog flags do not interrupt the independent opaque fog renderer",()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  const original=m.scene.getFlag;
  const warn=console.warn;
  try{
    globalThis.game={user:{isGM:false}};
    globalThis.PIXI={Graphics:m.Graphics};
    m.scene.getFlag=(scope,key)=>key==="manualFog"?
      {schemaVersion:1,enabled:true,revealed:[],hidden:[{x:NaN,y:4}]}:
      original(scope,key);
    console.warn=()=>{};
    assert.doesNotThrow(()=>m.controller.refresh(),
      "an invalid player flag cannot abort the following manual Fog controller refresh");
    assert.equal(m.controller.graphics,null);
  }finally{console.warn=warn;m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("late icon texture load does not redraw after Canvas teardown",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI,
    foundry:globalThis.foundry};
  const m=setup();
  let resolveTexture;
  try {
    globalThis.game={user:{isGM:true}};
    globalThis.PIXI={Graphics:m.Graphics};
    globalThis.foundry={canvas:{loadTexture:()=>new Promise(resolve=>{
      resolveTexture=resolve;
    })}};
    m.canvas.stage={scale:{x:1}};
    let n=0;
    const idFactory=()=>"late"+ ++n;
    let atlas=addRoad(createEmptyAtlas(),{
      points:[{x:0,y:0},{x:100,y:0}],name:"Temporary",idFactory});
    atlas=addRoadCheckpoint(atlas,{roadId:atlas.roads[0].id,
      candidate:{kind:"node",nodeId:atlas.segments[0].from},
      name:"Late texture",elevationMeters:null,idFactory});
    atlas=editCheckpointAppearance(atlas,{
      checkpointId:atlas.checkpoints[0].id,
      appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,type:"fa",icon:"mountain"}
    });
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    m.controller.refresh();
    await Promise.resolve();
    assert.equal(typeof resolveTexture,"function","native texture load is pending");
    m.controller.tearDown();
    const afterTeardown=m.controller.getOverlayDiagnostics().refreshes;
    resolveTexture({name:"finished-late"});
    await Promise.resolve();await Promise.resolve();
    assert.equal(m.controller.getOverlayDiagnostics().refreshes,afterTeardown);
    assert.equal(m.controller.graphics,null,"late completion cannot recreate Pixi graphics");
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("v0.2.23 GM canvas clusters nearby checkpoints, previews names, and expands on zoom", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(text, style) {
      this.text = String(text); this.style = style;
      this.anchor = { set() {} }; this.position = { set() {} };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 0.5 } };
    let id = 0;
    const idFactory = () => "near" + ++id;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 10, y: 10 }, { x: 50, y: 10 }],
      name: "Stone Road", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      roadId: atlas.roads[0].id, name: "Bridge", elevationMeters: 10, idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].to },
      roadId: atlas.roads[0].id, name: "Ford", elevationMeters: 20, idFactory
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.equal(m.controller.clusterHoverGeometry.length, 1);
    assert.equal(m.controller.checkpointHoverGeometry.length, 0);
    const group = m.controller.clusterHoverGeometry[0];
    m.listeners.get("pointermove")({ clientX: group.x / 2, clientY: group.y / 2 });
    assert.ok(m.controller.labels.some(label => String(label.text ?? "").includes("2 checkpoints")));
    assert.ok(m.controller.labels.some(label => String(label.text ?? "").includes("Bridge")));
    let shortcuts = 0;
    m.controller.setShortcutHandler(() => { shortcuts++; });
    const event = { ...pointEvent(group.x / 2, group.y / 2), shiftKey: true };
    m.listeners.get("pointerdown")(event);
    await Promise.resolve();
    assert.equal(shortcuts, 0, "collapsed cluster must not open the wrong checkpoint");
    assert.match(m.notifications.info.at(-1), /Zoom in/);
    m.canvas.stage.scale.x = 2;
    m.controller.refresh();
    assert.equal(m.controller.clusterHoverGeometry.length, 0);
    assert.ok(m.controller.checkpointHoverGeometry.length >= 2);
    m.controller.tearDown();
  } finally { Object.assign(globalThis, previous); }
});

test("v0.2.23 checkpoint quick info works with labels Off without changing Scene flags", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(text, style) {
      this.text = String(text); this.style = style;
      this.anchor = { set() {} }; this.position = { set() {} };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 2 } };
    let n = 0;
    const idFactory = () => "quick" + ++n;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 20, y: 30 }, { x: 170, y: 30 }],
      name: "Quiet Trail", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      roadId: atlas.roads[0].id, name: "Old Watchtower",
      elevationMeters: 125, idFactory
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    const persisted = readAtlas(m.scene);
    assert.equal(m.controller.labels.filter(label => label instanceof Text &&
      label.text === "Old Watchtower").length, 0, "no checkpoint title before hover");
    const checkpoint = m.controller.checkpointHoverGeometry[0];
    m.listeners.get("pointermove")(pointEvent(checkpoint.x / 2, checkpoint.y / 2));
    const preview = m.controller.labels.find(label => label instanceof Text &&
      label.text.includes("Old Watchtower"));
    assert.ok(preview);
    assert.doesNotMatch(preview.text, /Road: Quiet Trail/,
      "legacy Road quick-info is removed when Map Marker Road banner is off");
    assert.match(preview.text, /Elevation: 125 m/);
    assert.deepEqual(readAtlas(m.scene), persisted, "hover presentation is read-only");
    m.listeners.get("pointerleave")();
    assert.equal(m.controller.labels.filter(label => label instanceof Text &&
      label.text.includes("Old Watchtower")).length, 0, "hover title cleared");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("GM checkpoint hover title and elevation render above a later Territory border",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup(),stack=[];
  m.canvas.interface.addChild=function(node){
    if(node.parent===this)this.removeChild(node);
    node.parent=this;stack.push(node);
  };
  m.canvas.interface.removeChild=function(node){
    const index=stack.indexOf(node);if(index>=0)stack.splice(index,1);
    node.parent=null;
  };
  class Text{
    constructor(content){this.text=String(content);this.anchor={set(){}};
      this.position={set(){}};}
    destroy(){this.destroyed=true;}
  }
  m.Graphics.prototype.addChild=function(node){node.parent=this;};
  try{
    globalThis.game={user:{isGM:true}};
    globalThis.PIXI={Graphics:m.Graphics,Text};
    m.canvas.stage={scale:{x:1}};
    let id=0;
    let atlas=addRoad(createEmptyAtlas(),{name:"Millstone Road",
      points:[{x:20,y:20},{x:120,y:20}],idFactory:()=>`hover${++id}`});
    atlas=addRoadCheckpoint(atlas,{roadId:atlas.roads[0].id,
      candidate:{kind:"node",nodeId:atlas.segments[0].from},
      name:"Southern Bridge",elevationMeters:110,idFactory:()=>`hover${++id}`});
    atlas=editCheckpointAppearance(atlas,{checkpointId:atlas.checkpoints[0].id,
      appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,labelMode:"hover",
        showRoadName:true}});
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    m.controller.refresh();
    const territoryBorder={id:"territory-border"};
    m.canvas.interface.addChild(territoryBorder);
    const cp=m.controller.checkpointHoverGeometry[0];
    m.listeners.get("pointermove")(pointEvent(cp.x/2,cp.y/2));
    const title=m.controller.labels.find(label=>label.text==="Southern Bridge");
    const road=m.controller.labels.find(label=>label.text==="Millstone Road");
    const info=m.controller.labels.find(label=>label.text?.includes("Elevation: 110"));
    for(const label of [title,road,info]){
      assert.ok(label,"checkpoint details appear on hover");
      assert.equal(label.parent,m.canvas.interface,
        "hover text is directly above native Territory borders, not inside road strokes");
      assert.ok(stack.indexOf(label)>stack.indexOf(territoryBorder));
    }
    assert.ok(stack.indexOf(m.controller.graphics)<stack.indexOf(territoryBorder),
      "the Road/Checkpoint graphics themselves remain beneath Territory boundaries");
    m.listeners.get("pointerleave")();
    assert.equal(stack.includes(title),false,"hover text is removed on pointer leave");
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("GM Atlas canvas stack keeps Territory names above Roads after either renderer refreshes",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI,canvas:globalThis.canvas};
  const m=setup();
  class Container{
    constructor(){this.children=[];this.parent=null;this.destroyed=false;}
    addChild(item){
      item.parent?.removeChild?.(item);
      this.children.push(item);item.parent=this;return item;
    }
    removeChild(item){
      const index=this.children.indexOf(item);
      if(index>=0)this.children.splice(index,1);
      item.parent=null;
    }
    destroy(){this.destroyed=true;}
  }
  class Text{
    constructor(content){this.text=String(content);this.anchor={set(){}};
      this.position={set(){}};this.scale={set(){}};}
    destroy(){this.destroyed=true;}
  }
  m.Graphics.prototype.poly=function(){return this;};
  m.Graphics.prototype.addChild=function(item){item.parent=this;return item;};
  try{
    globalThis.game={user:{id:"gm",isGM:true}};
    globalThis.PIXI={Container,Graphics:m.Graphics,Text};
    m.canvas.interface=new Container();
    m.canvas.stage={scale:{x:1}};
    globalThis.canvas=m.canvas;
    const region={id:"region1",name:"Some Village",color:"#e55bba",
      polygons:[{points:[0,0,200,0,200,200,0,200]}]};
    m.scene.regions=new Map([[region.id,region]]);
    let serial=0;
    let atlas=addRoad(createEmptyAtlas(),{name:"Main Road",
      points:[{x:20,y:20},{x:140,y:20}],idFactory:()=>`stack${++serial}`});
    atlas=addRoadCheckpoint(atlas,{roadId:atlas.roads[0].id,
      candidate:{kind:"node",nodeId:atlas.segments[0].from},
      name:"Bridge",idFactory:()=>`stack${++serial}`});
    atlas=editCheckpointAppearance(atlas,{checkpointId:atlas.checkpoints[0].id,
      appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,labelMode:"always"}});
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);

    // Road first, Territory second: labels are not tied to insertion order.
    m.controller.refresh();
    const overlay=new TerritoryViewOverlay();
    const entries=[{id:region.id,name:region.name,linked:true,invalid:false,
      geography:{kind:"village"}}];
    assert.equal(overlay.sync(m.scene,entries,{showNames:true}).shown,1);
    const stack=getGmAtlasCanvasLayers(m.canvas);
    const root=stack.terrain.parent;
    assert.equal(root.parent,m.canvas.interface);
    assert.deepEqual(root.children,[stack.terrain,stack.roads,
      stack.territoryNames,stack.roadLabels,stack.hover]);
    assert.equal(overlay.layer.parent,stack.terrain);
    assert.equal(m.controller.graphics.parent,stack.roads);
    assert.equal(overlay.labels[0].parent,overlay.labelLayer);
    assert.equal(overlay.labelLayer.parent,stack.territoryNames);
    assert.ok(m.controller.labels.some(label=>label.parent===stack.roadLabels),
      "the road text uses a separate annotation tier above Territory names");

    // Territory first, Road refreshed later: same hierarchy and text order.
    overlay.sync(m.scene,entries,{showNames:true});
    m.controller.refresh();
    assert.equal(stack.terrain.parent,root);
    assert.equal(root.children.indexOf(stack.territoryNames)>
      root.children.indexOf(stack.roads),true);
    const checkpoint=m.controller.checkpointHoverGeometry[0];
    m.listeners.get("pointermove")(pointEvent(checkpoint.x/2,checkpoint.y/2));
    const hovered=m.controller.labels.find(label=>label.text==="Bridge");
    assert.equal(hovered.parent,stack.hover,
      "the active Checkpoint title remains in the highest Atlas tier");
    m.listeners.get("pointerleave")();
    assert.equal(stack.hover.children.includes(hovered),false);

    m.controller.tearDown();
    assert.equal(root.parent,m.canvas.interface,"the Territory renderer still owns labels");
    overlay.clear();
    assert.equal(root.parent,null,"the shared GM stack is released after both unmount");
    assert.equal(root.destroyed,true);
  }finally{
    m.controller.tearDown();
    Object.assign(globalThis,previous);
  }
});

test("v0.2.24 GM elevation preview sits below the checkpoint and road labels", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(text, style) {
      this.text = String(text); this.style = style;
      this.anchor = { set() {} };
      this.position = { set(x, y) { this.x = x; this.y = y; } };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 1 } };
    let i = 0;
    const idFactory = () => "elev" + ++i;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 20, y: 30 }, { x: 150, y: 30 }], name: "The Eyrie", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      roadId: atlas.roads[0].id, name: "Bridge West", elevationMeters: 120, idFactory
    });
    atlas = editCheckpointAppearance(atlas, {
      checkpointId: atlas.checkpoints[0].id,
      appearance: { ...DEFAULT_CHECKPOINT_APPEARANCE,
        labelMode: "hover", showRoadName: true }
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    m.listeners.get("pointermove")(pointEvent(15, 30));
    const labels = m.controller.labels;
    const name = labels.find(item => item.text === "Bridge West");
    const road = labels.find(item => item.text === "The Eyrie");
    const elevation = labels.find(item => item.text === "Elevation: 120 m");
    assert.ok(name && road && elevation);
    assert.ok(name.position.y < road.position.y);
    assert.ok(elevation.position.y > road.position.y + 10,
      "elevation starts below the road subtitle, not across it");
    assert.equal(elevation.position.x, name.position.x);
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("GM combined banner elevation is rendered once on hover", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(text, style) {
      this.text = String(text); this.style = style;
      this.anchor = { set() {} };
      this.position = { set(x, y) { this.x = x; this.y = y; } };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  try {
    globalThis.game = { user: { isGM: true }, settings:{get:(_scope,key)=>key==="measuringUnits"?"metric":undefined} };
    m.scene.grid={...m.scene.grid,units:"m"};
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 1 } };
    let i = 0;
    const idFactory = () => "elev" + ++i;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 20, y: 30 }, { x: 150, y: 30 }], name: "The Eyrie", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      roadId: atlas.roads[0].id, name: "Bridge West", elevationMeters: 426.72000000170686, idFactory
    });
    atlas = editCheckpointAppearance(atlas, {
      checkpointId: atlas.checkpoints[0].id,
      appearance: { ...DEFAULT_CHECKPOINT_APPEARANCE,
        labelMode: "hover", showRoadName: true,
        banner:{showType:false,showElevation:true,territoryRegionId:null,territorySceneId:null} }
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    m.listeners.get("pointermove")(pointEvent(15, 30));
    const labels = m.controller.labels;
    const name = labels.find(item => item.text === "Bridge West");
    const road = labels.find(item => item.text === "The Eyrie");
    const elevation = labels.filter(item => item.text?.includes("426.72"));
    assert.ok(name && road);
    assert.deepEqual(elevation.map(item=>item.text),["426.72 m"],
      "combined metadata must not also create a raw GM elevation tooltip");
    assert.ok(name.position.y < elevation[0].position.y);
    assert.ok(elevation[0].position.y < road.position.y);
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("GM checkpoint hover label displays the same live Journal access state as Territories",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI,
    foundry:globalThis.foundry};
  const m=setup();
  class Text{
    constructor(text,style){this.text=String(text);this.style=style;
      this.anchor={set(){}};this.position={set(){}};}
    destroy(){this.destroyed=true;}
  }
  m.Graphics.prototype.addChild=function(label){label.parent=this;};
  try{
    const gm={id:"gm",isGM:true},reader={id:"reader",isGM:false},
      other={id:"other",isGM:false};
    globalThis.game={user:gm,users:[gm,reader,other]};
    globalThis.PIXI={Graphics:m.Graphics,Text};
    let x=0;
    let atlas=addRoad(createEmptyAtlas(),{
      points:[{x:20,y:30},{x:170,y:30}],name:"Millstone-Dirwest Road",
      idFactory:()=>"journal"+(++x)});
    atlas=addRoadCheckpoint(atlas,{
      candidate:{kind:"node",nodeId:atlas.segments[0].from},
      roadId:atlas.roads[0].id,name:"Dirwest",elevationMeters:null,
      idFactory:()=>"journal"+(++x)});
    atlas=editCheckpointAppearance(atlas,{checkpointId:atlas.checkpoints[0].id,
      appearance:{...DEFAULT_CHECKPOINT_APPEARANCE,
        labelMode:"always",showRoadName:true}});
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    const id=atlas.checkpoints[0].id;
    const uuid="JournalEntry.abcdefghijklmnop";
    const originalGetFlag=m.scene.getFlag;
    m.scene.getFlag=(scope,key)=>key==="atlasJournalLinks"?
      {schemaVersion:1,roads:{},checkpoints:{[id]:uuid}}:
      originalGetFlag(scope,key);
    globalThis.foundry={utils:{fromUuid:async key=>key===uuid?{
      documentName:"JournalEntry",testUserPermission:user=>user.id==="reader"}:null}};
    m.controller.refresh();
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(m.controller.labels.some(label=>label.text==="Dirwest 📖 ◐"),
      "Checkpoint label shows current GM Observer status beside the name");
    assert.ok(m.controller.labels.some(label=>label.text==="Millstone-Dirwest Road"),
      "the Road subtitle is unchanged");
    m.controller.checkpointJournalStatuses.clear();
    globalThis.foundry.utils.fromUuid=async()=>null;
    m.controller.refresh();
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(m.controller.labels.some(label=>label.text==="Dirwest"),
      "a stale Journal no longer adds an unverified book icon");
    assert.equal(m.controller.labels.some(label=>String(label.text??"").includes("📖")),false);
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("v0.2.24.2 ordinary player sees only revealed geometry, with no hidden metadata or editing", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  const text = [];
  class Text {
    constructor(value) { this.text = String(value); text.push(this.text); }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  try {
    globalThis.game = { user: { isGM: false } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 1 } };
    let i = 0;
    const idFactory = () => "public" + ++i;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 20, y: 30 }, { x: 150, y: 30 }], name: "Secret Route", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      roadId: atlas.roads[0].id, name: "Hidden Shrine", elevationMeters: 999,
      idFactory
    });
    const roadId = atlas.roads[0].id;
    const checkpointId = atlas.checkpoints[0].id;
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.equal(m.controller.graphics, null, "legacy atlas is player-hidden");
    atlas = setCheckpointPlayerVisibility(atlas, { checkpointId, visible: true });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(m.controller.graphics, "visible checkpoint creates overlay");
    assert.equal(m.controller.graphics.drawn.length, 0, "hidden road contributes no path geometry; checkpoint borders may stroke");
    assert.equal(m.listeners.has("pointermove"), true,
      "an expressly revealed checkpoint can offer its name on hover");
    assert.equal(m.listeners.has("pointerdown"), false, "no GM shortcut capture");
    assert.deepEqual(text, [], "player receives neither hidden road nor checkpoint labels");
    atlas = setRoadPlayerVisibility(atlas, { roadId, visible: true });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(m.controller.graphics.drawn.length > 0, "explicitly revealed road contributes path geometry");
    atlas = setRoadPlayerVisibility(atlas, { roadId, visible: false });
    atlas = setCheckpointPlayerVisibility(atlas, { checkpointId, visible: false });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.equal(m.controller.graphics, null, "last hide removes player graphics entirely");
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v0.2.20 named road styles draw dashed overlay and show one hover label", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  const strokes = [];
  const oldStroke = m.Graphics.prototype.stroke;
  m.Graphics.prototype.stroke = function(options) {
    strokes.push({ options, points: this.drawn.slice() });
    return oldStroke.call(this, options);
  };
  m.Graphics.prototype.addChild = function(label) { label.parent = this; };
  class Text {
    constructor(text, style) { this.text = String(text); this.style = style;
      this.anchor = { set() {} };
      this.position = { set() {} }; this.destroyed = false; }
    destroy() { this.destroyed = true; }
  }
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    let n = 0;
    const atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }],
      name: "King's Road", idFactory: () => "test" + ++n
    });
    const modern = upgradeAtlasRoadAppearance(atlas);
    modern.roads[0].appearance = { color: "#c28436", width: 5, opacity: 0.8,
      pattern: "dashed", labelVisibility: "hover" };
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", modern);
    m.controller.refresh();
    assert.equal(m.controller.labels.length, 0, "hover label initially hidden");
    assert.ok(m.listeners.has("pointermove"));
    assert.ok(strokes.some(s => s.options?.color === 0xc28436 &&
      s.options?.width === 5 && s.options?.alpha === 0.8));
    const segments = strokes.flatMap(s => s.points);
    assert.ok(segments.length > 8, "dashes break one road into multiple drawn spans");
    m.listeners.get("pointermove")(pointEvent(25, 15));
    assert.equal(m.controller.labels.length, 1, "one label for one named road");
    assert.equal(m.controller.labels[0].text, "King's Road");
    assert.equal(m.controller.labels[0].style.fill, 0xffffff,
      "legacy v6 labels inherit the white text default");
    m.listeners.get("pointerleave")();
    assert.equal(m.controller.labels.length, 0, "label cleared after hover");
    m.controller.tearDown();
    assert.ok(!m.listeners.has("pointermove"), "hover listener cleaned up");
  } finally {
    m.controller.tearDown();
    m.Graphics.prototype.stroke = oldStroke;
    Object.assign(globalThis, previous);
  }
});

test("v0.2.21 checkpoint icons load locally and labels include owning road on hover", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI,
    foundry: globalThis.foundry };
  const m = setup();
  const loadedPaths = [];
  const sprites = [];
  class Sprite {
    constructor(texture) {
      this.texture = texture; this.anchor = { set() {} };
      this.position = { set(x, y) { this.x = x; this.y = y; } };
      this.destroyed = false; sprites.push(this);
    }
    destroy() { this.destroyed = true; }
  }
  class Text {
    constructor(content, style) {
      this.text = String(content); this.style = style;
      this.anchor = { set() {} }; this.position = { set(x, y) { this.x = x; this.y = y; } };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(obj) { obj.parent = this; };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.foundry = { canvas: { loadTexture: async src => {
      loadedPaths.push(src); return { src };
    } } };
    globalThis.PIXI = { Graphics: m.Graphics, Sprite, Text };
    let n = 0;
    const road = addRoad(createEmptyAtlas(), {
      points: [{ x: 20, y: 30 }, { x: 120, y: 30 }],
      name: "Mountain Track", idFactory: () => "appearance" + ++n
    });
    const cp = addRoadCheckpoint(road, {
      roadId: road.roads[0].id,
      candidate: { kind: "node", nodeId: road.segments[0].from },
      name: "Pass", elevationMeters: 300, idFactory: () => "appearance" + ++n
    });
    const styled = editCheckpointAppearance(cp, {
      checkpointId: cp.checkpoints[0].id,
      appearance: { ...DEFAULT_CHECKPOINT_APPEARANCE,
        type: "fa", icon: "mountain", size: 32, color: "#ffaa11",
        labelMode: "hover", showRoadName: true }
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", styled);
    m.controller.refresh();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(loadedPaths,
      ["modules/fvtt-atlas-navigation/assets/checkpoint-icons/mountain.svg"]);
    assert.equal(sprites.filter(sprite => sprite.tint === 0xffaa11).length, 1,
      "only the visible checkpoint marker uses the configured tint");
    assert.ok(sprites.length >= 9,
      "the silhouette border is rendered with offset sprites");
    assert.equal(sprites[0].width, 32);
    assert.equal(sprites[0].tint, 0xffaa11);
    assert.equal(sprites[0].position.x, 30);
    assert.equal(sprites[0].position.y, 30, "visual icon is anchored above the checkpoint node at y=60");
    const countWithBorder=sprites.length;
    const withoutBorder=editCheckpointAppearance(styled,{
      checkpointId:cp.checkpoints[0].id,
      appearance:{...styled.checkpoints[0].appearance,borderEnabled:false}
    });
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",withoutBorder);
    m.controller.refresh();
    const borderlessSprites=m.controller.labels.filter(item=>item instanceof Sprite);
    assert.ok(borderlessSprites.length>=1&&borderlessSprites.length<=2,
      "border Off must retain the icon while omitting its eight silhouette shadows");
    assert.ok(borderlessSprites.some(sprite=>sprite.tint===0xffaa11),
      "border Off preserves the authored Map Marker icon tint");
    assert.equal(borderlessSprites.filter(sprite=>sprite.tint===0x000000).length,0,
      "border Off suppresses all black silhouette sprites; un-tinted overlay sprites are unrelated");
    assert.ok(borderlessSprites.every(sprite=>sprites.slice(countWithBorder).includes(sprite)),
      "active render must not retain historical outlined sprites");
    assert.equal(m.controller.labels.filter(x => x instanceof Text).length, 0);
    // canvas point x=sceneX(10)+20, y=sceneY(30)+30 => client midpoint (15,30).
    m.listeners.get("pointermove")(pointEvent(15, 30));
    const title = m.controller.labels.find(l => l instanceof Text && l.text === "Pass");
    const subtitle = m.controller.labels.find(l => l instanceof Text &&
      l.text === "Mountain Track");
    assert.ok(title && subtitle, "checkpoint hover has distinct name and road labels");
    assert.equal(title.style.fontSize, 16);
    assert.equal(title.style.fontWeight, "bold");
    assert.equal(subtitle.style.fontSize, 12);
    assert.equal(subtitle.style.fontStyle, "italic");
    assert.ok(subtitle.position.y > title.position.y);
    m.listeners.get("pointerleave")();
    assert.equal(m.controller.labels.filter(x => x instanceof Text).length, 0);
    m.controller.tearDown();
    assert.ok(sprites.some(s => s.destroyed), "sprites released on teardown");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("v0.2.21.1 font glyph renders above checkpoint and hover works on icon", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI,
    foundry: globalThis.foundry, document: globalThis.document };
  const m = setup();
  class Text {
    constructor(content, style) {
      this.text = String(content); this.style = style;
      this.position = { set(x, y) { this.x = x; this.y = y; } };
      this.anchor = { set() {} };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(label) { label.parent = this; };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    globalThis.document = { fonts: { load: async () => [{}] } };
    globalThis.foundry = { canvas: { loadTexture: async () => {
      throw new Error("font icon must never request a texture");
    } } };
    let n = 0;
    const road = addRoad(createEmptyAtlas(), {
      name: "The Underpass", points: [{ x: 20, y: 30 }, { x: 140, y: 30 }],
      idFactory: () => "font" + ++n
    });
    const cp = addRoadCheckpoint(road, {
      roadId: road.roads[0].id,
      candidate: { kind: "node", nodeId: road.segments[0].from },
      name: "Crossing", elevationMeters: 0, idFactory: () => "font" + ++n
    });
    const styled = editCheckpointAppearance(cp, {
      checkpointId: cp.checkpoints[0].id,
      appearance: { ...DEFAULT_CHECKPOINT_APPEARANCE, type: "fa",
        icon: "brands:github", size: 40, labelMode: "hover" }
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", styled);
    m.controller.refresh();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    const glyph = m.controller.labels.find(l => l instanceof Text &&
      l.style.fontFamily === "Atlas FA 7 Brands");
    assert.ok(glyph, "a locally loaded webfont glyph is shown without any image requests");
    assert.equal(glyph.position.y, 26, "40 px glyph floats 34 px above node at y=60");
    assert.equal(glyph.style.fontSize, 40);
    // Clicking/hovering the floating graphic is visually separate from the node.
    m.listeners.get("pointermove")(pointEvent(15, 16));
    assert.ok(m.controller.labels.some(l => l instanceof Text && l.text === "Crossing"));
    assert.ok(!m.controller.labels.some(l => l.text === "The Underpass"),
      "road subtitle stays optional");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("click-to-draw uses canvas coordinates and saves with visible feedback", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    let refreshes = 0;
    m.controller.start(m.scene, () => refreshes++);
    assert.ok(m.listeners.has("pointerdown"));
    assert.ok(m.docListeners.has("keydown"));
    const first = pointEvent(10, 20);
    m.listeners.get("pointerdown")(first);
    assert.equal(first.prevented, true);
    m.listeners.get("pointerdown")(pointEvent(30, 40));
    assert.deepEqual(m.controller.getDraft(m.scene), { points: 2, dirty:true, canSave:true, canUndo:true, canRedo:false, checkpointId:null, saving: false, mode: "new" });
    assert.equal(await m.controller.finish(), true);
    assert.equal(m.controller.getDraft(m.scene), null);
    assert.ok(!m.listeners.has("pointerdown"), "pointer capture removed after finish");
    assert.ok(!m.docListeners.has("keydown"));
    const atlas = readAtlas(m.scene);
    assert.deepEqual(atlas.nodes.map(n => ({ x: n.x, y: n.y })), [
      { x: 10, y: 10 }, { x: 50, y: 50 }
    ]);
    assert.equal(atlas.segments.length, 1);
    assert.ok(m.notifications.info.some(s => s.includes("saved")));
    assert.ok(refreshes >= 3);
    m.controller.selectRoad(m.scene, atlas.roads[0].id);
    assert.ok(m.controller.graphics.strokes > 0);
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("GM checkpoint placement commits the graph split in one revision, then closes its picker", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: key => key } };
    globalThis.PIXI = { Graphics: m.Graphics };
    let nextId = 0;
    const initial = addRoad(createEmptyAtlas(), {
      name: "East Road", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      idFactory: () => "initial" + ++nextId
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", initial);
    const priorSetFlag = m.scene.setFlag;
    let writes = 0;
    m.scene.setFlag = async (...args) => { writes++; return priorSetFlag(...args); };
    m.controller.promptCheckpoint = async ({ roads }) => {
      assert.deepEqual(roads.map(road => road.id), [initial.roads[0].id]);
      return { roadId: roads[0].id, name: "Bridge", elevationMeters: 0 };
    };
    let postCommit=null;
    m.controller.onCheckpointSaved=async (scene,checkpointId)=>{
      postCommit={checkpointId,sceneId:scene.id,saving:m.controller.saving,
        draft:m.controller.getDraft(scene)};
    };
    m.controller.startCheckpoint(m.scene, () => {});
    const click = pointEvent(20, 15);
    await m.listeners.get("pointerdown")(click);
    const saved = readAtlas(m.scene);
    assert.equal(click.prevented, true);
    assert.equal(writes, 1, "checkpoint and edge split are one Scene flag revision");
    assert.equal(saved.revision, initial.revision + 1);
    assert.equal(saved.nodes.length, initial.nodes.length + 1);
    assert.equal(saved.segments.length, initial.segments.length + 1);
    assert.equal(saved.segments[0].id, initial.segments[0].id);
    assert.deepEqual(saved.checkpoints.map(checkpoint => [checkpoint.roadId, checkpoint.name]),
      [[initial.roads[0].id, "Bridge"]]);
    assert.equal(m.controller.getDraft(m.scene), null);
    assert.equal(m.listeners.has("pointerdown"), false);
    await Promise.resolve();await Promise.resolve();
    assert.deepEqual(postCommit,{checkpointId:saved.checkpoints[0].id,
      sceneId:m.scene.id,saving:false,draft:null},
    "optional native Territory offer starts after Checkpoint creation releases its authoring lock");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("standalone authoring draft redraws safely without Road points", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: key => key } };
    globalThis.PIXI = { Graphics: m.Graphics };
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", createEmptyAtlas());
    assert.doesNotThrow(() => m.controller.startIndependentCheckpoint(m.scene, {
      confirm: async () => null, save: async () => null, onChange: () => {}
    }), "standalone placement must not crash while refreshing its overlay");
    assert.equal(m.controller.getDraft(m.scene).points, 0,
      "standalone draft should report no Road drawing points");
    assert.doesNotThrow(() => m.controller.refresh(),
      "subsequent canvas refresh must also tolerate a standalone draft");
    m.controller.cancel();
    assert.equal(m.controller.getDraft(m.scene), null);
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("one checkpoint placement chooses standalone when clicked away from Road geometry", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: key => key } };
    globalThis.PIXI = { Graphics: m.Graphics };
    let next = 0;
    const initial = addRoad(createEmptyAtlas(), {
      name: "Main Road", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      idFactory: () => "initial" + ++next
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", initial);
    let writes = 0;
    const originalSave = m.scene.setFlag;
    m.scene.setFlag = async (...args) => { writes++; return originalSave(...args); };
    let promptedForRoad = false;
    m.controller.promptCheckpoint = async () => { promptedForRoad = true; return null; };
    let confirmations = 0;
    m.controller.startCheckpoint(m.scene, () => {}, {
      confirmIndependent: async ({ at }) => {
        assert.ok(at.y > 50, "off-Road position remains image-local");
        confirmations++;
        return { name: "Outpost", elevationMeters: null };
      },
      saveIndependent: args => saveNewIndependentCheckpoint(m.scene, args)
    });
    const click = pointEvent(80, 85);
    await m.listeners.get("pointerdown")(click);
    const saved = readAtlas(m.scene);
    assert.equal(click.prevented, true);
    assert.equal(confirmations, 1);
    assert.equal(promptedForRoad, false);
    assert.equal(writes, 1, "standalone Checkpoint must use one guarded Scene flag write");
    assert.equal(saved.checkpoints.length, 1);
    assert.equal(saved.checkpoints[0].name, "Outpost");
    assert.equal(saved.checkpoints[0].roadId, null);
    assert.equal(saved.roads.length, initial.roads.length);
    assert.deepEqual(saved.segments.map(s => s.id), initial.segments.map(s => s.id));
    assert.equal(m.controller.getDraft(m.scene), null);
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("isolated Checkpoint Move previews and cancels before a guarded one-write save",async()=>{
  const prev={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try{
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
    globalThis.PIXI={Graphics:m.Graphics};
    let seq=0;
    const atlas=addIndependentCheckpoint(createEmptyAtlas(),{
      at:{x:90,y:90},name:"Standalone",idFactory:()=>"move"+ ++seq
    });
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    let writes=0;
    const priorSave=m.scene.setFlag;
    m.scene.setFlag=async(...args)=>{writes++;return priorSave(...args);};
    m.controller.refresh=()=>{};
    const id=atlas.checkpoints[0].id;
    let approve=false,reviewed=0;
    m.controller.startCheckpointRelocation(m.scene,id,{
      confirm:async({name,from,at})=>{
        reviewed++;assert.equal(name,"Standalone");
        assert.deepEqual(from,{x:90,y:90});
        assert.ok(Number.isFinite(at.x)&&Number.isFinite(at.y));
        return approve;
      },
      save:args=>saveRelocatedIndependentCheckpoint(m.scene,args),
      onChange:()=>{}
    });
    await m.listeners.get("pointerdown")(pointEvent(60,70));
    assert.equal(reviewed,1);
    assert.equal(writes,0,"Cancel does not write the Scene flag");
    assert.equal(m.controller.getDraft(m.scene).mode,"checkpoint-relocate");
    approve=true;
    await m.listeners.get("pointerdown")(pointEvent(65,75));
    const moved=readAtlas(m.scene);
    assert.equal(writes,1);
    assert.equal(moved.checkpoints[0].id,id);
    assert.equal(moved.checkpoints[0].nodeId,atlas.checkpoints[0].nodeId);
    assert.notDeepEqual(moved.nodes,atlas.nodes);
    assert.equal(m.controller.getDraft(m.scene),null);
    assert.equal(m.listeners.has("pointerdown"),false);
  }finally{m.controller.tearDown();Object.assign(globalThis,prev);}
});

test("Road point Save reviews newly intersected independent Checkpoints and keeps them if Cancel",async()=>{
  const prev={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try{
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
    globalThis.PIXI={Graphics:m.Graphics};
    m.controller.start(m.scene,()=>{});
    for(const [x,y] of [[20,20],[35,40],[50,20]])
      m.listeners.get("pointerdown")(pointEvent(x,y));
    assert.equal(await m.controller.finish(),true);
    let n=0;
    const orig=readAtlas(m.scene);
    const withCp=addIndependentCheckpoint(orig,{
      at:{x:60,y:10},name:"Bridge",idFactory:()=>"newcp"+ ++n
    });
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",withCp);
    const roadId=withCp.roads[0].id,cpId=withCp.checkpoints[0].id;
    let reviews=0;
    m.controller.reviewIndependentCheckpointConnections=async ({candidates,mode})=>{
      reviews++;
      assert.equal(mode,"edited");
      assert.equal(candidates.length,1);
      assert.equal(candidates[0].checkpointId,cpId);
      return reviews===1?null:[cpId];
    };
    m.controller.startPointEdit(m.scene,roadId,()=>{});
    m.listeners.get("pointerdown")(pointEvent(35,40));
    m.listeners.get("pointermove")(pointEvent(35,20));
    m.listeners.get("pointerup")(pointEvent(35,20));
    assert.equal(await m.controller.finish(),false,"Cancel keeps draft uncommitted");
    assert.equal(readAtlas(m.scene).checkpoints[0].roadId,null);
    assert.equal(m.controller.getDraft(m.scene).mode,"points");
    assert.equal(await m.controller.finish(),true);
    const saved=readAtlas(m.scene);
    assert.equal(reviews,2);
    assert.equal(saved.segments.length,2);
    assert.equal(saved.segments[0].id,withCp.segments[0].id);
    assert.equal(saved.checkpoints[0].id,cpId);
    assert.equal(saved.checkpoints[0].nodeId,withCp.checkpoints[0].nodeId);
    assert.equal(saved.checkpoints[0].roadId,roadId);
    assert.equal(m.controller.getDraft(m.scene),null);
  }finally{m.controller.tearDown();Object.assign(globalThis,prev);}
});

test("non-GM checkpoint placement cannot begin or mutate a Scene", () => {
  const previous = { game: globalThis.game };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: false } };
    assert.throws(() => m.controller.startCheckpoint(m.scene, () => {}), /Only a GM/);
    assert.equal(readAtlas(m.scene).revision, 0);
    assert.equal(m.controller.getDraft(m.scene), null);
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, previous);
  }
});

test("Escape cancels a draft with no Scene flag mutation", () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(2, 3));
    m.docListeners.get("keydown")({
      key: "Escape", target: {}, preventDefault() {}
    });
    assert.equal(m.controller.getDraft(m.scene), null);
    assert.equal(readAtlas(m.scene).segments.length, 0);
    assert.deepEqual([...m.listeners.keys()], [],
      "canceling an unsaved draft releases editor listeners");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("H30 Road canvas Escape is captured on window before close-windows keybinding",()=>{
 const old={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();m.doc.defaultView=new EventTarget();
 let nativeCloseCalled=false;
 try{
   globalThis.game={user:{isGM:true}};
   globalThis.PIXI={Graphics:m.Graphics};
   m.controller.start(m.scene,()=>{});
   assert.equal(m.docListeners.has("keydown"),false,
     "canvas keyboard mode must use the window when a native defaultView exists");
   m.doc.defaultView.addEventListener("keydown",()=>{nativeCloseCalled=true;});
   const escape=new Event("keydown",{cancelable:true,bubbles:true});
   Object.defineProperty(escape,"key",{value:"Escape"});
   m.doc.defaultView.dispatchEvent(escape);
   assert.equal(escape.defaultPrevented,true);
   assert.equal(nativeCloseCalled,false,
     "window capture must prevent Foundry's later close-all-windows handler");
   assert.equal(m.controller.getDraft(m.scene),null);
   assert.equal(readAtlas(m.scene).revision,0);
 }finally{m.controller.tearDown();Object.assign(globalThis,old);}
});

test("non-GM cannot create roads or see overlays", () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: false } };
    globalThis.PIXI = { Graphics: m.Graphics };
    assert.throws(() => m.controller.start(m.scene, () => {}), /Only a GM/);
    m.controller.refresh();
    assert.equal(m.controller.graphics, null);
  } finally { Object.assign(globalThis, prev); }
});

test("road overlay tracks image movement after Scene padding changes", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(10, 20));
    m.listeners.get("pointerdown")(pointEvent(30, 40));
    assert.equal(await m.controller.finish(), true);
    const before = m.controller.graphics.drawn[0];
    assert.deepEqual(before, { x: 20, y: 40 });
    m.canvas.dimensions.sceneX = 30;
    m.canvas.dimensions.sceneY = 70;
    m.controller.refresh();
    assert.deepEqual(m.controller.graphics.drawn[0], { x: 40, y: 80 },
      "stored image-local geometry follows the moving Scene image origin");
    assert.deepEqual(readAtlas(m.scene).nodes[0], { id: "node1", x: 10, y: 10 });
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("closing the Scene Config cancels drafts and releases selected highlights", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(2, 3));
    m.controller.endEditor(m.scene);
    assert.equal(m.controller.getDraft(m.scene), null);
    assert.deepEqual([...m.listeners.keys()], [],
      "canceling an unsaved draft releases editor listeners");
    assert.equal(readAtlas(m.scene).segments.length, 0);
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(20, 30));
    m.listeners.get("pointerdown")(pointEvent(50, 30));
    assert.equal(await m.controller.finish(), true);
    const roadId = readAtlas(m.scene).roads[0].id;
    m.controller.selectRoad(m.scene, roadId);
    assert.equal(m.controller.selectedRoadId, roadId);
    m.controller.endEditor(m.scene);
    assert.equal(m.controller.selectedRoadId, null);
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});


test("drag handles preview without writes; undo, cancel, and save are reversible",async()=>{
 const prev={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 try {
  globalThis.game={user:{isGM:true}};
  globalThis.PIXI={Graphics:m.Graphics};
  m.controller.start(m.scene,()=>{});
  m.listeners.get("pointerdown")(pointEvent(20,30));
  m.listeners.get("pointerdown")(pointEvent(35,40));
  m.listeners.get("pointerdown")(pointEvent(50,30));
  assert.equal(await m.controller.finish(),true);
  const prior=readAtlas(m.scene), roadId=prior.roads[0].id;
  const startBend=prior.segments[0].via[0];
  assert.deepEqual(startBend,{x:60,y:50});
  m.controller.startPointEdit(m.scene,roadId,()=>{});
  assert.equal(m.controller.getDraft(m.scene).mode,"points");
  m.listeners.get("pointerdown")(pointEvent(35,40));
  m.listeners.get("pointermove")(pointEvent(40,50));
  assert.deepEqual(readAtlas(m.scene).segments[0].via[0],startBend,"drag is not persisted");
  m.listeners.get("pointerup")(pointEvent(40,50));
  assert.equal(m.controller.getDraft(m.scene).dirty,true);
  m.controller.undo();
  assert.equal(m.controller.getDraft(m.scene).dirty,false);
  m.listeners.get("pointerdown")(pointEvent(35,40));
  m.listeners.get("pointermove")(pointEvent(40,50));
  m.listeners.get("pointerup")(pointEvent(40,50));
  m.controller.cancel();
  assert.deepEqual(readAtlas(m.scene).segments[0].via[0],startBend,"Cancel discards pending edits");
  assert.deepEqual([...m.listeners.keys()], ["pointerleave"],
      "only the read-only road hover listener remains after editing");
  m.controller.startPointEdit(m.scene,roadId,()=>{});
  m.listeners.get("pointerdown")(pointEvent(35,40));
  m.listeners.get("pointermove")(pointEvent(40,50));
  m.listeners.get("pointerup")(pointEvent(40,50));
  assert.equal(await m.controller.finish(),true);
  assert.deepEqual(readAtlas(m.scene).segments[0].via[0],{x:70,y:70});
  assert.equal(readAtlas(m.scene).segments[0].id,prior.segments[0].id);
  assert.equal(readAtlas(m.scene).segments[0].from,prior.segments[0].from);
  assert.deepEqual([...m.listeners.keys()], ["pointerleave"],
      "only the read-only road hover listener remains after editing");
  assert.ok(m.notifications.info.some(message=>message.includes("points saved")));
 } finally {m.controller.tearDown();Object.assign(globalThis,prev);}
});

test("map-first Road authoring reports the exact persisted Road ID after save",async()=>{
 const previous={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 const created=[];
 try{
  globalThis.game={user:{isGM:true}};
  globalThis.PIXI={Graphics:m.Graphics};
  m.controller.start(m.scene,()=>{},null,id=>created.push(id));
  assert.deepEqual(created,[],"starting a Road never produces a saved identity");
  m.listeners.get("pointerdown")(pointEvent(20,30));
  assert.equal(await m.controller.finish(),false,"one point cannot create a Road");
  assert.deepEqual(created,[]);
  m.listeners.get("pointerdown")(pointEvent(70,80));
  assert.deepEqual(created,[],"drawing remains transient");
  assert.equal(await m.controller.finish(),true);
  const stored=readAtlas(m.scene);
  assert.deepEqual(created,[stored.roads[0].id],
    "post-save Road Settings receives an authoritative returned ID, not the name");
  assert.equal(await m.controller.finish(),false,"a completed draft cannot fire a second handoff");
  assert.equal(created.length,1);
 }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("Locate Road receives active uncommitted geometry, never the saved copy",async()=>{
 const prev={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 try{
  globalThis.game={user:{isGM:true}};
  globalThis.PIXI={Graphics:m.Graphics};
  assert.equal(m.controller.getEditingRoadFocus(m.scene),null);
  m.controller.start(m.scene,()=>{});
  m.listeners.get("pointerdown")(pointEvent(20,30));
  m.listeners.get("pointerdown")(pointEvent(35,40));
  m.listeners.get("pointerdown")(pointEvent(50,30));
  const drawing=m.controller.getEditingRoadFocus(m.scene);
  assert.equal(drawing.roadId,null,"new roads do not have persistent IDs yet");
  assert.equal(drawing.atlas.schemaVersion,3);
  assert.equal(drawing.points.length,3);
  assert.equal(readAtlas(m.scene).roads.length,0,"locating must not save new roads");
  assert.equal(await m.controller.finish(),true);
  const stored=readAtlas(m.scene),roadId=stored.roads[0].id;
  m.controller.startPointEdit(m.scene,roadId,()=>{});
  m.listeners.get("pointerdown")(pointEvent(35,40));
  m.listeners.get("pointermove")(pointEvent(40,50));
  m.listeners.get("pointerup")(pointEvent(40,50));
  const working=m.controller.getEditingRoadFocus(m.scene);
  assert.equal(working.roadId,roadId);
  assert.notDeepEqual(working.atlas.segments[0].via,stored.segments[0].via,
    "Locate previews moved control points before Save Points");
  assert.deepEqual(readAtlas(m.scene),stored,"focus lookup never changes Scene flags");
  m.controller.cancel();
 }finally{m.controller.tearDown();Object.assign(globalThis,prev);}
});

test("point editing ends on Scene configuration close without mutating flags",async()=>{
 const prev={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 try {
  globalThis.game={user:{isGM:true}};
  globalThis.PIXI={Graphics:m.Graphics};
  m.controller.start(m.scene,()=>{});
  m.listeners.get("pointerdown")(pointEvent(20,30));
  m.listeners.get("pointerdown")(pointEvent(50,30));
  assert.equal(await m.controller.finish(),true);
  const before=readAtlas(m.scene);
  m.controller.startPointEdit(m.scene,before.roads[0].id,()=>{});
  m.listeners.get("pointerdown")(pointEvent(20,30));
  m.listeners.get("pointermove")(pointEvent(25,35));
  m.listeners.get("pointerup")(pointEvent(25,35));
  m.controller.endEditor(m.scene);
  assert.equal(m.controller.getDraft(m.scene),null);
  assert.deepEqual([...m.listeners.keys()], ["pointerleave"],
      "only the read-only road hover listener remains after editing");
  assert.deepEqual(readAtlas(m.scene),before);
 } finally {m.controller.tearDown();Object.assign(globalThis,prev);}
});

test("double-click a road inserts a bend through the dedicated dblclick handler", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(20, 30));
    m.listeners.get("pointerdown")(pointEvent(60, 30));
    assert.equal(await m.controller.finish(), true);
    const initial = readAtlas(m.scene);
    m.controller.startPointEdit(m.scene, initial.roads[0].id, () => {});
    assert.ok(m.listeners.has("dblclick"));
    m.listeners.get("dblclick")(pointEvent(40, 30));
    assert.equal(m.controller.getDraft(m.scene).dirty, true);
    assert.equal(readAtlas(m.scene).segments[0].via.length, 0,
      "new bends must remain unsaved until Save Points");
    assert.equal(await m.controller.finish(), true);
    assert.deepEqual(readAtlas(m.scene).segments[0].via, [{ x: 70, y: 30 }]);
    assert.deepEqual([...m.listeners.keys()], ["pointerleave"],
      "only the read-only road hover listener remains after editing");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("new-road attachment needs approval and never merges names", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: k => k } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(20, 30));
    m.listeners.get("pointerdown")(pointEvent(60, 30));
    assert.equal(await m.controller.finish(), true);
    const baseline = readAtlas(m.scene);
    m.approve(false);
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(40, 30));
    m.listeners.get("pointerdown")(pointEvent(50, 70));
    assert.equal(await m.controller.finish(), false, "GM declined connection");
    assert.equal(readAtlas(m.scene).revision, baseline.revision);
    assert.equal(readAtlas(m.scene).roads.length, 1);
    assert.deepEqual(m.prompts[0].targetNames, ["Road 1"]);
    assert.equal(m.controller.getDraft(m.scene).points, 2, "draft remains available");
    m.controller.cancel();
    m.approve(true);
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(40, 30));
    m.listeners.get("pointerdown")(pointEvent(50, 70));
    assert.equal(await m.controller.finish(), true);
    const joined = readAtlas(m.scene);
    assert.deepEqual(joined.roads.map(r => r.name), ["Road 1", "Road 2"]);
    assert.equal(joined.segments.filter(s => s.roadId === joined.roads[0].id).length, 2);
    assert.equal(m.prompts.length, 2, "both attempted snaps asked for approval");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("dragged junction asks approval and can join another road without merging names", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: k => k } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(20, 30));
    m.listeners.get("pointerdown")(pointEvent(60, 30));
    assert.equal(await m.controller.finish(), true);
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(20, 55));
    m.listeners.get("pointerdown")(pointEvent(60, 55));
    assert.equal(await m.controller.finish(), true);
    const initial = readAtlas(m.scene);
    const spurId = initial.roads[1].id;
    m.approve(false);
    m.controller.startPointEdit(m.scene, spurId, () => {});
    m.listeners.get("pointerdown")(pointEvent(20, 55));
    m.listeners.get("pointermove")(pointEvent(40, 30));
    await m.listeners.get("pointerup")(pointEvent(40, 30));
    assert.equal(m.controller.getDraft(m.scene).dirty, false,
      "declining must revert the proposed drag, not leave a false visual join");
    m.approve(true);
    m.listeners.get("pointerdown")(pointEvent(20, 55));
    m.listeners.get("pointermove")(pointEvent(40, 30));
    await m.listeners.get("pointerup")(pointEvent(40, 30));
    assert.equal(m.controller.getDraft(m.scene).dirty, true);
    assert.equal(m.prompts.length, 2);
    assert.deepEqual(m.prompts[1].sourceNames, ["Road 2"]);
    assert.deepEqual(m.prompts[1].targetNames, ["Road 1"]);
    assert.equal(readAtlas(m.scene).revision, initial.revision, "pending edit only");
    assert.equal(await m.controller.finish(), true);
    const after = readAtlas(m.scene);
    assert.deepEqual(after.roads.map(r=>r.name),["Road 1","Road 2"]);
    assert.equal(after.segments.length,3);
    assert.deepEqual([...m.listeners.keys()], ["pointerleave"],
      "only the read-only road hover listener remains after editing");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("one new shortcut connecting two differently named roads requires one explicit review", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: k => k } };
    globalThis.PIXI = { Graphics: m.Graphics };
    const draw = async (from, to) => {
      m.controller.start(m.scene, () => {});
      m.listeners.get("pointerdown")(pointEvent(...from));
      m.listeners.get("pointerdown")(pointEvent(...to));
      return m.controller.finish();
    };
    assert.equal(await draw([20,30],[60,30]), true);
    assert.equal(await draw([20,80],[60,80]), true);
    assert.equal(await draw([40,30],[40,80]), true);
    const atlas = readAtlas(m.scene);
    assert.deepEqual(atlas.roads.map(r => r.name), ["Road 1","Road 2","Road 3"]);
    assert.deepEqual(m.prompts.map(p=>p.targetNames), [["Road 1","Road 2"]]);
    assert.equal(atlas.segments.length, 5,
      "both main roads are subdivided topologically, but not logically merged");
    assert.equal(atlas.roads.length, 3);
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("Alt-click gold junction safely detaches one named road; undo and save preserve main", async () => {
  const prev = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  try {
    globalThis.game = { user: { isGM: true }, i18n: { localize: key => key } };
    globalThis.PIXI = { Graphics: m.Graphics };
    m.controller.start(m.scene, () => {});
    m.listeners.get("pointerdown")(pointEvent(20,30));
    m.listeners.get("pointerdown")(pointEvent(60,30));
    assert.equal(await m.controller.finish(),true);
    m.controller.start(m.scene,()=>{});
    m.listeners.get("pointerdown")(pointEvent(40,30));
    m.listeners.get("pointerdown")(pointEvent(40,60));
    assert.equal(await m.controller.finish(),true);
    const before = readAtlas(m.scene), branchId=before.roads[1].id;
    const sourceNodeId=before.segments.find(s=>s.roadId===branchId).from;
    m.controller.startPointEdit(m.scene,branchId,()=>{});
    const detachClick = () => ({...pointEvent(40,30), altKey:true});
    m.approveDetach(false);
    await m.listeners.get("pointerdown")(detachClick());
    assert.equal(m.controller.getDraft(m.scene).dirty,false,"No leaves shared junction intact");
    assert.equal(readAtlas(m.scene).revision,before.revision);
    m.approveDetach(true);
    await m.listeners.get("pointerdown")(detachClick());
    assert.equal(m.controller.getDraft(m.scene).dirty,true);
    assert.deepEqual(m.detachPrompts.at(-1),{roadName:"Road 2",otherNames:["Road 1"]});
    assert.equal(readAtlas(m.scene).revision,before.revision,
      "Detach is staged, not immediately written to the Scene");
    m.controller.undo();
    assert.equal(m.controller.getDraft(m.scene).dirty,false,"Undo cancels detachment");
    await m.listeners.get("pointerdown")(detachClick());
    m.listeners.get("pointerdown")(pointEvent(40,30));
    m.listeners.get("pointermove")(pointEvent(45,45));
    await m.listeners.get("pointerup")(pointEvent(45,45));
    assert.equal(await m.controller.finish(),true);
    const saved=readAtlas(m.scene);
    assert.deepEqual(saved.roads.map(r=>r.name),["Road 1","Road 2"]);
    const branch=saved.segments.find(s=>s.roadId===branchId);
    assert.notEqual(branch.from,sourceNodeId,"branch now has independent junction ID");
    assert.deepEqual(saved.nodes.find(n=>n.id===sourceNodeId),
      before.nodes.find(n=>n.id===sourceNodeId),"the main road has not moved");
    assert.deepEqual(saved.nodes.find(n=>n.id===branch.from),
      {id:branch.from,x:80,y:60},"only branch endpoint moves");
    assert.equal(saved.segments.length,before.segments.length,
      "detachment does not split, duplicate or rename road segments");
    assert.deepEqual([...m.listeners.keys()], ["pointerleave"],
      "only the read-only road hover listener remains after editing");
  } finally {
    m.controller.tearDown();
    Object.assign(globalThis, prev);
  }
});

test("Junctions [+] stages an interior graph node and can undo, save and highlight it", async () => {
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try {
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
    globalThis.PIXI={Graphics:m.Graphics};
    m.controller.start(m.scene,()=>{});
    m.listeners.get("pointerdown")(pointEvent(20,30));
    m.listeners.get("pointerdown")(pointEvent(60,30));
    assert.equal(await m.controller.finish(),true);
    const prior=readAtlas(m.scene);
    m.controller.startJunction(m.scene,()=>{});
    assert.equal(m.controller.getDraft(m.scene).mode,"junction");
    m.listeners.get("pointerdown")(pointEvent(20,30));
    assert.equal(m.controller.getDraft(m.scene).mode,"junction",
      "clicking an existing endpoint does not duplicate that junction");
    m.listeners.get("pointerdown")(pointEvent(40,30));
    assert.equal(m.controller.getDraft(m.scene).mode,"points",
      "placing a waypoint transitions to reversible point editing");
    assert.equal(m.controller.getDraft(m.scene).source,"junction",
      "Save/Undo/Cancel controls belong in the Junctions section");
    assert.equal(m.controller.getDraft(m.scene).dirty,true);
    assert.equal(readAtlas(m.scene).nodes.length,prior.nodes.length,
      "the Scene remains unchanged until Save Points");
    m.controller.undo();
    assert.equal(m.controller.getDraft(m.scene).dirty,false);
    m.controller.cancel();
    assert.deepEqual(readAtlas(m.scene),prior);
    m.controller.startJunction(m.scene,()=>{});
    m.listeners.get("pointerdown")(pointEvent(40,30));
    assert.equal(await m.controller.finish(),true);
    const saved=readAtlas(m.scene);
    assert.equal(saved.nodes.length,prior.nodes.length+1);
    assert.equal(saved.segments.length,prior.segments.length+1);
    assert.deepEqual(saved.roads,prior.roads);
    const created=saved.nodes.at(-1);
    m.controller.selectJunction(m.scene,created.id);
    assert.equal(m.controller.selectedJunctionId,created.id);
    m.controller.endEditor(m.scene);
    assert.equal(m.controller.selectedJunctionId,null);
  } finally {m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("Shift-click promotes a bend; its new gold junction connects only with approval",async()=>{
 const previous={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 try {
  globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
  globalThis.PIXI={Graphics:m.Graphics};
  const draw=async(points)=>{
   m.controller.start(m.scene,()=>{});
   for(const [x,y] of points)m.listeners.get("pointerdown")(pointEvent(x,y));
   assert.equal(await m.controller.finish(),true);
  };
  await draw([[20,30],[60,30]]);
  await draw([[40,20],[40,30],[40,40]]);
  const original=readAtlas(m.scene);
  assert.equal(original.segments.length,2,"visual crossing is not connected");
  const sourceId=original.roads[1].id;
  m.controller.startPointEdit(m.scene,sourceId,()=>{});
  await m.listeners.get("pointerdown")({...pointEvent(40,30),shiftKey:true});
  assert.equal(m.controller.getDraft(m.scene).dirty,true);
  const editor=m.controller.pointEditor;
  assert.equal(editor.session.working.segments.length,3);
  assert.equal(readAtlas(m.scene).segments.length,2,"promotion remains staged");
  m.approve(false);
  m.listeners.get("pointerdown")(pointEvent(40,30));
  m.listeners.get("pointermove")(pointEvent(40,30));
  await m.listeners.get("pointerup")(pointEvent(40,30));
  assert.equal(editor.session.working.segments.length,3,
   "declining leaves promoted junction unconnected");
  m.approve(true);
  m.listeners.get("pointerdown")(pointEvent(40,30));
  m.listeners.get("pointermove")(pointEvent(40,30));
  await m.listeners.get("pointerup")(pointEvent(40,30));
  assert.equal(editor.session.working.segments.length,4);
  assert.deepEqual(m.prompts.at(-1).targetNames,["Road 1"]);
  assert.equal(await m.controller.finish(),true);
  const result=readAtlas(m.scene);
  assert.equal(result.segments.length,4);
  assert.deepEqual(result.roads.map(r=>r.name),["Road 1","Road 2"]);
  const joinedNode=result.segments.filter(s=>s.roadId===sourceId)[0].to;
  assert.equal(result.segments.filter(s=>s.from===joinedNode||s.to===joinedNode).length,4);
 } finally {m.controller.tearDown();Object.assign(globalThis,previous);}
});


test("Shift-click a gold single-road subdivision safely converts it back to a bend", async () => {
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try {
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
    globalThis.PIXI={Graphics:m.Graphics};
    m.controller.start(m.scene,()=>{});
    for(const pos of [[20,30],[40,40],[60,30]])
      m.listeners.get("pointerdown")(pointEvent(...pos));
    assert.equal(await m.controller.finish(),true);
    const original=readAtlas(m.scene);
    const roadId=original.roads[0].id;
    m.controller.startPointEdit(m.scene,roadId,()=>{});
    await m.listeners.get("pointerdown")({...pointEvent(40,40),shiftKey:true});
    assert.equal(await m.controller.finish(),true);
    const promoted=readAtlas(m.scene);
    assert.equal(promoted.segments.length,2);
    m.controller.startPointEdit(m.scene,roadId,()=>{});
    await m.listeners.get("pointerdown")({...pointEvent(40,40),shiftKey:true});
    assert.equal(m.controller.getDraft(m.scene).dirty,true);
    assert.deepEqual(readAtlas(m.scene),promoted,"demotion remains staged");
    m.controller.undo();
    assert.equal(m.controller.getDraft(m.scene).dirty,false);
    await m.listeners.get("pointerdown")({...pointEvent(40,40),shiftKey:true});
    assert.equal(await m.controller.finish(),true);
    const final=readAtlas(m.scene);
    assert.deepEqual(final.roads,original.roads);
    assert.deepEqual(final.segments,original.segments);
    assert.deepEqual(final.nodes,original.nodes);
  } finally { m.controller.tearDown();Object.assign(globalThis,previous); }
});

test("Shift-click a shared junction refuses conversion without disconnecting roads",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try {
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
    globalThis.PIXI={Graphics:m.Graphics};
    const draw=async(points)=>{
      m.controller.start(m.scene,()=>{});
      for(const p of points)m.listeners.get("pointerdown")(pointEvent(...p));
      assert.equal(await m.controller.finish(),true);
    };
    await draw([[20,30],[60,30]]);
    await draw([[40,30],[40,60]]);
    const original=readAtlas(m.scene);
    m.controller.startPointEdit(m.scene,original.roads[0].id,()=>{});
    await m.listeners.get("pointerdown")({...pointEvent(40,30),shiftKey:true});
    assert.equal(m.controller.getDraft(m.scene).dirty,false);
    assert.ok(m.notifications.warn.some(message=>message.includes("Detach shared")));
    assert.deepEqual(readAtlas(m.scene),original);
    m.controller.cancel();
  } finally { m.controller.tearDown();Object.assign(globalThis,previous); }
});


test("v0.2.24.1 player zoom redraws revealed clusters into individual icons", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(value) { this.text = String(value); this.anchor = { set() {} };
      this.position = { set() {} }; }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(label) { label.parent = this; };
  try {
    globalThis.game = { user: { isGM: false } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 0.5 } };
    let i = 0;
    const idFactory = () => "player-zoom" + ++i;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 10, y: 10 }, { x: 50, y: 10 }], name: "Private road", idFactory
    });
    for (const [nodeId, name] of [
      [atlas.segments[0].from, "First"], [atlas.segments[0].to, "Second"]
    ]) {
      atlas = addRoadCheckpoint(atlas, { roadId: atlas.roads[0].id,
        candidate: { kind: "node", nodeId }, name, idFactory });
      atlas = setCheckpointPlayerVisibility(atlas, {
        checkpointId: atlas.checkpoints.at(-1).id, visible: true
      });
    }
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(m.controller.labels.some(label => label.text === "2"),
      "player sees clustered count when zoomed out");
    m.canvas.stage.scale.x = 2;
    m.controller.onCanvasPan(m.canvas);
    await new Promise(resolve => setTimeout(resolve, 85));
    assert.equal(m.controller.lastZoom, 2, "non-GM zoom was redrawn");
    assert.ok(!m.controller.labels.some(label => label.text === "2"),
      "cluster count disappears once checkpoints separate");
    assert.equal(m.controller.graphics.drawn.length, 0, "hidden road contributes no path geometry after zoom");
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v0.2.24.1 player road hover reveals only permitted names at crisp resolution", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(value, style) { this.text = String(value); this.style = style;
      this.resolution = 1;
      this.anchor = { set() {} }; this.position = { set() {} }; }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(label) { label.parent = this; };
  try {
    globalThis.game = { user: { isGM: false } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 2 } };
    let i = 0;
    const idFactory = () => "player-hover" + ++i;
    let atlas = addRoad(createEmptyAtlas(), {
      name: "Hidden Trade Road", points: [{ x: 20, y: 100 }, { x: 150, y: 100 }], idFactory
    });
    atlas = addRoad(atlas, {
      name: "Public Way", points: [{ x: 20, y: 30 }, { x: 150, y: 30 }], idFactory
    });
    atlas = upgradeAtlasRoadAppearance(atlas);
    atlas.roads[0].appearance = { color: "#aabbcc", width: 4, opacity: 0.9,
      pattern: "solid", labelVisibility: "hover" };
    atlas.roads[1].appearance = { color: "#aabbcc", width: 4, opacity: 0.9,
      pattern: "solid", labelVisibility: "hover" };
    atlas = setRoadPlayerVisibility(atlas, { roadId: atlas.roads[1].id, visible: true });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(m.listeners.has("pointermove"), "only visible road gets a hover listener");
    assert.equal(m.listeners.has("pointerdown"), false, "no player editing shortcuts");
    m.listeners.get("pointermove")(pointEvent(15, 30));
    const label = m.controller.labels.find(item => item.text === "Public Way");
    assert.ok(label, "road name appears for revealed road");
    assert.ok(label.resolution >= 2, "road name is rasterized at higher resolution");
    assert.ok(!m.controller.labels.some(item => item.text === "Hidden Trade Road"));
    m.listeners.get("pointerleave")();
    assert.ok(!m.controller.labels.some(item => item.text === "Public Way"));
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v0.2.24.2 player checkpoint hover reveals its name but never a hidden road", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text {
    constructor(value, style) {
      this.text = String(value); this.style = style; this.resolution = 1;
      this.anchor = { set() {} }; this.position = { set() {} };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(label) { label.parent = this; };
  try {
    globalThis.game = { user: { isGM: false } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 1 } };
    let index = 0;
    const idFactory = () => "checkpoint-hover" + ++index;
    let atlas = addRoad(createEmptyAtlas(), {
      name: "Undiscovered Passage",
      points: [{ x: 20, y: 30 }, { x: 150, y: 30 }], idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      roadId: atlas.roads[0].id,
      candidate: { kind: "node", nodeId: atlas.segments[0].from },
      name: "Public Dock", elevationMeters: 420, idFactory
    });
    const roadId = atlas.roads[0].id;
    const checkpointId = atlas.checkpoints[0].id;
    atlas = editCheckpointAppearance(atlas, {
      checkpointId,
      appearance: { ...DEFAULT_CHECKPOINT_APPEARANCE, type: "fa",
        icon: "solid:dragon", size: 40, showRoadName: true }
    });
    atlas = setCheckpointPlayerVisibility(atlas, { checkpointId, visible: true });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(m.listeners.has("pointermove"), "revealed icon receives player hover");
    assert.equal(m.listeners.has("pointerdown"), false, "no player editing shortcut");
    m.listeners.get("pointermove")(pointEvent(15, 16));
    // The 40px floating icon is at canvas y=32, above its graph point at y=60.
    assert.ok(m.controller.labels.some(item => item.text === "Public Dock"));
    assert.ok(!m.controller.labels.some(item => item.text === "Undiscovered Passage"),
      "visible checkpoint must not expose its hidden road's name");
    assert.ok(!m.controller.labels.some(item => item.text.includes("420") ||
      item.text.startsWith("Elevation")), "player receives no GM elevation");
    const title = m.controller.labels.find(item => item.text === "Public Dock");
    assert.ok(title.resolution >= 2, "checkpoint name uses sharp text");

    // An authorized GM's per-Checkpoint opt-in now projects only the two
    // selected fields; the owning Road remains undisclosed until separately
    // made visible, and player labels remain ordinary PIXI Text strings.
    atlas = editCheckpointAppearance(atlas, {
      checkpointId,appearance: {
        ...atlas.checkpoints[0].appearance,
        banner:{showType:true,showElevation:true,territoryRegionId:null,territorySceneId:null}
      }
    });
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    // The generic mock Scene stores only its Atlas flag; provide a separate
    // native category getter without overwriting the saved Atlas graph.
    const priorGetFlag=m.scene.getFlag.bind(m.scene);
    m.scene.getFlag=(scope,key)=>key==="checkpointCategories"?
      {[checkpointId]:"port"}:priorGetFlag(scope,key);
    m.controller.refresh();
    assert.ok(m.controller.labels.some(item => item.text.startsWith("Port · ")),
      "shown Checkpoint may explicitly publish its selected category");
    assert.ok(m.controller.labels.some(item => /^Port · [-\d.]+ (m|ft)$/.test(item.text)),
      "shown Checkpoint may explicitly publish its elevation");
    assert.ok(!m.controller.labels.some(item=>item.text==="Undiscovered Passage"),
      "banner opt-in cannot independently publish a hidden Road");

    atlas = setRoadPlayerVisibility(atlas, { roadId, visible: true });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    const subtitle = m.controller.labels.find(item => item.text === "Undiscovered Passage");
    assert.ok(subtitle, "revealing the road independently permits its subtitle");
    assert.equal(subtitle.style.fontStyle, "italic");

    atlas = setRoadPlayerVisibility(atlas, { roadId, visible: false });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(m.controller.labels.some(item => item.text === "Public Dock"));
    assert.ok(!m.controller.labels.some(item => item.text === "Undiscovered Passage"),
      "hiding the road removes its subtitle without hiding the checkpoint name");

    atlas = setCheckpointPlayerVisibility(atlas, { checkpointId, visible: false });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.ok(!m.controller.labels.some(item => item.text === "Public Dock"),
      "hiding the checkpoint removes its previously hovered name");
    assert.equal(m.listeners.has("pointerdown"), false);
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v0.2.25 World curvature redraws existing roads for GM and player with matching hover", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  let curvature = "off";
  const defaults = structuredClone(DEFAULT_WORLD_ROAD_APPEARANCE);
  defaults.profiles.land.labelVisibility = "hover";
  class Text {
    constructor(value, style) {
      this.text = String(value); this.style = style;
      this.anchor = { set() {} }; this.position = { set() {} };
    }
    destroy() {}
  }
  m.Graphics.prototype.addChild = function(label) { label.parent = this; };
  try {
    globalThis.game = { user: { isGM: true }, settings: { get(_module, key) {
      if (key === ROAD_CURVE_SETTING) return curvature;
      if (key === ROAD_APPEARANCE_SETTING) return defaults;
      return undefined;
    } } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 1 } };
    let index = 0;
    let atlas = addRoad(createEmptyAtlas(), {
      name: "Curved Trade Route",
      points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }],
      idFactory: () => "curve-render-" + ++index
    });
    const original = structuredClone(atlas);
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    const straightCount = m.controller.graphics.drawn.length;
    curvature = "strong";
    m.controller.refresh();
    assert.ok(m.controller.graphics.drawn.length > straightCount,
      "GM road line changes to a sampled spline without editing nodes");
    assert.deepEqual(readAtlas(m.scene), original, "render refresh never persists geometry");

    atlas = setRoadPlayerVisibility(atlas, { roadId: atlas.roads[0].id, visible: true });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    globalThis.game.user.isGM = false;
    m.controller.refresh();
    const curvedPoint = m.controller.graphics.drawn.find(point =>
      point.x > 650 && point.x < 850 && point.y < 10);
    assert.ok(curvedPoint, "player overlay draws a curved segment off the original chord");
    assert.ok(m.listeners.has("pointermove"));
    m.listeners.get("pointermove")(pointEvent(curvedPoint.x / 2, curvedPoint.y / 2));
    assert.ok(m.controller.labels.some(label => label.text === "Curved Trade Route"),
      "visible road label hit testing matches the displayed curve");
    curvature = "off";
    m.controller.refresh();
    assert.equal(m.controller.graphics.drawn.length, 3,
      "World Off selection restores the three original road vertices on the player overlay");
    assert.deepEqual(readAtlas(m.scene).nodes, atlas.nodes);
    assert.deepEqual(readAtlas(m.scene).segments, atlas.segments);
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v0.2.25 player road and checkpoint respect explored fog boundaries", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  class Text { constructor(text) { this.text = String(text); } destroy() {} }
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  try {
    globalThis.game = { user: { isGM: false } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    m.canvas.stage = { scale: { x: 1 } };
    m.scene.tokenVision = true;
    m.scene.fogExploration = true;
    m.canvas.fog = { isPointExplored: point => point.x <= 90 };
    let n = 0;
    const idFactory = () => "fog-" + ++n;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 10, y: 10 }, { x: 150, y: 10 }],
      name: "Half-discovered", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "node", nodeId: atlas.segments[0].to },
      roadId: atlas.roads[0].id, name: "Unexplored Keep", elevationMeters: null,
      idFactory
    });
    atlas = setRoadPlayerVisibility(atlas, {
      roadId: atlas.roads[0].id, visible: true
    });
    atlas = setCheckpointPlayerVisibility(atlas, {
      checkpointId: atlas.checkpoints[0].id, visible: true
    });
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    assert.equal(m.controller.graphics.strokes, 1,
      "explored portion of a revealed road remains drawn");
    assert.ok(m.controller.graphics.drawn.every(point => point.x <= 91),
      "no road geometry is drawn in unexplored terrain");
    assert.deepEqual(m.controller.playerCheckpointHoverGeometry, [],
      "revealed but unexplored checkpoint is not hoverable");
    m.canvas.fog.isPointExplored = () => true;
    m.controller.refresh();
    assert.ok(m.controller.graphics.drawn.some(point => point.x > 100),
      "previously explored road appears even when no token currently sees it");
    assert.ok(m.controller.playerCheckpointHoverGeometry.length > 0);
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v0.2.25 Always road labels use the visible section of a checkpoint-split named road", async () => {
  const previous = { game: globalThis.game, PIXI: globalThis.PIXI };
  const m = setup();
  m.canvas.app.canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 20, bottom: 50 });
  m.canvas.stage = { scale: { x: 1 } };
  m.Graphics.prototype.addChild = function(node) { node.parent = this; };
  class Text {
    constructor(text) {
      this.text = String(text);
      this.anchor = { set() {} };
      this.position = { set: (x, y) => { this.x = x; this.y = y; } };
    }
    destroy() {}
  }
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.PIXI = { Graphics: m.Graphics, Text };
    let id = 0;
    const idFactory = () => "viewport-" + ++id;
    let atlas = addRoad(createEmptyAtlas(), {
      points: [{ x: 10, y: 10 }, { x: 200, y: 10 }],
      name: "Long Road", idFactory
    });
    atlas = addRoadCheckpoint(atlas, {
      candidate: { kind: "edge", segmentId: atlas.segments[0].id,
        edgeIndex: 0, x: 50, y: 10 },
      roadId: atlas.roads[0].id, name: "First Stop",
      elevationMeters: null, idFactory
    });
    atlas = upgradeAtlasRoadAppearance(atlas);
    atlas.roads[0].appearance = { color: "#ff00ff", width: 4, opacity: 1,
      pattern: "solid", labelVisibility: "always" };
    await m.scene.setFlag("fvtt-atlas-navigation", "atlas", atlas);
    m.controller.refresh();
    const label = m.controller.labels.find(item => item.text === "Long Road");
    assert.ok(label, "one named-road label is visible");
    assert.ok(label.x <= 40, "label anchors on the first visible section, not the longer remote section");
  } finally { m.controller.tearDown(); Object.assign(globalThis, previous); }
});

test("v14 manual exploration uses native grid polygons and image-local cell centers", () => {
  const view = {
    scene: { grid: { size: 50, type: 1 }, dimensions: { rows: 2, columns: 2 } },
    dimensions: { sceneX: 10, sceneY: 30 },
    grid: {
      getShape: () => [{ x: -25, y: -25 }, { x: 25, y: -25 },
        { x: 25, y: 25 }, { x: -25, y: 25 }],
      getCenterPoint: ({ i, j }) => ({ x: 35 + 50 * j, y: 55 + 50 * i })
    }
  };
  const cells = nativeFogCells(view);
  assert.equal(cells.length, 4);
  assert.deepEqual(cells.map(({ x, y }) => ({ x, y })), [
    { x: 25, y: 25 }, { x: 75, y: 25 },
    { x: 25, y: 75 }, { x: 75, y: 75 }
  ], "only persisted image-local cell centers are stored as exploration coordinates");
  assert.deepEqual(cells[0].polygon,
    [[10, 30], [60, 30], [60, 80], [10, 80]],
    "render-time geometry follows Foundry's native cell shape");
});

test("v14 manual exploration fails closed on unsupported or malformed grid geometry", () => {
  const view = {
    scene: { grid: { size: 50, type: 1 }, dimensions: { rows: 2, columns: 2 } },
    dimensions: { sceneX: 0, sceneY: 0 },
    grid: { isGridless: true }
  };
  assert.throws(() => nativeFogCells(view), /square or hex Scene grid/);
  view.grid = { isGridless: false, getShape: () => [{ x: 0, y: 0 }],
    getCenterPoint: () => ({ x: 25, y: 25 }) };
  assert.throws(() => nativeFogCells(view), /Invalid native grid cell polygon/);
  view.grid.getShape = () => [{ x: -25, y: -25 }, { x: 25, y: -25 },
    { x: 25, y: 25 }, { x: -25, y: 25 }];
  assert.throws(() => nativeFogCells(view, 3), /cell limit/,
    "oversized fog grids are rejected before traversal");
});

test("GM opt-in Road hover adds native Territory below Road name, never on player overlay",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  m.Graphics.prototype.addChild=function(label){label.parent=this;};
  class Text{
    constructor(value,style){this.text=String(value);this.style=style;
      this.anchor={set(){}};this.position={set:(x,y)=>{this.x=x;this.y=y;}};}
    destroy(){}
  }
  try{
    globalThis.game={user:{isGM:true}};
    globalThis.PIXI={Graphics:m.Graphics,Text};
    let index=0;
    const atlas=upgradeAtlasRoadTextAppearance(addRoad(createEmptyAtlas(),{
      points:[{x:0,y:0},{x:100,y:0}],name:"Northern Road",
      idFactory:()=>"road"+ ++index}));
    atlas.roads[0].appearance={...DEFAULT_ROAD_APPEARANCE,color:"#c28436",width:4,opacity:1,
      pattern:"solid",labelVisibility:"hover",textBorderColor:"#445566"};
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    const regions=[
      {id:"continent",name:"Valecor",kind:"continent",parent:null,
        inside:point=>point.x>=0&&point.x<=200&&point.y<100},
      {id:"village",name:"Dirwest",kind:"village",parent:"continent",
        inside:point=>point.x>=40&&point.x<=80&&point.y<100}
    ].map(item=>({
      id:item.id,name:item.name,parent:{id:m.scene.id},shapes:[],behaviors:[],
      polygonTree:{testPoint:item.inside},
      getFlag(_scope,key){return key==="atlas"?{schemaVersion:1,linked:true}:
        key==="territoryGeography"?{schemaVersion:1,kind:item.kind,
          parentRegionId:item.parent,roadOverrides:{}}:null;}
    }));
    m.scene.regions=new Map(regions.map(region=>[region.id,region]));
    assert.equal(m.controller.roadTerritoryHoverEnabled,false);
    assert.equal(m.controller.setRoadTerritoryHoverEnabled(true),true);
    m.listeners.get("pointermove")(pointEvent(25,15));
    assert.equal(m.controller.labels.find(item=>item.text==="Northern Road")?.style.fill,
      0xffffff);
    assert.equal(m.controller.labels.find(item=>item.text==="Northern Road")?.style.stroke,0x445566);
    const subtitle=m.controller.labels.find(item=>item.text==="Dirwest, Valecor");
    assert.ok(subtitle,"Territory at the actual Road anchor appears below title");
    assert.equal(subtitle.style.stroke,0x445566);
    assert.ok(subtitle.y>m.controller.labels.find(item=>item.text==="Northern Road").y);
    assert.equal(m.controller.setRoadTerritoryHoverEnabled(false),true);
    assert.equal(m.controller.labels.some(item=>item.text==="Dirwest, Valecor"),false);
    globalThis.game.user.isGM=false;
    assert.equal(m.controller.setRoadTerritoryHoverEnabled(true),false,
      "a player cannot enable GM Territory display");
    assert.equal(m.controller.roadTerritoryHoverEnabled,false);
    m.controller.refresh();
    assert.equal(m.controller.labels.some(item=>item.text==="Dirwest, Valecor"),false);
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("declining either linked or standalone Map Marker form exits placement and never writes",async()=>{
  const previous={game:globalThis.game,PIXI:globalThis.PIXI};
  const m=setup();
  try{
    globalThis.game={user:{isGM:true},i18n:{localize:key=>key}};
    globalThis.PIXI={Graphics:m.Graphics};
    let seq=0;
    const atlas=addRoad(createEmptyAtlas(),{name:"Road",points:[{x:0,y:0},{x:100,y:0}],
      idFactory:()=>"initial"+ ++seq});
    await m.scene.setFlag("fvtt-atlas-navigation","atlas",atlas);
    let writes=0,changes=0,prompts=0;
    const original=m.scene.setFlag;
    m.scene.setFlag=async(...args)=>{writes++;return original(...args);};
    m.controller.promptCheckpoint=async()=>{prompts++;return null;};
    for(const [x,y] of [[80,85],[30,15]]){
      m.controller.startCheckpoint(m.scene,()=>{changes++;},{
        confirmIndependent:async()=>{prompts++;return null;},
        saveIndependent:async()=>{throw Error("Cancelled draft cannot save");}});
      await m.listeners.get("pointerdown")(pointEvent(x,y));
      assert.equal(m.controller.getDraft(m.scene),null,"discard closes the single placement session");
      assert.equal(m.listeners.has("pointerdown"),false);
      assert.equal(m.docListeners.has("keydown"),false);
    }
    assert.equal(prompts,2);
    assert.equal(changes,4,"one begin and one end per session");
    assert.equal(writes,0);
    assert.deepEqual(readAtlas(m.scene),atlas);
  }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});

test("H25 Around Map Marker emits a 3px ring even with only one planned point",async()=>{
 const previous={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 const draws=[];
 const stroke=m.Graphics.prototype.stroke;
 try{
  globalThis.game={user:{isGM:true}};
  globalThis.PIXI={Graphics:m.Graphics};
  m.canvas.stage={scale:{x:2}};
  await m.scene.setFlag("fvtt-atlas-navigation","atlas",createEmptyAtlas());
  m.Graphics.prototype.stroke=function(options){
   draws.push({options,points:this.drawn.slice()});
   return stroke.call(this,options);
  };
  const owner=Symbol("Terrain window");
  const plan={kind:"checkpoint",points:[{x:80,y:90}],radius:25,shapes:[]};
  m.controller.showRegionPreview(m.scene,plan,{color:"#44DD99",owner});
  assert.equal(m.controller.regionPreview.owner,owner);
  assert.ok(draws.some(draw=>draw.options?.color===0x10151c&&
    draw.points.length>=40),"the dark single-point ring must be stroked");
  assert.ok(draws.some(draw=>draw.options?.width===1.5&&draw.points.length>=40),
    "the 3 screen pixel border is zoom-scaled to 1.5 canvas units");
  m.controller.clearRegionPreview(Symbol("stale window"));
  assert.ok(m.controller.regionPreview,"stale owner must not clear successor");
  m.controller.clearRegionPreview(owner);
  assert.equal(m.controller.regionPreview,null);
 }finally{
  m.Graphics.prototype.stroke=stroke;
  m.controller.tearDown();
  globalThis.game=previous.game;globalThis.PIXI=previous.PIXI;
 }
});

test("H28 GM Terrain node overlay uses dim/full PIXI paints and owner cleanup",async()=>{
 const old={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup(),fills=[],circles=[];
 const priorCircle=m.Graphics.prototype.circle,priorFill=m.Graphics.prototype.fill;
 try{
   globalThis.game={user:{isGM:true}};
   globalThis.PIXI={Graphics:m.Graphics};
   m.canvas.stage={scale:{x:2}};
   await m.scene.setFlag("fvtt-atlas-navigation","atlas",createEmptyAtlas());
   m.Graphics.prototype.circle=function(x,y,r){
     circles.push({x,y,r});return priorCircle.call(this,x,y,r);
   };
   m.Graphics.prototype.fill=function(options){
     fills.push(options);return priorFill.call(this,options);
   };
   const owner=Symbol("H28 Terrain preview");
   m.controller.showRegionPreview(m.scene,{
     terrainV2:true,points:[],shapes:[],radius:0,nodeOverlay:[
       {id:"full",x:90,y:40,primary:true,chosen:false,hovered:false,
         label:"Point 1",markerNames:[]},
       {id:"other",x:100,y:70,primary:false,chosen:false,hovered:false,
         label:"Other Road · Point 2",markerNames:[]}]
   },{color:"#44DD99",owner});
   assert.ok(fills.some(v=>v?.color===0xf0bf6c&&v.alpha===.96));
   assert.ok(fills.some(v=>v?.color===0x87a1bb&&v.alpha===.35));
   assert.ok(circles.some(v=>v.r===3),"6px full node at 2× zoom");
   assert.ok(circles.some(v=>v.r===2),"4px dim node at 2× zoom");
   m.controller.clearRegionPreview(Symbol("not owner"));
   assert.equal(m.controller.regionPreview.owner,owner);
   m.controller.clearRegionPreview(owner);
   assert.equal(m.controller.regionPreview,null);
 }finally{
   m.Graphics.prototype.circle=priorCircle;
   m.Graphics.prototype.fill=priorFill;
   m.controller.tearDown();
   Object.assign(globalThis,old);
 }
});

test("B4b Road review preview is permitted only for an already committed saving point editor",async()=>{
 const previous={game:globalThis.game,PIXI:globalThis.PIXI};
 const m=setup();
 try{
  globalThis.game={user:{isGM:true}};
  globalThis.PIXI={Graphics:m.Graphics};
  await m.scene.setFlag("fvtt-atlas-navigation","atlas",createEmptyAtlas());
  const revision=readAtlas(m.scene).revision;
  const plan={terrainV2:true,points:[],shapes:[],radius:0,expectedRevision:revision};
  let state={mode:"points",saving:false};
  m.controller.getDraft=()=>state;
  assert.throws(()=>m.controller.showRegionPreview(m.scene,plan,{committedRoadRevision:revision}),/Finish or cancel/);
  state={mode:"points",saving:true};
  assert.throws(()=>m.controller.showRegionPreview(m.scene,plan),/Finish or cancel/);
  assert.throws(()=>m.controller.showRegionPreview(m.scene,plan,{committedRoadRevision:revision+1}),/Finish or cancel/);
  const owner=Symbol("committed review");
  m.controller.showRegionPreview(m.scene,plan,{owner,committedRoadRevision:revision});
  assert.equal(m.controller.isRegionPreviewActive(m.scene,plan),true);
  m.controller.clearRegionPreview(owner);
  assert.equal(m.controller.regionPreview,null);
 }finally{m.controller.tearDown();Object.assign(globalThis,previous);}
});
