import { addRoadCheckpoint, addIndependentCheckpoint, connectIndependentCheckpoint,
  detachCheckpointFromRoads, disconnectIndependentCheckpoint, relocateIndependentCheckpoint, editRoadCheckpoint, removeRoadCheckpoint,
  editCheckpointAppearance } from "./checkpoint-model.js";
import { addRoad, removeRoad, renameRoad, reshapeRoad, mergeRoadGroups, applyRoadGeometryEdit } from "./road-model.js";
import { anchorLegacyAtlas, upgradeAtlasRoadGroups, upgradeAtlasTravelPresets,
  upgradeAtlasRoadTextAppearance,upgradeAtlasRoadCostOverrides,
  validateRoadMovementCostOverrides,ROAD_COST_OVERRIDE_ATLAS_SCHEMA_VERSION,
  validateAtlas } from "./atlas-model.js";
import { validateRoadAppearance } from "./road-appearance.js";
import { TRAVEL_PRESET_SETTING, validateTravelPresets, validateTravelPresetId } from "./travel-preset-model.js";
import { ATLAS_FLAG, MODULE_ID, readAtlas } from "./atlas-storage.js";
import {losslessTerrainRoadSplit} from "./terrain-lossless-split.js";
import {readGeneratedTerrainEvidence} from "./generated-region-v2-model.js";
import {GENERATED_REGION_FLAG} from "./generated-region-model.js";
import {eligibleJourneyRecord,JOURNEY_JOURNAL_FLAG} from "./navigation-journey-journal.js";
import {terrainGraphReview} from "./terrain-graph-dependencies.js";
import { setRoadPlayerVisibility, setCheckpointPlayerVisibility }
  from "./player-visibility.js";
import {assertNoDeletedTerritoryCheckpoints} from "./territory-checkpoint-link.js";
import { attachIndependentCheckpointToRoadEndpoint,
  attachIndependentCheckpointsToRoad, roadCheckpointEditCandidates }
  from "./road-checkpoint-existing-attachments.js";

/**
 * Scene flag writes are revision-checked, but not atomic compare-and-swap.
 * Only one GM editing a given Scene at a time is supported at this stage.
 */
let terrainReviewHandler=null;
/** GM UI supplies native dialogs and an explicit v1 regenerate workflow. */
export function setTerrainRoadReviewHandler(handler){
 if(handler!==null&&typeof handler!=="function")
   throw Error("Terrain Road review handler must be a function.");
 terrainReviewHandler=handler;
}
async function saveChange(scene, expectedRevision, update,{reviewTerrain=false,deleteRegionIds=null}={}) {
  if (!globalThis.game?.user?.isGM || !scene?.canUserModify?.(game.user, "update")) {
    throw new Error("Only a GM with Scene update permission may edit roads.");
  }
  const previous = readAtlas(scene);
  if (previous.revision !== expectedRevision) {
    throw new Error("The atlas changed since you started editing. Reopen the Scene Atlas tab and try again.");
  }
  if (previous.revision >= Number.MAX_SAFE_INTEGER) {
    throw new Error("Atlas revision exceeded the safe limit.");
  }
  const updated = update(previous);
  const next = validateAtlas({ ...updated, revision: previous.revision + 1 });
  assertNoDeletedTerritoryCheckpoints(scene,previous,next);
  const changes=reviewTerrain?terrainGraphReview(scene,previous,next):[];
  const dangerous=changes.filter(item=>item.kind!=="update");
  if(dangerous.length){
    if(!terrainReviewHandler)
      throw Error("Terrain review is unavailable; Road was not changed.");
    const confirmed=await terrainReviewHandler({phase:"before",scene,changes:dangerous,
      previous,next,deleteRegionIds});
    if(confirmed!==true)throw Error("Road edit cancelled; nothing was changed.");
    if(readAtlas(scene).revision!==expectedRevision)
      throw Error("The atlas changed during Terrain review. Reopen the Road editor.");
  }
  await scene.setFlag(MODULE_ID, ATLAS_FLAG, next);
  const updates=changes.filter(item=>item.kind==="update");
  if(updates.length&&terrainReviewHandler){
    try{await terrainReviewHandler({phase:"after",scene,changes:updates,
      previous,next});}
    catch(error){
      globalThis.ui?.notifications?.warn?.(
        "Road saved, but the Terrain review failed: "+(error.message??String(error)));
    }
  }
  return next;
}

