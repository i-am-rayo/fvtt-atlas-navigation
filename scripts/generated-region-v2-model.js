/** Handoff 26 B1: pure, read-only graph/geometry contracts for v2 Terrain.
 * No Foundry objects, canvas, storage, native Regions or scene writes here. */
import {validateGeneratedRegionFlag,chainBetween} from "./generated-region-model.js";
import {ATLAS_MEASURING_UNITS_SETTING,atlasDisplayDistance,atlasSceneDistanceFromDisplay}
  from "./navigation-measure-units.js";

export const GENERATED_TERRAIN_V2=2;
export const MAX_TERRAIN_GRID_OFFSETS=400;
const KEYS=["schemaVersion","kind","roadId","checkpointIds","nodeIds",
  "pathSegmentIds","widthCells","gridSize","shapeSignature","areaShape",
  "rotationDeg","gridRings","lengthEachWayCells"];
const SHAPES=new Set(["grid","linear"]);
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const identity=s=>typeof s==="string"&&s.length>0&&s.length<=128&&s.trim()===s;
const quarter=n=>finite(n)&&Math.abs(n*4-Math.round(n*4))<1e-7;
const point=p=>p&&finite(p.x)&&finite(p.y);
const fail=m=>{throw Error("Terrain: "+m);};
const requirePoint=p=>{if(!point(p))fail("a Road point is missing or nonfinite");return p;};
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const same=(a,b)=>a.x===b.x&&a.y===b.y;

/** Reject loops, branches, disconnected Roads and unstable geometry.
 * IDs, not presentation order, remain the only persistence references. */
export function orderedTerrainRoadNodes(atlas,roadId){
  if(!identity(roadId)||!atlas?.roads?.some(r=>r.id===roadId))
    fail("choose an existing Road");
  const segments=atlas.segments?.filter(s=>s.roadId===roadId)??[];
  if(!segments.length)fail("this Road has no segments");
  const nodes=new Map((atlas.nodes??[]).map(n=>[n.id,n]));
  const links=new Map();
  for(const s of segments){
    if(!identity(s.id)||!identity(s.from)||!identity(s.to)||s.from===s.to)
      fail("a Road segment has invalid endpoint identities");
    const first=requirePoint(nodes.get(s.from)),last=requirePoint(nodes.get(s.to));
    const via=s.via??[];
    if(!Array.isArray(via)||via.some(p=>!point(p)))fail("a Road bend is invalid");
    const path=[first,...via,last];
    if(path.slice(1).some((p,i)=>!(dist(path[i],p)>0)))
      fail("a Road segment has zero-length geometry");
    for(const [a,b] of [[s.from,s.to],[s.to,s.from]]){
      if(!links.has(a))links.set(a,[]);
      links.get(a).push({to:b,id:s.id,segment:s});
    }
  }
  const ends=[...links].filter(([,edges])=>edges.length===1).map(([id])=>id).sort();
  const start=ends[0]??[...links.keys()].sort()[0];
  const lengths=new Map(segments.map(seg=>{
    const line=[nodes.get(seg.from),...(seg.via??[]),nodes.get(seg.to)];
    return [seg.id,line.slice(1).reduce((sum,p,k)=>sum+dist(line[k],p),0)];
  }));
  const distances=new Map([[start,0]]),visited=new Set();
  while(true){
    const current=[...distances.keys()].filter(id=>!visited.has(id))
      .sort((a,b)=>distances.get(a)-distances.get(b)||a.localeCompare(b))[0];
    if(!current)break;
    visited.add(current);
    for(const edge of links.get(current)??[]){
      const candidate=distances.get(current)+lengths.get(edge.id);
      if(candidate<(distances.get(edge.to)??Infinity)-1e-8)
        distances.set(edge.to,candidate);
    }
  }
  const nodeIds=[...links.keys()].sort((a,b)=>
    (distances.get(a)??Infinity)-(distances.get(b)??Infinity)||a.localeCompare(b));
  const markers=atlas.checkpoints??[];
  const branched=[...links.values()].some(edges=>edges.length>2);
  const simple=!branched&&ends.length===2&&nodeIds.length===segments.length+1;
  const pathSegmentIds=simple?nodeIds.slice(1).map((id,i)=>
    links.get(nodeIds[i])?.find(edge=>edge.to===id)?.id):[];
  return {roadId,nodeIds,pathSegmentIds,branched,
    nodes:nodeIds.map((id,k)=>{
      const n=nodes.get(id),attached=markers.filter(cp=>cp.nodeId===id)
        .map(cp=>({id:cp.id,name:cp.name}));
      const role=k===0?"Start of road":k===nodeIds.length-1?"End of road":"Point "+k;
      return {id,x:n.x,y:n.y,index:k,role,markers:attached,
        distancePixels:distances.get(id)??null,
        label:role+(attached.length?" — "+attached.map(cp=>cp.name).join(", "):"")};
    })};
}
/** Pure shortest-path traversal through stable shared junctions, never crossings. */
export function terrainConnectedRoadPath(atlas,from,to){
  if(!identity(from)||!identity(to)||!atlas?.nodes?.some(n=>n.id===from)||
     !atlas.nodes.some(n=>n.id===to))fail("choose two existing Road nodes");
  return chosenPath(atlas,null,from,to,{allRoads:true});
}
function chosenPath(atlas,roadId,from,to,{allRoads=false}={}){
  if(from===to)fail("choose two distinct Terrain nodes");
  try{
    const route=chainBetween(atlas,roadId,from,to,{allRoads});
    if(route.steps.reduce((count,step)=>count+1+(step.segment.via?.length??0),0)>100)
      fail("Terrain exceeds 100 geometry edges");
    return {nodeIds:[from,...route.steps.map(step=>step.to)],
      pathSegmentIds:route.steps.map(step=>step.segment.id),
      coveredRoadIds:[...new Set(route.steps.map(step=>step.segment.roadId))],
      alternatives:route.alternatives};
  }catch(error){fail(error.message??String(error));}
}
/** Resolve a read-only saved path across a pass-through split. The saved
 * segment IDs remain unchanged until explicit Terrain Save/Regenerate.
 * The graph mutation guard independently verifies lossless geometry. */
