import {closeSettingsDraft,interceptDialogHeaderClose} from "./settings-close-guard.js";
import {createAtlasRecordWindows,renderAtlasRecordWindow} from "./atlas-record-window.js";
import {compareAtlasLabels} from "./settings-select.js";
import {settingsLabel,areaUnitLabel} from "./settings-labels.js";
import {createSettingsInput} from "./settings-input.js";
import {territoryIconControls} from "./territory-icon-controls.js";
import {territoryLineControls,previewTerritoryLine} from "./territory-line-controls.js";
import {DEFAULT_TERRITORY_FILL_OPACITY} from "./territory-fill-opacity.js";
import {MODULE_ID} from "./atlas-storage.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
import {TERRITORY_COMPONENTS,defaultTerritoryPresets,validateTerritoryAppearance} from "./territory-appearance-model.js";
import {readTerritoryPresets,saveTerritoryPresets} from "./territory-appearance-store.js";
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
export function registerTerritoryPresetMenu(){
 game.settings.registerMenu(MODULE_ID,"territoryPresetMenu",{
  name:"Atlas — Territory Presets",label:"Configure Territory Presets",
  hint:"World defaults for Territory labels. Existing Territories change only when a preset is explicitly applied.",
  icon:"fa-solid fa-map",type:AtlasTerritoryPresetSettings,restricted:true
 });
}
const territoryPresetCatalogs=createAtlasRecordWindows();
export class AtlasTerritoryPresetSettings extends foundry.applications.api.ApplicationV2{
  render(...args){
    return renderAtlasRecordWindow(territoryPresetCatalogs,"world",this,()=>super.render(...args));
  }
  _onClose(...args){
    territoryPresetCatalogs.forget("world",this);
    return super._onClose?.(...args);
  }
  static focusOpen(){return territoryPresetCatalogs.focus("world");}

