import {losslessTerrainRoadSplit} from "../scripts/terrain-lossless-split.js";
import {applyRoadGeometryEdit} from "../scripts/road-model.js";
import {readGeneratedTerrainEvidence} from "../scripts/generated-region-v2-model.js";
import test from "node:test";
import assert from "node:assert/strict";
import {assertTerrainGraphDependencies,changedTerrainGraphRoadIds}
  from "../scripts/terrain-graph-dependencies.js";
import {saveReshapedRoad,saveRemovedRoad,saveRenamedRoad,savePointEdits,
  saveRemovedCheckpoint} from "../scripts/road-storage.js";
const clone=x=>structuredClone(x);
function atlas(){
 return {schemaVersion:4,coordinateSpace:"image",revision:4,enabled:true,calibration:null,
  roads:[{id:"r",name:"North Road"},{id:"other",name:"South Road"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0},
    {id:"d",x:0,y:300},{id:"e",x:100,y:300}],
  segments:[{id:"s1",roadId:"r",from:"a",to:"b",via:[],bidirectional:true},
    {id:"s2",roadId:"r",from:"b",to:"c",via:[],bidirectional:true},
    {id:"ss",roadId:"other",from:"d",to:"e",via:[],bidirectional:true}],
  checkpoints:[{id:"gate",roadId:"r",nodeId:"a",name:"Gate",elevationMeters:0},
    {id:"exit",roadId:"r",nodeId:"c",name:"Exit",elevationMeters:0}]};
}
const v1={schemaVersion:1,kind:"corridor",roadId:"r",
 checkpointIds:["exit","gate"],widthCells:.5,gridSize:100,shapeSignature:"0123abcd"};
const v2={schemaVersion:2,kind:"corridor",roadId:"r",
 checkpointIds:[],nodeIds:["a","c"],pathSegmentIds:["s1","s2"],
 widthCells:.5,gridSize:100,shapeSignature:"0123abcd",
 areaShape:null,rotationDeg:null,gridRings:null,lengthEachWayCells:null};
