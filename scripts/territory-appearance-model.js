import {DEFAULT_CHECKPOINT_APPEARANCE,validateCheckpointAppearance,resolveCheckpointAppearance} from "./checkpoint-appearance.js";
import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
export const TERRITORY_COMPONENTS=Object.freeze(["name","icon","kind","parent","journal","area"]);
/** Border line patterns, matching the Road line patterns. */
export const TERRITORY_LINE_PATTERNS=Object.freeze(["solid","dashed","dotted"]);
/** Region fill opacity is a fraction; 0 draws no fill. The overlay never draws above this. */
export const TERRITORY_MAX_FILL_OPACITY=.5;
export const TERRITORY_ICON_SOURCES=Object.freeze(["off","inherit","fa","foundry"]);
export const territoryIconSource=appearance=>appearance?.iconSource??
  (!appearance||appearance.components.includes("icon")?"inherit":"off");

export function territoryIconAppearance(appearance,marker,{player=false}={}){
 const source=territoryIconSource(appearance);
 if(source==="off")return null;
 if(source==="inherit"){
  if(!marker)return null;
  const inherited=resolveCheckpointAppearance(marker.appearance);
  return appearance?{...inherited,size:appearance.iconSize,labelFontSize:appearance.fontSize}:inherited;
 }
 if(player&&appearance.iconPlayerVisible!==true)return null;
 return {...DEFAULT_CHECKPOINT_APPEARANCE,size:appearance.iconSize,
  color:appearance.nameColor??"#ffffff",
  ...(source==="fa"?{type:"fa",icon:appearance.iconId}:{type:"image",image:appearance.iconPath})};
}

export const TERRITORY_INHERITED_FIELDS=Object.freeze([
 "iconSource","iconSize","linePattern","lineColor","lineEnabled","fontSize",
 "nameColor","nameBorderEnabled","nameBorderColor","labelMode"
]);
export function resolveTerritoryOverrides(appearance,preset){
 if(!appearance?.inheritFields?.length||!preset)return appearance;
 const resolved={...appearance};
 for(const key of appearance.inheritFields){
  if(key==="iconSource"){
   resolved.iconSource=territoryIconSource(preset);
   resolved.iconId=preset.iconId;resolved.iconPath=preset.iconPath;
   resolved.iconPlayerVisible=false;
  }else if(Object.hasOwn(preset,key))resolved[key]=preset[key];
  else delete resolved[key];
 }
 return validateTerritoryAppearance(resolved);
}

const sizes={continent:[36,48],area:[28,40],city:[24,32],town:[20,28],village:[16,24],settlement:[14,20]};
const DEFAULT_STYLE=Object.freeze({
  regionColor:null,regionBorderEnabled:true,regionBorderColor:"#0e1524",
  nameColor:null,nameBorderEnabled:true,nameBorderColor:"#121827",labelMode:"always"
});
const color=value=>value===null||typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value);
export function defaultTerritoryPresets(){
 return {schemaVersion:1,presets:Object.fromEntries(Object.entries(sizes).map(([kind,[fontSize,iconSize]])=>[kind,{
  schemaVersion:1,fontSize,iconSize,iconSource:"inherit",components:["name","icon","journal"],...DEFAULT_STYLE
 }]))};
}
/** Optional fields are stored only when they differ from their default, so
 * existing Territories and presets are unchanged until the GM edits them:
 *   fillOpacity  absent/null = the preset or built-in default; 0..0.5 own value
 *   lineEnabled  absent = the Territory border line is shown; false hides it
 *   lineColor    absent/null = the Region color
 *   linePattern  absent = solid */
