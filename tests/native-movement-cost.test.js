import test from "node:test";
import assert from "node:assert/strict";
import { MODULE_ID } from "../scripts/atlas-storage.js";
import {defaultTravelPresets} from "../scripts/travel-preset-model.js";
import { availableMovementActions, unavailableMovementActions,
  buildNativeMovementCostBehavior, previewNativeMovementCost, nativeCostSummary,
  nativeCostPresetStatus, editableManagedNativeCost } from "../scripts/native-movement-cost.js";
import { planSceneGeneratedRegion, saveGeneratedNativeRegion,
  applyGeneratedRegionMovementCost, updateGeneratedRegionMovementCost } from "../scripts/generated-region.js";

class NativeModel {
  static schema = { fields: { difficulties: {} } };
  constructor(source) { this.source = source; }
  validate() { return true; }
  toObject() { return structuredClone(this.source); }
}

function setup() {
  const regionRecords = [], behaviorRecords = [];
  const regions = new Map();
  let world = defaultTravelPresets();
  const single=world.presets.find(p => p.id === "land-plains-paved-road");
  single.movementCostMultiplier=1.5;
  single.movementCosts=null; // Explicit descriptive-only custom type; test legacy single-action native path.
  const scene = {
    id: "s", grid: {size:100}, regions, canUserModify:()=>true,
    state: {
      schemaVersion:4,coordinateSpace:"image",revision:0,enabled:true,calibration:null,
      roads:[{id:"road",name:"Bridge"}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:400,y:0}],
      segments:[{id:"s",roadId:"road",from:"a",to:"b",via:[],bidirectional:true}],
      checkpoints:[
        {id:"first",roadId:"road",nodeId:"a",name:"West",elevationMeters:null},
        {id:"last",roadId:"road",nodeId:"b",name:"East",elevationMeters:null}
      ]
    },
    getFlag(){return this.state;},
    async createEmbeddedDocuments(type, items) {
      assert.equal(type, "Region");
      regionRecords.push(...items);
      const item=items[0];
      const region={
        id:"native1", parent:scene, name:item.name,
        shapes:structuredClone(item.shapes), flags:item.flags,
        behaviors:item.behaviors.map(b=>({...b})),
        canUserModify:()=>true,
        getFlag(ns,key){return this.flags[ns]?.[key];},
        async createEmbeddedDocuments(childType, data) {
          assert.equal(childType, "RegionBehavior");
          behaviorRecords.push(...data);
          const docs=data.map(d=>({...d}));
          this.behaviors.push(...docs);
          return docs;
        }
      };
      regions.set(region.id,region);
      return [region];
    }
  };
  globalThis.game={
    user:{isGM:true}, settings:{get:()=>world},
    i18n:{localize:s=>s}
  };
  globalThis.canvas={ready:true,scene,dimensions:{sceneX:0,sceneY:0}};
  globalThis.CONFIG={
    RegionBehavior:{dataModels:{modifyMovementCost:NativeModel}},
    Token:{movement:{actions:{
      walk:{label:"Walk"},
      fly:{label:"Fly"},
      swim:{label:"Swim",terrainAction:null},
      crawl:{label:"Crawl",terrainAction:"walk"},
      jump:{label:"Jump",deriveTerrainDifficulty:()=>1}
    }}}
  };
  const settings={kind:"corridor",roadId:"road",
    checkpointId:"first",endCheckpointId:"last",widthCells:0.5};
  return {scene,regions,regionRecords,behaviorRecords,settings,
    changeWorld:updated=>{world=updated;}};
}

test("v14 movement actions filter derived actions and validate native model",()=>{
  setup();
  assert.deepEqual(availableMovementActions().map(a=>a.id),["walk","fly"]);
  assert.deepEqual(unavailableMovementActions().map(a=>a.id),["swim","crawl","jump"]);
  assert.throws(()=>buildNativeMovementCostBehavior("land-plains-paved-road","swim"),
    /cannot store an independent native Region cost/);
  const result=buildNativeMovementCostBehavior("land-plains-paved-road","walk");
  assert.equal(result.type,"modifyMovementCost");
  assert.equal(result.system.difficulties.walk,1.5);
  assert.equal(result.flags[MODULE_ID].nativeMovementCost.multiplier,1.5);
  assert.throws(()=>buildNativeMovementCostBehavior("land-plains-paved-road","crawl"),
    /cannot store an independent native Region cost/);
  globalThis.CONFIG.RegionBehavior.dataModels.modifyMovementCost=
    class Unknown extends NativeModel { static schema={fields:{}}; };
  assert.throws(()=>buildNativeMovementCostBehavior("land-plains-paved-road","walk"),/schema is unavailable/);
});

