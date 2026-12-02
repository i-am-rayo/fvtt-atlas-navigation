/** GM-only native Foundry v14 Territory authoring adapter. Editing source
 * controls are Atlas metadata; RegionDocument Shapes remain authoritative. */
import {MODULE_ID,readAtlas} from "./atlas-storage.js";
import {readRegionAtlasLink,REGION_CHECKPOINT_FLAG} from "./region-atlas.js";
import {GEOGRAPHY_FLAG,listSceneGeography} from "./territory-geography-storage.js";
import {validateGeographyFlag,validateGeographyHierarchy} from "./territory-geography-model.js";
import {GENERATED_REGION_FLAG} from "./generated-region-model.js";
import {atlasDebug} from "./atlas-debug.js";
import {BOUNDARY_SOURCE_FLAG,BOUNDARY_SOURCE_VERSION,boundaryFromBlankWalls,polygonShapeFromNodes,
  GRID_CONVERSION_BACKUP_FLAG,GRID_TRANSFER_INTENT_FLAG,
  validateBoundaryNodes,validateGridOffsets,gridCellConflicts,cellCoveredByBoundary,MAX_TERRITORY_CELLS}
  from "./territory-authoring-model.js";
import {smoothClosedBoundary,inspectNativePolygonShape} from "./region-boundary-model.js";
import {sceneImageOrigin,toCanvasPoint} from "./road-coordinates.js";
import {checkpointCategory} from "./checkpoint-types.js";
import {territoryCheckpointLinks} from "./territory-checkpoint-link.js";

const clone=v=>structuredClone(v);
const plainShapes=r=>Array.from(r?.shapes??[],s=>s.toObject?.()??clone(s));
// Native v14 polygon points are absolute canvas coordinates; origin is a
// separately persisted manipulation anchor. Never add it to the vertices.
const absolutePolygonPoints=shape=>[...shape.points];
function assertNativePolygonBounds(region,shapes){
  if(shapes.length!==1||shapes[0]?.type!=="polygon")return;
  const bounds=Array.from(region?.shapes??[])[0]?.bounds;
  if(!bounds)return; // Plain-object test adapters may not expose v14 bounds.
  const p=shapes[0].points??[];
  if(p.length<6||p.length%2||!p.every(Number.isFinite))
    throw Error("Native polygon has invalid points; Atlas refused to edit it.");
  const xs=p.filter((_,index)=>index%2===0);
  const ys=p.filter((_,index)=>index%2!==0);
  const x=Math.min(...xs),y=Math.min(...ys);
  const width=Math.max(...xs)-x,height=Math.max(...ys)-y;
  if(![bounds.x,bounds.y,bounds.width,bounds.height].every(Number.isFinite)||
      [Math.abs(bounds.x-x),Math.abs(bounds.y-y),
        Math.abs(bounds.width-width),Math.abs(bounds.height-height)]
        .some(delta=>delta>0.5))
    throw Error("Native polygon points disagree with Foundry's rendered bounds. " +
      "Atlas blocked editing rather than risking an offset Region.");
}
function samePolygonBoundary(a,b,{tolerance=1e-6}={}){
  if(a?.type!=="polygon"||b?.type!=="polygon"||a.hole===true||b.hole===true||
      a.gridBased===true||b.gridBased===true||
      !Number.isFinite(a.origin?.x)||!Number.isFinite(a.origin?.y)||
      !Number.isFinite(b.origin?.x)||!Number.isFinite(b.origin?.y)||
      !Array.isArray(a.points)||!Array.isArray(b.points)||
      a.points.length!==b.points.length||
      !a.points.every(Number.isFinite)||!b.points.every(Number.isFinite))return false;
  const absoluteA=absolutePolygonPoints(a),absoluteB=absolutePolygonPoints(b);
  return absoluteA.every((value,index)=>Math.abs(value-absoluteB[index])<=tolerance);
}
const shapeDigest=s=>JSON.stringify(s.map(v=>({type:v.type,
  origin:v.type==="grid"?null:v.origin??null,
  points:v.points??null,offsets:v.type==="grid"?
    [...(v.offsets??[])].sort((a,b)=>a.i-b.i||a.j-b.j):null,hole:v.hole??false})));
export const nativeTerritoryShapeDigest=shapeDigest;
const idOk=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(id);

