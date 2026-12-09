/** Uncommitted Terrain naming; reads selected stable IDs, never writes a Scene. */
import {orderedTerrainRoadNodes} from "./generated-region-v2-model.js";
export function terrainDefaultName(atlas,selected,{nodeMode=false}={}){
  const road=atlas?.roads?.find(r=>r.id===selected?.roadId);
  if(!road||!selected)return "";
  const markerName=id=>atlas.checkpoints?.find(m=>m.id===id)?.name||null;
  const nodeName=id=>{
    if(!id||!atlas.nodes?.some(n=>n.id===id))return null;
    const pending=selected.pendingNodes?.find(item=>item.pendingId===id);
    if(pending){
      const pendingRoad=atlas.roads?.find(r=>r.id===pending.roadId);
      return "New point on "+(pendingRoad?.name??pending.roadId);
    }
    const marker=atlas.checkpoints?.find(cp=>cp.nodeId===id);
    if(marker?.name)return marker.name;
    for(const namedRoad of [
      road,...(atlas.roads??[]).filter(r=>r.id!==road.id)
    ]){
      try{
        const found=orderedTerrainRoadNodes(atlas,namedRoad.id).nodes
          .find(node=>node.id===id);
        if(found)return (namedRoad.id===road.id?"":namedRoad.name+" · ")+found.role;
      }catch{/* Incomplete unrelated Roads do not prevent naming. */}
    }
    return null;
  };
  const from=nodeMode?nodeName(selected.kind==="corridor"?
    selected.v2Start:selected.v2Center):markerName(selected.first);
  const to=selected.kind==="corridor"?(nodeMode?
    nodeName(selected.v2End):markerName(selected.last)):null;
  if(!from||selected.kind==="corridor"&&!to)return "";
  return road.name+" — "+from+(selected.kind==="corridor"?" → "+to:"");
}