test("native schema roundtrip excludes token actions whose cost field is discarded",()=>{
  setup();
  class WalkOnlyModel extends NativeModel {
    constructor(source) {
      super({difficulties:{walk:source?.difficulties?.walk ?? 1}});
    }
  }
  globalThis.CONFIG.RegionBehavior.dataModels.modifyMovementCost=WalkOnlyModel;
  assert.deepEqual(availableMovementActions().map(a=>a.id),["walk"]);
  assert.ok(unavailableMovementActions().some(a=>a.id==="fly"));
  assert.throws(()=>buildNativeMovementCostBehavior("land-plains-paved-road","fly"),
    /cannot store an independent native Region cost/);
  assert.equal(buildNativeMovementCostBehavior("land-plains-paved-road","walk")
    .system.difficulties.walk,1.5);
});

test("creation applies exactly one native Behavior ONLY when checked, and remains atomic",async()=>{
  const {scene,regions,regionRecords,settings}=setup();
  const plan=planSceneGeneratedRegion(scene,settings);
  await saveGeneratedNativeRegion(scene,plan,{presetId:"land-plains-paved-road",
    movementAction:"walk",expectedMultiplier:1.5,applyNativeCost:true});
  assert.equal(regionRecords[0].behaviors.length,1);
  assert.equal(regionRecords[0].behaviors[0].system.difficulties.walk,1.5);
  assert.equal(nativeCostSummary(regions.get("native1")).managed,true);
});

test("without opt-in corridor creation preserves metadata and no native Behavior",async()=>{
  const {scene,regionRecords,settings}=setup();
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),
    {presetId:"land-plains-paved-road"});
  assert.deepEqual(regionRecords[0].behaviors,[]);
  assert.equal(regionRecords[0].flags[MODULE_ID].travelPreset.presetId,"land-plains-paved-road");
});

test("checkpoint Region accepts its own surface preset, color and no automatic Behavior",async()=>{
  const {scene,regionRecords,settings}=setup();
  const plan=planSceneGeneratedRegion(scene,{...settings,kind:"checkpoint",endCheckpointId:null});
  await saveGeneratedNativeRegion(scene,plan,{presetId:"land-plains-paved-road",
    expectedColor:defaultTravelPresets().presets.find(p=>p.id==="land-plains-paved-road").color});
  assert.equal(regionRecords[0].flags[MODULE_ID].travelPreset.presetId,"land-plains-paved-road");
  assert.equal(regionRecords[0].color,defaultTravelPresets().presets.find(p=>p.id==="land-plains-paved-road").color);
  assert.deepEqual(regionRecords[0].behaviors,[]);
});

test("reject invalid action or stale cost before creating any native Region",async()=>{
  const {scene,regionRecords,settings}=setup();
  const plan=planSceneGeneratedRegion(scene,settings);
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan,{
    presetId:"land-plains-paved-road",movementAction:"crawl",expectedMultiplier:1.5,applyNativeCost:true
  }),/cannot store an independent native Region cost/);
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan,{
    presetId:"land-plains-paved-road",movementAction:"walk",expectedMultiplier:2,applyNativeCost:true
  }),/changed since confirmation/);
  assert.equal(regionRecords.length,0);
});

test("existing corridor applies only once; refuses to overwrite native costs",async()=>{
  const {scene,regions,behaviorRecords,settings}=setup();
  const plan=planSceneGeneratedRegion(scene,settings);
  await saveGeneratedNativeRegion(scene,plan,{presetId:"land-plains-paved-road"});
  const region=regions.get("native1");
  region.behaviors.push({type:"pauseGame",disabled:false});
  await applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedMultiplier:1.5,movementAction:"fly"
  });
  assert.equal(behaviorRecords.length,1);
  assert.equal(region.behaviors[0].type,"pauseGame");
  assert.equal(region.behaviors[1].system.difficulties.fly,1.5);
  await assert.rejects(()=>applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedMultiplier:1.5,movementAction:"fly"
  }),/already has a native Modify Movement Cost/);
});