function setup(metadata=v1){
 const original=atlas();let stored=clone(original),writes=0,regionWrites=0;
 const color={toString:()=>"#ffbb88",valueOf:()=>16759688};
 const region={id:"terrain",name:"Protected Terrain",color,shapes:[],
  behaviors:new Map([["b",{id:"b",type:"modifyMovementCost"}]]),
  getFlag:(ns,key)=>ns==="fvtt-atlas-navigation"&&key==="generatedRegion"?metadata:null,
  update:()=>{regionWrites++;throw Error("Native Region must not be changed");}};
 const scene={id:"scene",regions:new Map([["terrain",region]]),
  canUserModify:()=>true,
  getFlag:(ns,key)=>ns==="fvtt-atlas-navigation"&&key==="atlas"?stored:null,
  async setFlag(ns,key,value){stored=value;writes++;}};
 return {original,scene,region,get writes(){return writes;},
  get regionWrites(){return regionWrites;},get stored(){return stored;}};
}
test("B2 graph diff detects topology, node moves, marker changes but not Road names",()=>{
 const before=atlas();const after=clone(before);after.roads[0].name="Renamed";
 assert.equal(changedTerrainGraphRoadIds(before,after).size,0);
 after.segments[0].via=[{x:50,y:5}];
 assert.deepEqual([...changedTerrainGraphRoadIds(before,after)],["r"]);
 const marker=clone(before);marker.checkpoints[0].nodeId="b";
 assert.ok(changedTerrainGraphRoadIds(before,marker).has("r"));
 const moved=clone(before);moved.nodes[1].x+=10;
 assert.ok(changedTerrainGraphRoadIds(before,moved).has("r"));
});
test("B2 v1 and v2 Terrain guard refuses destructive graph edits without native writes",()=>{
 for(const flag of [v1,v2]){
  const s=setup(flag);
  const changed=clone(s.original);changed.segments[0].via=[{x:50,y:30}];
  assert.throws(()=>assertTerrainGraphDependencies(s.scene,s.original,changed),
    /Protected Terrain.*(path|node|segment|anchors)/);
  assert.equal(s.writes,0);assert.equal(s.regionWrites,0);
  assert.deepEqual(s.stored,s.original);
  const moved=clone(s.original);moved.nodes[0].x+=5;
  assert.throws(()=>assertTerrainGraphDependencies(s.scene,s.original,moved),/Terrain/);
  const deleted=clone(s.original);deleted.roads.shift();
  deleted.segments=deleted.segments.filter(seg=>seg.roadId!=="r");
  assert.throws(()=>assertTerrainGraphDependencies(s.scene,s.original,deleted),/Terrain/);
 }
});
test("B2 malformed Region provenance blocks destructive changes but not view/names",()=>{
 const s=setup({...v1,unsupported:true});
 const changed=clone(s.original);changed.segments[0].via=[{x:40,y:15}];
 assert.throws(()=>assertTerrainGraphDependencies(s.scene,s.original,changed),/Terrain/);
 const renamed=clone(s.original);renamed.roads[0].name="New name";
 assert.doesNotThrow(()=>assertTerrainGraphDependencies(s.scene,s.original,renamed));
});
test("B2 unrelated Road topology may still be edited",()=>{
 const s=setup(v1);const changed=clone(s.original);
 changed.segments[2].via=[{x:50,y:320}];
 assert.doesNotThrow(()=>assertTerrainGraphDependencies(s.scene,s.original,changed));
});
test("B2 all Road storage writes preflight Region dependencies, with revision unchanged on refusal",async()=>{
 const previous=globalThis.game;globalThis.game={user:{isGM:true},settings:{get:()=>null}};
 try{
  const s=setup(v1);
  await assert.rejects(saveReshapedRoad(s.scene,{segmentId:"s1",
    via:[{x:50,y:40}],expectedRevision:4}),/Terrain/);
  await assert.rejects(saveRemovedRoad(s.scene,{roadId:"r",
    expectedRevision:4,removeCheckpoints:true}),/Terrain/);
  await assert.rejects(savePointEdits(s.scene,{roadId:"r",expectedRevision:4,
    operations:[{kind:"move-node",nodeId:"b",x:110,y:15}]}),/Terrain/);
  await assert.rejects(saveRemovedCheckpoint(s.scene,{
    checkpointId:"gate",expectedRevision:4}),/Terrain/);
  assert.equal(s.writes,0);assert.equal(s.regionWrites,0);
  assert.equal(s.stored.revision,4);
  await saveRenamedRoad(s.scene,{roadId:"r",name:"Renamed Road",
    expectedRevision:4});
  assert.equal(s.writes,1);
  assert.equal(s.stored.roads[0].name,"Renamed Road");
 }finally{globalThis.game=previous;}
});
test("B2 collection and Color objects stay untouched by pure dependency reads",()=>{
 const s=setup(v2);const color=s.region.color,shape=s.region.shapes,behaviors=s.region.behaviors;
 const changed=clone(s.original);changed.segments[0].via=[{x:50,y:20}];
 assert.throws(()=>assertTerrainGraphDependencies(s.scene,s.original,changed),/Terrain/);
 assert.equal(s.region.color,color);
 assert.equal(s.region.shapes,shape);
 assert.equal(s.region.behaviors,behaviors);
});


