import {settingsLabel} from "./settings-labels.js";
import {createSettingsIconSizeRow,createSettingsRows} from "./settings-layout.js";
import {createCheckpointIconPicker} from "./checkpoint-icon-control.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {createSettingsSelect} from "./settings-select.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {territoryIconSource} from "./territory-appearance-model.js";

const el=(tag,text)=>{
 const node=document.createElement(tag);if(text)node.textContent=text;return node;
};
export function territoryIconControls({read,stage,linked,linkedMarker=null,editable,decorate=()=>{},allowPublication=false}){
 const root=createSettingsRows();
 const choice=el("div");choice.className="atlas-settings-captioned-control atlas-territory-icon-choice";
 const size=el("div");size.className="atlas-settings-captioned-control";
 const row=createSettingsIconSizeRow(choice,size);
 row.className+=" atlas-territory-icon-row";
 const items=[["off","Off"],...(linked?[["inherit","Inherit from Map Marker"]]:[]),
  ["fa","Font Awesome Free icon"],["foundry","Custom Foundry image"]];
 const source=()=>territoryIconSource(read());
 const visibleSource=()=>source()==="inherit"&&!linked?"off":source();
 const select=createSettingsSelect(items,{selectedId:visibleSource(),ariaLabel:"Icon source"});
 select.hidden=true;select.disabled=!editable;
 const stageField=(key,value)=>stage({...read(),[key]:value,inheritFields:(read().inheritFields??[]).filter(field=>field!==key)});
 const changeSource=next=>{
  if(next===source())return;
  const previous=read();
  stage({...previous,iconSource:next,iconPlayerVisible:false,
    inheritFields:(previous.inheritFields??[]).filter(key=>key!=="iconSource"),
    ...(next==="fa"?{iconId:previous.iconId??"location-dot"}:{}),
    ...(next==="foundry"?{iconPath:previous.iconPath??"icons/svg/mystery-man.svg"}:{})});
  renderRow();
 };
 const segmented=createSettingsSegmentedChoice(select,items,{label:"Icon source",onChange:changeSource});
 const publication=el("div");publication.className="atlas-settings-checklist";
 const renderRow=()=>{
  const mode=visibleSource(),appearance=read();
  row.hidden=mode==="off";
  choice.replaceChildren();size.replaceChildren();publication.replaceChildren();publication.hidden=true;
  if(row.hidden)return;
  const caption=el("span",mode==="fa"?settingsLabel("chooseIcon"):
    mode==="foundry"?settingsLabel("imageFile"):"Inherited Map Marker icon");
  choice.appendChild(caption);
  if(mode==="inherit"){
   const inherited=el("div","From "+(linkedMarker?.name??"linked Map Marker"));
   inherited.className="atlas-territory-icon-inherited";
   inherited.setAttribute("aria-label","Inherited from linked Map Marker");
   choice.appendChild(inherited);
  }else if(mode==="fa"){
   const picker=createCheckpointIconPicker({compact:true,selectedId:appearance.iconId,
     onChange:id=>stageField("iconId",id)}).element;
   if(!editable)for(const button of picker.querySelectorAll?.("button")??[])button.disabled=true;
   choice.appendChild(picker);
  }else if(mode==="foundry"){
   const picker=el("button","Choose image");picker.type="button";
   picker.disabled=!editable;picker.title=appearance.iconPath;
   picker.addEventListener("click",()=>{
    const FilePicker=globalThis.foundry?.applications?.apps?.FilePicker?.implementation??globalThis.FilePicker;
    if(!FilePicker)return;
    new FilePicker({type:"image",current:read().iconPath,callback:path=>{
     if(source()!=="foundry"||!picker.isConnected)return;
     stageField("iconPath",path);picker.title=read().iconPath;
    }}).browse();
   });
   choice.appendChild(picker);
  }
  size.appendChild(el("span","Icon size"));
  const range=createSettingsNumberRange(appearance.iconSize,{min:12,max:64,label:"Icon size (px)",unit:"px",
    onInput:value=>stageField("iconSize",value)});
  range.slider.disabled=range.number.disabled=!editable;
  size.appendChild(range.element);decorate(size,"iconSize","Icon size");
  if(allowPublication&&(mode==="fa"||mode==="foundry")){
    const label=el("label","Show icon to players"),input=el("input");
    input.type="checkbox";input.disabled=!editable;input.checked=appearance.iconPlayerVisible===true;
    input.addEventListener("change",()=>stageField("iconPlayerVisible",input.checked));
    label.appendChild(input);publication.appendChild(label);publication.hidden=false;
  }
 };
 select.addEventListener("change",()=>changeSource(select.value));
 const sourceField=el("div");sourceField.className="atlas-settings-banner-choice";
 sourceField.append(el("span","Icon source"),select,segmented.element);
 decorate(sourceField,"iconSource","Icon source");
 root.append(sourceField,row,publication);
 renderRow();
 return root;
}
