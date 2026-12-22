import {closeSettingsDraft,settingsDraftGroup,interceptDialogHeaderClose} from "./settings-close-guard.js";
import {createAtlasRecordWindows} from "./atlas-record-window.js";
/**
 * Scene-scoped, GM-only Atlas workspace. This is a presentation shell, not a
 * second Scene/Region persistence layer. It reuses the native territory tools.
 */
import { readAtlas } from "./atlas-storage.js";
import { listSceneRegions } from "./region-atlas.js";
import { listGeneratedRegions } from "./generated-region.js";
import { listPublicTerritorySettings } from "./region-narration.js";
import { createAtlasRoadsPanel, createAtlasTerritoryPanel, createAtlasTopologyPanel,
  createAtlasCheckpointPanel,createAtlasExplorationPanel,createAtlasSurfacesPanel }
  from "./scene-config.js";
import {TerritoryLocateHighlight} from "./territory-locate-highlight.js";
import {createAtlasWorkspaceNavigationPanel} from "./atlas-workspace-navigation.js";
import {createAtlasWorkspacePortabilityPanel} from "./atlas-workspace-portability.js";

import {renderTravelRules,renderJourneyPlayback} from "./navigation-transport-settings.js";
import {createMapDirectory} from "./atlas-map-directory.js";
import {readPartyExploration} from "./party-exploration-storage.js";

const directoryViews = [["directory","By Territory"],["allRoads","All Roads"],["allCheckpoints","All Map Markers"]];
const managers = [["territories","Territory tools"],["roads","Road tools"],["checkpoints","Map Marker tools"]];
const settingsViews = [["settings","Exploration & travel"],["presets","Presets"],["surfaces","Surfaces"],["topology","Topology & Levels"],["portability","Import / Export"]];
const workspaces = createAtlasRecordWindows();

function assertEditable(scene) {
  if (!globalThis.game?.user?.isGM || !scene?.id ||
      !scene.canUserModify?.(game.user, "update")) {
    throw new Error("Only a GM with permission to edit this Scene can open Atlas Workspace.");
  }
}

const make = (tag, value, className) => {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  if (className) element.className = className;
  return element;
};

function action(text, title, callback) {
  const control = make("button", text);
  control.type = "button";
  control.title = title;
  control.setAttribute("aria-label", title);
  control.addEventListener("click", async event => {
    event.preventDefault();
    try { await callback(); }
    catch (error) { ui.notifications.error(error.message ?? String(error)); }
  });
  return control;
}

