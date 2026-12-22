import {closeSettingsDraft,guardSettingsDialog,trackSettingsChanges,interceptDialogHeaderClose} from "./settings-close-guard.js";
import {createAtlasRecordWindows,renderAtlasRecordWindow} from "./atlas-record-window.js";
import {createAtlasConfirmationContent,roadTypeCostConfirmation} from "./settings-confirmation-content.js";
import {roadTypeGroups,sortedRoadTypes,roadTypeGroup,roadTypeVariant} from "./road-type-taxonomy.js";
import {createSettingsCaption} from "./settings-layout.js";
import {createAtlasMovementCostGrid} from "./atlas-movement-cost-grid.js";
import {ROAD_TYPE_CUSTOM,ROAD_TYPE_BEGINNING,roadTypeEnvironmentOptions,
  roadTypeVariantOptions,canonicalRoadTypeValue,roadTypeDisplayName,
  roadTypeDuplicate,prepareRoadTypeSave} from "./road-type-editor-model.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {enhanceAppearanceSections} from "./atlas-record-window-enhancements.js";
/**
 * Foundry v14 world-scoped Travel Preset configuration submenu.
 * No native Region Behavior is created or modified by this editor.
 */
import {createRecordSaveStatus,createSettingsSaveButton} from "./settings-layout.js";
import {settingsFormValues,createSettingsInput} from "./settings-input.js";
import {roadAppearanceForm,roadAppearanceFromForm,saveWorldRoadAppearanceProfiles} from "./road-appearance-settings.js";
import {readWorldRoadAppearance} from "./road-appearance.js";
import { MODULE_ID, readAtlas } from "./atlas-storage.js";
import { TRAVEL_PRESET_SETTING, REGION_TRAVEL_PRESET_FLAG, TRAVEL_TYPES,
  defaultTravelPresets,validateTravelPresets,upsertTravelPreset,
  removeTravelPreset,presetCostSummary,defaultTravelPresetColor } from "./travel-preset-model.js";
import { availableMovementActions, unavailableMovementActions } from "./native-movement-cost.js";
import { createSettingsSelect,sortAtlasByLabel,compareAtlasLabels } from "./settings-select.js";
import { createSettingsCategoryTabs } from "./settings-category-tabs.js";
import { createAtlasAddButton } from "./ui-action-button.js";

const TYPE_LABELS = { land: "Land", air: "Air", water: "Water" };


/** Read-only grouping for Road Type and Region projections; no old-ID catalog. */
export function travelPresetDisplayGroup(preset){
  const mode=TYPE_LABELS[preset?.mode]??preset?.mode??"Land";
  const name=String(preset?.name??"Unknown Road type");
  return {group:mode,subgroup:null,name};
}

export function readWorldTravelPresets() {
  return validateTravelPresets(globalThis.game?.settings?.get?.(MODULE_ID, TRAVEL_PRESET_SETTING)
    ?? defaultTravelPresets());
}

export function registerWorldTravelPresets() {
  game.settings.register(MODULE_ID, TRAVEL_PRESET_SETTING, {
    name: "Atlas Surface Presets",
    hint: "World-wide surface appearance and movement-cost suggestions; no native Behavior updates on edit.",
    scope: "world",
    config: false,
    type: Object,
    default: defaultTravelPresets()
  });
  game.settings.registerMenu(MODULE_ID, "atlasTravelPresetsMenu", {
    name: "Atlas — Road Types",
    label: "Road Types",
    hint: "World Land, Water and Air surface appearance and suggested movement costs. Existing native Region Behaviors change only after explicit GM approval.",
    icon: "fa-solid fa-route",
    type: AtlasTravelPresetSettings,
    restricted: true
  });
}

function node(tag, content = null) {
  const element = document.createElement(tag);
  if (content !== null) element.textContent = content;
  return element;
}

function button(label, callback, title = label) {
  const element = node("button", label);
  element.type = "button";
  element.title = title;
  element.addEventListener("click", async () => {
    element.disabled = true;
    try { await callback(); }
    catch (error) {
      console.error("[" + MODULE_ID + "] " + label, error);
      ui.notifications.error(error.message || String(error));
    } finally { element.disabled = false; }
  });
  return element;
}

