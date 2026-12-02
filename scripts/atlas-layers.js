/** Persistent, client-local map presentation. Never writes Scene/Region documents. */
import {MODULE_ID,readAtlas} from "./atlas-storage.js";
import {listSceneGeography} from "./territory-geography-storage.js";
import {listPlayerTerritories} from "./player-territory-sharing.js";
import {readPlayerTerritorySharing} from "./player-territory-sharing.js";
import {readPublicTerritory} from "./region-narration.js";
import {playerAtlasOverlay} from "./player-overlay-model.js";
import {readPartyExploration} from "./party-exploration-storage.js";
import {listGeneratedRegions} from "./region-native-read.js";
import {TerritoryViewOverlay} from "./territory-view-overlay.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {ATLAS_LAYERS_SETTING,DEFAULT_ATLAS_LAYERS,ROAD_LAYER_MODES,
  REGION_LAYER_MODES,validateAtlasLayers,updateAtlasLayers}
  from "./atlas-layer-preferences.js";

const element=(tag,label,className)=>{
  const result=document.createElement(tag);
  if(label!==undefined)result.textContent=label;
  if(className)result.className=className;
  return result;
};

export class AtlasLayersWindow extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS={
    classes:["atlas-cartography","atlas-layers-window"],
    id:"fvtt-atlas-layer-palette",
    window:{title:"Atlas Layers",resizable:true,minimizable:true},
    position:{width:460,height:640,left:110,top:105}
  };

  constructor(controller){
    super();this.controller=controller;this.updates=Promise.resolve();this.appearanceOpen=false;
  }

  async _renderHTML(){
    if(!globalThis.game?.user)throw Error("Sign in to view Atlas Layers.");
    const gm=game.user.isGM===true;
    const previewActive=gm&&this.controller.playerPreview===true;
    let current,invalid=null;
    try{current=this.controller.read();}
    catch(error){invalid=error;current={...DEFAULT_ATLAS_LAYERS};}
    const root=element("div",undefined,"atlas-layers-palette");
    if(invalid){
      root.appendChild(element("p",invalid.message??"These display preferences are invalid.",
        "atlas-layers-error"));
      const reset=element("button","Reset display preferences to defaults");
      reset.type="button";
      reset.addEventListener("click",async()=>{
        try{await this.controller.reset();await this.render(true);}
        catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));}
      });
      root.appendChild(reset);
      return root;
    }
    root.appendChild(element("p","Choose what appears on your map. Preferences are " +
      "saved for this client; no native Region or Road data is changed."+
      (gm?"":" Only Territories explicitly shared by the GM can be displayed."),
      "atlas-layers-note"));
    const body=element("div",undefined,"atlas-layers-body");
    root.appendChild(body);
    const identity=element("header",undefined,"atlas-layers-identity");
    const tile=element("span",undefined,"atlas-navigation-identity-tile");
    const icon=element("i");icon.className="fa-solid fa-layer-group";icon.setAttribute("aria-hidden","true");tile.appendChild(icon);
    const heading=element("div",undefined,"atlas-navigation-identity-text");
    heading.append(element("strong","Map appearance"),element("small",gm?"GM display preferences":"Your personal map view"));
    identity.append(tile,heading);body.appendChild(identity);
    const change=patch=>{
      // Sequence preference writes so rapid toggles never overwrite each other
      // with stale settings snapshots or silently drop a selected choice.
      this.updates=this.updates.then(()=>{
        if(!game.user||game.user.isGM!==gm||gm&&this.controller.playerPreview)return;
        return this.controller.update(patch);
      }).catch(async error=>{
        globalThis.ui?.notifications?.error?.(error.message??String(error));
        await this.render(true);
      });
      return this.updates;
    };
    const group=(title,description)=>{
      const fieldset=element("fieldset");
      fieldset.appendChild(element("legend",title));
      fieldset.appendChild(element("p",description,"atlas-layers-help"));
      body.appendChild(fieldset);
      return fieldset;
    };
    if(gm){
      const preview=group("Player Territory Preview",
        "Preview shared boundaries and published names on your GM map.");
      const toggle=element("button",this.controller.playerPreview?
        "Exit Territory Preview":"Preview Published Territories");
      toggle.type="button";
      toggle.setAttribute("aria-pressed",String(Boolean(this.controller.playerPreview)));
      toggle.setAttribute("aria-label",this.controller.playerPreview?
        "Exit Player Territory Preview":"Preview published player Territories");
      toggle.addEventListener("click",async()=>{
        this.controller.setPlayerPreview(!this.controller.playerPreview);
        await this.render(true);
      });
      preview.appendChild(toggle);
      if(this.controller.playerPreview){
        const status=element("p",
          "Player preview active — only shared boundaries and published names are shown. "+
          "This does not publish anything; use Exit Territory Preview to return to the GM map.",
          "atlas-layers-help");
        status.setAttribute("role","status");
        preview.appendChild(status);
      }
    }
    if(gm){
      const roads=group("Roads","Choose how Atlas displays the Road network.");
      const roadGrid=element("div",undefined,"atlas-layers-road-grid");roads.appendChild(roadGrid);
      const descriptions={
        roads:"Authored Road appearance and name labels.",
        terrain:"Road lines colored by sampled terrain surfaces.",
        corridors:"Existing native generated corridor Region boundaries."
      };
      for(const [mode,title] of Object.entries(ROAD_LAYER_MODES)){
        const label=element("label",undefined,"atlas-layers-choice");
        const input=element("input");
        input.type="radio";input.name="atlas-road-layer-mode";input.value=mode;
        input.checked=current.roadMode===mode;input.disabled=previewActive;
        input.addEventListener("change",()=>{if(input.checked)void change({roadMode:mode});});
        const copy=element("span",undefined,"atlas-layers-choice-copy");
        copy.append(element("strong",title),
          element("small",descriptions[mode]));
        const sample=element("span",undefined,"atlas-layers-sample");
        sample.dataset.mode=mode;
        sample.setAttribute("aria-hidden","true");
        label.append(input,sample,copy);roadGrid.appendChild(label);
      }
      const territory=element("label",undefined,"atlas-layers-choice");
      const toggle=element("input");
      toggle.type="checkbox";toggle.checked=current.roadTerritoryHover;toggle.disabled=previewActive;
      toggle.setAttribute("aria-label","Show Territory under hovered Road name (GM only)");
      toggle.addEventListener("change",()=>void change({roadTerritoryHover:toggle.checked}));
      territory.append(toggle,element("span",
        "Show Territory under hovered Road name (GM only)"));
      this.roadHoverControl=territory;
    }else{this.roadHoverControl=null;}
    const regions=group(gm?"Territories":"Shared territories",gm?
      "GM outlines and optional translucent fills. Native Region Shapes and Behaviors stay authoritative.":
      "Choose how to display explored portions of GM-shared boundaries. Names appear only when " +
      "the GM also publishes a public Territory name. Native Regions are unchanged.");
    const regionGrid=element("div",undefined,"atlas-layers-region-grid");regions.appendChild(regionGrid);
    const dependent=[];
    const syncVisibility=mode=>{for(const item of dependent)item.disabled=previewActive||mode==="off";};
    for(const [mode,title] of Object.entries(REGION_LAYER_MODES)){
      const label=element("label",undefined,"atlas-layers-choice");
      const input=element("input");
      input.type="radio";input.name="atlas-region-layer-mode";input.value=mode;
      input.checked=current.regionMode===mode;input.disabled=previewActive;
      input.addEventListener("change",()=>{if(input.checked&&!input.disabled){syncVisibility(mode);void change({regionMode:mode});}});
      label.append(input,element("span",mode==="combined"?"All territories":title));regionGrid.appendChild(label);
    }
    const names=element("label",undefined,"atlas-layers-choice atlas-layers-names");
    const nameToggle=element("input");
    nameToggle.type="checkbox";nameToggle.checked=current.showRegionNames;
    nameToggle.setAttribute("aria-label","Show Region names");
    nameToggle.addEventListener("change",()=>void change({showRegionNames:nameToggle.checked}));
    names.append(nameToggle,element("span",gm?"Show territory names":"Show published names"));regions.appendChild(names);
    dependent.push(nameToggle);
    const appearance=element("details",undefined,"atlas-layers-appearance");appearance.open=this.appearanceOpen;
    appearance.appendChild(element("summary","Appearance settings"));
    appearance.addEventListener("toggle",()=>{this.appearanceOpen=appearance.open;});
    regions.appendChild(appearance);
    for(const [key,title] of [["continentFillOpacity","Continent fill"],
      ["settlementFillOpacity","Settlement fill"]]){
      const label=element("label",undefined,"atlas-layers-opacity");
      const control=createSettingsNumberRange(Math.round(current[key]*100),
        {min:0,max:50,step:1,label:title+" opacity",width:"4rem",unit:"%"});
      const commit=()=>{
        if(control.number.disabled)return;
        try{void change({[key]:control.getValue()/100});}
        catch(error){globalThis.ui?.notifications?.warn?.(error.message);}
      };
      control.slider.addEventListener("change",commit);
      control.number.addEventListener("change",commit);
      label.append(element("span",title),control.element);appearance.appendChild(label);
      dependent.push(control.slider,control.number);
    }
    if(this.roadHoverControl)appearance.appendChild(this.roadHoverControl);
    syncVisibility(current.regionMode);
    if(previewActive)body.appendChild(element("p","Exit the territory preview to edit your display preferences.","atlas-layers-help"));
    const footer=element("footer",undefined,"atlas-layers-footer");
    const reset=element("button","Reset defaults");reset.type="button";reset.disabled=previewActive;
    reset.addEventListener("click",async()=>{
      if(reset.disabled||!game.user||game.user.isGM!==gm||this.controller.playerPreview)return;
      const confirmed=await foundry.applications.api.DialogV2.confirm({
        classes:["atlas-cartography"],window:{title:"Reset display preferences?"},
        content:"<p>Restore your personal Atlas Layers defaults? Roads, Regions and shared publication will not change.</p>",
        rejectClose:false,modal:true,yes:{label:"Reset defaults"},no:{label:"Cancel"}
      });
      if(!confirmed||!game.user||game.user.isGM!==gm||this.controller.playerPreview)return;
      this.updates=this.updates.then(()=>this.controller.reset());
      try{await this.updates;await this.render(true);}
      catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));this.updates=Promise.resolve();await this.render(true);}
    });
    footer.append(reset,element("small","Auto-save"));root.appendChild(footer);
    return root;
  }

  _replaceHTML(result,content){content.replaceChildren(result);}
}

