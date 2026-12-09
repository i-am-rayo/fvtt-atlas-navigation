/** Handoff 26 B3: convert transient Terrain form state into an explicitly
 * unsavable v2 preview. No Scene, Region or Journey writes. */
import {orderedTerrainRoadNodes,terrainV2Geometry}
  from "./generated-region-v2-model.js";

export function terrainV2IsDraft(selected){
  return selected?.anchorMode==="node"||
    selected?.kind==="checkpoint"&&
    (selected?.areaShape??"circle")!=="circle";
}
export function terrainV2DraftFlag(atlas,selected,gridSize){
  if(!terrainV2IsDraft(selected))return null;
  const sequence=orderedTerrainRoadNodes(atlas,selected.roadId);
  const markers=atlas.checkpoints??[];
  const marker=markers.find(m=>m.id===selected.first);
  const nodeStart=selected.anchorMode==="node"?
    (selected.kind==="corridor"?selected.v2Start: selected.v2Center):
    marker?.nodeId;
  const nodeEnd=selected.v2End;
  const corridor=selected.kind==="corridor";
  const from=sequence.nodeIds.indexOf(nodeStart);
  const to=sequence.nodeIds.indexOf(nodeEnd);
  if(from<0||corridor&&(to<0||from===to))
    throw Error("Choose distinct Start and End nodes on this simple open Road.");
  const pathSegmentIds=corridor?(from<to?
    sequence.pathSegmentIds.slice(from,to):
    sequence.pathSegmentIds.slice(to,from).reverse()):[];
  const shape=selected.areaShape??"circle";
  return {
    schemaVersion:2,kind:selected.kind,roadId:selected.roadId,
    checkpointIds:!corridor&&selected.anchorMode!=="node"?[marker.id]:[],
    nodeIds:corridor?[nodeStart,nodeEnd]:[nodeStart],pathSegmentIds,
    widthCells:!corridor&&shape==="grid"?null:Number(selected.v2WidthCells??selected.widthCells??.5),
    gridSize,shapeSignature:"00000000",
    areaShape:corridor?null:shape,
    rotationDeg:corridor?null:0,
    gridRings:!corridor&&shape==="grid"?Number(selected.gridRings??1):null,
    lengthEachWayCells:!corridor&&shape==="linear"?
      Number(selected.linearLengthCells??1):null
  };
}
export function terrainV2DraftPlan(atlas,selected,gridSize,options){
  const flag=terrainV2DraftFlag(atlas,selected,gridSize);
  if(!flag)return null;
  const geometry=terrainV2Geometry(atlas,flag,options);
  const highlight=selected.highlightNodeId&&
    atlas.nodes?.find(n=>n.id===selected.highlightNodeId);
  const origin=options.origin;
  return {...geometry,terrainV2:true,radius:(flag.widthCells??.5)*gridSize,
    highlightPoint:highlight?{x:highlight.x+origin.x,y:highlight.y+origin.y}:null,
    selectedFlag:{...flag,shapeSignature:geometry.shapeSignature}};
}
