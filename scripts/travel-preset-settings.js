import {captureRoadTypeMigration} from "./road-type-migration.js";
import {planRoadTypeMigration} from "./road-type-migration-model.js";
import {legacyRoadTypes} from "./road-type-migration-model.js";
import {roadTypeGroups,sortedRoadTypes,roadTypeGroup,roadTypeVariant} from "./road-type-taxonomy.js";
import {createSettingsCaption} from "./settings-layout.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {enhanceAppearanceSections} from "./atlas-record-window-enhancements.js";
/**
 * Foundry v14 world-scoped Travel Preset configuration submenu.
 * No native Region Behavior is created or modified by this editor.
 */
import {createRecordSaveStatus,createSettingsSaveButton} from "./settings-layout.js";
import {settingsFormValues} from "./settings-input.js";
import {roadAppearanceForm,roadAppearanceFromForm,saveWorldRoadAppearanceProfiles} from "./road-appearance-settings.js";
import {readWorldRoadAppearance,resolveRoadAppearance} from "./road-appearance.js";
import { MODULE_ID, readAtlas } from "./atlas-storage.js";
import { TRAVEL_PRESET_SETTING, REGION_TRAVEL_PRESET_FLAG, TRAVEL_TYPES,
  defaultTravelPresets, legacyDefaultTravelPresets, validateTravelPresets, upsertTravelPreset,
  removeTravelPreset, presetCostSummary, defaultTravelPresetColor,
  addMissingRecommendedWaterPresets, addMissingRecommendedLandPresets } from "./travel-preset-model.js";
import { availableMovementActions, unavailableMovementActions } from "./native-movement-cost.js";
import { createSettingsSelect,sortAtlasByLabel,compareAtlasLabels } from "./settings-select.js";
import { createSettingsCategoryTabs } from "./settings-category-tabs.js";
import { createAtlasIconButton } from "./ui-action-button.js";

const TYPE_LABELS = { land: "Land", air: "Air", water: "Water" };
const WATER_BODIES={river:"River",lake:"Lake",sea:"Sea",ocean:"Ocean",canal:"Canal",marsh:"Marsh / Swamp"};

/** Presentation-only hierarchy: stable preset IDs and names remain untouched. */
export function travelPresetDisplayGroup(preset) {
  const match=/^water-(river|lake|sea|ocean|canal|marsh)(?:-(calm|turbulent|rough))?$/.exec(preset.id);
  return match ? {group:"Water",subgroup:WATER_BODIES[match[1]],
    name:match[2]?preset.name:"Default"} :
    {group:TYPE_LABELS[preset.mode]??preset.mode,subgroup:null,name:preset.name};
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
  let count=0,incomplete=false;
  for(const scene of game.scenes??[]){
    try{count+=(readAtlas(scene).roads??[]).filter(road=>road.travelPresetId===id).length;}
    catch{incomplete=true;}
  }
  return {count,incomplete};
}