export class AtlasSceneWorkspace extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes:["atlas-cartography"],
    window: { title: "Atlas — Scene Workspace", resizable: true, minimizable: true },
    position: { width: 1040, height: 720, left: 24 }
  };

  constructor({ scene, actions }) {
    assertEditable(scene);
    super({ id: `atlas-scene-workspace-${scene.id}`, position: {
      left: 24,
      width: Math.max(450, Math.min(1040, globalThis.window?.innerWidth - 50 || 1040)),
      height: Math.max(360, Math.min(720, globalThis.window?.innerHeight - 90 || 720))
    } });
    this.scene = scene;
    this.actions = actions;
    this.activeSection = "overview";
    this.surfaceExpansion = new Set();
    this.travelSettingsTab = "rules";
    this.settingsDrafts=new Map();
    this.directoryState = {open:new Set(), filters:{}};
    this.mapMarkerListState={query:"",sort:"az"};
    this.territoryLocator=new TerritoryLocateHighlight();
  }

  _settingsCloseOptions(){
    return {title:"Workspace settings",...settingsDraftGroup(()=>[...this.settingsDrafts.values()].map(item=>item.draft))};
  }

  async close(options){
    return closeSettingsDraft(this,this._settingsCloseOptions(),()=>super.close(options));
  }

  async _showSection(id) {
    if (this.activeSection === id) return;
    const show=()=>{this.settingsDrafts.clear();this.activeSection=id;return this.render(true);};
    if(this.activeSection==="settings")return closeSettingsDraft(this,this._settingsCloseOptions(),show);
    return show();
  }

  async _locateTerritory(regionId) {
    assertEditable(this.scene);
    const region = this.scene.regions?.get?.(regionId);
    const view = globalThis.canvas;
    if (!region || region.parent?.id !== this.scene.id || !view?.ready ||
        view.scene?.id !== this.scene.id || typeof view.animatePan !== "function")
      throw Error("Open this Region's Scene on the canvas to locate it.");
    await this.territoryLocator.focus(this.scene,region,{view});

  }

  async _renderHTML() {
    assertEditable(this.scene);
    const atlas = readAtlas(this.scene);
    const nativeRegions = listSceneRegions(this.scene);
    const generated = listGeneratedRegions(this.scene);
    const labels = listPublicTerritorySettings(this.scene);
    const generatedIds = new Set(generated.map(region => region.id));

    const root = make("div", undefined, "atlas-scene-workspace");
    root.setAttribute("data-atlas-workspace-scene", this.scene.id);
    const sidebar = make("nav", undefined, "atlas-workspace-nav");
    sidebar.setAttribute("aria-label", "Atlas workspace sections");
    sidebar.appendChild(make("h3", "Atlas"));
    const directoryActive = [...directoryViews,...managers].some(([id])=>id===this.activeSection);
    const section = directoryActive ? "directory" : this.activeSection==="overview" ? "overview" : "settings";
    for (const [id,title] of [["overview","Overview"],["directory","Map directory"],["settings","Settings"]]) {
      const tab = action(title, `Show ${title}`, () => {
        return this._showSection(id);
      });
      tab.className = "atlas-workspace-tab";
      tab.setAttribute("aria-current", section === id ? "page" : "false");
      tab.setAttribute("data-atlas-workspace-tab", id);
      tab.dataset.atlasWorkspaceFocus="section:"+id;
      sidebar.appendChild(tab);
    }
    const main = make("main", undefined, "atlas-workspace-content");
    main.setAttribute("data-atlas-workspace-scroll", "");
    main.dataset.atlasWorkspaceSection=this.activeSection;
    const heading = make("header", undefined, "atlas-workspace-heading");
    const title = make("div");
    title.appendChild(make("h2",section==="directory"?"Map directory":section==="settings"?"Settings":"Scene Overview"));
    title.appendChild(make("p", `Scene: ${this.scene.name ?? this.scene.id}`, "hint"));
    heading.appendChild(title);
    const reload=action("Refresh", "Read current Scene and native Region records", () => this.render(true));
    reload.dataset.atlasWorkspaceFocus="refresh";
    heading.appendChild(reload);
    main.appendChild(heading);

    const refresh = () => (!this.rendered || this.minimized) ?
      Promise.resolve() : this.render(true);
    const addControls = container => {
      for (const [label,handler] of [["Add Territory","createNativeTerritory"],["Add Road","begin"],["Add Map Marker","beginCheckpoint"]]) {
        const button = action(label,label,()=>this.actions[handler](this.scene,refresh));
        button.dataset.atlasWorkspaceFocus="create:"+handler;
        button.disabled = Boolean(this.actions.draft(this.scene)) || (handler==="begin" && atlas.schemaVersion<=2 && Boolean(atlas.segments.length || atlas.nodes.length));
        container.appendChild(button);
      }
    };
    const links = (container, entries) => {
      for (const [id,label] of entries) {
        const control = action(label,label,()=>this._showSection(id));
        control.setAttribute("aria-current",this.activeSection===id?"page":"false");
        control.dataset.atlasWorkspaceFocus="view:"+id;
        container.appendChild(control);
      }
    };
    if (directoryActive) {
      const toolbar = make("div",undefined,"atlas-directory-toolbar");
      const create = make("div",undefined,"atlas-directory-creation");
      create.setAttribute("role","group");
      create.setAttribute("aria-label","Create Atlas items on the current Scene");
      create.appendChild(make("strong","Create on Scene"));
      addControls(create);
      toolbar.appendChild(create);
      main.appendChild(toolbar);
      const views = make("nav",undefined,"atlas-directory-views");
      views.setAttribute("aria-label","Directory views");
      views.appendChild(make("strong","Browse"));
      links(views,directoryViews);
      for(const item of views.querySelectorAll?.("button")??[])
        item.setAttribute("aria-pressed",String(item.getAttribute("aria-current")==="page"));
      main.appendChild(views);
    } else if (section==="settings") {
      const views = make("nav",undefined,"atlas-directory-filters");
      views.setAttribute("aria-label","Atlas settings");
      links(views,settingsViews);
      main.appendChild(views);
    }

    if (directoryViews.some(([id])=>id===this.activeSection)) {
      main.appendChild(createMapDirectory({scene:this.scene, atlas, actions:this.actions, refresh,
        locate:id=>this._locateTerritory(id), state:this.directoryState, view:this.activeSection}));
    } else if (this.activeSection==="settings") {
      const previous=this.settingsDrafts.get("exploration");
      if(previous?.draft.isDirty())main.appendChild(previous.panel);
      else{
        let draft;
        const panel=createAtlasExplorationPanel(this.scene,this.actions,refresh,value=>{draft=value;});
        this.settingsDrafts.set("exploration",{panel,draft});main.appendChild(panel);
      }
      main.appendChild(make("h3","World travel settings"));
      const tabs = make("nav",undefined,"atlas-travel-settings-tabs");
      tabs.setAttribute("role","tablist");
      tabs.setAttribute("aria-label","World travel settings");
      const entries = [];
      const activate = id => {
        this.travelSettingsTab = id;
        for (const [key,button,panel,renderForm] of entries) {
          button.setAttribute("aria-selected",String(key===id));
          button.tabIndex=key===id?0:-1;
          panel.hidden=key!==id;
          if(key===id&&!panel.children.length){
            const draft=renderForm(panel);
            this.settingsDrafts.set(key,{panel,draft});
          }
        }
      };
      main.appendChild(tabs);
      for(const [id,label,renderForm] of [
        ["rules","Travel rules",renderTravelRules],
        ["playback","Journey & playback",renderJourneyPlayback]]) {
        const tab=action(label,"Show "+label,()=>activate(id));
        tab.id="atlas-workspace-travel-"+this.scene.id+"-"+id+"-tab";
        tab.setAttribute("role","tab");
        const previous=this.settingsDrafts.get(id);
        const panel=previous?.draft.isDirty()?previous.panel:make("section",undefined,"atlas-travel-settings-panel");
        if(!previous?.draft.isDirty())this.settingsDrafts.delete(id);
        panel.id="atlas-workspace-travel-"+this.scene.id+"-"+id+"-panel";
        panel.setAttribute("role","tabpanel");
        tab.setAttribute("aria-controls",panel.id);
        panel.setAttribute("aria-labelledby",tab.id);
        tabs.appendChild(tab);
        entries.push([id,tab,panel,renderForm]);
        main.appendChild(panel);
      }
      tabs.addEventListener("keydown",event=>{
        const index=entries.findIndex(([,tab])=>tab===event.target);
        if(index<0)return;
        const next=event.key==="ArrowRight"?(index+1)%entries.length:
          event.key==="ArrowLeft"?(index+entries.length-1)%entries.length:
          event.key==="Home"?0:event.key==="End"?entries.length-1:-1;
        if(next<0)return;
        event.preventDefault();
        activate(entries[next][0]);
        entries[next][1].focus();
      });
      activate(this.travelSettingsTab);
      main.appendChild(action("Transportation presets","Transportation presets",()=>this.actions.openWorldTravelSettings()));
    } else if(this.activeSection==="presets"){
      main.appendChild(make("p","Open existing GM-only World preset editors. "+
        "These defaults are shared across Scenes; opening them never changes a Scene, "+
        "Map Marker, native Region, Actor or Journey.","hint"));
      const choices=make("section",undefined,"atlas-workspace-preset-shortcuts");
      for(const [kind,label,description] of [
        ["markers","Map Marker Presets","Reusable Map Marker and discovery defaults"],
        ["territories","Territory Presets","World geographic label and icon defaults"],
        ["transport","Transportation Presets","World mounts, vehicles, services and estimates"],
        ["surfaces","Road Types","World Road travel types and default map appearance"]
      ]){
        const row=make("div",undefined,"atlas-workspace-preset-shortcut");
        row.appendChild(action(label,"Open World "+label,
          ()=>this.actions.openWorldPresetEditor(kind)));
        row.appendChild(make("small",description,"hint"));
        choices.appendChild(row);
      }
      main.appendChild(choices);
    } else if(this.activeSection==="portability"){
      main.appendChild(createAtlasWorkspacePortabilityPanel(this.scene));
    } else if(this.activeSection==="surfaces"){
      main.appendChild(make("p","Generate or manage native Road corridor and " +
        "Map Marker Regions. Atlas previews and confirms every native Region " +
        "change; existing native Shapes and Behaviors remain Foundry-owned.","hint"));
      main.appendChild(createAtlasSurfacesPanel(this.scene,this.actions,
        ()=>this.render(true),this.surfaceExpansion));
    } else if (this.activeSection === "topology") {
      main.appendChild(make("p", "Native Foundry Levels describe elevation ranges, " +
        "not political or geographic territories. Preview and approve proposed " +
        "native changes; this view does not assign roads to Levels.", "hint"));
      const topology = make("section", undefined, "atlas-workspace-topology");
      topology.appendChild(createAtlasTopologyPanel(this.scene, () => this.render(true)));
      main.appendChild(topology);
    } else if (this.activeSection === "checkpoints") {
      main.appendChild(createAtlasCheckpointPanel(this.scene, this.actions,
        () => this.minimized ? Promise.resolve() : this.render(true),this.mapMarkerListState));
    } else if (this.activeSection === "roads") {
      main.appendChild(make("p", "Manage authored roads, their graph connections, " +
         "per-road Map Markers and generated corridor Regions. Existing editors, " +
        "revision guards and map tools remain authoritative.", "hint"));
      const roadContent = make("section", undefined, "atlas-workspace-roads");
      roadContent.appendChild(createAtlasRoadsPanel(this.scene, this.actions,
        () => this.render(true)));
      main.appendChild(roadContent);
    } else if (this.activeSection === "territories") {
      main.appendChild(make("p", "Edit territory associations, public Journey labels, " +
        "preview smoother boundaries and analyze competing geographic borders. " +
        "Use the Atlas Layers toolbar button for persistent GM map visibility, " +
        "names and fill. Native Foundry Region shapes and Behaviors stay authoritative.", "hint"));
      main.appendChild(createAtlasTerritoryPanel(this.scene, this.actions,
        () => this.render(true), { generated, nativeRegions,
          publicById: new Map(labels.map(item => [item.id, item])),
          onLocate:id=>this._locateTerritory(id) }));
    } else {
      const tasks = make("section", undefined, "atlas-workspace-note");
      tasks.appendChild(make("h3","Map actions"));
      tasks.appendChild(action("Browse map","Browse map",()=>this._showSection("directory")));
      tasks.appendChild(createAtlasWorkspaceNavigationPanel(this.scene,{
        onOpenNavigation:async()=>{
          // Navigation uses the existing JourneyController; this is a view
          // hand-off, never a hidden Journey approval.
          const wasMinimized=this.minimized;
          if(!wasMinimized)await this.minimize();
          try{await this.actions.openNavigation(this.scene);}
          catch(error){
            if(!wasMinimized&&this.rendered)await this.maximize();
            throw error;
          }
        }
      }));
      addControls(tasks);
      main.appendChild(tasks);
      main.appendChild(make("h3","Party discoveries"));
      const summary = make("div",undefined,"atlas-workspace-summary");
      const checkpointCount = atlas.checkpoints?.length ?? 0;
      let known = "Unavailable";
      try {
        const party = readPartyExploration(this.scene);
        const ids = new Set([...party.discoveredCheckpointIds,...party.loreKnownCheckpointIds]);
        known = String((atlas.checkpoints??[]).filter(cp=>ids.has(cp.id)).length);
      } catch (error) { main.appendChild(make("p",error.message,"hint")); }
      for (const [label,value] of [
        ["Map Markers known to the party",known+" / "+checkpointCount],
        ["Roads on this map",atlas.roads?.length??0],
        ["Territories / custom Regions",nativeRegions.filter(region=>!generatedIds.has(region.id)).length]
      ]) {
        const card = make("section",undefined,"atlas-workspace-stat");
        card.append(make("strong",String(value)),make("span",label));
        summary.appendChild(card);
      }
      main.appendChild(summary);

    }
    root.append(sidebar, main);
    return root;
  }

  _replaceHTML(result, content) {
    const selector="[data-atlas-workspace-scroll]";
    const previous=content.querySelector?.(selector);
    const previousSection=previous?.dataset.atlasWorkspaceSection;
    const previousScroll=previous?.scrollTop??0;
    // Restore only explicitly identified controls owned by this Workspace.
    // Never pull focus out of another modeless editor after a background refresh.
    const active=document.activeElement;
    const key=content.contains?.(active)?active?.dataset?.atlasWorkspaceFocus:null;
    const selection=key&&active.type==="search"&&Number.isInteger(active.selectionStart)?
      [active.selectionStart,active.selectionEnd,active.selectionDirection]:null;
    content.replaceChildren(result);
    interceptDialogHeaderClose(this,()=>this._settingsCloseOptions().isDirty());
    const scroll=content.querySelector?.(selector);
    if(scroll)scroll.scrollTop=previousSection===scroll.dataset.atlasWorkspaceSection?previousScroll:0;
    if(!key)return;
    const target=Array.from(content.querySelectorAll?.("[data-atlas-workspace-focus]")??[])
      .find(node=>node.dataset.atlasWorkspaceFocus===key&&!node.disabled);
    if(!target)return;
    target.focus({preventScroll:true});
    if(selection&&target.type==="search")target.setSelectionRange?.(...selection);
  }

  _onClose(options) {
    this.settingsDrafts.clear();
    this.territoryLocator.clear();
    workspaces.forget(this.scene.id,this);
    return super._onClose?.(options);
  }
}