test("manual cost and GM-only boundaries remain protected",async()=>{
  const {scene,regions,settings}=setup();
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),
    {presetId:"land-plains-paved-road"});
  const region=regions.get("native1");
  region.behaviors=[{type:"modifyMovementCost",disabled:true,system:{difficulties:{walk:2}}}];
  await assert.rejects(()=>applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedMultiplier:1.5,movementAction:"walk"
  }),/already has a native Modify Movement Cost/);
  region.behaviors=[];
  globalThis.game.user.isGM=false;
  await assert.rejects(()=>applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedMultiplier:1.5,movementAction:"walk"
  }),/Only a GM/);
});

test("preset edits do not retroactively update already authored costs",async()=>{
  const {scene,regions,settings,changeWorld}=setup();
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),{
    presetId:"land-plains-paved-road",movementAction:"walk",expectedMultiplier:1.5,applyNativeCost:true
  });
  const saved=regions.get("native1").behaviors[0].system.difficulties.walk;
  const revised=defaultTravelPresets();
  revised.presets.find(p=>p.id==="land-plains-paved-road").movementCostMultiplier=3;
  changeWorld(revised);
  assert.equal(regions.get("native1").behaviors[0].system.difficulties.walk,saved);
});

test("v14 quarter-step rounding is shown before creation and never silently applied",async()=>{
  const {scene,regionRecords,settings,changeWorld}=setup();
  class RoundedCostModel extends NativeModel {
    constructor(source) {
      super({difficulties:Object.fromEntries(
        Object.entries(source.difficulties ?? {})
          .map(([action,cost])=>[action,Math.round(cost*4)/4]))});
    }
  }
  globalThis.CONFIG.RegionBehavior.dataModels.modifyMovementCost=RoundedCostModel;
  globalThis.CONFIG.Token.movement.actions.swim={label:"Swim"};
  const world=defaultTravelPresets();
  const stone=world.presets.find(p=>p.id==="land-plains-paved-road");
  stone.movementCostMultiplier=1.1;
  stone.movementCosts=null;
  changeWorld(world);
  assert.deepEqual(availableMovementActions().map(a=>a.id),
    ["walk","fly","swim"]);
  const preview=previewNativeMovementCost("land-plains-paved-road","swim");
  assert.equal(preview.ok,false);
  assert.equal(preview.requested,1.1);
  assert.equal(preview.effective,1);
  assert.match(preview.message,/×1.10.*×1.00/);
  assert.throws(()=>buildNativeMovementCostBehavior("land-plains-paved-road","swim"),
    /×1.10.*×1.00/);
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,
    planSceneGeneratedRegion(scene,settings),{
      presetId:"land-plains-paved-road",movementAction:"swim",expectedMultiplier:1.1,applyNativeCost:true
    }),/×1.10.*×1.00/);
  assert.equal(regionRecords.length,0);
  stone.movementCostMultiplier=1.2;
  changeWorld(world);
  const roundedUp=previewNativeMovementCost("land-plains-paved-road","fly");
  assert.equal(roundedUp.ok,false);
  assert.equal(roundedUp.effective,1.25);
  stone.movementCostMultiplier=1.25;
  changeWorld(world);
  assert.equal(previewNativeMovementCost("land-plains-paved-road","swim").ok,true);
  assert.equal(buildNativeMovementCostBehavior("land-plains-paved-road","swim")
    .system.difficulties.swim,1.25);
});


test("multi-action preset creates ONE native Behavior with exact per-mode values",async()=>{
  const {scene,regionRecords,regions,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  const preset=world.presets.find(p=>p.id==="land-plains-paved-road");
  preset.movementCosts={walk:0.75,fly:2.5};
  changeWorld(world);
  const preview=previewNativeMovementCost("land-plains-paved-road");
  assert.equal(preview.ok,true);
  assert.deepEqual(preview.nativeData.difficulties,{walk:0.75,fly:2.5});
  const behavior=buildNativeMovementCostBehavior("land-plains-paved-road");
  assert.equal(behavior.flags[MODULE_ID].nativeMovementCost.schemaVersion,2);
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),{
    presetId:"land-plains-paved-road",applyNativeCost:true,expectedCosts:{fly:2.5,walk:0.75}
  });
  assert.equal(regionRecords.length,1);
  assert.equal(regionRecords[0].behaviors.length,1);
  assert.deepEqual(regionRecords[0].behaviors[0].system.difficulties,
    {walk:0.75,fly:2.5});
  assert.equal(nativeCostSummary(regions.get("native1")).managed,true);
  assert.deepEqual(nativeCostSummary(regions.get("native1")).detail.movementCosts,
    {walk:0.75,fly:2.5});
});

