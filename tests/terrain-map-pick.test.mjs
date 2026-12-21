import {resolveCheckpointAppearance,checkpointMarkerPosition} from "../scripts/checkpoint-appearance.js";
import test from "node:test";
import assert from "node:assert/strict";
import {createEmptyAtlas} from "../scripts/atlas-model.js";
import {addRoad} from "../scripts/road-model.js";
import {terrainCanvasPick,terrainCanvasMarkerPick,terrainPickSnapDistance,terrainApplyMapPick,terrainPointerDoublePress}
  from "../scripts/terrain-map-pick.js";
function network(){
 let n=0;const make=()=>"id"+(++n);
 let atlas=addRoad(createEmptyAtlas(),{name:"Main Road",
   points:[{x:0,y:0},{x:100,y:0}],idFactory:make});
 atlas=addRoad(atlas,{name:"Side Road",points:[
   {x:100,y:0},{x:100,y:100}],idFactory:make});
 return atlas;
}
test("H28 canvas snap scales to zoom at two levels and retains native IDs",()=>{
 const a=network(),before=structuredClone(a),origin={x:20,y:30};
 assert.equal(terrainPickSnapDistance(1),14);
 assert.equal(terrainPickSnapDistance(2),7);
 assert.equal(terrainCanvasPick(a,{x:37,y:46},{origin,zoom:1}),null);
 const near=terrainCanvasPick(a,{x:20,y:38},{origin,zoom:1});
 const boundary=terrainCanvasPick(a,{x:20,y:43},{origin,zoom:1});
 assert.equal(boundary.kind,"node","Road editor 14 px node target remains selectable");
 assert.equal(near.kind,"node");assert.equal(near.roadIds.length,1);
 assert.equal(terrainCanvasPick(a,{x:20,y:38},{origin,zoom:2}),null);
 const exact=terrainCanvasPick(a,{x:120,y:30},{origin,zoom:2});
 assert.equal(exact.kind,"node");
 assert.equal(exact.roadIds.length,2,"shared junction belongs to both Roads");
 const road=terrainCanvasPick(a,{x:120,y:80},{origin,zoom:2});
 assert.equal(road.kind,"edge");
 assert.equal(road.roadIds.length,1);
 assert.deepEqual(road.point,{x:100,y:50});
 assert.deepEqual(a,before);
});
test("H28 pick uses existing node identity or keeps ghost in memory only",()=>{
 const a=network(),selected={roadId:a.roads[0].id,kind:"corridor",
   anchorMode:"node",v2Start:a.segments[0].from};
 const target=terrainCanvasPick(a,{x:100,y:0});
 const picked=terrainApplyMapPick(selected,"to",target,a);
 assert.equal(picked.v2End,target.nodeId);
 assert.equal(picked.highlightNodeId,target.nodeId);
 assert.deepEqual(selected,{roadId:a.roads[0].id,kind:"corridor",
   anchorMode:"node",v2Start:a.segments[0].from});
 const ghost=terrainCanvasPick(a,{x:100,y:50});
 const pending=terrainApplyMapPick(picked,"to",ghost,a);
 assert.deepEqual(pending.ghostPoint,{x:100,y:50});
 assert.equal(pending.ghostTarget.roadId,a.roads[1].id);
 assert.equal(pending.v2End,picked.v2End,"edge pick does not mutate persisted node");
 assert.ok(!a.nodes.some(n=>n.x===100&&n.y===50));
 assert.equal(terrainCanvasPick(a,{x:400,y:400}),null);
});

test("H30 marker canvas hit test accepts independent Map Markers and rejects bare nodes",()=>{
 const a=network(),orphan={id:"isolated",x:300,y:300};
 a.nodes.push(orphan);
 a.checkpoints=[{id:"village",nodeId:"isolated",name:"Village"}];
 const before=structuredClone(a);
 assert.deepEqual(terrainCanvasMarkerPick(a,{x:305,y:300}),{
   kind:"marker",markerId:"village",nodeId:"isolated",x:300,y:300});
 assert.equal(terrainCanvasMarkerPick(a,{x:100,y:0}),null);
 assert.equal(terrainCanvasMarkerPick(a,{x:308,y:300},{zoom:2}),null);
 assert.deepEqual(a,before);
});

