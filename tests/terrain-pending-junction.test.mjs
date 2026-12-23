import assert from "node:assert/strict";
import test from "node:test";
import {createEmptyAtlas} from "../scripts/atlas-model.js";
import {addRoad} from "../scripts/road-model.js";
import {terrainCanvasPick} from "../scripts/terrain-map-pick.js";
import {terrainStageMapPick,terrainPendingJunctionPlan,terrainPendingLabel,terrainLocateNode}
 from "../scripts/terrain-pending-junction.js";
const build=()=>{let n=0;return addRoad(createEmptyAtlas(),{name:"River Road",
 points:[{x:0,y:0},{x:100,y:0},{x:200,y:0}],idFactory:()=>"id"+ ++n});};
test("H28-3 proposed split preserves Road geometry, length and Map Markers without writes",()=>{
 const atlas=build(),original=structuredClone(atlas),owner=atlas.roads[0].id;
 const selected={roadId:owner,anchorMode:"node",kind:"corridor",
   v2Start:atlas.segments[0].from,v2End:atlas.segments[0].to};
 const hit=terrainCanvasPick(atlas,{x:45,y:0});
 assert.equal(hit.kind,"edge");
 const next=terrainStageMapPick(selected,"to",hit,atlas);
 assert.equal(next.pendingNodes.length,1);
 assert.match(next.pendingNodes[0].pendingId,/atlas_pending_node/);
 assert.equal(next.v2End,next.pendingNodes[0].pendingId);
 const proposed=terrainPendingJunctionPlan(atlas,next.pendingNodes,
   {expectedRevision:atlas.revision});
 assert.equal(proposed.executionEnabled,true);
 assert.deepEqual(proposed.writeOrder,
   ["revision-checked Road graph","explicit native Terrain creation"]);
 assert.equal(proposed.operations[0].operation.kind,"create-junction");
 assert.equal(proposed.previewAtlas.nodes.length,atlas.nodes.length+1);
 assert.equal(proposed.previewAtlas.segments.length,atlas.segments.length+1);
 assert.deepEqual(atlas,original,"no graph flag has changed");
 assert.deepEqual(proposed.previewAtlas.checkpoints,atlas.checkpoints);
 const label=terrainPendingLabel(proposed.previewAtlas,next.pendingNodes[0],
   {size:100,distance:10,units:"km"});
 assert.match(label,/New point on River Road/);
 assert.match(label,/km from start/);
});
test("H28-3 stale revision and protected sections fail closed",()=>{
 const atlas=build(),hit=terrainCanvasPick(atlas,{x:55,y:0});
 const draft=terrainStageMapPick({kind:"checkpoint",roadId:atlas.roads[0].id,
   anchorMode:"node",v2Center:atlas.segments[0].from},"center",hit,atlas);
 assert.throws(()=>terrainPendingJunctionPlan(atlas,draft.pendingNodes,
   {expectedRevision:atlas.revision+1}),/Roads changed/);
 assert.equal(terrainPendingJunctionPlan(atlas,draft.pendingNodes,
   {protectedSegments:[hit.segmentId]}).executionEnabled,true,
   "Terrain dependency cannot block transient lossless splits");
 assert.equal(atlas.nodes.some(n=>n.id===draft.v2Center),false);
 const cancelled=terrainStageMapPick(draft,"center",
   terrainCanvasPick(atlas,{x:0,y:0}),atlas);
 assert.deepEqual(cancelled.pendingNodes,[]);
 assert.equal(cancelled.pendingBaseRevision,null);
});

test("H31 Locate resolves pending node not present in saved graph",()=>{
 const atlas=build(),hit=terrainCanvasPick(atlas,{x:45,y:0});
 const selected=terrainStageMapPick({roadId:atlas.roads[0].id,
   kind:"corridor",v2Start:atlas.segments[0].from},"to",hit,atlas);
 const pending=selected.pendingNodes[0];
 assert.equal(atlas.nodes.some(n=>n.id===pending.pendingId),false);
 assert.deepEqual(terrainLocateNode(atlas,pending.pendingId,selected.pendingNodes),
   {x:45,y:0});
 assert.deepEqual(terrainLocateNode(atlas,atlas.segments[0].from,selected.pendingNodes),
   {x:0,y:0});
 assert.throws(()=>terrainLocateNode(atlas,"missing",selected.pendingNodes),
   /no longer exists/);
 assert.equal(atlas.nodes.some(n=>n.id===pending.pendingId),false);
});

test("B4c two original-edge selections preserve exact segment provenance and ordered path",()=>{
 const atlas=build(),segment=atlas.segments[0],owner=atlas.roads[0].id;
 const initial={roadId:owner,kind:"corridor",v2Start:segment.from,v2End:segment.to};
 const first=terrainStageMapPick(initial,"from",terrainCanvasPick(atlas,{x:25,y:0}),atlas);
 const second=terrainStageMapPick(first,"to",terrainCanvasPick(atlas,{x:75,y:0}),atlas);
 const plan=terrainPendingJunctionPlan(atlas,second.pendingNodes,{expectedRevision:atlas.revision});
 assert.deepEqual(plan.operations.map(item=>item.operation.x),[75,25]);
 assert.deepEqual(plan.operations.map(item=>item.operation.segmentId),[segment.id,segment.id]);
 const before=atlas.segments.map(s=>s.id);
 assert.equal(plan.previewAtlas.segments.length,before.length+2);
 assert.throws(()=>terrainPendingJunctionPlan(atlas,[
   {...second.pendingNodes[0],edgeIndex:1},second.pendingNodes[1]
 ]),/no longer eligible/);
 assert.throws(()=>terrainPendingJunctionPlan(atlas,[
   {...second.pendingNodes[0],segmentId:"missing"},second.pendingNodes[1]
 ]),/section no longer exists/);
});
