/** World Road type selector for the transient native Terrain generator draft. */
import {createTravelPresetSelect} from "./settings-controls.js";
import {createSettingsSelect,sortAtlasByLabel} from "./settings-select.js";
import {readWorldTravelPresets} from "./travel-preset-settings.js";

/**
 * Only changes the in-memory draft. Preserve the old unrestricted selector
 * for legacy callers; generation supplies category to limit incompatible types.
 */
export function createTerrainRegionTravelPresetControl(selected,
  {noneLabel="Choose a Road type",onChange,category=null}={}){
  let picker;
  if(category){
    const types=sortAtlasByLabel(
      readWorldTravelPresets().presets.filter(p=>p.mode===category),p=>p.name);
    picker=createSettingsSelect([["",noneLabel],...types.map(p=>[p.id,p.name])],
      {selectedId:selected.presetId,alphabetize:false});
  }else picker=createTravelPresetSelect({selectedId:selected.presetId,
    name:"",noneLabel});
  picker.addEventListener("change",()=>{
    selected.presetId=picker.value||null;
    selected.presetEdited=true;
    selected.costDraft=null;
    selected.costDraftPresetId=null;
    selected.applyNativeCost=false;
    selected.movementAction="";
    onChange?.();
  });
  return picker;
}