 static DEFAULT_OPTIONS={classes:["atlas-cartography"],id:"fvtt-atlas-territory-presets",
  window:{title:"Atlas — Territory Presets",resizable:true},position:{width:600,height:680}};
 async close(options){
  if(this.busy)return this;
  return closeSettingsDraft(this,{title:"Territory Presets",isDirty:()=>!!this.draft&&
   JSON.stringify(this.draft)!==JSON.stringify(this.baseline),save:this._saveDraft,canSave:()=>this._canSave?.()===true},()=>super.close(options));
 }
 async _renderHTML(){
  if(!game.user?.isGM)throw Error("GM permission required.");
  this.baseline??=readTerritoryPresets();
  this.draft??=structuredClone(this.baseline);
  const root=el("div");root.style.cssText="display:flex;flex-direction:column;gap:12px;height:100%;min-height:0;";
  root.appendChild(el("p","Territories using default fill opacity follow their geographic preset."));
  const body=el("div");body.style.cssText="overflow:auto;min-height:0;flex:1;display:grid;gap:10px;align-content:start;";
  root.appendChild(body);
  const fields={};
  for(const [kind,value] of Object.entries(this.draft.presets)
    .sort((a,b)=>compareAtlasLabels(GEOGRAPHY_KINDS[a[0]],GEOGRAPHY_KINDS[b[0]]))){
   const defaultOpacity=DEFAULT_TERRITORY_FILL_OPACITY[kind==="continent"?"continent":"other"];
   const section=el("fieldset");section.appendChild(el("legend",GEOGRAPHY_KINDS[kind]));
   const preview=el("p",GEOGRAPHY_KINDS[kind]);preview.className="atlas-territory-color-preview";
   preview.style.fontSize=value.fontSize+"px";
   section.appendChild(preview);
   fields[kind]={};
   const updatePreview=()=>{
    preview.style.color=value.nameColor??(kind==="continent"?"#f4e0b4":"#ffffff");
    previewTerritoryLine(preview,value,value.regionColor??"#4d972b",defaultOpacity);
    preview.style.textShadow=value.nameBorderEnabled?
      "-1px -1px 0 "+value.nameBorderColor+",1px -1px 0 "+value.nameBorderColor+
      ",-1px 1px 0 "+value.nameBorderColor+",1px 1px 0 "+value.nameBorderColor:"none";
   };
   for(const [key,label,min,max] of [["fontSize","Font size (px)",10,48]]){
    const row=el("div",label);
    const range=createSettingsNumberRange(value[key],{min,max,label,unit:"px",
      onInput:next=>{value[key]=next;if(key==="fontSize")preview.style.fontSize=next+"px";}});
    range.number.required=true;
    row.appendChild(range.element);section.appendChild(row);fields[kind][key]=range.number;
   }
   const colorField=(key,label,fallback,inheritedLabel)=>{
    const row=el("label",label),inherit=el("input"),input=createSettingsInput("color",value[key]??fallback,{ariaLabel:label});
    inherit.type="checkbox";inherit.checked=value[key]===null;
    input.disabled=inherit.checked;
    inherit.addEventListener("change",()=>{input.disabled=inherit.checked;value[key]=inherit.checked?null:input.value;updatePreview();});
    input.addEventListener("input",()=>{if(!inherit.checked)value[key]=input.value;updatePreview();});
    row.append(inherit,document.createTextNode(" "+inheritedLabel),input);return row;
   };
   const regionColorField=colorField("regionColor","Region color","#4d972b","Use each native Region color");
   section.appendChild(territoryIconControls({read:()=>value,linked:true,editable:true,
    stage:next=>{const normalized=validateTerritoryAppearance(next);
      for(const key of ["iconId","iconPath","iconPlayerVisible"])delete value[key];
      Object.assign(value,normalized);}}));
   section.appendChild(territoryLineControls({appearance:value,defaultOpacity,regionColor:value.regionColor??"#4d972b",
    regionColorField,change:(key,next)=>{value[key]=next;updatePreview();}}));
   section.appendChild(colorField("nameColor","Territory name color","#ffffff","Use geographic tier default"));
   const nameBorder=el("label","Territory name border"),nameBorderEnabled=el("input"),nameBorderColor=createSettingsInput("color",value.nameBorderColor,{ariaLabel:"Outline color"});
   nameBorderEnabled.type="checkbox";nameBorderEnabled.checked=value.nameBorderEnabled;
   nameBorderEnabled.addEventListener("change",()=>{value.nameBorderEnabled=nameBorderEnabled.checked;nameBorderColor.disabled=!value.nameBorderEnabled;updatePreview();});
   nameBorderColor.disabled=!value.nameBorderEnabled;
   nameBorderColor.addEventListener("input",()=>{value.nameBorderColor=nameBorderColor.value;updatePreview();});
   nameBorder.append(nameBorderEnabled,document.createTextNode(" Enable outline "),nameBorderColor);section.appendChild(nameBorder);
   const display=el("label","Territory name display"),displaySelect=el("select");
   for(const [id,label] of [["off","Off"],["hover","On hover"],["always","Always"]]){
    const option=el("option",label);option.value=id;displaySelect.appendChild(option);
   }
   displaySelect.value=value.labelMode;
   displaySelect.addEventListener("change",()=>{value.labelMode=displaySelect.value;});
   const segmented=createSettingsSegmentedChoice(displaySelect,[["off","Off"],["hover","On hover"],["always","Always"]],{onChange:next=>{value.labelMode=next;preview.dataset.labelMode=next;}});
   const displayField=el("div","Banner display");displayField.className="atlas-settings-banner-choice";
   displaySelect.hidden=true;displayField.append(displaySelect,segmented.element);section.appendChild(displayField);
   preview.dataset.labelMode=value.labelMode;
   updatePreview();
   const choices=el("div");choices.style.cssText="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;";
   for(const key of TERRITORY_COMPONENTS.filter(key=>["kind","parent","area"].includes(key))){
    const row=el("label"),input=el("input");input.type="checkbox";input.checked=value.components.includes(key);
    input.addEventListener("change",()=>{value.components=input.checked?[...value.components,key]:value.components.filter(k=>k!==key);});
    row.append(input,document.createTextNode(" "+(key==="kind"?settingsLabel("territoryType"):key==="parent"?settingsLabel("parentTerritory"):areaUnitLabel(null))));choices.appendChild(row);
   }
   section.appendChild(choices);body.appendChild(section);
  }
  const footer=el("footer");footer.className="atlas-territory-settings-footer";
  const reset=el("button","Restore default draft"),cancel=el("button","Cancel"),save=el("button","Save Presets");
  for(const button of [reset,cancel,save])button.type="button";
  reset.addEventListener("click",async()=>{if(this.busy)return;this.draft=defaultTerritoryPresets();await this.render(true);});
  cancel.addEventListener("click",()=>this.close());
  const saveDraft=async()=>{
   if(this.busy)return false;
   for(const inputs of Object.values(fields))for(const input of Object.values(inputs))if(!input.reportValidity())return false;
   this.busy=true;
   const controls=Array.from(root.querySelectorAll("button,input"));controls.forEach(control=>control.disabled=true);
   try{await saveTerritoryPresets(this.baseline,this.draft);this.baseline=null;this.draft=null;return true;}
   catch(error){ui.notifications.error(error.message??String(error));return false;}
   finally{this.busy=false;controls.forEach(control=>control.disabled=false);}
  };
  this._saveDraft=saveDraft;
  this._canSave=()=>!this.busy&&!save.disabled&&game.user?.isGM===true&&
   Object.values(fields).every(inputs=>Object.values(inputs).every(input=>input.validity?.valid!==false));
  save.addEventListener("click",async()=>{if(await saveDraft())await this.close();});
  footer.append(reset,cancel,save);root.appendChild(footer);return root;
 }
 _replaceHTML(result,content){content.replaceChildren(result);
    interceptDialogHeaderClose(this,()=>!!this.draft&&JSON.stringify(this.draft)!==JSON.stringify(this.baseline));}
}
