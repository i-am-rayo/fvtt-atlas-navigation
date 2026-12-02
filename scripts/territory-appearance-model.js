import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
export const TERRITORY_COMPONENTS=Object.freeze(["name","icon","kind","parent","journal","area"]);
const sizes={continent:[36,48],area:[28,40],city:[24,32],town:[20,28],village:[16,24],settlement:[14,20]};
export function defaultTerritoryPresets(){
 return {schemaVersion:1,presets:Object.fromEntries(Object.entries(sizes).map(([kind,[fontSize,iconSize]])=>[kind,{schemaVersion:1,fontSize,iconSize,components:["name","icon","journal"]}]))};
}
export function validateTerritoryAppearance(value){
 if(!value||value.schemaVersion!==1||Object.keys(value).some(k=>!["schemaVersion","fontSize","iconSize","components"].includes(k))||
 !Number.isInteger(value.fontSize)||value.fontSize<10||value.fontSize>48||
 !Number.isInteger(value.iconSize)||value.iconSize<12||value.iconSize>64||
 !Array.isArray(value.components)||new Set(value.components).size!==value.components.length||
 value.components.some(k=>!TERRITORY_COMPONENTS.includes(k)))throw Error("Invalid Territory appearance.");
 return {schemaVersion:1,fontSize:value.fontSize,iconSize:value.iconSize,components:TERRITORY_COMPONENTS.filter(k=>value.components.includes(k))};
}
export function validateTerritoryPresets(value){
 if(!value||value.schemaVersion!==1||!value.presets||Object.keys(value).some(k=>!["schemaVersion","presets"].includes(k))||
 Object.keys(value.presets).length!==Object.keys(GEOGRAPHY_KINDS).length||
 Object.keys(GEOGRAPHY_KINDS).some(k=>!Object.hasOwn(value.presets,k)))throw Error("Invalid Territory presets.");
 return {schemaVersion:1,presets:Object.fromEntries(Object.keys(sizes).map(k=>[k,validateTerritoryAppearance(value.presets[k])]))};
}
export function territoryLabelText(appearance,values){
 return ["name","kind","parent","area"].filter(k=>appearance.components.includes(k)&&values[k]).map(k=>values[k]).join(" · ");
}

/** Appearance is not authorization. Only independently approved values enter
 * the player label; full area and private parent names are never inferred. */
export function playerTerritoryLabel(appearance,{publicName,kind,markerAuthorized=false,approvedDetails={}}={}){
 const custom=validateTerritoryAppearance(appearance);
 return {text:publicName?territoryLabelText(custom,{name:publicName,kind,parent:approvedDetails.parent,area:approvedDetails.area}):"",
  icon:Boolean(publicName&&markerAuthorized&&custom.components.includes("icon")),
  journal:Boolean(publicName&&markerAuthorized&&custom.components.includes("journal"))};
}