export class AtlasTravelPresetSettings extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes:["atlas-cartography"],
    id: "fvtt-atlas-travel-presets",
    window: { title: "Atlas — Road Types", resizable: true },
    position: { width: 690, height: 630 }
  };

  async _renderHTML() {
    const presets = readWorldTravelPresets();
    const root = node("div");
    root.className="atlas-road-types atlas-record-editor";
    this.appearanceBaseline??=readWorldRoadAppearance();
    this.appearanceForms??=new Map();
    const tabs=createSettingsCategoryTabs({id:"atlas-surface-catalog",
      modes:[["land","Land"],["water","Water"],["air","Air"]],
      active:this.activeCategory??"land",onChange:id=>{this.activeCategory=id;syncView();}});
    let historicalCount=legacyRoadTypes(presets).length;
    if(game.user?.isGM){
      try{historicalCount=planRoadTypeMigration(captureRoadTypeMigration()).rows
        .filter(item=>item.id in Object.fromEntries(
          legacyDefaultTravelPresets().presets.map(p=>[p.id,true]))).length;}
      catch{ /* Unsupported World/Scene data stays read-only and must be diagnosed. */ }
    }
    if(game.user?.isGM&&historicalCount){
      const banner=node("section");banner.className="atlas-migration-banner";
      const note=node("p",historicalCount+
        " historical Road types detected. Conversion requires a GM preview and backup.");
      const migrate=button("Migrate old road types…",async()=>{
        const {AtlasRoadTypeMigrationWindow}=await import("./road-type-migration-window.js");
        const window=new AtlasRoadTypeMigrationWindow();
        await window.render({force:true});
      },"Preview mapping and counts, then download backup before applying.");
      banner.append(note,migrate);root.appendChild(banner);
    }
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
      const add=createAtlasIconButton({icon:"plus",
        label:"Add "+TYPE_LABELS[mode]+" Road type"});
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
      if(!group.length)fieldset.appendChild(node("p","No Road types configured."));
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
      if(mode==="land"&&legacyRoadTypes(presets).length){
        const next=addMissingRecommendedLandPresets(presets);
        if(next.presets.length>presets.presets.length)
          fieldset.appendChild(button("＋ Add missing Land terrains",
            () => this._addLandTerrains(),
            "Add desert dunes, beach sand, mud, scree, snow, ice and grassland without modifying existing presets."));
      }
      if(mode==="water" && legacyRoadTypes(presets).length && ["river","lake","sea","ocean","canal","marsh"]
        .some(body=>["calm","turbulent","rough"].some(condition=>
          !group.some(item=>item.id===`water-${body}-${condition}`)))) {
        fieldset.appendChild(button("＋ Add missing Water conditions",
          () => this._addWaterConditions(),
          "Create Calm/Turbulent/Rough variants for each Water type without replacing existing presets."));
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
    save.addEventListener("click",async()=>{
      if(saving||save.disabled)return;
      saving=true;save.disabled=true;
      try{
        const profiles=readProfiles();
        await saveWorldRoadAppearanceProfiles(this.appearanceBaseline,profiles);
        this.appearanceBaseline={...this.appearanceBaseline,profiles};
        this.appearanceSnapshot=JSON.stringify(profiles);
        status.update(false,{savedUntil:Date.now()+3000});
      }catch(error){status.update(true,{error:error.message});}
      finally{saving=false;}
    });
    footer.append(status.element,save);root.appendChild(footer);
    sync();
    return root;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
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

  async _addLandTerrains() {
    if(!game.user?.isGM)throw new Error("Only a GM can add Land terrains.");
    const confirmed=await foundry.applications.api.DialogV2.confirm({classes:["atlas-cartography"],
      window:{title:"Add recommended Land terrains"},modal:true,
      content:"<p>Add Desert Dunes, Beach Sand, Muddy Trail, Rocky Scree, Snowfield, Ice and Grassland with editable suggested movement costs and colors?</p><p>Existing presets, roads, Regions, and native Behaviors will not be changed.</p>",
      rejectClose:false
    });
    if(!confirmed)return;
    const current=readWorldTravelPresets();
    const next=addMissingRecommendedLandPresets(current);
    if(next.presets.length===current.presets.length)return;
    await game.settings.set(MODULE_ID,TRAVEL_PRESET_SETTING,next);
    ui.notifications.info("Missing Land terrains added. Their movement costs and colors are editable.");
    await this.render();
  }

  async _addWaterConditions() {
    if(!game.user?.isGM)throw new Error("Only a GM can add Water conditions.");
    const container=node("div");
    const intro=node("p","Add missing Calm, Turbulent and Rough variants under River, Lake, Sea, Ocean, Canal and Marsh/Swamp. Set extra cost per movement action; these are one-time editable presets, not automatic changes to existing Regions or Behaviors.");
    container.appendChild(intro);
    const actions=["walk","fly","swim","burrow"];
    for(const condition of ["turbulent","rough"]){
      const title=node("strong",condition==="turbulent"?"Turbulent (extra cost)":"Rough (extra cost)");
      container.appendChild(title);
      for(const action of actions){
        const row=node("label",action[0].toUpperCase()+action.slice(1)+" +");
        row.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin:.25rem 0;";
        const input=node("input");
        input.type="number";input.step="0.25";input.min="0";input.max="5";
        input.name="delta_"+condition+"_"+action;
        input.defaultValue=String(action==="swim"?(condition==="rough"?0.5:0.25):0);
        input.style.width="6rem";
        row.appendChild(input);container.appendChild(row);
      }
    }
    const shell=node("div");shell.appendChild(container);
    const response=await foundry.applications.api.DialogV2.input({classes:["atlas-cartography"],
      window:{title:"Add Water condition variants"},
      content:shell,ok:{label:"Create Missing Variants"},
      rejectClose:false,modal:true
    });
    if(!response)return;
    const modifiers={turbulent:{},rough:{}};
    for(const condition of ["turbulent","rough"])for(const action of actions){
      const value=Number(response["delta_"+condition+"_"+action]);
      if(!Number.isFinite(value)||value<0||value>5||
          Math.abs(value*4-Math.round(value*4))>1e-8)
        throw new Error("Condition modifiers must use quarter steps from +0.00 to +5.00.");
      modifiers[condition][action]=value;
    }
    const current=readWorldTravelPresets();
    const next=addMissingRecommendedWaterPresets(current,modifiers);
    if(next.presets.length===current.presets.length)return;
    await game.settings.set(MODULE_ID,TRAVEL_PRESET_SETTING,next);
    ui.notifications.info("Missing Water condition variants added. Edit any variant to customize its costs.");
    await this.render();
  }


  async _editPreset(existing, initialMode = "land") {
    if (!game.user?.isGM) throw new Error("Only a GM can configure Atlas presets.");
    const container = node("div");
    container.className="atlas-road-type-editor";
    if(existing){
      const {count,incomplete}=roadTypeUsage(existing.id);
      container.append(node("p",(incomplete?"Used by at least ":"Used by ")+
        count+" Roads in this World"));
    }
    const nameLabel = node("label", "Preset name");
    const name = node("input");
    name.name = "presetName"; name.required = true; name.maxLength = 120;
    // DialogV2 serializes its content element, so use reflected HTML defaults.
    name.defaultValue = existing?.name ?? "";
    const travel=node("fieldset");travel.className="atlas-road-type-editor-section";
    travel.appendChild(node("legend","Travel"));
    travel.append(nameLabel,name);
    travel.appendChild(node("label", "Travel type"));
    const mode=createSettingsSelect(Object.entries(TYPE_LABELS),{
      name:"presetMode",selectedId:existing?.mode??initialMode});
    travel.appendChild(mode);
    travel.appendChild(node("label", "Native Region highlight color"));
    const color = node("input");
    color.type = "color"; color.name = "presetColor";
    color.defaultValue = existing?.color ??
      defaultTravelPresetColor(existing?.id ?? "", existing?.mode ?? initialMode);
    travel.appendChild(color);
    travel.appendChild(node("p",
      "Region colour is independent of map line colour. Existing native Regions are never recoloured here."));
    const originalCost = existing?.movementCostMultiplier ?? 1;
    const quarterStep = originalCost >= 0.25 &&
      Math.abs(originalCost * 4 - Math.round(originalCost * 4)) < 1e-8;
    if (quarterStep) {
      container.appendChild(node("label", "Suggested movement-cost multiplier (×0.25–×10.00)"));
      // Foundry v14's own range-picker includes a linked editable number box.
      // Set reflected HTML attributes: DialogV2.input serializes this subtree.
      const cost = node("range-picker");
      cost.setAttribute("name", "presetCost");
      cost.setAttribute("min", "0.25");
      cost.setAttribute("max", "10");
      cost.setAttribute("step", "0.25");
      cost.setAttribute("value", String(originalCost));
      container.appendChild(cost);
    } else {
      // Preserve older fractional preset suggestions such as ×1.10 or ×1.15.
      // Merely opening/editing their name must never snap existing World data.
      container.appendChild(node("label", "Existing custom movement-cost multiplier (0.10–10.00)"));
      const cost = node("input");
      cost.type = "number"; cost.step = "0.05"; cost.min = "0.1"; cost.max = "10";
      cost.required = true; cost.name = "presetCost";
      cost.defaultValue = String(originalCost);
      container.appendChild(cost);
      container.appendChild(node("p",
        "This older cost is not on a 0.25 step. It remains unchanged unless you edit it; " +
        "you can enter a compatible value such as ×1.00 or ×1.25, save, then reopen to use the slider."));
    }
    const perMode = existing?.movementCosts !== null && existing?.movementCosts !== undefined || !existing;
    const toggle = node("label");
    toggle.style.cssText = "display:flex;align-items:center;gap:0.4rem;margin-top:0.5rem;";
    const perModeCheckbox = node("input");
    perModeCheckbox.type = "checkbox"; perModeCheckbox.name = "atlasPerMode";
    perModeCheckbox.defaultChecked = perMode;
    toggle.append(perModeCheckbox, node("span", "Use per-movement costs (one native Behavior)"));
    container.appendChild(toggle);
    container.appendChild(node("p",
      "Checked: choose which movement actions this preset modifies. Unchecked: legacy single cost, with a movement action chosen later when applying. No override leaves an action untouched; it never prohibits travel."));
    const supported = availableMovementActions();
    const oldCosts = existing?.movementCosts ?? {};
    for (const action of supported) {
      const row = node("div");
      row.style.cssText = "display:grid;grid-template-columns:minmax(8rem,1fr) minmax(12rem,2fr);gap:0.5rem;align-items:center;";
      const entry = node("label");
      const checked = node("input");
      checked.type = "checkbox"; checked.name = "atlasAction_" + action.id;
      checked.defaultChecked = Object.hasOwn(oldCosts, action.id);
      entry.append(checked, node("span", " " +
        (game.i18n.localize(action.label) || action.label) + " (otherwise No override)"));
      row.appendChild(entry);
      const current = oldCosts[action.id] ?? 1;
      const quarterStep = current >= 0.25 &&
        Math.abs(current * 4 - Math.round(current * 4)) < 1e-8;
      if (quarterStep) {
        const slider = node("range-picker");
        slider.setAttribute("name", "atlasCost_" + action.id);
        slider.setAttribute("min", "0.25");
        slider.setAttribute("max", "10");
        slider.setAttribute("step", "0.25");
        slider.setAttribute("value", String(current));
        row.appendChild(slider);
      } else {
        // Preserve values authored under another system without snapping them.
        const numeric = node("input");
        numeric.type = "number"; numeric.name = "atlasCost_" + action.id;
        numeric.step = "any"; numeric.min = "0.1"; numeric.max = "10";
        numeric.defaultValue = String(current);
        row.appendChild(numeric);
      }
      container.appendChild(row);
    }
    const unavailable = unavailableMovementActions();
    if (unavailable.length) {
      container.appendChild(node("p", "System movement actions not independently configurable by Foundry's native Region Behavior: " +
        unavailable.map(action => game.i18n.localize(action.label) || action.label).join(", ") + "."));
    }
    if (!supported.length) container.appendChild(node("p",
      "No independently configurable movement actions are currently available. Save descriptive metadata or a legacy cost; native costs will remain unavailable."));
    const retained = Object.keys(oldCosts).filter(id => !supported.some(action => action.id === id));
    if (retained.length) container.appendChild(node("p",
      "Existing costs for currently unavailable movement actions (" + retained.join(", ") +
      ") will be preserved, but cannot be applied to this game's native Region Behaviors."));
    container.appendChild(node("p",
      "The sliders use quarter steps observed in Foundry v14, up to ×10. Other systems may impose different limits. Atlas validates the entire set in the native model before saving any Behavior. Editing presets never updates already-created Regions."));
    // All legacy movement fields remain in the Travel section.
    for(const field of [...container.children])travel.appendChild(field);
    container.appendChild(travel);
    const classification=node("fieldset");classification.className="atlas-road-type-editor-section";
    classification.appendChild(node("legend","Classification"));
    const classificationValues=[
      ["atlasPresetGroup","Group (Environment)",existing?.group??""],
      ["atlasPresetVariant","Variant (Road type / property)",existing?.variant??""],
      ["atlasPresetRank","Variant rank (0–99)",existing?.rank??""]
    ];
    for(const [field,label,value] of classificationValues){
      const row=node("label");row.className="atlas-settings-captioned-control";
      row.appendChild(createSettingsCaption(label));
      const input=node("input");input.name=field;
      if(field==="atlasPresetRank"){input.type="number";input.min="0";input.max="99";input.step="1";}
      else{input.type="text";input.maxLength=120;}
      input.defaultValue=String(value);
      row.appendChild(input);
      classification.appendChild(row);
    }
    classification.appendChild(node("p",
      "Leave Group and Variant empty for legacy/custom entries under Other. Optional rank orders variants within a group."));
    container.appendChild(classification);
    // Foundry v14 requires a plain, attribute-free outer div for HTMLElement dialog content.
    const dialogContent = node("div");
    dialogContent.appendChild(container);
    const result = await foundry.applications.api.DialogV2.input({classes:["atlas-cartography"],
      window: { title: existing ? existing.name+": Travel and terrain colour" :
        "Add Road type: Travel and terrain colour" },
      content: dialogContent,
      ok: { label: existing ? "Save Preset" : "Add Preset" },
      rejectClose: false, modal: true
    });
    if (!result) return;
    const raw = String(result.presetCost ?? "").trim();
    if (!raw) throw new Error("Enter a movement cost.");
    const selectedPerMode = result.atlasPerMode === "on" ||
      result.atlasPerMode === true;
    // Preserve configured actions hidden by the current system, including
    // those from other game systems. They remain unapplyable until supported.
    const movementCosts = selectedPerMode ? { ...(existing?.movementCosts ?? {}) } : null;
    if (selectedPerMode) {
      for (const action of supported) {
        if (result["atlasAction_" + action.id] === "on" ||
            result["atlasAction_" + action.id] === true) {
          const cost = Number(result["atlasCost_" + action.id]);
          if (!Number.isFinite(cost) || cost < 0.1 || cost > 10) {
            throw new Error("Choose a movement cost between ×0.10 and ×10.00 for " +
              action.id + ".");
          }
          movementCosts[action.id] = cost;
        } else delete movementCosts[action.id];
      }
    }
    const rawGroup=String(result.atlasPresetGroup??"").trim();
    const rawVariant=String(result.atlasPresetVariant??"").trim();
    const rawRank=String(result.atlasPresetRank??"").trim();
    const group=rawGroup?{group:rawGroup}:{};
    const variant=rawVariant?{variant:rawVariant}:{};
    const rank=rawRank?{rank:Number(rawRank)}:{};
    const preset = {
      ...group,...variant,...rank,
      id: existing?.id ?? "custom-" + foundry.utils.randomID(16),
      mode: String(result.presetMode ?? ""),
      name: String(result.presetName ?? ""),
      movementCostMultiplier: Number(raw), movementCosts,
      color: String(result.presetColor ?? "")
    };
    const latest=readWorldTravelPresets();
    const saved=latest.presets.find(item=>item.id===preset.id);
    if(existing&&JSON.stringify(saved??null)!==JSON.stringify(existing))
      throw Error("This Road type changed elsewhere. Reopen it before saving.");
    if(!existing&&saved)throw Error("A Road type already has this ID. Try again.");
    const affected=existing?countRoadTypeAffected(existing.id):0;
    if(existing&&affected>0&&JSON.stringify(saved)!==JSON.stringify(preset)){
      const confirmed=await foundry.applications.api.DialogV2.confirm({
        classes:["atlas-cartography"],window:{title:"Update shared Road type"},
        modal:true,rejectClose:false,
        content:"<p>Changing this type updates travel costs and terrain colour for "+
          affected+" assigned Roads. Road line appearance and existing native Region "+
          "colours, shapes and Behaviors remain untouched.</p>",
        yes:{label:"Update "+affected+" Roads",default:false},
        no:{label:"Cancel",default:true}
      });
      if(!confirmed)return;
      if(JSON.stringify(readWorldTravelPresets().presets.find(p=>p.id===preset.id))!==
        JSON.stringify(saved))throw Error("Road type changed during confirmation. Reopen it.");
    }
    const next = upsertTravelPreset(latest, preset);
    await game.settings.set(MODULE_ID, TRAVEL_PRESET_SETTING, next);
    ui.notifications.info("Road type saved.");
    await this.render();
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
    content.textContent="Delete " + preset.name + "? Existing native Regions and Behaviors will not be touched.";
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
