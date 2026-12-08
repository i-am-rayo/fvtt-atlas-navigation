import {nativeRegionColorHex} from "./native-region-color.js";
/**
 * Explicit native Region edit transaction. Preflight every independent Foundry
 * document before writing; never mutate on read, infer manual edits as ours,
 * or claim atomicity across Region and RegionBehavior documents.
 */
import {readAtlas,MODULE_ID} from "./atlas-storage.js";
import {planSceneGeneratedRegion,listGeneratedRegions} from "./generated-region.js";
import {GENERATED_REGION_FLAG} from "./generated-region-model.js";
import {REGION_TRAVEL_PRESET_FLAG,TRAVEL_PRESET_SCHEMA_VERSION}
  from "./travel-preset-model.js";
import {readPreset,availableMovementActions,buildNativeMovementCostBehavior,
  nativeCostBehaviors,nativeCostSummary,editableManagedNativeCost,
  sameMovementCosts} from "./native-movement-cost.js";
import {roadAppearanceMode} from "./road-appearance.js";

const editing=new Set();
const copy=value=>structuredClone(value);
const managedCosts=summary=>summary.detail?.schemaVersion===1
  ?{[summary.detail.action]:summary.detail.multiplier}
  :summary.detail?.movementCosts??{};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const blockedBehavior="The native cost was manually edited, disabled, replaced or duplicated. Atlas will not overwrite it; review it in Foundry.";