export function terrainStoredPathResolves(atlas,savedIds,route){
  if(!Array.isArray(savedIds)||!savedIds.length)return false;
  const actual=route.pathSegmentIds;
  if(actual.join("|")===savedIds.join("|"))return true;
  const savedSet=new Set(savedIds);
  let cursor=0;
  for(const id of actual){
    if(id===savedIds[cursor])cursor++;
    else if(savedSet.has(id))return false;
  }
  if(cursor!==savedIds.length)return false;
  const segments=new Map((atlas.segments??[]).map(s=>[s.id,s]));
  const links=new Map();
  for(const seg of atlas.segments??[])for(const id of [seg.from,seg.to])
    links.set(id,(links.get(id)??0)+1);
  const markerNodes=new Set((atlas.checkpoints??[]).map(c=>c.nodeId));
  for(let i=0;i<actual.length;i++){
    if(savedSet.has(actual[i]))continue;
    const prior=actual.slice(0,i).reverse()
      .find(id=>savedSet.has(id)),next=actual.slice(i+1)
      .find(id=>savedSet.has(id));
    const segment=segments.get(actual[i]);
    // A reverse traversal can place a split continuation between a saved
    // section on another Road and its own saved suffix. Check the adjoining
    // same-Road evidence on either side, not only the previous saved ID.
    const adjacent=[[prior,route.nodeIds[i]],[next,route.nodeIds[i+1]]];
    if(!segment||!adjacent.some(([id,shared])=>
      id&&segments.get(id)?.roadId===segment.roadId&&
      links.get(shared)===2&&!markerNodes.has(shared)))return false;
  }
  return true;
}
export function validateGeneratedTerrainV2(flag,atlas=null){
  if(!flag||typeof flag!=="object"||Array.isArray(flag)||
     Object.keys(flag).length!==KEYS.length||
     Object.keys(flag).some(k=>!KEYS.includes(k))||
     flag.schemaVersion!==GENERATED_TERRAIN_V2||
     !["checkpoint","corridor"].includes(flag.kind)||
     !(identity(flag.roadId)||(flag.kind==="checkpoint"&&flag.areaShape==="grid"&&flag.roadId===null))||
      !Array.isArray(flag.checkpointIds)||
     !Array.isArray(flag.nodeIds)||!Array.isArray(flag.pathSegmentIds)||
     flag.nodeIds.some(id=>!identity(id))||
     flag.checkpointIds.some(id=>!identity(id))||
     flag.pathSegmentIds.some(id=>!identity(id))||
     new Set(flag.checkpointIds).size!==flag.checkpointIds.length||
     new Set(flag.nodeIds).size!==flag.nodeIds.length||
     new Set(flag.pathSegmentIds).size!==flag.pathSegmentIds.length||
     !finite(flag.gridSize)||flag.gridSize<=0||
     !/^[a-f0-9]{8}$/.test(flag.shapeSignature))
    fail("unsupported v2 generated-Region metadata");
  const corridor=flag.kind==="corridor";
  if(corridor){
    if(flag.nodeIds.length!==2||flag.checkpointIds.length!==0||
      !flag.pathSegmentIds.length||flag.pathSegmentIds.length>100||
      !quarter(flag.widthCells)||flag.widthCells<.25||flag.widthCells>3||
      flag.areaShape!==null||flag.rotationDeg!==null||
      flag.gridRings!==null||flag.lengthEachWayCells!==null)
      fail("invalid corridor nodes, path or reach");
  }else{
    if(flag.nodeIds.length!==1||flag.pathSegmentIds.length!==0||
      flag.checkpointIds.length!==1||!SHAPES.has(flag.areaShape)||
      flag.rotationDeg!==0)
      fail("invalid marker/node area identity or shape");
    if(flag.areaShape==="grid"){
      if(flag.widthCells!==null||!Number.isInteger(flag.gridRings)||
        flag.gridRings<0||flag.gridRings>8||flag.lengthEachWayCells!==null)
        fail("grid area requires an integer ring count");
    }else{
      if(!finite(flag.widthCells)||flag.widthCells<=0||flag.widthCells>3||
        flag.gridRings!==null)fail("invalid area radius/reach");
      if(flag.areaShape==="linear"){
        if(!finite(flag.lengthEachWayCells)||
          flag.lengthEachWayCells<=0||flag.lengthEachWayCells>20)
          fail("invalid linear length each way");
      }else if(flag.lengthEachWayCells!==null)
        fail("nonlinear areas cannot store a linear length");
    }
  }
  if(atlas){
    const sequence=flag.roadId===null?null:orderedTerrainRoadNodes(atlas,flag.roadId);
    if(flag.nodeIds.some(id=>!(corridor||flag.areaShape==="grid"&&flag.roadId===null?
      atlas.nodes?.some(n=>n.id===id):sequence?.nodeIds.includes(id))))
      fail("a Terrain node is no longer on the selected Road");
    if(flag.checkpointIds.length){
      const marker=atlas.checkpoints?.find(cp=>cp.id===flag.checkpointIds[0]);
      if(!marker||marker.nodeId!==flag.nodeIds[0])
        fail("the selected Map Marker changed its node; Terrain is stale");
    }
    if(corridor){
      const path=chosenPath(atlas,flag.roadId,...flag.nodeIds,{allRoads:true});
      if(!terrainStoredPathResolves(atlas,flag.pathSegmentIds,path))
        fail("the approved Terrain path changed; regenerate only after explicit review");
    }
  }
  return flag;
}
/** Legacy reader never mutates input or writes to Scene/Region. */
export function readGeneratedTerrainEvidence(raw,atlas){
  if(raw==null)return null;
  try{
    if(raw.schemaVersion===2){
      const flag=validateGeneratedTerrainV2(raw,atlas);
      const route=atlas&&flag.kind==="corridor"?
        chosenPath(atlas,flag.roadId,...flag.nodeIds,{allRoads:true}):null;
      return {metadata:flag,invalid:false,stale:false,nodeIds:[...flag.nodeIds],
        pathSegmentIds:route?.pathSegmentIds??[...flag.pathSegmentIds],splitResolved:!!route&&
          route.pathSegmentIds.join("|")!==flag.pathSegmentIds.join("|")};
    }
    const flag=validateGeneratedRegionFlag(raw);
    if(!flag)return null;
    const anchors=flag.checkpointIds.map(id=>{
      const cp=atlas?.checkpoints?.find(c=>c.id===id);
      if(!cp||!identity(cp.nodeId))fail("legacy Map Marker is missing");
      const segment=atlas?.segments?.some(s=>s.roadId===flag.roadId&&
        (s.from===cp.nodeId||s.to===cp.nodeId));
      if(!segment)fail("legacy Map Marker node left the saved Road");
      return cp.nodeId;
    });
    if(new Set(anchors).size!==anchors.length)
      fail("legacy corridor anchors now share one node");
    let pathSegmentIds=null;
    if(flag.kind==="corridor"){
      try{pathSegmentIds=chosenPath(atlas,flag.roadId,...anchors).pathSegmentIds;}
      catch{/* Older branched native Region remains visible; regeneration is ambiguous. */}
    }
    return {metadata:flag,invalid:false,stale:flag.kind==="corridor"&&!pathSegmentIds,
      nodeIds:anchors,pathSegmentIds};
  }catch(e){
    return {metadata:null,invalid:true,stale:true,nodeIds:[],pathSegmentIds:null,
      reason:e.message??String(e)};
  }
}
function normalizedShape(shape){
  const s=typeof shape?.toObject==="function"?shape.toObject():shape;
  if(!s||typeof s!=="object")fail("invalid native Region shape");
  const number=v=>{if(!finite(v))fail("a native shape coordinate is nonfinite");return Object.is(v,-0)?0:v;};
  if(s.type==="ellipse")return ["ellipse",number(s.x),number(s.y),
    number(s.radiusX),number(s.radiusY),number(s.rotation??0),!!s.gridBased,!!s.hole];
  if(s.type==="rectangle")return ["rectangle",number(s.x),number(s.y),
    number(s.width),number(s.height),number(s.rotation??0),!!s.hole];
  if(s.type==="polygon"){
    if(!Array.isArray(s.points))fail("native polygon points are missing");
    return ["polygon",number(s.origin?.x),number(s.origin?.y),
      ...s.points.map(number),!!s.hole];
  }
  if(s.type==="grid"){
    if(!Array.isArray(s.offsets))fail("native grid offsets are missing");
    const offsets=s.offsets.map(o=>[number(o.i),number(o.j)]).sort((a,b)=>
      a[0]-b[0]||a[1]-b[1]);
    if(new Set(offsets.map(o=>o.join(","))).size!==offsets.length)
      fail("native grid offsets are duplicated");
    return ["grid",...offsets.map(o=>o.join(",")),!!s.hole];
  }
  fail("unsupported native Region shape: "+s.type);
}
export function terrainV2ShapeSignature(shapes){
  const raw=JSON.stringify(Array.from(shapes,normalizedShape));
  let hash=2166136261;
  for(let i=0;i<raw.length;i++){hash^=raw.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return (hash>>>0).toString(16).padStart(8,"0");
}
function withOrigin(p,origin){
  requirePoint(p);requirePoint(origin);
  return {x:p.x+origin.x,y:p.y+origin.y};
}
function cap(p,r){
  return {type:"ellipse",x:p.x,y:p.y,radiusX:r,radiusY:r,
    rotation:0,gridBased:false,hole:false};
}
function bufferPath(points,r){
  const shapes=[];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],d=dist(a,b);
    if(!(d>0))fail("zero-length Terrain polyline edge");
    const ox=-(b.y-a.y)*r/d,oy=(b.x-a.x)*r/d;
    shapes.push({type:"polygon",hole:false,origin:{x:a.x,y:a.y},points:[
      a.x+ox,a.y+oy,b.x+ox,b.y+oy,b.x-ox,b.y-oy,a.x-ox,a.y-oy]});
  }
  for(const p of points)shapes.push(cap(p,r));
  return shapes;
}
function roadPolyline(atlas,sequence,origin){
  const lookup=new Map(atlas.nodes.map(n=>[n.id,n]));
  const segments=new Map(atlas.segments.map(s=>[s.id,s]));
  const points=[withOrigin(lookup.get(sequence.nodeIds[0]),origin)];
  const nodeDistance=[0],lengths=[0];
  let length=0;
  for(let i=0;i<sequence.pathSegmentIds.length;i++){
    const seg=segments.get(sequence.pathSegmentIds[i]);
    const from=sequence.nodeIds[i];
    const via=seg.from===from?seg.via??[]:[...(seg.via??[])].reverse();
    for(const p of [...via,lookup.get(sequence.nodeIds[i+1])]){
      const next=withOrigin(p,origin),prev=points.at(-1);
      if(!(dist(prev,next)>0))fail("zero-length Road geometry");
      length+=dist(prev,next);
      points.push(next);lengths.push(length);
    }
    nodeDistance.push(length);
  }
  return {points,lengths,nodeDistance,length};
}
function interpolate(poly,at){
  if(at<=0)return {...poly.points[0]};
  if(at>=poly.length)return {...poly.points.at(-1)};
  let i=1;while(i<poly.lengths.length&&poly.lengths[i]<at)i++;
  const a=poly.points[i-1],b=poly.points[i];
  const t=(at-poly.lengths[i-1])/(poly.lengths[i]-poly.lengths[i-1]);
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}
function section(poly,start,end){
  const points=[interpolate(poly,start)];
  for(let i=1;i<poly.lengths.length-1;i++)
    if(poly.lengths[i]>start&&poly.lengths[i]<end)points.push(poly.points[i]);
  points.push(interpolate(poly,end));
  return points.filter((p,i)=>i===0||!same(points[i-1],p));
}
/** Returns preview-only native-shape descriptions; no persistence or canvas use. */
export function terrainV2Geometry(atlas,flag,{origin={x:0,y:0},grid=null}={}){
  validateGeneratedTerrainV2(flag,atlas);
  const sequence=flag.roadId===null?null:orderedTerrainRoadNodes(atlas,flag.roadId);
  const nodeMap=new Map(atlas.nodes.map(n=>[n.id,n]));
  const marker=withOrigin(nodeMap.get(flag.nodeIds[0]),origin);
  let shapes,points=[marker],clipped=false;
  const r=(flag.widthCells??0)*flag.gridSize;
  if(flag.kind==="corridor"){
    const route=chosenPath(atlas,flag.roadId,...flag.nodeIds,{allRoads:true});
    const poly=roadPolyline(atlas,route,origin);
    points=poly.points;
    if(points.length<2)fail("Terrain corridor is empty");
    shapes=bufferPath(points,r);  }else if(flag.areaShape==="grid"){
    if(grid?.isGridless)fail("Grid cells require a square or hex Scene grid; gridless Scenes are unsupported");
    if(!grid?.getOffset||!grid?.getAdjacentOffsets)
      fail("Grid cells require the active Scene grid adapter");
    const start=grid.getOffset(marker);
    if(!Number.isInteger(start?.i)||!Number.isInteger(start?.j))
      fail("the marker does not resolve to a native Scene grid cell");
    const seen=new Map(),queue=[[start,0]];
    while(queue.length){
      const [current,ring]=queue.shift(),key=current.i+","+current.j;
      if(seen.has(key))continue;
      seen.set(key,{i:current.i,j:current.j});
      if(seen.size>MAX_TERRAIN_GRID_OFFSETS)fail("too many native grid offsets");
      if(ring<flag.gridRings)
        for(const adjacent of grid.getAdjacentOffsets(current)){
          if(!Number.isInteger(adjacent?.i)||!Number.isInteger(adjacent?.j))
            fail("the native grid returned an invalid adjacent offset");
          if(!seen.has(adjacent.i+","+adjacent.j))queue.push([adjacent,ring+1]);
        }
    }
    shapes=[{type:"grid",offsets:[...seen.values()].sort((a,b)=>a.i-b.i||a.j-b.j),hole:false}];
  }else{
    const anchor=flag.nodeIds[0];
    const terminals=(sequence?.nodes??[]).filter(n=>
      n.role==="Start of road"||n.role==="End of road").map(n=>n.id);
    if(!terminals.length)fail("Linear requires reachable Road endpoints");
    const from=terminals[0],to=terminals.at(-1);
    const first=from===anchor?null:chosenPath(atlas,flag.roadId,from,anchor);
    const last=to===anchor?null:chosenPath(atlas,flag.roadId,anchor,to);
    const ids=[...(first?.pathSegmentIds??[]),...(last?.pathSegmentIds??[])];
    if(new Set(ids).size!==ids.length)
      fail("Linear spans overlapping branches; choose another path");
    const nids=[...(first?.nodeIds??[anchor]),...(last?.nodeIds??[anchor]).slice(1)];
    const poly=roadPolyline(atlas,{nodeIds:nids,pathSegmentIds:ids},origin);
    const index=nids.indexOf(anchor);
    const at=poly.nodeDistance[index],half=flag.lengthEachWayCells*flag.gridSize;
    const start=Math.max(0,at-half),end=Math.min(poly.length,at+half);
    clipped=start>at-half||end<at+half;
    points=section(poly,start,end);
    if(points.length<2)fail("the Linear stretch has zero length");
    if(points.length-1>100)fail("Terrain exceeds 100 geometry edges");
    shapes=bufferPath(points,r);
  }
  return {points,shapes,clipped,shapeSignature:terrainV2ShapeSignature(shapes)};
}
/** Recompute from the saved anchors/path, not a newly selected draft.
 * Preserve historical reach unless the GM explicitly switches to Linear.
 * The old path is validated first; only resolved pass-through splits may
 * replace its stored segment IDs during an explicit Save or Regenerate. */
