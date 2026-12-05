import {legacyDefaultTravelPresets,defaultTravelPresets,validateTravelPresets}
  from "./travel-preset-model.js";
import {compareAtlasLabels} from "./settings-select.js";

/** Historical IDs are intentionally retained until PO accepts a real-data
 * migration. Duplicate identifiers (water-calm, water-rough, air-turbulent)
 * are treated as updates, not as extra catalogue entries. */
const LAND_MAP=Object.freeze({
  "land-stone":"land-plains-paved-road",
  "land-gravel":"land-plains-road",
  "land-dirt":"land-plains-trail",
  "land-forest":"land-forest-trail",
  "land-muddy-trail":"land-swamp-trail",
  "land-grassland":"land-plains-open-terrain",
  "land-desert-dunes":"land-desert-open-terrain",
  "land-beach-sand":"land-desert-open-terrain",
  "land-rocky-scree":"land-mountain-open-terrain",
  "land-snowfield":"land-ice-open-terrain",
  "land-ice":"land-ice-open-terrain"
});
const WATER_BODIES=["river","lake","sea","ocean","canal","marsh"];
export const LEGACY_ROAD_TYPE_MAPPING=Object.freeze({
  ...LAND_MAP,"air-clear":"air-calm","air-turbulent":"air-turbulent",
  "water-calm":"water-calm","water-rough":"water-rough",
  ...Object.fromEntries(WATER_BODIES.flatMap(body=>[
    ["water-"+body,"water-calm"],
    ...["calm","turbulent","rough"].map(condition=>[
      "water-"+body+"-"+condition,"water-"+condition])
  ]))
});
const canonical=new Map(legacyDefaultTravelPresets().presets.map(p=>[p.id,p]));
const starters=new Map(defaultTravelPresets().presets.map(p=>[p.id,p]));
const copy=value=>structuredClone(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const uniqueStrings=value=>Object.fromEntries(Object.entries(value).filter(([id,target])=>
  typeof id==="string"&&typeof target==="string"&&id.length&&target.length));
export function isLegacyRoadType(preset){
  const old=canonical.get(preset?.id);
  return old?.mode===preset?.mode&&!preset.group&&!preset.variant;
}
export function legacyRoadTypes(catalog){
  return validateTravelPresets(catalog).presets.filter(isLegacyRoadType);
}
/** Existing Worlds which only used registered defaults may have historical
 * Scene IDs but no persisted v3 World setting. Preview canonical historical
 * definitions without writing/auto-seeding them. Never misclassify a v4
 * starter with the same identifier as its historical predecessor. */
export function discoverLegacyTypeReferences(catalog,scenes=[]){
  const normalized=validateTravelPresets(catalog);
  const catalogIds=new Set(normalized.presets.map(p=>p.id));
  const discovered=new Map(legacyRoadTypes(normalized).map(item=>[item.id,item]));
  for(const scene of scenes){
    const references=[
      ...(scene.atlas?.roads??[]).map(road=>road.travelPresetId),
      ...(scene.regions??[]).map(region=>region.flag?.presetId)
    ];
    for(const id of references){
      if(!catalogIds.has(id)&&canonical.has(id))
        discovered.set(id,canonical.get(id));
    }
  }
  return [...discovered.values()];
}
export function migrationTypeMappings(catalog,overrides={},scenes=[]){
  const normalized=validateTravelPresets(catalog),
    old=discoverLegacyTypeReferences(normalized,scenes);
  const byId=new Map(normalized.presets.map(p=>[p.id,p]));
  const result={};
  for(const item of old)result[item.id]=LEGACY_ROAD_TYPE_MAPPING[item.id];
  for(const [id,target] of Object.entries(uniqueStrings(overrides))){
    if(!byId.has(id)||!starters.has(target))
      throw Error("Custom Road type mapping contains an unknown source or new target.");
    if(byId.get(id).mode!==starters.get(target).mode)
      throw Error("Road type migration cannot change the Land, Water or Air category.");
    result[id]=target;
  }
  return result;
}
const effective=(p,action)=>p?.movementCosts?.[action]??p?.movementCostMultiplier??1;
export function roadTypeCostChanges(before,after){
  return ["walk","fly","swim","burrow"].flatMap(action=>{
    const old=effective(before,action),next=effective(after,action);
    return old===next?[]:[{action,from:old,to:next}];
  });
}
/**
 * Pure Phase A planner: snapshots must be captured by the GM-only adapter.
 * `scenes[].atlas` is a raw Scene Atlas flag, `regions[].flag` an Atlas
 * association, `regions[].behaviors[].flag` immutable native provenance.
 * `skipped` is a list of inaccessible/corrupt Scenes, never guessed counts.
 */
export function planRoadTypeMigration({catalog,scenes=[],skipped=[],overrides={}}){
  const original=copy(catalog);
  const normalized=validateTravelPresets(catalog);
  const mapping=migrationTypeMappings(normalized,overrides,scenes);
  const candidates=discoverLegacyTypeReferences(normalized,scenes);
  const nextById=new Map(starters);
  const unmapped=[];
  for(const item of normalized.presets){
    if(!nextById.has(item.id))nextById.set(item.id,item);
    if(!canonical.has(item.id)&&!Object.hasOwn(overrides,item.id))
      unmapped.push(item);
  }
  const candidate={schemaVersion:4,presets:[...nextById.values()]};
  const next=validateTravelPresets(candidate);
  const counts=Object.fromEntries(Object.keys(mapping).map(id=>[id,{
    roads:0,regions:0,other:0}]));
  const updates=[];
  for(const scene of scenes){
    const roadIds=(scene.atlas?.roads??[])
      .filter(road=>Object.hasOwn(mapping,road.travelPresetId)&&
        mapping[road.travelPresetId]!==road.travelPresetId)
      .map(road=>road.id);
    const regionIds=(scene.regions??[])
      .filter(region=>Object.hasOwn(mapping,region.flag?.presetId)&&
        mapping[region.flag.presetId]!==region.flag.presetId)
      .map(region=>region.id);
    for(const road of scene.atlas?.roads??[]){
      if(Object.hasOwn(counts,road.travelPresetId))counts[road.travelPresetId].roads++;
    }
    for(const region of scene.regions??[]){
      if(Object.hasOwn(counts,region.flag?.presetId))counts[region.flag.presetId].regions++;
      for(const behavior of region.behaviors??[]){
        if(Object.hasOwn(counts,behavior.flag?.presetId))
          counts[behavior.flag.presetId].other++;
      }
    }
    if(roadIds.length||regionIds.length)updates.push({
      sceneId:scene.id,sceneName:scene.name,roadIds,regionIds,
      expectedRevision:scene.atlas?.revision??null
    });
  }
  const rows=candidates.map(item=>{
    const target=starters.get(mapping[item.id]);
    return {id:item.id,oldName:item.name,targetId:target?.id??null,
      newName:target?.name??null,
      ...counts[item.id],
      costChanges:roadTypeCostChanges(item,target)};
  }).sort((a,b)=>compareAtlasLabels(a.oldName,b.oldName));
  for(const item of unmapped){
    if(Object.hasOwn(overrides,item.id))rows.push({
      id:item.id,oldName:item.name,targetId:overrides[item.id],
      newName:starters.get(overrides[item.id])?.name,
      roads:scenes.reduce((n,s)=>n+(s.atlas?.roads??[]).filter(r=>
        r.travelPresetId===item.id).length,0),
      regions:scenes.reduce((n,s)=>n+(s.regions??[]).filter(r=>
        r.flag?.presetId===item.id).length,0),
      other:scenes.reduce((n,s)=>n+(s.regions??[]).flatMap(r=>r.behaviors??[])
        .filter(b=>b.flag?.presetId===item.id).length,0),
      costChanges:roadTypeCostChanges(item,starters.get(overrides[item.id]))
    });
  }
  return {mapping,rows,unmapped:unmapped.map(p=>({id:p.id,name:p.name,mode:p.mode})),
    catalogNext:next,updates,skipped:copy(skipped),sourceCatalog:original,
    sourceScenes:copy(scenes),
    backup:{kind:"fvtt-atlas-road-types-stage2-backup",schemaVersion:1,
      worldCatalog:original,
      scenes:scenes.map(s=>({id:s.id,name:s.name,atlas:copy(s.atlas),
        regions:(s.regions??[]).map(region=>({id:region.id,name:region.name,
          atlasTravelPresetFlag:copy(region.flag??null)}))})),
      skipped:copy(skipped)}};
}
export function migrateRoadTypeAtlasFlag(raw,mapping){
  if(!raw)return raw;
  const result=copy(raw);
  let changed=0;
  for(const road of result.roads??[]){
    if(Object.hasOwn(mapping,road.travelPresetId)&&mapping[road.travelPresetId]!==road.travelPresetId){
      road.travelPresetId=mapping[road.travelPresetId];changed++;
    }
  }
  if(changed)result.revision++;
  return {atlas:result,changed};
}
export function migrateRoadTypeRegionFlag(flag,mapping){
  if(!flag||!Object.hasOwn(mapping,flag.presetId)||mapping[flag.presetId]===flag.presetId)
    return {flag:copy(flag??null),changed:false};
  return {flag:{...copy(flag),presetId:mapping[flag.presetId]},changed:true};
}
/** Cleanup is conservative: only remove historical built-ins without *any*
 * current road, Region, immutable Behavior or inaccessible-Scene reference. */
export function pruneUnusedLegacyRoadTypes(catalog,remainingIds,{hasSkipped=false}={}){
  if(hasSkipped)return validateTravelPresets(catalog);
  const retain=new Set(remainingIds??[]);
  const current=validateTravelPresets(catalog);
  return validateTravelPresets({...current,presets:current.presets.filter(p=>
    !isLegacyRoadType(p)||retain.has(p.id))});
}