export function saveNewRoad(scene, { points, name, expectedRevision, idFactory, snapEndpoints,
  checkpointIds = [], presetId = null, appearance = null, playerVisible = false }) {
  const style = appearance === null ? null : validateRoadAppearance(appearance);
  if (presetId !== null) {
    validateTravelPresetId(presetId);
    const settings = validateTravelPresets(
      game.settings.get(MODULE_ID, TRAVEL_PRESET_SETTING));
    if (!settings.presets.some(preset => preset.id === presetId)) {
      throw new Error("Choose an existing world travel preset for the new road.");
    }
  }
  return saveChange(scene, expectedRevision, previous => {
    if (previous.schemaVersion === 1 && (previous.nodes.length || previous.segments.length)) {
      throw new Error("Anchor legacy roads before adding new ones.");
    }
    const local = previous.schemaVersion === 1 && !previous.nodes.length && !previous.segments.length
      ? anchorLegacyAtlas(previous, { x: 0, y: 0 }) : previous;
    const modern = local.schemaVersion === 2 && !local.nodes.length && !local.segments.length
      ? upgradeAtlasRoadGroups(local) : local;
    const created = addRoad(modern, { points, name, idFactory, snapEndpoints, checkpointIds });
    if (presetId === null && style === null && !playerVisible) return created;
    const upgraded = style !== null
      ? upgradeAtlasRoadTextAppearance(created)
      : upgradeAtlasTravelPresets(created);
    const newId = upgraded.roads.at(-1)?.id;
    return { ...upgraded, roads: upgraded.roads.map(road => road.id === newId
      ? { ...road,
        ...(presetId !== null ? { travelPresetId: presetId } : {}),
        ...(style !== null ? { appearance: style } : {}),
        ...(playerVisible ? { playerVisible: true } : {}) }
      : road) };
  });
}

export function saveReshapedRoad(scene, { segmentId, via, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    reshapeRoad(previous, { segmentId, via }),{reviewTerrain:true});
}

export function saveRenamedRoad(scene, { roadId, segmentId, name, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    renameRoad(previous, { roadId, segmentId, name }));
}

export function saveRemovedRoad(scene, { roadId, segmentId, expectedRevision,
  removeCheckpoints = false, deleteRegionIds = null }) {
  return saveChange(scene, expectedRevision, previous =>
    removeRoad(previous, { roadId, segmentId, removeCheckpoints }),{reviewTerrain:true,deleteRegionIds});
}

/**
 * Migrate only with a GM-confirmed current canvas origin while roads are
 * aligned to the background image. Never guess the original padding.
 */
export function saveAnchoredLegacyRoads(scene, { origin, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    anchorLegacyAtlas(previous, origin));
}

/** Explicit, lossless organizational migration; does not merge same-name roads. */
export function saveOrganizedRoads(scene, { expectedRevision }) {
  return saveChange(scene, expectedRevision, previous => upgradeAtlasRoadGroups(previous));
}

export function saveMergedRoads(scene, { keepRoadId, mergeRoadId, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    mergeRoadGroups(previous, { keepRoadId, mergeRoadId }),{reviewTerrain:true});
}

/** Read-only : exact Scene/revision Journey recovery would be invalidated by
 * any new Atlas revision, even a geometrically lossless junction. */
export function stagedJunctionJourneyBlocked(scene,revision=readAtlas(scene).revision){
  for(const journal of globalThis.game?.journal?.values?.()??globalThis.game?.journal?.contents??[]){
    const record=journal.getFlag?.(MODULE_ID,JOURNEY_JOURNAL_FLAG);
    if(record&&eligibleJourneyRecord(record,{
      sceneId:scene.id,tokenId:record.tokenId,atlasRevision:revision}))return true;
  }
  return false;
}

