import {confirmAtlas} from "./settings-confirmation-content.js";
import {createAtlasRecordWindows} from "./atlas-record-window.js";
import {createRecordHeaderIcons,headerTooltipLines,LAND_TRANSPORT_ICON} from "./record-header-icons.js";
import {listTransportationPresets} from "./navigation-transport-catalog.js";
import {validateSettingsFields} from "./settings-input.js";
import {settingsLabel} from "./settings-labels.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import { resolveCheckpointElevationUnits } from "./navigation-measure-units.js";
import { resolveCheckpointAppearance,checkpointCanvasSize,checkpointLabelCanvasSize,
  validateCheckpointAppearance,resolveCheckpointBanner,withCheckpointBanner,checkpointLabelTextShadow } from "./checkpoint-appearance.js";
import { createCheckpointIconPicker, createCheckpointIconGlyph } from "./checkpoint-icon-control.js";
import { createCheckpointTransportationEditor } from "./checkpoint-transportation-editor.js";
import { checkpointOffers,saveCheckpointOffers } from "./checkpoint-transportation.js";
import { createCheckpointChoice,createCheckpointDiscoveryMethod,createCheckpointRange,createCheckpointMarkerSize,
  createCheckpointColor,createCheckpointCheckbox,createCheckpointElevation }
  from "./checkpoint-form-controls.js";
import { createRecordSaveStatus,createSettingsRecordMenu,settingsRecordSubtitle,createSettingsSaveButton,createSettingsCaption,createIncludeInBanner,createRecordMenuItem,appendSettingsField,createSettingsRows,createSettingsControlPair,createSettingsIconSizeRow,setAppearanceSectionSummary } from "./settings-layout.js";
import {mountMarkerEditorTabs} from "./checkpoint-editor-layout.js";
import { createCheckpointPresetSelect,createSettingsIconButton } from "./settings-controls.js";
import { createSettingsSelect,createSettingsGroupedSelect,sortAtlasByLabel,compareAtlasLabels } from "./settings-select.js";
import { approveSettingsClose,trackDraftChanges,guardedSettingsInput,interceptDialogHeaderClose} from "./settings-close-guard.js";
import { readAtlas } from "./atlas-storage.js";
import { readAtlasJournalLinks, journalUuidFor, saveAtlasJournalLink,
  validJournalUuid } from "./atlas-journal-links.js";
import { journalLinkFields, journalUuidFromForm } from "./atlas-journal-fields.js";
import { readCheckpointDiscoveryMethods, checkpointDiscoveryMethod }
  from "./checkpoint-discovery-method.js";
import { saveCheckpointPresentation } from "./road-storage.js";
import { readPartyExploration, saveCheckpointKnowledge }
  from "./party-exploration-storage.js";
import { checkpointKnowledge }
  from "./party-exploration-model.js";
import { listGeneratedRegions } from "./generated-region.js";
import {checkpointBannerTerritoryCandidates}
  from "./checkpoint-banner-territory.js";
import {checkpointBannerLines} from "./checkpoint-banner.js";
import { territoryCheckpointLinks } from "./territory-checkpoint-link.js";
import { readWorldTravelPresets } from "./travel-preset-settings.js";
import { CHECKPOINT_TYPE_GROUPS,CHECKPOINT_TYPES,checkpointCategory, saveCheckpointCategory } from "./checkpoint-types.js";
import { CHECKPOINT_PRESET_SETTING, upsertCheckpointPreset } from "./checkpoint-preset-model.js";
import { readWorldCheckpointPresets } from "./checkpoint-preset-settings.js";
import { MODULE_ID } from "./atlas-storage.js";
import { checkpointTerrainSuggestion, saveCheckpointTerrainSuggestion } from "./checkpoint-preset-snapshot.js";
import { checkpointAssignedPresetId,saveCheckpointPresetAssignment }
  from "./checkpoint-preset-assignment.js";
import { CHECKPOINT_LABEL_MODES,
  CHECKPOINT_DISCOVERY_STATES }
  from "./checkpoint-field-definitions.js";
import {atlasSettingsTitle} from "./atlas-settings-title.js";
import {confirmAtlasVisibilityChange} from "./atlas-visibility-confirmation.js";

const el = (tag, label) => {
  const item = document.createElement(tag);
  if (label !== undefined) item.textContent = label;
  return item;
};

/** Explicit GM editor. Icon choice and search never modify the Scene before Save. */
const markerWindows=createAtlasRecordWindows();
const markerWindowKey=(scene,id)=>JSON.stringify([scene.id,id]);

export function openAtlasCheckpointAppearanceEditor(options){
  const {scene,checkpointId}=options;
  if(!game.user?.isGM||!scene?.canUserModify?.(game.user,"update"))
    throw Error("Only a GM with Scene update permission may edit Map Markers.");
  const key=markerWindowKey(scene,checkpointId);
  const existing=markerWindows.focus(key);
  if(existing)return existing;
  const app=new AtlasCheckpointAppearanceEditor(options);
  return markerWindows.track(key,app,()=>app.render(true));
}

