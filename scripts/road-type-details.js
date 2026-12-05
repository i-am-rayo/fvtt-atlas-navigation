import {roadTypeGroups,roadTypeGroup,roadTypeVariant,sortedRoadTypes,ROAD_TYPE_CONDITIONS,roadTypeForCondition} from "./road-type-taxonomy.js";
import {availableMovementActions} from "./native-movement-cost.js";
import {createSettingsCaption} from "./settings-layout.js";
import {createAtlasMovementCostGrid} from "./atlas-movement-cost-grid.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {createSettingsSelect,sortAtlasByLabel} from "./settings-select.js";

const categories=[["land","Land"],["water","Water"],["air","Air"]];
const element=(tag,text)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
};

export function createRoadTypePicker(types,initialId){
  const lookup=new Map(types.map(type=>[type.id,type]));
  const modeFor=id=>lookup.get(id)?.mode??"land";
  const choices=categories.map(([mode,label])=>[mode,label,{
    disabled:mode!=="land"&&!types.some(type=>type.mode===mode)
  }]);
  const category=createSettingsSelect(choices,{selectedId:modeFor(initialId),alphabetize:false});
  category.hidden=true;category.dataset.atlasIgnoreDirty="";
  const select=createSettingsSelect([],{name:"atlasRoadPresetId",ariaLabel:"Road type"});
  const categoryRow=element("div");categoryRow.className="atlas-settings-banner-choice";
  const selectionRow=element("div");selectionRow.className="atlas-road-taxonomy";
  const field=(label,control)=>{
    const row=element("label");row.className="atlas-settings-captioned-control";
    row.append(createSettingsCaption(label),control);return row;
  };
  const environment=createSettingsSelect([],{ariaLabel:"Environment"});
  environment.dataset.atlasIgnoreDirty="";
  const environmentRow=field("Environment",environment);
  const tierRow=field("Road type",select);
  tierRow.classList.add("atlas-road-type-tier-row");
  const condition=createSettingsSelect(ROAD_TYPE_CONDITIONS.map(label=>[label,label]),{
    selectedId:"Calm",alphabetize:false});
  condition.hidden=true;condition.dataset.atlasIgnoreDirty="";
  const conditionGroup=createSettingsSegmentedChoice(condition,
    ROAD_TYPE_CONDITIONS.map(label=>[label,label]),
    {label:"Road condition",onChange:value=>{
      const type=roadTypeForCondition(types,displayedCategory,value);
      if(!type)return;
      select.value=type.id;
      selectedByCategory.set(displayedCategory,type.id);
      select.dispatchEvent(new Event("change",{bubbles:true}));
    }});
  const conditionRow=element("div");conditionRow.className="atlas-settings-banner-choice atlas-road-type-condition-row";
  conditionRow.append(createSettingsCaption("Condition"),condition,conditionGroup.element);
  selectionRow.append(environmentRow,tierRow,conditionRow);
  const selectedByCategory=new Map([[modeFor(initialId),initialId??""]]);
  let displayedCategory=modeFor(initialId);
  function populate(mode,id){
    const group=roadTypeGroup(lookup.get(id));
    const groups=roadTypeGroups(types,mode);
    const options=groups.map(name=>[name,name]);
    environment.replaceChildren(...createSettingsSelect(options,{
      selectedId:groups.includes(group)?group:groups[0],alphabetize:false}).children);
    environment.value=groups.includes(group)?group:(groups[0]??"Other");
    const land=mode==="land";
    environmentRow.hidden=!land&&groups.length<=1;
    const standard=!land&&environment.value===mode[0].toUpperCase()+mode.slice(1)&&
      Boolean(roadTypeForCondition(types,mode,"Calm"))&&
      (id==null||roadTypeVariant(lookup.get(id))!=="");
    const conditionType=lookup.get(id);
    const known=conditionType&&ROAD_TYPE_CONDITIONS.includes(roadTypeVariant(conditionType))&&
      roadTypeGroup(conditionType)!=="Other";
    conditionRow.hidden=land||!(standard&&(known||!id));
    tierRow.hidden=!land&&!conditionRow.hidden;
    // Keep the single persisted preset select in the form, even when a
    // condition toggle is shown; omit the irrelevant condition row on Land.
    selectionRow.replaceChildren(tierRow,...(!conditionRow.hidden?[conditionRow]:[]));
    const filtered=sortedRoadTypes(types,mode,environment.value);
    const list=filtered.map(type=>[type.id,roadTypeVariant(type)]);
    if(land)list.unshift(["","No type (uses Land)"]);
    // Historical IDs never become selectable options on the v4-only list.
    select.replaceChildren(...createSettingsSelect(list,{selectedId:id,alphabetize:false}).children);
    select.value=list.some(([key])=>key===id)?id:(id?"":list[0]?.[0]??"");
    if(!land&&known){condition.value=roadTypeVariant(conditionType);conditionGroup.sync();}
  }
  const toggle=createSettingsSegmentedChoice(category,choices,{label:"Road category",onChange:mode=>{
    selectedByCategory.set(displayedCategory,select.value);
    const selected=selectedByCategory.has(mode)?selectedByCategory.get(mode):
      sortedRoadTypes(types,mode)[0]?.id??"";
    displayedCategory=mode;
    populate(mode,selected);
    select.dispatchEvent(new Event("change",{bubbles:true}));
  }});
  categoryRow.append(createSettingsCaption("Category"),category,toggle.element);
  environment.addEventListener("change",()=>{
    const initial=sortedRoadTypes(types,displayedCategory,environment.value)[0]?.id??"";
    populate(displayedCategory,initial);
    selectedByCategory.set(displayedCategory,initial);
    select.dispatchEvent(new Event("change",{bubbles:true}));
  });
  select.addEventListener("change",()=>selectedByCategory.set(displayedCategory,select.value));
  const restore=id=>{
    displayedCategory=modeFor(id);
    category.value=displayedCategory;
    selectedByCategory.set(displayedCategory,id??"");
    toggle.sync();populate(displayedCategory,id);
  };
  restore(initialId);
  return {categoryRow,environmentRow,tierRow,conditionRow,
    selectionRow,taxonomyRow:selectionRow,select,restore};
}

