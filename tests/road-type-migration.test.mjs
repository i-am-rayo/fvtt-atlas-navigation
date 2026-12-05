import test from "node:test";
import assert from "node:assert/strict";
import {captureRoadTypeMigration,applyRoadTypeMigration,roadTypeMigrationBackupPayload}
 from "../scripts/road-type-migration.js";
import {planRoadTypeMigration} from "../scripts/road-type-migration-model.js";
import {legacyDefaultTravelPresets} from "../scripts/travel-preset-model.js";
const old=()=>legacyDefaultTravelPresets();
const makeWorld=()=>{
 let catalog=old(),wrote=[],atlas={schemaVersion:5,coordinateSpace:"image",
  revision:9,enabled:true,calibration:null,roads:[{id:"road",name:"Road",travelPresetId:"land-stone"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0}],
  segments:[{id:"segment",roadId:"road",from:"a",to:"b",via:[],bidirectional:true}],checkpoints:[]};
 const behaviors=[{id:"history",flag:{presetId:"land-stone",movementCosts:{walk:1.5}},
   getFlag:(_m,k)=>k==="nativeMovementCost"?behaviors[0].flag:null}];
 const region={id:"region",name:"Area",nativeColor:"#FF0055",shapes:[{x:1}],
  nativeLevels:{max:20},nativeBehaviors:behaviors,
  travelFlag:{schemaVersion:1,presetId:"land-stone"},
  canUserModify:()=>true,
  getFlag:(_m,k)=>k==="travelPreset"?region.travelFlag:null,
  async setFlag(_m,key,value){assert.equal(key,"travelPreset");region.travelFlag=value;wrote.push("region");}};
 region.behaviors={contents:behaviors};
 const scene={id:"s",name:"Scene",regions:{contents:[region],get:id=>id==="region"?region:null},
  canUserModify:()=>true,testUserPermission:()=>true,
  getFlag:(_m,key)=>key==="atlas"?atlas:null,
  async setFlag(_m,key,value){assert.equal(key,"atlas");atlas=value;wrote.push("scene");}};
 globalThis.game={user:{isGM:true},scenes:[scene],settings:{
  get:()=>catalog,async set(_m,k,v){assert.equal(k,"corridorTravelPresets");catalog=v;wrote.push("world");}
 }};
 return {scene,region,behaviors,get catalog(){return catalog;},get atlas(){return atlas;},writes:wrote};
};
test("GM-only inspection and backup never write World, Scene or native Region records",()=>{
 const env=makeWorld();
 const input=captureRoadTypeMigration();
 const plan=planRoadTypeMigration(input);
 assert.equal(plan.rows.find(x=>x.id==="land-stone").roads,1);
 assert.equal(plan.rows.find(x=>x.id==="land-stone").regions,1);
 assert.equal(plan.rows.find(x=>x.id==="land-stone").other,1);
 const backup=JSON.parse(roadTypeMigrationBackupPayload(plan));
 assert.deepEqual(backup.worldCatalog,old());
 assert.equal(backup.scenes[0].atlas.roads[0].travelPresetId,"land-stone");
 assert.equal(backup.scenes[0].regions[0].atlasTravelPresetFlag.presetId,"land-stone");
 assert.equal(env.writes.length,0);
 globalThis.game.user.isGM=false;
 assert.throws(()=>captureRoadTypeMigration(),/Only the GM/);
});
test("apply requires backup and only writes World catalogue, Scene Atlas and Atlas association",async()=>{
 const env=makeWorld(),native=JSON.stringify({
  shapes:env.region.shapes,color:env.region.nativeColor,
  levels:env.region.nativeLevels,behaviors:env.behaviors});
 const plan=planRoadTypeMigration(captureRoadTypeMigration());
 await assert.rejects(()=>applyRoadTypeMigration(plan),/backup/);
 assert.deepEqual(env.writes,[]);
 const done=await applyRoadTypeMigration(plan,{backupAcknowledged:true});
 assert.equal(done.sceneRoads,1);assert.equal(done.regionAssociations,1);
 assert.equal(env.atlas.roads[0].travelPresetId,"land-plains-paved-road");
 assert.equal(env.region.travelFlag.presetId,"land-plains-paved-road");
 assert.equal(done.remainingLegacyIds.includes("land-stone"),true,
  "immutable Behavior provenance means historical ID is retained");
 assert.equal(JSON.stringify({
  shapes:env.region.shapes,color:env.region.nativeColor,
  levels:env.region.nativeLevels,behaviors:env.behaviors}),native);
 assert.ok(env.writes.every(x=>["world","scene","region"].includes(x)));
 assert.deepEqual((await applyRoadTypeMigration(
  planRoadTypeMigration(captureRoadTypeMigration()),{backupAcknowledged:true})).sceneRoads,0);
});
test("stale Scene Atlas rejects preview before first World change",async()=>{
 const env=makeWorld(),plan=planRoadTypeMigration(captureRoadTypeMigration());
 env.atlas.revision++;
 await assert.rejects(()=>applyRoadTypeMigration(plan,{backupAcknowledged:true}),/changed since preview/);
 assert.deepEqual(env.writes,[]);
});

test("rerunning a completed migration with only immutable historical references writes nothing",async()=>{
 const env=makeWorld(),first=planRoadTypeMigration(captureRoadTypeMigration());
 await applyRoadTypeMigration(first,{backupAcknowledged:true});
 const before=env.writes.length;
 const again=planRoadTypeMigration(captureRoadTypeMigration());
 const report=await applyRoadTypeMigration(again,{backupAcknowledged:true});
 assert.equal(report.sceneRoads,0);
 assert.equal(report.regionAssociations,0);
 assert.equal(env.writes.length,before);
});
