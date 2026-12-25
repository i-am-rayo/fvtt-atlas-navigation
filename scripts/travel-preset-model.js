import {starterTravelPresets} from "./travel-preset-starters.js";
/** World-shared schema-v4 Road types; Region association schema remains v1. */
export const TRAVEL_PRESET_SETTING = "corridorTravelPresets";
export const REGION_TRAVEL_PRESET_FLAG = "travelPreset";
export const TRAVEL_PRESET_SCHEMA_VERSION = 1;
export const TRAVEL_PRESET_CATALOG_VERSION = 4;
export const TRAVEL_TYPES = Object.freeze(["land", "air", "water"]);
export const MAX_TRAVEL_PRESETS = 120;
export const MAX_PRESET_MOVEMENT_ACTIONS = 24;
const MODE_COLORS=Object.freeze({land:"#AD9779",air:"#869AC8",water:"#4B9FBF"});
export function defaultTravelPresetColor(_id,mode){
  return MODE_COLORS[mode]??"#888888";
}
export function validateTravelPresetColor(color){
  if(typeof color!=="string"||!/^#[0-9a-fA-F]{6}$/.test(color))
    throw Error("Preset Region color must be a six-digit hex color (#RRGGBB).");
  return color.toUpperCase();
}
export function defaultTravelPresets(){
  return {schemaVersion:TRAVEL_PRESET_CATALOG_VERSION,presets:starterTravelPresets()};
}
const validTaxonomyLabel=(value,label)=>{
  if(typeof value!=="string"||!value.trim()||value.length>120)
    throw Error("Road type "+label+" must contain 1–120 characters.");
  return value.trim();
};
export function validateTravelPresetId(id) {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    throw new Error("Travel preset IDs must use 1–128 letters, digits, hyphens or underscores.");
  }
  return id;
}

export function validateMovementCosts(costs) {
  if (costs === null) return null; // v4 descriptive multiplier (no per-action override)
  if (!costs || typeof costs !== "object" || Array.isArray(costs) ||
      Object.getPrototypeOf(costs) !== Object.prototype ||
      Object.keys(costs).length > MAX_PRESET_MOVEMENT_ACTIONS) {
    throw new Error("Movement costs must be a plain map of at most 24 selected actions.");
  }
  const result = {};
  for (const [action, cost] of Object.entries(costs)) {
    if (!/^[A-Za-z0-9_.-]{1,128}$/.test(action) ||
        !Number.isFinite(cost) || cost < 0.1 || cost > 10) {
      throw new Error("Each movement action requires a cost between ×0.10 and ×10.00.");
    }
    Object.defineProperty(result, action, {value: cost, enumerable: true,
      writable: true, configurable: true});
  }
  return result; // absent action means No override, never prohibit movement
}

export function validateTravelPresets(value){
  if(value==null)return defaultTravelPresets();
  if(!value||typeof value!=="object"||Array.isArray(value)||
    Object.keys(value).some(key=>!["schemaVersion","presets"].includes(key))||
    value.schemaVersion!==TRAVEL_PRESET_CATALOG_VERSION||
    !Array.isArray(value.presets)||value.presets.length>MAX_TRAVEL_PRESETS)
    throw Error("Atlas travel presets have unsupported data; no presets were changed.");
  const ids=new Set(),names=new Set();
  const presets=value.presets.map((preset,index)=>{
    if(!preset||typeof preset!=="object"||Array.isArray(preset)||
      Object.keys(preset).some(key=>![
        "id","mode","name","movementCostMultiplier","movementCosts",
        "color","group","variant","rank","appearance"].includes(key)))
      throw Error("Invalid travel preset at index "+index+".");
    const id=validateTravelPresetId(preset.id);
    if(ids.has(id))throw Error("Duplicate travel preset ID.");
    ids.add(id);
    if(!TRAVEL_TYPES.includes(preset.mode)||typeof preset.name!=="string"||
      !preset.name.trim()||preset.name.length>120||
      !Number.isFinite(preset.movementCostMultiplier)||
      preset.movementCostMultiplier<0.1||preset.movementCostMultiplier>10)
      throw Error("Travel presets require a Land/Air/Water type, name, and movement cost between 0.1 and 10.");
    const name=preset.name.trim(),nameKey=preset.mode+":"+name.toLocaleLowerCase();
    if(names.has(nameKey))throw Error("Travel preset names must be unique within each travel type.");
    names.add(nameKey);
    // Historical v4 appearance (including null) is ignored in memory only.
    return {id,mode:preset.mode,name,movementCostMultiplier:preset.movementCostMultiplier,
      movementCosts:validateMovementCosts(preset.movementCosts??null),
      color:validateTravelPresetColor(Object.hasOwn(preset,"color")?
        preset.color:defaultTravelPresetColor(id,preset.mode)),
      ...(Object.hasOwn(preset,"group")?{group:validTaxonomyLabel(preset.group,"group")}:{}),
      ...(Object.hasOwn(preset,"variant")?{variant:validTaxonomyLabel(preset.variant,"variant")}:{}),
      ...(Object.hasOwn(preset,"rank")?{rank:(Number.isInteger(preset.rank)&&preset.rank>=0&&preset.rank<=99
        ?preset.rank:(()=>{throw Error("Road type rank must be 0–99.");})())}:{})
    };
  });
  return {schemaVersion:TRAVEL_PRESET_CATALOG_VERSION,presets};
}

export function upsertTravelPreset(settings, preset) {
  const current = validateTravelPresets(settings);
  const id = validateTravelPresetId(preset.id);
  const next = current.presets.filter(p => p.id !== id);
  if (next.length >= MAX_TRAVEL_PRESETS) throw new Error("Atlas supports up to 120 travel presets.");
  return validateTravelPresets({ ...current, presets: [...next, preset] });
}

export function removeTravelPreset(settings, presetId) {
  const current = validateTravelPresets(settings);
  validateTravelPresetId(presetId);
  if (!current.presets.some(p => p.id === presetId)) throw new Error("This preset no longer exists.");
  return validateTravelPresets({
    ...current, presets: current.presets.filter(p => p.id !== presetId)
  });
}

export function presetCostSummary(preset) {
  if (!preset) return "No preset";
  if (preset.movementCosts === null || preset.movementCosts === undefined) {
    return "Legacy cost ×" + preset.movementCostMultiplier.toFixed(2);
  }
  const entries = Object.entries(preset.movementCosts);
  return entries.length ? entries.map(([action, cost]) =>
    action + " ×" + cost.toFixed(2)).join(", ") : "No movement-cost overrides";
}

export function validateRegionTravelFlag(value) {
  if (value == null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(k => !["schemaVersion", "presetId"].includes(k)) ||
      value.schemaVersion !== TRAVEL_PRESET_SCHEMA_VERSION) {
    throw new Error("Unsupported Region travel preset annotation.");
  }
  return { schemaVersion: TRAVEL_PRESET_SCHEMA_VERSION,
    presetId: validateTravelPresetId(value.presetId) };
}
