/** Handoff 28-3: pure, revision-bound candidate junctions. Never write a
 * Scene, Region, Journal or native Token from this module. */
import {applyRoadGeometryEdit} from "./road-model.js";
import {losslessTerrainRoadSplit} from "./terrain-lossless-split.js";
import {terrainApplyMapPick} from "./terrain-map-pick.js";
import {orderedTerrainRoadNodes,terrainSceneMeasurementGrid,
  terrainDisplaySizeFromCells} from "./generated-region-v2-model.js";

const TOLERANCE=0.001;
const identity=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(id);

/** Use the exact originally picked segment and polyline edge, never a later
 * nearest-section search (which could pick the wrong side of a crossing). */
function pickedPosition(atlas,item){
  const segment=atlas.segments.find(seg=>seg.id===item.segmentId&&seg.roadId===item.roadId);
  if(!segment)throw Error("The picked Road section no longer exists.");
  const nodes=new Map(atlas.nodes.map(n=>[n.id,n]));
  const path=[nodes.get(segment.from),...(segment.via??[]),nodes.get(segment.to)];
  const i=item.edgeIndex;
  if(!Number.isSafeInteger(i)||i<0||i>=path.length-1||item.atVertex&&i===0)
    throw Error("The picked Road edge is no longer eligible for a new junction.");
  const a=path[i],b=path[i+1];
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  const t=item.atVertex?0:((item.x-a.x)*dx+(item.y-a.y)*dy)/(length*length);
  if(!Number.isFinite(t)||t<0||t>1||
     Math.hypot(item.x-a.x-dx*t,item.y-a.y-dy*t)>TOLERANCE||
     !item.atVertex&&(t*length<1||(1-t)*length<1))
    throw Error("The picked Road interior is no longer eligible for a new junction.");
  return i+t;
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
  expectedRevision=atlas.revision}={}){
  if(expectedRevision!==atlas.revision)
    throw Error("Roads changed since this Terrain node was picked. Reopen Terrain.");
  if(!Array.isArray(pending)||pending.length>20)
    throw Error("A Terrain draft supports at most 20 proposed nodes.");
  const fields=new Set(),ids=new Set([
    ...atlas.nodes.map(n=>n.id),...atlas.segments.map(s=>s.id)
  ]);
  const ordered=pending.map(item=>{
    if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.y)||
       !identity(item.roadId)||!["from","to","center"].includes(item.field)||
       fields.has(item.field)||!identity(item.pendingId)||!identity(item.pendingSegmentId)||
       ids.has(item.pendingId)||ids.has(item.pendingSegmentId)||item.pendingId===item.pendingSegmentId)
      throw Error("Pending Terrain node is invalid or duplicated.");
    fields.add(item.field);ids.add(item.pendingId);ids.add(item.pendingSegmentId);
    return {item,position:pickedPosition(atlas,item)};
  }).sort((a,b)=>a.item.segmentId.localeCompare(b.item.segmentId)||b.position-a.position);
  let working=atlas;
  const operations=[];
  // Split later positions first. Every earlier edge retains its original ID
  // and index on the prefix, including two picks on the same original edge.
  for(const {item} of ordered){
    const operation={kind:"create-junction",segmentId:item.segmentId,
      edgeIndex:item.edgeIndex,atVertex:item.atVertex===true,
      x:item.x,y:item.y,newNodeId:item.pendingId,newSegmentId:item.pendingSegmentId};
    const next=applyRoadGeometryEdit(working,{roadId:item.roadId,operation});
    if(!losslessTerrainRoadSplit(working,next))
      throw Error("Staged junction would change the Road's path or length.");
    operations.push({roadId:item.roadId,operation});
    working=next;
  }
  return {previewAtlas:working,expectedRevision,operations,
    writeOrder:["revision-checked Road graph","explicit native Terrain creation"],
    executionEnabled:true};
}

/** Permanent graph IDs are allocated only after explicit Save, never from the
 * transient picker namespace. Rebuild the identical operation sequence. */
export function terrainCommittedJunctionPlan(atlas,pending,{expectedRevision,idFactory}){
  const ids=new Set([...atlas.nodes.map(n=>n.id),...atlas.segments.map(s=>s.id),
    ...pending.flatMap(p=>[p.pendingId,p.pendingSegmentId])]);
  const allocate=()=>{
    for(let i=0;i<20;i++){
      const id=idFactory();
      if(identity(id)&&!ids.has(id)){ids.add(id);return id;}
    }
    throw Error("Could not generate a unique Road junction identifier.");
  };
  const nodeIds=Object.create(null),segmentIds=Object.create(null);
  const mapped=pending.map(item=>{
    const pendingId=allocate(),pendingSegmentId=allocate();
    nodeIds[item.pendingId]=pendingId;segmentIds[item.pendingSegmentId]=pendingSegmentId;
    return {...item,pendingId,pendingSegmentId};
  });
  return {...terrainPendingJunctionPlan(atlas,mapped,{expectedRevision}),nodeIds,segmentIds};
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
