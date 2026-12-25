import test from "node:test";
import assert from "node:assert/strict";
import {validateAtlas,upgradeAtlasRoadCostOverrides,
  validateRoadMovementCostOverrides,ROAD_COST_OVERRIDE_ATLAS_SCHEMA_VERSION}
  from "../scripts/atlas-model.js";
import {saveRoadSettings} from "../scripts/road-storage.js";
import {defaultTravelPresets} from "../scripts/travel-preset-model.js";

function sample(){
  return {schemaVersion:10,coordinateSpace:"image",revision:4,enabled:true,
    calibration:null,nodes:[],segments:[],checkpoints:[],
    roads:[{id:"road",name:"Coastal Way",travelPresetId:"land-plains-trail",
      appearance:null,playerVisible:false}]};
}
function setup(){
  const scene={id:"scene",value:sample(),writes:0,
    getFlag(){return structuredClone(this.value);},
    canUserModify:()=>true,
    async setFlag(_scope,_key,value){this.writes++;this.value=structuredClone(value);}
  };
  const prior=globalThis.game;
  globalThis.game={user:{isGM:true},settings:{get:()=>defaultTravelPresets()}};
  return {scene,restore:()=>{globalThis.game=prior;}};
}
test("v10 Road costs are inherited on read; explicit v11 upgrade is lossless",()=>{
  const legacy=sample(),before=structuredClone(legacy);
  assert.equal(validateAtlas(legacy).schemaVersion,10);
  assert.equal(Object.hasOwn(validateAtlas(legacy).roads[0],"movementCostOverrides"),false);
  const upgraded=upgradeAtlasRoadCostOverrides(legacy);
  assert.equal(upgraded.schemaVersion,ROAD_COST_OVERRIDE_ATLAS_SCHEMA_VERSION);
  assert.deepEqual(upgraded.roads[0].movementCostOverrides,{});
  assert.deepEqual(legacy,before,"read and in-memory upgrade do not write or mutate legacy");
  assert.deepEqual(validateAtlas(upgraded),upgraded);
});
test("v11 strict sparse Road cost values reject unsafe data, preserve unknown IDs",()=>{
  assert.deepEqual(validateRoadMovementCostOverrides({walk:1.5,"future.action":2}),
    {walk:1.5,"future.action":2});
  for(const invalid of [null,[],{"bad action":1},{walk:0},
    {walk:Infinity},{walk:10.01},
    Object.fromEntries(Array.from({length:25},(_,i)=>["mode"+i,1]))]){
    assert.throws(()=>validateRoadMovementCostOverrides(invalid),/Atlas data:/);
  }
  const base=upgradeAtlasRoadCostOverrides(sample());
  for(const bad of [{movementCostOverrides:null},{movementCostOverrides:[1]},
    {movementCostOverrides:{walk:-1}}]){
    const next={...base,roads:[{...base.roads[0],...bad}]};
    assert.throws(()=>validateAtlas(next),/Atlas data:/);
  }
});
test("authorized Road Save stores only differences; reset and stale Save protect Scene",async()=>{
  const {scene,restore}=setup();
  try{
    const saved=await saveRoadSettings(scene,{roadId:"road",name:"Coastal Way",
      appearance:null,playerVisible:false,presetId:"land-plains-trail",
      movementCostOverrides:{walk:1.75,fly:1,"future.action":1.4},
      expectedRevision:4});
    assert.equal(scene.writes,1);
    assert.equal(saved.schemaVersion,11);
    assert.deepEqual(saved.roads[0].movementCostOverrides,
      {walk:1.75,"future.action":1.4});
    const original=structuredClone(scene.value);
    await assert.rejects(saveRoadSettings(scene,{roadId:"road",name:"Stale",
      appearance:null,playerVisible:false,presetId:"land-plains-trail",
      movementCostOverrides:{walk:2},expectedRevision:4}),/changed since/);
    assert.deepEqual(scene.value,original);
    const reset=await saveRoadSettings(scene,{roadId:"road",name:"Coastal Way",
      appearance:null,playerVisible:false,presetId:"land-plains-trail",
      movementCostOverrides:{},expectedRevision:5});
    assert.deepEqual(reset.roads[0].movementCostOverrides,{});
    assert.equal(scene.writes,2);
  }finally{restore();}
});
test("ordinary v10 Road Save never silently migrates or adds override data",async()=>{
  const {scene,restore}=setup();
  try{
    const saved=await saveRoadSettings(scene,{roadId:"road",name:"Coastal Way",
      appearance:null,playerVisible:false,presetId:"land-plains-trail",
      movementCostOverrides:{},expectedRevision:4});
    assert.equal(saved.schemaVersion,10);
    assert.equal(Object.hasOwn(saved.roads[0],"movementCostOverrides"),false);
  }finally{restore();}
});
test("non-GM Road override writes are forbidden",async()=>{
  const {scene,restore}=setup();
  try{
    globalThis.game.user.isGM=false;
    await assert.rejects(saveRoadSettings(scene,{roadId:"road",name:"Coastal Way",
      appearance:null,playerVisible:false,presetId:"land-plains-trail",
      movementCostOverrides:{walk:1.75},expectedRevision:4}),/Only a GM/);
    assert.equal(scene.writes,0);
  }finally{restore();}
});