/** Transient Road-specific movement-cost editing; only Road Settings Save persists it.
 * World Road type and native Region documents are never modified here. */
export function createRoadMovementCosts({actions=availableMovementActions(),
  initialOverrides={},localize=label=>globalThis.game?.i18n?.localize?.(label)??label}={}){
  const section=element("fieldset");section.className="atlas-road-movement-cost";
  const legend=element("legend","Movement cost");
  const controls=element("div");controls.className="atlas-road-cost-grid";
  const badge=element("small");badge.className="atlas-road-custom-cost-badge";
  const help=element("small");
  const reset=element("button","Reset to Road type");
  reset.type="button";reset.className="atlas-settings-secondary-button atlas-road-reset-cost";
  reset.title="Restore inherited movement costs from the selected Road type";
  let selectedType=null;
  let overrides={...initialOverrides};
  let currentGrid=null;
  const supported=new Set(actions.map(action=>action.id));
  const inherited=(id,type=selectedType)=>
    type?.movementCosts?.[id]??type?.movementCostMultiplier??1;
  const validateCosts=(values=null)=>{
    const next={};
    for(const {id} of actions){
      const raw=values?.["atlasRoadCost_"+id]??currentGrid?.fields.get(id)?.number.value;
      if(raw==null)continue;
      const value=Number(raw);
      if(String(raw).trim()===""||!Number.isFinite(value)||value<0.1||value>10)
        throw Error("Enter a movement cost between ×0.10 and ×10.00 for "+id+".");
      if(value!==inherited(id))next[id]=value;
    }
    // Unknown historical actions must survive ordinary supported-action edits.
    for(const [id,value] of Object.entries(overrides))
      if(!supported.has(id))next[id]=value;
    return next;
  };
  const display=()=>{
    const unknown=Object.keys(overrides).filter(key=>!supported.has(key)).length;
    const custom=Object.keys(overrides).length>0;
    badge.textContent=custom?"Custom Road costs":"Inherited from Road type";
    help.textContent=(selectedType?"Road type: "+selectedType.name+". ":
      "No Road type assigned. ")+"×1.00 is normal; higher is slower."+
      (unknown?" "+unknown+" unsupported saved action(s) are preserved, not applied.":"");
    reset.disabled=!custom;
  };
  const capture=(values=null)=>{
    if(currentGrid)overrides=validateCosts(values);
    display();return {...overrides};
  };
  const update=(type,force=false)=>{
    if(currentGrid&&!force)capture();
    selectedType=type??null;
    const costs=Object.fromEntries(actions.map(({id})=>[id,
      Object.hasOwn(overrides,id)?overrides[id]:inherited(id)]));
    currentGrid=createAtlasMovementCostGrid({
      actions,costs,namePrefix:"atlasRoadCost_",wire:true,
      onChange:()=>{try{capture();}catch{badge.textContent="Invalid movement cost";}}
    });
    controls.replaceChildren(currentGrid.grid);
    display();
  };
  reset.addEventListener("click",()=>{
    overrides={};currentGrid=null;update(selectedType,true);
    section.dispatchEvent(new Event("change",{bubbles:true}));
  });
  section.append(legend,badge,controls,help,reset);
  return {section,update,readOverrides:capture,hasCustom:()=>Object.keys(capture()).length>0,
    reset};
}
