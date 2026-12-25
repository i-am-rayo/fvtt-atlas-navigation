import {readAtlas} from "./atlas-storage.js";
import {readGeneratedTerrainEvidence,validateGeneratedTerrainV2,terrainV2ShapeSignature,planStoredTerrainV2} from "./generated-region-v2-model.js";
import {buildGeneratedRegionPlan} from "./generated-region-model.js";
import {sceneImageOrigin} from "./road-coordinates.js";
import {nativeRegionColorHex} from "./native-region-color.js";
/**
 * Foundry v14 native Region read adapter for Atlas generated-Region listings
 * and visual surface projections. No document writes or changes to native
 * shapes, elevation, Levels, colors, or Region Behaviors occur here.
 */
import { MODULE_ID } from "./atlas-storage.js";
import { GENERATED_REGION_FLAG, shapeSignature,
  validateGeneratedRegionFlag } from "./generated-region-model.js";
import { REGION_TRAVEL_PRESET_FLAG, validateRegionTravelFlag }
  from "./travel-preset-model.js";
import { nativeCostSummary } from "./native-movement-cost.js";
import { routingPriority, REGION_ROUTING_PRIORITY_FLAG,
  REGION_ROUTING_ORDER_FLAG } from "./navigation-terrain.js";
import { projectRoadSurfaceRegions } from "./region-surface-model.js";

export function listGeneratedRegions(scene) {
  let atlas=null;
  try{atlas=readAtlas(scene);}catch{/* Unavailable graph is not a write. */}
  return Array.from(scene?.regions?.values?.() ?? [], region => {
    const raw=region.getFlag(MODULE_ID,GENERATED_REGION_FLAG);
    let metadata=null,invalid=false,outOfDate=false;
    try{
      metadata=raw?.schemaVersion===2?
        validateGeneratedTerrainV2(raw):validateGeneratedRegionFlag(raw);
    }catch{invalid=true;}
    if(metadata?.schemaVersion===2&&!atlas)outOfDate=true;
    if(metadata&&atlas){
      try{
        const evidence=readGeneratedTerrainEvidence(raw,atlas);
        outOfDate=!!(evidence?.stale||evidence?.invalid);
        const view=globalThis.canvas;
        if(!outOfDate&&raw.schemaVersion===2&&
           ((Number.isFinite(scene.grid?.size)&&scene.grid.size!==raw.gridSize)||
            (raw.areaShape==="grid"&&scene.grid?.type===(globalThis.CONST?.GRID_TYPES?.GRIDLESS??0))))
          outOfDate=true;
        if(!outOfDate&&view?.ready&&view.scene?.id===scene.id&&
           Number.isFinite(scene.grid?.size)&&scene.grid.size>0){
          const origin=sceneImageOrigin(view);
          const current=raw.schemaVersion===2?
            planStoredTerrainV2(atlas,raw,scene.grid.size,{origin,grid:view.grid}):
            buildGeneratedRegionPlan(atlas,{
            kind:raw.kind,roadId:raw.roadId,
            checkpointId:raw.checkpointIds[0],
            endCheckpointId:raw.kind==="corridor"?raw.checkpointIds[1]:null,
            widthCells:raw.widthCells,gridSize:scene.grid.size,
            origin
          });
          outOfDate=current.generatedRegion.shapeSignature!==raw.shapeSignature;
        }
      }catch{outOfDate=true;}
    }
    let presetId = null, invalidPreset = false;
    try {
      presetId = validateRegionTravelFlag(
        region.getFlag(MODULE_ID, REGION_TRAVEL_PRESET_FLAG))?.presetId ?? null;
    } catch { invalidPreset = true; }
    let modified=false;
    if(metadata)try{
      const signature=metadata.schemaVersion===2?terrainV2ShapeSignature:shapeSignature;
      modified=signature(region.shapes??[])!==metadata.shapeSignature;
    }catch{modified=true;}
    return {
      id: region.id, name: region.name, color: nativeRegionColorHex(region.color),
      metadata, invalid, outOfDate, presetId, invalidPreset,
      priority: routingPriority(region.getFlag(MODULE_ID, REGION_ROUTING_PRIORITY_FLAG)),
      nativeCost: nativeCostSummary(region),
      modified
    };
  }).filter(region => region.metadata || region.invalid);
}

/** Copy public Region shape data before handing it to pure visual modeling. */
function readShapeData(shape) {
  const data = typeof shape?.toObject === "function" ? shape.toObject() : shape;
  if (!data || typeof data !== "object") return data;
  return {
    ...data,
    ...(data.origin ? {origin: {...data.origin}} : {}),
    ...(Array.isArray(data.points) ? {points: [...data.points]} : {})
  };
}

/**
 * Observe native Region geometry and Atlas's descriptive preset association.
 * Preserve existing overlay filtering/order semantics. A Region's actual
 * movement behavior remains native and is never inferred from its color.
 */
export function sceneRoadSurfaces(scene, presets) {
  const readouts = Array.from(scene?.regions?.contents ?? [], region => ({
    id: region.id,
    shapes: Array.from(region.shapes ?? [], readShapeData),
    presetId: region.getFlag?.(MODULE_ID, REGION_TRAVEL_PRESET_FLAG)?.presetId,
    priority: region.getFlag?.(MODULE_ID, REGION_ROUTING_PRIORITY_FLAG)
  }));
  const order = scene?.getFlag?.(MODULE_ID, REGION_ROUTING_ORDER_FLAG) ?? null;
  return projectRoadSurfaceRegions(readouts, presets, order);
}