/** One controller per client; reuses the already-authoritative RoadCanvas. */
export class AtlasLayersController {
  constructor(roadCanvas){
    this.roadCanvas=roadCanvas;
    this.regions=new TerritoryViewOverlay();
    this.corridors=new TerritoryViewOverlay();
    this.window=null;
    this.configureRegion=null;
    this.configureSharing=null;
    this.playerPreview=false;
    this.previewSceneId=null;
  }

  setPlayerPreview(enabled){
    if(!game.user?.isGM)throw Error("Only a GM may inspect the player projection.");
    this.playerPreview=enabled===true;
    this.previewSceneId=this.playerPreview?globalThis.canvas?.scene?.id??null:null;
    this.refresh();
  }

  listPublicationRegions(){
    const scene=globalThis.canvas?.scene,user=globalThis.game?.user;
    if(!user?.isGM||!scene)return [];
    return listSceneGeography(scene).filter(entry=>entry.linked).map(entry=>{
      const region=scene.regions?.get?.(entry.id);
      let shared=false,publicName=false,valid=true;
      try{shared=Boolean(readPlayerTerritorySharing(region));}
      catch{valid=false;}
      try{publicName=Boolean(readPublicTerritory(region));}
      catch{valid=false;}
      const eligible=!entry.invalid&&valid&&!entry.hidden&&Boolean(entry.geography);
      return {id:entry.id,name:entry.name,shared,publicName,eligible,
        editable:Boolean(scene.canUserModify?.(user,"update")&&
          region?.canUserModify?.(user,"update")),
        reason:!valid||entry.invalid?"Unsupported metadata":entry.hidden?
          "Native Region is hidden":!entry.geography?"Classify this Territory first":""};
    });
  }

