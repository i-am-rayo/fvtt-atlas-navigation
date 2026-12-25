/**
 * Stateless DOM controls shared by Atlas settings windows.
 * These controls never write World settings, Scene flags, or native Regions.
 * Each caller owns validation, save/cancel, and document permissions.
 */
import { readWorldTravelPresets, travelPresetDisplayGroup } from "./travel-preset-settings.js";
import { presetCostSummary } from "./travel-preset-model.js";
import { CHECKPOINT_TYPE_GROUPS } from "./checkpoint-types.js";
import { createSettingsGroupedSelect,sortAtlasByLabel } from "./settings-select.js";
import { createAtlasIconButton,createAtlasAddButton } from "./ui-action-button.js";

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

/** Re-export the common Add control for other settings callers. */
export const createSettingsAddButton=createAtlasAddButton;

/** Use a native select as the source of truth behind the shared 2–4 choice
 * segmented control. Events still reach the select's existing draft handler.
 * No document updates, persistence, or replacement option IDs. */
export function createSettingsSelectToggle(select,{label="Choices"}={}){
  // Native Select exposes .options; the lightweight DOM used by our Node
  // regression harness exposes direct child options instead.
  const options=[...(select?.options??select?.children??[])];
  if(options.length<2||options.length>4)
    throw Error("Atlas segmented choice requires two to four options.");
  const group=node("div");
  group.className="atlas-settings-segmented-choice atlas-select-toggle";
  group.setAttribute("role","group");
  group.setAttribute("aria-label",label);
  const buttons=[];
  for(const option of options){
    const control=node("button",option.textContent);
    control.type="button";
    control.disabled=option.disabled;
    control.addEventListener("click",()=>{
      if(select.disabled||option.disabled||select.value===option.value)return;
      select.value=option.value;
      select.dispatchEvent(new Event("change",{bubbles:true}));
      sync();
    });
    buttons.push([option.value,control]);
    group.appendChild(control);
  }
  const sync=()=>{
    for(const [value,control] of buttons){
      control.setAttribute("aria-pressed",String(select.value===value));
      control.disabled=select.disabled||options.find(option=>option.value===value)?.disabled===true;
    }
  };
  select.addEventListener("change",sync);
  select.hidden=true;
  const wrapper=node("div");
  wrapper.className="atlas-settings-toggle-field";
  wrapper.append(select,group);
  sync();
  return wrapper;
}
