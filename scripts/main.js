import {roadDeletionTerrainGroups,sameRoadDeletionTerrainGroups,deleteConfirmedRoadTerrain} from "./road-deletion-terrain.js";
import {guardedSettingsInput} from "./settings-close-guard.js";
import {terrainListSummary} from "./terrain-list-summary.js";
import {terrainSceneMeasurementGrid} from "./generated-region-v2-model.js";
import {runTerrainRoadReview} from "./terrain-road-review-workflow.js";
import {terrainLocateNode} from "./terrain-pending-junction.js";
import {setTerrainRoadReviewHandler,stagedJunctionJourneyBlocked} from "./road-storage.js";
import {nativeRegionColorHex} from "./native-region-color.js";
import {createAtlasConfirmationContent} from "./settings-confirmation-content.js";
import {createRoadMovementCosts,createRoadTypePicker} from "./road-type-details.js";
import {settingsFormValues} from "./settings-input.js";
import {createRecordHeaderIcons} from "./record-header-icons.js";
import {openAtlasTerritorySettings} from "./atlas-territory-settings.js";
import {createRecordMenuItem,createSettingsRecordMenu,settingsRecordSubtitle} from "./settings-layout.js";
import {registerTerritoryPresets,readTerritoryAppearance,readTerritoryPresets,saveTerritoryPresets} from "./territory-appearance-store.js";
import {registerTerritoryPresetMenu,AtlasTerritoryPresetSettings} from "./territory-preset-settings.js";
/**
 * FVTT Atlas Navigation — Foundry v14 bootstrap.
 * v0.2.22 adds GM-only authoring shortcuts and a floating road editor.
 */
import { openAtlasRegionGenerator,closeCheckpointRegionGenerator,
  closeActiveAtlasRegionGenerator } from "./scene-config.js";
import { openAtlasSceneWorkspace,
  refreshAtlasSceneWorkspace, restoreAtlasSceneWorkspace, captureAtlasWorkspaceFocus }
  from "./atlas-scene-workspace.js";
import { RoadCanvasController } from "./road-canvas.js";
import { reviewIndependentCheckpointConnections } from "./road-checkpoint-review-dialog.js";
import { createIndependentCheckpointFromDraft } from "./road-authoring-foundry.js";
import {AtlasLayersController} from "./atlas-layers.js";
import {acquireAtlasCanvasEditorFocus} from "./atlas-canvas-editor-focus.js";
import { addAtlasExplorerToTokenConfig, assignCreatedAtlasExplorer } from "./atlas-token-config.js";
import { observeAtlasTokenMovement } from "./atlas-token-exploration.js";
import { readAtlas, MODULE_ID } from "./atlas-storage.js";
import { savePartyExplorationConfig,
  saveCheckpointKnowledge } from "./party-exploration-storage.js";
import { readManualFog, setManualFogEnabled }
  from "./atlas-manual-fog-storage.js";
import { AtlasManualFogController } from "./atlas-manual-fog-renderer.js";
import { isManualFogOnlySceneUpdate,shouldRefreshManualFogForSceneUpdate }
  from "./atlas-manual-fog-refresh.js";
import { AtlasManualFogPalette, registerManualBrushSettings }
  from "./atlas-manual-fog-panel.js";
import { saveRenamedRoad, saveRemovedRoad, saveAnchoredLegacyRoads,
  saveOrganizedRoads, saveMergedRoads,
  saveEditedCheckpoint, saveNewIndependentCheckpoint, saveRelocatedIndependentCheckpoint, saveConnectedIndependentCheckpoint,
  saveDetachedCheckpoint, saveRemovedCheckpoint, saveRemovedCheckpoints, saveRoadTravelPreset,
  saveRoadAppearance, saveRoadSettings, saveRoadPlayerVisibility,
  saveCheckpointPlayerVisibility } from "./road-storage.js";
import { getRoadMergeCandidates, findRoadSnap } from "./road-model.js";
import {attachIndependentCheckpointToRoadEndpoint}
  from "./road-checkpoint-existing-attachments.js";
import { sceneImageOrigin, toCanvasPoint } from "./road-coordinates.js";
import { roadFocusCamera } from "./road-focus-camera.js";
import { linkAtlasRegion, unlinkAtlasRegion, listSceneRegions } from "./region-atlas.js";
import {listPublicTerritorySettings,readPublicTerritory,savePublicTerritory}
  from "./region-narration.js";
import { createPublicTerritoryForm } from "./territory-public-form.js";
import { listSceneGeography,readRegionGeography,saveRegionGeography }
  from "./territory-geography-storage.js";
import {readPlayerTerritorySharing,savePlayerTerritorySharing}
  from "./player-territory-sharing.js";
import {territoryTier} from "./territory-view-model.js";
import {readTerritoryCheckpointLink,territoryCheckpointLinks,
  saveTerritoryCheckpointLink} from "./territory-checkpoint-link.js";
import {checkpointTerritoryChoices,territoryCheckpointChoices,territoryLinkOptionGroups}
  from "./territory-checkpoint-presentation.js";
import {checkpointCategory,CHECKPOINT_TYPES} from "./checkpoint-types.js";
import { buildTerritoryGeographyForm,geographyFromForm }
  from "./territory-geography-form.js";
import {planNativeRegionSmoothing,saveNativeRegionSmoothing}
  from "./region-boundary.js";
import {analyzeSceneTerritoryBorders,planNativeTerritoryTrim,
  saveNativeTerritoryTrim} from "./territory-border-reconciliation.js";
import {TerritoryAuthoringCanvas} from "./territory-authoring-canvas.js";
import {routeTerritoryBatchAfterStage} from "./territory-batch-workflow.js";
import {createTerritoryRecoveryConfirmationContent}
  from "./territory-recovery-dialog.js";
import {planTerritoryGridConversion,commitTerritoryGridConversion,
  restoreTerritoryPolygonBackup} from "./territory-grid-conversion.js";
import {TerritoryGridConversionPreview} from "./territory-grid-conversion-preview.js";
import {inspectTerritoryGridOwnership,inspectEditableTerritoryGridSeams,
  planTerritoryCellTransfer,commitTerritoryCellTransfer,
  planMultiDestinationTerritoryCellTransfer,commitMultiDestinationTerritoryCellTransfer,
  readPendingTerritoryCellTransfer,inspectPendingTerritoryCellTransfer,
  resolveTerritoryCellTransfer}
  from "./territory-grid-transfer.js";
import {readTerritoryDraft,selectedBlankWallBoundary,saveTerritoryDraft,
  territoryGridDraftFromBoundary,previewNewTerritoryCoverage,planNativeTerritoryAdoption,adoptNativeTerritoryBoundary}
  from "./territory-authoring.js";
import {atlasSettingsTitle,atlasTerrainRegionSheetClass}
  from "./atlas-settings-title.js";
import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
import {captureGeneratedTerrainEdit,saveEditedGeneratedTerrain}
  from "./generated-terrain-editor.js";
import { planSceneGeneratedRegion, planSceneExistingGeneratedTerrain, saveGeneratedNativeRegion, listGeneratedRegions,
  setGeneratedRegionTravelPreset, applyGeneratedRegionMovementCost,
  applyGeneratedRegionPresetColor, updateGeneratedRegionMovementCost,
  listSceneOrderedGeneratedRegions,
  moveSceneGeneratedRegion } from "./generated-region.js";
import { availableMovementActions, readPreset, previewNativeMovementCost,
  sameMovementCosts }
  from "./native-movement-cost.js";
import { presetCostSummary } from "./travel-preset-model.js";
import { registerWorldTravelPresets, readWorldTravelPresets,AtlasTravelPresetSettings }
  from "./travel-preset-settings.js";
import { createTravelPresetSelect,createSettingsIconButton,createSettingsAddButton } from "./settings-controls.js";
import { createSettingsSelect,createSettingsGroupedSelect,compareAtlasLabels } from "./settings-select.js";
import { createSettingsCategoryTabs } from "./settings-category-tabs.js";
import { createSettingsInput } from "./settings-input.js";
import {confirmAtlasVisibilityChange} from "./atlas-visibility-confirmation.js";
import { promptNativeMovementAction } from "./native-movement-action-picker.js";
import { createRoadPresetStage } from "./road-settings-preset.js";
import {createRoadMeasuredDistanceRow} from "./road-settings-distance-view.js";
import { arrangeRoadDialogFooter } from "./road-settings-dialog-footer.js";
import { openRoadSettingsWindow, focusOpenRoadSettingsWindow } from "./road-settings-window.js";
import { serializeRoadSettingsSave } from "./road-settings-save-queue.js";
import { TerritoryLocateHighlight } from "./territory-locate-highlight.js";
import { roadCheckpointsAlphabetical } from "./road-settings-linked-items.js";
import { approveSettingsClose,confirmUnsavedSettings,trackSettingsChanges,
  interceptDialogHeaderClose } from "./settings-close-guard.js";
import { appendSettingsField,createSettingsFieldRow } from "./settings-layout.js";
import { registerWorldCheckpointPresets,AtlasCheckpointPresetSettings }
  from "./checkpoint-preset-settings.js";
import { roadAppearanceForm, roadAppearanceFromForm,
  registerWorldRoadAppearance }
  from "./road-appearance-settings.js";
import { readWorldRoadAppearance, resolveRoadAppearance, roadAppearanceMode }
  from "./road-appearance.js";
import { AtlasCheckpointAppearanceEditor, openAtlasCheckpointAppearanceEditor } from "./checkpoint-appearance-editor.js";
import {planCheckpointTerritory,createCheckpointTerritory,
  CheckpointTerritoryCellPreview} from "./checkpoint-territory-creation.js";
import { readAtlasJournalLinks, journalUuidFor, saveAtlasJournalLink,
  validJournalUuid, normalizeJournalUuid, canOpenAtlasJournal } from "./atlas-journal-links.js";
import { journalLinkFields, journalUuidFromForm } from "./atlas-journal-fields.js";
import { AtlasRoadEditorDock } from "./road-editor-dock.js";
import { AtlasNavigationController } from "./navigation-controller.js";
import { registerNavigationWorldSettings } from "./navigation-world-settings.js";
import { AtlasTransportationSettings } from "./navigation-transport-settings.js";
import { addAtlasGroupTransportationControl } from "./navigation-group-transport-settings.js";
import { ATLAS_MEASURING_UNITS_SETTING,ATLAS_MEASURING_UNITS_CHOICES,
  resolveAtlasMeasuringUnits,atlasDisplayElevation } from "./navigation-measure-units.js";
import { registerAtlasDebugSettings,atlasDebug,atlasWarn } from "./atlas-debug.js";
import {atlasAnnouncementRuntime} from "./atlas-announcement-runtime.js";

const roadCanvas = new RoadCanvasController();
const atlasLayers = new AtlasLayersController(roadCanvas);
const generatedRegionLocator=new TerritoryLocateHighlight();
roadCanvas.onCheckpointCreated=(scene,checkpointId,roadId)=>
  openAtlasRegionGenerator(scene,roadId,actions(),()=>{
    roadCanvas.refresh();refreshAtlasWorkspaceFromAuthoring(scene);
  },checkpointId);
roadCanvas.onCheckpointSaved=async (scene,checkpointId)=>{
  if(!["city","town","village","settlement"].includes(checkpointCategory(scene,checkpointId)))
    return;
  const view=globalThis.canvas;
  const plan=planCheckpointTerritory(scene,checkpointId,{view});
  if(!plan)return; // Already linked, or no longer a settlement Checkpoint.
  const content=document.createElement("div");
  const intro=document.createElement("p");
  intro.textContent=`Checkpoint ${plan.name} (${plan.kind}) was saved. Create a `+
    `matching native geographic Territory in the single Scene grid cell `+
    `(${plan.offset.i}, ${plan.offset.j}) where it landed?`;
  content.appendChild(intro);
  const details=document.createElement("p");
  details.textContent="Create is optional and GM-only. Its name, Territory Type, " +
    "native grid Shape and Map Marker association are saved together. " +
    "No native Region Behaviors, movement costs or player visibility will be changed.";
  content.appendChild(details);
  const matching=plan.compatible.filter(item=>item.onCell||item.nameMatch);
  if(matching.length){
    const hint=document.createElement("p");
    hint.textContent="Possible existing Territories: " + matching.slice(0,5)
      .map(item=>item.name+(item.onCell?" (same cell)":"")).join(", ")+
      ". You may choose Link Existing to review all compatible Territories.";
    content.appendChild(hint);
  }
  if(plan.createBlocked){
    const warning=document.createElement("p");
    warning.textContent="Native creation unavailable: "+plan.createBlocked+
      " You may still review an existing association or skip.";
    content.appendChild(warning);
  }
  const preview=new CheckpointTerritoryCellPreview();
  try{
    preview.show(scene,plan,{view});
    const choice=await foundry.applications.api.DialogV2.wait({classes:["atlas-cartography"],
      window:{title:`Atlas — ${plan.name} — Territory Creation`,minimizable:true},
      content,
      buttons:[
        ...(!plan.createBlocked?[{action:"create",label:"Create One-Cell Territory",
          icon:"fa-solid fa-draw-polygon"}]:[]),
        {action:"link",label:"Link Existing…",icon:"fa-solid fa-link"},
        {action:"skip",label:"Skip",default:true}
      ],rejectClose:false,modal:false
    });
    if(choice==="create"){
      const saved=await createCheckpointTerritory(scene,plan,{view});
      await closeCheckpointRegionGenerator(scene,checkpointId);
      roadCanvas.refresh();atlasLayers.refresh();refreshAtlasWorkspaceFromAuthoring(scene);
      ui.notifications.info(`Native Territory ${saved.name} created and linked to Map Marker ${plan.name}.`);
    }else if(choice==="link"){
      await actions().configureCheckpointTerritory(scene,checkpointId,()=>{
        roadCanvas.refresh();atlasLayers.refresh();refreshAtlasWorkspaceFromAuthoring(scene);
      });
      // The association picker can be cancelled. Close the legacy generator
      // only when a native Territory actually became linked to this Checkpoint.
      if(territoryCheckpointLinks(scene).some(item=>
        item.link?.checkpointId===checkpointId))
        await closeCheckpointRegionGenerator(scene,checkpointId);
    }
  }finally{preview.clear();}
};
roadCanvas.promptCheckpoint = ({ roads, defaultName }) => new Promise(resolve => {
  const scene = globalThis.canvas?.scene;
  if (!scene) { resolve(null); return; }
  const editor = new AtlasCheckpointAppearanceEditor({
    scene, checkpointId: "__new_checkpoint__",
    expectedRevision: readAtlas(scene).revision,
    createDraft: { roads, defaultName }, onCreate: resolve
  });
  Promise.resolve(editor.render(true)).catch(error => {
    ui.notifications.error(error.message ?? String(error));
    resolve(null);
  });
});
roadCanvas.reviewIndependentCheckpointConnections=reviewIndependentCheckpointConnections;

const navigation = new AtlasNavigationController();
const manualFog = new AtlasManualFogController();
const fogPalette = new AtlasManualFogPalette(manualFog);
const territoryCanvas = new TerritoryAuthoringCanvas({manualFog});
const territoryGridPreview = new TerritoryGridConversionPreview();
// Authoring-only, client-local drafts. Never persist staged geometry or expose
// it to players; native writes begin only after explicit batch confirmation.
const territoryBatchSelections=new Map();
const territoryBatchFor=scene=>territoryBatchSelections.get(scene?.id)??null;
const stagedTerritories=scene=>territoryBatchFor(scene)?.drafts??new Map();
let roadDock = null;
roadCanvas.onDraftClose=()=>roadDock?roadDock.close():roadCanvas.cancel();
roadCanvas.isDraftClosePending=()=>roadDock?._settingsClosePending===true;

// Authoring callbacks no longer refresh a SceneConfig-injected Atlas pane.
// Workspace is the single visible Scene authoring surface. Never convert a
// presentation refresh failure into a second persistence/write operation.
function refreshAtlasWorkspaceFromAuthoring(scene) {
  return refreshAtlasSceneWorkspace(scene).catch(error =>
    atlasWarn("lifecycle","Atlas Workspace authoring refresh failed",error));
}

function syncRoadDock(scene, refresh) {
  // While the canvas owns focus, refresh only its dock. The Workspace
  // refresh belongs after the final asynchronous focus release.
  if (roadDock?.scene?.id !== scene.id) return;
  if (!roadCanvas.getDraft(scene)) {
    roadDock.finished = true;
    void roadDock.close();
  } else if (roadDock.rendered) void roadDock.render(true);
}

/** Keep the full Scene sheet out of the map while transient point tools run. */
function openRoadDock(scene, refresh, takeSavedRoadId = null,
  restoreWorkspaceFocus=captureAtlasWorkspaceFocus(scene)) {
  const previous = roadDock;
  if (previous) {
    previous.finished = true;
    void previous.close();
    roadDock = null;
  }
  let closing=false;
  const dock = new AtlasRoadEditorDock({
    scene, controller: roadCanvas, sceneSheet: null,
    onFinish: () => roadCanvas.finish(),
    onCancel: () => roadCanvas.cancel(),
    onFocus: async () => {
      const draft=roadCanvas.getDraft(scene);
      if(draft?.mode==="checkpoint-relocate"&&draft.checkpointId)
        return centerAtlasOn(scene,null,draft.checkpointId);
      const subject=roadCanvas.getEditingRoadFocus(scene);
      if(!subject)throw Error("There is no Road being edited to locate.");
      if(subject.points && !subject.points.length)
        throw Error("Draw at least one road point before locating it.");
      await centerAtlasOn(scene,subject.roadId,null,{
        atlasOverride:subject.atlas,pointsOverride:subject.points,
        zoomIntoRoad:true
      });
    },
    onClosed: () => {
      if(closing)return;
      closing=true;
      if (roadDock === dock) roadDock = null;
      const savedId=takeSavedRoadId?.();
      void restoreEditorWindows().then(async()=>{
        if(roadDock)return;
        if(!game.user?.isGM||!canvas?.ready||canvas.scene?.id!==scene.id||
            !scene.canUserModify?.(game.user,"update")){
          if(savedId)ui.notifications.warn("Road saved. Reopen this Scene and use Road Settings from the directory.");
          return;
        }
        try{await refresh();}
        catch(error){atlasWarn("lifecycle","Atlas Workspace authoring refresh failed",error);}
        if(roadDock||!game.user?.isGM||canvas?.scene?.id!==scene.id)return;
        if(!savedId){restoreWorkspaceFocus();return;}
        // The saved Road Settings, not the directory, owns final focus.
        const road=readAtlas(scene).roads?.find(item=>item.id===savedId);
        if(!road){
          ui.notifications.warn("Road saved. Reopen this Scene and use Road Settings from the directory.");
          return;
        }
        await actions().editRoadAppearance(scene,road,refresh,{creating:true});
      }).catch(error=>ui.notifications.error(error.message??String(error)));
    }
  });
  const restoreEditorWindows=acquireAtlasCanvasEditorFocus({exclude:[dock]});
  roadDock = dock;
  void Promise.resolve(dock.render(true)).catch(error => {
    restoreEditorWindows();
    if (roadDock === dock) roadDock = null;
    roadCanvas.cancel();
    ui.notifications.error(error.message || String(error));
  });
}

function beginRoadDock(scene, refresh, start) {
  navigation.tearDown();
  const restoreWorkspaceFocus=captureAtlasWorkspaceFocus(scene);
  let savedRoadId=null;
  start(() => syncRoadDock(scene, refresh),id=>{savedRoadId=id;});
  openRoadDock(scene, refresh,()=>{
    const id=savedRoadId;
    savedRoadId=null;
    return id;
  },restoreWorkspaceFocus);
}

async function centerAtlasOn(scene, roadId, checkpointId=null,
  {atlasOverride=null,pointsOverride=null,zoomIntoRoad=false}={}) {
  const view=globalThis.canvas;
  if (!view?.ready || view.scene?.id !== scene.id)
    throw Error("Open this Scene on the map first.");
  const atlas=atlasOverride??readAtlas(scene);
  const nodes=new Map((atlas.nodes??[]).map(item=>[item.id,item]));
  let points=pointsOverride??[];
  if (pointsOverride===null) {
    if (checkpointId) {
      const checkpoint=atlas.checkpoints?.find(c=>c.id===checkpointId);
      const node=nodes.get(checkpoint?.nodeId);
      if (node) points=[node];
    } else {
      for (const segment of (atlas.segments??[]).filter(item=>item.roadId===roadId)) {
        for (const point of [nodes.get(segment.from),...segment.via,nodes.get(segment.to)])
          if (point) points.push(point);
      }
    }
  }
  if (!points.length) throw Error("This map location no longer exists.");
  const target=roadFocusCamera(view,atlas,points,{zoomIntoRoad});
  const currentZoom=view.stage?.scale?.x??1;
  // The modeless Atlas Workspace owns canvas focus; the native Scene
  // Configuration window is no longer used for Atlas authoring.
  roadCanvas.focusOn(scene,checkpointId?"checkpoint":roadId?"road":"draft",
    checkpointId??roadId);
  await view.animatePan({...target,
    scale:checkpointId?Math.max(2.2,currentZoom):target.scale,duration:450});
}

function ensureIdle(scene) {
  if (roadCanvas.getDraft(scene)) {
    throw new Error("Save or cancel your current road edits first.");
  }
}


/** B4b: explicit confirmation of the same saved v2 Region, never a Road write. */
async function previewAndRegenerateTerrainV2(scene,entry,{committedRoadRevision=null}={}){
  const checkReview=()=>{
    if(committedRoadRevision===null)return ensureIdle(scene);
    const draft=roadCanvas.getDraft(scene);
    if(readAtlas(scene).revision!==committedRoadRevision||draft&&!(["points","checkpoint-relocate"].includes(draft.mode)&&draft.saving))
      throw Error("Road changed since Terrain review.");
  };
  checkReview();
  const plan=planSceneExistingGeneratedTerrain(scene,entry.id);
  const content=document.createElement("div");
  for(const message of [
    "Regenerate "+entry.name+"?",
    ...terrainListSummary(plan.generatedRegion,readAtlas(scene),terrainSceneMeasurementGrid(scene),
      game.settings,game.system?.id),
    plan.shapes.length+" native shape(s). Review the highlighted preview.",
    "Only this Region's shapes and Atlas generation evidence will change. Name, colour, Levels, visibility and Behaviors are preserved."
  ]){
    const line=document.createElement("p");line.textContent=message;content.append(line);
  }
  const owner=Symbol("Terrain regeneration");
  roadCanvas.showRegionPreview(scene,plan,{color:entry.color,owner,committedRoadRevision});
  try{
    const approved=await foundry.applications.api.DialogV2.confirm({classes:["atlas-cartography"],
      window:{title:"Regenerate Terrain"},content,
      position:{left:Math.max(24,(globalThis.window?.innerWidth??1200)-490),top:90,width:450},
      yes:{label:"Regenerate Terrain"},no:{label:"Cancel"},rejectClose:false,modal:false});
    if(!approved)return null;
    checkReview();
    if(!roadCanvas.isRegionPreviewActive(scene,plan))
      throw Error("Terrain preview changed; nothing was saved.");
    const result=await saveGeneratedNativeRegion(scene,plan,{regenerate:true});
    roadCanvas.refresh();return result;
  }finally{roadCanvas.clearRegionPreview(owner);}
}