export class AtlasCheckpointAppearanceEditor extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "fvtt-atlas-checkpoint-appearance",
    window: { title: "Atlas — Map Marker Settings", resizable: true, minimizable: true },
    classes:["atlas-cartography","atlas-map-marker-editor"],
    position: { width: 630, height: "auto", left: 24 }
  };

  constructor({ scene, checkpointId, expectedRevision, onSaved, createDraft = null, onCreate = null, onTerrainAction = null, onDelete = null, onMove = null, onRoad = null, onLocate = null, onOpenRoad = null, onOpenTerritory = null }) {
    const checkpointName=createDraft?null:
      readAtlas(scene).checkpoints?.find(checkpoint=>checkpoint.id===checkpointId)?.name;
    super({ ...(scene?.id&&checkpointId&&!createDraft?
      {id:`fvtt-atlas-map-marker-settings-${scene.id}-${checkpointId}`}:{}),
      window:{title:atlasSettingsTitle("Map Marker",checkpointName,
        {creating:Boolean(createDraft)})}, position: {
      left: 24,
      width: Math.min(630, Math.max(360, window.innerWidth - 60)),
      height: "auto"
    } });
    this.scene = scene;
    this.checkpointId = checkpointId;
    this.expectedRevision = expectedRevision;
    this.onSaved = onSaved;
    this.createDraft = createDraft;
    this.onCreate = onCreate;
    this.onTerrainAction = onTerrainAction;
    this.onDelete = onDelete;
    this.onMove = onMove;
    this.onRoad = onRoad;this.onOpenRoad=onOpenRoad;this.onOpenTerritory=onOpenTerritory;
    this.onLocate = onLocate;
    this.activePage = "Details";
    this.createResolved = false;
  }

  async close(options) {
    if (!this._skipClosePrompt) {
      if (this._checkingClose) return this;
      this._checkingClose = true;
      try {
        const approved = await approveSettingsClose({
          isDirty: this._isDirty, save: this._saveDraft, canSave:()=>this._canSave?.()!==false,
          title: "Map Marker Settings"
        });
        if (!approved || this._skipClosePrompt) return this;
      } finally { this._checkingClose = false; }
    }
    // A dismissed native Region dialog must not strand a transient preview.
    this.onTerrainAction?.("clearPreview");
    if (this.createDraft && !this.createResolved) {
      this.createResolved = true;
      this.onCreate?.(null);
    }
    return super.close(options);
  }

  _onClose(options){
    if(!this.createDraft)markerWindows.forget(markerWindowKey(this.scene,this.checkpointId),this);
    return super._onClose?.(options);
  }

  async _onRender(context,options) {
    if(this.element?.dataset)this.element.dataset.atlasMode=this.createDraft?"create":"edit";
    await super._onRender?.(context,options);
    const current=this.createDraft?null:readAtlas(this.scene).checkpoints?.find(
      checkpoint=>checkpoint.id===this.checkpointId);
    if(this.window?.title)
      this.window.title.textContent=atlasSettingsTitle("Map Marker",current?.name,
        {creating:Boolean(this.createDraft)});
  }

  async _renderHTML() {
    if (!game.user?.isGM || !this.scene?.canUserModify?.(game.user, "update")) {
      throw new Error("Only a GM with Scene update permission may edit Map Markers.");
    }
    const current = this.createDraft ? {
      name: this.createDraft.defaultName, elevationMeters: null,
      appearance: null, playerVisible: false
    } : readAtlas(this.scene).checkpoints?.find(c => c.id === this.checkpointId);
    if (!current) throw new Error("Map Marker no longer exists.");
    const appearance = resolveCheckpointAppearance(current.appearance);
    const existingBanner=resolveCheckpointBanner(appearance);
    const exploration = readPartyExploration(this.scene);
    const journalLinks = readAtlasJournalLinks(this.scene);
    const discoveryMethods = readCheckpointDiscoveryMethods(this.scene);
    // Each open editor owns one marker's immutable snapshot. Changes to other
    // markers should not invalidate it; changes to this marker must still stop.
    const baseline={
      checkpoint:JSON.stringify(current),
      category:this.createDraft?null:checkpointCategory(this.scene,this.checkpointId),
      preset:this.createDraft?null:checkpointAssignedPresetId(this.scene,this.checkpointId),
      terrain:this.createDraft?null:checkpointTerrainSuggestion(this.scene,this.checkpointId),
      offers:this.createDraft?null:checkpointOffers(this.scene,this.checkpointId),
      journal:this.createDraft?null:journalUuidFor(journalLinks,"checkpoint",this.checkpointId)
    };
    const root = el("div");
    root.className="atlas-checkpoint-settings-root atlas-record-editor";

    const headerIcons=createRecordHeaderIcons();
    let refreshDraftStatus=()=>{};
    let updateTransportIcons=()=>{};
    let fields = el("div");
    fields.className="atlas-record-detail-fields";
    const field = (title, control) => {
      appendSettingsField(fields,title,control,{variant:"split"});
      const row=control.closest("label");
      row.className="atlas-marker-field";row.style.cssText="";
      control.style.maxWidth="";
      return control;
    };
    const select=(choices,value)=>createSettingsSelect(choices,{selectedId:value});
    const name = el("input");
    name.type = "text"; name.maxLength = 120; name.required = true; name.value = current.name;
    name.autofocus = this.activePage === "Details";
    name.setAttribute("aria-label", "Map Marker name");
    field("Name", name);
    const category=field("Type",createSettingsGroupedSelect(
      CHECKPOINT_TYPE_GROUPS.map(([heading,types])=>({label:heading,options:types})),
      {selectedId:this.createDraft?"generic":checkpointCategory(this.scene,this.checkpointId)}));
    category.title="Map Marker type is independent of its assigned preset. Use Change preset to apply different defaults.";
    const identityFields=el("div");identityFields.className="atlas-marker-identity-fields";
    identityFields.append(name.closest("label"),category.closest("label"));
    fields.prepend(identityFields);
    const presetPicker=el("select");
    const saveAsPreset=createRecordMenuItem({label:"Save as preset…",icon:"floppy-disk"});
    saveAsPreset.type="button";
    presetPicker.hidden=true;presetPicker.setAttribute("aria-label","Assigned Map Marker preset");
    const changePreset=createRecordMenuItem({label:"Change preset…",icon:"sliders"});
    const updatePresetControl=()=>{
      const chosen=catalog.presets.find(p=>p.id===presetPicker.value);
      changePreset.title=chosen?"Change preset… ("+chosen.name+")":"Change preset…";
    };
    changePreset.addEventListener("click",async()=>{
      const selector=presetPicker.cloneNode(true);
      selector.hidden=false;selector.name="atlasMarkerPresetChoice";selector.value=presetPicker.value;
      const content=el("div");content.appendChild(selector);
      await guardedSettingsInput({classes:["atlas-cartography"],
        window:{title:"Change Map Marker preset"},content,ok:{label:"Apply to draft"},rejectClose:false},result=>{
        if(!Object.hasOwn(result,selector.name))throw Error("Choose a preset.");
        presetPicker.value=result[selector.name];
        presetPicker.dispatchEvent(new Event("change",{bubbles:true}));
      });
    });
    fields.append(presetPicker);
    let terrainSuggestion=this.createDraft?null:checkpointTerrainSuggestion(this.scene,this.checkpointId);
    const draftRoad = this.createDraft && !this.createDraft.independent
      ? field("Named road", select(this.createDraft.roads.map(road => [road.id, road.name]),
          this.createDraft.roads[0]?.id ?? "")) : null;
    if (this.createDraft?.independent) {
      const hint = el("p", "Independent Map Marker: no Road is assigned. Its existing Node can be connected later by GM-approved topology.");
      hint.className = "hint";
      fields.appendChild(hint);
    }
    const imperial=resolveCheckpointElevationUnits(this.scene.grid?.units,
      game.settings,game.system?.id)==="imperial";
    const elevationFactor = imperial ? 3.280839895 : 1;
    const elevationControl=createCheckpointElevation(current.elevationMeters,{imperial});
    const elevation=elevationControl.number;
    const initialElevation=elevation.value;
    const elevationMeters=()=>elevation.value===initialElevation ? current.elevationMeters :
      elevation.value.trim()===""?null:Number(elevation.value)/elevationFactor;
    const elevationRange=elevationControl.slider;
    field("Elevation ("+elevationControl.unit+")",elevationControl.element);
    const playerVisibility = createCheckpointCheckbox(current.playerVisible,
      {label:"Map Marker visible to players"});
    let discovery = null;
    let discoveryMethod = null;
    let updateVisibility=()=>{};
    // The very same staged visibility control is placed in the persistent
    // footer. No duplicate state or early write to native Scene flags.
    let visibilityAction=null;
    if (exploration.enabled) {
      const state = checkpointKnowledge(exploration, this.checkpointId);
      discovery = createCheckpointChoice(CHECKPOINT_DISCOVERY_STATES,state);
      discovery.hidden=true;
      const visibility=createSettingsIconButton({icon:state==="unknown"?"eye-slash":"eye",label:"Show Map Marker"});
      const visibilityRow=el("div");
      visibilityRow.className="atlas-checkpoint-footer-visibility";
      visibility.className+=" atlas-checkpoint-footer-icon";
      visibilityRow.append(discovery,visibility);
      visibilityAction=visibilityRow;
      let knownState=state==="unknown"?"visited":state;
      updateVisibility=()=>{
        const shown=discovery.value!=="unknown";
        headerIcons.setVisibility(shown,shown?"Visible to players":"Hidden from players",
          game.user?.isGM?()=>visibility.click():null);
        visibility.title=shown?"Hide Map Marker":"Show Map Marker";
        visibility.setAttribute("aria-label",visibility.title);
        visibility.setAttribute("aria-pressed",String(shown));
        visibility.querySelector("i").className="fa-solid fa-"+(shown?"eye":"eye-slash");
      };
      visibility.addEventListener("click",async()=>{
        if(visibility.disabled)return;
        visibility.disabled=true;
        try{
          const show=discovery.value==="unknown";
          if(!await confirmAtlasVisibilityChange({kind:"discovery",name:name.value,
            show,staged:true}))return;
          if(!show){knownState=discovery.value;discovery.value="unknown";}
          else discovery.value=discoveryMethod?.getValue()==="lore"?"lore":knownState;
          updateVisibility();refreshDraftStatus();
        }catch(error){ui.notifications.error(error.message??String(error));}
        finally{visibility.disabled=false;}
      });
      updateVisibility();
      discovery.setAttribute("aria-label", "Map Marker discovery status");
      discoveryMethod=createCheckpointDiscoveryMethod(checkpointDiscoveryMethod(discoveryMethods,this.checkpointId),{segmented:true});
      const discoveryRow=discoveryMethod.element;
      discoveryRow.prepend(createSettingsCaption("Discovery method"));
      discoveryRow.append(el("small","Automatic: found by explorer proximity. Manual: the GM reveals it."));
      fields.append(discoveryRow);

    } else {
      playerVisibility.hidden=true;
      const visibility=createSettingsIconButton({icon:"eye",label:"Show Map Marker"});
      const row=el("div");
      row.className="atlas-checkpoint-footer-visibility";
      visibility.className+=" atlas-checkpoint-footer-icon";
      row.append(playerVisibility,visibility);
      visibilityAction=row;
      updateVisibility=()=>{
        const shown=playerVisibility.checked;
        headerIcons.setVisibility(shown,shown?"Visible to players":"Hidden from players",
          game.user?.isGM?()=>visibility.click():null);
        visibility.title=shown?"Hide Map Marker":"Show Map Marker";
        visibility.setAttribute("aria-label",visibility.title);
        visibility.setAttribute("aria-pressed",String(shown));
        visibility.querySelector("i").className="fa-solid fa-"+(shown?"eye":"eye-slash");
      };
      visibility.addEventListener("click",async()=>{
        if(visibility.disabled)return;
        visibility.disabled=true;
        try{
          const show=!playerVisibility.checked;
          if(!await confirmAtlasVisibilityChange({kind:"marker",name:name.value,
            show,staged:true}))return;
          playerVisibility.checked=show;
          updateVisibility();refreshDraftStatus();
        }catch(error){ui.notifications.error(error.message??String(error));}
        finally{visibility.disabled=false;}
      });
      updateVisibility();
    }
    const type=createCheckpointChoice([["dot",settingsLabel("defaultDot")],["fa",settingsLabel("fontIcon")],["image",settingsLabel("foundryImage")]],appearance.type);
    type.id="atlas-checkpoint-marker-type";
    type.setAttribute("aria-label","Map Marker icon type");
    let selected = appearance.icon;
    const iconPicker = createCheckpointIconPicker({selectedId:selected,compact:true,
      onChange:id=>{selected=id;updatePreview();}});
    const iconSection=el("div");iconSection.className="atlas-marker-icon-caption";
    iconSection.append(createSettingsCaption(settingsLabel("chooseIcon")),iconPicker.element);
    const pageGeneral = el("section"), pageMarker = el("section"), pageTerrain = el("section");
    pageTerrain.setAttribute("data-atlas-static-sections","");
    const pageTransport=el("section");pageTransport.setAttribute("data-atlas-static-sections","");
    const transportEditor=createCheckpointTransportationEditor({offers:this.createDraft?[]:
      checkpointOffers(this.scene,this.checkpointId),
      saveLabel:this.createDraft?"Create Map Marker":"Save Map Marker",onChange:()=>{refreshDraftStatus();updateTransportIcons();}});
    pageTransport.append(transportEditor.element);
    const details=el("fieldset");details.append(el("legend","Map Marker identity"),fields);
    pageGeneral.setAttribute("data-atlas-static-sections","");
    pageGeneral.appendChild(details);

    const imageSection = el("div");
    imageSection.className="atlas-settings-captioned-control atlas-marker-icon-caption";
    const image = el("input");
    image.type = "text"; image.value = appearance.image;
    image.placeholder = "worlds/…/checkpoint.webp";
    image.setAttribute("aria-label", "Custom image path");
    const browse = el("button", "Browse…");
    browse.type = "button";
    browse.addEventListener("click", () => {
      const Picker = foundry.applications.apps?.FilePicker;
      if (!Picker) {
        ui.notifications.error("Foundry File Picker is unavailable.");
        return;
      }
      new Picker({ type: "image", callback: path => { image.value = path; updatePreview(); } }).render(true);
    });
    const imageFields=el("div");imageFields.className="atlas-settings-image-picker";imageFields.append(image,browse);
    imageSection.append(createSettingsCaption(settingsLabel("imageFile")),imageFields);

    fields = createSettingsRows();
    pageMarker.appendChild(fields);
    const markerSize=createCheckpointMarkerSize(appearance.size);
    const size=markerSize.input;
    field(settingsLabel("iconSize"), markerSize.element);
    const sizeRow=markerSize.element.closest("label");
    const iconChooser=el("div");
    iconChooser.className="atlas-checkpoint-icon-selector";
    // Both Font Awesome and Foundry image choosers occupy the same column.
    // Type switching only changes the chooser, not the staged icon size.
    iconChooser.append(iconSection,imageSection);
    const pickerSizeRow=createSettingsIconSizeRow(iconChooser,sizeRow);
    fields.appendChild(pickerSizeRow);
    const color = createCheckpointColor(appearance.color,{label:"Map Marker color"});
    field("Color", color);
    const borderEnabled=createCheckpointCheckbox(appearance.borderEnabled!==false,
      {label:"Map Marker border enabled"});
    field(settingsLabel("border"),borderEnabled);
    const borderColor = createCheckpointColor(appearance.borderColor,{label:"Map Marker border color"});
    field(settingsLabel("borderColor"), borderColor);
    const borderRow=el("div");
    borderRow.className="atlas-checkpoint-border-inline atlas-settings-control-pair";
    borderRow.append(borderEnabled.closest("label"),borderColor.closest("label"));
    fields.appendChild(borderRow);
    const markerFields=fields;
    markerFields.className+=" atlas-marker-style-toolbar";
    fields = createSettingsRows();
    pageMarker.appendChild(fields);
    const mode = field(settingsLabel("bannerDisplay"), createCheckpointChoice(CHECKPOINT_LABEL_MODES,appearance.labelMode));
    const showRoad=createCheckpointCheckbox(appearance.showRoadName,
      {label:"Include "+settingsLabel("markerName")+" in Map Marker banner"});
    const showType=createCheckpointCheckbox(existingBanner.showType,
      {label:"Include Map Marker type in banner"});
    const showElevation=createCheckpointCheckbox(existingBanner.showElevation,
      {label:"Include Map Marker elevation in banner"});
    const bannerGroup=createIncludeInBanner(settingsLabel("includeBanner"),[
      [settingsLabel("markerName"),showRoad],["Type",showType],["Elevation",showElevation]]);
    bannerGroup.className+=" atlas-checkpoint-banner-settings";
    const showRoadRow=showRoad.closest("label");
    const availableTerritories=this.createDraft?[]:
      checkpointBannerTerritoryCandidates(this.scene,current,
        {atlas:readAtlas(this.scene)});
    const importedTerritory=Boolean(existingBanner.territoryRegionId&&
      existingBanner.territorySceneId!==this.scene.id);
    const selectedTerritoryId=importedTerritory?
      "imported:"+existingBanner.territoryRegionId:
      existingBanner.territoryRegionId??"";
    const territoryOptions=[["",settingsLabel("noTerritory")],
      ...availableTerritories.map(t=>[t.id,t.name+" — "+t.label+
        (t.hidden?" (GM-only native Region)":"")])];
    if(selectedTerritoryId&&
      (importedTerritory||
       !availableTerritories.some(t=>t.id===selectedTerritoryId)))
      territoryOptions.push([selectedTerritoryId,importedTerritory?
        "Imported from another Scene — reselect this Territory or clear it":
        "Unavailable selected Territory ("+selectedTerritoryId+"); clear to remove"]);
    const bannerTerritory=createSettingsSelect(territoryOptions,
      {selectedId:selectedTerritoryId});
    bannerTerritory.setAttribute("aria-label",
      "Select one geographic Territory for the Map Marker banner");
    bannerTerritory.disabled=Boolean(this.createDraft);
    const territoryRow=el("label");
    territoryRow.className="atlas-settings-banner-territory";
    territoryRow.append(createSettingsCaption(settingsLabel("territory")),bannerTerritory);
    bannerGroup.appendChild(territoryRow);
    bannerGroup.appendChild(el("small",this.createDraft?
      "Place and save the Map Marker before selecting a containing Territory.":
      "Choose one native geographic Territory, including a containing Continent. "+
      "The selected name may appear to players when this Map Marker is shown. "+
      "Atlas does not publish native Region boundaries or Journal access."));
    const textColor = createCheckpointColor(appearance.textColor,{label:"Map Marker label text color"});
    field(settingsLabel("labelTextColor"),textColor);
    const labelFontSize=createCheckpointRange(appearance.labelFontSize,
      {min:8,max:40,step:1,label:"Map Marker label size in pixels"});
    field(settingsLabel("labelSize"),labelFontSize.element);
    const labelBorderEnabled=field(settingsLabel("labelOutline"),createCheckpointCheckbox(appearance.labelBorderEnabled!==false,{label:"Map Marker label outline enabled"}));
    const labelBorderColor=field(settingsLabel("outlineColor"),createCheckpointColor(appearance.labelBorderColor??"#000000",{label:"Map Marker label outline color"}));
    const labelBorderRow=el("div");
    labelBorderRow.className="atlas-checkpoint-border-inline atlas-checkpoint-label-border-inline atlas-settings-control-pair";
    labelBorderRow.append(labelBorderEnabled.closest("label"),labelBorderColor.closest("label"));
    const bannerFields=fields;
    bannerFields.className+=" atlas-marker-banner-fields";
    const bannerChoiceControl=createSettingsSegmentedChoice(mode,[["off",settingsLabel("off")],["hover",settingsLabel("hover")],["always",settingsLabel("always")]],{onChange:()=>updatePreview()});
    const displayChoices=bannerChoiceControl.element;
    mode.hidden=true;
    const displayLabel=mode.closest("label");
    const displayField=el("div");displayField.className="atlas-marker-field";
    displayField.append(...displayLabel.children,displayChoices);
    bannerFields.replaceChildren(displayField,labelFontSize.element.closest("label"),
      textColor.closest("label"),labelBorderRow,bannerGroup);
    // The type toggle is separate from the picker and size controls.
    const markerRow=el("div");
    markerRow.className="atlas-checkpoint-marker-row";
    const markerCaption=createSettingsCaption(settingsLabel("icon"),{for:type.id});
    markerCaption.htmlFor=type.id;
    const markerControls=el("div");
    markerControls.className="atlas-checkpoint-marker-controls";
    markerControls.appendChild(type);
    markerRow.append(markerCaption,markerControls);
    pageMarker.appendChild(markerRow);
    const updateType = () => {
      iconSection.hidden = type.value !== "fa";
      imageSection.hidden = type.value !== "image";
      iconChooser.hidden = type.value === "dot";
    };
    type.addEventListener("change", updateType);
    updateType();
    const preview=el("fieldset");preview.className="atlas-checkpoint-preview";
    preview.appendChild(el("legend","Map preview"));
    const previewMarker=el("span"),previewLabel=el("span");
    previewMarker.style.cssText="display:inline-grid;place-items:center;flex:0 0 auto;";
    previewLabel.style.cssText="display:grid;justify-items:start;min-width:0;gap:2px;"+
      "font-family:Arial,sans-serif;text-align:left;overflow-wrap:anywhere;"+
      "text-shadow:1px 1px 2px #000,-1px -1px 2px #000;";
    const sample=el("div");sample.className="atlas-marker-map-sample";
    sample.append(previewMarker,previewLabel);preview.appendChild(sample);
    sample.tabIndex=0;
    sample.title="Hover or focus to preview hover-only labels.";
    sample.className+=" atlas-record-preview-sample";
    const settingsSection=el("fieldset");
    settingsSection.className="atlas-checkpoint-customization-section";
    settingsSection.append(el("legend","Marker"),
      markerRow,markerFields);
    const bannerSection=el("fieldset");
    bannerSection.className="atlas-checkpoint-customization-section";
    bannerSection.append(el("legend","Banner"),bannerFields);
    pageMarker.replaceChildren(preview,settingsSection,bannerSection);
    const identity=el("div");identity.className="atlas-marker-identity";
    const identityIcon=el("span");identityIcon.className="atlas-marker-identity-icon";
    const identityText=el("div");identityText.className="atlas-marker-identity-text";
    const identityName=el("strong"),identityType=el("small");identityName.className="atlas-record-name";
    const titleRow=el("div");titleRow.className="atlas-record-title-row";titleRow.append(identityName,headerIcons.element);
    identityText.append(titleRow,identityType);identity.append(identityIcon,identityText);
    const updatePreview=()=>{
      borderColor.disabled=!borderEnabled.checked;
      const bannerOff=mode.value==="off";
      bannerChoiceControl.sync();
      identityName.textContent=name.value.trim()||"Unnamed marker";
      identityType.textContent=settingsRecordSubtitle(CHECKPOINT_TYPES.find(([id])=>id===category.value)?.[1]??category.value,
        elevation.value.trim()&&Number.isFinite(Number(elevation.value))?elevation.value.trim():null,elevationControl.unit);
      labelBorderColor.disabled=!labelBorderEnabled.checked;
      bannerGroup.hidden=bannerOff;
      // Off hides subordinate appearance rows without clearing their drafts.
      for(const item of [labelFontSize.element.closest("label"),
        textColor.closest("label"),labelBorderRow])item.hidden=bannerOff;
      for(const control of [showRoad,showType,showElevation])
        control.disabled=bannerOff;
      bannerTerritory.disabled=bannerOff||Boolean(this.createDraft);
      const marker=type.value==="fa"?createCheckpointIconGlyph(selected):
        el(type.value==="image"?"img":"span");
      if(type.value==="image"){
        try{
          const safe=validateCheckpointAppearance({...appearance,
            type:"image",image:image.value.trim()});
          marker.src=safe.image;
        }catch{/* Invalid draft paths are not loaded. */}
        marker.alt="";
        const fallback=element=>element.addEventListener("error",()=>{
          if(!element.src.endsWith("/icons/svg/mystery-man.svg"))element.src="icons/svg/mystery-man.svg";
        });
        fallback(marker);
        if(!marker.src)marker.src="icons/svg/mystery-man.svg";
        marker.setAttribute("data-atlas-image-fallback","");
      }
      const appearanceSize=Math.max(12,Math.min(64,Number(size.value)||24));
      // Scene canvas markers are zoom-clamped. Preview their actual screen
      // dimensions, not the icon gallery's large 46px selection sample.
      const zoom=globalThis.canvas?.stage?.scale?.x;
      const scale=Number.isFinite(zoom)&&zoom>0?zoom:1;
      const screenSize=checkpointCanvasSize(appearanceSize,scale)*scale;
      marker.style.width=screenSize+"px";
      marker.style.height=screenSize+"px";
      marker.style.fontSize=screenSize+"px";
      marker.style.lineHeight="1";
      marker.style.display="inline-grid";
      marker.style.placeItems="center";
      marker.style.boxSizing="border-box";
      marker.style.color=color.value;
      marker.style.border="none";
      marker.style.filter="";
      marker.style.textShadow="";
      marker.style.background="";
      if(type.value==="dot"){
        marker.style.borderRadius="50%";
        marker.style.border=borderEnabled.checked?"2px solid "+borderColor.value:"none";
        marker.style.background=color.value;
      }else if(type.value==="fa"&&
          (marker.tagName?.toLowerCase?.()??marker.tag)!=="img"){
        marker.style.textShadow=[
          "-1px 0","1px 0","0 -1px","0 1px",
          "-1px -1px","1px -1px","-1px 1px","1px 1px"
        ].map(offset=>offset+" "+borderColor.value).join(",");
        if(!borderEnabled.checked)marker.style.textShadow="none";
      }else{
        if(borderEnabled.checked)marker.style.filter="drop-shadow(1px 0 "+borderColor.value+") "+
          "drop-shadow(-1px 0 "+borderColor.value+")";
      }
      previewMarker.replaceChildren(marker);
      if(marker.cloneNode){const copy=marker.cloneNode(true);if(type.value==="image")copy.addEventListener("error",()=>{
        if(!copy.src.endsWith("/icons/svg/mystery-man.svg"))copy.src="icons/svg/mystery-man.svg";
      });copy.style.width="28px";copy.style.height="28px";copy.style.fontSize="28px";identityIcon.replaceChildren(copy);}
      else identityIcon.textContent="◆";
      const atlas=readAtlas(this.scene);
      const connectedRoadIds=this.createDraft?[]:
        atlas.segments.filter(segment=>segment.from===current.nodeId||
          segment.to===current.nodeId).map(segment=>segment.roadId);
      const preferredRoadId=draftRoad?.value??
        (connectedRoadIds.includes(current.roadId)?current.roadId:connectedRoadIds[0]);
      const road=atlas.roads?.find(r=>r.id===preferredRoadId);
      showRoadRow.hidden=!road;
      const nameScreenSize=checkpointLabelCanvasSize({size:appearanceSize,
        labelFontSize:Number(labelFontSize.slider.value)},scale)*scale;
      const roadScreenSize=Math.max(8,nameScreenSize*.75);
      const checkpointName=el("strong",name.value);
      checkpointName.style.cssText="font-size:"+nameScreenSize+
        "px;line-height:1.25;font-weight:700;";
      const categoryLabel=CHECKPOINT_TYPES.find(([id])=>id===category.value)?.[1]??null;
      const selectedTerritory=bannerTerritory.value??"";
      const fromOtherScene=selectedTerritory.startsWith("imported:");
      const selectedRegionId=fromOtherScene?existingBanner.territoryRegionId:
        selectedTerritory||null;
      const selectionSceneId=fromOtherScene?existingBanner.territorySceneId:
        selectedRegionId?this.scene.id:null;
      const previewStyle=withCheckpointBanner({...appearance,showRoadName:showRoad.checked},
        {showType:showType.checked,showElevation:showElevation.checked,
          territoryRegionId:selectedRegionId,territorySceneId:selectionSceneId});
      const territoryName=selectionSceneId===this.scene.id?
        availableTerritories.find(t=>t.id===selectedRegionId)?.name??null:null;
      const rows=checkpointBannerLines({appearance:previewStyle,
        checkpointType:categoryLabel,elevationMeters:elevationMeters(),
        elevationUnits:imperial?"imperial":"metric",
        roadName:road?.name??null,territoryName});
      const children=rows.map(row=>{
        const detail=el("span",row.text);
        detail.className="atlas-checkpoint-banner-detail";
        detail.style.cssText="font-size:"+roadScreenSize+
          "px;line-height:1.25;font-style:"+(row.kind==="road"?"italic":"normal")+";";
        return detail;
      });
      previewLabel.replaceChildren(checkpointName,...children);
      previewLabel.style.color=textColor.value;
      previewLabel.style.textShadow=checkpointLabelTextShadow({labelBorderEnabled:labelBorderEnabled.checked,labelBorderColor:labelBorderColor.value});
      previewLabel.hidden=mode.value==="off";
      preview.setAttribute("data-label-mode",mode.value);
      setAppearanceSectionSummary(settingsSection,
        [(type.value==="fa"?"Font Awesome":type.value==="image"?"Foundry image":"Dot"),
          appearanceSize+"px",color.value].join(" · "));
      setAppearanceSectionSummary(bannerSection,mode.value==="off"?"Off · Hidden":
        [mode.value==="hover"?"On hover":"Always",labelFontSize.slider.value+"px",
          textColor.value].join(" · "));
      refreshDraftStatus();
    };
    root.addEventListener("input",()=>{updatePreview();refreshDraftStatus();});
    root.addEventListener("change",()=>{updatePreview();refreshDraftStatus();});
    updatePreview();
    const catalog=readWorldCheckpointPresets();
    const populatePresets=()=>{
      const grouped=createCheckpointPresetSelect(catalog.presets);
      presetPicker.replaceChildren(...grouped.children);
    };
    const applyPreset=()=>{
      const preset=catalog.presets.find(p=>p.id===presetPicker.value);
      if(!preset)return;
      category.value=preset.category;
      const a=resolveCheckpointAppearance(preset.appearance);
      type.value=a.type;selected=a.icon;image.value=a.image;
      markerSize.setValue(a.size);markerSize.output.textContent=a.size+" px";
      color.value=a.color;borderColor.value=a.borderColor;
      borderEnabled.checked=a.borderEnabled!==false;
      mode.value=a.labelMode;showRoad.checked=a.showRoadName;textColor.value=a.textColor;
      labelFontSize.setValue(a.labelFontSize);
      labelBorderEnabled.checked=a.labelBorderEnabled!==false;
      labelBorderColor.value=a.labelBorderColor??"#000000";
      const portable=resolveCheckpointBanner(a);
      showType.checked=portable.showType;
      showElevation.checked=portable.showElevation;
      // World presets do not own native Region IDs. Leave the current Scene
      // selection alone; a GM can explicitly clear or change it.
      discoveryMethod?.setValue(preset.discoveryMethod);
      if(preset.elevationMeters!==null){
        elevation.value=String(Math.round(preset.elevationMeters*elevationFactor*100)/100);
        elevationRange.value=elevation.value;
      }
      if(discovery)discovery.value=preset.discoveryStatus??"unknown";
      updateVisibility();
      if(preset.journalUuid)journalInput.value=preset.journalUuid;
      playerVisibility.checked=preset.playerVisible===true;
      terrainSuggestion={...preset.terrain};
      transportEditor.setOffers(preset.transportation??[]);
      iconPicker.value=selected;updateType();updatePresetControl();updatePreview();
    };
    presetPicker.addEventListener("change",applyPreset);
    populatePresets();
    if(!this.createDraft){
      const assigned=checkpointAssignedPresetId(this.scene,this.checkpointId);
      if(assigned&&catalog.presets.some(p=>p.id===assigned))presetPicker.value=assigned;
    }
    updatePresetControl();
    const journalControls = journalLinkFields(journalLinks,"checkpoint",this.checkpointId);
    journalControls.style.cssText="";
    pageGeneral.appendChild(journalControls);
    pageTerrain.style.cssText="min-width:0;";
    pageTerrain.className="atlas-marker-location";
    const checkpointRegions=this.createDraft?[]:listGeneratedRegions(this.scene).filter(item=>
      item.metadata?.checkpointIds?.includes(this.checkpointId));
    const presetNames=new Map(checkpointRegions.length?
      readWorldTravelPresets().presets.map(p=>[p.id,p.name]):[]);
    const terrainSummary=el("fieldset");terrainSummary.appendChild(el("legend","Geographic Territory & travel terrain"));
    terrainSummary.appendChild(el("p","Geographic Territories identify places. Atlas-generated travel terrain controls local travel conditions independently."));
    pageTerrain.appendChild(terrainSummary);
    let updateGeographicHint=null;
    if(!this.createDraft){
      const hint=el("section");hint.className="atlas-marker-geographic-status";
      const status=el("strong"),detail=el("p"),note=el("small");
      hint.append(status,detail,note);
      updateGeographicHint=()=>{
        const linked=territoryCheckpointLinks(this.scene).filter(item=>
          item.link?.checkpointId===this.checkpointId);
        hint.setAttribute("data-linked",String(linked.length>0));
        status.textContent=linked.length?"Linked geographic Territory":"No geographic Territory linked";
        detail.textContent=linked.length?linked.map(item=>item.regionName).join(", "):"Choose Link Territory to associate a place.";
        note.textContent=linked.length?"The native Territory retains its boundary and Journal.":"Travel terrain is a separate optional relationship.";
      };
      updateGeographicHint();terrainSummary.appendChild(hint);
    }
    const terrainButton=(title,action,regionId=null)=>{
      const icon={geometry:"ruler-combined",regenerate:"rotate",delete:"trash"}[action];
      const button=icon?createSettingsIconButton({icon,label:title,danger:action==="delete"}):
        el("button",title);
      button.type="button";
      button.addEventListener("click",async()=>{
        button.disabled=true;
        try{
          await this.onTerrainAction?.(action,regionId);
          if(action==="territory")updateGeographicHint?.();
          // Opening a native sheet is not a data mutation; retain unsaved fields.
          if(!["create","settings","territory"].includes(action))await this.render(true);
        }catch(error){ui.notifications.error(error.message||String(error));}
        finally{button.disabled=false;}
      });
      return button;
    };
    if(!this.createDraft && this.onTerrainAction){
      const terrainActions=el("div");
      terrainActions.className="atlas-checkpoint-terrain-actions";
      terrainActions.append(terrainButton("Link Territory","territory"),
        terrainButton("Create Terrain Region…","create"));
      terrainSummary.appendChild(terrainActions);
      const generated=el("fieldset");generated.className="atlas-marker-generated-terrain";
      generated.appendChild(el("legend","Generated travel terrain"));
      if(!checkpointRegions.length)generated.appendChild(el("p","No Atlas-generated travel terrain. This does not affect the geographic Territory association."));
      pageTerrain.appendChild(generated);
      for(const region of checkpointRegions){
        const card=el("section");
        card.style.cssText="border:1px solid var(--color-border-light-tertiary,#666);padding:.7rem;display:grid;gap:.45rem;";
        card.appendChild(el("strong",region.name));
        card.appendChild(el("small","Travel preset: "+(presetNames.get(region.presetId)??"None")+
          " · "+(region.metadata.kind==="checkpoint"?"Map Marker area":"Road corridor")));
        if(region.modified)card.appendChild(el("small","Geometry was manually modified; regeneration is protected."));
        if(region.outOfDate)card.appendChild(el("small","Out of date — review or Regenerate Terrain."));
        const commands=el("div");commands.style.cssText="display:flex;gap:.35rem;flex-wrap:wrap;";
        commands.append(terrainButton("Travel preset","preset",region.id),
          terrainButton("Region settings","settings",region.id),
          terrainButton(region.metadata.schemaVersion===2?"Edit Terrain":"Radius / width","geometry",region.id),
          terrainButton("Regenerate","regenerate",region.id),
          terrainButton("Delete","delete",region.id));
        if(region.modified)for(const index of region.metadata.schemaVersion===2?[3]:[2,3])commands.querySelectorAll("button")[index].disabled=true;
        if(region.metadata.schemaVersion===2)for(const index of [0]){
          const control=commands.querySelectorAll("button")[index];control.disabled=true;
          control.title="Use Edit Terrain to change Road type and costs.";
        }
        card.appendChild(commands);generated.appendChild(card);
      }
    }else if(this.createDraft){
      pageTerrain.appendChild(el("p", this.createDraft.independent
        ? "A standalone Map Marker can later be linked to an existing native Territory or receive its own GM-approved generated Region. No Region is created automatically."
        : "A Terrain Region can be generated immediately after the new Map Marker is saved. You'll preview its geometry and choose its travel preset before confirming."));
    }
    const generateAfterCreate=this.createDraft&&!this.createDraft.independent?el("input"):null;
    if(generateAfterCreate){
      generateAfterCreate.type="checkbox";
      const choice=el("label");choice.append(generateAfterCreate,
        document.createTextNode(" Open Terrain Region generator after creating Map Marker"));
      pageTerrain.appendChild(choice);
    }
    mountMarkerEditorTabs({root,identity,
      pages:[["Details",pageGeneral],["Appearance",pageMarker],["Location",pageTerrain],["Transport",pageTransport]],
      activePage:this.activePage,tabPrefix:this.options?.id??"atlas-checkpoint-settings",
      onActivate:page=>{this.activePage=page;}});
    const journalInput = journalControls.querySelector('input[name="atlasJournalUuid"]');
    const updateJournalIcon=()=>void headerIcons.setJournal(journalInput.value);
    journalInput.addEventListener("input",updateJournalIcon);
    updateJournalIcon();
    const headerAtlas=readAtlas(this.scene);
    const connectedRoads=[...new Set(headerAtlas.segments.filter(segment=>
      segment.from===current.nodeId||segment.to===current.nodeId).map(segment=>segment.roadId))]
      .map(id=>headerAtlas.roads.find(road=>road.id===id)).filter(Boolean);
    const territory=territoryCheckpointLinks(this.scene).find(item=>item.link?.checkpointId===this.checkpointId);
    const region=this.scene.regions?.get?.(territory?.regionId);
    const connections=[];
    if(connectedRoads.length)connections.push({icon:"route",label:"Roads:\n"+headerTooltipLines(connectedRoads.map(road=>road.name)),
      action:async()=>{
        if(connectedRoads.length===1)return this.onOpenRoad?.(connectedRoads[0]);
        const select=createSettingsSelect(connectedRoads.map(road=>[road.id,road.name]),{name:"atlasHeaderRoad"});
        select.name="atlasHeaderRoad";
        const result=await foundry.applications.api.DialogV2.input({classes:["atlas-cartography"],
          window:{title:"Open Road Settings"},content:select,rejectClose:false});
        const road=connectedRoads.find(item=>item.id===result?.atlasHeaderRoad);
        if(road)await this.onOpenRoad?.(road);
      }});
    if(region)connections.push({icon:"map",label:"Territory: "+region.name,action:()=>this.onOpenTerritory?.(region.id)});
    headerIcons.setConnections(connections);
    const methods=listTransportationPresets(game.settings,game.system?.id);
    updateTransportIcons=()=>{
      const offered=new Set(transportEditor.getOffers().map(offer=>offer.methodId));
      const icons=[];
      for(const [surface,icon] of [["land",LAND_TRANSPORT_ICON],["water","ship"],["air","plane"]]){
        const names=sortAtlasByLabel(methods.filter(method=>
          offered.has(method.id)&&(method.surface===surface||
          surface==="water"&&method.surface==="sea"))).map(method=>method.name);
        if(names.length)icons.push({icon,label:surface[0].toUpperCase()+surface.slice(1)+" transport\n"+headerTooltipLines(names),action:()=>{
          const tab=[...root.querySelectorAll('[role="tab"]')].find(node=>node.textContent==="Transport");
          tab?.click();
        }});
      }
      headerIcons.setTransport(icons);
    };
    updateTransportIcons();
    const controls = el("div");
    controls.className = "atlas-checkpoint-form-actions";

    const leftActions=el("div"),rightActions=el("div");
    leftActions.className="atlas-checkpoint-footer-left";
    rightActions.className="atlas-checkpoint-footer-right";
    const locate=createSettingsIconButton({icon:"location-dot",label:this.createDraft?
      "Locate unavailable until Map Marker is saved":"Locate Map Marker"});
    locate.disabled=Boolean(this.createDraft||!this.onLocate);
    locate.addEventListener("click",async()=>{
      if(locate.disabled)return;
      locate.disabled=true;
      try{await this.onLocate();}
      catch(error){ui.notifications.error(error.message??String(error));}
      finally{locate.disabled=false;}
    });
    locate.className="atlas-marker-locate atlas-marker-labeled-action";locate.appendChild(el("span","Locate"));identity.appendChild(locate);
    const save=createSettingsSaveButton(this.createDraft?"Create Marker":"Save Marker");
    save.className+=" atlas-checkpoint-footer-save";
    const remove = !this.createDraft && this.onDelete ?
      createRecordMenuItem({icon:"trash",label:"Delete Marker…",title:"Delete Map Marker",danger:true}):null;
    remove?.addEventListener("click",async()=>{
      if(remove.disabled)return;
      remove.disabled=true;
      try{
        const deleted=await this.onDelete();
        if(deleted===true){this._skipClosePrompt=true;await this.close();}
      }catch(error){ui.notifications.error(error.message??String(error));}
      finally{remove.disabled=false;}
    });
    saveAsPreset.addEventListener("click",async()=>{
      try{
        if(!game.user?.isGM)throw Error("Only a GM can save World presets.");
        const before=readWorldCheckpointPresets();
        const wrapper=el("div"),input=el("input");
        const target=createSettingsSelect([["","Create a new preset"],...before.presets.map(p=>[p.id,"Replace: "+p.name])],
          {selectedId:"",name:"presetTarget"});
        target.name="presetTarget";
        const targetLabel=el("label","Save as");targetLabel.appendChild(target);wrapper.appendChild(targetLabel);
        input.name="presetName";input.required=true;input.maxLength=120;
        input.defaultValue=category.selectedOptions[0]?.textContent??"Map Marker";
        const label=el("label","Preset name");label.appendChild(input);wrapper.appendChild(label);
        await guardedSettingsInput({classes:["atlas-cartography"],
          window:{title:"Save Map Marker as World Preset"},content:wrapper,
          ok:{label:"Save Preset"},rejectClose:false,modal:true
        },async values=>{
        const a=withCheckpointBanner({
          type:type.value,icon:selected,image:image.value.trim(),
          size:markerSize.getValue(),color:color.value,borderColor:borderColor.value,
          borderEnabled:borderEnabled.checked,labelMode:mode.value,showRoadName:showRoad.checked,
          textColor:textColor.value,labelFontSize:labelFontSize.getValue(),labelBorderEnabled:labelBorderEnabled.checked,labelBorderColor:labelBorderColor.value},{
          showType:showType.checked,showElevation:showElevation.checked,
          // Portable World template: never capture Scene-specific Region ID.
          territoryRegionId:null,territorySceneId:null});
        const world=readWorldCheckpointPresets();
        if(JSON.stringify(world)!==JSON.stringify(before))throw Error("World presets changed. Try saving again.");
        const targetId=String(values.presetTarget??"");
        const existing=world.presets.find(p=>p.id===targetId);
        if(targetId&&!existing)throw Error("The selected preset no longer exists.");
        const suggested=terrainSuggestion;
        const preset={id:existing?.id??("checkpoint-custom-"+foundry.utils.randomID()),
          name:String(values.presetName??"").trim(),category:category.value,
          appearance:a,discoveryMethod:discoveryMethod?.getValue()??"automatic",
          elevationMeters:elevationMeters(),
          discoveryStatus:discovery?.value??"unknown",
          journalUuid:journalInput.value.trim()||null,
          playerVisible:playerVisibility.checked,
          revealRadiusCells:existing?.revealRadiusCells??0,
          terrain:suggested?{...suggested}:{presetId:null,radiusCells:.25},
          transportation:transportEditor.getOffers(),
          event:{kind:"none",enabled:false}};
        const next=upsertCheckpointPreset(world,preset);
        if(existing&&!await confirmAtlas({classes:["atlas-cartography"],
          window:{title:"Replace World preset?"},content:"<p>Replace the selected World preset with these settings? Existing Map Markers are not changed.</p>",
          yes:{label:"Replace preset"},no:{label:"Keep existing"},rejectClose:false}))throw Error("Save was cancelled. Keep editing.");
        if(JSON.stringify(readWorldCheckpointPresets())!==JSON.stringify(before))throw Error("World presets changed. Try saving again.");
        await game.settings.set(MODULE_ID,CHECKPOINT_PRESET_SETTING,next);
        ui.notifications.info("Map Marker preset saved to World settings. This Map Marker was not changed.");
        });
      }catch(error){ui.notifications.error(error.message??String(error));}
    });
    let savePending=false;
    const saveValue = async (value,{closeAfter=false}={}) => {
      if (save.disabled) return;
      save.disabled = true;savePending=true;
      try {
        // Validate all staged numeric values BEFORE the first Scene write.
        const latestAtlas=readAtlas(this.scene);
        const latestExploration=readPartyExploration(this.scene);
        const latestMethods=readCheckpointDiscoveryMethods(this.scene);
        const latestLinks=readAtlasJournalLinks(this.scene);
        // New Map Marker creation still owns the original Scene revision:
        // a stale graph/Node candidate must never be silently rebased.
        if(this.createDraft&&latestAtlas.revision!==this.expectedRevision)
          throw new Error("Scene Atlas changed. Reopen New Map Marker before drawing.");
        if(!this.createDraft){
          const target=latestAtlas.checkpoints.find(cp=>cp.id===this.checkpointId);
          const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
          const markerKnowledge=state=>[
            state.discoveredCheckpointIds.includes(this.checkpointId),
            state.loreKnownCheckpointIds.includes(this.checkpointId)
          ];
          const globalExploration=state=>[
            state.enabled,state.tokenId,state.radius
          ];
          if(!target||!same(target,current)||
            checkpointCategory(this.scene,this.checkpointId)!==baseline.category||
            checkpointAssignedPresetId(this.scene,this.checkpointId)!==baseline.preset||
            !same(checkpointTerrainSuggestion(this.scene,this.checkpointId),baseline.terrain)||
            !same(checkpointOffers(this.scene,this.checkpointId),baseline.offers)||
            journalUuidFor(latestLinks,"checkpoint",this.checkpointId)!==baseline.journal||
            !same(markerKnowledge(latestExploration),markerKnowledge(exploration))||
            !same(globalExploration(latestExploration),globalExploration(exploration))||
            checkpointDiscoveryMethod(latestMethods,this.checkpointId)!==
              checkpointDiscoveryMethod(discoveryMethods,this.checkpointId)){
            throw new Error("This Map Marker or its settings changed elsewhere. "+
              "Reopen this editor before overwriting that marker.");
          }
        }
        const selectedBannerValue=bannerTerritory.value??"";
        const retainImported=selectedBannerValue.startsWith("imported:");
        const chosenTerritory=retainImported?
          existingBanner.territoryRegionId:selectedBannerValue||null;
        const chosenScene=retainImported?existingBanner.territorySceneId:
          chosenTerritory?this.scene.id:null;
        const changedTerritory=chosenTerritory!==existingBanner.territoryRegionId||
          chosenScene!==existingBanner.territorySceneId;
        if(chosenTerritory&&changedTerritory&&
            !checkpointBannerTerritoryCandidates(this.scene,current,
              {atlas:readAtlas(this.scene)}).some(item=>item.id===chosenTerritory))
          throw Error("Selected native Territory is no longer available. "+
            "Refresh the Scene or choose None.");
        const next=value===null?null:withCheckpointBanner({
          type:type.value,icon:selected,image:image.value.trim(),
          size:markerSize.getValue(),color:color.value,
          borderColor:borderColor.value,borderEnabled:borderEnabled.checked,
          labelMode:mode.value,showRoadName:showRoad.checked,textColor:textColor.value,labelFontSize:labelFontSize.getValue(),labelBorderEnabled:labelBorderEnabled.checked,labelBorderColor:labelBorderColor.value},{
          showType:showType.checked,showElevation:showElevation.checked,
          territoryRegionId:chosenTerritory,territorySceneId:chosenScene});
        const nextJournal=journalUuidFromForm(journalInput.value);
        if(nextJournal&&!validJournalUuid(nextJournal))
          throw Error("Select a Journal Entry or Journal Page UUID.");
        const raw = elevation.value.trim();
        if (this.createDraft) {
          const roadId = draftRoad?.value ?? "";
          if (!this.createDraft.independent && !this.createDraft.roads.some(road => road.id === roadId))
            throw Error("Choose a named Road for this Map Marker.");
          if (!name.value.trim() || name.value.length > 120)
            throw Error("Enter a Map Marker name (1–120 characters).");
          if (raw !== "" && !Number.isFinite(Number(raw)))
            throw Error("Enter a valid elevation.");
          const config = {
            roadId: this.createDraft.independent ? null : roadId, name: name.value.trim(),
            elevationMeters: elevationMeters(),
            appearance: next, playerVisible: playerVisibility.checked,
            journalUuid: nextJournal,
            knowledge: discovery?.value ?? null,
            discoveryMethod: discoveryMethod?.getValue() ?? null,
            generateTerrainRegion:generateAfterCreate?.checked??false
            ,checkpointType:category.value
            ,checkpointPresetId:presetPicker.value||null
            ,terrainSuggestion
            ,transportationOffers:transportEditor.getOffers()
          };
          this.createResolved = true;
          this.onCreate?.(config);
          this._skipClosePrompt=true;
          await this.close();
          return true;
        }
        await saveCheckpointPresentation(this.scene, {
          checkpointId: this.checkpointId, name: name.value,
          elevationMeters: elevationMeters(),
          playerVisible: playerVisibility.checked, appearance: next,
          expectedRevision: latestAtlas.revision
        });
        if(category.value!==checkpointCategory(this.scene,this.checkpointId))
          await saveCheckpointCategory(this.scene,this.checkpointId,category.value);
        const selectedPresetId=value===null?null:presetPicker.value||null;
        if(selectedPresetId&&!readWorldCheckpointPresets().presets.some(p=>p.id===selectedPresetId))
          throw Error("This Map Marker preset no longer exists. Reopen the settings.");
        if(selectedPresetId!==checkpointAssignedPresetId(this.scene,this.checkpointId))
          await saveCheckpointPresetAssignment(this.scene,this.checkpointId,selectedPresetId);
        if(JSON.stringify(terrainSuggestion)!==JSON.stringify(
          checkpointTerrainSuggestion(this.scene,this.checkpointId)))
          await saveCheckpointTerrainSuggestion(this.scene,this.checkpointId,terrainSuggestion);
        if (discovery && (discovery.value !==
            checkpointKnowledge(exploration, this.checkpointId) ||
            discoveryMethod.getValue() !==
              checkpointDiscoveryMethod(discoveryMethods,this.checkpointId))) {
          await saveCheckpointKnowledge(this.scene, {
            checkpointId: this.checkpointId, knowledge: discovery.value,
            expected: latestExploration,
            method: discoveryMethod.getValue(), expectedMethods: latestMethods
          });
        }
        const offers=transportEditor.getOffers();
        if(JSON.stringify(offers)!==JSON.stringify(checkpointOffers(this.scene,this.checkpointId)))
          await saveCheckpointOffers(this.scene,this.checkpointId,offers);
        if (nextJournal !== journalUuidFor(journalLinks,"checkpoint",this.checkpointId)) {
          await saveAtlasJournalLink(this.scene,{
            kind:"checkpoint",id:this.checkpointId,uuid:nextJournal,expected:latestLinks
          });
        }
        this.onSaved?.();
        if(closeAfter){this._skipClosePrompt=true;await this.close();}
        else{this._savedUntil=Date.now()+3000;await this.render(true);}
        return true;
      } catch (error) {
        draftStatus.update(true,{error:error.message||String(error)});
        return false;
      }finally{savePending=false;}
    };
    save.addEventListener("click",()=>{if(validateSettingsFields(root))void saveValue(undefined);});
    const leaveForAction=async(action)=>{
      const approved=await approveSettingsClose({isDirty:this._isDirty,save:this._saveDraft,canSave:()=>this._canSave?.()!==false,title:"Map Marker Settings"});
      if(!approved)return;
      if(!this._skipClosePrompt){this._skipClosePrompt=true;await this.close();}
      await action();
    };
    if(visibilityAction)leftActions.appendChild(visibilityAction);
    if(!this.createDraft&&this.onMove){
      const move=createSettingsIconButton({icon:"up-down-left-right",label:"Move Map Marker"});
      move.className+=" atlas-checkpoint-footer-icon";
      move.addEventListener("click",()=>void leaveForAction(this.onMove).catch(error=>ui.notifications.error(error.message)));
      leftActions.appendChild(move);
    }
    if(!this.createDraft){
      const roads=el("fieldset");roads.appendChild(el("legend","Road connection"));
      const atlas=readAtlas(this.scene);
      const incidents=atlas.segments.filter(segment=>segment.from===current.nodeId||segment.to===current.nodeId);
      const names=[...new Set(incidents.map(segment=>atlas.roads.find(road=>road.id===segment.roadId)?.name).filter(Boolean))].sort(compareAtlasLabels);
      const roadIdentity=el("div");
      roadIdentity.className="atlas-checkpoint-connected-roads";
      roadIdentity.appendChild(el("strong",names.length?
        (names.length===1?"Connected road":"Connected roads"):
        "No connected road"));
      if(names.length){
        const list=el("ul");
        for(const label of names)list.appendChild(el("li",label));
        roadIdentity.appendChild(list);
      }else roadIdentity.appendChild(el("small",
        "This Map Marker is currently independent of the Road network."));
      roads.appendChild(roadIdentity);
      roads.appendChild(el("small",incidents.length?
        "Detach the marker to make it independent while preserving Road geometry.":
        "Connect this marker to a saved Road endpoint with a new Road section."));
      if(this.onRoad){
        const connect=el("button",incidents.length?"Detach from Roads…":"Connect to Road…");connect.type="button";
        connect.disabled=incidents.length>0&&atlas.schemaVersion<10;
        if(connect.disabled)connect.title="Upgrade the Scene Road topology before detaching.";
        connect.addEventListener("click",()=>void leaveForAction(this.onRoad).catch(error=>ui.notifications.error(error.message)));
        roads.appendChild(connect);
      }
      pageTerrain.prepend(roads);
    }
    const {element:more,menu:moreMenu}=createSettingsRecordMenu("More marker actions");
    moreMenu.append(changePreset,saveAsPreset);
    if(remove)moreMenu.appendChild(remove);
    identity.appendChild(more);
    const cancel=el("button","Cancel");cancel.type="button";
    cancel.addEventListener("click",()=>void this.close());
    const draftStatus=createRecordSaveStatus(save);
    rightActions.append(draftStatus.element,cancel,save);
    controls.append(leftActions,rightActions);
    root.append(controls);
    this._canSave=()=>!save.disabled;
    this._saveDraft=()=>saveValue(undefined,{closeAfter:true});
    // Native color pickers construct their internal inputs when mounted.
    // Compare the authored values, not those transient descendants, slider
    // mirrors, disabled presentation rows, or icon/transport browse controls.
    const colorValue=control=>String(control.value??control.getAttribute("value")??"").toLowerCase();
    this._isDirty=trackDraftChanges(()=>({
      name:name.value,category:category.value,preset:presetPicker.value,
      road:draftRoad?.value,elevation:elevation.value,visible:playerVisibility.checked,
      knowledge:discovery?.value,discoveryMethod:discoveryMethod?.getValue(),
      type:type.value,icon:selected,image:image.value,size:markerSize.number.value,
      color:colorValue(color),borderEnabled:borderEnabled.checked,borderColor:colorValue(borderColor),
      banner:mode.value,showRoad:showRoad.checked,showType:showType.checked,
      showElevation:showElevation.checked,territory:bannerTerritory.value,
      textColor:colorValue(textColor),labelSize:labelFontSize.number.value,
      labelBorderEnabled:labelBorderEnabled.checked,labelBorderColor:colorValue(labelBorderColor),
      journal:journalInput.value,generateAfterCreate:generateAfterCreate?.checked,
      terrainSuggestion,transportation:transportEditor.getOffers()
    }));
    refreshDraftStatus=()=>draftStatus.update(this._isDirty(),{savedUntil:this._savedUntil,disabled:savePending,allowClean:Boolean(this.createDraft)});
    root.addEventListener("click",event=>{if(event?.target!==save&&!save.contains?.(event?.target))queueMicrotask(refreshDraftStatus);});
    refreshDraftStatus();
    return root;
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.element.querySelector('input[aria-label="Map Marker name"]')?.focus();
  }

  _replaceHTML(result, content) { content.replaceChildren(result);
    interceptDialogHeaderClose(this,()=>!this._skipClosePrompt&&this._isDirty?.()); }
}
