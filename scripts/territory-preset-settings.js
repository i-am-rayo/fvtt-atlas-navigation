import {MODULE_ID} from "./atlas-storage.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
import {TERRITORY_COMPONENTS,defaultTerritoryPresets} from "./territory-appearance-model.js";
import {readTerritoryPresets,saveTerritoryPresets} from "./territory-appearance-store.js";
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
export function registerTerritoryPresetMenu(){
 game.settings.registerMenu(MODULE_ID,"territoryPresetMenu",{
  name:"Atlas — Territory Presets",label:"Configure Territory Presets",
  hint:"World defaults for Territory labels. Existing Territories change only when a preset is explicitly applied.",
  icon:"fa-solid fa-map",type:AtlasTerritoryPresetSettings,restricted:true
 });
}
export class AtlasTerritoryPresetSettings extends foundry.applications.api.ApplicationV2{
 static DEFAULT_OPTIONS={classes:["atlas-cartography"],id:"fvtt-atlas-territory-presets",
  window:{title:"Atlas — Territory Presets",resizable:true},position:{width:600,height:680}};
 async _renderHTML(){
  if(!game.user?.isGM)throw Error("GM permission required.");
  this.baseline??=readTerritoryPresets();
  this.draft??=structuredClone(this.baseline);
  const root=el("div");root.style.cssText="display:flex;flex-direction:column;gap:12px;height:100%;min-height:0;";
  root.appendChild(el("p","Edit geographic defaults. Existing Territories and player publication are unchanged until explicitly edited."));
  const body=el("div");body.style.cssText="overflow:auto;min-height:0;flex:1;display:grid;gap:10px;align-content:start;";
  root.appendChild(body);
  const fields={};
  for(const [kind,value] of Object.entries(this.draft.presets)){
   const section=el("fieldset");section.appendChild(el("legend",GEOGRAPHY_KINDS[kind]));
   const preview=el("p",GEOGRAPHY_KINDS[kind]);preview.className="atlas-territory-color-preview";
   preview.style.fontSize=value.fontSize+"px";
   section.appendChild(preview);
   fields[kind]={};
   const updatePreview=()=>{
    preview.style.color=value.nameColor??(kind==="continent"?"#f4e0b4":"#ffffff");
    preview.style.backgroundColor=value.regionColor??"transparent";
    preview.style.borderColor=value.regionBorderEnabled?value.regionBorderColor:"transparent";
    preview.style.textShadow=value.nameBorderEnabled?
      "-1px -1px 0 "+value.nameBorderColor+",1px -1px 0 "+value.nameBorderColor+
      ",-1px 1px 0 "+value.nameBorderColor+",1px 1px 0 "+value.nameBorderColor:"none";
   };
   for(const [key,label,min,max] of [["fontSize","Font size (px)",10,48],["iconSize","Icon size (px)",12,64]]){
    const row=el("div",label);
    const range=createSettingsNumberRange(value[key],{min,max,label,unit:"px",
      onInput:next=>{value[key]=next;if(key==="fontSize")preview.style.fontSize=next+"px";}});
    range.number.required=true;
    row.appendChild(range.element);section.appendChild(row);fields[kind][key]=range.number;
   }
   const colorField=(key,label,fallback,inheritedLabel)=>{
    const row=el("label",label),inherit=el("input"),input=el("input");
    inherit.type="checkbox";inherit.checked=value[key]===null;
    input.type="color";input.value=value[key]??fallback;input.disabled=inherit.checked;
    inherit.addEventListener("change",()=>{input.disabled=inherit.checked;value[key]=inherit.checked?null:input.value;updatePreview();});
    input.addEventListener("input",()=>{if(!inherit.checked)value[key]=input.value;updatePreview();});
    row.append(inherit,document.createTextNode(" "+inheritedLabel),input);section.appendChild(row);
   };
   colorField("regionColor","Region color","#4d972b","Use each native Region color");
   const regionBorder=el("label","Region border"),regionBorderEnabled=el("input"),regionBorderColor=el("input");
   regionBorderEnabled.type="checkbox";regionBorderEnabled.checked=value.regionBorderEnabled;
   regionBorderColor.type="color";regionBorderColor.value=value.regionBorderColor;
   regionBorderEnabled.addEventListener("change",()=>{value.regionBorderEnabled=regionBorderEnabled.checked;regionBorderColor.disabled=!value.regionBorderEnabled;updatePreview();});
   regionBorderColor.disabled=!value.regionBorderEnabled;
   regionBorderColor.addEventListener("input",()=>{value.regionBorderColor=regionBorderColor.value;updatePreview();});
   regionBorder.append(regionBorderEnabled,document.createTextNode(" Enable outline "),regionBorderColor);section.appendChild(regionBorder);
   colorField("nameColor","Territory name color","#ffffff","Use geographic tier default");
   const nameBorder=el("label","Territory name border"),nameBorderEnabled=el("input"),nameBorderColor=el("input");
   nameBorderEnabled.type="checkbox";nameBorderEnabled.checked=value.nameBorderEnabled;
   nameBorderColor.type="color";nameBorderColor.value=value.nameBorderColor;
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
   for(const key of TERRITORY_COMPONENTS){
    const row=el("label"),input=el("input");input.type="checkbox";input.checked=value.components.includes(key);
    input.addEventListener("change",()=>{value.components=input.checked?[...value.components,key]:value.components.filter(k=>k!==key);});
    row.append(input,document.createTextNode(" "+({icon:"Map Marker icon",journal:"Journal indicator",parent:"Parent Territory"}[key]??key[0].toUpperCase()+key.slice(1))));choices.appendChild(row);
   }
   section.appendChild(choices);body.appendChild(section);
  }
  const footer=el("footer");footer.className="atlas-territory-settings-footer";
  const reset=el("button","Restore default draft"),cancel=el("button","Cancel"),save=el("button","Save Presets");
  for(const button of [reset,cancel,save])button.type="button";
  reset.addEventListener("click",async()=>{if(this.busy)return;this.draft=defaultTerritoryPresets();await this.render(true);});
  cancel.addEventListener("click",async()=>{if(this.busy)return;this.draft=null;this.baseline=null;await this.close();});
  save.addEventListener("click",async()=>{
   if(this.busy)return;
   for(const inputs of Object.values(fields))for(const input of Object.values(inputs))if(!input.reportValidity())return;
   this.busy=true;
   const controls=Array.from(root.querySelectorAll("button,input"));controls.forEach(control=>control.disabled=true);
   try{await saveTerritoryPresets(this.baseline,this.draft);this.baseline=null;this.draft=null;await this.close();}
   catch(error){ui.notifications.error(error.message??String(error));}
   finally{this.busy=false;controls.forEach(control=>control.disabled=false);}
  });
  footer.append(reset,cancel,save);root.appendChild(footer);return root;
 }
 _replaceHTML(result,content){content.replaceChildren(result);}
}