function authorize(scene,region=null){
  const user=globalThis.game?.user;
  if(!user?.isGM||!scene?.id||!scene.canUserModify?.(user,"update")||
      (region&&!region.canUserModify?.(user,"update")))
    throw Error("Only a Scene-authorized GM may change native Territory boundaries.");
  if(region?.getFlag?.(MODULE_ID,GENERATED_REGION_FLAG)!=null)
    throw Error("Atlas-generated corridor geometry cannot be edited as a Territory.");
}

export function readBoundarySource(region){
  const data=region?.getFlag?.(MODULE_ID,BOUNDARY_SOURCE_FLAG);
  if(data==null)return null;
  if(!data||typeof data!=="object"||data.schemaVersion!==BOUNDARY_SOURCE_VERSION||
      !["polygon","grid"].includes(data.kind)||typeof data.shapeDigest!=="string"||
      data.shapeDigest.length>120000||!Array.isArray(data.wallIds)||
      data.wallIds.length>256||data.wallIds.some(id=>!idOk(id))||
      data.coordinateSpace!=="scene-image"||
      Object.keys(data).some(k=>!["schemaVersion","kind","coordinateSpace","nodes","offsets",
        "wallIds","smoothing","shapeDigest"].includes(k))||
      ![0,1,2].includes(data.smoothing??0))
    throw Error("Unknown Atlas Territory authoring source; native Region remains unchanged.");
  if(data.kind==="polygon")validateBoundaryNodes(data.nodes);
  else validateGridOffsets(data.offsets);
  return clone(data);
}

/** Native geometry is the source of truth after editing a Region outside Atlas.
 * Reconciliation never moves the Region; it only refreshes Atlas edit controls. */
export function territoryBoundaryNeedsAdoption(region){
  const source=region?.getFlag?.(MODULE_ID,BOUNDARY_SOURCE_FLAG);
  return source!=null&&source.shapeDigest!==shapeDigest(plainShapes(region));
}

function draftFromNativeShapes(shapes,digest){
  if(shapes.length!==1||shapes[0].hole===true)
    throw Error("Only one simple native polygon or grid Shape can be adopted by Atlas.");
  if(shapes[0].type==="grid")return {kind:"grid",points:[],
    offsets:validateGridOffsets(shapes[0].offsets??[]),wallIds:[],smoothing:0,
    sourceDigest:digest};
  if(shapes[0].type!=="polygon"||shapes[0].gridBased===true||
      shapes[0].points?.length%2)
    throw Error("Select a supported ordinary native polygon or grid Shape.");
  const points=[];
  for(let i=0;i<shapes[0].points.length;i+=2)points.push({id:`adopt_${i/2}`,
    x:shapes[0].points[i],y:shapes[0].points[i+1]});
  validateBoundaryNodes(points);
  return {kind:"polygon",points,offsets:[],wallIds:[],smoothing:0,sourceDigest:digest};
}

export function readTerritoryDraft(scene,regionId,{view=globalThis.canvas}={}){
  const region=scene?.regions?.get?.(regionId);
  authorize(scene,region);
  if(!region||region.parent?.id!==scene.id||!readRegionAtlasLink(region))
    throw Error("Choose an Atlas-linked native Region from this Scene.");
  const source=readBoundarySource(region),shapes=plainShapes(region),digest=shapeDigest(shapes);
  assertNativePolygonBounds(region,shapes);
  const origin=sceneImageOrigin(view);
  if(view?.scene?.id!==scene.id||!view?.ready)
    throw Error("Open this Scene on the canvas before editing its native Region.");
  if(source&&source.shapeDigest!==digest)
    throw Error("The native Region was edited outside Atlas. Reconcile its source before continuing.");
  if(source){
    const points=(source.nodes??[]).map(node=>({
      ...node,x:node.x+origin.x,y:node.y+origin.y}));
    if(source.kind==="polygon"){
      // A Scene's padding can change independently of a native Region's stored
      // Shape. Reprojecting Atlas image-relative nodes blindly would shift the
      // native Region on the next Save. The native Shape always owns position.
      const projected=shapeForDraft({kind:"polygon",points,smoothing:source.smoothing??0});
      const native=shapes[0];
      const projectedAbsolute=absolutePolygonPoints(projected);
      const nativeAbsolute=shapes.length===1&&native?.type==="polygon"&&
        native?.origin&&Array.isArray(native.points)?absolutePolygonPoints(native):[];
      const dx=nativeAbsolute[0]-projectedAbsolute[0];
      const dy=nativeAbsolute[1]-projectedAbsolute[1];
      if(nativeAbsolute.length!==projectedAbsolute.length||
          !Number.isFinite(dx)||!Number.isFinite(dy)||native.hole===true||
          native.gridBased===true||nativeAbsolute.some((value,i)=>
            Math.abs(value-projectedAbsolute[i]-(i%2===0?dx:dy))>0.05))
        throw Error("Atlas controls cannot be aligned with this native Region Shape. " +
          "Do not save; inspect the native Region and reconcile its source.");
      for(const point of points){point.x+=dx;point.y+=dy;}
    }
    return {kind:source.kind,points,offsets:source.offsets??[],
      wallIds:source.wallIds,smoothing:source.smoothing??0,sourceDigest:digest};
  }
  return draftFromNativeShapes(shapes,digest);
}

