import {resolveCheckpointAppearance,checkpointMarkerPosition,checkpointCanvasSize} from "./checkpoint-appearance.js";
/** Handoff 28: read-only, screen-pixel-bounded Terrain canvas picking.
 * The exact same Road snap engine used by the native Road point editor owns
 * edge and node snap semantics. This module never creates graph objects. */
import {findRoadSnap} from "./road-model.js";
import {roadBendHandles} from "./road-hit.js";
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
  const tolerance=terrainPickSnapDistance(zoom);
  let hit=findRoadSnap(atlas,local,tolerance);
  // Bend handles win within the 6px visual target. Otherwise the 14px
  // endpoint snap may steal a bend click on a short Road section.
  {
    const scale=Number.isFinite(zoom)&&zoom>0?zoom:1;
    const closest=roadBendHandles(atlas.segments??[])
      .map(bend=>({bend,distance:Math.hypot(local.x-bend.x,local.y-bend.y)}))
      .filter(item=>item.distance<=6/scale)
      .sort((a,b)=>a.distance-b.distance||
        a.bend.segmentId.localeCompare(b.bend.segmentId)||a.bend.viaIndex-b.bend.viaIndex)[0];
    if(closest){
      const segment=atlas.segments?.find(s=>s.id===closest.bend.segmentId);
      if(segment)hit={kind:"edge",segmentId:segment.id,
        edgeIndex:closest.bend.viaIndex+1,atVertex:true,
        x:closest.bend.x,y:closest.bend.y};
    }
  }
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
    // A marker's graph node is still a node for Along road, never a marker
    // area or an implicit change to corridor coverage.
    draft.anchorMode="node";
    draft[field==="from"?"v2Start":field==="to"?"v2End":"v2Center"]=hit.nodeId;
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

/** Marker-only picking includes independent Map Markers without Road segments. */
export function terrainCanvasMarkerPick(atlas,point,{origin={x:0,y:0},zoom=1}={}){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||
     !Number.isFinite(origin?.x)||!Number.isFinite(origin?.y))return null;
  const local={x:point.x-origin.x,y:point.y-origin.y};
  const nodes=new Map((atlas.nodes??[]).map(n=>[n.id,n]));
  const matches=(atlas.checkpoints??[]).map(marker=>{
    const node=nodes.get(marker.nodeId);
    if(!node)return null;
    // The visible Map Marker glyph is offset above its saved Road anchor.
    // Hit-test both centers using the same native icon geometry as RoadCanvas.
    const appearance=resolveCheckpointAppearance(marker.appearance);
    const glyph=checkpointMarkerPosition(node,appearance,zoom);
    const anchorDistance=Math.hypot(node.x-local.x,node.y-local.y);
    const glyphDistance=Math.hypot(glyph.x-local.x,glyph.y-local.y);
    // Dot markers are anchored at the saved point. Only offset icon glyphs
    // receive their visible footprint: do not enlarge the dot's old hit area.
    const glyphRadius=appearance.type==="dot"?terrainPickSnapDistance(zoom):
      Math.max(terrainPickSnapDistance(zoom),
        checkpointCanvasSize(appearance.size,zoom)/2+5/(zoom>0?zoom:1));
    const eligible=anchorDistance<=terrainPickSnapDistance(zoom)||
      glyphDistance<=glyphRadius;
    return eligible?{marker,node,distance:Math.min(anchorDistance,glyphDistance)}:null;
  }).filter(Boolean)
    .sort((a,b)=>a.distance-b.distance||a.marker.id.localeCompare(b.marker.id));
  const chosen=matches[0];
  return chosen?{kind:"marker",markerId:chosen.marker.id,
    nodeId:chosen.node.id,x:chosen.node.x,y:chosen.node.y}:null;
}

/** Browser dblclick is not reliable when pointerdown is consumed in capture
 * to protect Foundry Token handlers. Match two physical presses instead. */
export function terrainPointerDoublePress(previous,event,{
  maxDelay=350,maxDistance=6}={}){
  const current={x:event.clientX,y:event.clientY,
    time:Number.isFinite(event.timeStamp)?event.timeStamp:0};
  const double=!!previous&&current.time>=previous.time&&
    current.time-previous.time<=maxDelay&&
    Math.hypot(current.x-previous.x,current.y-previous.y)<=maxDistance;
  return {double,previous:double?null:current};
}
