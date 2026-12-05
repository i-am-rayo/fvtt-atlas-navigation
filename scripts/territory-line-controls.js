import {settingsLabel} from "./settings-labels.js";
import {createSettingsInput} from "./settings-input.js";
import {createSettingsCaption,createSettingsControlPair,createSettingsRows} from "./settings-layout.js";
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

export function territoryLineControls({appearance,defaultOpacity,regionColor,regionColorField,change,disabled=false}){
  const root=createSettingsRows();root.className+=" atlas-territory-line-controls";
  const style=territoryLineStyle(appearance);
  const patternField=el("div",null,"atlas-settings-captioned-control");
  patternField.appendChild(createSettingsCaption(settingsLabel("borderPattern")));
  const select=el("select");
  const patterns=[["solid",settingsLabel("solid")],["dashed",settingsLabel("dashed")],["dotted",settingsLabel("dotted")]];
  for(const [id,text] of patterns){
    const option=el("option",text);option.value=id;select.appendChild(option);
  }
  select.value=style.pattern;select.disabled=disabled;select.hidden=true;
  const choosePattern=value=>change("linePattern",value);
  select.addEventListener("change",()=>choosePattern(select.value));
  patternField.append(select,createSettingsSegmentedChoice(select,patterns,{
    label:settingsLabel("borderPattern"),onChange:choosePattern}).element);
  root.appendChild(patternField);
  const opacity=el("div",null,"atlas-settings-captioned-control");
  opacity.appendChild(createSettingsCaption(settingsLabel("opacity")));

  const range=createSettingsNumberRange(Math.round(effectiveTerritoryFillOpacity(appearance,{
    tierDefault:defaultOpacity})*100),{min:0,max:50,step:1,label:settingsLabel("opacity"),unit:"%",
    onInput:value=>change("fillOpacity",value/100)});
  range.slider.disabled=range.number.disabled=disabled;
  opacity.appendChild(range.element);
  const field=(key,label,type,value)=>{
    const wrapper=el("label"),input=createSettingsInput(type,value,{ariaLabel:label});
    input.disabled=disabled;
    input.addEventListener("change",()=>change(key,type==="checkbox"?input.checked:input.value));
    wrapper.append(createSettingsCaption(label),input);
    return wrapper;
  };
  root.append(opacity,regionColorField,createSettingsControlPair(
    field("lineEnabled",settingsLabel("border"),"checkbox",style.enabled),
    field("lineColor",settingsLabel("borderColor"),"color",style.color??regionColor)));
  return root;
}

export function previewTerritoryLine(element,appearance,regionColor,defaultOpacity,playerScale=1){
  const style=territoryLineStyle(appearance);
  const opacity=effectiveTerritoryFillOpacity(appearance,{tierDefault:defaultOpacity,playerScale});
  element.style.backgroundColor="color-mix(in srgb, "+regionColor+" "+opacity*100+"%, transparent)";
  element.style.border=style.enabled?"2px "+style.pattern+" "+(style.color??regionColor):"2px solid transparent";
}
