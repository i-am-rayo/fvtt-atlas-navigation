import {resolveCheckpointAppearance,checkpointMarkerPosition} from "./checkpoint-appearance.js";
/** Handoff 28: bounded, transient GM node overlay for the Terrain editor.
 * Stable graph identities; no Scene/Region/Token writes. */
import {roadBendHandles} from "./road-hit.js";
import {orderedTerrainRoadNodes,terrainSceneMeasurementGrid,
  terrainDisplaySizeFromCells} from "./generated-region-v2-model.js";

export const MAX_TERRAIN_OVERLAY_NODES=300;
// Match Road editor's 14-pixel native findRoadSnap default at every zoom.
export const TERRAIN_NODE_SNAP_SCREEN_PX=14;
export function terrainNodePaint(node,zoom=1){
  const scale=Number.isFinite(zoom)&&zoom>0?zoom:1;
  return {color:node.chosen?0xffe7a3:node.primary?0xf0bf6c:0x87a1bb,
    alpha:node.chosen?1:node.primary?.96:.35,
    radius:(node.kind==="bend"?(node.hovered?6:3):node.chosen?9:node.primary?6:4)/scale};
}
/** All points are Scene-canvas coordinates; selected-road nodes take priority.
 * Shared nodes are full style even when they also belong to other Roads. */
export function terrainNodeOverlay(atlas,roadId,{selectedIds=[],
  show=true,grid=null,settings=null,systemId=null,origin={x:0,y:0},
  hoverId=null,pendingNodes=[],markersOnly=false,zoom=1,
  limit=MAX_TERRAIN_OVERLAY_NODES}={}){
  if(!show)return [];
  if(!Number.isFinite(origin.x)||!Number.isFinite(origin.y))
    throw Error("Terrain node overlay requires a valid Scene image origin.");
  if(markersOnly){
    const points=new Map((atlas.nodes??[]).map(n=>[n.id,n]));
    const markers=new Map(),selected=new Set(selectedIds.filter(Boolean));
    for(const marker of atlas.checkpoints??[]){
      const point=points.get(marker.nodeId);
      if(!point)continue;
      const existing=markers.get(point.id);
      if(existing){existing.markerNames.push(marker.name);continue;}
      const visual=checkpointMarkerPosition({
        x:point.x+origin.x,y:point.y+origin.y},
        resolveCheckpointAppearance(marker.appearance),zoom);
      markers.set(point.id,{id:point.id,x:visual.x,y:visual.y,
        primary:marker.roadId===roadId,chosen:selected.has(point.id),
        hovered:point.id===hoverId,label:marker.name,
        markerNames:[marker.name]});
    }
    return [...markers.values()].slice(0,Math.max(0,limit));
  }
  const native=terrainSceneMeasurementGrid({grid});
  const roads=[...(atlas.roads??[])].sort((a,b)=>
    Number(b.id===roadId)-Number(a.id===roadId)||
    String(a.name??a.id).localeCompare(String(b.name??b.id)));
  const points=new Map((atlas.nodes??[]).map(n=>[n.id,n]));
  const result=new Map(),selected=new Set(selectedIds.filter(Boolean));
  for(const road of roads){
    let entries;
    try{entries=orderedTerrainRoadNodes(atlas,road.id).nodes;}
    catch{continue;}
    for(const entry of entries){
      const point=points.get(entry.id);
      if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))continue;
      const primary=road.id===roadId;
      const current=result.get(entry.id);
      if(current&&!primary)continue;
      const labels=(atlas.checkpoints??[]).filter(m=>m.nodeId===entry.id)
        .map(m=>m.name).filter(Boolean);
      const distance=primary&&Number.isFinite(entry.distancePixels)&&
        native.size&&native.distance?
        terrainDisplaySizeFromCells(entry.distancePixels/native.size,
          native,settings,systemId):null;
      const location=distance?" · "+Number(distance.value.toFixed(1))+
        " "+distance.unit+" from start":"";
      const pending=pendingNodes.find(item=>item.pendingId===entry.id);
      result.set(entry.id,{
        id:entry.id,x:point.x+origin.x,y:point.y+origin.y,
        primary,chosen:selected.has(entry.id),hovered:entry.id===hoverId,
        pending:!!pending,
        label:pending?"New point on "+String(road.name??road.id)+location:
          primary?entry.role+location:
          String(road.name??road.id)+" · "+entry.role,
        markerNames:labels
      });
    }
    // Use the Road editor's handles for selectable uncommitted bends.
    for(const bend of roadBendHandles((atlas.segments??[])
      .filter(segment=>segment.roadId===road.id))){
      const id="bend:"+bend.segmentId+":"+bend.viaIndex;
      result.set(id,{id,kind:"bend",x:bend.x+origin.x,y:bend.y+origin.y,
        primary:road.id===roadId,chosen:false,hovered:id===hoverId,
        label:"Bend on "+String(road.name??road.id),markerNames:[]});
    }
  }
  return [...result.values()].sort((a,b)=>Number(b.primary)-Number(a.primary)||
    Number(b.chosen)-Number(a.chosen)||a.id.localeCompare(b.id))
    .slice(0,Math.max(0,Math.min(MAX_TERRAIN_OVERLAY_NODES,limit)));
}
export function terrainHoverNode(nodes,point,zoom=1){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return null;
  const threshold=TERRAIN_NODE_SNAP_SCREEN_PX/
    (Number.isFinite(zoom)&&zoom>0?zoom:1);
  return (nodes??[]).map(n=>({node:n,d:Math.hypot(n.x-point.x,n.y-point.y)}))
    .filter(hit=>hit.d<=threshold)
    .sort((a,b)=>a.d-b.d||Number(b.node.primary)-Number(a.node.primary))[0]?.node??null;
}
