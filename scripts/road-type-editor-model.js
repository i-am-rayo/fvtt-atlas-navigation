import {compareAtlasLabels} from "./settings-select.js";
import {upsertTravelPreset,validateTravelPresets} from "./travel-preset-model.js";

export const ROAD_TYPE_CUSTOM="__custom__";
export const ROAD_TYPE_BEGINNING="__beginning__";
const key=value=>String(value??"").trim().toLocaleLowerCase();
const clean=value=>String(value??"").trim();

export function roadTypeEnvironmentOptions(catalog,mode){
  const values=[...(catalog.presets??[]).filter(type=>type.mode===mode)
    .map(type=>type.group).filter(Boolean)];
  if(mode==="water")values.push("Water");
  if(mode==="air")values.push("Air");
  return distinct(values).sort(compareAtlasLabels);
}

function distinct(values){
  const found=new Map();
  for(const value of values){
    const name=clean(value);
    if(name&&!found.has(key(name)))found.set(key(name),name);
  }
  return [...found.values()];
}
export function roadTypeVariantOptions(catalog,mode){
  const entries=new Map();
  for(const type of catalog.presets??[]){
    if(type.mode!==mode||!type.variant)continue;
    const name=clean(type.variant),identifier=key(name);
    const rank=Number.isInteger(type.rank)?type.rank:99;
    const previous=entries.get(identifier);
    if(!previous||rank<previous.rank)entries.set(identifier,{name,rank});
  }
  return [...entries.values()].sort((a,b)=>a.rank-b.rank||
    compareAtlasLabels(a.name,b.name)).map(value=>value.name);
}
export function canonicalRoadTypeValue(values,raw){
  const input=clean(raw);
  return values.find(value=>key(value)===key(input))??input;
}
export function roadTypeDisplayName(variant,environment){
  return clean(variant)+" - "+clean(environment);
}
export function roadTypeDuplicate(catalog,{id,mode,environment,variant}){
  return (catalog.presets??[]).some(type=>type.id!==id&&type.mode===mode&&
    key(type.group)===key(environment)&&key(type.variant)===key(variant));
}

/** Pure catalog proposal. Only the caller's explicit Save writes World settings.
 * A new variant's position changes rank metadata for its category; existing
 * names (including historical name formats) remain unchanged.
 */
export function prepareRoadTypeSave(catalog,{id,mode,environment,variant,placeAfter,
  color,movementCosts}){
  const current=validateTravelPresets(catalog);
  if(!["land","water","air"].includes(mode))throw Error("Choose Land, Water or Air.");
  const environments=roadTypeEnvironmentOptions(current,mode);
  const variants=roadTypeVariantOptions(current,mode);
  const group=canonicalRoadTypeValue(environments,environment);
  const tier=canonicalRoadTypeValue(variants,variant);
  if(!group||!tier)throw Error("Choose an Environment and Road type.");
  if(group.length>120||tier.length>120)throw Error("Environment and Road type must be at most 120 characters.");
  if(roadTypeDuplicate(current,{id,mode,environment:group,variant:tier}))
    throw Error("A Road type already exists for this Category, Environment and Road type.");
  const name=roadTypeDisplayName(tier,group);
  if(name.length>120)throw Error("The derived Road type name must fit within 120 characters.");
  if(current.presets.some(type=>type.id!==id&&type.mode===mode&&key(type.name)===key(name)))
    throw Error("A Road type with this name already exists in this Category.");
  let next={...current,presets:current.presets.map(type=>({...type}))};
  let rank=variants.findIndex(value=>key(value)===key(tier));
  if(rank<0){
    const after=placeAfter===ROAD_TYPE_BEGINNING?-1:
      placeAfter==null?variants.length-1:
        variants.findIndex(value=>key(value)===key(placeAfter));
    if(placeAfter!=null&&placeAfter!==ROAD_TYPE_BEGINNING&&after<0)
      throw Error("The selected Place after value no longer exists.");
    const ordered=[...variants];
    ordered.splice(after+1,0,tier);
    if(ordered.length>100)throw Error("A category supports at most 100 ranked Road types.");
    const positions=new Map(ordered.map((value,index)=>[key(value),index]));
    next.presets=next.presets.map(type=>type.mode===mode&&type.variant?
      {...type,rank:positions.get(key(type.variant))??type.rank}:type);
    rank=positions.get(key(tier));
  }else{
    const matching=current.presets.find(type=>type.mode===mode&&key(type.variant)===key(tier));
    rank=matching?.rank??rank;
  }
  const preset={id,mode,group,variant:tier,rank,name,color,
    movementCostMultiplier:1,movementCosts:{...movementCosts}};
  next=upsertTravelPreset(next,preset);
  return {catalog:next,preset};
}