export function planNativeTerritoryAdoption(scene,regionId,{view=globalThis.canvas}={}){
  const region=scene?.regions?.get?.(regionId);
  authorize(scene,region);
  if(!region||region.parent?.id!==scene.id||!readRegionAtlasLink(region))
    throw Error("Choose an Atlas-linked native Territory in this Scene.");
  if(!view?.ready||view.scene?.id!==scene.id)
    throw Error("Open the Region's Scene on the canvas before reconciling.");
  const original=readBoundarySource(region);
  if(!original)throw Error("This native Region has no Atlas control source to reconcile.");
  const shapes=plainShapes(region),digest=shapeDigest(shapes);
  assertNativePolygonBounds(region,shapes);
  if(original.shapeDigest===digest)
    throw Error("Atlas controls already match the native Region; no reconciliation is needed.");
  const draft=draftFromNativeShapes(shapes,digest);
  const origin=sceneImageOrigin(view);
  return {regionId,regionName:region.name,expectedDigest:digest,
    expectedSource:JSON.stringify(original),kind:draft.kind,
    controls:draft.kind==="grid"?draft.offsets.length:draft.points.length,
    source:{schemaVersion:BOUNDARY_SOURCE_VERSION,kind:draft.kind,
      coordinateSpace:"scene-image",
      nodes:draft.kind==="polygon"?draft.points.map(p=>({...p,
        x:p.x-origin.x,y:p.y-origin.y})):undefined,
      offsets:draft.kind==="grid"?clone(draft.offsets):undefined,
      wallIds:[],smoothing:0,shapeDigest:digest}};
}

export async function adoptNativeTerritoryBoundary(scene,plan,{view=globalThis.canvas}={}){
  const region=scene?.regions?.get?.(plan?.regionId);
  authorize(scene,region);
  if(!region||region.parent?.id!==scene.id||!readRegionAtlasLink(region)||
      !view?.ready||view.scene?.id!==scene.id)
    throw Error("The native Territory or active Scene changed; reopen reconciliation.");
  if(shapeDigest(plainShapes(region))!==plan.expectedDigest||
      JSON.stringify(readBoundarySource(region))!==plan.expectedSource)
    throw Error("The native Region or Atlas source changed; reopen reconciliation without saving.");
  // A Shape was edited natively, so the previous Atlas Blank-Wall provenance and
  // smoothing instructions no longer describe the authoritative Shape.
  await region.update({[`flags.${MODULE_ID}.${BOUNDARY_SOURCE_FLAG}`]:plan.source});
  return region;
}

export function selectedBlankWallBoundary(scene,view=globalThis.canvas){
  authorize(scene);
  if(!view?.ready||view.scene?.id!==scene.id)
    throw Error("Open this Scene on the canvas before importing Blank Walls.");
  const controlled=view.walls?.controlled??[];
  return boundaryFromBlankWalls(controlled.map(w=>({id:w.document?.id,
    c:Array.from(w.document?.c??[]),move:w.document?.move,
    light:w.document?.light,sight:w.document?.sight,sound:w.document?.sound,
    door:w.document?.door})));
}

function shapeForDraft(draft){
  if(draft.kind==="polygon"){
    const shape=polygonShapeFromNodes(draft.points);
    if(![0,1,2].includes(draft.smoothing??0))throw Error("Unsupported smoothing preset.");
    if(draft.smoothing)shape.points=smoothClosedBoundary(shape.points,draft.smoothing);
    inspectNativePolygonShape([shape]);
    return shape;
  }
  if(draft.kind==="grid")return {type:"grid",offsets:validateGridOffsets(draft.offsets),origin:null};
  throw Error("Unknown Territory editor mode.");
}