function stagedTerrainSaveBlock(scene){
  // A Road revision change cannot invalidate an approved or recoverable
  // Journey. Do not update its recorded revision or recalculate it.
  return navigation.travelSession||navigation.recoverableJourney||navigation.journalStarting||
    navigation.recoveryRecord||navigation.pendingTransfer||navigation.suspendedNativeSession||
    stagedJunctionJourneyBlocked(scene)?
    "Finish or resolve the active Journey or recovery before adding road nodes.":"";
}
async function previewAndSaveRegion(scene, settings, { regenerate = false } = {}) {
  ensureIdle(scene);
  const checkStagedJourney=()=>{
    if(settings.terrainV2Draft?.pendingNodes?.length){
      const blocked=stagedTerrainSaveBlock(scene);
      if(blocked)throw Error(blocked);
    }
  };
  checkStagedJourney();
  const plan = planSceneGeneratedRegion(scene, settings);
  const summary = document.createElement("div");
  const customCosts = settings.movementCosts ?? null;
  const nativeOptIn = !regenerate && (customCosts !== null
    ? Object.values(customCosts).some(cost=>cost!==1)
    : plan.kind==="corridor" && !!settings.applyNativeCost);
  const selectedPreset = !regenerate && settings.presetId ? readPreset(settings.presetId) : null;
  const perMode = customCosts !== null || selectedPreset?.movementCosts !== null;
  const action = nativeOptIn && !perMode
    ? availableMovementActions().find(a => a.id === settings.movementAction) : null;
  if(!regenerate&&customCosts!==null&&!selectedPreset)
    throw Error("Choose a Road type before creating Terrain.");
  if(nativeOptIn&&!selectedPreset)throw Error("Choose a Road type before creating Terrain.");
  if(nativeOptIn&&!perMode&&!action)
    throw Error("Choose a supported native movement action.");
  const preflight=nativeOptIn
    ?previewNativeMovementCost(selectedPreset.id,perMode?null:settings.movementAction,
      globalThis.CONFIG,customCosts)
    :null;
  if(preflight&&!preflight.ok)throw Error(preflight.message);
  const multiplier=nativeOptIn&&!perMode?selectedPreset.movementCostMultiplier:null;
  const expectedCosts=nativeOptIn&&perMode?
    {...(customCosts??selectedPreset.movementCosts)}:null;
  // v1 creation keeps its existing direct Save. B4a adds an explicit review
  // for new Terrain kinds before invoking the same native creation guard.
  if(!regenerate){
    if(plan.generatedRegion.schemaVersion===2){
      const content=document.createElement("div");
      for(const message of [
        "Create native Terrain “"+String(settings.terrainName??plan.name).trim()+"”?",
        ...terrainListSummary(plan.generatedRegion,plan.stagedJunctions?.previewAtlas??readAtlas(scene),
          terrainSceneMeasurementGrid(scene),game.settings,game.system?.id),
        ...(selectedPreset?["Road type: "+selectedPreset.name+" · Native Region colour: "+selectedPreset.color]:[]),
        ...(nativeOptIn?["Native movement cost: "+(expectedCosts?
          Object.entries(expectedCosts).map(([id,cost])=>id+" ×"+cost.toFixed(2)).join(", "):
          settings.movementAction+" ×"+multiplier)]:["All movement costs are neutral; no native cost Behavior is added."]),
        ...(plan.alternatives?["Alternate paths exist; Atlas selected the shortest connected path."]:[]),
        ...(plan.clipped?["Linear is clipped at the end of the Road. Review the preview."]:[]),
        "Overlapping Terrain can combine native movement costs; Atlas routing priority does not override them.",
        ...(plan.terrainV2Draft?.pendingNodes?.length?[
          (plan.terrainV2Draft.pendingNodes.length===1?"One road node will":""+plan.terrainV2Draft.pendingNodes.length+" road nodes will")+
          " be added before the Region is created. The road shape and path length, Map Markers and approved Journeys are unchanged.",
          "If native Region creation fails after the road nodes are saved, those nodes remain available for retry."
        ]:["Only one native Region is created. No Roads, nodes or Journeys are changed."])
      ]){
        const line=document.createElement("p");line.textContent=message;content.append(line);
      }
      const approved=await foundry.applications.api.DialogV2.confirm({classes:["atlas-cartography"],
        window:{title:"Create Terrain"},content,yes:{label:"Create Terrain"},
        no:{label:"Keep editing"},modal:true,rejectClose:false});
      if(!approved)return null;
      ensureIdle(scene);checkStagedJourney();
    }
    const result=await saveGeneratedNativeRegion(scene,plan,{
      presetId:settings.presetId??null,applyNativeCost:nativeOptIn,
      movementAction:nativeOptIn&&!perMode?settings.movementAction:null,
      expectedMultiplier:multiplier,expectedCosts,costSnapshot:customCosts,
      expectedColor:selectedPreset?.color,regionName:settings.terrainName??plan.name,
      onNodesCommitted:settings.onNodesCommitted
    });
    ui.notifications.info("Terrain created: "+String(settings.terrainName??plan.name).trim());
    return result;
  }
  for (const message of [
    plan.name,
    plan.kind === "checkpoint"
      ? "Terrain around this Map Marker will be created as a native Foundry Region."
      : "Terrain along this Road will be created as a native Foundry Region.",
    ...(plan.routeSelection?.alternatives ? [
      "This named road has multiple paths between these Map Markers. Atlas selected the shortest stored road path (" +
      plan.routeSelection.segmentIds.length + " section(s)). Review the highlighted preview. Cancel if this is not the path you intended."
    ] : []),
    (plan.kind==="checkpoint"?"Radius: ":"Reach each side: ") +
      plan.generatedRegion.widthCells + " grid cells (" +
      Math.round(plan.radius * 100) / 100 + " px). " +
      plan.shapes.length + " native shape(s).",
    regenerate
      ? "Regenerate only if its native geometry was not manually edited. Existing name, Levels, Behaviors, visibility and travel preset are preserved."
      : nativeOptIn
        ? "Create ONE native Foundry Region with ONE Modify Movement Cost Behavior using the edited values below. Existing Regions are unchanged."
        : "Create ONE native Foundry Region without a Modify Movement Cost Behavior because all actions are ×1.00. Existing Regions are unchanged.",
    ...(selectedPreset ? ["Road type: " + selectedPreset.name + " (" +
      presetCostSummary(selectedPreset) + "). Native Region color: " + selectedPreset.color + "."] : []),
    ...(nativeOptIn ? [perMode
      ? "Native movement costs: " +
        Object.entries(expectedCosts).map(([id,cost])=>id+" ×"+cost.toFixed(2)).join(", ") +
        ". One Behavior will contain all shown supported actions."
      : "Native movement action: " +
        (game.i18n.localize(action.label) || action.label) + " (" + action.id + "). " +
        "Foundry validates the value for this system before saving."] : []),
    "Overlapping native Terrain cost Behaviors combine according to the active system; Atlas routing priority does not override native behavior.",
    "The tinted map overlay is a preview only. Terrain geometry will be saved only after confirmation."
  ]) {
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    summary.appendChild(paragraph);
  }
  roadCanvas.showRegionPreview(scene, plan);
  try {
    const approved = await foundry.applications.api.DialogV2.confirm({classes:["atlas-cartography"],
      window: { title: regenerate ? "Regenerate Terrain" : "Create Terrain" },
      // Keep the authoritative transient Scene preview visible beside the review.
      position: { left: Math.max(24,(globalThis.window?.innerWidth??1200)-490),
        top:90,width:450 },
      content: summary,
      yes: { label: regenerate ? "Regenerate Terrain" : "Create Terrain" },
      rejectClose: false, modal: false
    });
    if (!approved) return;
    if (!roadCanvas.isRegionPreviewActive(scene, plan)) {
      throw new Error("The Scene or Atlas editor changed while the Region preview was open. Nothing was created.");
    }
    const result = await saveGeneratedNativeRegion(scene, plan, {
      regenerate, presetId: regenerate ? null : (settings.presetId ?? null),
      applyNativeCost: nativeOptIn,
      movementAction: nativeOptIn && !perMode ? settings.movementAction : null,
      expectedMultiplier: multiplier, expectedCosts, costSnapshot:customCosts,
      expectedColor: regenerate ? undefined : selectedPreset?.color
    });
    ui.notifications.info(result.created
      ? nativeOptIn
        ? "Atlas created Terrain with the reviewed native movement-cost Behavior."
        : "Atlas created Terrain without a cost Behavior (all costs ×1.00)."
      : "Atlas regenerated the Region geometry; native Behaviors were preserved.");
    return result;
  } finally {
    roadCanvas.clearRegionPreview();
  }
}


/** Native DialogV2 picker shared by road defaults and generated Region overrides. */
async function promptTravelPreset(title, currentId, save) {
  const chooser=createTravelPresetSelect({selectedId:currentId,includeCosts:true});
  const container = document.createElement("div");
  const hint = document.createElement("p");
  hint.textContent = "References a world Atlas preset. Native Behaviors are never changed by assignment; apply them separately.";
  container.append(hint, chooser);
  return guardedSettingsInput({classes:["atlas-cartography"],
    window: { title }, content: container,
    ok: { label: "Save Travel Preset" }, rejectClose: false, modal: true
  },async input=>{
    const presetId = String(input.atlasTravelPresetId ?? "");
    if (presetId && !readWorldTravelPresets().presets.some(p => p.id === presetId))
      throw Error("The selected travel preset was removed; reopen the picker.");
    await save(presetId||null);
    return presetId||null;
  },{cancelValue:undefined});
}

