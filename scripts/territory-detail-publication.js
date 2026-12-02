import {MODULE_ID} from "./atlas-storage.js";
import {readRegionGeography} from "./territory-geography-storage.js";
import {readPublicTerritory} from "./region-narration.js";
import {readPlayerTerritorySharing} from "./player-territory-sharing.js";
import {measureTerritoryArea,formatTerritoryArea} from "./territory-native-area.js";
export const TERRITORY_DETAILS_FLAG="territoryPublicDetails";
export function validateTerritoryDetails(value){
 if(value==null)return null;
 if(value.schemaVersion!==1||Object.keys(value).sort().join(",")!=="area,parent,schemaVersion"||
 typeof value.parent!=="boolean"||typeof value.area!=="boolean")throw Error("Unsupported Territory detail publication.");
 return {schemaVersion:1,parent:value.parent,area:value.area};
}
export function readTerritoryDetails(region){
 return validateTerritoryDetails(region?.getFlag?.(MODULE_ID,TERRITORY_DETAILS_FLAG));
}
// Full area is an explicit disclosure of total extent, not a discovery grant.
// Parent identity is sourced solely from its separately approved public name.
export function publishedTerritoryDetails(scene,region){
 try{
  const permission=readTerritoryDetails(region);
  if(!permission||region.hidden===true||!readPlayerTerritorySharing(region)||!readPublicTerritory(region))return {};
  const result={};
  if(permission.parent){
   const parent=scene.regions?.get?.(readRegionGeography(region)?.parentRegionId);
   if(parent&&parent.hidden!==true&&parent.parent?.id===scene.id&&readPlayerTerritorySharing(parent))
    result.parent=readPublicTerritory(parent)?.label??undefined;
  }
  if(permission.area){
   const measured=measureTerritoryArea(region,scene);
   if(measured)result.area=formatTerritoryArea(measured);
  }
  return result;
 }catch{return {};}
}