function validateClassification(scene,draft,regionId){
  const geography=validateGeographyFlag(draft.geography);
  if(!geography)throw Error("Classify the Territory before saving its boundary.");
  const entries=listSceneGeography(scene);
  const map=new Map(entries.map(e=>[e.id,e]));
  const key=regionId??"atlas_pending_territory";
  map.set(key,{id:key,linked:true,invalid:false,geography});
  validateGeographyHierarchy(key,geography,map);
  return {geography,entries};
}

function polygonFor(points){
  if(!globalThis.PIXI?.Polygon)throw Error("Foundry Polygon clipping is unavailable.");
  return new PIXI.Polygon(points.flatMap(p=>[p.x,p.y]));
}
function intersectionArea(region,polygon){
  const result=region?.polygonTree?.intersectPolygon?.(polygon);
  if(!Number.isFinite(result?.area)||result.area<0)
    throw Error("Native polygon overlap calculation is unavailable; no changes saved.");
  return result.area;
}

/** The authoring engine deliberately does not assume grid/polygon exclusivity.
 * Both shapes are compared with the Region's authoritative native geometry. */
function coveragePeers(entries,geography,regionId){
  return entries.filter(e=>e.id!==regionId&&e.linked&&!e.invalid&&e.geography&&
    (geography.kind==="continent"?e.geography.kind==="continent":
      ["city","town","village","settlement"].includes(geography.kind)&&
      ["city","town","village","settlement"].includes(e.geography.kind)));
}

/** A read-only GM preflight for new Region authoring; it never authorizes Save.
 * Native validity is always recomputed by saveTerritoryDraft after approval. */
export function previewNewTerritoryCoverage(scene,draft,{view=globalThis.canvas}={}){
  authorize(scene);
  const shape=shapeForDraft(draft);
  const {geography,entries}=validateClassification(scene,draft,null);
  const peers=coveragePeers(entries,geography,null);
  const conflicts=[];
  let inspectionError=null;
  try{
    if(shape.type==="grid"){
      const gridPeers=peers.filter(e=>{
        const shapes=plainShapes(scene.regions?.get?.(e.id));
        return shapes.length===1&&shapes[0].type==="grid";
      }).map(e=>({regionId:e.id,offsets:plainShapes(scene.regions.get(e.id))[0].offsets}));
      for(const item of gridCellConflicts(shape.offsets,gridPeers)){
        const owner=peers.find(e=>e.id===item.regionId);
        conflicts.push({name:owner?.name??"Unknown Territory",cells:item.count});
      }
    }else{
      const points=[];
      for(let i=0;i<shape.points.length;i+=2)points.push({
        x:shape.points[i],y:shape.points[i+1]});
      const polygon=polygonFor(points);
      for(const peer of peers)if(intersectionArea(scene.regions.get(peer.id),polygon)>0.1)
        conflicts.push({name:peer.name,cells:null});
    }
  }catch(error){inspectionError=error.message??String(error);}
  let reason=inspectionError;
  try{validateTerritoryCoverage(scene,draft,shape,{view});}
  catch(error){reason=error.message??String(error);}
  const lines=[shape.type==="grid"?
    "Proposed native grid cells: "+shape.offsets.length+" (new Territory).":
    "Proposed native polygon boundary for "+draft.name+"."];
  if(conflicts.length)lines.push("Conflicting peer Territories: "+conflicts
    .map(item=>item.name+(item.cells===null?" (polygon overlap)":
      " ("+item.cells+" cell"+(item.cells===1?"":"s")+")")).join("; ")+".");
  if(reason)lines.push("Native preflight BLOCKED: "+reason);
  else lines.push("Native coverage and containment preflight passed for this draft.");
  lines.push("Read-only preview. Confirming will recheck native Region geometry, "+
    "ownership, permissions and recovery state; no automatic cell transfer or overwrite.");
  const snapshot=JSON.stringify([...scene.regions?.values?.()??[]].map(region=>({
    id:region.id,name:region.name,
    shapes:nativeTerritoryShapeDigest(plainShapes(region)),
    geography:region.getFlag?.(MODULE_ID,GEOGRAPHY_FLAG)
  })).sort((a,b)=>a.id.localeCompare(b.id)));
  return {lines,blocked:!!reason,reason,snapshot};
}