function actions() {
  const DialogV2 = foundry.applications.api.DialogV2;
  return {
    territoryBatchState:scene=>{
      const batch=territoryBatchFor(scene);
      if(!batch)return null;
      return {count:batch.drafts.size,total:batch.targetIds.length,
        targets:batch.targetIds.map(id=>({id,
          name:scene.regions?.get?.(id)?.name??"Unknown Region",
          staged:batch.drafts.has(id)}))};
    },
    async startTerritoryBatch(scene,refresh){
      ensureIdle(scene);
      if(readPendingTerritoryCellTransfer(scene))
        throw Error("Resolve the interrupted native transfer before starting a batch.");
      if(territoryBatchFor(scene))
        throw Error("Discard the current Territory batch before selecting new destinations.");
      if(navigation.travelSession||territoryCanvas.session||manualFog.paletteOpen||manualFog.brush)
        throw Error("Finish the Journey and other canvas editors before starting a batch.");
      if(!game.user?.isGM||!scene.canUserModify?.(game.user,"update")||
          !globalThis.canvas?.ready||globalThis.canvas.scene?.id!==scene.id)
        throw Error("Open this Scene as an authorized GM to select batch destinations.");
      const eligible=listSceneGeography(scene).filter(entry=>{
        const region=scene.regions.get(entry.id),shapes=Array.from(region?.shapes??[]);
        return entry.linked&&!entry.invalid&&territoryTier(entry)!=="unclassified"&&
          region?.canUserModify?.(game.user,"update")&&shapes.length===1&&
          shapes[0]?.type==="grid"&&
          region.getFlag?.(MODULE_ID,"generatedRegion")==null;
      }).sort((a,b)=>compareAtlasLabels(a.name,b.name));
      if(eligible.length<2)
        throw Error("This Scene needs at least two editable native Hex/Grid Territories.");
      const content=document.createElement("div");
      for(const line of [
        "Choose two to four destination Territories BEFORE painting. You can add " +
          "unclaimed cells, erase cells, or take cells from an unselected peer Territory.",
        "Atlas opens the first destination. Choosing another destination from the " +
          "Paint selector saves the current draft locally and switches instantly. " +
          "Stage advances if another destination is unfinished, or opens one final " +
          "review and approval when all selected destinations are staged.",
        "If only one Region needs editing (for example, Millstone receives a " +
          "cell from Dirwest), use its ordinary Paint Territory → Preview & Save instead.",
        "All batch destinations must belong to the same geographic tier. " +
        "Direct exchanges between selected destinations are not yet supported."
      ]){const p=document.createElement("p");p.textContent=line;content.appendChild(p);}
      const options=[];
      const choices=document.createElement("div");
      choices.style.cssText="max-height:50vh;overflow-y:auto;padding:.25rem;";
      for(const [index,entry] of eligible.entries()){
        const row=document.createElement("label");
        row.style.cssText="display:flex;align-items:center;gap:.5rem;margin:.35rem 0";
        const box=document.createElement("input");box.type="checkbox";
        box.name=`batchTarget${index}`;box.value="yes";
        box.setAttribute("aria-label",`Include ${entry.name} as a batch destination`);
        row.append(box,document.createTextNode?.(`${entry.name} (${territoryTier(entry)})`)??
          Object.assign(document.createElement("span"),
            {textContent:`${entry.name} (${territoryTier(entry)})`}));
        choices.appendChild(row);options.push({id:entry.id,tier:territoryTier(entry),
          name:box.name});
      }
      content.appendChild(choices);
      const result=await DialogV2.input({classes:["atlas-cartography"],window:{title:"Select Hex/Grid Batch Destinations"},
        content,ok:{label:"Start Painting Selected Territories"},rejectClose:false,modal:true});
      if(!result)return;
      const chosen=options.filter(option=>result[option.name]===true||
        result[option.name]==="yes"||result[option.name]==="on");
      if(chosen.length<2||chosen.length>4)
        throw Error("Select between two and four receiving Territories to start the batch.");
      if(new Set(chosen.map(option=>option.tier)).size!==1)
        throw Error("Batch destinations must be on the same geographic tier.");
      const targetIds=chosen.map(option=>option.id);
      territoryBatchSelections.set(scene.id,{targetIds,drafts:new Map()});
      refresh();
      await this.editTerritoryBoundary(scene,targetIds[0],refresh);
    },
    discardTerritoryBatch(scene,refresh){
      if(territoryCanvas.session)throw Error("Close Paint Territory before discarding the batch.");
      territoryBatchSelections.delete(scene.id);refresh();
      ui.notifications.info("Staged Hex/Grid batch discarded; native Regions unchanged.");
    },
    async commitTerritoryBatch(scene,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||manualFog.paletteOpen||manualFog.brush)
        throw Error("Finish the Journey and canvas editors before transferring a batch.");
      const batch=territoryBatchFor(scene);
      if(!batch||batch.targetIds.some(id=>!batch.drafts.has(id)))
        throw Error("Stage each selected destination before reviewing the batch.");
      const queued=batch.drafts;
      const plan=planMultiDestinationTerritoryCellTransfer(scene,
        batch.targetIds.map(regionId=>({regionId,draft:queued.get(regionId)})));
      const dialog=document.createElement("div");
      for(const line of [
        `Apply one guarded Hex/Grid batch to ${plan.destinations.length} destinations? `+
          `${plan.movedCells} peer-owned cells transferred; `+
          `${plan.unclaimedAddedCells} unclaimed cells added; `+
          `${plan.removedCells} cells erased.`,
        "Source owners: "+(plan.sources.length?plan.sources.map(s=>
          `${s.name}: −${s.movedCells}, ${s.remainingCells} retained`).join("; "):
          "None; no other Region needs to surrender cells."),
        "Destinations: "+plan.destinations.map(d=>`${d.name}: +${d.addedCells}, `+
          `−${d.removedCells}, ${d.finalCells} final cells`).join("; "),
        "Atlas will persist one recovery ledger before touching any native Region, " +
          (plan.sources.length?"trim source ownership first, ":
            "leave other Regions' ownership unchanged, ")+
          "verify all native geometry after writing, " +
          "and require explicit Resume/Roll Back if interrupted.",
        "Region IDs, Behaviors, colors, Levels, Journey/World time and other " +
          "native state remain unchanged. Destination-to-destination swaps are not supported.",
        ...(plan.convertedBackupAffected?["A previous polygon-conversion Restore may " +
          "be invalid after this transfer. Completed transfers have no one-click Undo."]:[])
      ]){const p=document.createElement("p");p.textContent=line;dialog.appendChild(p);}
      const accepted=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Apply Hex/Grid Batch?"},
        content:dialog,yes:{label:"Apply Native Batch Edits"},rejectClose:false,modal:true});
      if(!accepted)return false;
      const panel=document.createElement("section");
      panel.className="atlas-territory-transfer-progress";
      panel.style.cssText="position:fixed;top:90px;left:24px;z-index:10001;"+
        "width:360px;max-width:calc(100vw - 48px);padding:1rem;"+
        "background:#111019;color:#f4e8d7;border:1px solid #caad83;border-radius:8px";
      panel.setAttribute("role","status");panel.setAttribute("aria-live","polite");
      const label=document.createElement("p");label.textContent="Preparing guarded batch…";
      const bar=document.createElement("progress");bar.max=plan.records.length+3;
      bar.value=0;bar.style.cssText="display:block;width:100%;height:1.2rem";
      panel.append(label,bar);document.body.appendChild(panel);
      try{
        if(globalThis.requestAnimationFrame)
          await new Promise(resolve=>requestAnimationFrame(resolve));
        await commitMultiDestinationTerritoryCellTransfer(scene,plan,{onProgress:progress=>{
          bar.max=progress.total;bar.value=progress.step;label.textContent=progress.message;
        }});
        territoryBatchSelections.delete(scene.id);
        refresh();ui.notifications.info(`Batch saved across ${plan.destinations.length} `+
          `Hex/Grid Territories (${plan.movedCells} transferred, `+
          `${plan.unclaimedAddedCells} unclaimed added, ${plan.removedCells} erased).`);
        return true;
      }finally{panel.remove();}
    },
    begin(scene, refresh) {
      ensureIdle(scene);
      // Map-first authoring: all Road configuration follows persisted graph Save.
      beginRoadDock(scene, refresh, (onChange,onCreated) =>
        roadCanvas.start(scene,onChange,null,onCreated));
    },
    draft: scene => roadCanvas.getDraft(scene),
    stagedTerrainSaveBlock,
    // Read-only geometry planner is shared with the explicit Save Terrain path.
    planTerrain:(scene,settings)=>planSceneGeneratedRegion(scene,settings),
    showTerrainPreview:(scene,plan,color,owner)=>
      roadCanvas.showRegionPreview(scene,plan,{color,owner}),
    clearTerrainPreview:owner=>roadCanvas.clearRegionPreview(owner),
    isTerrainPreviewActive:(scene,plan)=>roadCanvas.isRegionPreviewActive(scene,plan),
    async saveEditedTerrain(scene,regionId,settings,expected,refresh){
      ensureIdle(scene);
      const result=await saveEditedGeneratedTerrain(scene,regionId,settings,expected);
      // The owning Terrain window releases only its own overlay on close.
      // A stale save callback cannot clear a newer window's preview.
      roadCanvas.refresh();
      refresh?.();
      ui.notifications.info("Terrain saved: "+result.name);
       return result;
    },
    editGeneratedTerrain(scene,entry,refresh){
      ensureIdle(scene);
      const snapshot=captureGeneratedTerrainEdit(scene,entry.id);
       return openAtlasRegionGenerator(scene,snapshot.metadata.roadId,
        actions(),refresh,null,snapshot);
    },
    async generateRegion(scene, settings, refresh) {
      const result=await previewAndSaveRegion(scene, settings);
      refresh();
      return result;
    },
    async assignRoadTravelPreset(scene, road, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      if (!atlas.roads?.some(r => r.id === road.id)) {
        throw new Error("This named road no longer exists.");
      }
      return promptTravelPreset("Default travel preset — " + road.name,
        atlas.roads.find(r => r.id === road.id).travelPresetId ?? null,async presetId=>{
          await saveRoadTravelPreset(scene,{roadId:road.id,presetId,expectedRevision:atlas.revision});
          roadCanvas.refresh();refresh();
          ui.notifications.info("Atlas named-road default travel preset saved.");
        });
    },
    async editJournal(scene,kind,id,refresh) {
      ensureIdle(scene);
      const links=readAtlasJournalLinks(scene);
      const content=document.createElement("div");
      content.appendChild(journalLinkFields(links,kind,id));
      const dropField=event=>event.target?.closest?.('input[name="atlasJournalUuid"]');
      const onDrag=event=>{if(dropField(event))event.preventDefault();};
      const onDrop=event=>{
        const field=dropField(event);
        if(!field)return;
        event.preventDefault();
        try {
          const data=JSON.parse(event.dataTransfer?.getData("text/plain")??"");
          if (!["JournalEntry","JournalEntryPage"].includes(data.type) ||
              !validJournalUuid(data.uuid))throw Error("Drop a Journal or Page.");
          field.value=data.uuid;
          field.dispatchEvent(new Event("input",{bubbles:true}));
        } catch(error){ui.notifications.warn(error.message||String(error));}
      };
      document.addEventListener("dragover",onDrag,true);
      document.addEventListener("drop",onDrop,true);
      try {
        await guardedSettingsInput({classes:["atlas-cartography"],
          window:{title:"Link journal"},content,
          ok:{label:"Save link"},rejectClose:false,modal:false
        },async result=>{
          const uuid=journalUuidFromForm(result.atlasJournalUuid);
          if(uuid&&!validJournalUuid(uuid))throw Error("Use a Journal or Page UUID.");
          await saveAtlasJournalLink(scene,{kind,id,uuid:uuid||null,expected:links});
          roadCanvas.refresh();
          refresh();
        });
      } finally {
        document.removeEventListener("dragover",onDrag,true);
        document.removeEventListener("drop",onDrop,true);
      }
    },
    async editRoadAppearance(scene, road, refresh, {creating=false}={}) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      let actual = atlas.roads?.find(item => item.id === road.id);
      if (!actual) throw new Error("The named road no longer exists.");
      if(!game.user?.isGM||!scene?.canUserModify?.(game.user,"update"))
        throw Error("Only a GM with Scene update permission may edit Roads.");
      const roadDialogToken=`${scene.id}-${actual.id}`;
      const existing=focusOpenRoadSettingsWindow(roadDialogToken);
      if(existing)return existing;
      const content = document.createElement("div");
      content.className="atlas-road-settings-content atlas-record-editor";
      // Keep Road Settings inside the native ApplicationV2 form.
      const mode = roadAppearanceMode(actual, readWorldTravelPresets().presets);
      const name = document.createElement("input");
      name.type = "text"; name.name = "atlasRoadName"; name.maxLength = 120;
      name.autofocus = true;
      name.required = true; name.value = actual.name; name.defaultValue = actual.name;
      name.setAttribute("aria-label","Road name");
      const nameRow=createSettingsFieldRow("Name",name);
      nameRow.className+=" atlas-road-name-field";
      const visibility = document.createElement("input");
      visibility.type = "checkbox"; visibility.name = "atlasRoadVisible";
      visibility.value = "true"; visibility.checked = actual.playerVisible === true;
      visibility.defaultChecked = visibility.checked;
      const visibilityRow=createSettingsFieldRow("Show to players",visibility);
      visibilityRow.firstElementChild.title="Only this road. Map Marker discovery is separate.";
      const baseline = resolveRoadAppearance(actual, readWorldRoadAppearance(), mode,readWorldTravelPresets().presets);
      let journalLinks = readAtlasJournalLinks(scene);
      const journalControls = journalLinkFields(journalLinks,"road",road.id);
      // Use the same roving-focus tab behavior as the World preset editors.
      // Panels remain mounted so tab navigation cannot discard Road drafts.
      const roadTabs=createSettingsCategoryTabs({
        id:"atlas-road-settings-"+roadDialogToken,
        modes:[["general","Details"],["style","Appearance"],
          ["checkpoints","Map Markers"],["regions","Terrain"]],
        active:"general"
      });
      const tabs=roadTabs.nav;
      tabs.className="atlas-road-settings-tabs";
      tabs.setAttribute("aria-label","Road settings sections");
      const panels={general:document.createElement("div"),
        style:document.createElement("div"),
        checkpoints:document.createElement("div"),regions:document.createElement("div")};
      panels.general.setAttribute("data-atlas-static-sections","");
      for (const [index,key] of ["general","style","checkpoints","regions"].entries()) {
        tabs.children[index].dataset.atlasRoadTab=key;
        panels[key].dataset.atlasRoadPanel=key;
        roadTabs.addPanel(key,panels[key]);
      }
      const initialTypeKnown=!actual.travelPresetId||
        readWorldTravelPresets().presets.some(p=>p.id===actual.travelPresetId);
      const roadTypePicker=createRoadTypePicker(readWorldTravelPresets().presets,actual.travelPresetId);
      const presetSelect=roadTypePicker.select;
      const movementCosts=createRoadMovementCosts({
        initialOverrides:actual.movementCostOverrides??{}
      });
      let shownCosts;
      const terrainSwatch=document.createElement("span");terrainSwatch.className="atlas-road-type-swatch";
      terrainSwatch.setAttribute("aria-hidden","true");
      const conditionSwatch=terrainSwatch.cloneNode(true);
      roadTypePicker.tierRow.append(terrainSwatch);
      roadTypePicker.conditionRow.append(conditionSwatch);
      const {output:distanceOutput,hint:distanceHint,refresh:refreshRoadDistance}=
        createRoadMeasuredDistanceRow({scene,roadId:road.id,
          atlasProvider:()=>readAtlas(scene)});
      const roadTools=document.createElement("div");
      roadTools.dataset.atlasRoadActions="";
      roadTools.style.cssText="position:sticky;bottom:0;display:flex;justify-content:flex-end;gap:.4rem;align-items:center;padding:.5rem 0;background:#100f17;z-index:2;";
      const locateRoad=createSettingsIconButton({icon:"location-dot",label:"Locate "+actual.name});
      locateRoad.dataset.atlasRoadTool="locate";
      const visibleIcon=createSettingsIconButton({icon:visibility.checked?"eye":"eye-slash",
        label:(visibility.checked?"Hide ":"Show ")+actual.name+" from players"});
      visibleIcon.dataset.atlasRoadVisibility="";
      const headerIcons=createRecordHeaderIcons();
      const syncVisible=()=>{
        headerIcons.setVisibility(visibility.checked,visibility.checked?
          "Visible to players":"Hidden from players",
          game.user?.isGM?()=>visibleIcon.click():null);
        const shown=visibility.checked;
        visibleIcon.title=(shown?"Hide ":"Show ")+actual.name+" from players";
        visibleIcon.setAttribute("aria-label",visibleIcon.title);
        visibleIcon.setAttribute("aria-pressed",String(shown));
        visibleIcon.querySelector("i").className="fa-solid fa-"+(shown?"eye":"eye-slash");
      };
      visibleIcon.addEventListener("click",async()=>{
        if(visibleIcon.disabled)return;
        visibleIcon.disabled=true;
        try{
          const show=!visibility.checked;
          if(!await confirmAtlasVisibilityChange({kind:"road",name:name.value,
            show,staged:true}))return;
          visibility.checked=show;
          visibility.defaultChecked=show;
          syncVisible();
          visibility.dispatchEvent(new Event("change",{bubbles:true}));
        }catch(error){ui.notifications.error(error.message??String(error));}
        finally{visibleIcon.disabled=false;}
      });
      visibilityRow.hidden=true;
      roadTools.append(visibleIcon);
      const namedAction=(button,label)=>{
        button.className="atlas-road-text-action";
        button.style.color="";
        const text=document.createElement("span");text.textContent=label;
        button.appendChild(text);
        return button;
      };
      namedAction(locateRoad,"Locate");
      for (const [title,kind,icon] of [["Edit geometry","edit","pen-to-square"],
        ["Add connection","connection","link"]]) {
        const btn=createSettingsIconButton({icon,label:title});
        btn.dataset.atlasRoadTool=kind;
        roadTools.appendChild(btn);
      }
      const editRoadType=createRecordMenuItem({icon:"sliders",
        label:"Edit Road type…",title:"Choose a Road type first",disabled:true});
      editRoadType.hidden=!game.user?.isGM;
      const resetLookMenu=createRecordMenuItem({icon:"rotate-left",
        label:"Reset look to default",title:"This Road has no custom look",disabled:true});
      resetLookMenu.hidden=!game.user?.isGM;
      const removeRoad=createRecordMenuItem({icon:"trash",label:"Delete Road…",danger:true});
      removeRoad.dataset.atlasRoadTool="delete";
      const {element:roadMenu,menu}=createSettingsRecordMenu("More Road actions");
      if(game.user?.isGM)menu.append(editRoadType,resetLookMenu);
      menu.append(removeRoad);
      const identityCard=document.createElement("fieldset");identityCard.className="atlas-road-detail-card";
      const identityLegend=document.createElement("legend");identityLegend.textContent="Road identity";
      const typeChoice=document.createElement("div");
      typeChoice.className="atlas-road-type-picker";
      typeChoice.append(roadTypePicker.taxonomyRow);
      const unknownTypeNotice=document.createElement("p");
      unknownTypeNotice.className="atlas-road-unknown-type";
      unknownTypeNotice.textContent="Unknown Road type — Choose a Road type before saving.";
      unknownTypeNotice.hidden=initialTypeKnown;
      identityCard.append(identityLegend,nameRow,roadTypePicker.categoryRow,
        roadTypePicker.environmentRow,unknownTypeNotice,visibilityRow);
      journalControls.classList.add("atlas-road-detail-card");
      movementCosts.section.insertBefore(typeChoice,movementCosts.section.children[1]);
      panels.general.append(identityCard,movementCosts.section,journalControls);
      const inherited=resolveRoadAppearance({...actual,appearance:null},readWorldRoadAppearance(),mode,readWorldTravelPresets().presets);
      let appearanceForm=roadAppearanceForm(baseline,{previewFirst:true,roadName:actual.name,inherited});
      let appearanceEdited=false;
      panels.style.append(appearanceForm);
      const addCheckpoint=createSettingsAddButton("Add Map Marker");
      addCheckpoint.dataset.atlasRoadTool="newCheckpoint";
       const checkpointSection=document.createElement("fieldset");
      checkpointSection.className="atlas-road-linked-section";
      const checkpointLegend=document.createElement("legend");
      checkpointLegend.className="atlas-road-linked-heading";
      const checkpointTitle=document.createElement("strong");
      checkpointLegend.append(checkpointTitle,addCheckpoint);
      const checkpointList=document.createElement("div");
      checkpointList.dataset.atlasRoadCheckpointList="";
      checkpointList.setAttribute("aria-live","polite");
      checkpointSection.append(checkpointLegend,checkpointList);
      panels.checkpoints.appendChild(checkpointSection);
      const addRegion=createSettingsAddButton("Add terrain");
      addRegion.dataset.atlasRoadTool="generateRegion";
       const priorityHelp=document.createElement("p");
      priorityHelp.textContent="Drag or use the arrows to set routing priority (top wins on overlap).";
      priorityHelp.className="atlas-road-linked-hint";
      const regionSection=document.createElement("fieldset");
      regionSection.className="atlas-road-linked-section";
      const regionLegend=document.createElement("legend");
      regionLegend.className="atlas-road-linked-heading";
      const regionTitle=document.createElement("strong");
      regionLegend.append(regionTitle,addRegion);
      const regionList=document.createElement("div");
      regionList.dataset.atlasRoadRegionList="";
      regionList.setAttribute("aria-live","polite");
      regionSection.append(regionLegend,priorityHelp,regionList);
      panels.regions.appendChild(regionSection);
      const regionLocator=new TerritoryLocateHighlight();
      // Track the user's actual dropdown change before DialogV2 serializes or
      // removes its content. FormData alone has proven unreliable for this field.
      const stagedRoadPreset=createRoadPresetStage(actual.travelPresetId,roadDialogToken);
      // Rebuild only the two lists. Tabs, unsaved form fields and scroll
      // positions remain untouched during live Scene/Region updates.
      const populateRelatedLists = (checkpointTarget, regionTarget) => {
        const active=document.activeElement;
        const focusKey=checkpointTarget.contains(active)||regionTarget.contains(active)?active?.dataset?.atlasRelatedFocus:null;
        const currentAtlas=readAtlas(scene);
        const checkpoints=roadCheckpointsAlphabetical(currentAtlas.checkpoints,road.id);
        checkpointTitle.textContent="Map Markers ("+checkpoints.length+")";
        checkpointTarget.replaceChildren();
        if(!checkpoints.length){
          const empty=document.createElement("p");
          empty.textContent="No Map Markers yet. Use + to add one.";
          checkpointTarget.appendChild(empty);
        }
        for (const checkpoint of checkpoints) {
          const row=document.createElement("div");
          row.className="atlas-road-linked-row";
          const name=document.createElement("span");name.textContent=checkpoint.name;
          name.className="atlas-road-linked-name";
          const controls=document.createElement("div");
          controls.className="atlas-road-linked-actions";
          const locate=createSettingsIconButton({icon:"location-dot",
            label:"Locate "+checkpoint.name});
          locate.dataset.atlasCheckpointLocate=checkpoint.id;
          const btn=createSettingsIconButton({icon:"gear",label:"Map Marker settings"});
          btn.dataset.atlasCheckpointEdit=checkpoint.id;
          const remove=createSettingsIconButton({icon:"trash",label:"Delete Map Marker "+checkpoint.name,danger:true});
          remove.dataset.atlasCheckpointDelete=checkpoint.id;
          const identity=document.createElement("div");identity.className="atlas-road-linked-identity";
          const type=document.createElement("small");
          type.textContent=CHECKPOINT_TYPES.find(([id])=>id===checkpointCategory(scene,checkpoint.id))?.[1]??"General / Unspecified";
          identity.append(name,type);
          for(const [kind,button] of [["locate",locate],["edit",btn],["delete",remove]])
            button.dataset.atlasRelatedFocus="marker:"+checkpoint.id+":"+kind;
          controls.append(locate,btn,remove);row.append(identity,controls);checkpointTarget.appendChild(row);
        }
        const regions=new Map();
        const managedOrder=listSceneOrderedGeneratedRegions(scene).filter(entry=>entry.metadata?.roadId===road.id);
        for (const entry of managedOrder) {
          if (entry.metadata?.roadId===road.id) regions.set(entry.id,entry.name);
        }
        for (const entry of scene.regions?.contents??[]) {
          if (entry.getFlag?.(MODULE_ID,"roadId")===road.id ||
              entry.name?.startsWith?.(road.name+" —"))
            if (!regions.has(entry.id)) regions.set(entry.id,entry.name);
        }
        regionTitle.textContent="Terrain ("+regions.size+")";
        regionTarget.replaceChildren();
        if(!regions.size){
          const empty=document.createElement("p");
          empty.textContent="No Terrain yet. Use + to add one.";
          regionTarget.appendChild(empty);
        }
        let otherHeadingAdded=false;
        for (const [id,regionName] of regions) {
          const row=document.createElement("div");
          row.className="atlas-road-linked-row";
          const label=document.createElement("span");label.textContent=regionName;
          label.className="atlas-road-linked-name";
          const managed=listGeneratedRegions(scene).find(entry=>entry.id===id);
          const selectedType=managed?.presetId?
            readWorldTravelPresets().presets.find(type=>type.id===managed.presetId):null;
          const identity=document.createElement("div");identity.className="atlas-road-linked-identity";
          const dotColor=nativeRegionColorHex(managed?.color)??selectedType?.color;
          if(dotColor){
            const dot=document.createElement("span");dot.className="atlas-road-terrain-dot";
            dot.style.backgroundColor=dotColor;
            dot.setAttribute("aria-hidden","true");identity.appendChild(dot);
          }
          const copy=document.createElement("span");copy.className="atlas-road-terrain-identity";
          copy.appendChild(label);
          const sub=document.createElement("small");
          sub.textContent=selectedType?.name??(managed?"Road type unavailable":"Native Region");
          copy.appendChild(sub);
          if(managed?.metadata?.schemaVersion===2){
            for(const line of terrainListSummary(managed.metadata,readAtlas(scene),
              terrainSceneMeasurementGrid(scene),game.settings,game.system?.id)){
              const detail=document.createElement("small");detail.textContent=line;copy.append(detail);
            }
            if(managed.outOfDate){
              const status=document.createElement("small");status.textContent="Out of date";copy.append(status);
            }
          }
          identity.appendChild(copy);
          const locate=createSettingsIconButton({icon:"location-dot",label:"Locate "+regionName});
          locate.dataset.atlasRegionLocate=id;
          const btn=createSettingsIconButton({icon:"gear",label:"Region settings (native Foundry)"});
          btn.dataset.atlasRegionEdit=id;
          locate.dataset.atlasRelatedFocus="region:"+id+":locate";btn.dataset.atlasRelatedFocus="region:"+id+":edit";
          const buttons=document.createElement("div");
          buttons.className="atlas-road-linked-actions";
          buttons.append(locate);
          if(managed?.metadata?.roadId===road.id){
            const edit=createSettingsIconButton({icon:"pencil",label:"Edit Terrain"});
            edit.dataset.atlasRegionTerrainEdit=id;
            edit.dataset.atlasRelatedFocus="region:"+id+":terrain-edit";
            edit.title="Edit Terrain";
            edit.disabled=!!managed.invalid;
            buttons.append(edit,btn);
            const regenerate=createSettingsIconButton({icon:"rotate",label:"Regenerate Region"});
            regenerate.dataset.atlasRegionRegenerate=id;
            regenerate.dataset.atlasRelatedFocus="region:"+id+":regenerate";
            regenerate.disabled=!!managed.modified||!!managed.invalid;
            regenerate.title=managed.modified?
              "Native Region geometry was edited; regeneration is blocked.":
              "Preview then confirm regeneration; preserves existing Region Behaviors and appearance.";
            buttons.appendChild(regenerate);
            const remove=createSettingsIconButton({icon:"trash",label:"Delete Region",danger:true});
            remove.dataset.atlasRegionDelete=id;
            remove.dataset.atlasRelatedFocus="region:"+id+":delete";
            remove.title="Delete this native Region after confirmation";
            buttons.appendChild(remove);
            const handle=document.createElement("span");
            handle.textContent="☰";handle.title="Drag to reorder routing priority (top wins)";
            handle.style.cssText="cursor:grab;padding:.3rem;user-select:none;";
            row.draggable=true;row.dataset.atlasRegionSortable=id;
            const index=managedOrder.findIndex(entry=>entry.id===id);
            handle.textContent=String(index+1);
            handle.setAttribute("aria-label","Routing priority "+(index+1));
            for(const [offset,icon,description] of [[-1,"chevron-up","Move up"],[1,"chevron-down","Move down"]]){
              const target=managedOrder[index+offset];
              const move=createSettingsIconButton({icon,label:description+" "+regionName+" in routing priority"});
              move.disabled=!target;
              move.dataset.atlasRelatedFocus="region:"+id+":"+offset;
              move.addEventListener("click",()=>{
                if(!target||move.disabled||roadDialog?.savePending||roadSaveBlocked||regionReorderPending)return;
                regionReorderPending=true;
                move.disabled=true;
                void moveSceneGeneratedRegion(scene,id,target.id)
                  .then(()=>populateRelatedLists(checkpointTarget,regionTarget))
                  .catch(error=>ui.notifications.error(error.message))
                  .finally(()=>{move.disabled=false;regionReorderPending=false;});
              });
              buttons.insertBefore(move,locate);
            }
            row.append(handle,identity,buttons);
          }else{
            if(!otherHeadingAdded){
              const other=document.createElement("h4");other.textContent="Other associated Regions";
              regionTarget.appendChild(other);otherHeadingAdded=true;
            }
            const note=document.createElement("small");
            note.textContent="Native or legacy association — not managed for this Road";
            const details=document.createElement("div");details.className="atlas-road-linked-identity";
            details.append(identity,note);row.append(details,buttons);
            buttons.appendChild(btn);
          }
          regionTarget.appendChild(row);
        }
        if(focusKey){
          const candidates=[...checkpointTarget.querySelectorAll("[data-atlas-related-focus]"),...regionTarget.querySelectorAll("[data-atlas-related-focus]")];
          const exact=candidates.find(button=>button.dataset.atlasRelatedFocus===focusKey&&!button.disabled);
          const record=focusKey.slice(0,focusKey.lastIndexOf(":")+1);
          (exact??candidates.find(button=>button.dataset.atlasRelatedFocus.startsWith(record)&&!button.disabled)??(focusKey.startsWith("marker:")?addCheckpoint:addRegion)).focus();
        }
      };
      populateRelatedLists(checkpointList,regionList);
      const scrollBody=document.createElement("div");
      scrollBody.className="atlas-road-settings-scroll";
      const heading=document.createElement("header");
      heading.className="atlas-road-settings-heading";
      const headingTitle=document.createElement("h3");headingTitle.className="atlas-record-name";
      headingTitle.textContent=actual.name;
      const explanation=document.createElement("p");

      const roadType=()=>readWorldTravelPresets().presets.find(p=>p.id===stagedRoadPreset.value);
      const defaultLook=()=>resolveRoadAppearance({...actual,appearance:null,travelPresetId:stagedRoadPreset.value},readWorldRoadAppearance(),roadType()?.mode??"land",readWorldTravelPresets().presets);
      const syncIdentity=()=>{
        headingTitle.textContent=name.value.trim()||"Unnamed Road";
        const selected=roadType();
        if(shownCosts!==selected?.id||!("initialized" in movementCosts.section.dataset)){
          shownCosts=selected?.id;movementCosts.section.dataset.initialized="";
          movementCosts.update(selected);
        }
        explanation.textContent=settingsRecordSubtitle(selected?.name??(stagedRoadPreset.value?"Unknown Road type":"Road"),refreshRoadDistance());
        const category=selected?.mode??"land";
        const categoryLabel=category[0].toUpperCase()+category.slice(1);
        const costs=selected?presetCostSummary(selected):"";
        editRoadType.disabled=!game.user?.isGM||!selected;
        editRoadType.title=selected?
          "Opens "+selected.name+" in Road Types. Costs and terrain colour apply to every Road that uses it.":
          "Choose a Road type first";
        terrainSwatch.hidden=!selected||roadTypePicker.tierRow.hidden;
        conditionSwatch.hidden=!selected||roadTypePicker.conditionRow.hidden;
        terrainSwatch.style.backgroundColor=selected?.color??"";
        conditionSwatch.style.backgroundColor=selected?.color??"";
        resetLookMenu.disabled=!game.user?.isGM||!actual.appearance;
        resetLookMenu.title=actual.appearance?
          "Stage the World default look for this Road; Save Road to commit.":
          "This Road has no custom look";
        const typeIdentity=selected?(selected.group&&selected.variant?
          (category==="land"?selected.group+" · "+selected.variant+" · Land":
            selected.variant+" · "+categoryLabel):
          selected.name+" · "+categoryLabel):
          (stagedRoadPreset.value?"Unknown Road type":"No Road type assigned (uses Land)");
        headerIcons.setConnections([{icon:{land:"route",water:"water",air:"plane"}[category],
          label:"Road type: "+typeIdentity+(costs?"\n"+costs:"")}]);
        const label=appearanceForm.querySelector("svg")?.children[2];
        if(label)label.textContent=headingTitle.textContent;
      };
      const setDefaultLook=()=>{
        const next=roadAppearanceForm(defaultLook(),{previewFirst:true,roadName:name.value});
        appearanceForm.replaceWith(next);appearanceForm=next;
        next.dispatchEvent(new Event("change",{bubbles:true}));
      };
      resetLookMenu.addEventListener("click",()=>{
        if(!game.user?.isGM||resetLookMenu.disabled)return;
        if(menu.matches(":popover-open"))menu.hidePopover();
        // Stage the same Road Appearance draft; only Save Road commits.
        setDefaultLook();
      });
      editRoadType.addEventListener("click",()=>{
        if(!game.user?.isGM||editRoadType.disabled)return;
        const type=roadType();
        if(!type)return;
        void this.openWorldPresetEditor("surfaces",type.mode,type.id)
          .catch(error=>ui.notifications.error(error.message??String(error)));
      });
      // The selected ID alone stages travel/terrain. Never change the look draft.
      presetSelect.addEventListener("change",()=>{
        unknownTypeNotice.hidden=!stagedRoadPreset.value||
          readWorldTravelPresets().presets.some(p=>p.id===stagedRoadPreset.value);
        syncIdentity();
      });
      panels.style.addEventListener("input",()=>{appearanceEdited=true;syncIdentity();});
      panels.style.addEventListener("change",()=>{appearanceEdited=true;syncIdentity();});
      distanceOutput.setAttribute("aria-label","Saved Road distance");
      distanceOutput.title=distanceHint.textContent;
      name.addEventListener("input",syncIdentity);
      presetSelect.addEventListener("change",syncIdentity);
      syncIdentity();
      const identity=document.createElement("div");identity.className="atlas-road-identity-text";
      const titleRow=document.createElement("div");titleRow.className="atlas-record-title-row";
      titleRow.append(headingTitle,headerIcons.element);
      identity.append(titleRow,explanation);
      const journalField=journalControls.querySelector('input[name="atlasJournalUuid"]');
      const updateJournal=()=>void headerIcons.setJournal(journalField.value);
      journalField.addEventListener("input",updateJournal);updateJournal();
      syncVisible();
      const tile=document.createElement("span");tile.className="atlas-road-identity-icon";
      const glyph=document.createElement("i");glyph.className="fa-solid fa-route";
      glyph.setAttribute("aria-hidden","true");tile.appendChild(glyph);
      heading.append(tile,identity,locateRoad,roadMenu);
      scrollBody.append(panels.general,panels.style,panels.checkpoints,panels.regions);
      content.dataset.atlasRoadLive=roadDialogToken;
      content.append(heading,tabs,scrollBody,roadTools);
      let roadDialog=null;
      let roadDirty=()=>false;
      let resetRoadDirty=()=>{};
      let roadMayClose=false;
      let roadClosePending=false;
      let afterRoadSave=null;
      let roadSaveBlocked=false;
      let roadActionPending=false;
      const renderRoadDialog=(_event,dialog)=>{
        roadDialog=dialog;
        const liveRoadForm=dialog.element?.querySelector?.('[data-atlas-road-live="'+roadDialogToken+'"]');
        const nativeSave=arrangeRoadDialogFooter(dialog);
        if(nativeSave){
          nativeSave.removeAttribute("autofocus");
        }
        // Install the dirty baseline exactly once. Render/refresh is not a save.
        if(dialog._atlasCloseGuard)return;
        roadDirty=trackSettingsChanges(liveRoadForm??dialog.form??dialog.element);
        liveRoadForm?.querySelector('input[name="atlasRoadName"]')?.focus();
        dialog._atlasCloseGuard=true;
        const updateDirty=()=>{if(!roadSaveBlocked)dialog.updateSaveStatus?.(roadDirty());};
        resetRoadDirty=()=>{roadDirty=trackSettingsChanges(liveRoadForm??dialog.form??dialog.element);};
        dialog.form?.addEventListener("input",updateDirty);
        dialog.form?.addEventListener("change",updateDirty);
        dialog.form?.addEventListener("click",()=>queueMicrotask(updateDirty));
        updateDirty();
        dialog.setCloseGuard(async()=>{
          if(roadMayClose)return true;
          if(roadClosePending)return false;
          roadClosePending=true;
          try{
            const approved=await approveSettingsClose({isDirty:roadDirty,title:"Road Settings",
              canSave: ()=>!roadSaveBlocked&&roadDirty(),save:()=>dialog.submitDraft({close:false})});
            if(!approved)return false;
            if(roadMayClose)return true;
            roadMayClose=true;
            return true;
          }finally{roadClosePending=false;}
        });
        // Catch the header X before Foundry handles its window action. This
        // also covers v14 dialog paths which bypass a patched close method.
        interceptDialogHeaderClose(dialog,()=>!roadMayClose&&roadDirty());
      };
      const onTabClick = event => {
        const action=event.target?.closest?.("[data-atlas-road-tool],[data-atlas-checkpoint-locate],[data-atlas-checkpoint-edit],[data-atlas-checkpoint-delete],[data-atlas-region-locate],[data-atlas-region-edit],[data-atlas-region-terrain-edit],[data-atlas-region-regenerate],[data-atlas-region-delete]");
        if (action?.closest?.('form[data-atlas-road-form]')?.querySelector?.('[data-atlas-road-live="'+roadDialogToken+'"]')) {
          event.preventDefault();event.stopImmediatePropagation();
          const tool=action.dataset.atlasRoadTool;
          if(roadDialog?.savePending||roadActionPending)return;
          if(roadSaveBlocked&&tool!=="locate"&&!action.dataset.atlasCheckpointLocate&&!action.dataset.atlasRegionLocate){
            ui.notifications.warn("Inspect the unverified Road save before changing related records.");return;
          }
          if(menu.matches(":popover-open"))menu.hidePopover();
          roadActionPending=true;
          const api=actions();
          const call=tool==="locate" ? ()=>api.select(scene,road.id)
            :tool==="edit" ? ()=>api.beginPointEdit(scene,road.id,refresh)
            :tool==="connection" ? ()=>api.beginJunction(scene,refresh)
            :tool==="newCheckpoint" ? ()=>api.beginCheckpoint(scene,refresh)
            :tool==="delete" ? ()=>api.remove(scene,road,refresh)
            :tool==="generateRegion" ? ()=>openAtlasRegionGenerator(scene,road.id,api,refresh)
            :action.dataset.atlasRegionDelete ? ()=>api.deleteGeneratedRegion(
              scene,action.dataset.atlasRegionDelete,refresh)
            :action.dataset.atlasCheckpointDelete ? ()=>api.deleteCheckpointWithDependents(
              scene,action.dataset.atlasCheckpointDelete,refresh)
            :action.dataset.atlasRegionTerrainEdit ? ()=>{
              const entry=listGeneratedRegions(scene).find(item=>item.id===action.dataset.atlasRegionTerrainEdit);
              if(!entry)throw Error("This Terrain is no longer available.");
              return api.editGeneratedTerrain(scene,entry,refresh);
            }
            :action.dataset.atlasRegionRegenerate ? ()=>{
              const entry=listGeneratedRegions(scene).find(item=>item.id===action.dataset.atlasRegionRegenerate);
              if(!entry)throw Error("This Atlas Region is no longer available.");
              return api.regenerateRegion(scene,entry,refresh);
            }
            :action.dataset.atlasCheckpointLocate ? ()=>api.selectCheckpoint(
              scene,action.dataset.atlasCheckpointLocate)
            :action.dataset.atlasRegionLocate ? ()=>regionLocator.focus(scene,
              scene.regions?.get?.(action.dataset.atlasRegionLocate),{view:globalThis.canvas})
            :action.dataset.atlasCheckpointEdit ? ()=>api.editCheckpointAppearance(
              scene,readAtlas(scene).checkpoints.find(c=>c.id===action.dataset.atlasCheckpointEdit),refresh)
            :()=>api.configureRegion(scene,action.dataset.atlasRegionEdit);
          void Promise.resolve().then(async()=>{
            if(["edit","connection","delete"].includes(tool)&&roadDirty()){
              const choice=await confirmUnsavedSettings("Road Settings",{canSave:!roadSaveBlocked});
              if(choice==="continue")return;
              if(choice==="save"){
                if(!roadDialog)return;
                afterRoadSave=call;
                if(!await roadDialog.submitDraft())afterRoadSave=null;
                return;
              }
            }
            const result=await call();
            if((tool==="delete" && result===true) ||
                (["edit","connection"].includes(tool) && result!==false)){
              roadMayClose=true;
              await roadDialog?.close();
            }
          }).catch(error=>ui.notifications.error(error.message))
            .finally(()=>{roadActionPending=false;});
          return;
        }
      };
      // RegionDocuments and checkpoint flags can change while this DialogV2
      // is open (the native create UI is a separate window).
      const syncRelatedLists=changedScene=>{
        if (changedScene?.id!==scene.id) return;
        const live=document.querySelector('[data-atlas-road-live="'+roadDialogToken+'"]');
        if (!live) return;
        syncIdentity();
        const currentRoad=readAtlas(scene).roads.find(item=>item.id===actual.id);
        if(currentRoad&&roadDialog?.window?.title)
          roadDialog.window.title.textContent=atlasSettingsTitle("Road",currentRoad.name);
        const checkpoints=live.querySelector("[data-atlas-road-checkpoint-list]");
        const regions=live.querySelector("[data-atlas-road-region-list]");
        if (checkpoints && regions) populateRelatedLists(checkpoints,regions);
      };
      const onRegionChanged=region=>syncRelatedLists(region?.parent);
      const updateHook=Hooks.on("updateScene",syncRelatedLists);
      const createHook=Hooks.on("createRegion",onRegionChanged);
      const regionUpdateHook=Hooks.on("updateRegion",onRegionChanged);
      const deleteHook=Hooks.on("deleteRegion",onRegionChanged);
      document.addEventListener("click",onTabClick,true);
      document.addEventListener("change",stagedRoadPreset.handle,true);
      document.addEventListener("input",stagedRoadPreset.handle,true);
      const onRangeInput = event => {
        const name=event.target?.name;
        if (!["atlasRoadWidth","atlasRoadOpacity"].includes(name)) return;
        const form=event.target.closest?.(".application");
        if (!form?.querySelector?.('[data-atlas-road-live="'+roadDialogToken+'"]')) return;
        const output=form.querySelector?.('[data-atlas-range-value="' + name + '"]');
        if (output) output.textContent=name==="atlasRoadWidth" ?
          event.target.value+" px" : Math.round(Number(event.target.value)*100)+"%";
      };
      document.addEventListener("input",onRangeInput,true);
      let movingRegionId=null;
      let regionReorderPending=false;
      const sortableRegion=event=>{
        const row=event.target?.closest?.("[data-atlas-region-sortable]");
        return row?.closest?.('[data-atlas-road-live="'+roadDialogToken+'"]') ? row : null;
      };
      const onRegionDragStart=event=>{
        const row=sortableRegion(event);
        if(!row)return;
        movingRegionId=row.dataset.atlasRegionSortable;
        event.dataTransfer?.setData("text/plain",movingRegionId);
        if(event.dataTransfer)event.dataTransfer.effectAllowed="move";
      };
      const onRegionDragOver=event=>{
        if(!movingRegionId || !sortableRegion(event))return;
        event.preventDefault();
        if(event.dataTransfer)event.dataTransfer.dropEffect="move";
      };
      const onRegionDrop=event=>{
        const row=sortableRegion(event);
        if(!row || !movingRegionId||regionReorderPending||roadDialog?.savePending||roadSaveBlocked)return;
        event.preventDefault();event.stopImmediatePropagation();
        const source=movingRegionId;movingRegionId=null;
        regionReorderPending=true;
        void moveSceneGeneratedRegion(scene,source,row.dataset.atlasRegionSortable)
          .then(()=>populateRelatedLists(checkpointList,regionList))
          .catch(error=>ui.notifications.error(error.message))
          .finally(()=>{regionReorderPending=false;});
      };
      document.addEventListener("dragstart",onRegionDragStart,true);
      document.addEventListener("dragover",onRegionDragOver,true);
      document.addEventListener("drop",onRegionDrop,true);
      const persistRoadSettings=result=>serializeRoadSettingsSave(scene,async()=>{
      if(roadSaveBlocked)throw Error("A prior save could not be fully verified. Preserve the draft and inspect the Road and Journal link before reopening.");
      ensureIdle(scene);
      if (!Object.hasOwn(result,"atlasJournalUuid"))
        throw Error("Foundry did not return the Journal UUID field. No Road Settings were saved.");
      const selectedPresetId=stagedRoadPreset.value;
      if(selectedPresetId&&!readWorldTravelPresets().presets.some(p=>p.id===selectedPresetId))
        throw Error("This Road type no longer exists. Reopen Road Settings.");
      const journalDraft=journalUuidFromForm(result.atlasJournalUuid);
      const nextJournal=journalDraft===null?null:normalizeJournalUuid(journalDraft);
      if(nextJournal&&!validJournalUuid(nextJournal))
        throw Error("Choose a valid Journal Entry or Journal Page UUID.");
      const initialJournal=journalUuidFor(journalLinks,"road",road.id);
      const beforeJournal=journalUuidFor(readAtlasJournalLinks(scene),"road",road.id);
      if(nextJournal!==beforeJournal&&beforeJournal!==initialJournal)
        throw Error("This road's Journal link changed elsewhere. Reopen Road Settings.");
      if(nextJournal!==beforeJournal&&nextJournal&&!await canOpenAtlasJournal(nextJournal))
        throw Error("Choose an accessible Journal Entry or Journal Page before saving.");
      const nextName=String(result.atlasRoadName??"").trim();
      if(!nextName||nextName.length>120)throw Error("Enter a valid Road name (1–120 characters).");
      const nextOverrides=movementCosts.readOverrides(result);
      const selected = roadAppearanceFromForm(result);
      const selectedMode=roadAppearanceMode({...actual,travelPresetId:selectedPresetId},readWorldTravelPresets().presets);
      const selectedDefault=resolveRoadAppearance({...actual,appearance:null,travelPresetId:selectedPresetId},readWorldRoadAppearance(),selectedMode,readWorldTravelPresets().presets);
      const inherits=Object.keys({...selectedDefault,...selected}).every(key=>selected[key]===selectedDefault[key]);
      const currentAtlas=readAtlas(scene);
      const currentRoad=currentAtlas.roads?.find(item=>item.id===road.id);
      if (!currentRoad) throw Error("This road was removed while its settings were open.");
      // Check the road's own presentation for conflicting edits, but allow
      // unrelated checkpoint additions to advance the Scene revision.
      if (currentRoad.name!==actual.name ||
          currentRoad.playerVisible!==actual.playerVisible ||
          (currentRoad.travelPresetId??null)!==(actual.travelPresetId??null) ||
          JSON.stringify(currentRoad.appearance??null)!==JSON.stringify(actual.appearance??null)||
          JSON.stringify(currentRoad.movementCostOverrides??{})!==
            JSON.stringify(actual.movementCostOverrides??{}))
        throw Error("This road's settings changed elsewhere. Reopen the editor before saving.");
      const currentLinkBeforeWrite=journalUuidFor(readAtlasJournalLinks(scene),"road",road.id);
      if(nextJournal!==currentLinkBeforeWrite&&currentLinkBeforeWrite!==initialJournal)
        throw Error("This road's Journal link changed elsewhere. Reopen Road Settings.");
      if(selectedPresetId!==(actual.travelPresetId??"")&&
         (Object.keys(nextOverrides).length>0||
          Object.keys(actual.movementCostOverrides??{}).length>0)){
        const selectedType=readWorldTravelPresets().presets.find(p=>p.id===selectedPresetId);
        const confirm=await DialogV2.confirm({classes:["atlas-cartography"],
          window:{title:"Change Road type with custom costs?"},
          content:createAtlasConfirmationContent({name:nextName,sections:[
            {title:"Changes",items:["Use Road type: "+(selectedType?.name??"the selected Road type"),
              "Other movement actions inherit the new type"]},
            {title:"Not changed",items:["Custom movement costs on this Road",
              "World Road types","Native Regions and their Behaviors",
              "Journeys already committed"]}
          ]}),
          yes:{label:"Keep Custom Costs and Change Type",default:false},
          no:{label:"Cancel",default:true},rejectClose:false,modal:true
        });
        if(!confirm)return false; // Keep draft open without any Scene writes.
      }
      let saved;
      try{
        saved=await saveRoadSettings(scene, {
        roadId: road.id, name: nextName,
        playerVisible: result.atlasRoadVisible === true ||
          result.atlasRoadVisible === "true" || result.atlasRoadVisible === "on",
        appearance: appearanceEdited?(inherits?null:selected):(actual.appearance??null),
        presetId:selectedPresetId,
        movementCostOverrides:nextOverrides,
        expectedRevision: currentAtlas.revision
      });
      const persisted=readAtlas(scene).roads.find(item=>item.id===road.id);
      const committed=saved.roads.find(item=>item.id===road.id);
      if(!persisted||!committed||JSON.stringify(persisted)!==JSON.stringify(committed)||
          persisted.travelPresetId!==selectedPresetId||
          JSON.stringify(persisted.movementCostOverrides??{})!==JSON.stringify(
            committed.movementCostOverrides??{}))
        throw Error("Road settings could not be verified after the write.");
      if(actual.playerVisible!==true&&saved.roads.find(item=>item.id===road.id)?.playerVisible===true){
        // Only the persisted GM visibility reveal is a road discovery event.
        // Do not treat ordinary road edits or a preexisting shown road as new.
        atlasAnnouncementRuntime.publishDiscovery({scene,kind:"road",recordId:road.id,
          previous:currentAtlas,committed:saved});
      }
      const currentLinks=readAtlasJournalLinks(scene);
      if(nextJournal!==journalUuidFor(currentLinks,"road",road.id)) {
        if (journalUuidFor(currentLinks,"road",road.id)!==
            journalUuidFor(journalLinks,"road",road.id))
          throw Error("This road's Journal link changed elsewhere. Reopen Road Settings.");
        await saveAtlasJournalLink(scene,{
          kind:"road",id:road.id,uuid:nextJournal,expected:currentLinks
        });
      }
      if(journalUuidFor(readAtlasJournalLinks(scene),"road",road.id)!==nextJournal)
        throw Error("The Journal association could not be verified after the write.");
      }catch(error){
        // No automatic retry or rollback after an ambiguous or partial document write.
        // The live draft remains open for inspection; dependent canvas commands stop.
        roadSaveBlocked=true;
        throw Error("Road Settings save was not fully verified. Do not retry blindly. "+(error.message??String(error)));
      }
      roadCanvas.refresh();
      refresh();
      actual=readAtlas(scene).roads.find(item=>item.id===road.id);
      journalLinks=readAtlasJournalLinks(scene);
      resetRoadDirty();
      return true;
      });
      let result;
      try {
        result = await openRoadSettingsWindow({
          id:roadDialogToken,title:atlasSettingsTitle("Road",actual.name),creating,
          position:{left:24,width:Math.min(560,Math.max(360,window.innerWidth-60)),
            height:Math.min(740,Math.max(440,window.innerHeight-70))},
          content,onRender:renderRoadDialog,onSave:persistRoadSettings,
          canSave:()=>roadDirty()&&!roadSaveBlocked
        });
      } finally {
        await closeActiveAtlasRegionGenerator(scene,road.id);
        regionLocator.clear();
        Hooks.off("updateScene",updateHook);
        Hooks.off("createRegion",createHook);
        Hooks.off("updateRegion",regionUpdateHook);
        Hooks.off("deleteRegion",deleteHook);
        document.removeEventListener("click",onTabClick,true);
        document.removeEventListener("change",stagedRoadPreset.handle,true);
        document.removeEventListener("input",stagedRoadPreset.handle,true);
        document.removeEventListener("input",onRangeInput,true);
        document.removeEventListener("dragstart",onRegionDragStart,true);
        document.removeEventListener("dragover",onRegionDragOver,true);
        document.removeEventListener("drop",onRegionDrop,true);
      }
      if (!result) return;
      if(afterRoadSave)await afterRoadSave();
    },
    async resetRoadAppearance(scene, road, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      if (!atlas.roads?.some(item => item.id === road.id && item.appearance)) {
        throw new Error("This road has no custom appearance to reset.");
      }
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: "Reset Road Appearance" },
        content:createAtlasConfirmationContent({name:road.name,sections:[
          {title:"Changes",items:["Reset this Road's look to current World defaults"]},
          {title:"Not changed",items:["Road type and movement costs",
            "Native Regions and their Behaviors","Journeys already committed"]}
        ]}),
        yes: { label: "Reset to Defaults" }, rejectClose: false, modal: true
      });
      if (!approved) return;
      await saveRoadAppearance(scene, {
        roadId: road.id, appearance: null, expectedRevision: atlas.revision
      });
      roadCanvas.refresh();
      refresh();
      ui.notifications.info("Atlas road now uses World appearance defaults.");
    },
    async assignGeneratedRegionTravelPreset(scene, entry, refresh) {
      ensureIdle(scene);
      if(entry.metadata?.schemaVersion===2)return actions().editGeneratedTerrain(scene,entry,refresh);
      await promptTravelPreset("Corridor travel preset — " + entry.name,
        entry.presetId,async presetId=>{
          await setGeneratedRegionTravelPreset(scene,entry.id,presetId);
          refresh();
          ui.notifications.info("Atlas generated Region travel preset saved. Native Behaviors were not changed.");
        });
    },
    async applyGeneratedRegionColor(scene, entry, refresh) {
      ensureIdle(scene);
      if (entry.metadata?.kind !== "corridor" || !entry.presetId) {
        throw new Error("Choose a generated corridor with a surface preset.");
      }
      const preset = readPreset(entry.presetId);
      const dialog = document.createElement("div");
      const warning = document.createElement("p");
      warning.textContent = "Apply " + preset.name + "'s native Region color " +
        preset.color + " to " + entry.name + "? This changes only this Region's color. " +
        "Any manual color will be replaced; native Behaviors, geometry and Levels remain unchanged.";
      dialog.appendChild(warning);
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: "Apply surface preset color" },
        content: dialog, yes: { label: "Apply Color" },
        rejectClose: false, modal: true
      });
      if (!approved) return;
      await applyGeneratedRegionPresetColor(scene, entry.id, {
        expectedPresetId: preset.id, expectedColor: preset.color,
        expectedCurrentColor: entry.color
      });
      refresh();
      ui.notifications.info("Atlas corridor Region color updated. Native Behaviors were untouched.");
    },
    async applyGeneratedRegionCost(scene, entry, refresh) {
      ensureIdle(scene);
      if (!["corridor","checkpoint"].includes(entry.metadata?.kind) || !entry.presetId) {
        throw new Error("Choose generated Terrain with a saved Road type.");
      }
      const preset = readPreset(entry.presetId);
      const perMode = preset.movementCosts !== null;
      const registered = availableMovementActions();
      if (!registered.length) throw new Error("This system exposes no supported native movement actions.");
      let action = null;
      if (!perMode) {
        action=await promptNativeMovementAction({
          title:"Apply native movement cost — "+entry.name,
          message:"Legacy preset: choose one native movement action for "+
            preset.name+" ("+presetCostSummary(preset)+").",
          actions:registered,
          invalidMessage:"Choose a valid movement action before applying."
        });
        if(!action)return;
      }
      const preflight = previewNativeMovementCost(preset.id, action?.id ?? null);
      if (!preflight.ok) throw new Error(preflight.message);
      const multiplier = perMode ? null : preset.movementCostMultiplier;
      const expectedCosts = perMode ? { ...preset.movementCosts } : null;
      const confirm = document.createElement("div");
      const notice = document.createElement("p");
      notice.textContent = "Apply " + preset.name + " (" + presetCostSummary(preset) +
        (action ? "; action " + (game.i18n.localize(action.label) || action.label) : "") +
        ") as ONE native Modify Movement Cost Behavior on " + entry.name +
        "? No existing native Behavior will be changed.";
      confirm.appendChild(notice);
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: "Confirm native movement-cost Behavior" },
        content: confirm, yes: { label: "Apply Native Behavior" },
        rejectClose: false, modal: true
      });
      if (!approved) return;
      await applyGeneratedRegionMovementCost(scene, entry.id, {
        movementAction: action?.id ?? null, expectedPresetId: preset.id,
        expectedMultiplier: multiplier, expectedCosts
      });
      refresh();
      ui.notifications.info("Native Terrain movement-cost Behavior added. Review it in Foundry's Region editor.");
    },
    async updateGeneratedRegionCost(scene, entry, refresh) {
      ensureIdle(scene);
      if (!["corridor","checkpoint"].includes(entry.metadata?.kind) || !entry.presetId ||
          !entry.nativeCost?.managed || !entry.nativeCost.behaviorId) {
        throw new Error("Choose Terrain with one Atlas-authored native cost Behavior.");
      }
      const preset = readPreset(entry.presetId);
      const perMode = preset.movementCosts !== null;
      let action = null;
      if (!perMode) {
        action=await promptNativeMovementAction({
          title:"Refresh native movement cost — "+entry.name,
          message:"Legacy preset: choose one supported movement action for "+
            preset.name+" ("+presetCostSummary(preset)+").",
          actions:availableMovementActions(),
          invalidMessage:"Choose a supported native movement action."
        });
        if(!action)return;
      }
      const preflight = previewNativeMovementCost(preset.id, action?.id ?? null);
      if (!preflight.ok) throw new Error(preflight.message);
      const authored = entry.nativeCost.detail;
      const oldCosts = authored.schemaVersion === 1
        ? { [authored.action]: authored.multiplier }
        : { ...authored.movementCosts };
      const expectedCosts = perMode ? { ...preset.movementCosts } : null;
      const expectedMultiplier = perMode ? null : preset.movementCostMultiplier;
      const customPreviously=perMode&&!sameMovementCosts(oldCosts,preset.movementCosts);
      const content = document.createElement("div");
      const notice = document.createElement("p");
      notice.textContent = (customPreviously?
        "WARNING: This Terrain has custom costs different from its Road type. Refresh replaces those custom values. ":"") +
        "Refresh ONE existing Atlas-authored Modify Movement Cost Behavior in place on " +
        entry.name + " using " + preset.name + " (" + presetCostSummary(preset) + "). " +
        "Modes no longer selected by the preset become neutral ×1. " +
        "The Region, shapes, Levels, other Behaviors, color and travel preset assignment remain unchanged. " +
        "Atlas refuses manually edited, disabled, or duplicated native costs.";
      content.appendChild(notice);
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: "Refresh Terrain cost from Road type" },
        content, yes: { label: "Refresh Native Costs" },
        rejectClose: false, modal: true
      });
      if (!approved) return;
      await updateGeneratedRegionMovementCost(scene, entry.id, {
        expectedPresetId: preset.id,
        expectedBehaviorId: entry.nativeCost.behaviorId,
        expectedPreviousCosts: oldCosts,
        expectedCosts, expectedMultiplier,
        movementAction: action?.id ?? null
      });
      refresh();
      ui.notifications.info("Atlas refreshed the existing native cost Behavior in place. No Region was deleted or recreated.");
    },
    async regenerateRegion(scene, entry, refresh) {
      if(entry.metadata?.schemaVersion===2){
        const result=await previewAndRegenerateTerrainV2(scene,entry);
        if(result){refresh?.();ui.notifications.info("Terrain regenerated: "+entry.name);}
        return result;
      }
      if (!entry.metadata || entry.modified) {
        throw new Error("Manual Region geometry must be preserved; regeneration is unavailable.");
      }
      const meta = entry.metadata;
      await previewAndSaveRegion(scene, {
        kind: meta.kind, roadId: meta.roadId,
        checkpointId: meta.checkpointIds[0],
        endCheckpointId: meta.kind === "corridor" ? meta.checkpointIds[1] : null,
        widthCells: meta.widthCells
      }, { regenerate: true });
      refresh();
    },
    async editGeneratedRegionGeometry(scene, entry, refresh) {
      ensureIdle(scene);
      if(entry.metadata?.schemaVersion===2)return actions().editGeneratedTerrain(scene,entry,refresh);
      if(!entry.metadata || entry.modified || entry.invalid)
        throw new Error("Manually modified or invalid native Region geometry is protected.");
      const meta=entry.metadata;
      const wrap=document.createElement("div");
      const help=document.createElement("p");
      help.textContent="Adjust the radius/half-width for “"+entry.name+"”. Atlas previews geometry while preserving native Behaviors, Levels and travel preset.";
      const label=document.createElement("label");
      label.textContent=meta.kind==="checkpoint"?"Radius (cells)":"Corridor half-width (cells)";
      const input=document.createElement("input");
      input.type="number";input.name="regionWidthCells";input.min="0.25";input.max="3";input.step="0.25";
      input.defaultValue=String(meta.widthCells);
      label.appendChild(input);wrap.append(help,label);
      return guardedSettingsInput({classes:["atlas-cartography"],window:{title:"Resize Terrain Region"},content:wrap,
        ok:{label:"Preview New Geometry"},rejectClose:false,modal:true},async form=>{
      const widthCells=Number(form.regionWidthCells);
      if(!Number.isFinite(widthCells)||widthCells<.25||widthCells>3||
          Math.abs(widthCells*4-Math.round(widthCells*4))>1e-8)
        throw new Error("Radius must be 0.25–3 cells in quarter-cell increments.");
      const fresh=listGeneratedRegions(scene).find(item=>item.id===entry.id);
      if(!fresh || fresh.modified || fresh.invalid ||
          JSON.stringify(fresh.metadata)!==JSON.stringify(meta))
        throw new Error("Region changed. Reopen its geometry settings.");
      const saved=await previewAndSaveRegion(scene,{kind:meta.kind,roadId:meta.roadId,
        checkpointId:meta.checkpointIds[0],
        endCheckpointId:meta.kind==="corridor"?meta.checkpointIds[1]:null,
        widthCells},{regenerate:true});
      if(!saved)throw Error("Save was cancelled. Keep editing.");
      roadCanvas.refresh();refresh();return true;
      },{cancelValue:false});
    },
    beginJunction(scene, refresh) {
      roadCanvas.startJunction(scene, () => {
        refresh();
        if (roadCanvas.getDraft(scene)?.mode === "points" && !roadDock) {
          openRoadDock(scene, refresh);
        }
        if (roadDock?.scene?.id === scene.id) {
          if (!roadCanvas.getDraft(scene)) {
            roadDock.finished = true;
            void roadDock.close();
          } else if (roadDock.rendered) void roadDock.render(true);
        }
      });
      openRoadDock(scene,refresh);
    },
    selectJunction: (scene, nodeId) => roadCanvas.selectJunction(scene, nodeId),
    beginCheckpoint(scene, refresh) {
      ensureIdle(scene);
      const restoreWorkspaceFocus=captureAtlasWorkspaceFocus(scene);
      // One authoring entrypoint: a hit inside the bounded Road snap radius
      // uses the existing Road-linked confirmation; every other Scene click
      // creates a standalone Node-anchored Checkpoint after GM approval.
      roadCanvas.startCheckpoint(scene,()=>syncRoadDock(scene,refresh),{
        confirmIndependent: ({name:defaultName})=>new Promise(resolve=>{
          // The same GM editor and staged settings as Road-based Checkpoints.
          const editor=new AtlasCheckpointAppearanceEditor({
            scene,checkpointId:"__new_checkpoint__",
            expectedRevision:readAtlas(scene).revision,
            createDraft:{roads:[],defaultName,independent:true},
            onCreate:resolve
          });
          Promise.resolve(editor.render(true)).catch(error=>{
            ui.notifications.error(error.message??String(error));
            resolve(null);
          });
        }),
        saveIndependent:args=>createIndependentCheckpointFromDraft(scene,args)
      });
      // Reuse the same canvas editor focus lease and dock as Road placement:
      // only windows this operation minimized are restored on its close.
      openRoadDock(scene,refresh,null,restoreWorkspaceFocus);
    },
    // Retained as a legacy API alias. The Workspace presents one [+] control.
    beginIndependentCheckpoint(scene, refresh) {
      return this.beginCheckpoint(scene, refresh);
    },
    moveCheckpoint(scene,checkpointId,refresh){
      ensureIdle(scene);
      roadCanvas.startCheckpointRelocation(scene,checkpointId,{
        confirm:async ({name,at,from})=>{
          const atlas=readAtlas(scene);
          const candidate=atlas.segments.length?findRoadSnap(atlas,at):null;
          const content=document.createElement("div");
          const description=document.createElement("p");
          description.textContent="Move "+name+" from ("+from.x.toFixed(1)+
            ", "+from.y.toFixed(1)+") to ("+at.x.toFixed(1)+
            ", "+at.y.toFixed(1)+")? The Map Marker ID, Journal, discovery, " +
            "transportation and Territory associations remain unchanged.";
          content.appendChild(description);
          if(candidate){
            let eligible=candidate.kind==="edge";
            let blockedReason="";
            const roadOptions=[];
            if(candidate.kind==="node"){
              const incident=atlas.segments.filter(edge=>
                edge.from===candidate.nodeId||edge.to===candidate.nodeId);
              const selectedRoadIds=[...new Set(incident.map(edge=>edge.roadId))];
              for(const roadId of selectedRoadIds){
                try {
                  // A pure dry-run: topology changes only after an explicit
                  // GM choice and a revision-checked Scene write.
                  attachIndependentCheckpointToRoadEndpoint(atlas,{
                    checkpointId,roadId,roadNodeId:candidate.nodeId
                  });
                  const road=atlas.roads.find(item=>item.id===roadId);
                  roadOptions.push({roadId,name:road?.name??"Unnamed Road"});
                }catch(error){blockedReason=error.message??String(error);}
              }
              eligible=roadOptions.length>0;
            }
            const hint=document.createElement("p");
            hint.textContent=candidate.kind==="edge"
              ? "The destination is near a saved Road interior. Connect " +
                "snaps the Map Marker Node to its exact centerline and " +
                "splits the Road section. Move Only remains independent."
              : eligible
                ? roadOptions.length>1
                  ? "This is a multi-Road junction. Choose the Road that " +
                    "will own the Map Marker's Road association. The graph " +
                    "Node is shared by all incident Roads; no Road is moved."
                  : "This saved Road Node is eligible for exact connection. " +
                    "The Map Marker ID and existing junction Node ID stay; " +
                    "its former isolated Node is retired."
                : "Road junction connection is unsafe here: "+blockedReason+
                  ". Move Only retains an independent Map Marker.";
            content.appendChild(hint);
            const choices=candidate.kind==="node"
              ? roadOptions.map((option,index)=>({
                  action:"connect-"+index,
                  label:roadOptions.length===1
                    ? "Move & Connect to Road"
                    : "Connect to "+option.name
                }))
              : [{action:"connect",label:"Move & Connect to Road"}];
            const answer=await DialogV2.wait({classes:["atlas-cartography"],
              window:{title:"Relocate "+name+" — Road Connection"},
              content,modal:true,rejectClose:false,
              buttons:[
                ...choices,
                {action:"move",label:"Move Only (Independent)"},
                {action:"cancel",label:"Cancel",default:true}
              ]
            });
            if(candidate.kind==="edge"&&answer==="connect"&&eligible)
              return {connection:{kind:"edge",segmentId:candidate.segmentId,
                x:candidate.x,y:candidate.y}};
            if(candidate.kind==="node"&&typeof answer==="string"){
              const match=/^connect-([0-9]+)$/.exec(answer);
              const option=match?roadOptions[Number(match[1])]:null;
              if(option)return {connection:{
                kind:"node",roadId:option.roadId,nodeId:candidate.nodeId,
                x:candidate.x,y:candidate.y
              }};
            }
            if(answer==="move")return {connection:null};
            return null;
          }
          const approved=await DialogV2.confirm({classes:["atlas-cartography"],
            window:{title:"Relocate "+name+"?"},content,
            yes:{label:"Save New Position"},no:{label:"Cancel"},
            rejectClose:false,modal:false
          });
          return approved?{connection:null}:null;
        },
        save:args=>saveRelocatedIndependentCheckpoint(scene,args),
        onChange:()=>syncRoadDock(scene,refresh)
      });
      openRoadDock(scene,refresh);
      refresh();
    },
    async manageCheckpointRoad(scene, checkpointId, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      const checkpoint = atlas.checkpoints?.find(cp => cp.id === checkpointId);
      if (!checkpoint) throw new Error("Map Marker no longer exists in this Scene.");
      const incidents = atlas.segments.filter(segment =>
        segment.from === checkpoint.nodeId || segment.to === checkpoint.nodeId);
      if (incidents.length && atlas.schemaVersion >= 10) {
        const names=[...new Set(incidents.map(section=>
          atlas.roads.find(road=>road.id===section.roadId)?.name??section.roadId))];
        const content=document.createElement("p");
        content.textContent="Make this Map Marker independent of "+names.join(", ")+
          ". Its position and Journal stay the same. Road sections and junctions are preserved.";
        const approved=await DialogV2.confirm({classes:["atlas-cartography"],
          window:{title:`Detach ${checkpoint.name} from Roads?`},content:content.outerHTML,
          yes:{label:"Detach marker"},no:{label:"Cancel"}
        });
        if(!approved)return;
        ensureIdle(scene);
        await saveDetachedCheckpoint(scene,{checkpointId,expectedRevision:atlas.revision,
          idFactory:()=>foundry.utils.randomID()});
      } else if (incidents.length === 0) {
        const nodes = new Map(atlas.nodes.map(node => [node.id, node]));
        const anchor = nodes.get(checkpoint.nodeId);
        const roads = new Map(atlas.roads.map(road => [road.id, road]));
        const degree = new Map();
        for (const edge of atlas.segments) {
          degree.set(edge.from, (degree.get(edge.from) ?? 0) + 1);
          degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
        }
        // This conservative first pass connects to a terminal endpoint only;
        // connecting to an interior junction is a separate reviewed graph edit.
        const choices = atlas.segments.flatMap(segment =>
          [segment.from, segment.to].filter(nodeId => degree.get(nodeId) === 1)
            .map(nodeId => ({ roadId: segment.roadId, nodeId,
              point: nodes.get(nodeId) })))
          .filter(entry => entry.point && roads.has(entry.roadId) &&
            entry.nodeId !== checkpoint.nodeId)
          .sort((a,b) => Math.hypot(a.point.x-anchor.x,a.point.y-anchor.y) -
            Math.hypot(b.point.x-anchor.x,b.point.y-anchor.y))
          .slice(0, 100);
        if (!choices.length) throw new Error("No saved Road endpoints are eligible for this connection.");
        const content = document.createElement("div");
        const description = document.createElement("p");
        description.textContent = "Choose a saved Road endpoint. Atlas will add one straight, " +
          "explicit Road section to this Map Marker without moving either Node.";
        const select = document.createElement("select");
        select.name = "roadEndpoint";
        for (const choice of choices) {
          const option = document.createElement("option");
          option.value = `${choice.roadId}::${choice.nodeId}`;
          option.textContent = `${roads.get(choice.roadId).name} — ` +
            `${choice.nodeId} (${Math.round(Math.hypot(choice.point.x-anchor.x,
              choice.point.y-anchor.y))} px away)`;
          select.appendChild(option);
        }
        content.append(description, select);
        const result = await DialogV2.input({classes:["atlas-cartography"],
          window: { title: `Connect ${checkpoint.name} to Road` }, content,
          ok: { label: "Connect Road" }, rejectClose: false
        });
        if (!result) return;
        const [roadId, roadNodeId] = String(result.roadEndpoint ?? "").split("::");
        if (!choices.some(option => option.roadId === roadId && option.nodeId === roadNodeId)) {
          throw new Error("Select an eligible Road endpoint.");
        }
        await saveConnectedIndependentCheckpoint(scene, { checkpointId, roadId, roadNodeId,
          expectedRevision: atlas.revision, idFactory: () => foundry.utils.randomID() });
      } else {
        throw new Error("This Scene uses older Road topology. Upgrade it before detaching this Map Marker.");
      }
      roadCanvas.refresh(); refresh();
      ui.notifications.info("Checkpoint Road connection updated.");
    },
    selectCheckpoint: async (scene, checkpointId) => {
      await centerAtlasOn(scene,null,checkpointId);
    },
    selectTerrainNode: async (scene,nodeId,pendingNodes=[]) => {
      if(!game.user?.isGM)throw Error("Only a GM can Locate Terrain nodes.");
      const view=globalThis.canvas;
      if(!view?.ready||view.scene?.id!==scene.id)
        throw Error("Open this Scene on the canvas to Locate the Road node.");
      const point=terrainLocateNode(readAtlas(scene),nodeId,pendingNodes);
      const origin=sceneImageOrigin(view);
      await view.animatePan({x:point.x+origin.x,y:point.y+origin.y,
        scale:Math.max(2.2,view.stage?.scale?.x??1),duration:450});
    },
    moveMapMarker(scene,checkpointId,refresh) {
      ensureIdle(scene);
      const atlas=readAtlas(scene);
      const marker=atlas.checkpoints?.find(item=>item.id===checkpointId);
      if(!marker)throw Error("Map Marker no longer exists.");
      const edge=atlas.segments.find(segment=>
        segment.from===marker.nodeId||segment.to===marker.nodeId);
      return edge?actions().beginPointEdit(scene,edge.roadId,refresh):
        actions().moveCheckpoint(scene,checkpointId,refresh);
    },
    async savePartyExploration(scene, settings, refresh) {
      ensureIdle(scene);
      await savePartyExplorationConfig(scene, settings);
      roadCanvas.refresh();
      refresh();
      ui.notifications.info("Atlas party exploration saved for this Scene.");
    },
    async saveManualFog(scene,enabled,refresh) {
      ensureIdle(scene);
      await setManualFogEnabled(scene,enabled);
      manualFog.refresh();roadCanvas.refresh();refresh();
      ui.notifications.info(enabled ? "Atlas manual fog enabled." : "Atlas manual fog disabled.");
    },
    openManualBrushPalette() { fogPalette.show(); },
    async setCheckpointKnowledge(scene, settings, refresh) {
      ensureIdle(scene);
      await saveCheckpointKnowledge(scene, settings);
      manualFog.refresh();
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(settings.knowledge === "lore"
        ? "Map Marker marked known through lore." :
        settings.knowledge === "visited" ? "Map Marker marked visited." :
          "Map Marker knowledge revoked.");
    },
    async toggleCheckpointPlayerVisibility(scene, checkpoint, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      const actual = atlas.checkpoints?.find(c => c.id === checkpoint.id);
      if (!actual) throw new Error("Map Marker no longer exists.");
      const show=actual.playerVisible!==true;
      if(!await confirmAtlasVisibilityChange({kind:"marker",name:actual.name,show}))return;
      ensureIdle(scene);
      await saveCheckpointPlayerVisibility(scene, {
        checkpointId: checkpoint.id, visible: show,
        expectedRevision: atlas.revision
      });
      roadCanvas.refresh(); refresh();
      ui.notifications.info(show
        ? "Map Marker now visible to players." : "Map Marker hidden from players.");
    },
    async toggleRoadPlayerVisibility(scene, road, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      const actual = atlas.roads?.find(item => item.id === road.id);
      if (!actual) throw new Error("Road no longer exists.");
      const show=actual.playerVisible!==true;
      if(!await confirmAtlasVisibilityChange({kind:"road",name:actual.name,show}))return;
      ensureIdle(scene);
      const saved=await saveRoadPlayerVisibility(scene, {
        roadId: road.id, visible: show,
        expectedRevision: atlas.revision
      });
      if(show)
        atlasAnnouncementRuntime.publishDiscovery({scene,kind:"road",recordId:road.id,
          previous:atlas,committed:saved});
      roadCanvas.refresh(); refresh();
      ui.notifications.info(show
        ? "Road now visible to players." : "Road hidden from players.");
    },
    editCheckpointAppearance(scene, checkpoint, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      if (!atlas.checkpoints?.some(c => c.id === checkpoint.id)) {
        throw new Error("Map Marker no longer exists.");
      }
      return openAtlasCheckpointAppearanceEditor({
        scene, checkpointId: checkpoint.id, expectedRevision: atlas.revision,
        onSaved: () => { roadCanvas.refresh(); atlasLayers.refresh(); refresh(); },
        onDelete:()=>actions().deleteCheckpointWithDependents(scene,checkpoint.id,refresh),
        onMove:()=>actions().moveMapMarker(scene,checkpoint.id,refresh),
        onLocate:()=>actions().selectCheckpoint(scene,checkpoint.id),
        onRoad:()=>actions().manageCheckpointRoad(scene,checkpoint.id,refresh),
        onOpenRoad:road=>actions().editRoadAppearance(scene,road,refresh),
        onOpenTerritory:id=>openAtlasTerritorySettings(scene,id,actions(),refresh),
        onTerrainAction:async (action,regionId)=>{
          if(action==="clearPreview")return roadCanvas.clearRegionPreview();
          const api=actions();
          if(action==="territory")return api.configureCheckpointTerritory(scene,checkpoint.id,
            ()=>{atlasLayers.refresh();refresh();});
          const entry=regionId?listGeneratedRegions(scene).find(item=>item.id===regionId):null;
          if(regionId&&!entry)throw new Error("This linked Region no longer exists.");
          if(action==="create")return openAtlasRegionGenerator(scene,checkpoint.roadId,api,
            ()=>{roadCanvas.refresh();refresh();},checkpoint.id);
          if(action==="preset")return api.assignGeneratedRegionTravelPreset(scene,entry,
            ()=>{roadCanvas.refresh();refresh();});
          if(action==="settings")return api.configureRegion(scene,regionId);
          if(action==="geometry")try{
            return await api.editGeneratedRegionGeometry(scene,entry,
              ()=>{roadCanvas.refresh();refresh();});
          }finally{roadCanvas.clearRegionPreview();}
          if(action==="regenerate")try{
            return await api.regenerateRegion(scene,entry,
              ()=>{roadCanvas.refresh();refresh();});
          }finally{roadCanvas.clearRegionPreview();}
          if(action==="delete")return api.deleteGeneratedRegion(scene,regionId,
            ()=>{roadCanvas.refresh();refresh();});
        }
      });
    },
    async editCheckpoint(scene, checkpoint, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      const current = atlas.checkpoints?.find(c => c.id === checkpoint.id);
      if (!current) throw new Error("Map Marker no longer exists.");
      const content = document.createElement("div");
      const nameLabel = document.createElement("label");
      nameLabel.textContent = game.i18n.localize("FVTTATLAS.Checkpoints.Name");
      const name = document.createElement("input");
      name.name = "checkpointName";
      name.type = "text";
      name.required = true;
      name.maxLength = 120;
      name.value = current.name;
      content.appendChild(nameLabel);
      content.appendChild(name);
      const elevationLabel = document.createElement("label");
      elevationLabel.textContent = game.i18n.localize("FVTTATLAS.Checkpoints.Elevation");
      const elevation = document.createElement("input");
      elevation.name = "checkpointElevation";
      elevation.type = "number";
      elevation.step = "any";
      elevation.value = current.elevationMeters === null
        ? "" : String(current.elevationMeters);
      content.appendChild(elevationLabel);
      content.appendChild(elevation);
      await guardedSettingsInput({classes:["atlas-cartography"],
        window: { title: game.i18n.localize("FVTTATLAS.Checkpoints.Edit") },
        content,
        ok: { label: game.i18n.localize("FVTTATLAS.Checkpoints.Save") },
        rejectClose: false
      },async result=>{
      const raw = String(result.checkpointElevation ?? "").trim();
      const elevationMeters = raw === "" ? null : Number(raw);
      await saveEditedCheckpoint(scene, {
        checkpointId: current.id, name: String(result.checkpointName ?? ""),
        elevationMeters, expectedRevision: atlas.revision
      });
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Checkpoints.Updated"));
      });
    },
    async removeCheckpoint(scene, checkpoint, refresh) {
      return this.deleteCheckpointWithDependents(scene,checkpoint.id,refresh);
    },
    async locateGeneratedRegion(scene,regionId){
      return generatedRegionLocator.focus(scene,scene.regions?.get?.(regionId),{view:globalThis.canvas});
    },
    async deleteGeneratedRegion(scene, regionId, refresh) {
      ensureIdle(scene);
      if(!game.user?.isGM || !scene.canUserModify?.(game.user,"update"))
        throw new Error("Only a GM may delete native Regions.");
      const entry=listGeneratedRegions(scene).find(item=>item.id===regionId);
      if(!entry?.metadata || entry.invalid)
        throw new Error("Only Atlas-generated Regions can be deleted here.");
      const region=scene.regions?.get(regionId);
      if(!region?.canUserModify?.(game.user,"delete"))
        throw new Error("No permission to delete this Region.");
      const content=document.createElement("div");
      content.textContent="Delete native Region “"+entry.name+"”? Its shapes and Behaviors will be deleted. Map Markers and Roads will remain.";
      const approved=await DialogV2.confirm({classes:["atlas-cartography"],
        window:{title:"Delete Terrain Region?"},content,
        yes:{label:"Delete Region",default:false},no:{label:"Cancel",default:true},rejectClose:false,modal:true
      });
      if(!approved)return false;
      const fresh=listGeneratedRegions(scene).find(item=>item.id===regionId);
      if(!fresh?.metadata || fresh.name!==entry.name ||
          fresh.modified!==entry.modified)
        throw new Error("This Region changed while confirming. Reopen its deletion.");
      await scene.deleteEmbeddedDocuments("Region",[regionId]);
      roadCanvas.refresh();refresh();
      ui.notifications.info("Terrain Region deleted.");
      return true;
    },
    async deleteCheckpointWithDependents(scene, checkpointId, refresh) {
      ensureIdle(scene);
      const atlas=readAtlas(scene);
      const checkpoint=atlas.checkpoints?.find(item=>item.id===checkpointId);
      if(!checkpoint)throw new Error("Map Marker no longer exists.");
      const related=listGeneratedRegions(scene).filter(item=>
        item.metadata?.checkpointIds?.includes(checkpointId));
      const protectedRegions=related.filter(item=>item.modified||item.invalid);
      if(protectedRegions.length)
        throw new Error("A native Region attached to this Map Marker has modified geometry. Review it before deleting the Map Marker: "+
          protectedRegions.map(item=>item.name).join(", "));
      const partners=[...new Set(related.flatMap(item=>item.metadata.checkpointIds)
        .filter(id=>id!==checkpointId))].map(id=>atlas.checkpoints?.find(item=>item.id===id))
        .filter(Boolean);
      const content=document.createElement("div");
      const section=document.createElement("div");
      section.style.cssText="display:grid;gap:.5rem;";
      const intro=document.createElement("p");
      intro.textContent="Delete Map Marker “"+checkpoint.name+"”? This does not remove its shared graph node or the road.";
      section.appendChild(intro);
      const confirm=document.createElement("label");
      const check=document.createElement("input");
      check.type="checkbox";check.name="confirmCheckpoint";
      confirm.append(check,document.createTextNode(" Confirm deletion of this Map Marker"));
      section.appendChild(confirm);
      if(related.length){
        const text=document.createElement("p");
        text.textContent="Attached generated Regions ("+related.length+"): "+
          related.map(item=>item.name).join("; ")+".";
        section.appendChild(text);
        const label=document.createElement("label");
        const input=document.createElement("input");
        input.type="checkbox";input.name="confirmRegions";
        label.append(input,document.createTextNode(" Also delete these native Regions and their Behaviors"));
        section.appendChild(label);
      }
      if(partners.length){
        const note=document.createElement("p");
        note.textContent="The corridor also references the following Map Marker(s). They will stay unless individually selected:";
        section.appendChild(note);
        for(const partner of partners){
          const label=document.createElement("label");
          const input=document.createElement("input");
          input.type="checkbox";input.name="partner_"+partner.id;
          label.append(input,document.createTextNode(" Also delete "+partner.name));
          section.appendChild(label);
        }
      }
      content.appendChild(section);
      const result=await DialogV2.input({classes:["atlas-cartography"],
        window:{title: "Delete Map Marker — "+checkpoint.name},
        content,ok:{label:"Delete Confirmed Items",default:false},
        buttons:[{action:"cancel",label:"Cancel",default:true,callback:()=>null}],
        rejectClose:false,modal:true
      });
      if(!result)return false;
      if(typeof result!=="object")return false;
      const checked=name=>result[name]===true||result[name]==="on";
      if(!checked("confirmCheckpoint"))throw new Error("Confirm the Map Marker deletion.");
      if(related.length&&!checked("confirmRegions"))
        throw new Error("Confirm removal of dependent Regions first.");
      const chosen=[checkpointId,...partners.filter(item=>checked("partner_"+item.id)).map(item=>item.id)];
      // Do not silently remove any other corridor attached to a paired endpoint.
      const extra=listGeneratedRegions(scene).filter(item=>
        item.metadata?.checkpointIds?.some(id=>chosen.includes(id)) &&
        !related.some(old=>old.id===item.id));
      if(extra.length)throw new Error("A paired Map Marker has other Regions. Delete those separately first: "+
        extra.map(item=>item.name).join(", "));
      if(readAtlas(scene).revision!==atlas.revision ||
          related.some(item=>!listGeneratedRegions(scene).some(fresh=>
            fresh.id===item.id && fresh.name===item.name && !fresh.modified)))
        throw new Error("Checkpoints or Regions changed while confirming. Reopen Delete.");
      await saveRemovedCheckpoints(scene,{checkpointIds:chosen,expectedRevision:atlas.revision});
      if(related.length) {
        try {await scene.deleteEmbeddedDocuments("Region",related.map(item=>item.id));}
        catch(error){
          roadCanvas.refresh();refresh();
          throw new Error("Checkpoint(s) deleted, but some native Regions may remain. Review Terrain Regions. "+
            (error.message||String(error)));
        }
      }
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(chosen.length+" Map Marker(s) deleted; "+related.length+" generated Region(s) removed.");
      return true;
    },
    beginPointEdit(scene, roadId, refresh) {
      beginRoadDock(scene, refresh, onChange => roadCanvas.startPointEdit(scene, roadId, onChange));
    },
    undo: () => roadCanvas.undo(),
    redo: () => roadCanvas.redo(),
    async anchor(scene, refresh) {
      const atlas = readAtlas(scene);
      if (atlas.schemaVersion !== 1) return;
      if (!globalThis.canvas?.ready || canvas.scene?.id !== scene.id) {
        throw new Error("Open this Scene on the canvas before anchoring legacy roads.");
      }
      const origin = sceneImageOrigin(canvas);
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: game.i18n.localize("FVTTATLAS.Roads.Anchor") },
        content: game.i18n.localize("FVTTATLAS.Roads.AnchorWarning"),
        rejectClose: false, modal: true
      });
      if (!approved) return;
      await saveAnchoredLegacyRoads(scene, { origin, expectedRevision: atlas.revision });
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Roads.Anchored"));
    },
    async organize(scene, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      if (atlas.schemaVersion !== 2) return;
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: game.i18n.localize("FVTTATLAS.Roads.Organize") },
        content: game.i18n.localize("FVTTATLAS.Roads.OrganizeWarning"),
        rejectClose: false, modal: true
      });
      if (!approved) return;
      await saveOrganizedRoads(scene, { expectedRevision: atlas.revision });
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Roads.Organized"));
    },
    async merge(scene, road, refresh) {
      ensureIdle(scene);
      const atlas = readAtlas(scene);
      const options = getRoadMergeCandidates(atlas, road.id);
      if (!options.length) throw new Error("This road has no adjacent road to merge.");
      let otherId = options[0].id;
      if (options.length > 1) {
        const select=createSettingsSelect(options.map(candidate=>[candidate.id,candidate.name]),
          {name:"mergeRoadId",selectedId:otherId});
        // Foundry v14 requires an outermost plain div for DOM dialog content.
        const content = document.createElement("div");
        const instruction = document.createElement("p");
        instruction.textContent = "Choose a road to merge INTO “" + road.name + "”. The selected road name will be removed.";
        content.append(instruction,select);
        const input = await DialogV2.input({classes:["atlas-cartography"],
          window: { title: "Merge into " + road.name },
          content,
          ok: { label: game.i18n.localize("FVTTATLAS.Roads.Merge") },
          rejectClose: false
        });
        if (!input) return;
        otherId = String(input.mergeRoadId ?? "");
      }
      const other = options.find(candidate => candidate.id === otherId);
      if (!other) throw new Error("Choose a connected road to merge.");
      const approved = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: "Merge roads?" },
        content: "Merge “" + other.name + "” INTO “" + road.name +
          "”? The road “" + road.name + "” keeps its name. This cannot be undone.",
        rejectClose: false, modal: true
      });
      if (!approved) return;
      await saveMergedRoads(scene, {
        keepRoadId: road.id, mergeRoadId: otherId, expectedRevision: atlas.revision
      });
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Roads.Merged"));
    },
    async linkRegion(scene, refresh) {
      const choices = listSceneRegions(scene).filter(region => !region.linked && !region.invalidLink);
      if (!choices.length) throw new Error(game.i18n.localize("FVTTATLAS.Regions.NoAvailable"));
      const content = document.createElement("div");
      const select=createSettingsSelect(choices.map(region=>[region.id,region.name]),{
        name:"atlasRegionId",ariaLabel:game.i18n.localize("FVTTATLAS.Regions.Choose")});
      content.appendChild(select);
      const result = await DialogV2.input({classes:["atlas-cartography"],
        window: { title: game.i18n.localize("FVTTATLAS.Regions.Link") },
        content,
        ok: { label: game.i18n.localize("FVTTATLAS.Regions.Link") },
        rejectClose: false
      });
      if (!result) return;
      const regionId = String(result.atlasRegionId ?? "");
      if (!choices.some(region => region.id === regionId)) {
        throw new Error(game.i18n.localize("FVTTATLAS.Regions.Choose"));
      }
      await linkAtlasRegion(scene, regionId);
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Regions.Linked"));
    },
    async unlinkRegion(scene, regionId, refresh) {
      const region = scene.regions?.get(regionId);
      if (!region) throw new Error(game.i18n.localize("FVTTATLAS.Regions.Missing"));
      const content = document.createElement("div");
      const warning = document.createElement("p");
      warning.textContent = game.i18n.format("FVTTATLAS.Regions.UnlinkWarning", {
        name: region.name
      });
      content.appendChild(warning);
      const confirmed = await DialogV2.confirm({classes:["atlas-cartography"],
        window: { title: game.i18n.localize("FVTTATLAS.Regions.Unlink") },
        content,
        rejectClose: false,
        modal: true
      });
      if (!confirmed) return;
      await unlinkAtlasRegion(scene, regionId);
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Regions.Unlinked"));
    },
    async createNativeTerritory(scene,refresh) {
      ensureIdle(scene);
      if(navigation.travelSession)
        throw Error("End the active Journey before creating native territory Regions.");
      if(territoryCanvas.session||manualFog.paletteOpen||manualFog.brush)
        throw Error("Finish the Territory editor and close the Atlas Fog brush before authoring.");
      if(!globalThis.foundry?.data?.GridShapeData||!globalThis.canvas?.grid||globalThis.canvas.grid.isGridless)
        throw Error("Atlas Territory creation requires a square or hex Scene with native Grid shapes.");
      const outlineToGrid=candidate=>candidate.kind==="polygon"&&!candidate.points.length?
        {...candidate,kind:"grid"}:territoryGridDraftFromBoundary(scene,candidate);
      let created=null;
      const prepareDraft=async candidate=>{
        const draft=outlineToGrid(candidate);
        if(!draft.offsets.length)throw Error("Select at least one grid cell.");
        {
          const content=document.createElement("div");
          const field=(text,input)=>{
            const label=document.createElement("label");label.textContent=text;
            label.appendChild(input);content.appendChild(label);
          };
          const input=createSettingsInput("text","",{name:"name",ariaLabel:"Territory name"});
          input.maxLength=120;input.setAttribute("required","");
          field("Territory name",input);
          const kind=createSettingsSelect([["","Choose a Territory type…"],...Object.entries(GEOGRAPHY_KINDS)],
            {name:"kind",ariaLabel:"Territory type"});
          kind.required=true;field("Territory type",kind);
          const parents=listSceneGeography(scene).filter(e=>e.linked&&!e.invalid&&
            ["continent","area"].includes(e.geography?.kind));
          field("Parent Territory",createSettingsSelect([["","No parent"],...parents.map(e=>[e.id,e.name])],
            {name:"parent",ariaLabel:"Parent Territory"}));
          return guardedSettingsInput({classes:["atlas-cartography"],window:{title:"Name and classify Territory"},content,
            ok:{label:"Review cells"},rejectClose:false,modal:true},values=>{
            if(!Object.hasOwn(GEOGRAPHY_KINDS,values.kind)||values.kind==="continent"&&values.parent)
              throw Error("Choose a valid Territory type and parent.");
            return {...draft,name:values.name,geography:{schemaVersion:1,kind:values.kind,
              parentRegionId:values.parent||null,roadOverrides:{}}};
          });
        }
      };
      const finished=await territoryCanvas.begin(scene,{kind:"grid",points:[],offsets:[]},
        async candidate=>{created=await saveTerritoryDraft(scene,candidate);},{
          outlineToGrid,prepareDraft,importBoundary:()=>selectedBlankWallBoundary(scene),
          reviewDraft:candidate=>({
            ...previewNewTerritoryCoverage(scene,candidate),outlineOffsets:candidate.offsets
          })
        });
      if(finished&&created){
        refresh();
        await this.configureRegion(scene,created.id);
      }
    },
    async editTerritoryBoundary(scene,regionId,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||manualFog.paletteOpen||manualFog.brush)
        throw Error("End the Journey or other canvas editor before changing this Territory.");
      const batch=territoryBatchFor(scene);
      if(batch&&!batch.targetIds.includes(regionId))
        throw Error("This Territory is not a selected destination. Finish or discard the batch first.");
      const region=scene.regions?.get?.(regionId);
      const draft=readTerritoryDraft(scene,regionId);
      const geography=readRegionGeography(region);
      if(!geography)throw Error("Classify this Atlas-linked Territory before editing its boundary.");
      draft.name=region.name;draft.geography=geography;
      const previous=stagedTerritories(scene).get(regionId);
      if(previous){
        if(draft.sourceDigest!==previous.sourceDigest)
          throw Error("This staged Territory changed natively. Discard the batch and reopen.");
        draft.offsets=structuredClone(previous.offsets);
      }
      const nextUnstaged=batch?.targetIds.find(id=>id!==regionId&&!batch.drafts.has(id));
      await territoryCanvas.begin(scene,draft,async (candidate,reportProgress)=>{
        if(batch)throw Error("Use Stage in Paint while the selected batch is active.");
        const transfer=planTerritoryCellTransfer(scene,regionId,candidate);
        if(transfer){
          const multi=Array.isArray(transfer.sourceIds);
          const sourceSummary=multi?transfer.sources.map(source=>
            `${source.name}: ${source.movedCells} cells transferred, `+
              `${source.remainingCells} retained`).join("; "):
            `${transfer.sourceName}: ${transfer.movedCells} cells transferred, `+
              `${transfer.sourceCellCount} retained`;
          const documentCount=transfer.records.length;
          const dialog=document.createElement("div");
          for(const line of [
            `Transfer ${transfer.movedCells} native grid cells from `+
              `${multi?transfer.sources.length+" peer Territories":transfer.sourceName} `+
              `to ${transfer.targetName}?`,
            `${sourceSummary}. The target will contain ${transfer.targetCellCount} cells.`,
            `This makes ${documentCount} guarded native Region updates, removing all `+
              "source ownership before adding target cells. Native Behaviors, IDs, " +
              "colors and Levels are preserved.",
            "Atlas first persists a Scene recovery record. If either document update " +
              "fails, the Workspace will offer explicit Resume or Roll Back for ALL " +
              "affected Regions. Never edit them until recovery is complete.",
            ...(transfer.convertedBackupAffected?["An earlier polygon-conversion Restore " +
              "may be refused after this transfer. A completed transfer has no " +
              "one-click Undo: reverse cells in a new reviewed transfer or use " +
              "an external World backup before restoring that polygon."]:[])
          ]){const p=document.createElement("p");p.textContent=line;dialog.appendChild(p);}
          const accepted=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Transfer Native Territory Cells?"},
            content:dialog,yes:{label:multi?"Transfer Between Multiple Regions":
              "Transfer Between Two Regions"},
            rejectClose:false,modal:true});
          if(!accepted)return false;
          reportProgress({step:0,total:documentCount+3,
            message:"Validating and preparing native Region transfer…"});
          // Let the browser paint the initial progress state before a large
          // native geometry check or asynchronous Scene write begins.
          if(globalThis.requestAnimationFrame)
            await new Promise(resolve=>requestAnimationFrame(resolve));
          await commitTerritoryCellTransfer(scene,transfer,{onProgress:reportProgress});
          refresh();ui.notifications.info(`${transfer.movedCells} cells transferred to `+
            `${transfer.targetName} from ${multi?transfer.sources.length+" peer Territories":
              transfer.sourceName}.`);
          return;
        }
        await saveTerritoryDraft(scene,candidate,{regionId});
        refresh();ui.notifications.info("Native Territory boundary updated; Behaviors retained.");
      },{batchContext:batch?{name:region.name,index:batch.targetIds.indexOf(regionId)+1,
          regionId,total:batch.targetIds.length,nextId:nextUnstaged??null,
          nextName:nextUnstaged?scene.regions.get(nextUnstaged)?.name:null,
          targets:batch.targetIds.map(id=>({id,name:scene.regions.get(id)?.name??"Unknown",
            staged:batch.drafts.has(id)}))}:null,
        reviewDraft:!batch&&draft.kind==="grid"?candidate=>
          inspectTerritoryGridOwnership(scene,regionId,candidate):null,
        seamGuide:!batch&&draft.kind==="grid"?
          inspectEditableTerritoryGridSeams(scene,regionId):null,
        onStage:batch?candidate=>{
          if(territoryBatchFor(scene)!==batch)
            throw Error("The batch selection changed. Reopen the Workspace.");
          const latest=readTerritoryDraft(scene,regionId);
          if(latest.sourceDigest!==candidate.sourceDigest)
            throw Error("Native Territory geometry changed; reopen before staging.");
          batch.drafts.set(regionId,structuredClone(candidate));
          refresh();ui.notifications.info(`${region.name} staged locally. `+
            (nextUnstaged?"Continue to the next Territory in Paint.":
              "All selected destinations are staged; review the guarded batch."));
        }:null,
        afterStage:batch?async({advance=false,targetId=null,review=false}={})=>{
          await routeTerritoryBatchAfterStage({batch,regionId,nextUnstaged,
            decision:{advance,targetId,review},getBatch:()=>territoryBatchFor(scene),
            openEditor:id=>this.editTerritoryBoundary(scene,id,refresh),
            reviewAndApply:()=>this.commitTerritoryBatch(scene,refresh),
            restoreWorkspace:()=>restoreAtlasSceneWorkspace(scene)});
        }:null});
    },
    async resolveTerritoryCellTransfer(scene,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||manualFog.brush||manualFog.paletteOpen)
        throw Error("Finish active journeys and editors before recovering native Regions.");
      const pending=readPendingTerritoryCellTransfer(scene);
      if(!pending)return;
      const inspection=inspectPendingTerritoryCellTransfer(scene);
      const container=document.createElement("div");
      const message=document.createElement("p");
      message.textContent="An interrupted native cell transfer requires GM recovery. " +
        `Atlas inspected all ${inspection.regionCount} native Regions without changing them. `+
        "Resume completes the intended cell ownership; Roll Back restores the original Shapes. " +
        "Blocked records list read-only field differences. Do not manually repair them " +
        "or clear the recovery record without reviewing a World backup.";
      container.appendChild(message);
      const list=document.createElement("ul");
      for(const record of inspection.records){
        const item=document.createElement("li");
        const status=record.state==="after"?"Already applied":
          record.state==="before"?"Original (not yet applied)":"BLOCKED";
        item.textContent=`${record.name} (${record.role}): ${status}; `+
          `${record.beforeCells} → ${record.afterCells} grid cells`+
          (record.reason?`. ${record.reason}`:"");
        list.appendChild(item);
      }
      container.appendChild(list);
      const choices=[];
      if(inspection.canResume)choices.push(["resume","Resume transfer (finish planned ownership)"]);
      if(inspection.canRollback)choices.push(["rollback","Roll Back (restore original Shapes)"]);
      if(!inspection.canResume||!inspection.canRollback){
        const blockers=document.createElement("p");
        const reasons=[!inspection.canResume?`Resume blocked: ${inspection.resumeBlocker}`:null,
          !inspection.canRollback?`Roll Back blocked: ${inspection.rollbackBlocker}`:null]
          .filter(Boolean);
        blockers.textContent=inspection.resumeBlocker===inspection.rollbackBlocker?
          `Both recovery options blocked: ${inspection.resumeBlocker}`:
          reasons.join(" ");
        container.appendChild(blockers);
      }
      if(!choices.length){
        await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Native Territory Recovery Blocked"},
          content:container,yes:{label:"Close"},rejectClose:false,modal:true});
        return;
      }
      container.appendChild(createSettingsSelect(choices,
        {name:"mode",ariaLabel:"Native transfer recovery decision",alphabetize:false}));
      const decision=await DialogV2.input({classes:["atlas-cartography"],window:{title:"Recover Native Territory Transfer"},
        content:container,ok:{label:"Review Recovery"},rejectClose:false,modal:true});
      if(!decision?.mode||!choices.some(([value])=>value===decision.mode))return;
      const confirm=createTerritoryRecoveryConfirmationContent(
        decision.mode,pending.records.length);
      const accepted=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Confirm Territory Recovery"},
        content:confirm,yes:{label:decision.mode==="resume"?
          "Resume Native Transfer":"Roll Back Native Transfer"},
        rejectClose:false,modal:true});
      if(!accepted)return;
      if(JSON.stringify(readPendingTerritoryCellTransfer(scene))!==JSON.stringify(pending))
        throw Error("The persisted recovery record changed during review. Reopen recovery.");
      const latest=inspectPendingTerritoryCellTransfer(scene);
      if(!(decision.mode==="resume"?latest?.canResume:latest?.canRollback))
        throw Error("Native Region recovery safety changed during review. Reopen recovery.");
      await resolveTerritoryCellTransfer(scene,decision.mode);
      territoryBatchSelections.delete(scene.id);
      refresh();ui.notifications.info("Native Territory transfer recovery completed.");
    },
    async previewTerritoryGridConversion(scene,regionId,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||
          manualFog.paletteOpen||manualFog.brush||territoryGridPreview.layer)
        throw Error("Finish the Journey and other canvas editors before previewing conversion.");
      const plan=planTerritoryGridConversion(scene,regionId);
      // Reversible, shared Foundry ApplicationV2 window focus: the Workspace
      // and other canvas-obscuring windows return to their prior state.
      const restoreWindows=acquireAtlasCanvasEditorFocus();
      try{
        territoryGridPreview.show(scene,plan);
        const content=document.createElement("div");
        const lines=[
          `Selected Region: ${plan.regionName} (${plan.tier}).`,
          `Candidate: ${plan.cellCount} native square/hex grid cells. `+
            `Selection rule: ${plan.inclusionRule}.`,
          `Net candidate area change: ${plan.netAreaChangePercent}% of original. `+
            "This is a net area comparison, not an exact boundary-error measurement.",
          "Cyan fill shows candidate grid cells; orange lines show the unchanged native polygon.",
          plan.peerCenterOverlaps.length?
            `Same-tier conflicts: ${plan.peerCenterOverlaps.map(p=>
              `${p.name} (${p.count} cells)`).join(", ")}. `+
            "Resolve those boundaries before converting; no other Region will be changed.":
            "No same-tier Region contains a candidate cell center. A Save will still check exact overlaps.",
          "This preview is read-only. Changes occur only after a separate GM confirmation."
        ];
        for(const message of lines){const p=document.createElement("p");
          p.textContent=message;content.appendChild(p);}
        const next=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Atlas · Native Grid Conversion Preview"},
          content,yes:{label:plan.peerCenterOverlaps.length?
            "Close Preview":"Review Conversion"},rejectClose:false,modal:true});
        if(!next||plan.peerCenterOverlaps.length)return;
        const confirm=document.createElement("div");
        for(const message of [
          `Replace the selected native Region ${plan.regionName}'s polygon with `+
            `${plan.cellCount} native grid cells?`,
          "This changes actual Foundry Region geometry, so native Region Behaviors " +
            "and token membership may be reevaluated. The Region's ID, appearance, " +
            "Behaviors, geography and public labels stay the same.",
          "Atlas will save the original polygon and Atlas controls as a backup " +
            "on this Region, allowing an explicitly confirmed Restore if it remains unchanged.",
          "All current parent and same-tier overlap checks must pass. " +
            "No neighboring Region is ever altered by this Save."
        ]){const p=document.createElement("p");p.textContent=message;confirm.appendChild(p);}
        const approved=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Convert Native Region to Grid?"},
          content:confirm,yes:{label:"Convert Selected Region"},rejectClose:false,modal:true});
        if(!approved)return;
        const result=await commitTerritoryGridConversion(scene,plan);
        refresh();ui.notifications.info(`Native Region converted to ${result.cellCount} grid cells. `+
          "Original polygon retained for explicit Restore.");
      }finally{territoryGridPreview.clear();restoreWindows();}
    },
    async restoreTerritoryPolygon(scene,regionId,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||
          manualFog.paletteOpen||manualFog.brush||territoryGridPreview.layer)
        throw Error("Finish the Journey and other canvas editors before restoring a Region.");
      const content=document.createElement("div");
      for(const message of [
        "Restore this native Region's backed-up polygon and original Atlas boundary controls?",
        "The current native grid Shape will be replaced, but this Region's ID, " +
          "Behaviors, appearance, and player visibility will remain unchanged.",
        "Restoration is refused if the grid, native Shape, or neighboring " +
          "territory geometry has changed incompatibly. No other Region is edited."
      ]){const p=document.createElement("p");p.textContent=message;content.appendChild(p);}
      const approved=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Restore Native Region Polygon?"},
        content,yes:{label:"Restore Backed-Up Polygon"},rejectClose:false,modal:true});
      if(!approved)return;
      await restoreTerritoryPolygonBackup(scene,regionId);
      refresh();ui.notifications.info("Original native polygon restored; Atlas conversion backup cleared.");
    },
    async adoptNativeTerritoryBoundary(scene,regionId,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||manualFog.paletteOpen||manualFog.brush)
        throw Error("End the Journey or active canvas editor before reconciling this Territory.");
      const plan=planNativeTerritoryAdoption(scene,regionId);
      const content=document.createElement("div");
      for(const message of [
        `The native Region ${plan.regionName} was changed outside Atlas.`,
        `Adopt its current ${plan.controls} ${plan.kind==="grid"?"grid cells":"polygon nodes"} `+
          "as new Atlas editor controls?",
        "The Region Shape, Behaviors, Levels, ID, visibility, geography and public " +
          "name will not change. Previous control-node identities, smoothing " +
          "settings and Blank Wall associations will be replaced.",
        "This does not move the Region back or correct a map offset. Review the " +
          "native boundary visually before confirming."
      ]){const p=document.createElement("p");p.textContent=message;content.appendChild(p);}
      const approved=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Adopt Native Territory Boundary"},
        content,yes:{label:"Adopt Current Native Shape"},rejectClose:false,modal:true});
      if(!approved)return;
      await adoptNativeTerritoryBoundary(scene,plan);
      refresh();ui.notifications.info("Atlas controls now match the authoritative native Region boundary.");
    },
    async configureRegion(scene, regionId) {
      if (!game.user?.isGM || !scene.canUserModify(game.user, "update")) {
        throw new Error("Only a GM can configure Atlas Regions.");
      }
      const region = scene.regions?.get(regionId);
      if (!region || region.parent?.id !== scene.id ||
          !region.canUserModify(game.user, "update")) {
        throw new Error(game.i18n.localize("FVTTATLAS.Regions.Missing"));
      }
      const AtlasRegionConfig=atlasTerrainRegionSheetClass(
        foundry.applications.sheets.RegionConfig);
      const sheet=new AtlasRegionConfig({document:region});
      await sheet.render({force:true});
      sheet.bringToFront?.();
      return sheet;
    },
    async setNativeRegionLink(scene,regionId,shouldLink,refresh) {
      ensureIdle(scene);
      if(shouldLink)await linkAtlasRegion(scene,regionId);
      else await unlinkAtlasRegion(scene,regionId);
      atlasDebug("territory","Native Region Atlas association updated",{
        linked:shouldLink},{level:"verbose"});
      refresh();
      ui.notifications.info(shouldLink?"Native Region linked to Atlas.":
        "Atlas association removed; native Region unchanged.");
    },
    async configureTerritoryCheckpoint(scene,regionId,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||manualFog.paletteOpen||
          manualFog.brush)
        throw Error("Close active Journey and canvas editors before linking a Territory.");
      const region=scene.regions?.get?.(regionId);
      if(!region)throw Error("This native Territory is no longer available.");
      const existing=readTerritoryCheckpointLink(region);
      const atlas=readAtlas(scene);
      const links=territoryCheckpointLinks(scene);
      if(links.some(link=>link.invalid))
        throw Error("Resolve unsupported native Territory checkpoint flags before linking.");
      const territories=listSceneGeography(scene);
      const territory=territories.find(entry=>entry.id===regionId);
      if(!territory?.linked||territory.invalid)
        throw Error("Classify and link this native Territory to Atlas before associating a Map Marker.");
      const selection=territoryCheckpointChoices({territory,checkpoints:atlas.checkpoints??[],
        categoryFor:id=>checkpointCategory(scene,id),links});
      const choices=territoryLinkOptionGroups(selection.candidates,{noneLabel:"No linked Map Marker",
        ownerNameFor:id=>territories.find(entry=>entry.id===id)?.name??id});
      const content=document.createElement("div");
      const intro=document.createElement("p");
      intro.textContent=`Associate ${region.name} with one Atlas Map Marker in this Scene. `+
        "Only Map Markers of the same geographic type are eligible. Exact and " +
        "leading-name matches are suggestions for review, never automatic links. " +
        "Existing links must be removed before reassignment. No native Shapes, " +
        "Journals, discovery or Behaviors will change.";
      content.appendChild(intro);
      const picker=createSettingsGroupedSelect(choices,{name:"checkpointId",
        selectedId:existing?.checkpointId??selection.suggestedId??"",
        ariaLabel:"Atlas Map Marker for native Territory"});
      content.appendChild(picker);
      await guardedSettingsInput({classes:["atlas-cartography"],window:{title:"Link Territory to Map Marker"},
        content,ok:{label:"Review Association"},rejectClose:false,modal:true},async answer=>{
      const targetId=String(answer.checkpointId??"")||null;
      if(targetId!==null&&!selection.candidates.some(candidate=>
          candidate.id===targetId&&!candidate.disabled))
        throw Error("Choose a compatible, available Atlas Map Marker.");
      if(targetId===(existing?.checkpointId??null))return;
      if(existing&&targetId)throw Error("Remove the existing association before selecting another Map Marker.");
      const chosen=atlas.checkpoints?.find(cp=>cp.id===targetId);
      const confirmation=document.createElement("div");
      const message=document.createElement("p");
      message.textContent=chosen?
        `Link native Territory ${region.name} to Map Marker ${chosen.name}?`:
        `Remove the Map Marker association from native Territory ${region.name}?`;
      confirmation.appendChild(message);
      const note=document.createElement("p");
      note.textContent="Only this Region's versioned Atlas association flag changes. " +
        "Native Region geometry, Behaviors, Levels, visibility, Atlas Map Marker " +
        "location, linked Journals and player discovery stay unchanged.";
      confirmation.appendChild(note);
      const approved=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Confirm Territory Association"},
        content:confirmation,yes:{label:chosen?"Link Map Marker":"Remove Association"},
        rejectClose:false,modal:true});
      if(!approved)throw Error("Save was cancelled. Keep editing.");
      await saveTerritoryCheckpointLink(scene,regionId,{checkpointId:targetId,
        expected:existing,expectedName:region.name,expectedAtlasRevision:atlas.revision});
      if(targetId)await closeCheckpointRegionGenerator(scene,targetId);
      refresh();ui.notifications.info(chosen?`Territory linked to ${chosen.name}.`:
        "Territory Map Marker association removed; native Region unchanged.");
      });
    },
    async configureCheckpointTerritory(scene,checkpointId,refresh){
      ensureIdle(scene);
      if(navigation.travelSession||territoryCanvas.session||manualFog.paletteOpen||manualFog.brush)
        throw Error("Close the active Journey and canvas editors before linking a Map Marker.");
      const atlas=readAtlas(scene),checkpoint=atlas.checkpoints?.find(cp=>cp.id===checkpointId);
      if(!checkpoint)throw Error("This Map Marker is no longer available.");
      const links=territoryCheckpointLinks(scene);
      if(links.some(link=>link.invalid))
        throw Error("Resolve unsupported native Territory checkpoint flags before linking.");
      const current=links.find(link=>link.link?.checkpointId===checkpointId);
      const candidates=listSceneGeography(scene).filter(entry=>entry.linked&&!entry.invalid&&
        entry.geography&&scene.regions?.get?.(entry.id)?.getFlag?.(MODULE_ID,"generatedRegion")==null);
      const checkpointKind=checkpointCategory(scene,checkpointId);
      const selection=checkpointTerritoryChoices({checkpoint,
        kind:checkpointKind,territories:candidates,links});
      const choices=territoryLinkOptionGroups(selection.candidates,{noneLabel:"No linked Territory",
        ownerNameFor:id=>atlas.checkpoints?.find(cp=>cp.id===id)?.name??id});
      const content=document.createElement("div");
      const note=document.createElement("p");
      note.textContent=`Link Map Marker ${checkpoint.name} to a manually authored geographic `+
        `Territory of type ${checkpointKind}. `+
        "All same-type Territories are listed, including unavailable ones. " +
        "Exact and leading-name matches are suggestions only; nothing is linked " +
        "automatically. Unlink an existing association before switching.";
      content.appendChild(note);
      content.appendChild(createSettingsGroupedSelect(choices,{name:"regionId",
        selectedId:current?.regionId??selection.suggestedId??"",
        ariaLabel:"Geographic Territory for Atlas Checkpoint"}));
      await guardedSettingsInput({classes:["atlas-cartography"],window:{title:"Link Map Marker to Territory"},
        content,ok:{label:"Review Association"},rejectClose:false,modal:true},async answer=>{
      const regionId=String(answer.regionId??"")||null;
      if(regionId!==null&&!selection.candidates.some(candidate=>
          candidate.id===regionId&&!candidate.disabled))
        throw Error("Choose a compatible, available native geographic Territory.");
      if(regionId===(current?.regionId??null))return;
      if(current&&regionId)throw Error("Remove the existing association before selecting another Territory.");
      const region=scene.regions?.get?.(regionId??current?.regionId);
      if(!region)throw Error("The native Territory no longer exists.");
      const prior=readTerritoryCheckpointLink(region);
      const confirmation=document.createElement("div");
      const question=document.createElement("p");
      question.textContent=regionId?
        `Associate Checkpoint ${checkpoint.name} with Territory ${region.name}?`:
        `Remove the link between Map Marker ${checkpoint.name} and Territory ${region.name}?`;
      confirmation.appendChild(question);
      const warning=document.createElement("p");
      warning.textContent="Only the native Territory's Atlas identity flag changes. " +
        "Checkpoint and Region names, Journal links, player visibility, " +
        "native Shapes and Behaviors are preserved.";
      confirmation.appendChild(warning);
      if(!await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Confirm Geographic Association"},
        content:confirmation,yes:{label:regionId?"Link Territory":"Remove Association"},
        rejectClose:false,modal:true}))throw Error("Save was cancelled. Keep editing.");
      await saveTerritoryCheckpointLink(scene,region.id,{checkpointId:regionId?checkpointId:null,
        expected:prior,expectedName:region.name,expectedAtlasRevision:atlas.revision});
      if(regionId)await closeCheckpointRegionGenerator(scene,checkpointId);
      refresh();ui.notifications.info(regionId?`${checkpoint.name} linked to ${region.name}.`:
        `${checkpoint.name} Territory association removed.`);
      });
    },
    async smoothNativeRegion(scene,regionId,refresh) {
      ensureIdle(scene);
      if(navigation.travelSession)
        throw Error("Finish or safely end the active Journey before changing native territory boundaries.");
      const choice=document.createElement("div");
      const intro=document.createElement("p");
      intro.textContent="Round an existing manually drawn native polygon. " +
        "This changes the border and may create gaps against neighboring Regions. " +
        "Do not smooth a shared border independently until Atlas's paired-edge editor is available. " +
        "Small polygons use Chaikin corner cutting; detailed polygons use a " +
        "bounded vertex-preserving pass (up to 2,048 native vertices). " +
        "Repeat smoothing can still shrink land area; inspect the preview each time.";
      choice.appendChild(intro);
      choice.appendChild(createSettingsSelect([["1","Gentle · one smoothing pass"],
        ["2","Moderate · two smoothing passes"]],
      {name:"passes",ariaLabel:"Boundary smoothing strength"}));
      await guardedSettingsInput({classes:["atlas-cartography"],window:{title:"Atlas · Smooth native Region"},
        content:choice,ok:{label:"Preview Boundary"},rejectClose:false,modal:true},async input=>{
      const passes=Number(input.passes);
      const view=globalThis.canvas;
      if(!view?.ready||view.scene?.id!==scene.id)
        throw Error("Open this Scene on the canvas to preview the Region.");
      let plan;
      try {plan=planNativeRegionSmoothing(scene,regionId,passes);}
      catch(error){
        atlasDebug("territory","Native boundary smoothing preview rejected",{
          reason:error.message},{level:"verbose"});
        throw error;
      }
      const confirmation=document.createElement("div");
      for(const line of ["Region: "+plan.regionName,
        "Orange: current polygon boundary. Green: proposed smoothed boundary.",
        `Method: ${plan.smoothingMode}; ${plan.sourceVertexCount} → `+
          `${plan.resultVertexCount} vertices; estimated area change: `+
          `${plan.areaChangePercent}%.`,
        "No neighboring Region will be modified. Gaps or overlaps with adjacent territories " +
          "may change. Use Cancel if this Region shares an exact political border.",
        "Save changes only to this Region's native Shapes. Its ID, flags, " +
          "Behaviors, name, Levels, elevation and visibility will remain unchanged."]){
        const p=document.createElement("p");p.textContent=line;confirmation.appendChild(p);
      }
      roadCanvas.showTerritoryBoundaryPreview(scene,plan);
      try {
        const approved=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Confirm smoothed boundary"},
          content:confirmation,yes:{label:"Save Smoothed Border"},
          rejectClose:false,modal:true});
        if(!approved)throw Error("Save was cancelled. Keep editing.");
        if(!roadCanvas.isRegionPreviewActive(scene,plan))
          throw Error("The canvas preview changed; reopen the boundary editor.");
        try {await saveNativeRegionSmoothing(scene,plan);}
        catch(error){
          atlasDebug("territory","Native boundary smoothing save rejected",{
            reason:error.message},{level:"verbose"});
          throw error;
        }
        refresh();ui.notifications.info("Native Region boundary smoothed; other Regions and Behaviors preserved.");
      }finally{roadCanvas.clearRegionPreview();}
      });
    },
    async reconcileTerritoryBorders(scene,refresh){
      ensureIdle(scene);
      if(navigation.travelSession)
        throw Error("Finish or safely end the active Journey before reconciling native Territory boundaries.");
      const view=globalThis.canvas;
      if(!view?.ready||view.scene?.id!==scene.id)
        throw Error("Open this Scene on the canvas to analyze its native Territory boundaries.");
      let analysis;
      try{analysis=analyzeSceneTerritoryBorders(scene);}
      catch(error){
        atlasDebug("territory","Peer boundary analysis rejected",{reason:error.message},
          {level:"verbose"});throw error;
      }
      const choose=document.createElement("div");
      const description=document.createElement("p");
      description.textContent=`Analyzed ${analysis.comparedPairs} peer pairs. `+
        `${analysis.overlaps.length} overlapping pair(s); `+
        `${analysis.nearby.length} nearby boundary pair(s) (possible gaps); `+
        `${analysis.unsupportedPairs} unsupported pair(s). `+
        "Nested Continents and settlements and road-generated corridor Regions are excluded. " +
        "An overlap correction preserves one Region and trims only the other; " +
        "native Shapes and Behaviors remain unchanged until you explicitly confirm.";
      choose.appendChild(description);
      if(analysis.nearby.length){
        const nearby=document.createElement("p");
        nearby.textContent="Nearby borders to inspect in native Foundry (no automatic gap-fill): "+
          analysis.nearby.slice(0,8).map(pair=>pair.firstName+" / "+
            pair.secondName+` (${pair.distancePixels}px)`).join(" · ");
        choose.appendChild(nearby);
      }
      if(!analysis.overlaps.length){
        ui.notifications.info("No supported overlapping geographic peers detected. Review nearby/gap hints in the boundary analysis dialog.");
        await DialogV2.input({classes:["atlas-cartography"],window:{title:"Atlas · Territory Boundary Analysis"},
          content:choose,ok:{label:"Close"},rejectClose:false,modal:true});
        return;
      }
      const gridConflicts=analysis.overlaps.filter(pair=>pair.canTrim===false);
      if(gridConflicts.length){
        const warning=document.createElement("p");
        warning.textContent=`${gridConflicts.length} pair(s) contain native painted grid cells. `+
          "A polygon trim is not safe for Grid Shapes. Use the Atlas Territory " +
          "boundary editor to remove or transfer the conflicting cells.";
        choose.appendChild(warning);
      }
      const options=analysis.overlaps.filter(pair=>pair.canTrim!==false).flatMap(pair=>[
        [`${pair.secondId}|${pair.firstId}`,
          `Keep ${pair.firstName}; trim ${pair.secondName} · ${pair.smallerCoveragePercent}% of smaller Region overlaps`],
        [`${pair.firstId}|${pair.secondId}`,
          `Keep ${pair.secondName}; trim ${pair.firstName} · ${pair.smallerCoveragePercent}% of smaller Region overlaps`]
      ]);
      if(!options.length){
        await DialogV2.input({classes:["atlas-cartography"],window:{title:"Atlas · Territory Boundary Analysis"},
          content:choose,ok:{label:"Close"},rejectClose:false,modal:true});
        return;
      }
      choose.appendChild(createSettingsSelect(options,{name:"direction",
        ariaLabel:"Select the protected Territory and the Territory to trim"}));
      const selection=await DialogV2.input({classes:["atlas-cartography"],window:{title:"Atlas · Analyze Territory Borders"},
        content:choose,ok:{label:"Preview one-sided correction"},
        rejectClose:false,modal:true});
      if(!selection)return;
      const chosen=options.find(item=>item[0]===selection.direction);
      if(!chosen)throw Error("Select an available Territory pair; retry the analysis.");
      const [trimId,keepId]=chosen[0].split("|");
      let plan;
      try{plan=planNativeTerritoryTrim(scene,trimId,keepId);}
      catch(error){
        atlasDebug("territory","Peer border trim preview rejected",{reason:error.message},
          {level:"verbose"});throw error;
      }
      const confirm=document.createElement("div");
      for(const line of [
        `Protected Region (blue): ${plan.keepName} — no changes.`,
        `Trimmed Region: ${plan.trimName} — orange original, green proposed.`,
        `Native overlap removed: ${plan.overlapPercent}% of the trimmed Region; `+
          `area change: -${plan.removedPercent}%; vertices: `+
          `${plan.sourceVertices} → ${plan.resultVertices}.`,
        "Only one existing native Region Shape is updated after confirmation. " +
          "Its ID, Atlas flags, native Behaviors, Levels, visibility and name are preserved.",
        "Complex splits, holes, large losses and stale native boundaries are refused. " +
          "Inspect the proposed seam closely at different zoom levels. " +
          "This operation cannot fill unrelated gaps; use native Region editing for them."
      ]){const p=document.createElement("p");p.textContent=line;confirm.appendChild(p);}
      roadCanvas.showTerritoryTrimPreview(scene,plan);
      try{
        const approved=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Confirm one-sided Territory correction"},
          content:confirm,yes:{label:"Save Trimmed Native Border"},
          rejectClose:false,modal:true});
        if(!approved)return;
        if(!roadCanvas.isRegionPreviewActive(scene,plan))
          throw Error("The canvas preview changed. Reopen the Territory analysis.");
        try{await saveNativeTerritoryTrim(scene,plan);}
        catch(error){
          atlasDebug("territory","Peer border trim save rejected",{reason:error.message},
            {level:"verbose"});throw error;
        }
        refresh();ui.notifications.info("One native Territory border trimmed; protected Region and Behaviors preserved.");
      }finally{roadCanvas.clearRegionPreview();}
    },
    async configurePublicTerritory(scene, refresh, directRegionId=null) {
      if(!game.user?.isGM||!scene.canUserModify?.(game.user,"update"))
        throw Error("Only a Scene-authorized GM can publish territory names.");
      const entries=listPublicTerritorySettings(scene);
      if(!entries.length)throw Error("Create a native Scene Region first.");
      let regionId=directRegionId;
      if(!regionId){
        const choose=document.createElement("div");
        const intro=document.createElement("p");
        intro.textContent="Select the native Region whose public Journey name you want to edit.";
        choose.appendChild(intro);
        choose.appendChild(createSettingsSelect(entries.map(item=>[
          item.id,item.name+(item.label?" · Public: "+item.label:"")+
            (item.invalid?" · Invalid flag":"")]),
        {name:"regionId",ariaLabel:"Region to use for public journey narration"}));
        const chosen=await DialogV2.input({classes:["atlas-cartography"],window:{title:"Select public territory"},
          content:choose,ok:{label:"Edit public name"},rejectClose:false});
        if(!chosen)return;
        regionId=String(chosen.regionId??"");
      }
      if(!entries.some(item=>item.id===regionId))
        throw Error("Choose an existing Scene Region.");
      const region=scene.regions.get(regionId);
      if(!region||region.parent?.id!==scene.id||
          !region.canUserModify?.(game.user,"update"))
        throw Error("That native Region is no longer editable. Refresh Atlas.");
      const expected=readPublicTerritory(region); // Reject unsupported future flags.
      const expectedName=region.name,expectedHidden=region.hidden===true;
      const form=createPublicTerritoryForm({nativeName:region.name,
        published:expected,hidden:expectedHidden});
      await guardedSettingsInput({classes:["atlas-cartography"],window:{title:atlasSettingsTitle("Public Territory",region.name)},
        content:form,ok:{label:"Save public territory setting"},
        rejectClose:false,modal:true},async result=>{
      const enabled=result.publish===true||
        result.publish==="true"||result.publish==="on";
      await savePublicTerritory(scene,regionId,{enabled,
        label:String(result.publicName??""),expected,expectedName,expectedHidden});
      atlasDebug("territory","Public Territory label saved",{
        enabled,changed:Boolean(expected?.enabled)!==enabled ||
          (enabled&&expected?.label!==String(result.publicName??""))
      },{level:"verbose"});
      refresh();
      ui.notifications.info(enabled?"Public territory label saved.":
        "Public territory label disabled.");
      });
    },
    async configureTerritorySharing(scene,regionId,refresh){
      if(!game.user?.isGM||!scene.canUserModify?.(game.user,"update"))
        throw Error("Only a Scene-authorized GM may share Territory boundaries.");
      const region=scene.regions?.get?.(regionId);
      if(!region||region.parent?.id!==scene.id||
          !region.canUserModify?.(game.user,"update"))
        throw Error("The native Territory is no longer editable.");
      const expected=readPlayerTerritorySharing(region);
      const expectedName=region.name,expectedHidden=region.hidden===true;
      const enable=!expected;
      const approved=await confirmAtlasVisibilityChange({kind:"territory",
        name:region.name,show:enable});
      if(!approved)return;
      if(!game.user?.isGM||!scene.canUserModify?.(game.user,"update"))
        throw Error("Only a Scene-authorized GM may share Territory boundaries.");
      await savePlayerTerritorySharing(scene,regionId,{visible:enable,expected,
        expectedName,expectedHidden});
      atlasLayers.refresh();refresh();
      ui.notifications.info(enable?"Territory boundary shared with players.":
        "Territory boundary hidden from players.");
    },
    async configureGeography(scene,refresh,regionId) {
      ensureIdle(scene);
      if (!game.user?.isGM || !scene.canUserModify?.(game.user,"update"))
        throw Error("Only a Scene-authorized GM can classify territories.");
      const region=scene.regions?.get(regionId);
      if (!region || region.parent?.id!==scene.id ||
          !region.canUserModify?.(game.user,"update"))
        throw Error("The Region is no longer editable. Refresh Atlas.");
      const entries=listSceneGeography(scene);
      if (!entries.some(entry=>entry.id===regionId&&entry.linked&&!entry.invalid))
        throw Error("Link a valid native Region to Atlas before assigning geography.");
      const expected=readRegionGeography(region);
      const expectedName=region.name,expectedHidden=region.hidden===true;
      const content=buildTerritoryGeographyForm({region,current:expected,
        territories:entries,roads:readAtlas(scene).roads??[]});
      await guardedSettingsInput({classes:["atlas-cartography"],window:{title:atlasSettingsTitle("Geographic Territory",region.name)},
        content,ok:{label:"Review and Save Geography"},rejectClose:false,modal:true},async result=>{
      const next=geographyFromForm(result,expected);
      const confirmation=document.createElement("div");
      const message=document.createElement("p");
      message.textContent=next ?
        `Save ${region.name} as ${next.kind}`+
          (next.parentRegionId?" under the selected parent territory":" as a root territory")+
          `? Road membership will be inferred by geometry with ${Object.keys(next.roadOverrides).length} manual corrections. `+
          "Native Region geometry, Behaviors and Journey labels will not change." :
        `Remove the Atlas geographic classification and Road corrections from ${region.name}? `+
          "The native Region and its public Journey name will be preserved.";
      confirmation.appendChild(message);
      const confirmed=await DialogV2.confirm({classes:["atlas-cartography"],window:{title:"Confirm Atlas geography"},
        content:confirmation,
        rejectClose:false,modal:true});
      if (!confirmed)throw Error("Save was cancelled. Keep editing.");
      const changed=await saveRegionGeography(scene,regionId,{next,expected,
        expectedName,expectedHidden});
      atlasDebug("territory","Atlas geography classification reviewed",{
        changed,kind:next?.kind??"unclassified",
        hasParent:Boolean(next?.parentRegionId),
        manualRoadCorrections:Object.keys(next?.roadOverrides??{}).length
      },{level:"verbose"});
      if (changed) ui.notifications.info("Atlas geographic classification saved.");
      refresh();
      });
    },
    finish: () => roadCanvas.finish(),
    cancel: () => roadCanvas.requestDraftClose(),
    select: async (scene, id) => {
      await centerAtlasOn(scene,id);
    },
    async rename(scene, road, refresh) {
      ensureIdle(scene);
      const revision = readAtlas(scene).revision;
      const content = document.createElement("div");
      const input = document.createElement("input");
      input.name = "roadName";
      input.type = "text";
      input.maxLength = 120;
      input.setAttribute("value", road.name);
      input.setAttribute("maxlength", "120");
      input.setAttribute("required", "");
      content.appendChild(input);
      await guardedSettingsInput({classes:["atlas-cartography"],
        window: { title: game.i18n.localize("FVTTATLAS.Roads.Rename") },
        content,
        ok: { label: game.i18n.localize("FVTTATLAS.Roads.SaveName") },
        rejectClose: false
      },async data=>{
      await saveRenamedRoad(scene, {
        roadId: road.id, segmentId: road.id,
        name: String(data.roadName ?? ""), expectedRevision: revision
      });
      roadCanvas.refresh();
      refresh();
      ui.notifications.info(game.i18n.localize("FVTTATLAS.Roads.Renamed"));
      });
    },
    async remove(scene, road, refresh) {
      ensureIdle(scene);
      const atlas=readAtlas(scene),revision=atlas.revision;
      const checkpoints=atlas.checkpoints?.filter(item=>item.roadId===road.id)??[];
      const terrainGroups=roadDeletionTerrainGroups(scene,atlas,road.id);
      const {deletable,retained}=terrainGroups;
      // Show exactly what the GM is about to delete on the active map.
      await centerAtlasOn(scene,road.id);
      const shell=document.createElement("div");
      const intro=document.createElement("p");
      intro.textContent="Delete \""+road.name+"\"? This removes its saved road geometry and settings. This cannot be undone.";
      shell.appendChild(intro);
      const checkbox=(key,title,names)=>{
        if(!names.length)return;
        const section=document.createElement("div");
        const note=document.createElement("p");
        note.textContent=title+" ("+names.length+"):";
        section.appendChild(note);
        const list=document.createElement("ul");
        for(const name of names){
          const item=document.createElement("li");item.textContent=name;list.appendChild(item);
        }
        section.appendChild(list);
        const label=document.createElement("label");
        const input=document.createElement("input");
        input.type="checkbox";input.name=key;
        label.append(input,document.createTextNode(" I confirm deleting these "+title.toLowerCase()+"."));
        section.appendChild(label);shell.appendChild(section);
      };
      checkbox("deleteCheckpoints","Linked Map Markers",checkpoints.map(item=>item.name));
      checkbox("deleteRegions","Unmodified generated Terrain owned by this Road (will be deleted)",deletable.map(item=>item.name));
      if(retained.length){
        const note=document.createElement("p");
        note.textContent="Terrain covering this Road but owned elsewhere, hand-edited or unresolved (will stay; out of date):";
        shell.appendChild(note);
        const list=document.createElement("ul");
        for(const item of retained){
          const li=document.createElement("li");
          li.textContent=item.name+(item.modified?" (hand edited)":item.invalid?" (unresolved)":" (different Road owner)");
          list.appendChild(li);
        }
        shell.appendChild(list);
      }
      const content=document.createElement("div");content.appendChild(shell);
      const result=await DialogV2.input({classes:["atlas-cartography"],
        window: { title: "Delete Road — "+road.name },
        content,ok:{label:"Delete Road and Confirmed Items",default:false},
        buttons:[{action:"cancel",label:"Cancel",default:true,callback:()=>null}],
        rejectClose: false,modal: true
      });
      if(!result)return;
      if(typeof result!=="object")return;
      const checked=key=>result[key]===true || result[key]==="on";
      if(checkpoints.length && !checked("deleteCheckpoints"))
        throw new Error("Check the linked Map Marker confirmation to delete this road.");
      if(deletable.length && !checked("deleteRegions"))
        throw new Error("Check the generated Region confirmation to delete this road.");
      // Refuse stale decisions, even if another GM changed a Region while the
      // dialog was open. The Scene flag write itself is revision-checked.
      const latest=roadDeletionTerrainGroups(scene,readAtlas(scene),road.id);
      if(!sameRoadDeletionTerrainGroups(terrainGroups,latest))
        throw new Error("The road Regions changed while confirming. Reopen Delete Road.");
      await saveRemovedRoad(scene, { roadId: road.id, segmentId: road.id,
        expectedRevision: revision,removeCheckpoints:checkpoints.length>0,
        deleteRegionIds:deletable.map(item=>item.id) });
      if(deletable.length) {
        try {
          await deleteConfirmedRoadTerrain(scene,road.id,deletable);
        } catch(error) {
          roadCanvas.refresh();refresh();
          throw new Error("Road deletion was saved, but some generated Regions may remain. Review native Scene Regions. "+(error.message||String(error)));
        }
      }
      roadCanvas.refresh();
      refresh();
      ui.notifications.info("Road deleted with "+checkpoints.length+
        " Map Marker(s) and "+deletable.length+" generated Region(s).");
      return true;
    }
  };
}