/** Apply only a reviewed sequence of geometry operations to one road. */
export function savePointEdits(scene, {
  roadId, operations, checkpointIds = [], idFactory, expectedRevision, stagedJunctions
}) {
  if(stagedJunctions!==undefined){
    if(roadId!==undefined||operations!==undefined||checkpointIds.length||
       !Array.isArray(stagedJunctions)||!stagedJunctions.length||stagedJunctions.length>20)
      throw Error("Choose only valid staged Road junctions.");
    return saveChange(scene,expectedRevision,previous=>{
      // A new Scene revision can invalidate approved Journey recovery even
      // when the Road's geometry is lossless. Preserve that authority; do not
      // rewrite any Journal or recalculate its approved path.
      if(stagedJunctionJourneyBlocked(scene,previous.revision))
        throw Error("Finish or explicitly end the recoverable Journey on this Scene before adding Road nodes.");
      const edited=stagedJunctions.reduce((atlas,{roadId,operation})=>{
        if(operation?.kind!=="create-junction")throw Error("Staged Terrain may only add a Road junction.");
        const next=applyRoadGeometryEdit(atlas,{roadId,operation});
        if(!losslessTerrainRoadSplit(atlas,next))
          throw Error("Staged Terrain junction would change the Road's path or length.");
        return next;
      },previous);
      // Existing valid Terrain evidence must still resolve after all splits.
      // Pure pass-through edits need no second Terrain-review dialog, but
      // ambiguity or a geometry-edge limit is not permission to corrupt it.
      for(const region of scene.regions?.values?.()??[]){
        const raw=region.getFlag?.(MODULE_ID,GENERATED_REGION_FLAG);
        if(raw?.schemaVersion!==2)continue;
        const before=readGeneratedTerrainEvidence(raw,previous);
        if(before&&!before.invalid&&!before.stale){
          const after=readGeneratedTerrainEvidence(raw,edited);
          if(!after||after.invalid||after.stale)
            throw Error("This junction would invalidate existing Terrain "+region.name+". "+(after?.reason??""));
        }
      }
      return edited;
    });
  }
  if (!Array.isArray(operations) || !operations.length || operations.length > 5000) {
    throw new Error("No valid point edits to save.");
  }
  return saveChange(scene, expectedRevision, previous => {
    const edited=operations.reduce((atlas, operation) =>
      applyRoadGeometryEdit(atlas, { roadId, operation }), previous);
    return checkpointIds.length
      ? attachIndependentCheckpointsToRoad(edited,{roadId,checkpointIds,idFactory})
      : edited;
  },{reviewTerrain:true});
}

/** One atomic versioned Scene flag write can add a checkpoint AND split an edge. */
export function saveNewCheckpoint(scene, {
  roadId, candidate, name, elevationMeters, expectedRevision, idFactory,
  appearance = null, playerVisible = false
}) {
  return saveChange(scene, expectedRevision, previous => {
    const created = addRoadCheckpoint(previous, { roadId, candidate, name, elevationMeters, idFactory });
    const id = created.checkpoints.at(-1)?.id;
    if (!id) throw Error("New checkpoint could not be identified.");
    const styled = appearance === null ? created
      : editCheckpointAppearance(created, { checkpointId: id, appearance });
    return playerVisible ? setCheckpointPlayerVisibility(styled, { checkpointId: id, visible: true }) : styled;
  });
}

/** One GM-confirmed image-local standalone Checkpoint in a guarded Scene write. */
export function saveNewIndependentCheckpoint(scene, {
  at, name, elevationMeters = null, expectedRevision, idFactory,
  appearance = null, playerVisible = false
}) {
  return saveChange(scene, expectedRevision, previous => {
    const created = addIndependentCheckpoint(previous, { at, name, elevationMeters, idFactory });
    const id = created.checkpoints.at(-1)?.id;
    if (!id) throw Error("New independent Checkpoint could not be identified.");
    const styled = appearance === null ? created
      : editCheckpointAppearance(created, { checkpointId: id, appearance });
    return playerVisible ? setCheckpointPlayerVisibility(styled, {
      checkpointId: id, visible: true
    }) : styled;
  });
}

export function saveConnectedIndependentCheckpoint(scene, {
  checkpointId, roadId, roadNodeId, expectedRevision, idFactory
}) {
  return saveChange(scene, expectedRevision, previous =>
    connectIndependentCheckpoint(previous, { checkpointId, roadId, roadNodeId, idFactory }),{reviewTerrain:true});
}

export function saveDetachedCheckpoint(scene,{checkpointId,expectedRevision,idFactory}){
  return saveChange(scene,expectedRevision,previous=>
    detachCheckpointFromRoads(previous,{checkpointId,idFactory}),{reviewTerrain:true});
}

export function saveDisconnectedIndependentCheckpoint(scene, {
  checkpointId, segmentId, expectedRevision
}) {
  return saveChange(scene, expectedRevision, previous =>
    disconnectIndependentCheckpoint(previous, { checkpointId, segmentId }),{reviewTerrain:true});
}