export function planStoredTerrainV2(atlas,saved,gridSize,options,changes={}){
  validateGeneratedTerrainV2(saved,atlas);
  const candidate={...structuredClone(saved),gridSize};
  if(saved.kind==="checkpoint"){
    const shape=changes.areaShape??saved.areaShape;
    candidate.areaShape=shape;
    if(shape==="grid"){
      candidate.widthCells=null;
      candidate.gridRings=changes.gridRings??saved.gridRings??1;
      candidate.lengthEachWayCells=null;
    }else if(shape==="linear"){
      candidate.widthCells=saved.areaShape==="linear"?saved.widthCells:.5;
      candidate.gridRings=null;
      candidate.lengthEachWayCells=changes.lengthEachWayCells??saved.lengthEachWayCells??1;
    }
  }
  const geometry=terrainV2Geometry(atlas,candidate,options);
  const path=saved.kind==="corridor"?chosenPath(atlas,saved.roadId,...saved.nodeIds,{allRoads:true}):null;
  if(path)candidate.pathSegmentIds=path.pathSegmentIds;
  const generatedRegion=validateGeneratedTerrainV2({...candidate,shapeSignature:geometry.shapeSignature},atlas);
  return {...geometry,generatedRegion,terrainV2:true,radius:(candidate.widthCells??.5)*gridSize,
    alternatives:path?.alternatives??false,coveredRoadIds:path?.coveredRoadIds??[]};
}

