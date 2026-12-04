import {createSettingsInput} from "./settings-input.js";
import {createSettingsControlPair,createSettingsRows} from "./settings-layout.js";
import {createSettingsIconButton} from "./settings-controls.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {territoryLineStyle} from "./territory-appearance-model.js";
import {effectiveTerritoryFillOpacity} from "./territory-fill-opacity.js";

const el=(tag,text,className)=>{
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(className)node.className=className;
  return node;
};

export function territoryLineControls({appearance,defaultOpacity,regionColor,regionColorField,change,disabled=false,decorate=()=>{}}){
  const root=createSettingsRows();root.className+=" atlas-territory-line-controls";
  const style=territoryLineStyle(appearance);
  const patternField=el("div","Border pattern","atlas-settings-captioned-control");
  const select=el("select");
  const patterns=[["solid","Solid"],["dashed","Dashed"],["dotted","Dotted"]];
  for(const [id,text] of patterns){
    const option=el("option",text);option.value=id;select.appendChild(option);
  }
  select.value=style.pattern;select.disabled=disabled;select.hidden=true;
  const choosePattern=value=>change("linePattern",value);
  select.addEventListener("change",()=>choosePattern(select.value));
  patternField.append(select,createSettingsSegmentedChoice(select,patterns,{
    label:"Border pattern",onChange:choosePattern}).element);
  decorate(patternField,"linePattern","Border pattern");root.appendChild(patternField);
  const opacity=el("div","Opacity","atlas-settings-captioned-control");
  const reset=createSettingsIconButton({icon:"rotate-left",label:"Use default"});
  reset.disabled=disabled||appearance.fillOpacity==null;
  const range=createSettingsNumberRange(Math.round(effectiveTerritoryFillOpacity(appearance,{
    tierDefault:defaultOpacity})*100),{min:0,max:50,step:1,label:"Opacity",unit:"%",
    onInput:value=>{change("fillOpacity",value/100);reset.disabled=disabled;}});
  range.slider.disabled=range.number.disabled=disabled;
  reset.addEventListener("click",()=>{
    change("fillOpacity",null);range.setValue(Math.round(defaultOpacity*100));reset.disabled=true;
  });
  range.element.appendChild(reset);
  opacity.appendChild(range.element);
  const field=(key,label,type,value)=>{
    const wrapper=el("label",label),input=createSettingsInput(type,value,{ariaLabel:label});
    input.disabled=disabled;
    input.addEventListener("change",()=>change(key,type==="checkbox"?input.checked:input.value));
    wrapper.appendChild(input);decorate(wrapper,key,label);
    return wrapper;
  };
  root.append(opacity,regionColorField,createSettingsControlPair(
    field("lineEnabled","Border","checkbox",style.enabled),
    field("lineColor","Border color","color",style.color??regionColor)));
  return root;
}

export function previewTerritoryLine(element,appearance,regionColor,defaultOpacity,playerScale=1){
  const style=territoryLineStyle(appearance);
  const opacity=effectiveTerritoryFillOpacity(appearance,{tierDefault:defaultOpacity,playerScale});
  element.style.backgroundColor="color-mix(in srgb, "+regionColor+" "+opacity*100+"%, transparent)";
  element.style.border=style.enabled?"2px "+style.pattern+" "+(style.color??regionColor):"2px solid transparent";
}
