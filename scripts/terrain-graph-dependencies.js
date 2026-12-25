/** Handoff 26 B2: fail-closed graph dependency preflight.
 * This reader runs before the Scene Atlas revision write. It never writes a
 * native Region, modifies a RegionBehavior, or repoints a Terrain anchor. */
import {MODULE_ID} from "./atlas-storage.js";
import {GENERATED_REGION_FLAG} from "./generated-region-model.js";
import {readGeneratedTerrainEvidence} from "./generated-region-v2-model.js";
import {losslessTerrainRoadSplit} from "./terrain-lossless-split.js";

const byId=items=>new Map((items??[]).map(item=>[item.id,item]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const roadIdsForNode=(atlas,id)=>{
  const ids=new Set();
  for(const s of atlas.segments??[])if(s.from===id||s.to===id)ids.add(s.roadId);
  return ids;
};
/** Only graph/association changes, not names, visual styles or travel presets. */
export function changedTerrainGraphRoadIds(previous,next){
  const changed=new Set();
  const roads=byId(next.roads);
  for(const r of previous.roads??[])if(!roads.has(r.id))changed.add(r.id);
  const first=byId(previous.segments),second=byId(next.segments);
  for(const id of new Set([...first.keys(),...second.keys()])){
    const a=first.get(id),b=second.get(id);
    const core=s=>s&&[s.roadId,s.from,s.to,s.via??[]];
    if(!same(core(a),core(b))){
      if(a?.roadId)changed.add(a.roadId);
      if(b?.roadId)changed.add(b.roadId);
    }
  }
  const oldNodes=byId(previous.nodes),newNodes=byId(next.nodes);
  for(const id of new Set([...oldNodes.keys(),...newNodes.keys()])){
    const a=oldNodes.get(id),b=newNodes.get(id);
    if(!same(a&&[a.x,a.y],b&&[b.x,b.y])){
      for(const road of roadIdsForNode(previous,id))changed.add(road);
      for(const road of roadIdsForNode(next,id))changed.add(road);
    }
  }
  const oldMarkers=byId(previous.checkpoints),newMarkers=byId(next.checkpoints);
  for(const id of new Set([...oldMarkers.keys(),...newMarkers.keys()])){
    const a=oldMarkers.get(id),b=newMarkers.get(id);
    if(!same(a&&[a.nodeId,a.roadId],b&&[b.nodeId,b.roadId])){
      if(a?.roadId)changed.add(a.roadId);
      if(b?.roadId)changed.add(b.roadId);
      for(const road of roadIdsForNode(previous,a?.nodeId))changed.add(road);
      for(const road of roadIdsForNode(next,b?.nodeId))changed.add(road);
    }
  }
  return changed;
}
function referencedNodeChanged(previous,next,id){
  const a=previous.nodes?.find(node=>node.id===id);
  const b=next.nodes?.find(node=>node.id===id);
  return !same(a&&[a.x,a.y],b&&[b.x,b.y]);
}
function referencedSegmentChanged(previous,next,id){
  const a=previous.segments?.find(seg=>seg.id===id);
  const b=next.segments?.find(seg=>seg.id===id);
  return !a||!b||!same([a.roadId,a.from,a.to,a.via??[]],
    [b.roadId,b.from,b.to,b.via??[]]);
}
function markerChanged(previous,next,id){
  const a=previous.checkpoints?.find(cp=>cp.id===id);
  const b=next.checkpoints?.find(cp=>cp.id===id);
  if(!a&&!b)return false;
  return !a||!b||a.nodeId!==b.nodeId||a.roadId!==b.roadId||
    !same([...roadIdsForNode(previous,a.nodeId)].sort(),
      [...roadIdsForNode(next,b.nodeId)].sort());
}
/** Classify Road edits without blocking them. This is a read-only snapshot of
 * attached native Terrain, used by the authorized Road writer only. */
export function terrainGraphReview(scene,previous,next){
 const changed=changedTerrainGraphRoadIds(previous,next);

 const split=losslessTerrainRoadSplit(previous,next)||
   losslessTerrainRoadSplit(next,previous);
 const review=[];
 for(const region of scene?.regions?.values?.()??[]){
   const raw=region.getFlag?.(MODULE_ID,GENERATED_REGION_FLAG);
   if(!raw)continue;
   let before=null;
   try{before=readGeneratedTerrainEvidence(raw,previous);}
   catch{/* Malformed native provenance cannot prevent a Road Save. */}
   const owner=typeof raw.roadId==="string"?raw.roadId:null;
   const anchors=before?.invalid?(Array.isArray(raw.nodeIds)?raw.nodeIds:[]):before?.nodeIds??[];
   const segments=before?.pathSegmentIds??(Array.isArray(raw.pathSegmentIds)?raw.pathSegmentIds:[]);
   const markers=Array.isArray(raw.checkpointIds)?raw.checkpointIds:[];
   const coveredRoads=new Set([owner]);
   for(const id of segments){
     const segment=previous.segments?.find(s=>s.id===id);
     if(segment)coveredRoads.add(segment.roadId);
   }
   const roads=new Set(coveredRoads);
   for(const id of anchors)for(const r of roadIdsForNode(previous,id))roads.add(r);
   const markerAffected=markers.some(id=>markerChanged(previous,next,id));
   const markerMoved=markers.some(id=>{
     const marker=previous.checkpoints?.find(cp=>cp.id===id);
     return marker&&referencedNodeChanged(previous,next,marker.nodeId);
   });
   const anchorMoved=markerMoved||anchors.some(id=>referencedNodeChanged(previous,next,id));
   if(!markerAffected&&!anchorMoved&&![...roads].some(id=>changed.has(id)))continue;
   const roadDeleted=[...coveredRoads].some(id=>id&&previous.roads?.some(r=>r.id===id)&&
     !next.roads?.some(r=>r.id===id));
   const detachedAnchor=anchors.some(id=>{
     const prior=roadIdsForNode(previous,id);
     const current=roadIdsForNode(next,id);
     return [...prior].some(road=>coveredRoads.has(road)&&!current.has(road));
   });
   const anchorDeleted=anchors.some(id=>!next.nodes?.some(n=>n.id===id))||
     markerAffected||detachedAnchor;
   // Linear follows the selected Road on both sides of the fixed marker.
   // Its strict v2 flag intentionally has no segment list for an area.
   const linearRoadChanged=raw.schemaVersion===2&&raw.kind==="checkpoint"&&
     raw.areaShape==="linear"&&changed.has(owner);
   const pathChanged=linearRoadChanged||segments.some(id=>{
     if(referencedSegmentChanged(previous,next,id))return true;
     const segment=previous.segments.find(s=>s.id===id);
     return segment&&[segment.from,segment.to].some(id=>
       referencedNodeChanged(previous,next,id));
   });
   // A proven pass-through split/merge cannot change the native shape.
   // Do not prompt merely because its segment identities were restructured.
   if(split&&!roadDeleted&&!anchorDeleted&&!anchorMoved)continue;
   if(!roadDeleted&&!anchorDeleted&&!anchorMoved&&!pathChanged&&
      before&&!before.invalid&&!before.stale)continue;
   const kind=roadDeleted?"delete-road":anchorDeleted?"delete-anchor":"update";
   review.push({regionId:region.id,name:String(region.name??region.id),
     kind,roadId:owner,schemaVersion:raw.schemaVersion,
     reason:!before||before.invalid||before.stale?
       "saved Terrain anchors are unresolved":
       roadDeleted?"Road was deleted":anchorDeleted?"Terrain anchor association changed or was deleted":
       "Road geometry changed"});
 }
 return review;
}

/** Historical callers still use this name. No Terrain-related Road edit is
 * blocked; callers obtain review data and the Road writer owns confirmation. */
export const assertTerrainGraphDependencies=terrainGraphReview;