test("unselected modes mean No override; 0 blocks nothing and cannot be authored",()=>{
  const {changeWorld}=setup();
  const world=defaultTravelPresets();
  const preset=world.presets.find(p=>p.id==="land-plains-paved-road");
  preset.movementCosts={walk:2};
  changeWorld(world);
  assert.deepEqual(buildNativeMovementCostBehavior("land-plains-paved-road").system.difficulties,
    {walk:2});
  preset.movementCosts={};
  assert.match(previewNativeMovementCost("land-plains-paved-road").message,/no movement-cost overrides/);
});

test("multi-action native preview refuses unsupported or coerced costs atomically",async()=>{
  const {scene,regionRecords,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  world.presets.find(p=>p.id==="land-plains-paved-road").movementCosts={walk:0.75,swim:1.25};
  changeWorld(world);
  assert.match(previewNativeMovementCost("land-plains-paved-road").message,/cannot independently author/);
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,
    planSceneGeneratedRegion(scene,settings),{
      presetId:"land-plains-paved-road",applyNativeCost:true,
      expectedCosts:{walk:0.75,swim:1.25}
    }),/cannot independently author/);
  assert.equal(regionRecords.length,0);
  class RoundedCostModel extends NativeModel {
    constructor(source) {
      super({difficulties:Object.fromEntries(Object.entries(source.difficulties??{})
        .map(([id,cost])=>[id,Math.round(cost*4)/4]))});
    }
  }
  globalThis.CONFIG.RegionBehavior.dataModels.modifyMovementCost=RoundedCostModel;
  world.presets.find(p=>p.id==="land-plains-paved-road").movementCosts={walk:0.75,fly:1.1};
  changeWorld(world);
  assert.match(previewNativeMovementCost("land-plains-paved-road").message,/×1.10.*×1.00/);
  assert.equal(regionRecords.length,0);
});

test("existing corridor applies multi-cost once and rejects stale world edit",async()=>{
  const {scene,regions,behaviorRecords,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  world.presets.find(p=>p.id==="land-plains-paved-road").movementCosts={walk:0.75,fly:2};
  changeWorld(world);
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),
    {presetId:"land-plains-paved-road"});
  const region=regions.get("native1");
  await assert.rejects(()=>applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedCosts:{walk:1,fly:2}
  }),/changed since confirmation/);
  assert.equal(behaviorRecords.length,0);
  await applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedCosts:{fly:2,walk:0.75}
  });
  assert.equal(behaviorRecords.length,1);
  assert.equal(region.behaviors.length,1);
  assert.equal(region.behaviors[0].system.difficulties.fly,2);
  await assert.rejects(()=>applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedCosts:{fly:2,walk:0.75}
  }),/already has a native Modify Movement Cost/);
});

test("Foundry mutating source cannot create a false stale-preset warning", async () => {
  const {scene,regions,behaviorRecords,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  const preset=world.presets.find(p=>p.id==="water-rough");
  preset.movementCosts={walk:10,fly:1.5,swim:1.5,burrow:10};
  changeWorld(world);
  globalThis.CONFIG.Token.movement.actions.swim={label:"Swim"};
  globalThis.CONFIG.Token.movement.actions.burrow={label:"Burrow"};
  class MutatingNativeModel extends NativeModel {
    constructor(source) {
      // A native schema may insert a neutral default while cleaning its input.
      source.difficulties.nativeDefault=1;
      super(source);
    }
  }
  globalThis.CONFIG.RegionBehavior.dataModels.modifyMovementCost=MutatingNativeModel;
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),{
    presetId:"water-rough"
  });
  const expected={walk:10,fly:1.5,swim:1.5,burrow:10};
  assert.equal(previewNativeMovementCost("water-rough").ok,true);
  await applyGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"water-rough",expectedCosts:structuredClone(expected)
  });
  assert.equal(behaviorRecords.length,1);
  const saved=behaviorRecords[0];
  assert.deepEqual(saved.flags[MODULE_ID].nativeMovementCost.movementCosts,expected);
  assert.deepEqual(world.presets.find(p=>p.id==="water-rough").movementCosts,expected);
  assert.equal(saved.system.difficulties.nativeDefault,1);
  assert.equal(nativeCostSummary(regions.get("native1")).managed,true);
});

