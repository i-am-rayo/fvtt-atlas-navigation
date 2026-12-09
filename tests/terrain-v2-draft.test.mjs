import test from "node:test";
import assert from "node:assert/strict";
import {terrainV2IsDraft,terrainV2DraftFlag,terrainV2DraftPlan}
  from "../scripts/terrain-v2-draft.js";
import {terrainShapeOutlines,terrainV2PreviewOutlines}
  from "../scripts/terrain-v2-preview-geometry.js";
function atlas(){
 return {roads:[{id:"road",name:"King's Road"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0}],
  segments:[{id:"s1",roadId:"road",from:"a",to:"b",via:[]},
    {id:"s2",roadId:"road",from:"b",to:"c",via:[]}],
  checkpoints:[{id:"city",nodeId:"b",roadId:"road",name:"City"}]};
}
const base={roadId:"road",kind:"checkpoint",anchorMode:"marker",
 first:"city",widthCells:.5,areaShape:"grid"};
const nativeGrid={getOffset:()=>({i:0,j:0}),getAdjacentOffsets:({i,j})=>
 [{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1}],
 getVertices:({i,j})=>[{x:i*100,y:j*100},{x:(i+1)*100,y:j*100},
   {x:(i+1)*100,y:(j+1)*100},{x:i*100,y:(j+1)*100}]};
const scene={origin:{x:15,y:25},grid:nativeGrid};
test("H27 existing v1 edit is not a new v2 draft",()=>{
 assert.equal(terrainV2IsDraft({...base,legacyEdit:true}),false);
 assert.equal(terrainV2DraftFlag(atlas(),{...base,legacyEdit:true},100),null);
 assert.equal(terrainV2IsDraft(base),true);
});
test("H27 Grid cells rings and Linear fractional distances produce only transient plans",()=>{
 for(const [shape,kind] of [["grid","grid"],["linear","polygon"]]){
  const selected={...base,areaShape:shape,gridRings:1,
    v2WidthCells:.1,linearLengthCells:1};
  const plan=terrainV2DraftPlan(atlas(),selected,100,scene);
  assert.equal(plan.terrainV2,true);
  assert.equal(plan.selectedFlag.widthCells,shape==="grid"?null:.5);
  assert.equal(plan.shapes[0].type,kind);
  assert.ok(terrainV2PreviewOutlines(plan,nativeGrid).length>0);
  assert.match(plan.shapeSignature,/^[a-f0-9]{8}$/);
 }
 const linear=terrainV2DraftFlag(atlas(),
  {...base,areaShape:"linear",v2WidthCells:.1,linearLengthCells:.1},100);
 assert.equal(linear.lengthEachWayCells,.05,"1/10 cell total length stays unsnapped");
 const zero=terrainV2DraftPlan(atlas(),{...base,gridRings:0},100,scene);
 assert.equal(zero.shapes[0].offsets.length,1);
 const one=terrainV2DraftPlan(atlas(),{...base,gridRings:1},100,scene);
 assert.equal(one.shapes[0].offsets.length,5);
 const three=terrainV2DraftPlan(atlas(),{...base,gridRings:3},100,scene);
 assert.equal(three.shapes[0].offsets.length,25);
});
test("H27 node corridor and Map Marker corridor use the same shortest Road path",()=>{
 for(const selected of [
   {...base,kind:"corridor",anchorMode:"node",v2Start:"c",v2End:"a"},
   {...base,kind:"corridor",anchorMode:"marker",first:"city",last:"city"}
 ]){
   if(selected.anchorMode==="marker"){
     assert.throws(()=>terrainV2DraftFlag(atlas(),selected,100),/distinct/);
     continue;
   }
   const flag=terrainV2DraftFlag(atlas(),selected,100);
   assert.deepEqual(flag.nodeIds,["c","a"]);
   assert.deepEqual(flag.pathSegmentIds,["s2","s1"]);
   const plan=terrainV2DraftPlan(atlas(),selected,100,scene);
   assert.deepEqual(plan.points[0],{x:215,y:25});
   assert.deepEqual(plan.points.at(-1),{x:15,y:25});
 }
});
test("H27 Grid cells do not require a Road; Linear does",()=>{
 const a=atlas();
 const selected={...base,roadId:null};
 assert.equal(terrainV2DraftFlag(a,selected,100).roadId,null);
 assert.equal(terrainV2DraftPlan(a,selected,100,scene).shapes[0].type,"grid");
 assert.throws(()=>terrainV2DraftFlag(a,{...selected,areaShape:"linear"},100),
  /Linear needs/);
 const branched=atlas();branched.nodes.push({id:"d",x:100,y:100});
 branched.segments.push({id:"s3",roadId:"road",from:"b",to:"d",via:[]});
 const path=terrainV2DraftFlag(branched,{
  ...base,kind:"corridor",anchorMode:"node",v2Start:"a",v2End:"d"},100);
 assert.deepEqual(path.pathSegmentIds,["s1","s3"]);
 assert.throws(()=>terrainV2DraftPlan(a,{...base,gridRings:1},100,
   {origin:scene.origin}),/grid adapter/);
});
test("H27 native grid outlines follow the adapter vertices",()=>{
 const outlines=terrainShapeOutlines({type:"grid",offsets:[{i:0,j:0},{i:1,j:0}]},nativeGrid);
 assert.equal(outlines.length,2);
 assert.deepEqual(outlines[0][0],{x:0,y:0});
 assert.deepEqual(outlines[1][0],{x:100,y:0});
});


test("H28-4 v2 draft traverses a shared node on two Roads, without Scene writes",()=>{
 const a=atlas();a.roads.push({id:"other",name:"Eastern Route"});
 a.nodes.push({id:"d",x:300,y:0});
 a.segments.push({id:"cross",roadId:"other",from:"c",to:"d",via:[]});
 const before=structuredClone(a),selected={...base,kind:"corridor",anchorMode:"node",
   v2Start:"a",v2End:"d"};
 const flag=terrainV2DraftFlag(a,selected,100);
 assert.equal(flag.roadId,"road");
 assert.deepEqual(flag.pathSegmentIds,["s1","s2","cross"]);
 const plan=terrainV2DraftPlan(a,selected,100,scene);
 assert.deepEqual(plan.coveredRoadIds,["road","other"]);
 assert.equal(plan.terrainV2,true);
 assert.deepEqual(a,before);
});

test("H29 fixed width cannot be overridden by stale new-Terrain draft values",()=>{
 const a=atlas();for(const selected of [
  {...base,kind:"corridor",anchorMode:"node",v2Start:"a",v2End:"c",v2WidthCells:2},
  {...base,areaShape:"linear",v2WidthCells:.1,linearLengthCells:1}]){
  const flag=terrainV2DraftFlag(a,selected,100);
  assert.equal(flag.widthCells,.5);
  assert.equal(terrainV2DraftPlan(a,selected,100,scene).selectedFlag.widthCells,.5);
 }
});