/** One modeless workspace per Scene. Re-opening brings the same draft context forward. */
export function openAtlasSceneWorkspace(scene, actions) {
  assertEditable(scene);
  const existing=workspaces.focus(scene.id);
  if(existing)return existing;
  const workspace=new AtlasSceneWorkspace({scene,actions});
  return workspaces.track(scene.id,workspace,()=>workspace.render(true)).then(app=>{
    app.bringToFront?.();
    return app;
  });
}

/** Return to the existing Workspace after a canvas editor releases focus.
 * Never recreate a Workspace the GM deliberately closed. */
export async function restoreAtlasSceneWorkspace(scene){
  const workspace=workspaces.get(scene?.id);
  if(!workspace?.rendered)return;
  if(workspace.minimized)await workspace.maximize();
  await workspace.render(true);
}

export function refreshAtlasSceneWorkspace(scene) {
  const workspace = workspaces.get(scene?.id);
  if (workspace?.rendered) return workspace.render(true);
  return Promise.resolve();
}

/** Begin canvas authoring without leaving the Workspace across the map.
 * Minimize is presentation-only: no persistence, no draft reset. */
export async function minimizeAtlasSceneWorkspace(scene) {
  const workspace=workspaces.get(scene?.id);
  if(workspace?.rendered && !workspace.minimized)
    await workspace.minimize();
}

/** Capture only the initiating Workspace control. The caller restores it
 * after the canvas focus lease settles and the existing Workspace refreshes. */
export function captureAtlasWorkspaceFocus(scene){
  const workspace=workspaces.get(scene?.id),active=globalThis.document?.activeElement;
  const key=workspace?.rendered&&!workspace.minimized&&workspace.element?.contains?.(active)?
    active?.dataset?.atlasWorkspaceFocus:null;
  return ()=>{
    if(!key||workspaces.get(scene?.id)!==workspace||!workspace.rendered||workspace.minimized||
        !globalThis.game?.user?.isGM)return;
    const target=Array.from(workspace.element?.querySelectorAll?.("[data-atlas-workspace-focus]")??[])
      .find(node=>node.dataset.atlasWorkspaceFocus===key&&!node.disabled);
    target?.focus({preventScroll:true});
  };
}