test("mutating native normalization still fails exact comparison before any write", async () => {
  const {scene,regionRecords,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  const preset=world.presets.find(p=>p.id==="water-rough");
  preset.movementCosts={walk:1.1,fly:1.25};
  changeWorld(world);
  class MutatingRoundingModel extends NativeModel {
    constructor(source) {
      for (const id of Object.keys(source.difficulties)) {
        source.difficulties[id]=Math.round(source.difficulties[id]*4)/4;
      }
      super(source);
    }
  }
  globalThis.CONFIG.RegionBehavior.dataModels.modifyMovementCost=MutatingRoundingModel;
  const preview=previewNativeMovementCost("water-rough");
  assert.equal(preview.ok,false);
  assert.equal(preview.requested,1.1);
  assert.equal(preview.effective,1);
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,
    planSceneGeneratedRegion(scene,settings),{
      presetId:"water-rough",applyNativeCost:true,
      expectedCosts:{walk:1.1,fly:1.25}
    }),/×1.10.*×1.00/);
  assert.equal(regionRecords.length,0);

  // The legacy single-action flow must also reject normalization.
  preset.movementCosts=null;
  preset.movementCostMultiplier=1.1;
  changeWorld(world);
  const legacy=previewNativeMovementCost("water-rough","walk");
  assert.equal(legacy.ok,false);
  assert.equal(legacy.effective,1);
});

test("v0.2.18 advisory distinguishes un-applied, matching, stale and GM-edited costs",()=>{
 const world=defaultTravelPresets();
 const preset=world.presets.find(p=>p.id==="land-plains-paved-road");
 preset.movementCosts={walk:0.75,fly:1.5};
 assert.equal(nativeCostPresetStatus({existing:false},preset).state,"not-applied");
 const managed={
   existing:true,managed:true,count:1,
   detail:{schemaVersion:2,presetId:preset.id,
     movementCosts:{walk:0.75,fly:1.5}},
   actualCosts:{walk:0.75,fly:1.5,swim:1}
 };
 assert.equal(nativeCostPresetStatus(managed,preset).state,"current");
 const changed={...preset,movementCosts:{walk:1,fly:1.5}};
 assert.equal(nativeCostPresetStatus(managed,changed).state,"outdated");
 const edited={...managed,actualCosts:{walk:1,fly:1.5}};
 assert.equal(nativeCostPresetStatus(edited,preset).state,"edited");
 assert.equal(nativeCostPresetStatus({...managed,managed:false},preset).state,"manual");
 assert.equal(nativeCostPresetStatus({...managed,count:2},preset).state,"manual");
 assert.equal(nativeCostPresetStatus({...managed,disabled:true},preset).state,"disabled");
 assert.equal(nativeCostPresetStatus({...managed,
   detail:{...managed.detail,presetId:"other"}},preset).state,"different");
 const legacy={...preset,movementCosts:null,movementCostMultiplier:1.5};
 const single={...managed,detail:{schemaVersion:1,presetId:preset.id,
   action:"walk",multiplier:1.5},actualCosts:{walk:1.5,fly:1}};
 assert.equal(nativeCostPresetStatus(single,legacy).state,"current");
 assert.equal(nativeCostPresetStatus(single,{...legacy,movementCostMultiplier:2}).state,"outdated");
});


