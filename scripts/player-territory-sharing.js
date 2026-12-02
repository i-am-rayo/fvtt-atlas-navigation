/** Explicit, per-native-Region permission for a player-facing map outline.
 * The separately approved public Journey name controls player label text. */
import {MODULE_ID} from "./atlas-storage.js";
import {readRegionAtlasLink} from "./region-atlas.js";
import {readRegionGeography} from "./territory-geography-storage.js";
import {readPublicTerritory} from "./region-narration.js";

export const PLAYER_TERRITORY_FLAG="playerTerritory";
export const PLAYER_TERRITORY_SCHEMA=1;
const KINDS=new Set(["continent","area","city","town","village","settlement"]);

export function validatePlayerTerritorySharing(value){
  if(value==null)return null;
  if(!value||typeof value!=="object"||Array.isArray(value)||
      Object.keys(value).sort().join(",")!=="schemaVersion,visible"||
      value.schemaVersion!==PLAYER_TERRITORY_SCHEMA||value.visible!==true)
    throw Error("Unsupported player Territory sharing permission; no data was changed.");
  return {schemaVersion:PLAYER_TERRITORY_SCHEMA,visible:true};
}

// Inspect native shape types. Foundry also exposes rendered polygons for Grid
// shapes, so region.polygons cannot distinguish the authoring model.
export function isGridExplorationTerritory(region){
  const shapes=Array.from(region?.shapes??[]);
  return shapes.length>0&&shapes.every(shape=>shape?.type==="grid");
}

export function readPlayerTerritorySharing(region){
  return validatePlayerTerritorySharing(region?.getFlag?.(MODULE_ID,PLAYER_TERRITORY_FLAG));
}

/** The projection contains neither native Region names nor unpublished labels,
 * parentage, Road corrections, native Shapes or Behavior metadata. */
export function listPlayerTerritories(scene){
  const result=[];
  for(const region of scene?.regions?.values?.()??[]){
    if(region.hidden===true||region.parent?.id!==scene.id)continue;
    try{
      if(!isGridExplorationTerritory(region)||!readPlayerTerritorySharing(region)||!readRegionAtlasLink(region))continue;
      const geography=readRegionGeography(region);
      if(!KINDS.has(geography?.kind))continue;
      const publicName=readPublicTerritory(region)?.label??null;
      result.push({id:region.id,name:publicName??"",publicName,
        linked:true,invalid:false,playerShared:true,geography:{kind:geography.kind}});
    }catch{/* Unknown metadata must not publish native geometry or labels. */}
  }
  return result.sort((a,b)=>a.id.localeCompare(b.id));
}

/** Exact-snapshot, GM-authorized write of one permission flag only. */
export function preparePlayerTerritorySharing(scene,regionId,{visible,expected,
  expectedName,expectedHidden,geography}={}){
  const user=globalThis.game?.user;
  if(!user?.isGM||!scene?.canUserModify?.(user,"update"))
    throw Error("Only a Scene-authorized GM may share Territory boundaries.");
  const region=scene.regions?.get?.(regionId);
  if(!region||region.parent?.id!==scene.id||
      !region.canUserModify?.(user,"update"))
    throw Error("The native Territory is unavailable or not editable.");
  if(typeof visible!=="boolean"||expected===undefined||
      typeof expectedName!=="string"||typeof expectedHidden!=="boolean")
    throw Error("Reopen this Territory's sharing control before saving.");
  const prior=readPlayerTerritorySharing(region);
  if(JSON.stringify(prior)!==JSON.stringify(validatePlayerTerritorySharing(expected))||
      region.name!==expectedName||(region.hidden===true)!==expectedHidden)
    throw Error("This native Territory changed. Reopen sharing before saving.");
  if(visible){
    if(region.hidden===true||!readRegionAtlasLink(region)||
        !KINDS.has((geography===undefined?readRegionGeography(region):geography)?.kind)||!isGridExplorationTerritory(region))
      throw Error("Only visible, Atlas-linked, classified Hex/Grid Territories can be shared.");
  }
  return {region,prior,next:visible?{schemaVersion:PLAYER_TERRITORY_SCHEMA,visible:true}:null};
}
export async function savePlayerTerritorySharing(scene,regionId,options){
  const {region,prior,next}=preparePlayerTerritorySharing(scene,regionId,{...options,geography:undefined});
  if(next&&!prior)await region.setFlag(MODULE_ID,PLAYER_TERRITORY_FLAG,next);
  else if(!next&&prior)await region.unsetFlag(MODULE_ID,PLAYER_TERRITORY_FLAG);
  return Boolean(prior)!==Boolean(next);
}
