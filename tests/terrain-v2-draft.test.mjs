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
 first:"city",widthCells:.5,areaShape:"circle"};
const nativeGrid={getOffset:()=>({i:0,j:0}),getAdjacentOffsets:({i,j})=>
 [{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1}],
 getVertices:({i,j})=>[{x:i*100,y:j*100},{x:(i+1)*100,y:j*100},
   {x:(i+1)*100,y:(j+1)*100},{x:i*100,y:(j+1)*100}]};
const scene={origin:{x:15,y:25},grid:nativeGrid};
test("B3 v1 Circle remains legacy; new node and area choices are preview-only",()=>{
 assert.equal(terrainV2IsDraft(base),false);
 assert.equal(terrainV2DraftFlag(atlas(),base,100),null);
 assert.equal(terrainV2IsDraft({...base,areaShape:"square"}),true);
 assert.equal(terrainV2IsDraft({...base,anchorMode:"node"}),true);
});
test("B3 Circle, Square, Diamond, Grid cells and Linear all produce transient geometry",()=>{
 const cases=[["square","rectangle"],["diamond","polygon"],
  ["grid","grid"],["linear","polygon"]];
 for(const [choice,type] of cases){
  const selected={...base,areaShape:choice,gridRings:1,linearLengthCells:.5};
  const plan=terrainV2DraftPlan(atlas(),selected,100,scene);
  assert.equal(plan.terrainV2,true);
  assert.equal(plan.shapes[0].type,type);
  assert.match(plan.shapeSignature,/^[a-f0-9]{8}$/);
  assert.ok(terrainV2PreviewOutlines(plan,nativeGrid).length>0);
  assert.ok(plan.selectedFlag.schemaVersion===2);
 }
 const circle=terrainV2DraftPlan(atlas(),{...base,anchorMode:"node",
   v2Center:"b"},100,scene);
 assert.equal(circle.shapes[0].type,"ellipse");
 assert.deepEqual([circle.shapes[0].x,circle.shapes[0].y],[115,25]);
 assert.equal(terrainV2PreviewOutlines(circle,nativeGrid)[0].length,64);
});
test("B3 node Start/End choices preserve ordered path identity and highlighting",()=>{
 const selected={...base,kind:"corridor",anchorMode:"node",
  v2Start:"c",v2End:"a",highlightNodeId:"b"};
 const flag=terrainV2DraftFlag(atlas(),selected,100);
 assert.deepEqual(flag.nodeIds,["c","a"]);
 assert.deepEqual(flag.pathSegmentIds,["s2","s1"]);
 assert.deepEqual(flag.checkpointIds,[]);
 const plan=terrainV2DraftPlan(atlas(),selected,100,scene);
 assert.deepEqual(plan.highlightPoint,{x:115,y:25});
 assert.deepEqual(plan.points[0],{x:215,y:25});
 assert.deepEqual(plan.points.at(-1),{x:15,y:25});
 assert.equal(plan.shapes.filter(s=>s.type==="polygon").length,2);
 assert.equal(plan.selectedFlag.shapeSignature,plan.shapeSignature);
});
test("B3 preview refuses invalid node, branch, size and grid failures",()=>{
 assert.throws(()=>terrainV2DraftPlan(atlas(),
  {...base,kind:"corridor",anchorMode:"node",v2Start:"b",v2End:"b"},100,scene),/distinct/);
 assert.throws(()=>terrainV2DraftPlan(atlas(),
  {...base,areaShape:"square",v2WidthCells:Infinity},100,scene),/Terrain/);
 const branched=atlas();branched.nodes.push({id:"d",x:100,y:100});
 branched.segments.push({id:"s3",roadId:"road",from:"b",to:"d",via:[]});
 assert.throws(()=>terrainV2DraftPlan(branched,
  {...base,areaShape:"square"},100,scene),/branches/);
 assert.throws(()=>terrainV2DraftPlan(atlas(),
  {...base,areaShape:"grid",gridRings:1},100,{origin:scene.origin}),/grid adapter/);
});
test("B3 outlines match explicit pixel geometry for each supported shape",()=>{
 assert.deepEqual(terrainShapeOutlines({type:"rectangle",x:10,y:20,width:40,height:60})[0],
  [{x:10,y:20},{x:50,y:20},{x:50,y:80},{x:10,y:80}]);
 const diamond=terrainShapeOutlines({type:"polygon",points:[0,1,2,3,4,5]})[0];
 assert.deepEqual(diamond,[{x:0,y:1},{x:2,y:3},{x:4,y:5}]);
 const gridOutlines=terrainShapeOutlines({type:"grid",offsets:[{i:0,j:0},
  {i:1,j:0}]},nativeGrid);
 assert.deepEqual(gridOutlines[0][0],{x:0,y:0});
 assert.deepEqual(gridOutlines[1][0],{x:100,y:0});
});