  async configurePublication(regionId){
    const scene=globalThis.canvas?.scene;
    if(!game.user?.isGM||!scene||typeof this.configureSharing!=="function")
      throw Error("Only an authorized GM may change publication.");
    await this.configureSharing(scene,regionId,()=>this.refresh());
  }

  /** A shortcut to Foundry's authoritative Region Appearance sheet. */
  listColorRegions(){
    const scene=globalThis.canvas?.scene;
    if(!game.user?.isGM||!scene)return [];
    return listSceneGeography(scene).filter(entry=>entry.linked&&!entry.invalid&&
      entry.geography).map(entry=>({id:entry.id,name:entry.name,
      color:scene.regions?.get?.(entry.id)?.color??null}));
  }

  async configureColorRegion(regionId){
    const scene=globalThis.canvas?.scene,region=scene?.regions?.get?.(regionId);
    if(!game.user?.isGM||!scene?.canUserModify?.(game.user,"update")||
        !region||region.parent?.id!==scene.id||
        !region.canUserModify?.(game.user,"update")||
        !this.listColorRegions().some(entry=>entry.id===regionId)||
        typeof this.configureRegion!=="function")
      throw Error("Only an authorized GM may configure this native Region color.");
    return this.configureRegion(scene,regionId);
  }

  register(){
    game.settings.register(MODULE_ID,ATLAS_LAYERS_SETTING,{
      name:"Atlas Layers display preferences",scope:"client",config:false,
      type:Object,default:{...DEFAULT_ATLAS_LAYERS},
      onChange:value=>this.refresh(value)
    });
    const sync=()=>this.refresh();
    Hooks.on("canvasReady",sync);
    Hooks.on("canvasTearDown",()=>{
      this.playerPreview=false;this.previewSceneId=null;this.clear();
      this.roadCanvas.setRoadTerritoryHoverEnabled?.(false);
    });
    Hooks.on("canvasPan",()=>{
      this.regions.updateLabelScale();this.corridors.updateLabelScale();
    });
    Hooks.on("updateUser",user=>{
      if(user?.id===game.user?.id)this.refresh();
    });
    Hooks.on("updateScene",(scene,changes)=>{
      if(scene?.id===globalThis.canvas?.scene?.id&&
          (["width","height","padding","grid","background"].some(key=>
            Object.hasOwn(changes??{},key))||
            Object.hasOwn(changes?.flags?.[MODULE_ID]??{},"atlas")||
            Object.hasOwn(changes??{},`flags.${MODULE_ID}.atlas`)))this.refresh();
    });
    for(const event of ["createRegion","updateRegion","deleteRegion"])
      Hooks.on(event,region=>{
        if(region?.parent?.id!==globalThis.canvas?.scene?.id)return;
        this.refresh();
        if(this.roadCanvas.roadTerritoryHoverEnabled)this.roadCanvas.refresh();
        if(this.window?.rendered)
          void Promise.resolve(this.window.render(true)).catch(error=>
            console.warn("Atlas Layers palette native Region refresh failed",error));
      });
  }

