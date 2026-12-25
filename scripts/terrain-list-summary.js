/** Human-readable, read-only Terrain coverage summaries for the GM list.
 * Never reconstruct or alter native Region geometry or provenance flags. */
import {orderedTerrainRoadNodes,readGeneratedTerrainEvidence} from "./generated-region-v2-model.js";
import {terrainDisplaySizeFromCells} from "./generated-region-v2-model.js";

const shapeNames={circle:"Circle",square:"Square",diamond:"Diamond",
  grid:"Grid cells",linear:"Linear"};
const text=id=>typeof id==="string"&&id?id:"Unknown";
const shown=amount=>Number(amount.toFixed(6)).toString();

export function terrainListSummary(metadata,atlas,grid,settings,systemId,{confirmation=false}={}){
  if(!metadata||!["checkpoint","corridor"].includes(metadata.kind))return [];
  const corridor=metadata.kind==="corridor";
  const shape=corridor?"Along road":metadata.schemaVersion===2?
    shapeNames[metadata.areaShape]??"Unknown area":"Circle";
  const parts=["Coverage: "+shape];
  if(metadata.areaShape==="grid")parts.push("Grid rings: "+metadata.gridRings);
  else if(Number.isFinite(metadata.widthCells)){
    const title=corridor||metadata.areaShape==="linear"?"Reach each side":"Radius / half-size";
    const cells=metadata.widthCells;
    let measure=cells+" cells";
    if(Number.isFinite(grid?.distance)&&grid.distance>0)try{
      const distance=terrainDisplaySizeFromCells(cells,grid,settings,systemId);
      if(Number.isFinite(distance.value))measure+=" ("+
        shown(distance.value)+" "+distance.unit+")";
    }catch{/* Invalid Scene measurement leaves the saved cell size visible. */}
    parts.push(title+": "+measure);
  }
  if(metadata.areaShape==="linear"&&Number.isFinite(metadata.lengthEachWayCells))
    parts.push("Length each way: "+metadata.lengthEachWayCells+" cells");
  const lines=[parts.join(" · ")];
  if(metadata.schemaVersion===2){
    let names=null;
    try{
      const sequence=orderedTerrainRoadNodes(atlas,metadata.roadId);
      names=new Map(sequence.nodes.map(n=>[n.id,n.label]));
    }catch{/* Historical or stale native Terrain must remain inspectable. */}
    const nodes=Array.isArray(metadata.nodeIds)?metadata.nodeIds:[];
    if(nodes.length)lines.push((corridor?"Start / End nodes: ":"Center node: ")+
      nodes.map(id=>names?.get(id)??(confirmation?"Unresolved anchor":"Node "+text(id))).join(" → "));
    if(corridor){
      const evidence=readGeneratedTerrainEvidence(metadata,atlas);
      const covered=[...new Set((evidence?.pathSegmentIds??metadata.pathSegmentIds??[])
        .map(id=>atlas.segments?.find(seg=>seg.id===id)?.roadId)
        .filter(id=>id&&id!==metadata.roadId))];
      const otherNames=covered.map(id=>atlas.roads?.find(r=>r.id===id)?.name??(confirmation?"Unnamed Road":id)).sort();
      if(otherNames.length)lines.push("also covers: "+otherNames.join(", "));
    }
  }else{
    const markers=new Map((atlas?.checkpoints??[]).map(m=>[m.id,m.name]));
    const ids=Array.isArray(metadata.checkpointIds)?metadata.checkpointIds:[];
    if(ids.length)lines.push((corridor?"Map Markers: ":"Center Map Marker: ")+
      ids.map(id=>markers.get(id)??(confirmation?"Missing Map Marker":"Missing Map Marker "+text(id))).join(" ↔ "));
  }
  return lines;
}
