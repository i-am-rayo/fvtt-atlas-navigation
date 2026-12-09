/** Handoff 26 B3: convert transient Terrain form state into an explicitly
 * unsavable v2 preview. No Scene, Region or Journey writes. */
import {orderedTerrainRoadNodes,terrainConnectedRoadPath,terrainV2Geometry}
  from "./generated-region-v2-model.js";
import {chainBetween} from "./generated-region-model.js";

export function terrainV2IsDraft(selected){
  return !selected?.legacyEdit;
}
export function terrainV2DraftFlag(atlas,selected,gridSize){
  if(!terrainV2IsDraft(selected))return null;
  const shape=selected.areaShape??"grid";
  const sequence=selected.roadId?orderedTerrainRoadNodes(atlas,selected.roadId):null;
  const markers=atlas.checkpoints??[];
  const marker=markers.find(m=>m.id===selected.first);
  const nodeStart=selected.anchorMode==="node"?
    (selected.kind==="corridor"?selected.v2Start: selected.v2Center):
    marker?.nodeId;
  const nodeEnd=selected.anchorMode==="node"?selected.v2End:
    markers.find(m=>m.id===selected.last)?.nodeId;
  const corridor=selected.kind==="corridor";
  if(!atlas.nodes?.some(n=>n.id===nodeStart))
    throw Error("Choose an existing Road node or Map Marker.");
  if(shape==="linear"&&(!sequence||!sequence.nodeIds.includes(nodeStart)))
    throw Error("Linear needs an anchor on the selected Road.");
  let pathSegmentIds=[];
  if(corridor){
    if(!selected.roadId||!atlas.roads?.some(r=>r.id===selected.roadId)||
       !atlas.nodes?.some(n=>n.id===nodeEnd)||nodeStart===nodeEnd)
      throw Error("Choose connected distinct Start and End nodes on the Road network.");
    pathSegmentIds=terrainConnectedRoadPath(atlas,nodeStart,nodeEnd).pathSegmentIds;
  }
  return {
    schemaVersion:2,kind:selected.kind,
    roadId:shape==="grid"&&!sequence?.nodeIds.includes(nodeStart)?null:selected.roadId??null,
    checkpointIds:!corridor&&selected.anchorMode!=="node"?[marker.id]:[],
    nodeIds:corridor?[nodeStart,nodeEnd]:[nodeStart],pathSegmentIds,
    widthCells:!corridor&&shape==="grid"?null:Number(selected.v2WidthCells??selected.widthCells??.5),
    gridSize,shapeSignature:"00000000",
    areaShape:corridor?null:shape,
    rotationDeg:corridor?null:0,
    gridRings:!corridor&&shape==="grid"?Number(selected.gridRings??1):null,
    lengthEachWayCells:!corridor&&shape==="linear"?
      Number(selected.linearLengthCells??2)/2:null
  };
}
export function terrainV2DraftPlan(atlas,selected,gridSize,options){
  const flag=terrainV2DraftFlag(atlas,selected,gridSize);
  if(!flag)return null;
  const geometry=terrainV2Geometry(atlas,flag,options);
  const path=flag.kind==="corridor"?terrainConnectedRoadPath(atlas,...flag.nodeIds):null;
  const highlight=selected.highlightNodeId&&
    atlas.nodes?.find(n=>n.id===selected.highlightNodeId);
  const origin=options.origin;
  return {...geometry,terrainV2:true,radius:(flag.widthCells??.5)*gridSize,
    alternatives:path?.alternatives??false,coveredRoadIds:path?.coveredRoadIds??[],
    highlightPoint:highlight?{x:highlight.x+origin.x,y:highlight.y+origin.y}:null,
    selectedFlag:{...flag,shapeSignature:geometry.shapeSignature}};
}
