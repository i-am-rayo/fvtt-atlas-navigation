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
  const root=el("div",null,"atlas-territory-line-controls");
  const style=territoryLineStyle(appearance);
  const patternField=el("div","Border pattern");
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
  root.appendChild(patternField);
  const opacity=el("div","Opacity");
  const reset=el("button","Use default");
  reset.type="button";reset.disabled=disabled||appearance.fillOpacity==null;
  const range=createSettingsNumberRange(Math.round(effectiveTerritoryFillOpacity(appearance,{
    tierDefault:defaultOpacity})*100),{min:0,max:50,step:1,label:"Opacity",unit:"%",
    onInput:value=>{change("fillOpacity",value/100);reset.disabled=disabled;}});
  range.slider.disabled=range.number.disabled=disabled;
  reset.addEventListener("click",()=>{
    change("fillOpacity",null);range.setValue(Math.round(defaultOpacity*100));reset.disabled=true;
  });
  opacity.append(range.element,reset);
  const field=(key,label,type,value)=>{
    const wrapper=el("label",label),input=el("input");
    input.type=type;input.disabled=disabled;
    if(type==="checkbox")input.checked=value;
    else input.value=value;
    input.addEventListener("change",()=>change(key,type==="checkbox"?input.checked:input.value));
    wrapper.appendChild(input);
    return wrapper;
  };
  const primary=el("div",null,"atlas-territory-line-primary");
  primary.append(regionColorField,opacity,field("lineEnabled","Border","checkbox",style.enabled),
    field("lineColor","Border color","color",style.color??regionColor));
  const secondary=el("div",null,"atlas-territory-line-outline");
  secondary.append(field("regionBorderEnabled","Border outline","checkbox",appearance.regionBorderEnabled),
    field("regionBorderColor","Outline color","color",appearance.regionBorderColor));
  root.append(primary,secondary);
  return root;
}

export function previewTerritoryLine(element,appearance,regionColor,defaultOpacity){
  const style=territoryLineStyle(appearance);
  const opacity=effectiveTerritoryFillOpacity(appearance,{tierDefault:defaultOpacity});
  element.style.backgroundColor="color-mix(in srgb, "+regionColor+" "+opacity*100+"%, transparent)";
  element.style.border=style.enabled?"2px "+style.pattern+" "+(style.color??regionColor):"2px solid transparent";
  element.style.outline=style.enabled&&appearance.regionBorderEnabled?
    "2px solid "+appearance.regionBorderColor:"none";
}