test("H30 choosing a Map Marker node for Along road keeps node identity",()=>{
 const a=network();
 const chosenNode=a.segments[0].to;
 const marker={id:"harbor",roadId:a.roads[0].id,nodeId:chosenNode,name:"Harbor"};
 const hit=terrainCanvasPick(a,{x:100,y:0});
 const draft=terrainApplyMapPick({roadId:a.roads[0].id,
   kind:"corridor",anchorMode:"marker",v2Start:a.segments[0].from},
   "to",hit,{...a,checkpoints:[marker]});
 assert.equal(draft.v2End,chosenNode);
 assert.equal(draft.anchorMode,"node");
 assert.equal(draft.last,undefined,"marker identity is not substituted for a corridor endpoint");
});
test("H30 clicking near a rendered bend selects it as an unsaved vertex",()=>{
 const a=network();a.segments[0].via=[{x:50,y:10}];
 const near=terrainCanvasPick(a,{x:54,y:13});
 assert.equal(near.kind,"edge");
 assert.equal(near.atVertex,true);
 assert.deepEqual(near.point,{x:50,y:10});
 const outsideHover=terrainCanvasPick(a,{x:54,y:13},{zoom:2});
 assert.notEqual(outsideHover?.atVertex,true,
   "bend hover/select radius remains fixed in screen pixels");
});

test("H32 bend wins over endpoint magnetic snap within visual 6px at two zooms",()=>{
 const a=network(),s=a.segments[0];s.via=[{x:8,y:0}];
 for(const zoom of [1,2]){
   const picked=terrainCanvasPick(a,{x:8,y:0},{zoom});
   assert.deepEqual([picked?.kind,picked?.atVertex,picked?.edgeIndex],
     ["edge",true,1]);
   assert.equal(picked.x,8);
 }
 const near=terrainCanvasPick(a,{x:13,y:0},{zoom:1});
 assert.equal(near.atVertex,true);
 const far=terrainCanvasPick(a,{x:13,y:0},{zoom:2});
 assert.notEqual(far?.atVertex,true);
});
test("H32 a double pointer-down can stage a pending node without native dblclick",()=>{
 let previous=null;
 const press=(x,y,t)=>terrainPointerDoublePress(previous,
   {clientX:x,clientY:y,timeStamp:t});
 let state=press(50,0,100);previous=state.previous;
 assert.equal(state.double,false);
 state=press(53,2,310);
 assert.equal(state.double,true);
 previous=state.previous;
 state=press(50,0,900);previous=state.previous;
 assert.equal(state.double,false);
 state=press(58,0,1000);
 assert.equal(state.double,false,"more than 6 screen pixels is a new click");
 assert.equal(terrainPickSnapDistance(1),14);
 assert.equal(terrainPickSnapDistance(2),7);
});

test("H32 marker glyph hit uses the actual offset visual icon center",()=>{
 const a=network(),node={id:"icon-anchor",x:300,y:300};
 a.nodes.push(node);
 a.checkpoints=[{id:"city",nodeId:node.id,name:"Visible City",
   appearance:{type:"fa",icon:"location-dot",image:"",size:24,
     color:"#9c7bf0",borderColor:"#000000",borderEnabled:true,
     labelMode:"off",showRoadName:false,textColor:"#ffffff",labelFontSize:16}}];
 const origin={x:20,y:30},before=structuredClone(a);
 for(const zoom of [1,2]){
   const appearance=resolveCheckpointAppearance(a.checkpoints[0].appearance);
   const visual=checkpointMarkerPosition(node,appearance,zoom);
   const point={x:visual.x+origin.x,y:visual.y+origin.y};
   const hit=terrainCanvasMarkerPick(a,point,{origin,zoom});
   assert.equal(hit?.markerId,"city","visual glyph center must be selectable");
 }
 assert.equal(terrainCanvasMarkerPick(a,{x:500,y:500}),null);
 assert.deepEqual(a,before,"map picker never writes or changes marker appearance");
});