export function saveRelocatedIndependentCheckpoint(scene,{
  checkpointId,at,connection=null,idFactory,expectedRevision
}) {
  return saveChange(scene,expectedRevision,previous=>{
    if(!connection)return relocateIndependentCheckpoint(previous,{checkpointId,at});
    if(!Number.isFinite(connection.x)||!Number.isFinite(connection.y))
      throw Error("Selected Road attachment is no longer available.");
    if(Math.hypot(at.x-connection.x,at.y-connection.y)>14)
      throw Error("Selected Road attachment is too far from the destination.");
    if(connection.kind==="node"){
      const roadNode=previous.nodes.find(n=>n.id===connection.nodeId);
      if(!roadNode||roadNode.x!==connection.x||roadNode.y!==connection.y)
        throw Error("Road endpoint changed; review the connection again.");
      const edge=previous.segments.filter(s=>
        s.from===roadNode.id||s.to===roadNode.id);
      const incidentRoads=new Set(edge.map(s=>s.roadId));
      // Keep the v8.39.2 single-Road endpoint contract readable; when
      // multiple Roads meet, the GM MUST choose an explicit Road association.
      const selectedRoadId=connection.roadId??
        (incidentRoads.size===1?[...incidentRoads][0]:null);
      if(!incidentRoads.size||!incidentRoads.has(selectedRoadId))
        throw Error("Select a Road incident to this junction before connecting.");
      return attachIndependentCheckpointToRoadEndpoint(previous,{
        checkpointId,roadId:selectedRoadId,roadNodeId:roadNode.id
      });
    }
    if(connection.kind!=="edge"&&connection.kind!==undefined)
      throw Error("Unsupported Road attachment type.");
    const segment=previous.segments.find(s=>s.id===connection.segmentId);
    if(!segment)throw Error("Selected Road section is no longer available.");
    const checkpoint=previous.checkpoints?.find(c=>c.id===checkpointId);
    const node=previous.nodes.find(n=>n.id===checkpoint?.nodeId);
    if(!node)throw Error("Checkpoint Node no longer exists.");
    const snapped={x:connection.x,y:connection.y};
    const moved=node.x===snapped.x&&node.y===snapped.y
      ? previous : relocateIndependentCheckpoint(previous,{checkpointId,at:snapped});
    const candidate=roadCheckpointEditCandidates(moved,{roadId:segment.roadId})
      .find(c=>c.checkpointId===checkpointId&&
        c.segmentId===segment.id&&c.distance<0.01);
    if(!candidate)throw Error("Road attachment is ambiguous; move without connecting instead.");
    return attachIndependentCheckpointsToRoad(moved,{
      roadId:segment.roadId,checkpointIds:[checkpointId],idFactory
    });
  },{reviewTerrain:true});
}

export function saveEditedCheckpoint(scene, { checkpointId, name, elevationMeters, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    editRoadCheckpoint(previous, { checkpointId, name, elevationMeters }));
}

export function saveCheckpointAppearance(scene, { checkpointId, appearance, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    editCheckpointAppearance(previous, { checkpointId, appearance }));
}

/** One GM-reviewed save for the complete Shift-click checkpoint inspector. */
export function saveCheckpointPresentation(scene, {
  checkpointId, name, elevationMeters, appearance, playerVisible, expectedRevision
}) {
  return saveChange(scene, expectedRevision, previous => {
    const named = editRoadCheckpoint(previous, { checkpointId, name, elevationMeters });
    const styled = editCheckpointAppearance(named, { checkpointId, appearance });
    return setCheckpointPlayerVisibility(styled, { checkpointId, visible: playerVisible });
  });
}

export function saveRoadPlayerVisibility(scene, { roadId, visible, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    setRoadPlayerVisibility(previous, { roadId, visible }));
}

export function saveCheckpointPlayerVisibility(scene, { checkpointId, visible, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    setCheckpointPlayerVisibility(previous, { checkpointId, visible }));
}

export function saveRemovedCheckpoint(scene, { checkpointId, expectedRevision }) {
  return saveChange(scene, expectedRevision, previous =>
    removeRoadCheckpoint(previous, { checkpointId }));
}

/** A GM-reviewed set of checkpoint removals is one Scene-flag revision. */
export function saveRemovedCheckpoints(scene, { checkpointIds, expectedRevision }) {
  if(!Array.isArray(checkpointIds) || !checkpointIds.length ||
      new Set(checkpointIds).size!==checkpointIds.length)
    throw new Error("Choose distinct checkpoints to delete.");
  return saveChange(scene,expectedRevision,previous=>
    checkpointIds.reduce((current,checkpointId)=>
      removeRoadCheckpoint(current,{checkpointId}),previous));
}

/**
 * First assignment explicitly upgrades a v3/v4 atlas to v5. Preset IDs are
 * stable world references; deleting/renaming a preset never rewrites roads.
 */