/** Confirm grid remapping before an edit can strand existing image-relative cell centers. */
function atlasGridChangeNotice(scene, change, options) {
  if (!game.user?.isGM || options?.atlasGridChangeConfirmed === true) return;
  const nextType = change?.grid?.type ?? change?.["grid.type"];
  const nextSize = change?.grid?.size ?? change?.["grid.size"];
  const typeChanged = nextType !== undefined && Number(nextType) !== Number(scene.grid?.type);
  const sizeChanged = nextSize !== undefined && Number(nextSize) !== Number(scene.grid?.size);
  if (!typeChanged && !sizeChanged) return;
  const state = readManualFog(scene);
  if (!state.revealed.length && !state.hidden.length) return;
  const expectedType = scene.grid?.type, expectedSize = scene.grid?.size;
  const updated = foundry.utils.deepClone(change);
  // Hooks are synchronous: cancel this attempt and initiate a confirmed update later.
  void Promise.resolve().then(async () => {
    const content = document.createElement("div");
    const warning = document.createElement("p");
    warning.textContent =
      "Atlas has " + state.revealed.length + " revealed and " +
      state.hidden.length + " manually hidden cells saved on the current grid. " +
      "Changing its type or cell size changes the cell centers: existing Atlas " +
      "exploration will remain saved, but it may no longer appear revealed. " +
      "There is no automatic hex/square conversion in this version. " +
      "Cancel to preserve the current visible exploration; proceed only after making a backup.";
    content.appendChild(warning);
    const approved = await foundry.applications.api.DialogV2.confirm({classes:["atlas-cartography"],
      window:{title:"Atlas exploration — grid change warning"},
      content, yes:{label:"Change Grid Anyway"}, rejectClose:false, modal:true
    });
    if (!approved) return;
    if (scene.grid?.type !== expectedType || scene.grid?.size !== expectedSize) {
      ui.notifications.warn("The Scene grid changed while the warning was open. Review it again.");
      return;
    }
    await scene.update(updated, {...options, atlasGridChangeConfirmed:true});
  }).catch(error => ui.notifications.error("Atlas grid warning: " + (error.message || String(error))));
  return false;
}

