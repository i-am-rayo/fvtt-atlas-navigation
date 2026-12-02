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
export function registerTerritoryPresets(){
 game.settings.register(MODULE_ID,TERRITORY_PRESET_SETTING,{name:"Atlas Territory Presets",scope:"world",config:false,type:Object,default:defaultTerritoryPresets()});
}