export function validateTerritoryCoverage(scene,draft,shape,{regionId=null,view=globalThis.canvas}={}){
  const {geography,entries}=validateClassification(scene,draft,regionId);
  const parent=geography.parentRegionId?scene.regions?.get?.(geography.parentRegionId):null;
  if(geography.parentRegionId&&!parent)
    throw Error("The selected parent Continent is missing.");
  const peers=coveragePeers(entries,geography,regionId);
  // Grid containment/overlap can be exact on both square and hex Scenes.
  if(shape.type==="grid"){
    const grid=view?.grid;
    const bounds=view?.dimensions;
    if(!view?.ready||view.scene?.id!==scene.id||!grid||grid.isGridless||
        typeof grid.getShape!=="function"||typeof grid.getCenterPoint!=="function"||
        ![bounds?.sceneX,bounds?.sceneY,bounds?.sceneWidth,bounds?.sceneHeight]
          .every(Number.isFinite))
      throw Error("Painted Territories require a live square/hex Scene grid.");
    const gridOnlyPeers=peers.filter(e=>{
      const r=scene.regions?.get?.(e.id),s=plainShapes(r);
      return s.length===1&&s[0].type==="grid";
    }).map(e=>({regionId:e.id,offsets:plainShapes(scene.regions.get(e.id))[0].offsets}));
    const conflicts=gridCellConflicts(shape.offsets,gridOnlyPeers);
    if(conflicts.length)throw Error(`Painted cells are already owned by ${conflicts.length} peer Territory/ies.`);
    if(shape.offsets.length*(peers.length+Number(Boolean(parent)))>15000)
      throw Error("This paint would exceed the safe geometry comparison budget; reduce the selection.");
    const cellShape=grid.getShape();
    if(!Array.isArray(cellShape)||cellShape.length<3||
        cellShape.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)))
      throw Error("Native Scene grid cell geometry is unavailable.");
    for(const offset of shape.offsets){
      const center=grid.getCenterPoint(offset);
      if(!Number.isFinite(center?.x)||!Number.isFinite(center?.y)||
          center.x<bounds.sceneX||center.x>bounds.sceneX+bounds.sceneWidth||
          center.y<bounds.sceneY||center.y>bounds.sceneY+bounds.sceneHeight)
        throw Error("Painted Territory cells must be centered within this Scene.");
      const poly=polygonFor(cellShape.map(p=>({x:center.x+p.x,y:center.y+p.y})));
      const area=Math.abs(poly.points.reduce((sum,v,i,arr)=>i%2===0?
        sum+v*arr[(i+3)%arr.length]-arr[(i+2)%arr.length]*arr[i+1]:sum,0)/2);
      if(parent&&Math.abs(intersectionArea(parent,poly)-area)>Math.max(0.1,area*1e-5))
        throw Error("A painted cell extends outside its designated parent Territory.");
      for(const peer of peers){
        if(gridOnlyPeers.some(e=>e.regionId===peer.id))continue;
        if(intersectionArea(scene.regions.get(peer.id),poly)>0.1)
          throw Error("A painted cell overlaps an existing peer Territory.");
      }
    }
  }else{
    const nativePoints=[];
    for(let i=0;i<shape.points.length;i+=2)nativePoints.push({
      x:shape.points[i],y:shape.points[i+1]});
    const area=inspectNativePolygonShape([shape]).area;
    const poly=polygonFor(nativePoints);
    if(parent&&Math.abs(intersectionArea(parent,poly)-area)>Math.max(0.1,area*1e-5))
      throw Error("This boundary extends beyond its designated parent Territory.");
    if(peers.length>40)throw Error("Too many peer Territories to validate safely.");
    for(const peer of peers)if(intersectionArea(scene.regions.get(peer.id),poly)>0.1)
      throw Error("This boundary overlaps an existing peer Territory.");
  }
}

/** Single native Region write; no draft data is stored outside this document.
 * Native Behaviors, Levels, visibility and Region IDs are preserved on edit. */
