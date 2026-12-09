/** Handoff 28: read-only, screen-pixel-bounded Terrain canvas picking.
 * The exact same Road snap engine used by the native Road point editor owns
 * edge and node snap semantics. This module never creates graph objects. */
import {findRoadSnap} from "./road-model.js";
import {TERRAIN_NODE_SNAP_SCREEN_PX} from "./terrain-node-overlay.js";
export function terrainPickSnapDistance(zoom=1){
  const scale=Number.isFinite(zoom)&&zoom>0?zoom:1;
  return TERRAIN_NODE_SNAP_SCREEN_PX/scale;
}
export function terrainCanvasPick(atlas,point,{
  origin={x:0,y:0},zoom=1}={}){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||
     !Number.isFinite(origin?.x)||!Number.isFinite(origin?.y))return null;
  const local={x:point.x-origin.x,y:point.y-origin.y};
  const hit=findRoadSnap(atlas,local,terrainPickSnapDistance(zoom));
  if(!hit)return null;
  const roadIds=hit.kind==="node"?
    [...new Set((atlas.segments??[]).filter(s=>
      s.from===hit.nodeId||s.to===hit.nodeId).map(s=>s.roadId))].sort():
    [atlas.segments?.find(s=>s.id===hit.segmentId)?.roadId].filter(Boolean);
  if(!roadIds.length)return null;
  return {...hit,roadIds,roadId:roadIds[0],
    point:{x:hit.x,y:hit.y},canvasPoint:{x:hit.x+origin.x,y:hit.y+origin.y}};
}
/** Choose the currently edited anchor; never write Scene flags or create
 * a junction here. Pending Road clicks are kept as ephemeral ghost geometry. */
export function terrainApplyMapPick(selected,field,hit,atlas){
  if(!selected||!["from","to","center"].includes(field)||!hit)
    throw Error("Terrain map pick target is invalid.");
  const draft={...selected};
  if(hit.kind==="node"){
    const marker=(atlas.checkpoints??[]).find(cp=>cp.nodeId===hit.nodeId);
    const primary=field==="to"?"last":"first";
    if(draft.anchorMode!=="node"&&marker?.roadId===draft.roadId){
      draft[primary]=marker.id;
    }else{
      draft.anchorMode="node";
      draft[field==="from"?"v2Start":field==="to"?"v2End":"v2Center"]=hit.nodeId;
    }
    draft.highlightNodeId=hit.nodeId;
    draft.ghostPoint=null;
    draft.ghostTarget=null;
  }else if(hit.kind==="edge"){
    draft.ghostPoint=hit.point;
    draft.ghostTarget={field,segmentId:hit.segmentId,
      edgeIndex:hit.edgeIndex,atVertex:hit.atVertex===true,roadId:hit.roadId};
    draft.highlightNodeId=null;
  }else throw Error("Terrain map pick requires an existing Road node or section.");
  draft.showRoadNodes=true;
  return draft;
}
