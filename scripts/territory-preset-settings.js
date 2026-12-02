import {MODULE_ID} from "./atlas-storage.js";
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
   const preview=el("p",GEOGRAPHY_KINDS[kind]);preview.style.fontSize=value.fontSize+"px";
   section.appendChild(preview);
   fields[kind]={};
   for(const [key,label,min,max] of [["fontSize","Font size (px)",10,48],["iconSize","Icon size (px)",12,64]]){
    const row=el("label",label),input=el("input");input.type="number";input.min=String(min);input.max=String(max);input.step="1";input.required=true;input.value=String(value[key]);
    input.addEventListener("input",()=>{value[key]=input.valueAsNumber;if(key==="fontSize"&&input.validity.valid)preview.style.fontSize=input.value+"px";});
    row.appendChild(input);section.appendChild(row);fields[kind][key]=input;
   }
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
