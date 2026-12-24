/** Road deletion is the explicit exception to the preserve-native-Terrain rule.
 * Preview using the same graph operation and read-only dependency classifier as
 * the writer. Only confirmed, unmodified generated Regions owned by the Road
 * are eligible for native deletion; coverage is not ownership. */
import {readAtlas} from "./atlas-storage.js";
import {removeRoad} from "./road-model.js";
import {terrainGraphReview} from "./terrain-graph-dependencies.js";
import {listGeneratedRegions} from "./region-native-read.js";

export function roadDeletionTerrainGroups(scene,atlas,roadId){
  const next=removeRoad(atlas,{roadId,segmentId:roadId,removeCheckpoints:true});
  const affected=new Set(terrainGraphReview(scene,atlas,next).map(item=>item.regionId));
  const deletable=[],retained=[];
  for(const entry of listGeneratedRegions(scene)){
    const owned=entry.metadata?.roadId===roadId;
    if(!owned&&!affected.has(entry.id))continue;
    (owned&&!entry.modified&&!entry.invalid?deletable:retained).push(entry);
  }
  return {deletable,retained};
}

function evidence(entries){
  return entries.map(({id,name,metadata,modified,invalid})=>
    ({id,name,metadata,modified,invalid})).sort((a,b)=>a.id.localeCompare(b.id));
}
export function sameRoadDeletionTerrainGroups(a,b){
  return ["deletable","retained"].every(key=>
    JSON.stringify(evidence(a[key]))===JSON.stringify(evidence(b[key])));
}

/** Check native provenance again after the graph commit / final review.
 * Native modifications are not covered by the Scene Atlas revision. */
export async function deleteConfirmedRoadTerrain(scene,roadId,confirmed){
  if(!confirmed.length)return;
  if(!globalThis.game?.user?.isGM||!scene?.canUserModify?.(game.user,"update"))
    throw Error("Only a GM with Scene update permission may delete generated Terrain.");
  if(readAtlas(scene).roads.some(road=>road.id===roadId))
    throw Error("Commit the confirmed Road deletion before deleting its Terrain.");
  const current=listGeneratedRegions(scene).filter(entry=>
    entry.metadata?.roadId===roadId&&!entry.modified&&!entry.invalid&&
    confirmed.some(item=>item.id===entry.id));
  if(JSON.stringify(evidence(current))!==JSON.stringify(evidence(confirmed)))
    throw Error("Confirmed Terrain changed; no native Terrain Regions were deleted.");
  await scene.deleteEmbeddedDocuments("Region",confirmed.map(item=>item.id));
}