/** Road writer invokes these dialogs at Save, never while dragging. */
async function reviewRoadTerrainChange(context){
 const DialogV2=foundry.applications.api.DialogV2;
 const confirm=async(phase,changes)=>{
   const deletingRoad=changes.some(item=>item.kind==="delete-road");
   const content=document.createElement("div");
   const note=document.createElement("p");
   note.textContent=phase==="after"?"Update the attached Terrain too?":
     deletingRoad?
       context.deleteRegionIds?.length?
         "Only the explicitly confirmed unmodified generated Terrain owned by this Road will be deleted. Other affected Terrain stays and is marked out of date.":
         "Affected native Terrain Regions will stay and be marked out of date.":
       "Changing these Terrain anchors may stop the attached Terrain from following its saved anchor or Road. Native Regions stay unchanged; Terrain that no longer matches is marked out of date.";
   content.appendChild(note);
   const list=document.createElement("ul");
   for(const item of changes){
     const li=document.createElement("li");li.textContent=item.name+(context.deleteRegionIds?.includes(item.regionId)?" (delete)":deletingRoad?" (retain)":"");
     list.appendChild(li);
   }
   content.appendChild(list);
   return await DialogV2.confirm({classes:["atlas-cartography"],
     window:{title:phase==="after"?"Review attached Terrain":
       deletingRoad?"Delete Road with Terrain?":"Review Terrain anchors?"},
     content,
     yes:{label:phase==="after"?"Update Terrain":
       deletingRoad?"Delete Road":"Confirm"},
     no:{label:phase==="after"?"Leave Terrain":"Cancel"},
     rejectClose:false,modal:true});
 };
 const regenerate=async(scene,impact)=>{
   const entry=listGeneratedRegions(scene).find(item=>item.id===impact.regionId);
   if(!entry||entry.invalid||!entry.metadata)
     throw Error("unresolved generated Terrain metadata");
   if(entry.modified)throw Error("native Terrain shapes were hand edited");
   const meta=entry.metadata;
   if(meta.schemaVersion===2){
     const result=await previewAndRegenerateTerrainV2(scene,entry,{committedRoadRevision:context.next.revision});
     if(!result)throw Error("Regeneration cancelled; Terrain left unchanged");
     return;
   }
   const plan=planSceneGeneratedRegion(scene,{
     kind:meta.kind,roadId:meta.roadId,
     checkpointId:meta.checkpointIds[0],
     endCheckpointId:meta.kind==="corridor"?meta.checkpointIds[1]:null,
     widthCells:meta.widthCells
   });
   await saveGeneratedNativeRegion(scene,plan,{regenerate:true});
 };
 return runTerrainRoadReview(context,{confirm,regenerate,
   readRevision:scene=>readAtlas(scene).revision,
   notify:({updated,skipped,left})=>{
     if(left.length)ui.notifications.info("Road saved. Terrain left out of date: "+
       left.join(", "));
     else ui.notifications.info("Terrain review — Updated: "+
       (updated.join(", ")||"none")+"; Skipped: "+
       (skipped.join(", ")||"none"));
   }});
}