function worldPresetUses(presetId) {
  const users = [];
  for (const scene of game.scenes ?? []) {
    try {
      const atlas = readAtlas(scene);
      for (const road of atlas.roads ?? []) {
        if (road.travelPresetId === presetId) users.push(scene.name + " / " + road.name);
      }
    } catch {
      // A corrupt or future-schema Scene is not rewritten by the preset editor.
    }
    for (const region of scene.regions?.values?.() ?? []) {
      const flag = region.getFlag(MODULE_ID, REGION_TRAVEL_PRESET_FLAG);
      if (flag?.presetId === presetId) users.push(scene.name + " / " + region.name);
    }
  }
  return users;
}

/** Count only authored Roads; no writes or native Region inference. */
export function countRoadTypeAffected(id){
  let total=0;
  for(const scene of game.scenes??[]){
    let atlas;
    try{atlas=readAtlas(scene);}catch{continue;}
    total+=(atlas.roads??[]).filter(r=>r.travelPresetId===id).length;
  }
  return total;
}

function roadTypeUsage(id){
  let count=0,custom=0,incomplete=0;
  for(const scene of game.scenes??[]){
    try{
      const matches=(readAtlas(scene).roads??[]).filter(road=>road.travelPresetId===id);
      count+=matches.length;
      custom+=matches.filter(road=>
        Object.keys(road.movementCostOverrides??{}).length>0).length;
    }catch{incomplete++;}
  }
  return {count,custom,incomplete};
}