  read(){
    return validateAtlasLayers(game.settings.get(MODULE_ID,ATLAS_LAYERS_SETTING));
  }

  async update(patch){
    if(!game.user)throw Error("Sign in before changing Atlas Layers.");
    const next=updateAtlasLayers(this.read(),patch);
    await game.settings.set(MODULE_ID,ATLAS_LAYERS_SETTING,next);
    return next;
  }

  /** Invalid/obsolete client data is replaced only after a deliberate GM click. */
  async reset(){
    if(!game.user)throw Error("Sign in before resetting Atlas Layers.");
    await game.settings.set(MODULE_ID,ATLAS_LAYERS_SETTING,{...DEFAULT_ATLAS_LAYERS});
  }

  clear({resetCheckpointLabels=true,redraw=false}={}){
    this.regions.clear();this.corridors.clear();
    if(resetCheckpointLabels)
      this.roadCanvas.setTerritoryLabelCheckpointIds(new Set(),{redraw});
  }

  refresh(preferences=null){
    this.clear({resetCheckpointLabels:false});
    const gm=game.user?.isGM===true;
    if(!gm){this.playerPreview=false;this.previewSceneId=null;}
    let settings;
    try{settings=validateAtlasLayers(preferences??this.read());}
    catch(error){
      this.roadCanvas.setRoadTerritoryHoverEnabled?.(false);
      this.roadCanvas.setTerritoryLabelCheckpointIds(new Set());
      console.warn("Atlas Layers settings could not be read",error);return;
    }
    if(gm)this.roadCanvas.setViewMode(settings.roadMode);
    this.roadCanvas.setRoadTerritoryHoverEnabled?.(gm&&!this.playerPreview&&
      settings.roadTerritoryHover);
    const scene=globalThis.canvas?.scene;
    if(this.playerPreview&&scene?.id!==this.previewSceneId){
      this.playerPreview=false;this.previewSceneId=null;
    }
    if(!globalThis.canvas?.ready||!scene){
      this.roadCanvas.setRoadTerritoryHoverEnabled?.(false);
      this.roadCanvas.setTerritoryLabelCheckpointIds(new Set());return;
    }
    try{
      if(gm&&!this.playerPreview&&settings.roadMode==="corridors"){
        const entries=listGeneratedRegions(scene).filter(entry=>
          !entry.invalid&&entry.metadata?.kind==="corridor")
          .map(entry=>({id:entry.id,name:entry.name,linked:true,invalid:false,
            geography:{kind:"area"}}));
        this.corridors.sync(scene,entries,{mode:"continents",continentFillOpacity:.28});
      }
      if(this.playerPreview||settings.regionMode!=="off"){
        const atlas=readAtlas(scene);
        const entries=gm&&!this.playerPreview?listSceneGeography(scene):
          listPlayerTerritories(scene);
        const checkpoints=gm&&!this.playerPreview?atlas.checkpoints??[]:
          playerAtlasOverlay(atlas,readPartyExploration(scene)).checkpoints;
        this.regions.sync(scene,entries,{
          asPlayer:this.playerPreview,
          mode:this.playerPreview?"combined":settings.regionMode,
          showNames:this.playerPreview?true:settings.showRegionNames,
          continentFillOpacity:settings.continentFillOpacity,
          settlementFillOpacity:settings.settlementFillOpacity,
          checkpointsById:new Map(checkpoints
            .map(checkpoint=>[checkpoint.id,checkpoint]))
        });
      }
      this.roadCanvas.setTerritoryLabelCheckpointIds(this.regions.labelCheckpointIds);
    }catch(error){this.clear({redraw:true});console.warn("Atlas Layers preview failed",error);}
  }

  async open(){
    if(!game.user)throw Error("Sign in before opening Atlas Layers.");
    if(!this.window)this.window=new AtlasLayersWindow(this);
    return this.window.render(true);
  }
}