export async function saveTerritoryDraft(scene,draft,{regionId=null,
  view=globalThis.canvas,conversionBackup=null,checkpointAssociation=null}={}){
  if(scene?.getFlag?.(MODULE_ID,GRID_TRANSFER_INTENT_FLAG)!=null)
    throw Error("Resolve the pending two-Region cell transfer before editing native Shapes.");
  const region=regionId?scene.regions?.get?.(regionId):null;
  authorize(scene,region);
  if(checkpointAssociation!==null && regionId)
    throw Error("Checkpoint association can only be created with a new native Territory.");
  if(regionId&&(!region||region.parent?.id!==scene.id))throw Error("Native Region changed or is missing.");
  const name=draft.name?.trim();
  if(!region&&(!name||name.length>120||/[\x00-\x1f\x7f]/.test(name)))
    throw Error("Enter a printable Territory name (1–120 characters).");
  if(!view?.ready||view.scene?.id!==scene.id)
    throw Error("Open this Scene on the canvas before saving a native Territory.");
  const imageOrigin=sceneImageOrigin(view);
  const projectedShape=shapeForDraft(draft);
  // Keep an unchanged Foundry Shape's native origin and local point encoding.
  // An explicit Save may update geography/source flags without normalizing or
  // unnecessarily re-rendering the authoritative Region geometry.
  const nativeShapes=region?plainShapes(region):[];
  if(draft.kind==="polygon"&&nativeShapes.length===1&&
      nativeShapes[0].type==="polygon"){
    // Editing control vertices does not authorize resetting Foundry's native
    // manipulation anchor, which may not be the minimum bounding corner.
    projectedShape.origin=clone(nativeShapes[0].origin);
  }
  const shape=region&&nativeShapes.length===1&&
    samePolygonBoundary(nativeShapes[0],projectedShape)?nativeShapes[0]:projectedShape;
  if(conversionBackup!==null){
    if(!region||draft.kind!=="grid"||nativeShapes.length!==1||
        nativeShapes[0]?.type!=="polygon"||
        region.getFlag?.(MODULE_ID,GRID_CONVERSION_BACKUP_FLAG)!=null||
        conversionBackup?.schemaVersion!==1||
        JSON.stringify(conversionBackup.originalShapes)!==JSON.stringify(nativeShapes)||
        conversionBackup.convertedShapeDigest!==shapeDigest([shape])||
        JSON.stringify(conversionBackup.previousBoundarySource)!==
          JSON.stringify(readBoundarySource(region))||
        JSON.stringify(conversionBackup).length>120000)
      throw Error("This conversion backup is stale or invalid; no native Shapes changed.");
  }
  validateTerritoryCoverage(scene,draft,shape,{regionId,view});
  if(region&&shapeDigest(plainShapes(region))!==draft.sourceDigest)
    throw Error("The native Region changed during editing. Reload the draft; nothing saved.");
  if(region&&readBoundarySource(region)&&
      readBoundarySource(region).shapeDigest!==draft.sourceDigest)
    throw Error("The native Region diverged from its Atlas source.");
  const source={schemaVersion:BOUNDARY_SOURCE_VERSION,kind:draft.kind,
    coordinateSpace:"scene-image",
    nodes:draft.kind==="polygon"?draft.points.map(p=>({...p,
      x:p.x-imageOrigin.x,y:p.y-imageOrigin.y})):undefined,
    offsets:draft.kind==="grid"?clone(draft.offsets):undefined,
    wallIds:clone(draft.wallIds??[]),smoothing:draft.kind==="polygon"?
      draft.smoothing??0:0,shapeDigest:shapeDigest([shape])};
  const geography=validateGeographyFlag(draft.geography);
  if(checkpointAssociation!==null){
    const {checkpointId,expectedAtlasRevision}=checkpointAssociation;
    const atlas=readAtlas(scene);
    const checkpoint=atlas.checkpoints?.find(item=>item.id===checkpointId);
    const node=atlas.nodes?.find(item=>item.id===checkpoint?.nodeId);
    const point=node?toCanvasPoint(view,atlas,node):null;
    const offset=point?view.grid?.getOffset?.(point):null;
    if(!Number.isSafeInteger(expectedAtlasRevision)||atlas.revision!==expectedAtlasRevision||
        !checkpoint||!node||checkpointCategory(scene,checkpointId)!==geography?.kind||
        draft.kind!=="grid"||name!==checkpoint.name||
        shape.offsets.length!==1||
        shape.offsets[0].i!==offset?.i||shape.offsets[0].j!==offset?.j)
      throw Error("Checkpoint position or type changed during Territory confirmation. Reopen the offer.");
    const associations=territoryCheckpointLinks(scene);
    if(associations.some(item=>item.invalid))
      throw Error("Resolve invalid native Territory checkpoint flags before creating a link.");
    if(associations.some(item=>item.link?.checkpointId===checkpointId))
      throw Error("Checkpoint is already linked to a native Territory. Nothing was created.");
  }
  const flags={[MODULE_ID]:{
    atlas:{schemaVersion:1,linked:true},
    [GEOGRAPHY_FLAG]:geography,
    [BOUNDARY_SOURCE_FLAG]:source,
    ...(checkpointAssociation!==null?{
      [REGION_CHECKPOINT_FLAG]:{schemaVersion:1,checkpointId:checkpointAssociation.checkpointId}
    }:{})}};
  let saved;
  if(region){
    await region.update({...(shape===projectedShape?{shapes:[shape]}:{}),
      [`flags.${MODULE_ID}.${GEOGRAPHY_FLAG}`]:geography,
      [`flags.${MODULE_ID}.${BOUNDARY_SOURCE_FLAG}`]:source,
      ...(conversionBackup!==null?{
        [`flags.${MODULE_ID}.${GRID_CONVERSION_BACKUP_FLAG}`]:clone(conversionBackup)}:{})});
    saved=region;
  }else{
    const created=await scene.createEmbeddedDocuments("Region",[{name,shapes:[shape],
      flags,behaviors:[]}]);
    saved=created?.[0];
    if(!saved)throw Error("Foundry refused the native Region creation.");
  }
  atlasDebug("territory","Atlas Territory authored",{mode:draft.kind,
    edited:Boolean(region),controlCount:draft.kind==="polygon"?draft.points.length:draft.offsets.length,
    importedBlankWalls:draft.wallIds?.length??0},{level:"verbose"});
  return saved;
}

