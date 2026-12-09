/** Handoff 26 B2: fail-closed graph dependency preflight.
 * This reader runs before the Scene Atlas revision write. It never writes a
 * native Region, modifies a RegionBehavior, or repoints a Terrain anchor. */
import {MODULE_ID} from "./atlas-storage.js";
import {GENERATED_REGION_FLAG} from "./generated-region-model.js";
import {readGeneratedTerrainEvidence} from "./generated-region-v2-model.js";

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
  return !a||!b||a.x!==b.x||a.y!==b.y;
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
  return !a||!b||a.nodeId!==b.nodeId||a.roadId!==b.roadId;
}
function refuse(region,reason){
  throw Error("Terrain \""+String(region?.name??region?.id??"unknown")+
    "\" depends on this Road edit ("+reason+"). Delete or re-author that Terrain "+
    "explicitly first; the Road and native Region were not changed.");
}
/** Called by every revision-checked Road/Map Marker Scene writer.
 * Native RegionDocument values() is the real Foundry collection API. */
export function assertTerrainGraphDependencies(scene,previous,next){
  const changed=changedTerrainGraphRoadIds(previous,next);
  if(!changed.size)return;
  for(const region of scene?.regions?.values?.()??[]){
    const raw=region.getFlag?.(MODULE_ID,GENERATED_REGION_FLAG);
    if(raw==null)continue;
    // Unsupported, unversioned or malformed provenance must never be silently
    // edited or "repaired" while graph topology changes.
    const roadId=typeof raw?.roadId==="string"?raw.roadId:null;
    const before=readGeneratedTerrainEvidence(raw,previous);
    const after=readGeneratedTerrainEvidence(raw,next);
    const markers=Array.isArray(raw?.checkpointIds)?raw.checkpointIds:[];
    const boundMarker=markers.some(id=>
      previous.checkpoints?.some(cp=>cp.id===id)&&markerChanged(previous,next,id));
    const coveredRoadIds=new Set([roadId]);
    for(const id of before?.pathSegmentIds??[]){
      const segment=previous.segments?.find(s=>s.id===id);
      if(segment)coveredRoadIds.add(segment.roadId);
    }
    for(const id of before?.nodeIds??[])
      for(const linkedRoad of roadIdsForNode(previous,id))
        coveredRoadIds.add(linkedRoad);
    if(![...coveredRoadIds].some(id=>changed.has(id))&&!boundMarker){
      if(roadId)continue;
      refuse(region,"unidentified generated-Region metadata");
    }
    if(!before||before.invalid||before.stale)
      refuse(region,"unresolved saved anchors or legacy path");
    if(!after||after.invalid||after.stale)
      refuse(region,"changed or ambiguous anchors/path");
    if(roadId&&!next.roads?.some(r=>r.id===roadId))
      refuse(region,"Road deletion or merge");
    if(boundMarker)refuse(region,"Map Marker relocation, detachment or deletion");
    for(const id of before.nodeIds)
      if(referencedNodeChanged(previous,next,id))
        refuse(region,"Terrain node moved or was removed");
    for(const id of before.pathSegmentIds??[]){
      if(referencedSegmentChanged(previous,next,id))
        refuse(region,"Terrain path segment was split, moved or reshaped");
      const segment=previous.segments?.find(item=>item.id===id);
      if(segment&&[segment.from,segment.to].some(nodeId=>
        referencedNodeChanged(previous,next,nodeId)))
        refuse(region,"a node on the Terrain path moved or was removed");
    }
    if(!same(before.nodeIds,after.nodeIds)||
       !same(before.pathSegmentIds,after.pathSegmentIds))
      refuse(region,"the saved Terrain path changed");
    // v2 validation above also refuses new branches, loops and alternative
    // paths even when no existing segment ID was directly modified.
  }
}