function assertAccess(scene,regionId){
 const user=globalThis.game?.user;
 if(!user?.isGM||!scene?.canUserModify?.(user,"update")||
    !globalThis.canvas?.ready||globalThis.canvas.scene?.id!==scene.id)
  throw Error("Only a Scene-authorized GM on the active canvas can Edit Terrain.");
 const region=scene.regions?.get?.(regionId);
 if(!region?.canUserModify?.(user,"update"))
  throw Error("The native Terrain Region is unavailable or not editable.");
 return region;
}
export function captureGeneratedTerrainEdit(scene,regionId){
 const region=assertAccess(scene,regionId);
 const entry=listGeneratedRegions(scene).find(item=>item.id===regionId);
 if(!entry?.metadata||entry.invalid||entry.invalidPreset)
  throw Error("This Terrain has missing or invalid Atlas generation metadata.");
 return {
  id:region.id,sceneId:scene.id,atlasRevision:readAtlas(scene).revision,
  name:region.name,color:nativeRegionColorHex(region.color),presetId:entry.presetId,
  metadata:copy(entry.metadata),modified:entry.modified,
  nativeCost:copy(entry.nativeCost)
 };
}
function requireCurrent(scene,regionId,expected){
 const region=assertAccess(scene,regionId);
 const entry=listGeneratedRegions(scene).find(item=>item.id===regionId);
 if(!entry?.metadata||entry.invalid||entry.invalidPreset||
   expected?.id!==regionId||expected.sceneId!==scene.id||
   readAtlas(scene).revision!==expected.atlasRevision||
   region.name!==expected.name||nativeRegionColorHex(region.color)!==expected.color||
   entry.presetId!==expected.presetId||
   !equal(entry.metadata,expected.metadata)||
   !equal(entry.nativeCost,expected.nativeCost))
  throw Error("Terrain changed since Edit Terrain was opened. Reopen it; nothing was saved.");
 return {region,entry};
}
export async function saveEditedGeneratedTerrain(scene,regionId,settings,expected){
 if(editing.has(scene?.id+":"+regionId))
  throw Error("A Save Terrain operation is already in progress.");
 const key=scene.id+":"+regionId;
 editing.add(key);
 let stage="preflight",regionSaved=false;
 try{
  const {region,entry}=requireCurrent(scene,regionId,expected);
  const name=String(settings?.terrainName??"").trim();
  if(!name||name.length>120)
   throw Error("Terrain name must contain 1–120 characters.");
  if(settings.kind!==entry.metadata.kind||
     settings.roadId!==entry.metadata.roadId||
     settings.checkpointId!==entry.metadata.checkpointIds[0]||
     (entry.metadata.kind==="corridor"?settings.endCheckpointId!==entry.metadata.checkpointIds[1]:
       settings.endCheckpointId!==null))
   throw Error("Terrain coverage and Map Markers cannot change. Delete and recreate Terrain.");
  const width=Number(settings.widthCells);
  if(!Number.isFinite(width)||width<.25||width>3||
    Math.abs(width*4-Math.round(width*4))>1e-8)
   throw Error("Terrain radius or reach must be 0.25–3 cells in quarter-cell increments.");
  const widthChanged=width!==entry.metadata.widthCells;
  if(widthChanged&&entry.modified)
   throw Error("This Terrain's native shapes were manually edited. Atlas will not overwrite them.");
  const plan=planSceneGeneratedRegion(scene,{
   kind:entry.metadata.kind,roadId:entry.metadata.roadId,
   checkpointId:entry.metadata.checkpointIds[0],
   endCheckpointId:entry.metadata.kind==="corridor"?entry.metadata.checkpointIds[1]:null,
   widthCells:width
  });
  if(plan.expectedRevision!==expected.atlasRevision)
   throw Error("The Road changed while editing Terrain; reopen the window.");
  const atlas=readAtlas(scene),road=atlas.roads.find(item=>item.id===entry.metadata.roadId);
  if(!road)throw Error("This Terrain's Road no longer exists.");
  const preset=readPreset(settings.presetId);
  if(preset.mode!==roadAppearanceMode(road,
      globalThis.game.settings.get(MODULE_ID,"corridorTravelPresets")?.presets??[]))
   throw Error("Choose a Road type for this Road's category.");
  const actions=availableMovementActions();
  const costs=settings.movementCosts;
  if(!costs||typeof costs!=="object"||Array.isArray(costs)||
     Object.keys(costs).length!==actions.length||
     !actions.every(item=>Object.hasOwn(costs,item.id)&&
       Number.isFinite(costs[item.id])&&costs[item.id]>=.1&&costs[item.id]<=10))
   throw Error("Terrain has invalid or unsupported movement actions or costs.");
  const needsCost=Object.values(costs).some(value=>value!==1);
  const nextBehavior=needsCost?
    buildNativeMovementCostBehavior(preset.id,null,globalThis.CONFIG,copy(costs)):null;
  const currentCost=nativeCostSummary(region);
  if(currentCost.existing&&!editableManagedNativeCost(currentCost))
   throw Error(blockedBehavior);
  let oldPreset=null;
  if(entry.presetId){try{oldPreset=readPreset(entry.presetId);}catch{/* Historical preset: preserve native colour. */}}
  // A manually recoloured Region is authoritative. If the historical type no
  // longer exists, leave the native colour untouched rather than guessing.
  const actualColor=nativeRegionColorHex(region.color);
  const oldColor=nativeRegionColorHex(oldPreset?.color);
  const newColor=nativeRegionColorHex(preset.color);
  const autoColor=!!oldColor&&actualColor===oldColor;
  const colorPreserved=!autoColor&&!!oldColor&&newColor!==actualColor;
  const hasCostChange=currentCost.existing?
    !needsCost||!sameMovementCosts(managedCosts(currentCost),costs)||
      currentCost.detail.presetId!==preset.id:
    needsCost;
  // Embedded-document permissions and APIs must be validated before the
  // first native Region update, even for name and color-only changes.
  if(hasCostChange){
   if(currentCost.existing){
    const behavior=nativeCostBehaviors(region)[0];
    const permission=needsCost?"update":"delete";
    if(!behavior?.canUserModify?.(globalThis.game.user,permission))
     throw Error("Native Terrain cost Behavior cannot be "+(needsCost?"updated":"deleted")+".");
    if(typeof region[needsCost?"updateEmbeddedDocuments":"deleteEmbeddedDocuments"]!=="function")
     throw Error("Foundry cannot "+(needsCost?"update":"delete")+" the native cost Behavior.");
   }else if(needsCost&&typeof region.createEmbeddedDocuments!=="function")
    throw Error("Foundry cannot create the native cost Behavior.");
  }
  const patch={};
  if(name!==region.name)patch.name=name;
  if(widthChanged){
   patch.shapes=plan.shapes;
   patch["flags."+MODULE_ID+"."+GENERATED_REGION_FLAG]=plan.generatedRegion;
  }
  if(preset.id!==entry.presetId)
   patch["flags."+MODULE_ID+"."+REGION_TRAVEL_PRESET_FLAG]={
    schemaVersion:TRAVEL_PRESET_SCHEMA_VERSION,presetId:preset.id
   };
  if(autoColor&&actualColor!==newColor)patch.color=preset.color;
  // No writes before this point: all three authorities were preflighted.
  if(Object.keys(patch).length){
   stage="native Region update";
   await region.update(patch);
   regionSaved=true;
  }
  if(hasCostChange){
   stage="native RegionBehavior update";
   const after=nativeCostSummary(region);
   if(!equal(after,currentCost))
    throw Error("The native Behavior changed during Save; review it in Foundry.");
   if(after.existing&&!editableManagedNativeCost(after))throw Error(blockedBehavior);
   if(after.existing){
    const prior=nativeCostBehaviors(region)[0];
    if(!prior?.canUserModify?.(globalThis.game.user,needsCost?"update":"delete"))
     throw Error("Native Terrain cost Behavior permissions changed during Save.");
    if(!needsCost){
     if(typeof region.deleteEmbeddedDocuments!=="function")
      throw Error("Foundry cannot delete this native cost Behavior.");
     const result=await region.deleteEmbeddedDocuments("RegionBehavior",[prior.id]);
     if(!result?.length)throw Error("Foundry did not remove the neutralized Behavior.");
    }else{
     if(typeof region.updateEmbeddedDocuments!=="function")
      throw Error("Foundry cannot update the native cost Behavior.");
     const difficulties={...nextBehavior.system.difficulties};
     for(const id of Object.keys(managedCosts(after)))
      if(!Object.hasOwn(difficulties,id))difficulties[id]=1;
     const saved=await region.updateEmbeddedDocuments("RegionBehavior",[{
      _id:prior.id,name:nextBehavior.name,
      "system.difficulties":difficulties,
      ["flags."+MODULE_ID+".nativeMovementCost"]:
        nextBehavior.flags[MODULE_ID].nativeMovementCost
     }]);
     if(!saved?.length)throw Error("Foundry did not update the native cost Behavior.");
    }
   }else if(needsCost){
    if(typeof region.createEmbeddedDocuments!=="function")
     throw Error("Foundry cannot create the native cost Behavior.");
    const saved=await region.createEmbeddedDocuments("RegionBehavior",[nextBehavior]);
    if(saved?.length!==1)throw Error("Foundry did not create exactly one cost Behavior.");
   }
   const verified=nativeCostSummary(region);
   if(needsCost&&(!editableManagedNativeCost(verified)||
       verified.detail.presetId!==preset.id||
       !sameMovementCosts(managedCosts(verified),costs))||
      !needsCost&&verified.existing)
    throw Error("Foundry did not retain the requested native cost state.");
  }
  return {id:region.id,name,created:false,updated:true,colorPreserved};
 }catch(error){
  if(stage!=="preflight")
   throw Error("Terrain Save stopped during "+stage+". "+
    (regionSaved?"The native Region fields were already saved; "+
      "check the Region and Behavior before retrying. ":
      "Foundry may have partially applied this write; review its native Region state. ")+
    (error.message??String(error)));
  throw error;
 }finally{editing.delete(key);}
}