export function readRoadTypeDialogDraft(editor,{existing,inUse,supported}){
  const select=name=>editor.querySelector('[name="'+name+'"]');
  const selectedMode=existing&&inUse?existing.mode:select("presetMode").value;
  const rawEnvironment=select("atlasPresetGroup").value===ROAD_TYPE_CUSTOM?
    editor.querySelector('[aria-label="Custom Environment"]').value:
    select("atlasPresetGroup").value;
  const rawVariant=select("atlasPresetVariant").value===ROAD_TYPE_CUSTOM?
    editor.querySelector('[aria-label="Custom Road type"]').value:
    select("atlasPresetVariant").value;
  const costs={...(existing?.movementCosts??{})};
  for(const action of supported){
    const input=select("atlasCost_"+action.id);
    if(!input.value.trim()||!input.checkValidity())
      throw Error("Enter a valid movement cost for "+action.id+".");
    const cost=Number(input.value);
    if(!Number.isFinite(cost)||cost<0.1||cost>10)
      throw Error("Movement costs must be between ×0.10 and ×10.00.");
    costs[action.id]=cost; // Explicit neutral 1.00 is not an omitted override.
  }
  const color=select("presetColor").value;
  if(!/^#[0-9a-f]{6}$/i.test(color))
    throw Error("Terrain colour needs a six-digit hex code (#RRGGBB).");
  return {mode:selectedMode,environment:rawEnvironment,variant:rawVariant,
    placeAfter:select("atlasPresetAfter").value,color:color.toUpperCase(),
    movementCosts:costs};
}
const roadTypeWindows=createAtlasRecordWindows();
export class AtlasTravelPresetSettings extends foundry.applications.api.ApplicationV2 {
  render(...args){
    return renderAtlasRecordWindow(roadTypeWindows,"world",this,()=>super.render(...args));
  }
  _onClose(...args){
    roadTypeWindows.forget("world",this);
    return super._onClose?.(...args);
  }
  static focusOpen(){return roadTypeWindows.focus("world");}

  static DEFAULT_OPTIONS = {
    classes:["atlas-cartography"],
    id: "fvtt-atlas-travel-presets",
    window: { title: "Atlas — Road Types", resizable: true },
    position: { width: 690, height: 630 }
  };

  async close(options){
    return closeSettingsDraft(this,{title:"Road Types",isDirty:this._isDirty,
      save:this._saveDraft,canSave:()=>this._canSave?.()===true},()=>super.close(options));
  }

  async _renderHTML() {
    const presets = readWorldTravelPresets();
    const root = node("div");
    root.className="atlas-road-types atlas-record-editor";
    this.appearanceBaseline??=readWorldRoadAppearance();
    this.appearanceForms??=new Map();
    const tabs=createSettingsCategoryTabs({id:"atlas-surface-catalog",
      modes:[["land","Land"],["water","Water"],["air","Air"]],
      active:this.activeCategory??"land",onChange:id=>{this.activeCategory=id;syncView();}});

    root.appendChild(tabs.nav);
    this.activeView??="terrain";
    const viewSelect=createSettingsSelect([["appearance","Appearance"],["terrain","Terrain view"]],{
      selectedId:this.activeView,alphabetize:false});
    viewSelect.hidden=true;
    const viewToggle=createSettingsSegmentedChoice(viewSelect,
      [["appearance","Appearance"],["terrain","Terrain view"]],
      {label:"Road Types view",onChange:value=>{this.activeView=value;syncView();}});
    const viewBar=node("div");viewBar.className="atlas-road-types-view-toggle";
    viewBar.append(viewSelect,viewToggle.element);root.append(viewBar);
    const viewPanels=new Map();
    const syncView=()=>{
      for(const [mode,panels] of viewPanels){
        panels.appearance.hidden=this.activeView!=="appearance";
        panels.terrain.hidden=this.activeView!=="terrain";
      }
    };
    const scroll=node("div");
    scroll.className="atlas-world-category-scroll";

    root.appendChild(scroll);
    for (const mode of ["land","water","air"]) {
      const section=node("div");section.className="atlas-settings-rows";
      const appearancePanel=node("div");appearancePanel.className="atlas-road-types-appearance";
      const terrainPanel=node("div");terrainPanel.className="atlas-road-types-terrain";
      viewPanels.set(mode,{appearance:appearancePanel,terrain:terrainPanel});
      let appearance=this.appearanceForms.get(mode);
      if(!appearance){
        appearance=roadAppearanceForm(this.appearanceBaseline.profiles[mode],{
          previewFirst:true,roadName:"Sample Road",lineTitle:"Default look"});
        appearance.dataset.atlasMode="edit";
        enhanceAppearanceSections(appearance,"road-types");
        this.appearanceForms.set(mode,appearance);
      }
      appearancePanel.appendChild(appearance);
      const fieldset = node("fieldset");
      const legend = node("legend");
      legend.className="atlas-world-category-legend";
      legend.appendChild(node("span","Road types"));
      const add=createAtlasAddButton("Add "+TYPE_LABELS[mode]+" Road type");
      add.addEventListener("click",async()=>{
        if(add.disabled)return;
        add.disabled=true;
        try{await this._editPreset(null,mode);}
        catch(error){ui.notifications.error(error.message??String(error));}
        finally{add.disabled=false;}
      });
      legend.appendChild(add);
      fieldset.appendChild(legend);
      const group=presets.presets.filter(p=>p.mode===mode);
      if(!group.length)fieldset.appendChild(node("p","No Road types yet. Use + to add one."));
      const groups=mode==="land"?roadTypeGroups(group,mode):
        [...new Set(group.map(p=>roadTypeGroup(p)))].sort((a,b)=>
          a==="Other"?1:b==="Other"?-1:compareAtlasLabels(a,b));
      for(const groupName of groups){
        const list=sortedRoadTypes(group,mode,groupName);
        const destination=node("section");destination.className="atlas-road-type-group";
        if(mode==="land"||groupName==="Other"||groups.length>1){
          const heading=node("h4",groupName);
          heading.className="atlas-road-type-group-heading";
          destination.appendChild(heading);
        }
        for(const preset of list){
          const row=node("div");row.className="atlas-road-type-row";
          row.dataset.roadTypeId=preset.id;
          const swatch=node("span");swatch.className="atlas-road-type-swatch";
          swatch.style.backgroundColor=preset.color;
          swatch.title="Native Region color "+preset.color;
          const info=node("div");info.className="atlas-road-type-details";
          info.appendChild(node("span",mode==="land"?roadTypeVariant(preset):
            (groupName==="Other"?preset.name:roadTypeVariant(preset))));
          const metadata=node("div");metadata.className="atlas-road-type-meta";
          metadata.append(node("span",presetCostSummary(preset)));
          info.appendChild(metadata);
          const actions=node("div");actions.className="atlas-road-type-actions";
          actions.append(button("Edit",()=>this._editPreset(preset)),
            button("Delete",()=>this._deletePreset(preset)));
          row.append(swatch,info,actions);destination.appendChild(row);
        }
        fieldset.appendChild(destination);
      }
      terrainPanel.appendChild(fieldset);
      section.append(appearancePanel,terrainPanel);
      scroll.appendChild(tabs.addPanel(mode,section));
    }
    syncView();
    const footer=node("footer");footer.className="atlas-world-category-footer";
    const save=createSettingsSaveButton("Save");
    const status=createRecordSaveStatus(save,{
      dirtyLabel:"Unsaved category look changes",savedLabel:"Category looks saved"
    });
    const readProfiles=()=>Object.fromEntries([...this.appearanceForms].map(([mode,form])=>
      [mode,roadAppearanceFromForm(settingsFormValues(form.querySelectorAll("[name]")))]));
    let saving=false;
    const sync=()=>{
      if(saving)return;
      try{status.update(JSON.stringify(readProfiles())!==this.appearanceSnapshot);}
      catch(error){status.update(true,{error:error.message});}
    };
    this.appearanceSnapshot??=JSON.stringify(readProfiles());
    root.addEventListener("input",sync);root.addEventListener("change",sync);
    root.addEventListener("click",()=>queueMicrotask(sync));
    const saveDraft=async()=>{
      if(saving||save.disabled)return false;
      saving=true;save.disabled=true;
      try{
        const profiles=readProfiles();
        await saveWorldRoadAppearanceProfiles(this.appearanceBaseline,profiles);
        this.appearanceBaseline={...this.appearanceBaseline,profiles};
        this.appearanceSnapshot=JSON.stringify(profiles);
        status.update(false,{savedUntil:Date.now()+3000});return true;
      }catch(error){status.update(true,{error:error.message});return false;}
      finally{saving=false;}
    };
    this._isDirty=()=>{try{return JSON.stringify(readProfiles())!==this.appearanceSnapshot;}catch{return true;}};
    this._canSave=()=>!saving&&!save.disabled;this._saveDraft=saveDraft;
    save.addEventListener("click",saveDraft);
    const cancel=node("button","Cancel");cancel.type="button";
    cancel.addEventListener("click",()=>this.close());
    footer.append(status.element,cancel,save);root.appendChild(footer);
    sync();
    return root;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
    interceptDialogHeaderClose(this,()=>this._isDirty?.());
    if(this.focusPresetId){
      const id=this.focusPresetId;
      this.focusPresetId=null;
      this.activeView="terrain";
      const row=[...result.querySelectorAll("[data-road-type-id]")].find(item=>item.dataset.roadTypeId===id);
      const preset=readWorldTravelPresets().presets.find(item=>item.id===id);
      if(!row||!preset)throw Error("Road type no longer exists; reopen Road Settings.");
      row.scrollIntoView({block:"nearest"});
      // Use the record ID, not a DOM button in a possibly hidden category panel.
      // The dialog is scheduled after ApplicationV2 finishes its render.
      queueMicrotask(()=>void this._editPreset(preset,preset.mode)
        .catch(error=>ui.notifications.error(error.message??String(error))));
    }
  }

  async _editPreset(existing,initialMode="land"){
    if(!game.user?.isGM)throw Error("Only a GM can configure Road types.");
    const baseline=readWorldTravelPresets();
    const {count,incomplete}=existing?roadTypeUsage(existing.id):{count:0,incomplete:false};
    const inUse=count>0||incomplete; // Unreadable Scenes: fail closed for category editing.
    const root=node("div");root.className="atlas-road-type-editor";
    if(existing)root.appendChild(node("p",(incomplete?"Used by at least ":"Used by ")+
      count+" Roads in this World"));
    const row=(caption,control)=>{
      const wrap=node("div");wrap.className="atlas-settings-captioned-control";
      wrap.append(createSettingsCaption(caption),control);return wrap;
    };
    const categories=[["land","Land"],["water","Water"],["air","Air"]];
    const mode=createSettingsSelect(categories,{
      name:"presetMode",selectedId:existing?.mode??initialMode,alphabetize:false});
    mode.hidden=true;
    const toggle=createSettingsSegmentedChoice(mode,categories,{label:"Category"});
    if(inUse){
      mode.disabled=true;
      for(const button of toggle.element.querySelectorAll("button")){
        button.disabled=true;button.title="This type is used by Roads";
      }
      toggle.element.title="This type is used by Roads";
    }
    const categoryRow=row("Category",toggle.element);
    categoryRow.append(mode);
    root.appendChild(categoryRow);
    const environment=createSettingsSelect([],{name:"atlasPresetGroup",alphabetize:false});
    const customEnvironment=node("input");
    customEnvironment.type="text";customEnvironment.maxLength=120;
    customEnvironment.setAttribute("aria-label","Custom Environment");
    customEnvironment.className="atlas-road-type-custom-input";
    customEnvironment.placeholder="Enter environment name";
    const environmentRow=row("Environment",environment);
    const variant=createSettingsSelect([],{name:"atlasPresetVariant",alphabetize:false});
    const customVariant=node("input");
    customVariant.type="text";customVariant.maxLength=120;
    customVariant.setAttribute("aria-label","Custom Road type");
    customVariant.className="atlas-road-type-custom-input";
    const after=createSettingsSelect([],{name:"atlasPresetAfter",alphabetize:false});
    customVariant.placeholder="Enter road type name";
    const afterRow=row("Place after",after);
    const variantRow=row("Road type",variant);
    root.appendChild(environmentRow);
    const customEnvironmentRow=node("div");
    customEnvironmentRow.className="atlas-road-type-custom-environment-row";
    customEnvironmentRow.append(customEnvironment);root.appendChild(customEnvironmentRow);
    root.appendChild(variantRow);
    const customVariantRow=node("div");
    customVariantRow.className="atlas-road-type-custom-variant-row";
    customVariantRow.append(customVariant,afterRow);root.appendChild(customVariantRow);
    const nameShown=node("output");nameShown.className="atlas-road-type-derived-name";
    nameShown.setAttribute("aria-live","polite");
    root.appendChild(row("Name shown",nameShown));
    const error=node("p");error.className="atlas-inline-validation atlas-road-type-error";
    error.setAttribute("role","alert");error.hidden=true;root.append(error);
    const color=createSettingsInput("color",
      existing?.color??defaultTravelPresetColor("",initialMode),
      {name:"presetColor",ariaLabel:"Terrain colour"});
    const colorRow=row("Terrain colour",color);
    colorRow.className+=" atlas-settings-rows";
    const hint=node("small","Used in the terrain view. Existing Regions are not recoloured.");
    colorRow.appendChild(hint);root.appendChild(colorRow);
    const costSection=node("fieldset");costSection.className="atlas-road-type-cost-section";
    costSection.appendChild(node("legend","Movement cost"));
    const supported=availableMovementActions();
    const originalCosts=existing?.movementCosts??{};
    const {grid}=createAtlasMovementCostGrid({
      actions:supported,costs:originalCosts,wire:false
    });
    costSection.append(grid,node("small",
      "×1.00 is normal; higher is slower."));
    const retained=Object.keys(originalCosts).filter(id=>!supported.some(action=>action.id===id));
    if(retained.length)costSection.append(node("small",
      "Unavailable movement action overrides are retained: "+retained.join(", ")));
    root.append(costSection);
    // The form is mounted by DialogV2. Wire the mounted controls in render,
    // not only the source nodes: native dialog content may be cloned.
    const wrapper=node("div");wrapper.appendChild(root);
    let saved=false,saving=false;
    const persistDraft=async draft=>{
    // Re-check the baseline and permission at the actual World write boundary.
    if(!game.user?.isGM)throw Error("Only a GM can save Road types.");
    const latest=readWorldTravelPresets();
    const saved=existing?latest.presets.find(type=>type.id===existing.id):null;
    if(existing&&JSON.stringify(saved??null)!==JSON.stringify(existing))
      throw Error("This Road type changed elsewhere. Reopen it before saving.");
    if(existing&&inUse&&draft.mode!==existing.mode)
      throw Error("The Category of an assigned Road type cannot change.");
    const id=existing?.id??"custom-"+foundry.utils.randomID(16);
    const prepared=prepareRoadTypeSave(latest,{id,...draft});
    // A name/colour-only edit never presents a misleading cost-change prompt.
    const changedCosts=existing&&(
      JSON.stringify(existing.movementCosts)!==JSON.stringify(prepared.preset.movementCosts)||
      existing.movementCostMultiplier!==prepared.preset.movementCostMultiplier);
    if(changedCosts){
      const usage=roadTypeUsage(id);
      if(usage.count>0||usage.incomplete>0){
        const accepted=await foundry.applications.api.DialogV2.confirm({
          classes:["atlas-cartography"],modal:true,rejectClose:false,
          window:{title:"Confirm Road type cost changes"},
          content:roadTypeCostConfirmation({before:existing,after:prepared.preset,
            usage,actions:availableMovementActions()}),
          yes:{label:"Update Road type",default:false},
          no:{label:"Cancel",default:true}
        });
        if(!accepted)return false;
        if(JSON.stringify(readWorldTravelPresets())!==JSON.stringify(latest))
          throw Error("The Road type catalog changed during confirmation. Reopen the editor.");
      }
    }
    await game.settings.set(MODULE_ID,TRAVEL_PRESET_SETTING,prepared.catalog);
    ui.notifications.info("Road type saved.");
    await this.render();
    return true;
    };
    const saveDialogDraft=async dialog=>{
      if(saving)return false;
      saving=true;
      try{
        const draft=readRoadTypeDialogDraft(dialog.element.querySelector(".atlas-road-type-editor"),
          {existing,inUse,supported});
        saved=await persistDraft(draft)===true;
        if(!saved)throw Error("Road type save was cancelled. Keep editing.");
        return true;
      }finally{saving=false;}
    };
    const draft=await foundry.applications.api.DialogV2.wait({
      classes:["atlas-cartography"],modal:true,rejectClose:false,
      window:{title:existing?"Edit Road type":"Add Road type"},
      position:{width:610,height:700},
      content:wrapper,
      buttons:[
        {action:"cancel",label:"Cancel",callback:()=>null},
        {action:"save",label:"Save Road type",default:true,callback:async(_event,_button,dialog)=>{
          return saveDialogDraft(dialog);
        }}
      ],
      render:(_event,dialog)=>{
        const editor=dialog.element.querySelector(".atlas-road-type-editor");
        if(!editor)return;
        const select=name=>editor.querySelector('[name="'+name+'"]');
        const m=select("presetMode"),env=select("atlasPresetGroup"),
          tier=select("atlasPresetVariant"),place=select("atlasPresetAfter");
        const customEnv=editor.querySelector('[aria-label="Custom Environment"]'),
          customTier=editor.querySelector('[aria-label="Custom Road type"]');
        const notice=editor.querySelector(".atlas-road-type-error");
        const shown=editor.querySelector(".atlas-road-type-derived-name");
        const submit=dialog.element.querySelector('button[data-action="save"]');
        const setOptions=(control,values,selected,custom=true)=>{
          const choices=values.map(value=>[value,value]);
          if(custom)choices.push([ROAD_TYPE_CUSTOM,"Custom..."]);
          const fresh=createSettingsSelect(choices,{selectedId:selected,alphabetize:false});
          control.replaceChildren(...fresh.children);
          control.value=choices.some(([value])=>value===selected)?selected:
            custom?ROAD_TYPE_CUSTOM:(values[0]??"");
        };
        const optionsFor=mode=>{
          const current=readWorldTravelPresets();
          return {current,environments:roadTypeEnvironmentOptions(current,mode),
            variants:roadTypeVariantOptions(current,mode)};
        };
        let options;
        const update=()=>{
          const selectedMode=m.value;
          options=optionsFor(selectedMode);
          const envCustom=env.value===ROAD_TYPE_CUSTOM;
          const tierCustom=tier.value===ROAD_TYPE_CUSTOM;
          customEnv.parentElement.hidden=!envCustom;customEnv.disabled=!envCustom;
          customTier.parentElement.hidden=!tierCustom;customTier.disabled=!tierCustom;
          const environment=canonicalRoadTypeValue(options.environments,
            envCustom?customEnv.value:env.value);
          const variant=canonicalRoadTypeValue(options.variants,
            tierCustom?customTier.value:tier.value);
          shown.textContent=environment&&variant?
            roadTypeDisplayName(variant,environment):"";
          let message="";
          if(!environment||!variant)message="Choose an Environment and Road type.";
          else if(shown.textContent.length>120)message="The derived name is longer than 120 characters.";
          else if(roadTypeDuplicate(options.current,{id:existing?.id,mode:selectedMode,
            environment,variant}))
            message="This Category, Environment and Road type combination already exists.";
          else if(options.current.presets.some(type=>type.id!==existing?.id&&
            type.mode===selectedMode&&type.name.toLocaleLowerCase()===
              shown.textContent.toLocaleLowerCase()))
            message="A Road type with this name already exists.";
          const hex=select("presetColor").value;
          if(!message&&!/^#[0-9a-f]{6}$/i.test(hex))
            message="Terrain colour needs a six-digit hex code (#RRGGBB).";
          if(!message)for(const action of supported){
            const field=select("atlasCost_"+action.id);
            if(!field.value.trim()||!field.checkValidity()||
               !Number.isFinite(Number(field.value))||
               Number(field.value)<0.1||Number(field.value)>10){
              message="Enter a movement cost between ×0.10 and ×10.00 for "+action.id+".";
              break;
            }
          }
          notice.textContent=message;notice.hidden=!message;
          if(submit)submit.disabled=Boolean(message);
         };
        const fill=mode=>{
          options=optionsFor(mode);
          const envValue=mode===(existing?.mode??initialMode)?
            existing?.group??(mode==="land"?options.environments[0]:mode==="water"?"Water":"Air"):
            mode==="land"?options.environments[0]:mode==="water"?"Water":"Air";
          const tierValue=mode===(existing?.mode??initialMode)?
            existing?.variant??options.variants[0]:options.variants[0];
          const selectedEnv=canonicalRoadTypeValue(options.environments,envValue);
          const selectedTier=canonicalRoadTypeValue(options.variants,tierValue);
          setOptions(env,options.environments,
            options.environments.includes(selectedEnv)?selectedEnv:ROAD_TYPE_CUSTOM);
          customEnv.value=options.environments.includes(selectedEnv)?"":selectedEnv;
          setOptions(tier,options.variants,
            options.variants.includes(selectedTier)?selectedTier:ROAD_TYPE_CUSTOM);
          customTier.value=options.variants.includes(selectedTier)?"":selectedTier;
          setOptions(place,[ROAD_TYPE_BEGINNING,...options.variants],
            options.variants.at(-1)??ROAD_TYPE_BEGINNING,false);
          place.querySelector('option[value="'+ROAD_TYPE_BEGINNING+'"]').textContent="Beginning";
          update();
        };
        editor.addEventListener("click",event=>{
          const button=event.target.closest(".atlas-settings-segmented-choice button");
          if(!button||inUse)return;
          if(!button.closest(".atlas-road-type-editor"))return;
          m.value=button.textContent.trim().toLowerCase();
          for(const other of button.parentElement.querySelectorAll("button"))
            other.setAttribute("aria-pressed",String(other===button));
          fill(m.value);
        });
        editor.addEventListener("change",event=>{
          if(event.target===m){fill(m.value);return;}
          if(event.target===customEnv&&env.value===ROAD_TYPE_CUSTOM){
            const canonical=canonicalRoadTypeValue(options.environments,customEnv.value);
            if(options.environments.includes(canonical)){env.value=canonical;customEnv.value="";}
          }
          if(event.target===customTier&&tier.value===ROAD_TYPE_CUSTOM){
            const canonical=canonicalRoadTypeValue(options.variants,customTier.value);
            if(options.variants.includes(canonical)){tier.value=canonical;customTier.value="";}
          }
          update();
        });
        editor.addEventListener("input",event=>{
          if(event.target.matches(".atlas-road-type-cost-range input[type=range]"))
            event.target.nextElementSibling.value=Number(event.target.value).toFixed(2);
          if(event.target.matches(".atlas-road-type-cost-range input[type=number]"))
            event.target.previousElementSibling.value=event.target.value;
          if(event.target.matches(".atlas-road-type-cost-range input[type=number]")&&
             event.type==="change"&&Number.isFinite(Number(event.target.value)))
            event.target.value=Number(event.target.value).toFixed(2);
          update();
        });
        editor.addEventListener("change",event=>{
          if(event.target.matches(".atlas-road-type-cost-range input[type=number]")&&
             event.target.value.trim()&&Number.isFinite(Number(event.target.value)))
            event.target.value=Number(event.target.value).toFixed(2);
          update();
        });
        // Native DialogV2 owns submission; stop a duplicate before it reaches
        // its callback, including keyboard Enter and click on a default button.
        const blockInvalid=event=>{
          if(!notice.hidden){
            event.preventDefault();event.stopImmediatePropagation();
            notice.focus?.();
          }
        };
        dialog.element.addEventListener("submit",blockInvalid,true);
        dialog.element.addEventListener("click",event=>{
          if(event.target.closest?.('button[data-action="save"]'))
            blockInvalid(event);
        },true);
        const selected=existing?.mode??initialMode;
        m.value=selected;
        fill(selected);
        const isDirty=trackSettingsChanges(editor);
        guardSettingsDialog(dialog,{title:"Road type",isDirty,saved:()=>saved,
          canSave:()=>!saving&&!submit?.disabled,save:()=>saveDialogDraft(dialog)});
      }
    });
    // DialogV2 resolves only after its callback, so no write follows a
    // successful native submission. Some adapters supply the collected draft.
    if(draft&&draft!==true)await persistDraft(draft);

  }

  async _deletePreset(preset) {
    if (!game.user?.isGM) throw new Error("Only a GM can configure Atlas presets.");
    const uses = worldPresetUses(preset.id);
    if (uses.length) {
      throw new Error("Preset is in use by " + uses.slice(0, 3).join(", ") +
        (uses.length > 3 ? " and " + (uses.length - 3) + " more." : ".") +
        " Reassign those roads/Regions before deleting it.");
    }
    const content=document.createElement("div");
    content.appendChild(createAtlasConfirmationContent({name:preset.name,sections:[
      {title:"Changes",items:["Remove this unused Road type from World settings"]},
      {title:"Not changed",items:["Existing native Regions and their Behaviors",
        "Road line appearance","Journeys already committed"]}
    ]}));
    const approved = await foundry.applications.api.DialogV2.confirm({classes:["atlas-cartography"],
      window: { title: "Delete Road type" },content,
      yes:{label:"Delete preset",default:false},no:{label:"Cancel",default:true},
      rejectClose: false, modal: true
    });
    if (!approved) return;
    const latest=readWorldTravelPresets();
    if(JSON.stringify(latest.presets.find(item=>item.id===preset.id)??null)!==
        JSON.stringify(preset))
      throw Error("This Road type changed elsewhere. Reopen before deleting.");
    if(worldPresetUses(preset.id).length)
      throw Error("This Road type became assigned during the confirmation. Refresh before deleting.");
    const next = removeTravelPreset(latest, preset.id);
    await game.settings.set(MODULE_ID, TRAVEL_PRESET_SETTING, next);
    ui.notifications.info("Road type deleted.");
    await this.render();
  }
}
