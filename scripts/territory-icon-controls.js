import {createSettingsControlPair,createSettingsRows} from "./settings-layout.js";
import {createCheckpointIconPicker} from "./checkpoint-icon-control.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {createSettingsSelect} from "./settings-select.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {territoryIconSource} from "./territory-appearance-model.js";

const el=(tag,text)=>{
 const node=document.createElement(tag);if(text)node.textContent=text;return node;
};
export function territoryIconControls({read,stage,linked,editable,allowPublication=false}){
 const root=createSettingsRows(),row=createSettingsControlPair();
 row.className+=" atlas-settings-picker-size atlas-territory-icon-row";
 const items=[["off","Off"],...(linked?[["inherit","Inherit from Map Marker"]]:[]),
  ["fa","Font Awesome Free icon"],["foundry","Custom Foundry image"]];
 const source=()=>territoryIconSource(read());
 const visibleSource=()=>source()==="inherit"&&!linked?"off":source();
 const select=createSettingsSelect(items,{selectedId:visibleSource(),ariaLabel:"Icon source"});
 select.hidden=true;select.disabled=!editable;
 const stageField=(key,value)=>stage({...read(),[key]:value});
 const changeSource=next=>{
  if(next===source())return;
  const previous=read();
  stage({...previous,iconSource:next,iconPlayerVisible:false,
    ...(next==="fa"?{iconId:previous.iconId??"location-dot"}:{}),
    ...(next==="foundry"?{iconPath:previous.iconPath??"icons/svg/mystery-man.svg"}:{})});
  renderRow();
 };
 const segmented=createSettingsSegmentedChoice(select,items,{label:"Icon source",onChange:changeSource});
 const publication=el("div");publication.className="atlas-settings-checklist";
 const renderRow=()=>{
  const mode=visibleSource(),appearance=read();
  row.replaceChildren();row.hidden=mode==="off";
  publication.replaceChildren();publication.hidden=true;
  if(row.hidden)return;
  const choice=el("div");
  if(mode==="fa"&&editable)choice.appendChild(createCheckpointIconPicker({compact:true,
    selectedId:appearance.iconId,onChange:id=>stageField("iconId",id)}).element);
  if(mode==="foundry"){
   const picker=el("button","Choose image");picker.type="button";
   picker.disabled=!editable;picker.title=appearance.iconPath;
   picker.addEventListener("click",()=>{
    const FilePicker=globalThis.foundry?.applications?.apps?.FilePicker?.implementation??globalThis.FilePicker;
    if(!FilePicker)return;
    new FilePicker({type:"image",current:read().iconPath,callback:path=>{
      if(source()!=="foundry"||!picker.isConnected)return;
      stageField("iconPath",path);picker.title=read().iconPath;
    }}).browse();
   });choice.appendChild(picker);
  }
  const size=el("div","Icon size");size.className="atlas-settings-captioned-control";
  const range=createSettingsNumberRange(appearance.iconSize,{min:12,max:64,label:"Icon size (px)",unit:"px",
    onInput:value=>stageField("iconSize",value)});
  range.slider.disabled=range.number.disabled=!editable;
  size.appendChild(range.element);
  if(choice.children.length)row.appendChild(choice);
  row.appendChild(size);
  if(allowPublication&&(mode==="fa"||mode==="foundry")){
   const label=el("label","Show icon to players"),input=el("input");
   input.type="checkbox";input.checked=appearance.iconPlayerVisible===true;input.disabled=!editable;
   input.addEventListener("change",()=>stageField("iconPlayerVisible",input.checked));
   label.prepend(input);publication.appendChild(label);
   publication.hidden=false;
  }

 };
 select.addEventListener("change",()=>changeSource(select.value));
 root.append(el("span","Icon"),select,segmented.element,row,publication);
 renderRow();
 return root;
}