test("v0.2.19 existing corridor refreshes only its untouched Atlas native costs in place", async()=>{
  const {scene,regions,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  world.presets.find(p=>p.id==="land-plains-paved-road").movementCosts={walk:0.75,fly:2};
  changeWorld(world);
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),{
    presetId:"land-plains-paved-road",applyNativeCost:true,expectedCosts:{walk:0.75,fly:2}
  });
  const region=regions.get("native1");
  const behavior=region.behaviors[0];
  behavior.id="atlasCost1";
  behavior.canUserModify=()=>true;
  const other={id:"pause1",type:"pauseGame",disabled:false,system:{},
    flags:{},name:"Secret event"};
  region.behaviors.push(other);
  const beforeShapes=structuredClone(region.shapes);
  const beforeColor=region.color;
  const beforeAssociation=structuredClone(region.flags[MODULE_ID].travelPreset);
  let calls=0;
  region.updateEmbeddedDocuments=async(type, updates)=>{
    assert.equal(type,"RegionBehavior");
    assert.equal(updates.length,1);
    const u=updates[0];
    assert.equal(u._id,behavior.id);
    calls++;
    Object.assign(behavior.system.difficulties,u["system.difficulties"]);
    behavior.flags[MODULE_ID].nativeMovementCost=
      structuredClone(u["flags."+MODULE_ID+".nativeMovementCost"]);
    return [behavior];
  };
  const next=defaultTravelPresets();
  next.presets.find(p=>p.id==="land-plains-paved-road").movementCosts={walk:1.25,swim:3};
  changeWorld(next);
  globalThis.CONFIG.Token.movement.actions.swim={label:"Swim"};
  assert.equal(editableManagedNativeCost(nativeCostSummary(region)),true);
  await updateGeneratedRegionMovementCost(scene,"native1",{
    expectedPresetId:"land-plains-paved-road",expectedBehaviorId:"atlasCost1",
    expectedPreviousCosts:{fly:2,walk:0.75},
    expectedCosts:{walk:1.25,swim:3}
  });
  assert.equal(calls,1);
  assert.equal(region.behaviors.length,2,"must not add another cost Behavior");
  assert.equal(region.behaviors[0],behavior,"native Behavior retains stable ID");
  assert.equal(region.behaviors[1],other,"other Behaviors unchanged");
  assert.deepEqual(behavior.system.difficulties,
    {walk:1.25,fly:1,swim:3},"removed Fly override must become neutral");
  assert.deepEqual(behavior.flags[MODULE_ID].nativeMovementCost.movementCosts,
    {walk:1.25,swim:3});
  assert.deepEqual(region.shapes,beforeShapes);
  assert.equal(region.color,beforeColor);
  assert.deepEqual(region.flags[MODULE_ID].travelPreset,beforeAssociation);
  assert.equal(nativeCostPresetStatus(nativeCostSummary(region),
    next.presets.find(p=>p.id==="land-plains-paved-road")).state,"current");
});

test("v0.2.19 native-cost refresh fails closed on edits, disabled costs, duplicates and stale selections", async()=>{
  const {scene,regions,settings,changeWorld}=setup();
  const world=defaultTravelPresets();
  world.presets.find(p=>p.id==="land-plains-paved-road").movementCosts={walk:1.5};
  changeWorld(world);
  await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,settings),{
    presetId:"land-plains-paved-road",applyNativeCost:true,expectedCosts:{walk:1.5}
  });
  const region=regions.get("native1");
  const behavior=region.behaviors[0];
  behavior.id="cost1";
  behavior.canUserModify=()=>true;
  let writes=0;
  region.updateEmbeddedDocuments=async()=>{writes++;return [behavior];};
  const requested={expectedPresetId:"land-plains-paved-road",expectedBehaviorId:"cost1",
    expectedPreviousCosts:{walk:1.5},expectedCosts:{walk:1.5}};
  const refresh=()=>updateGeneratedRegionMovementCost(scene,"native1",requested);
  behavior.system.difficulties.walk=2;
  assert.equal(editableManagedNativeCost(nativeCostSummary(region)),false);
  await assert.rejects(refresh(),/manually edited/);
  behavior.system.difficulties.walk=1.5;
  behavior.system.difficulties.swim=3;
  await assert.rejects(refresh(),/manually edited/,"extra native override is manual");
  delete behavior.system.difficulties.swim;
  behavior.disabled=true;
  await assert.rejects(refresh(),/disabled/);
  behavior.disabled=false;
  region.behaviors.push({...behavior,id:"other",flags:{}});
  await assert.rejects(refresh(),/duplicated/);
  region.behaviors.pop();
  await assert.rejects(()=>updateGeneratedRegionMovementCost(scene,"native1",{
    ...requested,expectedPreviousCosts:{walk:2}
  }),/changed since confirmation/);
  await assert.rejects(()=>updateGeneratedRegionMovementCost(scene,"native1",{
    ...requested,expectedCosts:{walk:2}
  }),/world preset costs changed/);
  region.flags[MODULE_ID].travelPreset.presetId="water-rough";
  await assert.rejects(refresh(),/travel preset changed/);
  region.flags[MODULE_ID].travelPreset.presetId="land-plains-paved-road";
  globalThis.game.user.isGM=false;
  await assert.rejects(refresh(),/Only a GM/);
  assert.equal(writes,0);
});