/** Rasterize outline drafts before native coverage review or save. */
export function territoryGridDraftFromBoundary(scene,draft,{view=globalThis.canvas}={}){
  if(draft.kind==="grid")return draft;
  const grid=view?.grid,d=view?.dimensions;
  if(!globalThis.foundry?.data?.GridShapeData||!view?.ready||view.scene?.id!==scene.id||
      grid?.isGridless||!["getOffsetRange","getCenterPoint","getShape"].every(k=>typeof grid?.[k]==="function")||
      ![d?.sceneX,d?.sceneY,d?.sceneWidth,d?.sceneHeight].every(Number.isFinite))
    throw Error("Territory outlines require a ready square or hex Scene with native Grid shapes.");
  const {points}=shapeForDraft(draft),boundary=[];
  for(let i=0;i<points.length;i+=2)boundary.push({x:points[i],y:points[i+1]});
  const xs=boundary.map(p=>p.x),ys=boundary.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys);
  const range=grid.getOffsetRange({x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y});
  if(!Array.isArray(range)||range.length!==4||!range.every(Number.isSafeInteger)||
      range[2]<=range[0]||range[3]<=range[1]||
      (range[2]-range[0])*(range[3]-range[1])>30000)
    throw Error("Draw a smaller Territory boundary to preview native cells.");
  const cell=grid.getShape();
  if(!Array.isArray(cell)||cell.length<3)throw Error("Native grid cell geometry is unavailable.");
  const offsets=[];
  for(let i=range[0];i<range[2];i++)for(let j=range[1];j<range[3];j++){
    const center=grid.getCenterPoint({i,j});
    if(!Number.isFinite(center?.x)||!Number.isFinite(center?.y))
      throw Error("Invalid native cell center.");
    if(center.x<d.sceneX||center.x>d.sceneX+d.sceneWidth||
        center.y<d.sceneY||center.y>d.sceneY+d.sceneHeight)continue;
    if(cellCoveredByBoundary(boundary.map(p=>({x:p.x-center.x,y:p.y-center.y})),cell)){
      offsets.push({i,j});
      if(offsets.length>MAX_TERRITORY_CELLS)
        throw Error("The drawn Territory covers more than 6,000 cells.");
    }
  }
  if(!offsets.length)throw Error("No grid cells have more than 50% coverage. Expand the boundary.");
  return {...draft,kind:"grid",points:[],offsets:validateGridOffsets([...new Map(
    [...(draft.offsets??[]),...offsets].map(cell=>[`${cell.i},${cell.j}`,cell])).values()])};
}