/** Read the native Scene's configured distance, with its dimensions as a
 * v14 fallback. Never infer distance from zoom or create a Scene write. */
export function terrainSceneMeasurementGrid(scene){
  const grid=scene?.grid??{},dimensions=scene?.dimensions??{};
  const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
  return {
    size:positive(grid.size)?grid.size:positive(dimensions.size)?dimensions.size:null,
    distance:positive(grid.distance)?grid.distance:
      positive(dimensions.distance)?dimensions.distance:null,
    units:String(grid.units||dimensions.units||"")
  };
}
/** Explicit Atlas units override; otherwise the Terrain measurement is
 * displayed using the Scene units instead of a D&D 5e-only fallback. */
function terrainMeasurementSystemId(settings,systemId){
  let selection;
  try{selection=settings?.get?.("fvtt-atlas-navigation",ATLAS_MEASURING_UNITS_SETTING);}
  catch{/* Settings may not yet exist during rendering. */}
  return selection==="metric"||selection==="imperial"?systemId:null;
}
export function terrainDisplaySizeFromCells(cells,sceneGrid,settings,systemId){
  if(!finite(cells)||!finite(sceneGrid?.distance)||sceneGrid.distance<=0)
    fail("the Scene grid distance is invalid");
  return atlasDisplayDistance(cells*sceneGrid.distance,sceneGrid.units,
    settings,terrainMeasurementSystemId(settings,systemId));
}
export function terrainCellsFromDisplaySize(value,sceneGrid,settings,systemId,{fractional=false}={}){
  if(!finite(value)||!finite(sceneGrid?.distance)||sceneGrid.distance<=0)
    fail("invalid Terrain size or Scene grid");
  const context=terrainMeasurementSystemId(settings,systemId);
  const display=atlasDisplayDistance(sceneGrid.distance,sceneGrid.units,settings,context);
  const sceneUnits=display.unit===sceneGrid.units||display.unit==="Scene units"?
    value:atlasSceneDistanceFromDisplay(value,sceneGrid.units,settings,context);
  const cells=sceneUnits/sceneGrid.distance;
  if(fractional)return cells;
  if(!quarter(cells))fail("size must be a quarter-cell increment");
  return Math.round(cells*4)/4;
}
export function sameTerrainV2Coverage(a,b,atlas=null){
  validateGeneratedTerrainV2(a,atlas);validateGeneratedTerrainV2(b,atlas);
  if(a.kind!==b.kind||(a.kind!=="corridor"&&a.roadId!==b.roadId)||
     a.widthCells!==b.widthCells||
     a.gridSize!==b.gridSize||a.areaShape!==b.areaShape||
     a.rotationDeg!==b.rotationDeg||a.gridRings!==b.gridRings||
     a.lengthEachWayCells!==b.lengthEachWayCells||
     a.checkpointIds.join("|")!==b.checkpointIds.join("|"))return false;
  if(a.kind==="checkpoint")return a.nodeIds[0]===b.nodeIds[0];
  const pathA=atlas?readGeneratedTerrainEvidence(a,atlas)?.pathSegmentIds:a.pathSegmentIds;
  const pathB=atlas?readGeneratedTerrainEvidence(b,atlas)?.pathSegmentIds:b.pathSegmentIds;
  if(!pathA||!pathB)return false;
  const forward=a.nodeIds.join("|")===b.nodeIds.join("|")&&
    pathA.join("|")===pathB.join("|");
  const reverse=a.nodeIds[0]===b.nodeIds[1]&&a.nodeIds[1]===b.nodeIds[0]&&
    pathA.join("|")===[...pathB].reverse().join("|");
  return forward||reverse;
}
/** Only provable legacy equivalents count as duplicates; overlap is always legal. */
export function sameTerrainCoverage(a,b,atlas){
  const left=readGeneratedTerrainEvidence(a,atlas);
  const right=readGeneratedTerrainEvidence(b,atlas);
  if(!left||!right||left.invalid||right.invalid||left.stale||right.stale)
    return false;
  if(a.schemaVersion===2&&b.schemaVersion===2)return sameTerrainV2Coverage(a,b,atlas);
  const legacy=a.schemaVersion===1?left:right,modern=a.schemaVersion===2?a:b;
  if(!legacy||modern?.schemaVersion!==2||
     legacy.metadata.kind!==modern.kind||legacy.metadata.roadId!==modern.roadId||
     legacy.metadata.widthCells!==modern.widthCells||
     legacy.metadata.gridSize!==modern.gridSize)return false;
  if(modern.kind==="checkpoint")
    return modern.areaShape==="circle"&&legacy.nodeIds[0]===modern.nodeIds[0]&&
      legacy.metadata.checkpointIds.join("|")===modern.checkpointIds.join("|");
  return legacy.nodeIds.join("|")===modern.nodeIds.join("|")&&
    legacy.pathSegmentIds?.join("|")===modern.pathSegmentIds.join("|")||
    legacy.nodeIds[0]===modern.nodeIds[1]&&
    legacy.nodeIds[1]===modern.nodeIds[0]&&
    legacy.pathSegmentIds?.join("|")===[...modern.pathSegmentIds].reverse().join("|");
}
