import {MODULE_ID} from "./atlas-storage.js";
import {defaultTerritoryPresets,validateTerritoryPresets,validateTerritoryAppearance} from "./territory-appearance-model.js";
export const TERRITORY_APPEARANCE_FLAG="territoryAppearance";
export const TERRITORY_PRESET_SETTING="territoryAppearancePresets";
export function readTerritoryAppearance(region){
 const raw=region?.getFlag?.(MODULE_ID,TERRITORY_APPEARANCE_FLAG);
 return raw==null?null:validateTerritoryAppearance(raw);
}
export function readTerritoryPresets(){
 return validateTerritoryPresets(globalThis.game?.settings?.get?.(MODULE_ID,TERRITORY_PRESET_SETTING)??defaultTerritoryPresets());
}
export function registerTerritoryPresets(onChange){
 game.settings.register(MODULE_ID,TERRITORY_PRESET_SETTING,{name:"Atlas Territory Presets",scope:"world",config:false,type:Object,default:defaultTerritoryPresets(),onChange});
}

let pendingWrite=Promise.resolve();
export async function saveTerritoryPresets(baseline,next){
 const expected=validateTerritoryPresets(baseline),value=validateTerritoryPresets(next);
 const operation=pendingWrite.then(async()=>{
  if(!globalThis.game?.user?.isGM)throw Error("GM permission required.");
  if(JSON.stringify(readTerritoryPresets())!==JSON.stringify(expected))
   throw Error("Territory presets changed. Reopen the editor and review your changes.");
  await game.settings.set(MODULE_ID,TERRITORY_PRESET_SETTING,value);
  return value;
 });
 pendingWrite=operation.catch(()=>{});
 return operation;
}