export function validateTerritoryAppearance(value){
 if(!value||value.schemaVersion!==1||Object.keys(value).some(k=>![
  "schemaVersion","fontSize","iconSize","components","regionColor","regionBorderEnabled",
  "regionBorderColor","nameColor","nameBorderEnabled","nameBorderColor","labelMode",
  "fillOpacity","lineEnabled","lineColor","linePattern","iconSource","iconId","iconPath","iconPlayerVisible","inheritFields"
 ].includes(k))||
 !Number.isInteger(value.fontSize)||value.fontSize<10||value.fontSize>48||
 !Number.isInteger(value.iconSize)||value.iconSize<12||value.iconSize>64||
 !Array.isArray(value.components)||new Set(value.components).size!==value.components.length||
 value.components.some(k=>!TERRITORY_COMPONENTS.includes(k)))throw Error("Invalid Territory appearance.");
 const style={...DEFAULT_STYLE,...value};
 if(!color(style.regionColor)||!color(style.regionBorderColor)||!color(style.nameColor)||
    !color(style.nameBorderColor)||typeof style.regionBorderEnabled!=="boolean"||
    typeof style.nameBorderEnabled!=="boolean"||
    !["off","hover","always"].includes(style.labelMode))
  throw Error("Invalid Territory appearance colors or display mode.");
 const opacityOk=value.fillOpacity===undefined||value.fillOpacity===null||
  Number.isFinite(value.fillOpacity)&&value.fillOpacity>=0&&value.fillOpacity<=TERRITORY_MAX_FILL_OPACITY;
 if(!opacityOk||(value.lineEnabled!==undefined&&typeof value.lineEnabled!=="boolean")||
    (value.lineColor!==undefined&&!color(value.lineColor))||
    (value.linePattern!==undefined&&!TERRITORY_LINE_PATTERNS.includes(value.linePattern)))
  throw Error("Invalid Territory fill opacity or border line.");
 if(value.inheritFields!==undefined&&(!Array.isArray(value.inheritFields)||
    value.inheritFields.some(key=>!TERRITORY_INHERITED_FIELDS.includes(key))))throw Error("Invalid inherited Territory fields.");
 const source=territoryIconSource(value);
 if(!TERRITORY_ICON_SOURCES.includes(source)||
    (value.iconPlayerVisible!==undefined&&typeof value.iconPlayerVisible!=="boolean"))
  throw Error("Invalid Territory icon settings.");
 if(source==="fa"||source==="foundry")
  validateCheckpointAppearance(territoryIconAppearance(value,null));
 return {schemaVersion:1,fontSize:value.fontSize,iconSize:value.iconSize,
  regionColor:style.regionColor,regionBorderEnabled:style.regionBorderEnabled,
  regionBorderColor:style.regionBorderColor,nameColor:style.nameColor,
  nameBorderEnabled:style.nameBorderEnabled,nameBorderColor:style.nameBorderColor,
  labelMode:style.labelMode,
  components:TERRITORY_COMPONENTS.filter(k=>k==="icon"?source!=="off":k==="name"||k==="journal"||value.components.includes(k)),
  ...(value.iconSource===undefined?{}:{iconSource:source}),
  ...(value.inheritFields?.length?{inheritFields:TERRITORY_INHERITED_FIELDS.filter(key=>value.inheritFields.includes(key))}:{}),
  ...(source==="fa"?{iconId:value.iconId}:source==="foundry"?{iconPath:value.iconPath}:{}),
  ...(["fa","foundry"].includes(source)&&value.iconPlayerVisible===true?{iconPlayerVisible:true}:{}),
  ...(value.fillOpacity==null?{}:{fillOpacity:value.fillOpacity}),
  ...(value.lineEnabled===false?{lineEnabled:false}:{}),
  ...(value.lineColor==null?{}:{lineColor:value.lineColor}),
  ...(value.linePattern&&value.linePattern!=="solid"?{linePattern:value.linePattern}:{})};
}
export function validateTerritoryPresets(value){
 if(!value||value.schemaVersion!==1||!value.presets||Object.keys(value).some(k=>!["schemaVersion","presets"].includes(k))||
 Object.keys(value.presets).length!==Object.keys(GEOGRAPHY_KINDS).length||
 Object.keys(GEOGRAPHY_KINDS).some(k=>!Object.hasOwn(value.presets,k)))throw Error("Invalid Territory presets.");
 return {schemaVersion:1,presets:Object.fromEntries(Object.keys(sizes).map(k=>[k,validateTerritoryAppearance({...value.presets[k],iconPlayerVisible:false,inheritFields:[]})]))};
}
/** Fully defaulted border line style for rendering. `color` null means the Region color. */
export function territoryLineStyle(appearance){
 return {enabled:appearance?.lineEnabled!==false,color:appearance?.lineColor??null,
  pattern:appearance?.linePattern??"solid"};
}
export function territoryLabelText(appearance,values){
 return ["name","kind","parent","area"].filter(k=>(k==="name"||appearance.components.includes(k))&&values[k]).map(k=>values[k]).join(" · ");
}

/** Appearance is not authorization. Only independently approved values enter
 * the player label; full area and private parent names are never inferred. */
export function playerTerritoryLabel(appearance,{publicName,kind,markerAuthorized=false,
  journalLinked=false,approvedDetails={}}={}){
 const custom=validateTerritoryAppearance(appearance);
 return {text:publicName?territoryLabelText(custom,{name:publicName,kind,parent:approvedDetails.parent,area:approvedDetails.area}):"",
  icon:Boolean(publicName&&(territoryIconSource(custom)==="inherit"?markerAuthorized:
    custom.components.includes("icon")&&custom.iconPlayerVisible===true)),
  journal:Boolean(publicName&&(markerAuthorized||journalLinked))};
}