export async function saveRoadTravelPreset(scene, { roadId, presetId = null, expectedRevision }) {
  if (presetId !== null) {
    validateTravelPresetId(presetId);
    const settings = validateTravelPresets(
      game.settings.get(MODULE_ID, TRAVEL_PRESET_SETTING));
    if (!settings.presets.some(p => p.id === presetId)) {
      throw new Error("Choose an existing world travel preset.");
    }
  }
  return saveChange(scene, expectedRevision, previous => {
    const current = upgradeAtlasTravelPresets(previous);
    if (!current.roads.some(road => road.id === roadId)) {
      throw new Error("The named road no longer exists.");
    }
    return {
      ...current,
      roads: current.roads.map(road => road.id === roadId
        ? { ...road, travelPresetId: presetId } : road)
    };
  });
}

/** Save a complete Shift-click road inspector in one revision-checked flag update. */
export function saveRoadPresentation(scene, {
  roadId, name, appearance, playerVisible, expectedRevision
}) {
  const style = appearance === null ? null : validateRoadAppearance(appearance);
  return saveChange(scene, expectedRevision, previous => {
    if (!previous.roads?.some(road => road.id === roadId)) {
      throw new Error("The named road no longer exists.");
    }
    const named = renameRoad(previous, { roadId, name });
    const current = upgradeAtlasRoadTextAppearance(named);
    const styled = { ...current, roads: current.roads.map(road =>
      road.id === roadId ? { ...road, appearance: style } : road) };
    return setRoadPlayerVisibility(styled, { roadId, visible: playerVisible });
  });
}

/** Save the full Road Settings form in one revision-checked Scene flag update.
 * Keeping travel preset alongside the road's name and appearance avoids an
 * intermediate Scene update overwriting or obscuring a staged selection.
 */
export function saveRoadSettings(scene, {
  roadId, name, appearance, playerVisible, presetId = null,
  movementCostOverrides=undefined,expectedRevision
}) {
  const style=appearance===null?null:validateRoadAppearance(appearance);
  const presets=validateTravelPresets(game.settings.get(MODULE_ID,TRAVEL_PRESET_SETTING));
  const type=presetId===null?null:presets.presets.find(preset=>preset.id===presetId);
  if(presetId!==null){
    validateTravelPresetId(presetId);
    if(!type)throw Error("Choose an existing World travel preset.");
  }
  const supplied=movementCostOverrides===undefined?undefined:
    validateRoadMovementCostOverrides(movementCostOverrides);
  const normalized=supplied===undefined?undefined:
    validateRoadMovementCostOverrides(Object.fromEntries(
      Object.entries(supplied).filter(([id,cost])=>
        cost!==(type?.movementCosts?.[id]??type?.movementCostMultiplier??1))));
  return saveChange(scene,expectedRevision,previous=>{
    if(!previous.roads?.some(road=>road.id===roadId))
      throw Error("This road no longer exists.");
    const named=renameRoad(previous,{roadId,name});
    const styled=upgradeAtlasRoadTextAppearance(named);
    const visible=setRoadPlayerVisibility({ ...styled,roads:styled.roads.map(road=>
      road.id===roadId?{...road,appearance:style}:road) },
      {roadId,visible:playerVisible});
    const current=upgradeAtlasTravelPresets(visible);
    // Only a deliberate Road override Save may upgrade a legacy Scene.
    // A plain Road Save does not add v11 fields to earlier schemas.
    const persistOverrides=normalized!==undefined&&(
      current.schemaVersion===ROAD_COST_OVERRIDE_ATLAS_SCHEMA_VERSION||
      Object.keys(normalized).length>0);
    const writable=persistOverrides?upgradeAtlasRoadCostOverrides(current):current;
    return { ...writable,roads:writable.roads.map(road=>road.id===roadId
      ? {...road,travelPresetId:presetId,
        ...(persistOverrides?{movementCostOverrides:normalized}:{})}:road) };
  });
}

/** Only this single GM request may migrate the Scene flag to v6. */
export function saveRoadAppearance(scene, { roadId, appearance, expectedRevision }) {
  const value = appearance === null ? null : validateRoadAppearance(appearance);
  return saveChange(scene, expectedRevision, previous => {
    if (!previous.roads?.some(road => road.id === roadId)) {
      throw new Error("The named road no longer exists.");
    }
    // A reset on an older Scene is already a no-op; preserve its schema.
    if (value === null && previous.schemaVersion < 6) return previous;
    const current = upgradeAtlasRoadTextAppearance(previous);
    return { ...current, roads: current.roads.map(road =>
      road.id === roadId ? { ...road, appearance: value } : road) };
  });
}
