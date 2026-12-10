/** Handoff 28-3: pure, revision-bound candidate junctions. Never write a
 * Scene, Region, Journal or native Token from this module. B4 stays locked. */
import {applyRoadGeometryEdit,findRoadSnap} from "./road-model.js";
import {terrainApplyMapPick} from "./terrain-map-pick.js";
import {orderedTerrainRoadNodes,terrainSceneMeasurementGrid,
  terrainDisplaySizeFromCells} from "./generated-region-v2-model.js";

const LENGTH_TOLERANCE=0.001;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const length=points=>points.slice(1).reduce((sum,p,i)=>
  sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
function path(atlas,segment){
  const nodes=new Map(atlas.nodes.map(n=>[n.id,n]));
  return [nodes.get(segment.from),...(segment.via??[]),nodes.get(segment.to)];
}
function distanceToPath(point,line){
  return Math.min(...line.slice(1).map((end,i)=>{
    const start=line[i],dx=end.x-start.x,dy=end.y-start.y;
    const denominator=dx*dx+dy*dy;
    const t=denominator?Math.max(0,Math.min(1,
      ((point.x-start.x)*dx+(point.y-start.y)*dy)/denominator)):0;
    return Math.hypot(point.x-start.x-t*dx,point.y-start.y-t*dy);
  }));
}
function verifySplit(before,after,segmentId,newSegmentId){
  const original=before.segments.find(s=>s.id===segmentId),
    first=after.segments.find(s=>s.id===segmentId),
    second=after.segments.find(s=>s.id===newSegmentId);
  if(!original||!first||!second||first.to!==second.from||
     original.from!==first.from||original.to!==second.to)
    throw Error("Staged junction cannot preserve the original Road section.");
  const expected=path(before,original);
  const actual=[...path(after,first),...path(after,second).slice(1)];
  if(Math.abs(length(expected)-length(actual))>LENGTH_TOLERANCE||
     expected.some(p=>distanceToPath(p,actual)>LENGTH_TOLERANCE)||
     actual.some(p=>distanceToPath(p,expected)>LENGTH_TOLERANCE))
    throw Error("Staged junction would change the Road's path or length.");
  if(!same(before.checkpoints,after.checkpoints))
    throw Error("Staged junction unexpectedly changed Map Markers.");
}
/** Session-local stable IDs are never persisted or used to migrate v1 flags. */
export function terrainStageMapPick(selected,field,hit,atlas){
  const next=terrainApplyMapPick(selected,field,hit,atlas);
  const pending=(selected.pendingNodes??[]).filter(item=>item.field!==field);
  if(hit.kind==="edge"){
    const existing=new Set([
      ...(atlas.nodes??[]).map(n=>n.id),
      ...(atlas.segments??[]).map(s=>s.id),
      ...pending.flatMap(p=>[p.pendingId,p.pendingSegmentId])
    ]);
    let index=1;
    while(existing.has("atlas_pending_node_"+index)||
      existing.has("atlas_pending_segment_"+index))index++;
    if(index>1000)throw Error("Too many pending Terrain nodes.");
    const record={field,pendingId:"atlas_pending_node_"+index,
      pendingSegmentId:"atlas_pending_segment_"+index,
      roadId:hit.roadId,segmentId:hit.segmentId,
      edgeIndex:hit.edgeIndex,atVertex:hit.atVertex===true,
      x:hit.x,y:hit.y};
    pending.push(record);
    next.pendingBaseRevision=selected.pendingBaseRevision??atlas.revision;
    next.pendingNodes=pending;
    next.anchorMode="node";
    next[field==="from"?"v2Start":field==="to"?"v2End":"v2Center"]=record.pendingId;
    next.highlightNodeId=record.pendingId;
  }else{
    next.pendingNodes=pending;
    if(!pending.length)next.pendingBaseRevision=null;
    if(pending.length){
      next.ghostPoint={x:pending.at(-1).x,y:pending.at(-1).y};
      next.ghostTarget=pending.at(-1);
    }
  }
  return next;
}
export function terrainPendingJunctionPlan(atlas,pending,{
  expectedRevision=atlas.revision,protectedSegments=[]}={}){
  if(expectedRevision!==atlas.revision)
    throw Error("Roads changed since this Terrain node was picked. Reopen Terrain.");
  if(!Array.isArray(pending)||pending.length>20)
    throw Error("A Terrain draft supports at most 20 proposed nodes.");
  let working=atlas;
  const operations=[],protectedIds=new Set(protectedSegments);
  for(const item of pending){
    if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.y)||
       typeof item.roadId!=="string"||typeof item.field!=="string")
      throw Error("Pending Terrain node is invalid.");
    const exact={x:item.x,y:item.y};
    const snap=findRoadSnap(working,exact,.25,null,{
      segment:seg=>seg.roadId!==item.roadId
    });
    if(!snap||snap.kind!=="edge")
      throw Error("The picked Road interior is no longer eligible for a new junction.");
    if(protectedIds.has(snap.segmentId)||protectedIds.has(item.segmentId))
      throw Error("A generated Terrain protects this Road section from splitting.");
    const operation={kind:"create-junction",segmentId:snap.segmentId,
      edgeIndex:snap.edgeIndex,atVertex:snap.atVertex===true,
      x:snap.x,y:snap.y,newNodeId:item.pendingId,
      newSegmentId:item.pendingSegmentId};
    const next=applyRoadGeometryEdit(working,{roadId:item.roadId,operation});
    verifySplit(working,next,snap.segmentId,item.pendingSegmentId);
    operations.push({roadId:item.roadId,operation});
    working=next;
  }
  return {previewAtlas:working,expectedRevision,operations,
    writeOrder:["revision-checked Road graph","explicit native Terrain creation"],
    executionEnabled:false};
}
export function terrainPendingLabel(atlas,item,grid,settings,systemId){
  const road=atlas.roads.find(r=>r.id===item.roadId);
  let suffix="";
  try{
    const record=orderedTerrainRoadNodes(atlas,item.roadId).nodes
      .find(n=>n.id===item.pendingId);
    const native=terrainSceneMeasurementGrid({grid});
    if(record&&native.size&&native.distance){
      const shown=terrainDisplaySizeFromCells(record.distancePixels/native.size,
        native,settings,systemId);
      suffix=" ("+Number(shown.value.toFixed(2))+" "+shown.unit+" from start)";
    }
  }catch{/* Leave missing native measurement unstated. */}
  return "New point on "+String(road?.name??item.roadId)+suffix;
}

/** Resolve a pending node's image coordinates without a graph write. */
export function terrainLocateNode(atlas,nodeId,pending=[]){
 const saved=atlas.nodes?.find(node=>node.id===nodeId);
 if(saved)return {x:saved.x,y:saved.y};
 const staged=pending.find(item=>item.pendingId===nodeId);
 if(staged&&Number.isFinite(staged.x)&&Number.isFinite(staged.y))
   return {x:staged.x,y:staged.y};
 throw Error("The selected Road node no longer exists.");
}