test("H28-4 v2 owner Region protects covered segment on another Road",()=>{
 const a=atlas();a.nodes.push({id:"f",x:300,y:0});
 a.segments.push({id:"cross",roadId:"other",from:"c",to:"f",via:[],bidirectional:true});
 const flag={...v2,nodeIds:["a","f"],pathSegmentIds:["s1","s2","cross"]};
 const scene=setup(flag).scene,copy=clone(a);
 const changed=clone(a);changed.segments.find(s=>s.id==="cross").via=[{x:250,y:10}];
 assert.throws(()=>assertTerrainGraphDependencies(scene,a,changed),/Terrain/);
 const changedNode=clone(a);changedNode.nodes.find(n=>n.id==="f").x+=10;
 assert.throws(()=>assertTerrainGraphDependencies(scene,a,changedNode),/Terrain/);
 const other=clone(a);other.segments.find(s=>s.id==="ss").via=[{x:50,y:300}];
 assert.doesNotThrow(()=>assertTerrainGraphDependencies(scene,a,other));
 assert.deepEqual(a,copy);
});

test("H29 lossless create-junction proof retains the original Road polyline",()=>{
 const original=atlas(),snapshot=clone(original);
 const after=applyRoadGeometryEdit(original,{roadId:"r",operation:{
  kind:"create-junction",segmentId:"s1",edgeIndex:0,x:50,y:0,
  newNodeId:"junction_1",newSegmentId:"split_1"
 }});
 assert.deepEqual(losslessTerrainRoadSplit(original,after),{
  priorSegmentId:"s1",continuationId:"split_1",nodeId:"junction_1",roadId:"r"
 });
 const changed=clone(after);changed.nodes.find(n=>n.id==="junction_1").y=5;
 assert.equal(losslessTerrainRoadSplit(original,changed),null);
 assert.deepEqual(original,snapshot,"no read writes");
});

test("H29 covered Road split is allowed, provenance resolves both pieces without writes",()=>{
 for(const flag of [v1,v2]){
  const ss=setup(flag),before=ss.original;
  const after=applyRoadGeometryEdit(before,{roadId:"r",operation:{
   kind:"create-junction",segmentId:"s1",edgeIndex:0,x:50,y:0,
   newNodeId:"junction_1",newSegmentId:"split_1"
  }});
  assert.doesNotThrow(()=>assertTerrainGraphDependencies(ss.scene,before,after),
    "a lossless pass-through must not block native Region coverage");
  const resolved=readGeneratedTerrainEvidence(flag,after);
  assert.equal(resolved.invalid,false);
  assert.equal(resolved.stale,false);
  assert.deepEqual(resolved.pathSegmentIds,flag.schemaVersion===2?
    ["s1","split_1","s2"]:["s2","split_1","s1"]);
  assert.equal(ss.writes,0);assert.equal(ss.regionWrites,0);
  assert.equal(ss.stored.revision,4);
  assert.deepEqual(flag.schemaVersion===2?flag.pathSegmentIds:flag.checkpointIds,
    flag.schemaVersion===2?["s1","s2"]:["exit","gate"],
    "saved metadata remains untouched");
  const reshaped=clone(after);reshaped.nodes.find(n=>n.id==="junction_1").y=10;
  assert.throws(()=>assertTerrainGraphDependencies(ss.scene,before,reshaped),
    /Terrain.*Road.*segment|Terrain.*Road.*path/);
 }
});
test("H29 moving, deleting, reshaping protected graph yields actionable Road-specific error",()=>{
 const ss=setup(v2),base=ss.original;
 for(const changed of [
  (()=>{const x=clone(base);x.nodes.find(n=>n.id==="a").x=4;return x;})(),
  (()=>{const x=clone(base);x.segments[0].via=[{x:50,y:4}];return x;})(),
  (()=>{const x=clone(base);x.roads=x.roads.filter(r=>r.id!=="r");
    x.segments=x.segments.filter(s=>s.roadId!=="r");return x;})()
 ]){
  assert.throws(()=>assertTerrainGraphDependencies(ss.scene,base,changed),
    error=>/Protected Terrain/.test(error.message)&&/Road "North Road"/.test(error.message)&&
      /no Road or native Region was changed/.test(error.message));
 }
 assert.equal(ss.writes,0);assert.equal(ss.regionWrites,0);
});