test("missing World preset keeps immutable historical native Behavior name and actual costs",()=>{
 const status=nativeCostPresetStatus({
  existing:true,managed:true,count:1,disabled:false,
  detail:{schemaVersion:2,presetId:"land-plains-paved-road",movementCosts:{walk:1.5}},
  recordedName:"Atlas · Stone Road",
  actualCosts:{walk:1.5,fly:1}
 },null);
 assert.equal(status.state,"historical");
 assert.match(status.label,/Stone Road/);
 assert.match(status.label,/walk ×1.5/);
 assert.match(status.label,/fly ×1/);
});


test("Review 20 edited Around Map Marker Terrain creates one exact-cost native Behavior",async()=>{
  const {scene,regionRecords,settings}=setup();
  const marker={...settings,kind:"checkpoint",endCheckpointId:null};
  const plan=planSceneGeneratedRegion(scene,marker);
  const costs={walk:1.75,fly:1};
  await saveGeneratedNativeRegion(scene,plan,{
    presetId:"land-plains-trail",movementAction:null,expectedMultiplier:null,
    expectedCosts:costs,costSnapshot:costs,applyNativeCost:true
  });
  assert.equal(regionRecords.length,1);
  assert.equal(regionRecords[0].behaviors.length,1);
  assert.deepEqual(regionRecords[0].behaviors[0].system.difficulties,costs);
  assert.deepEqual(regionRecords[0].behaviors[0].flags[MODULE_ID].nativeMovementCost.movementCosts,costs);
});

test("Review 20 all-neutral Terrain creates no native cost Behavior; stale snapshot refuses",async()=>{
  const {scene,regionRecords,settings}=setup();
  const costs={walk:1,fly:1};
  const marker=planSceneGeneratedRegion(scene,{...settings,kind:"checkpoint",endCheckpointId:null});
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,marker,{
    presetId:"land-plains-trail",costSnapshot:{walk:1.75,fly:1},applyNativeCost:false
  }),/changed since confirmation/);
  assert.equal(regionRecords.length,0);
  await saveGeneratedNativeRegion(scene,marker,{
    presetId:"land-plains-trail",costSnapshot:costs,applyNativeCost:false
  });
  assert.equal(regionRecords.length,1);
  assert.deepEqual(regionRecords[0].behaviors,[]);
});

test("B4a v2 uses the unchanged native per-mode cost snapshot and a single Region write",async()=>{
 const {scene,regionRecords,regions,behaviorRecords}=setup();
 scene.setFlag=()=>{throw Error("No graph writes");};
 const plan=planSceneGeneratedRegion(scene,{terrainV2Draft:{
   kind:"corridor",roadId:"road",v2Start:"a",v2End:"b",areaShape:"grid"}});
 const costs={walk:1.5,fly:1};
 const preset=defaultTravelPresets().presets.find(p=>p.id==="land-plains-paved-road");
 await saveGeneratedNativeRegion(scene,plan,{regionName:"V2",presetId:preset.id,
   expectedColor:preset.color,applyNativeCost:true,expectedCosts:costs,costSnapshot:costs});
 assert.equal(regionRecords.length,1);
 assert.equal(regionRecords[0].flags[MODULE_ID].generatedRegion.schemaVersion,2);
 assert.equal(regionRecords[0].behaviors.length,1);
 assert.deepEqual(regionRecords[0].behaviors[0].system.difficulties,costs);
 assert.equal(nativeCostSummary(regions.get("native1")).managed,true);
 assert.equal(behaviorRecords.length,0,"cost is embedded in the one native Region create");
});