Hooks.once("init", () => {
  setTerrainRoadReviewHandler(reviewRoadTerrainChange);
  registerAtlasDebugSettings();
  atlasLayers.register();
  registerNavigationWorldSettings({onPlaybackChange:()=>{
    if(navigation.active)void navigation.render(true);
  }});
  game.settings.register(MODULE_ID, "hiddenOverlayHatching", {
    name: "GM Hidden-Item Hatching",
    hint: "Draw subtle burgundy diagonal hatching over GM-visible Roads and Map Markers that players have not discovered. Never shown to players.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => roadCanvas.refresh()
  });
  game.settings.register(MODULE_ID, ATLAS_MEASURING_UNITS_SETTING, {
    name: "Atlas Measuring Units",
    hint: "Use the game system's distance setting (D&D 5e: Use Metric Length Units), "+
      "or override Atlas measurements across travel, navigation, exploration and elevations. "+
      "Only presentation changes: saved Scene coordinates, routes and elevations keep their native units.",
    scope: "world", config: true, type: String,
    choices: {...ATLAS_MEASURING_UNITS_CHOICES},default:"system",
    onChange: () => {roadCanvas.refresh();if(navigation.active)void navigation.render(true);}
  });
  // Keep the historical World setting registered for backwards compatibility.
  // New views consult Atlas Measuring Units; the old value is never deleted.
  game.settings.register(MODULE_ID, "elevationUnits", {
    name: "Atlas Elevation Units (legacy)",
    hint: "Retained for existing Worlds; Atlas Measuring Units now controls display.",
    scope: "world", config: false, type: String,
    choices: { metric: "Meters (metric)", imperial: "Feet (imperial)" },default:"metric"
  });
  registerManualBrushSettings();
  registerWorldTravelPresets();
  registerWorldCheckpointPresets();
  registerTerritoryPresets(()=>atlasLayers.refresh());
  registerTerritoryPresetMenu();
  registerWorldRoadAppearance(() => roadCanvas.refresh());
  const roadActions = actions();
  // Territory Settings delegates to existing Road/Map Marker editors and the
  // authoritative native RegionDocument. No parallel delete or preset store.
  roadActions.saveTerritoryPreset=async(scene,regionId)=>{
    const user=game.user;
    if(!user?.isGM||!scene?.canUserModify?.(user,"update"))
      throw Error("Only a Scene-authorized GM may save World Territory presets.");
    const region=scene.regions?.get?.(regionId);
    if(!region||region.parent?.id!==scene.id||!region.canUserModify?.(user,"update"))
      throw Error("The Territory is no longer editable.");
    const kind=readRegionGeography(region)?.kind;
    const appearance=readTerritoryAppearance(region);
    if(!kind||!appearance)
      throw Error("Choose the Territory kind and Save its Appearance before saving a World preset.");
    const expected=readTerritoryPresets();
    const next={...expected,presets:{...expected.presets,[kind]:appearance}};
    const content=document.createElement("div");
    const paragraph=document.createElement("p");
    paragraph.textContent="Replace the World "+kind+" Territory appearance preset with the saved Appearance of "+region.name+"? Existing Territories remain unchanged.";
    content.appendChild(paragraph);
    const confirm=await foundry.applications.api.DialogV2.confirm({
      classes:["atlas-cartography"],window:{title:"Save Territory as preset"},
      content,yes:{label:"Save World preset"},rejectClose:false,modal:true
    });
    if(!confirm)return false;
    if(!game.user?.isGM||!scene.canUserModify?.(game.user,"update")||
       scene.regions?.get?.(regionId)!==region||
       readRegionGeography(region)?.kind!==kind||
       JSON.stringify(readTerritoryAppearance(region))!==JSON.stringify(appearance))
      throw Error("Territory changed during preset confirmation. Review and retry.");
    await saveTerritoryPresets(expected,next);
    ui.notifications.info("World "+kind+" Territory appearance preset saved.");
    return true;
  };
  roadActions.openRoadSettings=(scene,road,refresh)=>roadActions.editRoadAppearance(scene,road,refresh);
  roadActions.locateRoad=(scene,roadId)=>centerAtlasOn(scene,roadId);
  roadActions.deleteTerritory=async(scene,regionId,refresh)=>{
    ensureIdle(scene);
    const user=game.user;
    if(!user?.isGM||!scene?.canUserModify?.(user,"update"))
      throw Error("Only a Scene-authorized GM can delete Territories.");
    if(navigation.travelSession||navigation.recoverableJourney||territoryCanvas.session||
       manualFog.paletteOpen||manualFog.brush||territoryBatchFor(scene)||
       readPendingTerritoryCellTransfer(scene))
      throw Error("Finish the Journey, recovery or active canvas operation before deleting a Territory.");
    const region=scene.regions?.get?.(regionId);
    if(!region||region.parent?.id!==scene.id||!region.canUserModify?.(user,"delete"))
      throw Error("This native Territory is no longer deletable.");
    if(listGeneratedRegions(scene).some(entry=>entry.id===regionId))
      throw Error("Atlas-generated Road Regions cannot be deleted as Territories.");
    if(listSceneGeography(scene).some(entry=>entry.id!==regionId&&
       entry.geography?.parentRegionId===regionId))
      throw Error("Reassign dependent child Territories before deleting this parent.");
    const originalName=region.name;
    const originalShapes=JSON.stringify(Array.from(region.shapes??[],shape=>shape.toObject?.()??shape));
    // Compare the complete native document when its public serialization exists:
    // concurrent color, flag, Behavior or elevation edits must not be deleted
    // under an earlier confirmation.
    const documentSnapshot=JSON.stringify(region.toObject?.()??{
      name:region.name,hidden:region.hidden,color:nativeRegionColorHex(region.color),
      shapes:Array.from(region.shapes??[],shape=>shape.toObject?.()??shape),
      flags:region.flags,behaviors:region.behaviors
    });
    const content=document.createElement("div");
    for(const line of [
      "Delete native Territory: "+originalName+"?",
      "This removes its native Region Shapes, Behaviors and Atlas Region flags.",
      "Roads and Map Markers remain separate and will not be deleted."
    ]){const paragraph=document.createElement("p");paragraph.textContent=line;content.appendChild(paragraph);}
    const confirmed=await foundry.applications.api.DialogV2.confirm({
      classes:["atlas-cartography"],window:{title:"Delete Territory"},
      content,yes:{label:"Delete Territory"},rejectClose:false,modal:true
    });
    if(!confirmed)return false;
    ensureIdle(scene);
    if(!game.user?.isGM||!scene.canUserModify?.(game.user,"update")||
       scene.regions?.get?.(regionId)!==region||region.name!==originalName||
       JSON.stringify(Array.from(region.shapes??[],shape=>shape.toObject?.()??shape))!==originalShapes||
       JSON.stringify(region.toObject?.()??{
         name:region.name,hidden:region.hidden,color:nativeRegionColorHex(region.color),
         shapes:Array.from(region.shapes??[],shape=>shape.toObject?.()??shape),
         flags:region.flags,behaviors:region.behaviors
       })!==documentSnapshot||
       !region.canUserModify?.(game.user,"delete")||readPendingTerritoryCellTransfer(scene)||
       navigation.travelSession||navigation.recoverableJourney||territoryCanvas.session||
       territoryBatchFor(scene)||listSceneGeography(scene).some(entry=>
         entry.id!==regionId&&entry.geography?.parentRegionId===regionId))
      throw Error("Territory changed while awaiting confirmation. Reopen Settings and review.");
    const links=readAtlasJournalLinks(scene);
    await region.delete();
    try{await saveAtlasJournalLink(scene,{kind:"territory",id:regionId,source:null,expected:links});}
    catch(error){ui.notifications.warn("Territory deleted; orphaned Journal association requires review: "+error.message);}
    refresh?.();
    ui.notifications.info("Territory deleted.");
    return true;
  };

  // Workspace Navigation is only a launcher of the existing authoritative
  // Journey controller. Opening a panel never approves movement or World time.
  roadActions.openNavigation=async scene=>{
    if(!game.user?.isGM||!scene?.canUserModify?.(game.user,"update"))
      throw Error("Only a Scene-authorized GM can open Atlas Navigation.");
    if(!canvas?.ready||canvas.scene?.id!==scene.id)
      throw Error("Open this Scene on the canvas before navigating.");
    if(navigation.active){
      if(navigation.scene?.id!==scene.id)
        throw Error("A Journey is already active on another Scene.");
      if(!navigation.rendered)await navigation.render(true);
      else navigation.bringToFront?.();
      return;
    }
    if(roadCanvas.getDraft(scene))
      throw Error("Save or cancel the Road/Checkpoint editor before navigating.");
    manualFog.setBrush(null);
    fogPalette.close();
    navigation.activate();
  };
  // Atlas Workspace and its older Travel shortcut launch the same GM World
  // editors registered under module settings; no Scene flags or duplicate stores.
  const presetEditors={markers:AtlasCheckpointPresetSettings,territories:AtlasTerritoryPresetSettings,
    transport:AtlasTransportationSettings,surfaces:AtlasTravelPresetSettings};
  roadActions.openWorldPresetEditor=async (kind,category,presetId)=>{
    if(!game.user?.isGM)throw Error("Only a GM may open World preset editors.");
    const Editor=presetEditors[kind];
    if(!Editor)throw Error("Unknown World preset editor.");
    const existing=Editor.focusOpen();
    if(existing)return existing;
    const app=new Editor();
    if(category){
      app.activeCategory=category;app.focusPresetId=presetId;
      if(kind==="surfaces"&&presetId)app.activeView="terrain";
    }
    const opened=await app.render(true);
    opened.bringToFront?.();
    return opened;
  };
  roadActions.openWorldTravelSettings=()=>
    roadActions.openWorldPresetEditor("transport");
  atlasLayers.configureRegion=(scene,regionId)=>roadActions.configureRegion(scene,regionId);
  atlasLayers.configureSharing=(scene,regionId,refresh)=>
    roadActions.configureTerritorySharing(scene,regionId,refresh);
  roadActions.openAtlasWorkspace = scene => openAtlasSceneWorkspace(scene,roadActions);
  roadCanvas.setShortcutHandler((scene, target) => {
    ensureIdle(scene);
    const atlas = readAtlas(scene);
    const refresh = () => refreshAtlasWorkspaceFromAuthoring(scene);
    if (target.kind === "checkpoint") {
      const checkpoint = atlas.checkpoints?.find(c => c.id === target.id);
      if (checkpoint) return roadActions.editCheckpointAppearance(scene, checkpoint, refresh);
    } else if (target.kind === "road") {
      const road = atlas.roads?.find(r => r.id === target.id);
      if (road) return roadActions.editRoadAppearance(scene, road, refresh);
    }
  }, { isReserved: () => navigation.active || Boolean(territoryCanvas.session) });
  Hooks.on("getSceneControlButtons", controls => {
    if(!game.user?.isGM){
      controls.atlasPlayerLayers={
        name:"atlasPlayerLayers",title:"Atlas Layers",icon:"fa-solid fa-layer-group",
        order:Object.keys(controls).length,visible:true,
        tools:{atlasLayers:{name:"atlasLayers",title:"Atlas Layers",
          icon:"fa-solid fa-layer-group",order:0,button:true,visible:true,
          onChange:()=>void atlasLayers.open().catch(error=>
            ui.notifications.error(error.message??String(error)))}}
      };
      return;
    }
    controls.atlasManualFog={
      name:"atlasManualFog",title:"Atlas Exploration",
      icon:"fa-solid fa-map",order:Object.keys(controls).length,
      visible:true,
      // Selecting this control never opens the brush palette; the brush tool does.
      tools:{
        atlasAddRoad:{
          name:"atlasAddRoad",title:"Draw Atlas Road",
          icon:"fa-solid fa-route",order:0,button:true,visible:true,
          onChange:()=>{
            const scene=canvas?.scene;
            if (!scene) return ui.notifications.warn("Open a Scene first.");
            try { navigation.tearDown(); roadActions.begin(scene,()=>refreshAtlasWorkspaceFromAuthoring(scene)); }
            catch(error) { ui.notifications.error(error.message); }
          }
        },
        atlasAddMapMarker:{
          name:"atlasAddMapMarker",title:"Add Atlas Map Marker",
          icon:"fa-solid fa-location-dot",order:1,button:true,visible:true,
          onChange:()=>{
            const scene=canvas?.scene;
            if(!scene)return ui.notifications.warn("Open a Scene first.");
            try{
              roadActions.beginCheckpoint(scene,()=>refreshAtlasWorkspaceFromAuthoring(scene));
            }catch(error){ui.notifications.error(error.message??String(error));}
          }
        },
        atlasSceneWorkspace: {
          name: "atlasSceneWorkspace", title: "Atlas Scene Workspace (GM)",
          icon: "fa-solid fa-gear", order: 6, button: true, visible: true,
          onChange: () => {
            const scene = canvas?.scene;
            if (!scene) return ui.notifications.warn("Open a Scene first.");
            void roadActions.openAtlasWorkspace(scene).catch(error =>
              ui.notifications.error(error.message ?? String(error)));
          }
        },
        atlasBrushPalette:{
          name:"atlasBrushPalette",title:"Open Atlas Exploration Brushes",
          icon:"fa-solid fa-paintbrush",order:2,button:true,visible:true,
          onChange:()=>fogPalette.toggle()
        },
        atlasLayers:{
          name:"atlasLayers",title:"Atlas Layers",
          icon:"fa-solid fa-layer-group",order:5,button:true,visible:true,
          onChange:()=>void atlasLayers.open().catch(error=>
            ui.notifications.error(error.message??String(error)))
        },
        atlasNavigation:{
          name:"atlasNavigation",title:"Atlas Navigation — choose Point A and Point B",
          icon:"fa-solid fa-compass",order:4,button:true,visible:true,
          onChange:()=>{
            try {
              if(navigation.active) navigation.tearDown();
              else {
                const scene=canvas?.scene;
                if (!scene) throw new Error("Open a Scene first.");
                if (roadCanvas.getDraft(scene)) throw new Error("Save or cancel the Road Editor before navigating.");
                manualFog.setBrush(null);
                fogPalette.close();
                navigation.activate();
              }
            } catch(error) { ui.notifications.error(error.message || String(error)); }
          }
        },
        atlasGMFogPreview:{
          name:"atlasGMFogPreview",title:"Toggle GM Fog Preview",
          icon:"fa-solid fa-eye",order:3,button:true,visible:true,
          onChange:()=>{
            manualFog.setPreview(!manualFog.preview);
            if(fogPalette.open)fogPalette.draw();
          }
        }
      }
    };
  });
  Hooks.on("preUpdateScene", atlasGridChangeNotice);
  Hooks.on("renderTokenConfig", addAtlasExplorerToTokenConfig);
  Hooks.on("renderPrototypeTokenConfig", addAtlasExplorerToTokenConfig);
  Hooks.on("createToken", token => {
    void assignCreatedAtlasExplorer(token).catch(error => ui.notifications.error(error.message));
  });
  // Foundry v14 public ApplicationV2 render hook; only GM D&D5e Group sheets match.
  Hooks.on("renderApplicationV2", addAtlasGroupTransportationControl);
  Hooks.on("canvasReady", () => {
    atlasDebug("lifecycle","Foundry canvasReady",{sceneId:canvas?.scene?.id??null});
    navigation.tearDown("canvasReady");
    roadCanvas.refresh();manualFog.refresh();
    void (async()=>{
      try{await navigation.autoResumeAfterCanvasReady();}
      catch(error){atlasWarn("journey","Automatic canvas recovery failed",error);}
      try{await navigation.restoreWindowAfterCanvasReady();}
      catch(error){atlasWarn("lifecycle","Navigation window restoration failed",error);}
      try{await navigation.announceCanvasReviewAfterCanvasReady();}
      catch(error){atlasWarn("announcement","Canvas review notice failed",error);}
    })();
  });
  // Foundry v14 movement includes origin, passed waypoints and destination.
  Hooks.on("moveToken", observeAtlasTokenMovement);
  Hooks.on("pauseGame", paused => navigation.onFoundryPause(paused));
  Hooks.on("canvasTearDown", () => {
    atlasDebug("lifecycle","Foundry canvasTearDown",{
      sceneId:canvas?.scene?.id??null,journeyActive:Boolean(navigation.travelSession)
    });
    navigation.tearDown("canvasTearDown");
    territoryCanvas.cancel();
    territoryGridPreview.clear();
    if (roadDock) {
      roadDock.finished = true;
      void roadDock.close();
    }
    fogPalette.close();
    roadCanvas.tearDown();
    atlasDebug("lifecycle","Road overlay lifetime diagnostics",
      roadCanvas.getOverlayDiagnostics(),{level:"trace"});
    manualFog.tearDown();
  });
  Hooks.on("canvasPan", view => { roadCanvas.onCanvasPan(view); navigation.draw(); });
  for(const event of ["createRegion","updateRegion","deleteRegion"]){
    Hooks.on(event,region=>{
      navigation.onRegionUpdated(region);
      void refreshAtlasSceneWorkspace(region.parent).catch(error =>
        atlasWarn("lifecycle","Atlas Workspace native Region refresh failed",error));
    });
  }
  Hooks.on("sightRefresh", () => roadCanvas.onFogRefresh());
  Hooks.on("updateFogExploration", () => roadCanvas.onFogRefresh());
  Hooks.on("deleteFogExploration", () => roadCanvas.onFogRefresh());
  Hooks.on("updateScene", (scene,changes) => {
    if (globalThis.canvas?.ready && canvas.scene?.id === scene.id) {
      atlasDebug("lifecycle","Scene updated",{
        sceneId:scene.id,changedFields:Object.keys(changes??{})
      },{level:"trace"});
      navigation.onSceneUpdated(scene,changes);
      if(!game.user?.isGM||!isManualFogOnlySceneUpdate(changes))roadCanvas.refresh();
      if(shouldRefreshManualFogForSceneUpdate(changes)){
        atlasDebug("fog","Atlas fog refresh after Scene update",{
          sceneId:scene.id,changedFields:Object.keys(changes??{})
        },{level:"trace"});
        manualFog.refresh();
      }
      if(fogPalette.open)fogPalette.draw();
    }
  });
});

Hooks.once("ready", () => {
  // Atlas authoring lives in the modeless GM Workspace. Native SceneConfig
  // retains all of Foundry's own tabs, fields, Grid and Scene settings.
  console.info("[" + MODULE_ID + "] Module ready");
});
