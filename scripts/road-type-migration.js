import {MODULE_ID,ATLAS_FLAG} from "./atlas-storage.js";
import {validateAtlas} from "./atlas-model.js";
import {serializeRoadSettingsSave} from "./road-settings-save-queue.js";
import {TRAVEL_PRESET_SETTING,REGION_TRAVEL_PRESET_FLAG,
  validateRegionTravelFlag,validateTravelPresets} from "./travel-preset-model.js";
import {planRoadTypeMigration,migrateRoadTypeAtlasFlag,
  migrateRoadTypeRegionFlag,pruneUnusedLegacyRoadTypes,
  legacyRoadTypes} from "./road-type-migration-model.js";
const clone=value=>value==null?null:structuredClone(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const regionsFor=scene=>scene?.regions?.contents??
  [...(scene?.regions?.values?.()??[])];
const behaviorsFor=region=>region?.behaviors?.contents??
  [...(region?.behaviors?.values?.()??[])];
const checkGM=()=>{
  if(!globalThis.game?.user?.isGM)throw Error("Only the GM may migrate Road types.");
};
/** Snapshot is read-only. Every inaccessible Scene is reported, never inferred
 * as having zero Road/Region references. No native property is read to WRITE. */
export function captureRoadTypeMigration(){
  checkGM();
  const catalog=clone(game.settings.get(MODULE_ID,TRAVEL_PRESET_SETTING));
  validateTravelPresets(catalog);
  const scenes=[],skipped=[];
  for(const scene of game.scenes??[]){
    const name=scene.name??scene.id;
    try{
      if(scene.testUserPermission?.(game.user,"OBSERVER")===false)
        throw Error("No Scene read permission");
      const raw=clone(scene.getFlag(MODULE_ID,ATLAS_FLAG));
      if(raw)validateAtlas(raw);
      const regions=[];
      for(const region of regionsFor(scene)){
        const flag=clone(region.getFlag(MODULE_ID,REGION_TRAVEL_PRESET_FLAG));
        if(flag)validateRegionTravelFlag(flag);
        const behaviors=behaviorsFor(region).map(behavior=>({
          id:behavior.id,flag:clone(behavior.getFlag(MODULE_ID,"nativeMovementCost"))
        }));
        regions.push({id:region.id,name:region.name,flag,behaviors});
      }
      scenes.push({id:scene.id,name,atlas:raw,regions});
    }catch(error){
      skipped.push(name+" — "+(error.message??String(error)));
    }
  }
  return {catalog,scenes,skipped};
}
/** Executable only after an explicit GM backup/opt-out and Apply. The passed
 * plan is a detached snapshot. Check all revisions BEFORE the first write;
 * then recheck each individual record immediately before touching it.
 * Serialized client writes mitigate local overlap, not concurrent GMs. */
export async function applyRoadTypeMigration(plan,{backupAcknowledged=false}={}){
  checkGM();
  if(!backupAcknowledged)throw Error("Download the backup or explicitly opt out first.");
  const result={catalogWritten:false,sceneRoads:0,regionAssociations:0,
    oldTypesRemoved:0,remainingLegacyIds:[],failed:null,partial:false};
  let wrote=false;
  try{
    const latest=captureRoadTypeMigration();
    if(!same(latest.catalog,plan.sourceCatalog)||
       !same(latest.scenes,plan.sourceScenes)||
       !same(latest.skipped,plan.skipped))
      throw Error("World/Scene/Region data changed since preview. Reopen and download a fresh backup.");
    if(latest.skipped.length)
      throw Error("One or more Scenes cannot be read. Resolve access and reopen the preview before applying; overlapping historical IDs cannot safely migrate while references are unknown.");
    const idToScene=new Map([...(game.scenes??[])].map(scene=>[scene.id,scene]));
    // Fail closed on a missing or unauthorized writable document, without
    // committing a catalogue that no Scene can yet reference.
    for(const update of plan.updates){
      const scene=idToScene.get(update.sceneId);
      if(!scene?.canUserModify?.(game.user,"update"))
        throw Error("No write permission for Scene: "+update.sceneName);
      for(const regionId of update.regionIds){
        const region=scene.regions?.get?.(regionId)??regionsFor(scene)
          .find(value=>value.id===regionId);
        if(!region?.canUserModify?.(game.user,"update"))
          throw Error("No permission to update Atlas association for Region: "+regionId);
      }
    }
    const original=validateTravelPresets(plan.sourceCatalog);
    const newCatalog=validateTravelPresets(plan.catalogNext);
    if(same(plan.sourceCatalog,newCatalog)&&!plan.updates.length){
      result.remainingLegacyIds=legacyRoadTypes(original).map(p=>p.id);
      return result; // idempotent: zero writes when already fully applied.
    }
    if(legacyRoadTypes(original).length===0&&
        Object.keys(plan.mapping).length===0)return result;
    await game.settings.set(MODULE_ID,TRAVEL_PRESET_SETTING,newCatalog);
    wrote=true;result.catalogWritten=true;
    for(const update of plan.updates){
      const scene=idToScene.get(update.sceneId);
      const snapshot=plan.sourceScenes.find(item=>item.id===update.sceneId);
      await serializeRoadSettingsSave(scene,async()=>{
        if(!scene.canUserModify?.(game.user,"update"))
          throw Error("Scene permissions changed during migration: "+update.sceneName);
        if(update.roadIds.length){
          const raw=clone(scene.getFlag(MODULE_ID,ATLAS_FLAG));
          if(!same(raw,snapshot.atlas)||raw?.revision!==update.expectedRevision)
            throw Error("Scene Atlas changed during migration: "+update.sceneName);
          const transformed=migrateRoadTypeAtlasFlag(raw,plan.mapping);
          const next=validateAtlas(transformed.atlas);
          // The native Scene flag is the only Scene write target; all other
          // Atlas records, graph, and unrelated Scene flags remain unchanged.
          await scene.setFlag(MODULE_ID,ATLAS_FLAG,next);
          result.sceneRoads+=transformed.changed;
        }
        for(const regionId of update.regionIds){
          const record=snapshot.regions.find(value=>value.id===regionId);
          const region=scene.regions?.get?.(regionId)??regionsFor(scene)
            .find(value=>value.id===regionId);
          if(!region?.canUserModify?.(game.user,"update"))
            throw Error("Region changed or permission lost during migration: "+regionId);
          const previous=clone(region.getFlag(MODULE_ID,REGION_TRAVEL_PRESET_FLAG));
          if(!same(previous,record?.flag))
            throw Error("Region association changed during migration: "+regionId);
          const updated=migrateRoadTypeRegionFlag(previous,plan.mapping);
          if(updated.changed){
            await region.setFlag(MODULE_ID,REGION_TRAVEL_PRESET_FLAG,updated.flag);
            result.regionAssociations++;
          }
        }
      });
    }
    const after=captureRoadTypeMigration();
    // Behavior provenance remains part of references and is never written.
    const remaining=new Set();
    for(const scene of after.scenes){
      for(const road of scene.atlas?.roads??[])if(road.travelPresetId)remaining.add(road.travelPresetId);
      for(const region of scene.regions){
        if(region.flag?.presetId)remaining.add(region.flag.presetId);
        for(const behavior of region.behaviors??[])
          if(behavior.flag?.presetId)remaining.add(behavior.flag.presetId);
      }
    }
    if(after.skipped.length!==plan.skipped.length||
       !after.skipped.every((item,i)=>item===plan.skipped[i]))
      throw Error("Readable Scene set changed during migration; legacy presets retained.");
    if(!same(after.catalog,newCatalog))
      throw Error("The World catalogue changed during migration. Legacy presets retained.");
    const pruned=pruneUnusedLegacyRoadTypes(newCatalog,remaining,{
      hasSkipped:after.skipped.length>0});
    result.oldTypesRemoved=newCatalog.presets.length-pruned.presets.length;
    if(result.oldTypesRemoved){
      await game.settings.set(MODULE_ID,TRAVEL_PRESET_SETTING,pruned);
    }
    result.remainingLegacyIds=legacyRoadTypes(pruned).map(p=>p.id);
    return result;
  }catch(error){
    result.failed=error.message??String(error);
    result.partial=wrote||result.sceneRoads>0||result.regionAssociations>0;
    const failure=new Error("Road type migration halted: "+result.failed+
      (result.partial?" Some writes committed; use the downloaded backup to reconcile.":" No migration writes were made."));
    failure.report=result;
    throw failure;
  }
}
export function roadTypeMigrationBackupPayload(plan){
  return JSON.stringify({...plan.backup,mapping:plan.mapping,preview:plan.rows},
    null,2)+"\n";
}
