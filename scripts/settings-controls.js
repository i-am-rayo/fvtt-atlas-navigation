/**
 * Stateless DOM controls shared by Atlas settings windows.
 * These controls never write World settings, Scene flags, or native Regions.
 * Each caller owns validation, save/cancel, and document permissions.
 */
import { readWorldTravelPresets, travelPresetDisplayGroup } from "./travel-preset-settings.js";
import { presetCostSummary } from "./travel-preset-model.js";
import { CHECKPOINT_TYPE_GROUPS } from "./checkpoint-types.js";
import { createSettingsGroupedSelect,sortAtlasByLabel } from "./settings-select.js";
import { createAtlasIconButton } from "./ui-action-button.js";

const node=(tag,text)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  return element;
};

/** A single category structure for road, Region, and checkpoint travel selectors. */
export function createTravelPresetSelect({selectedId=null,name="atlasTravelPresetId",
  noneLabel="None (no Atlas travel preset)",includeCosts=false}={}){
  const presets=readWorldTravelPresets().presets;
  const indexed=sortAtlasByLabel(presets,p=>p.name);
  const groups=new Map();
  for(const preset of indexed){
    const display=travelPresetDisplayGroup(preset);
    const groupName=display.subgroup?display.group+" — "+display.subgroup:display.group;
    if(!groups.has(groupName)){
      groups.set(groupName,[]);
    }
    groups.get(groupName).push([preset.id,
      display.name+(includeCosts?" ("+presetCostSummary(preset)+")":"")]);
  }
  return createSettingsGroupedSelect([
    {label:null,options:[["",noneLabel]]},
    ...[...groups].map(([label,options])=>({label,options}))
  ],{name,selectedId});
}

/** Whole-World checkpoint preset catalog, not only the current checkpoint type. */
export function createCheckpointPresetSelect(presets,{selectedId=null,
  noneLabel="None — keep current settings"}={}){
  const groups=[{label:null,options:[["",noneLabel]]}];
  for(const [heading,types] of CHECKPOINT_TYPE_GROUPS){
    const matches=presets.filter(p=>types.some(([type])=>type===p.category));
    if(!matches.length)continue;
    groups.push({label:heading,options:matches.map(preset=>[preset.id,preset.name])});
  }
  return createSettingsGroupedSelect(groups,{selectedId});
}

/** Accessible glyph-only control; can be wired by a delegated editor handler. */
export function createSettingsIconButton({icon,label,onClick=null,danger=false}){
  return createAtlasIconButton({icon,label,onClick,danger,size:"compact"});
}

/** Consistent, directly-handled settings actions. */
export function createSettingsActionButton({icon,label,onClick,danger=false}){
  if(typeof onClick!=="function")throw Error("Invalid Atlas settings action.");
  return createSettingsIconButton({icon,label,onClick,danger});
}

/** 32px shared icon-only Add control for record-list headings. */
export function createSettingsAddButton(label,onClick=null){
  if(typeof label!=="string"||!label.startsWith("Add "))
    throw Error("An Atlas add button needs a specific Add action label.");
  return createSettingsIconButton({icon:"plus",label,onClick});
}
