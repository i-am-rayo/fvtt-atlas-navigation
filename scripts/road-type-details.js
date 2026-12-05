import {availableMovementActions} from "./native-movement-cost.js";
import {createSettingsCaption} from "./settings-layout.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {createSettingsSelect,sortAtlasByLabel,compareAtlasLabels} from "./settings-select.js";

const categories=[["land","Land"],["water","Water"],["air","Air"]];
const element=(tag,text)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
};

export function createRoadTypePicker(types,initialId){
  const modeFor=id=>types.find(type=>type.id===id)?.mode??"land";
  const choices=categories.map(([mode,label])=>[mode,label,{
    disabled:mode!=="land"&&!types.some(type=>type.mode===mode)
  }]);
  const category=createSettingsSelect(choices,{selectedId:modeFor(initialId),alphabetize:false});
  category.hidden=true;category.dataset.atlasIgnoreDirty="";
  const select=createSettingsSelect([],{name:"atlasRoadPresetId",ariaLabel:"Road type"});
  const selectedByCategory=new Map([[modeFor(initialId),initialId??""]]);
  let displayedCategory=modeFor(initialId);
  const populate=(mode,selected)=>{
    const options=sortAtlasByLabel(types.filter(type=>type.mode===mode),type=>type.name)
      .map(type=>[type.id,type.name]);
    if(mode==="land")options.unshift(["","No type (uses Land)"]);
    if(selected&&!options.some(([id])=>id===selected))
      options.push([selected,"Unavailable Road type"]);
    const list=createSettingsSelect(options,{selectedId:selected,alphabetize:false});
    select.replaceChildren(...list.children);
    select.value=selected;
  };
  const toggle=createSettingsSegmentedChoice(category,choices,{label:"Road category",onChange:mode=>{
    selectedByCategory.set(displayedCategory,select.value);
    const candidate=selectedByCategory.has(mode)?selectedByCategory.get(mode):
      sortAtlasByLabel(types.filter(type=>type.mode===mode),type=>type.name)[0]?.id??"";
    displayedCategory=mode;
    populate(mode,candidate);
    select.dispatchEvent(new Event("change",{bubbles:true}));
  }});
  select.addEventListener("change",()=>selectedByCategory.set(displayedCategory,select.value));
  const categoryRow=element("div");categoryRow.className="atlas-settings-banner-choice";
  categoryRow.append(createSettingsCaption("Category"),category,toggle.element);
  const restore=id=>{
    category.value=modeFor(id);displayedCategory=category.value;
    selectedByCategory.set(displayedCategory,id??"");toggle.sync();populate(category.value,id??"");
  };
  restore(initialId);
  return {categoryRow,select,restore};
}

export function createRoadMovementCosts({actions=availableMovementActions(),
  localize=label=>globalThis.game?.i18n?.localize?.(label)??label}={}){
  const section=element("fieldset");section.className="atlas-road-movement-cost";
  const controls=element("div");controls.className="atlas-road-cost-grid";
  const help=element("small");
  section.append(element("legend","Movement cost"),controls,help);
  const update=type=>{
    controls.replaceChildren();
    const order=["walk","fly","swim","burrow"];
    const sorted=[...actions].sort((a,b)=>{
      const left=order.indexOf(a.id),right=order.indexOf(b.id);
      return (left<0?order.length:left)-(right<0?order.length:right)||
        compareAtlasLabels(a.id,b.id);
    });
    for(const {id,label} of sorted){
      const localized=String(localize(label)??label);
      const caption=localized[0]?.toUpperCase()+localized.slice(1);
      const value=type?.movementCosts?.[id];
      let control;
      if(value==null){
        control=element("span","Native");
        control.className="atlas-road-native-cost";
      }
      else{
        const standard=value>=0.25&&Math.abs(value*4-Math.round(value*4))<1e-8;
        const range=createSettingsNumberRange(value,{
          min:standard?0.25:0.1,max:10,step:standard?0.25:"any",
          numberStep:standard?0.25:"any",label:localized,unit:"×"
        });
        for(const input of [range.slider,range.number]){
          input.disabled=true;input.dataset.atlasIgnoreDirty="";
        }
        control=range.element;
      }
      const row=element("div");row.className="atlas-settings-captioned-control";
      row.append(createSettingsCaption(caption),control);controls.appendChild(row);
    }
    help.textContent=type?"Values from "+type.name+". ×1.00 is normal; higher is slower.":
      "No type assigned. ×1.00 is normal; higher is slower.";
  };
  return {section,update};
}
