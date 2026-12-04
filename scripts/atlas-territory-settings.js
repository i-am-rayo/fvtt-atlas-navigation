import {createSettingsOverrideIndicator} from "./settings-override.js";
import {settingsLabel,areaUnitLabel} from "./settings-labels.js";
import {territoryBanner,territoryBannerScreenSizes} from "./territory-banner.js";
import {ATLAS_LAYERS_SETTING,validateAtlasLayers} from "./atlas-layer-preferences.js";
import {playerAtlasOverlay} from "./player-overlay-model.js";
import {readPartyExploration} from "./party-exploration-storage.js";
import {publishedTerritoryDetails} from "./territory-detail-publication.js";
import {createSettingsControlPair,createSettingsRows,setAppearanceSectionSummary} from "./settings-layout.js";
import {createSettingsInput} from "./settings-input.js";
import {territoryIconControls} from "./territory-icon-controls.js";
import {territoryLineControls,previewTerritoryLine} from "./territory-line-controls.js";
import {DEFAULT_TERRITORY_FILL_OPACITY} from "./territory-fill-opacity.js";
import {TERRITORY_DETAILS_FLAG,readTerritoryDetails,validateTerritoryDetails,eligiblePublishedParent} from "./territory-detail-publication.js";
import {readTerritoryAppearance,readTerritoryPresets,TERRITORY_APPEARANCE_FLAG} from "./territory-appearance-store.js";
import {validateTerritoryAppearance,resolveTerritoryOverrides,TERRITORY_INHERITED_FIELDS} from "./territory-appearance-model.js";
import {measureTerritoryArea,formatTerritoryArea} from "./territory-native-area.js";
import {MODULE_ID,readAtlas} from "./atlas-storage.js";
import {listSceneRegions} from "./region-atlas.js";
import {listSceneGeography,readRegionGeography,prepareRegionGeography,GEOGRAPHY_FLAG} from "./territory-geography-storage.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {createSettingsSelect} from "./settings-select.js";
import {createSettingsSegmentedChoice} from "./settings-segmented-choice.js";
import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
import {readTerritoryCheckpointLink,prepareTerritoryCheckpointLink,territoryCheckpointLinks} from "./territory-checkpoint-link.js";
import {REGION_CHECKPOINT_FLAG} from "./region-atlas.js";
import {checkpointCategory} from "./checkpoint-types.js";
import {PUBLIC_TERRITORY_FLAG} from "./region-narration-model.js";
import {readPlayerTerritorySharing,preparePlayerTerritorySharing,PLAYER_TERRITORY_FLAG,isGridExplorationTerritory} from "./player-territory-sharing.js";
import {listPublicTerritorySettings,readPublicTerritory,preparePublicTerritory} from "./region-narration.js";
import {readAtlasJournalLinks,journalUuidFor,territoryJournalSourceFor,saveAtlasJournalLink,normalizeJournalUuid,validJournalUuid} from "./atlas-journal-links.js";
import {territoryBoundaryNeedsAdoption} from "./territory-authoring.js";
import {GRID_CONVERSION_BACKUP_FLAG} from "./territory-authoring-model.js";
import {readPendingTerritoryCellTransfer} from "./territory-grid-transfer.js";
import {atlasSettingsTitle} from "./atlas-settings-title.js";
import {inspectCheckpointTerritoryMembership} from "./territory-checkpoint-membership.js";
import {readTerritoryRoadDirectory} from "./territory-road-directory.js";
import {nativeRegionColorHex} from "./native-region-color.js";
import {createAtlasIconButton} from "./ui-action-button.js";
import {createSettingsIconButton} from "./settings-controls.js";
import {createCheckpointIconGlyph} from "./checkpoint-icon-control.js";

const pages=["Details","Appearance","Map Markers & Roads","Visibility"];
const ALPHABET=[["A–E",/^[A-E]/],["F–J",/^[F-J]/],["K–O",/^[K-O]/],["P–T",/^[P-T]/],["U–Z",/^[U-Z]/],["#",/^[^A-Z]/]];
/** Pure, locale-sensitive display grouping. Empty ranges are never rendered. */
export function territoryAlphabetGroups(items){
  const sorted=[...items].sort((a,b)=>(a.name??"").localeCompare(b.name??"",undefined,{sensitivity:"base"})||
    String(a.id??"").localeCompare(String(b.id??"")));
  const initial=item=>(item.name??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")[0]?.toUpperCase()??"#";
  return ALPHABET.map(([range,pattern])=>({range,items:sorted.filter(item=>pattern.test(initial(item)))}))
    .filter(group=>group.items.length);
}
const el=(tag,text,className)=>{
  const item=document.createElement(tag);
  if(text!==undefined)item.textContent=text;
  if(className)item.className=className;
  return item;
};

/** One settings surface for every action formerly scattered across the Territory row.
 * Metadata is staged and saved as one native Region update; geometry actions
 * retain their independent preview/confirmation workflows. */
export class AtlasTerritorySettings extends foundry.applications.api.ApplicationV2{
  static DEFAULT_OPTIONS={
    classes:["atlas-cartography"],
    window:{title:"Atlas — Territory Settings",resizable:true,minimizable:true},
    position:{width:710,height:590,left:80}
  };

  constructor({scene,regionId,actions,refresh,onLocate,creating=false}){
    const name=scene.regions?.get?.(regionId)?.name;
    super({id:`fvtt-atlas-territory-settings-${scene.id}-${regionId}`,
      window:{title:atlasSettingsTitle("Territory",name),minimizable:true},
      position:{width:Math.min(710,Math.max(390,window.innerWidth-65)),
        height:Math.min(700,Math.max(450,window.innerHeight-85))}});
    this.scene=scene;
    this.regionId=regionId;
    this.creating=creating;
    this.actions=actions;
    this.externalRefresh=refresh;
    this.onLocate=onLocate;
    this.activePage="Details";
    this.busy=false;
    this._scrollY=0;
    this.identityDraft=null;
    this.identityBaseline=null;
    this.journalDraft=undefined;
    this._membershipHooks=[];
    this._membershipQueued=false;
  }

  /** Review open native settings after authoritative Scene/Region commits.
   * Unsaved brush drafts never enter the membership calculation. */
  _watchMembership(){
    if(this._membershipHooks.length||!globalThis.Hooks?.on)return;
    const changed=doc=>{
      if(this.rendered&&doc?.id===this.regionId&&
          doc?.parent?.id===this.scene.id&&this.window?.title)
        this.window.title.textContent=atlasSettingsTitle("Territory",doc.name);
      if(this.busy||this.activePage!=="Map Markers & Roads"||!this.rendered||
          (doc?.id!==this.scene.id&&doc?.parent?.id!==this.scene.id)||
          this._membershipQueued)return;
      this._membershipQueued=true;
      queueMicrotask(()=>{
        this._membershipQueued=false;
        if(!this.busy&&this.rendered&&this.activePage==="Map Markers & Roads"&&
            globalThis.canvas?.scene?.id===this.scene.id)
          void Promise.resolve(this.render(true)).catch(error=>
            console.warn("Atlas membership refresh failed",error));
      });
    };
    for(const event of ["updateScene","createRegion","updateRegion","deleteRegion"]){
      const handle=Hooks.on(event,changed);
      this._membershipHooks.push({event,handle});
    }
  }

  _unwatchMembership(){
    for(const {event,handle} of this._membershipHooks)globalThis.Hooks?.off?.(event,handle);
    this._membershipHooks=[];
  }

  async _onRender(context,options){
    const native=this.scene.regions?.get?.(this.regionId);
    if(this.element?.dataset){
      try{this.element.dataset.atlasMode=this.creating&&!readRegionGeography(native)?"create":"edit";}
      catch{this.element.dataset.atlasMode="edit";}
    }
    await super._onRender?.(context,options);
    if(native&&this.window?.title)
      this.window.title.textContent=atlasSettingsTitle("Territory",native.name);
  }

  async _renderHTML(){
    if(!game.user?.isGM||!this.scene?.canUserModify?.(game.user,"update"))
      throw Error("Only a Scene-authorized GM can edit Territory settings.");
    const native=this.scene.regions?.get?.(this.regionId);
    if(!native)throw Error("This native Territory no longer exists in the Scene.");
    this._watchMembership();
    this._scrollY=this.element?.querySelector?.("[data-atlas-territory-settings-body]")?.scrollTop??this._scrollY;
    const summary=listSceneRegions(this.scene).find(item=>item.id===this.regionId);
    const geo=listSceneGeography(this.scene).find(item=>item.id===this.regionId);
    const draft=this.actions.draft(this.scene);
    const pending=readPendingTerritoryCellTransfer(this.scene);
    const batch=this.actions.territoryBatchState?.(this.scene);
    const batchExcluded=Boolean(batch?.total&&!batch.targets.some(item=>item.id===this.regionId));
    const polygonShapes=Array.from(native.shapes??[]);
    const isPolygon=polygonShapes.length===1&&polygonShapes[0]?.type==="polygon";
    const canEdit=!!summary?.linked&&!summary?.invalidLink&&!!geo?.geography?.kind;
    const hasBackup=native.getFlag?.(MODULE_ID,GRID_CONVERSION_BACKUP_FLAG)!=null;
    const hasSource=!!native.getFlag?.(MODULE_ID,"territoryBoundarySource");
    const boundaryStale=territoryBoundaryNeedsAdoption(native);
    let checkpointLink=null,checkpointInvalid=false;
    try{checkpointLink=readTerritoryCheckpointLink(native);}
    catch{checkpointInvalid=true;}
    let playerShared=false,sharingInvalid=false;
    try{playerShared=Boolean(readPlayerTerritorySharing(native));}
    catch{sharingInvalid=true;}
    const atlas=readAtlas(this.scene);
    const checkpoint=atlas.checkpoints?.find(item=>item.id===checkpointLink?.checkpointId);
    const journalLinks=readAtlasJournalLinks(this.scene);
    const savedJournal=territoryJournalSourceFor(journalLinks,this.regionId);
    const publicEntry=listPublicTerritorySettings(this.scene)
      .find(item=>item.id===this.regionId);

    const root=el("section",undefined,"atlas-territory-settings");
    root.setAttribute("data-atlas-territory-settings",this.regionId);
    let storedAppearance=null,appearanceError=null;
    try{storedAppearance=readTerritoryAppearance(native);}catch(error){appearanceError=error;}
    let publicDetails=null,detailsInvalid=false;
    try{publicDetails=readTerritoryDetails(native);}catch{detailsInvalid=true;}
    const baseline={publicDetails,parentPublication:eligiblePublishedParent(this.scene,this.regionId,geo?.geography?.parentRegionId),name:native.name,color:nativeRegionColorHex(native.color),appearance:storedAppearance,geography:geo?.geography??null,hidden:native.hidden===true,checkpointLink,publicName:publicEntry?.label??null,playerShared,atlasRevision:atlas.revision,journalLinks};
    if(this.journalDraft!==undefined&&
        JSON.stringify(this.journalDraft)===JSON.stringify(savedJournal))
      this.journalDraft=undefined;
    const editable=!!native.canUserModify?.(game.user,"update")&&!draft&&!pending;
    const draftGeo=this.identityDraft?this.identityDraft.geography:baseline.geography;
    if(!this.identityDraft&&this.journalDraft===undefined)this.identityBaseline=baseline;
    const header=el("header",undefined,"atlas-territory-identity");
    const tile=el("span",undefined,"atlas-navigation-identity-tile");
    const glyph=el("i");glyph.className="fa-solid fa-map";glyph.setAttribute("aria-hidden","true");tile.appendChild(glyph);
    const copy=el("div",undefined,"atlas-navigation-identity-text");
    const heading=el("strong",this.identityDraft?.name??native.name??"Unnamed Territory");
    const kindLabel=GEOGRAPHY_KINDS[draftGeo?.kind]??"Unclassified";
    copy.append(heading,el("small",`${kindLabel} · ${formatTerritoryArea(measureTerritoryArea(native,this.scene))}`));
    const headerControls=el("div",undefined,"atlas-territory-header-controls");
    if(this.onLocate){
      const locate=createSettingsIconButton({icon:"location-dot",label:"Locate Territory"});
      locate.appendChild(el("span","Locate"));locate.className+=" atlas-marker-labeled-action";locate.disabled=this.busy;
      locate.addEventListener("click",async()=>{
        if(this.busy)return;
        try{await this.minimize?.();await this.onLocate(this.regionId);}
        catch(error){ui.notifications.error(error.message??String(error));}
      });headerControls.appendChild(locate);
    }
    const overflowToggle=el("button","☰");overflowToggle.type="button";
    overflowToggle.className="atlas-territory-overflow-trigger";
    overflowToggle.setAttribute("aria-label","More Territory actions");
    const overflow=el("div",undefined,"atlas-territory-overflow");
    overflow.popover="auto";
    overflow.id="atlas-territory-actions-"+this.scene.id+"-"+this.regionId;
    overflowToggle.popoverTargetElement=overflow;
    overflowToggle.setAttribute("aria-expanded","false");
    overflow.addEventListener("toggle",event=>{
      overflowToggle.setAttribute("aria-expanded",String(event.newState==="open"));
    });
    overflow.addEventListener("click",event=>{
      if(event.target.closest?.("button")&&overflow.matches?.(":popover-open"))
        overflow.hidePopover();
    });
    overflow.addEventListener("beforetoggle",event=>{
      if(event.newState!=="open")return;
      const rect=overflowToggle.getBoundingClientRect();
      overflow.style.right=Math.max(8,window.innerWidth-rect.right)+"px";
      overflow.style.top=rect.bottom+4+"px";
      overflow.style.bottom="auto";
    });
    headerControls.append(overflowToggle,overflow);
    header.append(tile,copy,headerControls);root.appendChild(header);
    const tabBar=el("nav",undefined,"atlas-territory-settings-tabs");
    tabBar.setAttribute("role","tablist");
    tabBar.setAttribute("aria-label","Territory settings sections");
    // This editor renders one active page into a stable panel on each selection.
    const tabPrefix=`atlas-territory-${this.scene.id}-${this.regionId}`;
    const switchPage=(page,restoreFocus=false)=>{
      if(this.busy||this.activePage===page)return;
      this.activePage=page;
      this._scrollY=0;
      void this.render(true).then(()=>{
        if(restoreFocus)this.element?.querySelector?.(
          '[data-atlas-territory-page="'+page+'"]')?.focus?.();
      }).catch(error=>ui.notifications.error(error.message??String(error)));
    };
    for(const [index,page] of pages.entries()){
      const tab=el("button",page);
      tab.type="button";tab.disabled=this.busy;
      tab.id=tabPrefix+"-tab-"+index;
      tab.dataset.atlasTerritoryPage=page;
      tab.setAttribute("role","tab");
      tab.setAttribute("aria-controls",tabPrefix+"-panel");
      tab.setAttribute("aria-selected",String(this.activePage===page));
      tab.tabIndex=this.activePage===page?0:-1;
      tab.addEventListener("click",()=>switchPage(page));
      tabBar.appendChild(tab);
    }
    tabBar.addEventListener("keydown",event=>{
      const index=pages.indexOf(event.target?.dataset?.atlasTerritoryPage);
      if(index<0)return;
      const next=event.key==="ArrowRight"?(index+1)%pages.length:
        event.key==="ArrowLeft"?(index+pages.length-1)%pages.length:
        event.key==="Home"?0:event.key==="End"?pages.length-1:-1;
      if(next<0)return;
      event.preventDefault?.();
      switchPage(pages[next],true);
    });
    root.appendChild(tabBar);
    const body=el("div",undefined,"atlas-territory-settings-body");
    body.id=tabPrefix+"-panel";
    body.setAttribute("role","tabpanel");
    body.setAttribute("aria-labelledby",tabPrefix+"-tab-"+pages.indexOf(this.activePage));
    body.setAttribute("data-atlas-territory-settings-body","");
    root.appendChild(body);
    const group=(title,description)=>{
      const fieldset=el("fieldset");
      fieldset.appendChild(el("legend",title));
      if(description)fieldset.appendChild(el("p",description,"hint"));
      body.appendChild(fieldset);
      return fieldset;
    };
    const footer=el("footer",undefined,"atlas-territory-settings-footer");
    const isDirty=()=>Boolean(this.identityDraft)||
      this.journalDraft!==undefined&&
      JSON.stringify(this.journalDraft)!==JSON.stringify(territoryJournalSourceFor(this.identityBaseline.journalLinks,this.regionId));
    const status=el("small",isDirty()?"Unsaved changes":"No unsaved changes");
    const cancel=el("button","Cancel");cancel.type="button";
    const save=el("button","Save Territory");save.type="button";save.classList.add("atlas-territory-save");
    const syncDraft=()=>{status.textContent=isDirty()?"Unsaved changes":"No unsaved changes";
      save.disabled=!isDirty()||!editable||this.busy;cancel.disabled=!isDirty()||this.busy;};
    const stageIdentity=(name,color)=>{
      if(this.busy||!editable)return;
      const next={...this.identityDraft??this.identityBaseline,name,color};
      this.identityDraft=JSON.stringify(next)===JSON.stringify(this.identityBaseline)?null:next;
      heading.textContent=name||"Unnamed Territory";syncDraft();
    };
    cancel.addEventListener("click",async()=>{if(this.busy)return;this.identityDraft=null;this.journalDraft=undefined;await this.render(true);});
    save.addEventListener("click",async()=>{
      const invalid=root.querySelector?.('[aria-invalid="true"]');
      if(invalid){invalid.focus?.();return;}
      if(this.busy||!isDirty())return;
      this.busy=true;root.inert=true;syncDraft();
      try{
        const current=this.scene.regions?.get?.(this.regionId);
        const prior=this.identityBaseline,next=this.identityDraft??prior;
        if(!game.user?.isGM||!this.scene.canUserModify?.(game.user,"update")||
          current!==native||current.parent?.id!==this.scene.id||!current.canUserModify?.(game.user,"update")||
          this.actions.draft(this.scene)||readPendingTerritoryCellTransfer(this.scene)||
          current.name!==prior.name||nativeRegionColorHex(current.color)!==prior.color||
          JSON.stringify(readTerritoryAppearance(current))!==JSON.stringify(prior.appearance)||
          JSON.stringify(readRegionGeography(current))!==JSON.stringify(prior.geography)||(current.hidden===true)!==prior.hidden)
          throw Error("Territory changed or is no longer editable. Cancel and review the current Region.");
        const latestJournal=readAtlasJournalLinks(this.scene);
        if(JSON.stringify(latestJournal)!==JSON.stringify(prior.journalLinks))
          throw Error("Territory Journal associations changed. Cancel and review before saving.");
        if(this.journalDraft?.source==="direct"&&!validJournalUuid(this.journalDraft.uuid))
          throw Error("Choose a valid Journal Entry or Journal Page UUID.");
        if(this.journalDraft?.source==="checkpoint"&&
          !atlas.checkpoints?.some(cp=>cp.id===this.journalDraft.checkpointId))
          throw Error("Choose an existing Map Marker for the Journal.");
        const name=next.name.trim();
        if(!name)throw Error("Enter a Territory name.");
        const changes={};
        if(next.hidden!==prior.hidden){
          if(prior.hidden&&!next.hidden&&(prior.publicName||prior.playerShared))
            throw Error("Revoke existing player publication before making this hidden Region visible.");
          changes.hidden=next.hidden;
        }
        if(name!==prior.name)changes.name=name;
        if(next.color!==prior.color){
          const color=nativeRegionColorHex(next.color);
          if(!color)throw Error("Choose a valid Region color.");
          changes.color=color;
        }
        if(JSON.stringify(next.geography)!==JSON.stringify(prior.geography)){
          const {target}=prepareRegionGeography(this.scene,this.regionId,{next:next.geography,expected:prior.geography,expectedName:prior.name,expectedHidden:prior.hidden});
          const prefix="flags."+MODULE_ID+".";
          if(target){
            // Keep a single patch per flag. Foundry recursively merges objects;
            // deletion markers must accompany the retained Road overrides.
            const roadOverrides={...target.roadOverrides};
            for(const id of Object.keys(prior.geography?.roadOverrides??{}))
              if(!Object.hasOwn(target.roadOverrides,id))roadOverrides["-="+id]=null;
            changes[prefix+GEOGRAPHY_FLAG]={...target,roadOverrides};
          }else changes[prefix+"-="+GEOGRAPHY_FLAG]=null;
        }
        if(JSON.stringify(next.appearance)!==JSON.stringify(prior.appearance)){
          if(!summary?.linked||!next.geography||appearanceError)throw Error("Classify and link this Territory before editing appearance.");
          const appearance=validateTerritoryAppearance(next.appearance);
          for(const key of ["fillOpacity","lineColor","lineEnabled","linePattern","iconSource","iconId","iconPath","iconPlayerVisible","inheritFields"])
            if(Object.hasOwn(prior.appearance??{},key)&&!Object.hasOwn(appearance,key))
              appearance["-="+key]=null;
          changes["flags."+MODULE_ID+"."+TERRITORY_APPEARANCE_FLAG]=appearance;
        }
        const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
        const flag=(key,value)=>{changes["flags."+MODULE_ID+"."+(value===null?"-=":"")+key]=value;};
        const expected={expectedName:prior.name,expectedHidden:prior.hidden};
        if(checkpointInvalid||sharingInvalid||publicEntry?.invalid)throw Error("Resolve unsupported publication or association metadata first.");
        if(changed(readTerritoryCheckpointLink(current),prior.checkpointLink)||
          (readPublicTerritory(current)?.label??null)!==prior.publicName||
          Boolean(readPlayerTerritorySharing(current))!==prior.playerShared||detailsInvalid||changed(readTerritoryDetails(current),prior.publicDetails))
          throw Error("Territory connections or publication changed. Review and retry.");
        if(changed(next.checkpointLink,prior.checkpointLink)||changed(next.geography,prior.geography)&&next.checkpointLink){
          const result=prepareTerritoryCheckpointLink(this.scene,this.regionId,{...expected,
            checkpointId:next.checkpointLink?.checkpointId??null,expected:prior.checkpointLink,
            expectedAtlasRevision:prior.atlasRevision,geography:next.geography});
          if(changed(result.next,result.prior))flag(REGION_CHECKPOINT_FLAG,result.next);
        }
        if(next.publicName!==prior.publicName){
          const result=preparePublicTerritory(this.scene,this.regionId,{...expected,
            enabled:next.publicName!==null,label:next.publicName??"",
            expected:prior.publicName?{schemaVersion:1,enabled:true,label:prior.publicName}:null});
          if(next.publicName!==null){
            const latest=readAtlas(this.scene);
            const marker=latest.checkpoints?.find(cp=>cp.id===next.checkpointLink?.checkpointId);
            if(latest.revision!==prior.atlasRevision||next.publicName!==(marker?.name??name).trim())
              throw Error("The proposed published name changed. Review and explicitly publish again.");
          }
          flag(PUBLIC_TERRITORY_FLAG,result.next);
        }
        if(next.playerShared!==prior.playerShared||changed(next.geography,prior.geography)&&next.playerShared){
          const result=preparePlayerTerritorySharing(this.scene,this.regionId,{...expected,visible:next.playerShared,
            expected:prior.playerShared?{schemaVersion:1,visible:true}:null,geography:next.geography});
          if(changed(result.next,result.prior))flag(PLAYER_TERRITORY_FLAG,result.next);
        }
        let details=validateTerritoryDetails(next.publicDetails);
        if(!next.publicName||!next.playerShared)details=null;
        if(details?.parent){
          const parentName=eligiblePublishedParent(this.scene,this.regionId,next.geography?.parentRegionId);
          if(next.geography?.parentRegionId!==prior.geography?.parentRegionId)
            throw Error("Disable parent publication before changing the parent Territory.");
          if(!prior.publicDetails?.parent&&(!parentName||parentName!==prior.parentPublication))
            throw Error("Parent publication changed or is unavailable. Cancel and review the current parent.");
        }
        if(changed(details,prior.publicDetails)){
          if((details?.parent||details?.area)&&(!next.publicName||!next.playerShared||current.hidden===true))
            throw Error("Publish the name and share the boundary before publishing additional details.");
          flag(TERRITORY_DETAILS_FLAG,details);
        }
        if(Object.keys(changes).length)await current.update(changes);
        if(this.journalDraft!==undefined&&
            JSON.stringify(this.journalDraft)!==JSON.stringify(territoryJournalSourceFor(prior.journalLinks,this.regionId))){
          // Scene Journal links and native Region updates are separate authorities;
          // retain the draft if the second write fails (no silent rollback).
          await saveAtlasJournalLink(this.scene,{kind:"territory",id:this.regionId,
            source:this.journalDraft,expected:prior.journalLinks});
        }
        this.identityDraft=null;this.journalDraft=undefined;this.externalRefresh?.();
      }catch(error){ui.notifications.error(error.message??String(error));}
      finally{this.busy=false;root.inert=false;await this.render(true);}
    });
    // Footer actions are assembled below; Paint must precede status and Save.
    const stageGeography=next=>{
      if(this.busy||!editable)return;
      const candidate={...this.identityDraft??this.identityBaseline,geography:next};
      this.identityDraft=JSON.stringify(candidate)===JSON.stringify(this.identityBaseline)?null:candidate;
      syncDraft();
    };
    const geographyDraft=()=>this.identityDraft?this.identityDraft.geography:baseline.geography;
    const stageField=(key,value)=>{
      if(this.busy||!editable)return;
      const candidate={...(this.identityDraft??this.identityBaseline),[key]:value};
      this.identityDraft=JSON.stringify(candidate)===JSON.stringify(this.identityBaseline)?null:candidate;
      syncDraft();
    };
    const action=(into,title,detail,run,{disabled=false,danger=false,refresh=true,icon}={})=>{
      const row=el("div",undefined,"atlas-territory-settings-action");
      const text=el("div");text.appendChild(el("strong",title));
      text.appendChild(el("p",detail,"hint"));
      const btn=el("button",title);
      btn.type="button";
      if(icon){
        btn.classList.add("atlas-icon-button");
        btn.title=title;
        btn.setAttribute("aria-label",title);
        const glyph=el("i",undefined,`fa-solid fa-${icon}`);
        glyph.setAttribute("aria-hidden","true");
        btn.replaceChildren(glyph);
      }
      btn.disabled=disabled||this.busy;
      if(danger)btn.classList.add("atlas-danger");
      btn.addEventListener("click",async()=>{
        if(this.busy)return;
        if(this.identityDraft||this.journalDraft!==undefined){ui.notifications.error("Save or cancel your Territory changes first.");return;}
        this.busy=true;btn.disabled=true;
        try{
          await run();
          if(refresh)this.externalRefresh?.();
        }catch(error){ui.notifications.error(error.message??String(error));}
        finally{
          // Clear the transient lock BEFORE re-rendering. Otherwise every
          // newly created button inherits disabled=true and stays grey until
          // an unrelated tab switch happens.
          this.busy=false;
          btn.disabled=disabled;
          // A Locate action deliberately minimizes this window so the GM can
          // see the map. Re-rendering a minimized native v14 window is not
          // needed and must not bring it back in front of the highlight.
          if(!this.scene.regions?.get?.(this.regionId))await this.close();
          else if(this.rendered!==false&&!this.minimized)await this.render(true);
        }
      });
      if(into===overflow)into.appendChild(btn);
      else if(icon)into.appendChild(btn);
      else{row.append(text,btn);into.appendChild(row);}
    };
    if(this.activePage==="Details"){
      const general=group("Territory identity",
        "Native Foundry Region details and Atlas geographic classification are edited separately; neither changes map geometry without confirmation.");
      const list=el("dl",undefined,"atlas-territory-settings-facts");
      const fact=(term,value)=>{list.append(el("dt",term),el("dd",value));};
      const nameField=el("label","Name");nameField.className="atlas-territory-name-field";
      const nameInput=el("input");nameInput.type="text";nameInput.required=true;
      nameInput.setAttribute("aria-label","Territory name");
      nameInput.value=this.identityDraft?.name??baseline.name;
      nameInput.disabled=!editable||this.busy;nameField.appendChild(nameInput);
      general.appendChild(nameField);
      fact("Atlas",summary?.linked?"Linked":"Native only");
      fact(settingsLabel("territoryType"),geo?.invalid?"Unsupported flag":
        GEOGRAPHY_KINDS[geo?.geography?.kind]??"Unclassified");
      const parent=this.scene.regions?.get?.(geo?.geography?.parentRegionId);
      fact("Parent",parent?.name??"None");
      general.appendChild(list);
      nameInput.addEventListener("input",()=>stageIdentity(nameInput.value,this.identityDraft?.color??baseline.color));
      const classification=group("Geographic classification","Classification does not publish information or change native boundaries.");
      if(summary?.linked&&!geo?.invalid&&!summary?.invalidLink){
        const current=geographyDraft();
        const kind=createSettingsSelect([["","Unclassified"],...Object.entries(GEOGRAPHY_KINDS)],{selectedId:current?.kind??"",ariaLabel:settingsLabel("territoryType")});
        const parents=listSceneGeography(this.scene).filter(item=>item.id!==this.regionId&&item.linked&&!item.invalid&&["continent","area"].includes(item.geography?.kind));
        const choices=[["","Automatic / none"],...parents.map(item=>[item.id,item.name])];
        if(current?.parentRegionId&&!parents.some(item=>item.id===current.parentRegionId))choices.push([current.parentRegionId,"Unavailable parent — review"]);
        const parent=createSettingsSelect(choices,{selectedId:current?.parentRegionId??"",ariaLabel:"Parent Territory"});
        kind.disabled=!editable||this.busy;parent.disabled=kind.disabled||!current||current.kind==="continent";
        kind.addEventListener("change",async()=>{
      if(this.busy||!editable)return;
          const prior=geographyDraft();
          stageGeography(kind.value?{schemaVersion:1,kind:kind.value,parentRegionId:kind.value==="continent"?null:prior?.parentRegionId??null,roadOverrides:prior?.roadOverrides??{}}:null);
          await this.render(true);
        });
        parent.addEventListener("change",()=>{const prior=geographyDraft();if(prior)stageGeography({...prior,parentRegionId:parent.value||null});});
        for(const [label,control] of [[settingsLabel("territoryType"),kind],["Parent Territory",parent]]){const field=el("label",label);field.appendChild(control);classification.appendChild(field);}
      }else classification.appendChild(el("p","Link this Region to Atlas and resolve invalid metadata before classifying.","hint"));
      action(general,summary?.linked?"Remove Atlas link":"Link to Atlas",
        "Keep the native Region and its Shapes. Existing Map Marker associations are protected.",
        ()=>this.actions.setNativeRegionLink(this.scene,this.regionId,!summary?.linked,this.externalRefresh),
        {disabled:!!draft||!!summary?.invalidLink,danger:!!summary?.linked});
      const markerGroup=group("Linked Map Marker","Choose a compatible Map Marker for semantic association and Territory icon labels.");
      const selectedMarker=(this.identityDraft??baseline).checkpointLink?.checkpointId??"";
      const owners=territoryCheckpointLinks(this.scene);
      const markerOptions=[["","None"],...(atlas.checkpoints??[]).filter(cp=>
        checkpointCategory(this.scene,cp.id)===geographyDraft()?.kind&&
        !owners.some(entry=>entry.regionId!==this.regionId&&entry.link?.checkpointId===cp.id))
        .map(cp=>[cp.id,cp.name])];
      if(selectedMarker&&!markerOptions.some(([id])=>id===selectedMarker))
        markerOptions.push([selectedMarker,"Current association — review compatibility"]);
      const markerPicker=createSettingsSelect(markerOptions,{selectedId:selectedMarker,ariaLabel:"Linked Map Marker"});
      markerPicker.disabled=!editable||this.busy||!summary?.linked||checkpointInvalid||
        owners.some(entry=>entry.invalid);
      markerPicker.addEventListener("change",()=>{
        if(this.busy||!editable)return;
        stageField("checkpointLink",markerPicker.value?{schemaVersion:1,checkpointId:markerPicker.value}:null);
      });
      markerGroup.appendChild(markerPicker);
      const journalGroup=group("Journal association","Choose a direct Journal Entry/Page or the Journal of an Atlas Map Marker.");
      const effectiveJournal=this.journalDraft===undefined?savedJournal:this.journalDraft;
      const source=createSettingsSelect([["","None"],["direct","Direct Journal Entry / Page"],["checkpoint","Map Marker Journal"]],
        {selectedId:effectiveJournal?.source??"",ariaLabel:"Territory Journal source"});
      source.disabled=!editable||this.busy;
      source.addEventListener("change",async()=>{
        if(this.busy||!editable)return;
        this.journalDraft=source.value==="direct"?{source:"direct",uuid:""}:
          source.value==="checkpoint"?{source:"checkpoint",checkpointId:""}:null;
        await this.render(true);
      });
      journalGroup.appendChild(source);
      if(effectiveJournal?.source==="direct"){
        const field=el("label","Journal Entry/Page UUID"),input=el("input");
        input.type="text";input.value=effectiveJournal.uuid;
        input.disabled=!editable||this.busy;
        input.setAttribute("aria-label","Territory Journal UUID");
        input.addEventListener("input",()=>{
          if(this.busy||!editable)return;
          this.journalDraft={source:"direct",uuid:normalizeJournalUuid(input.value)};
          syncDraft();
        });
        field.appendChild(input);journalGroup.appendChild(field);
      }else if(effectiveJournal?.source==="checkpoint"){
        const picker=createSettingsSelect([["","Select Map Marker"],...(atlas.checkpoints??[]).map(cp=>[cp.id,cp.name])],
          {selectedId:effectiveJournal.checkpointId,ariaLabel:"Journal Map Marker"});
        picker.disabled=!editable||this.busy;
        picker.addEventListener("change",()=>{
          if(this.busy||!editable)return;
          this.journalDraft=picker.value?{source:"checkpoint",checkpointId:picker.value}:null;
          syncDraft();
        });
        journalGroup.appendChild(picker);
      }
    }
    if(this.activePage==="Appearance"){
      const previewGroup=group("Map preview");
      const sample=el("div",undefined,"atlas-territory-map-sample");
      const preview=el("div",undefined,"atlas-territory-color-preview");
      const banner=el("div",undefined,"atlas-territory-preview-banner");
      const first=el("div",undefined,"atlas-territory-preview-first");
      const iconPreview=el("span",undefined,"atlas-territory-preview-icon");
      const namePreview=el("span"),journalPreview=el("span"),detailPreview=el("div");
      first.append(iconPreview,namePreview,journalPreview);banner.append(first,detailPreview);
      preview.appendChild(banner);sample.appendChild(preview);
      sample.className+=" atlas-record-preview-sample";sample.title="Hover or focus to preview hover-only labels.";
      sample.tabIndex=0;sample.setAttribute("aria-label","Map preview");previewGroup.appendChild(sample);
      if(appearanceError)previewGroup.appendChild(el("p",appearanceError.message,"hint"));
      else if(summary?.linked&&!summary?.invalidLink&&geographyDraft()?.kind){
        const {fillOpacity:presetOpacity,...preset}=readTerritoryPresets().presets[geographyDraft().kind];
        const defaultOpacity=presetOpacity??DEFAULT_TERRITORY_FILL_OPACITY[geographyDraft().kind==="continent"?"continent":"other"];
        const read=()=>resolveTerritoryOverrides(this.identityDraft?.appearance??storedAppearance??preset,preset);
        const marker=()=>atlas.checkpoints?.find(cp=>cp.id===(this.identityDraft??baseline).checkpointLink?.checkpointId);
        const regionColor=()=>this.identityDraft?.color??baseline.color??"#28463d";
        const region=group("Region"),bannerGroup=group("Banner");
        const details=createSettingsRows();details.className+=" atlas-territory-banner-details";
        let player=false,zoom=1;
        const canPreviewPlayer=baseline.playerShared&&!baseline.hidden&&isGridExplorationTerritory(native);
        const controls=el("div",undefined,"atlas-preview-options");
        const toggle=(items,label,change)=>{
          const select=createSettingsSelect(items,{selectedId:items[0][0],ariaLabel:label});
          select.hidden=true;
          controls.append(select,createSettingsSegmentedChoice(select,items,{label,onChange:change}).element);
        };
        if(canPreviewPlayer)toggle([["gm",settingsLabel("gm")],["player",settingsLabel("player")]],
          "Preview viewer",value=>{player=value==="player";refreshPreview();});
        else controls.appendChild(el("small",settingsLabel("hiddenFromPlayers")));
        toggle([["near",settingsLabel("near")],["far",settingsLabel("far")]],
          "Preview zoom",value=>{zoom=value==="far" ? .35 : 1;refreshPreview();});
        previewGroup.appendChild(controls);
        const overrides=new Map();
        const differs=(key,value)=>JSON.stringify(value)!==JSON.stringify(preset[key]);
        const regionKeys=["iconSource","iconSize","linePattern","lineColor","lineEnabled","fillOpacity","regionColor"];
        const bannerKeys=["fontSize","nameColor","nameBorderEnabled","nameBorderColor","labelMode"];
        const overrideCount=keys=>keys.filter(key=>key==="fillOpacity"?read().fillOpacity!=null:
          key==="regionColor"?Boolean(read().regionColor&&differs(key,read().regionColor)):
          differs(key,read()[key])).length;
        const refreshPreview=()=>{
          const appearance=read(),linked=marker(),geography=geographyDraft();
          let visibleMarker=linked,scale=1,approved=null;
          if(player){
            visibleMarker=null;
            try{
              visibleMarker=playerAtlasOverlay(atlas,readPartyExploration(this.scene)).checkpoints
                .find(candidate=>candidate.id===linked?.id)??null;
              approved=publishedTerritoryDetails(this.scene,native);
            }catch{/* Keep private details out of the player sample. */}
            try{scale=validateAtlasLayers(game.settings.get(MODULE_ID,ATLAS_LAYERS_SETTING)).territoryFillScale;}catch{}
          }
          const journal=territoryJournalSourceFor(journalLinks,this.regionId);
          const journalLinked=journal?journalUuidFor(journalLinks,"territory",this.regionId):
            visibleMarker?journalUuidFor(journalLinks,"checkpoint",visibleMarker.id):null;
          const data=territoryBanner(appearance,{
            name:player?baseline.publicName:linked?.name??this.identityDraft?.name??baseline.name,
            kind:GEOGRAPHY_KINDS[geography.kind],marker:visibleMarker,player,
            journal:!player&&Boolean(journalLinked),
            parent:player?approved?.parent:this.scene.regions?.get?.(geography.parentRegionId)?.name,
            area:player?approved?.area:formatTerritoryArea(measureTerritoryArea(native,this.scene))
          });
          const icon=data.icon,sizes=territoryBannerScreenSizes(data,zoom);
          iconPreview.hidden=!icon;iconPreview.replaceChildren();
          if(icon){
            const glyph=icon.type==="fa"?createCheckpointIconGlyph(icon.icon):el(icon.type==="image"?"img":"span");
            if(icon.type==="image"){glyph.src=icon.image;glyph.alt="";}
            const size=sizes.icon+"px";
            glyph.style.fontSize=size;glyph.style.width=size;glyph.style.height=size;glyph.style.color=icon.color;
            if(icon.type==="dot"){
              glyph.style.borderRadius="50%";glyph.style.backgroundColor=icon.color;
              glyph.style.border=icon.borderEnabled?"2px solid "+icon.borderColor:"none";
            }
            iconPreview.appendChild(glyph);
          }
          namePreview.textContent=data.name;
          journalPreview.textContent=data.journal?"📖":"";
          detailPreview.textContent=data.detail;
          detailPreview.hidden=!data.detail;
          detailPreview.style.fontSize=sizes.detail+"px";
          banner.style.fontSize=sizes.name+"px";banner.style.color=data.color;
          banner.style.webkitTextStroke=data.outline?"1px "+data.outline:"0";
          banner.style.paintOrder="stroke fill";
          sample.dataset.labelMode=data.shown?data.mode:"off";details.hidden=appearance.labelMode==="off";
          const source=appearance.iconSource??(appearance.components.includes("icon")?"inherit":"off");
          const sourceLabel={off:"No icon",inherit:"Inherited icon",fa:"Font Awesome",foundry:"Foundry image"}[source]??"Icon";
          const opacity=Math.round((appearance.fillOpacity??defaultOpacity)*100);
          setAppearanceSectionSummary(region,
            [sourceLabel,appearance.linePattern??"solid",opacity+"%",regionColor(),overrideCount(regionKeys)+" changed"].join(" · "));
          setAppearanceSectionSummary(bannerGroup,appearance.labelMode==="off"?"Off · Hidden":
            [appearance.labelMode==="hover"?"On hover":"Always",appearance.fontSize+"px",appearance.nameColor??"#ffffff",overrideCount(bannerKeys)+" changed"].join(" · "));
          previewTerritoryLine(preview,appearance,regionColor(),defaultOpacity,scale);
          for(const [key,indicator] of overrides)indicator.hidden=!differs(key,appearance[key]);
        };
        const stage=next=>{
          if(this.busy||!editable)return;
          try{stageField("appearance",validateTerritoryAppearance(next));refreshPreview();}
          catch(error){ui.notifications.error(error.message??String(error));}
        };
        const change=(key,value)=>{
          if(this.busy||!editable)return;
          stage({...read(),[key]:value,inheritFields:(read().inheritFields??[]).filter(field=>field!==key)});
          if(key==="regionColor"){stageIdentity(this.identityDraft?.name??baseline.name,value);refreshPreview();}
        };
        const disabled=!editable||this.busy;
        const decorate=(wrapper,key,label)=>{
          const indicator=createSettingsOverrideIndicator(label,async()=>{
            if(disabled)return;
            const current=read();
            const inheritFields=TERRITORY_INHERITED_FIELDS.includes(key)?
              [...new Set([...(current.inheritFields??[]),key])]:current.inheritFields??[];
            stage(resolveTerritoryOverrides({...current,inheritFields},preset)??current);
            if(key==="regionColor"){
              stage({...read(),regionColor:preset.regionColor??null});
              stageIdentity(this.identityDraft?.name??baseline.name,preset.regionColor??baseline.color);
            }
            await this.render(true);
          },disabled);
          wrapper.appendChild(indicator);overrides.set(key,indicator);
        };
        const field=(key,label,type)=>{
          const wrapper=el("label",label),input=createSettingsInput(type,
            read()[key]??(key==="regionColor"?regionColor():"#ffffff"),{ariaLabel:label});
          input.disabled=disabled;input.addEventListener("change",()=>change(key,type==="checkbox"?input.checked:input.value));
          wrapper.appendChild(input);decorate(wrapper,key,label);return wrapper;
        };
        region.append(territoryIconControls({read,stage,linked:!!marker(),linkedMarker:marker(),editable:!disabled,decorate,allowPublication:true}),
          territoryLineControls({appearance:read(),defaultOpacity,regionColor:regionColor(),
            regionColorField:field("regionColor","Region color","color"),change,disabled,decorate}));
        const modes=[["off","Off"],["hover","On hover"],["always","Always"]];
        const mode=createSettingsSelect(modes,{selectedId:read().labelMode,ariaLabel:"Banner display"});
        mode.hidden=true;mode.disabled=disabled;
        mode.addEventListener("change",()=>change("labelMode",mode.value));
        const choices=createSettingsSegmentedChoice(mode,modes,{onChange:value=>change("labelMode",value)});
        const display=el("div",undefined,"atlas-settings-banner-choice");
        display.append(el("span","Banner display"),mode,choices.element);
        decorate(display,"labelMode","Banner display");
        const size=el("div",settingsLabel("labelSize"),"atlas-settings-captioned-control");
        const range=createSettingsNumberRange(read().fontSize,{min:10,max:48,label:"Font size (px)",unit:"px",
          onInput:value=>change("fontSize",value)});
        range.slider.disabled=range.number.disabled=disabled;
        size.appendChild(range.element);decorate(size,"fontSize",settingsLabel("labelSize"));
        details.append(size,field("nameColor",settingsLabel("labelTextColor"),"color"),
          createSettingsControlPair(field("nameBorderEnabled",settingsLabel("labelOutline"),"checkbox"),
            field("nameBorderColor",settingsLabel("outlineColor"),"color")));
        const components=el("div",undefined,"atlas-settings-checklist");
        for(const [key,title] of [["kind",settingsLabel("territoryType")],["parent",settingsLabel("parentTerritory")],["area",areaUnitLabel(this.scene)]]){
          const wrapper=el("label",title),input=el("input");
          input.type="checkbox";input.checked=read().components.includes(key);input.disabled=disabled;
          input.addEventListener("change",()=>change("components",input.checked?
            [...read().components,key]:read().components.filter(value=>value!==key)));
          wrapper.prepend(input);components.appendChild(wrapper);
        }
        details.appendChild(components);bannerGroup.append(display,details);refreshPreview();
      }else previewGroup.appendChild(el("p","Link and classify this Territory to customize its appearance.","hint"));
    }
    if(this.activePage==="Map Markers & Roads"){
      const report=inspectCheckpointTerritoryMembership(this.scene);
      const markerItems=report.available?(report.items??[]).filter(item=>item.regionId===this.regionId&&item.contains)
        .map(item=>({id:item.checkpointId,name:item.checkpointName})):[];
      const directory=readTerritoryRoadDirectory(this.scene,atlas);
      const branch=(nodes)=>{
        for(const node of nodes){
          if(node.id===this.regionId)return node;
          const child=branch(node.children??[]);if(child)return child;
        }
        return null;
      };
      const roadIds=new Set(branch(directory.tree??[])?.roadIds??[]);
      const roadItems=directory.geometryAvailable?(atlas.roads??[]).filter(road=>roadIds.has(road.id)):[];
      for(const [title,items,kind] of [["Map Markers",markerItems,"marker"],["Roads",roadItems,"road"]]){
        const field=group(title,items.length?"Expand an alphabetical range to browse.":"No records in this Territory.");
        for(const {range,items:members} of territoryAlphabetGroups(items)){
          const details=el("details");
          details.appendChild(el("summary",range+" ("+members.length+")"));
          for(const item of members){
            const row=el("div",undefined,"atlas-territory-settings-action");
            row.appendChild(el("span",item.name));
            if(kind==="marker"&&typeof this.actions.selectCheckpoint==="function"){
              const locate=createSettingsIconButton({icon:"location-dot",label:"Locate "+item.name});
              locate.addEventListener("click",async()=>{
                if(this.busy)return;
                try{await this.minimize?.();await this.actions.selectCheckpoint(this.scene,item.id);}
                catch(error){ui.notifications.error(error.message??String(error));}
              });
              row.appendChild(locate);
            }
            if(kind==="road"&&typeof this.actions.locateRoad==="function"){
              const locate=createSettingsIconButton({icon:"location-dot",label:"Locate "+item.name});
              locate.addEventListener("click",async()=>{
                if(this.busy)return;
                try{await this.minimize?.();await this.actions.locateRoad(this.scene,item.id);}
                catch(error){ui.notifications.error(error.message??String(error));}
              });
              row.appendChild(locate);
            }
            if(kind==="road"&&typeof this.actions.openRoadSettings==="function"){
              const open=el("button","Open settings "+item.name);open.type="button";
              open.addEventListener("click",async()=>{
                if(this.busy||this.identityDraft||this.journalDraft!==undefined)return;
                try{await this.actions.openRoadSettings(this.scene,item,this.externalRefresh);}
                catch(error){ui.notifications.error(error.message??String(error));}
              });
              row.appendChild(open);
            }
            if(kind==="marker"&&typeof this.actions.editCheckpointAppearance==="function"){
              const open=el("button","Open settings "+item.name);open.type="button";
              open.addEventListener("click",async()=>{
                if(this.busy||this.identityDraft||this.journalDraft!==undefined)return;
                try{await this.actions.editCheckpointAppearance(this.scene,
                  atlas.checkpoints.find(cp=>cp.id===item.id),this.externalRefresh);}
                catch(error){ui.notifications.error(error.message??String(error));}
              });
              row.appendChild(open);
            }
            details.appendChild(row);
          }
          field.appendChild(details);
        }
      }
      if(!report.available)body.appendChild(el("p",report.reason,"hint"));
      if(!directory.geometryAvailable)body.appendChild(el("p","Open this Scene canvas to calculate Road membership.","hint"));
    }
    if(this.activePage==="Visibility"){
      const visibility=group("Territory presentation",
        "Public Journey names and player-visible boundary geometry are separate GM permissions. " +
        "Foundry Fog of War still masks unexplored boundaries.");
      const status=el("p",`Native: ${(this.identityDraft??baseline).hidden?"Hidden":"Visible"} · `+
        `Journey: ${publicEntry?.label?`Public (${publicEntry.label})`:"Private"} · `+
        `Player boundary: ${sharingInvalid?"Unsupported":(this.identityDraft??baseline).playerShared?"Shared":"Hidden"}`,"hint");
      visibility.appendChild(status);
      const value=this.identityDraft??baseline;
      const proposed=(atlas.checkpoints?.find(cp=>cp.id===value.checkpointLink?.checkpointId)?.name??value.name).trim();
      const toggle=(label,checked,disabled,handler)=>{
        const field=el("label",label),input=el("input");input.type="checkbox";input.checked=checked;input.disabled=disabled;
        input.addEventListener("change",async()=>{if(this.busy||!editable)return;handler(input.checked);await this.render(true);});field.appendChild(input);visibility.appendChild(field);
      };
      toggle("Native Region visible",!value.hidden,!editable||this.busy,
        checked=>stageField("hidden",!checked));
      toggle("Publish Territory name",value.publicName!==null,!editable||this.busy||publicEntry?.invalid||(!value.publicName&&native.hidden===true),
        checked=>stageField("publicName",checked?proposed:null));
      visibility.appendChild(el("p",value.publicName?"Published name: "+value.publicName:"Name to publish: "+proposed,"hint"));
      if(value.publicName&&value.publicName!==proposed){
        const replace=el("button","Publish current name instead");replace.type="button";replace.disabled=!editable||this.busy||native.hidden===true;
        replace.addEventListener("click",async()=>{stageField("publicName",proposed);await this.render(true);});visibility.appendChild(replace);
      }
      visibility.appendChild(el("p","Use the footer eye button to share or hide explored boundaries. Save Territory applies the change.","hint"));
      const details=value.publicDetails??{schemaVersion:1,parent:false,area:false};
      for(const [key,label] of [["parent","Publish parent Territory (public name only)"],["area","Publish total Territory area (reveals full extent)"]]){
        toggle(label,details[key],!editable||this.busy||detailsInvalid||(!details[key]&&(!value.publicName||!value.playerShared||(key==="parent"&&!eligiblePublishedParent(this.scene,this.regionId,value.geography?.parentRegionId)))),
          checked=>{const latest=(this.identityDraft??baseline).publicDetails??{schemaVersion:1,parent:false,area:false};stageField("publicDetails",{...latest,[key]:checked});});
      }
      visibility.appendChild(el("p","Area publication explicitly reveals the total measured extent, even before all cells are explored. Parent names require independent publication and boundary sharing.","hint"));
      visibility.appendChild(el("p","Published names remain unchanged until explicitly replaced. Appearance does not grant discovery or Journal access.","hint"));
    }
    action(footer,"Edit Territory boundary","Edit Territory boundary on the canvas.",
      ()=>this.actions.editTerritoryBoundary(this.scene,this.regionId,this.externalRefresh),
      {icon:"pen-to-square",disabled:!!draft||!!pending||batchExcluded||!canEdit});
    if(geographyDraft()?.kind){
      const changePreset=el("button","Change preset…");
      changePreset.type="button";
      changePreset.disabled=!editable||this.busy;
      changePreset.addEventListener("click",async()=>{
        if(!editable||this.busy)return;
        stageField("appearance",readTerritoryPresets().presets[geographyDraft().kind]);
        await this.render(true);
      });
      overflow.appendChild(changePreset);
    }
    action(overflow,"Save as preset…","Use this Territory’s saved Appearance for its World geographic type.",
      ()=>this.actions.saveTerritoryPreset(this.scene,this.regionId),
      {disabled:typeof this.actions.saveTerritoryPreset!=="function"||!geographyDraft()?.kind});
    action(overflow,"Native Region settings","Manage native Shapes, elevation and Behaviors.",
      ()=>this.actions.configureRegion(this.scene,this.regionId));
      if(isPolygon)action(overflow,"Convert polygon to hex/grid",
        "Preview the selected native polygon as grid cells before applying.",
        ()=>this.actions.previewTerritoryGridConversion(this.scene,this.regionId,this.externalRefresh),
        {disabled:!!draft||!canEdit});
      if(hasBackup)action(overflow,"Restore original polygon",
        "Recover the backed-up polygon created before grid conversion.",
        ()=>this.actions.restoreTerritoryPolygon(this.scene,this.regionId,this.externalRefresh),
        {disabled:!!draft||!summary?.linked||!!summary?.invalidLink});
      action(overflow,"Adopt native boundary",
        boundaryStale?"Import externally changed native Shapes into Atlas boundary controls.":
          "Available after native Shapes change outside Atlas.",
        ()=>this.actions.adoptNativeTerritoryBoundary(this.scene,this.regionId,this.externalRefresh),
        {disabled:!!draft||!canEdit||!boundaryStale});
    action(overflow,"Delete Territory…","Requires explicit confirmation and native permission validation.",
      ()=>this.actions.deleteTerritory(this.scene,this.regionId,this.externalRefresh),
      {disabled:typeof this.actions.deleteTerritory!=="function",danger:true});
    const sharingAction=el("button",undefined,"atlas-icon-button");
    sharingAction.type="button";
    const updateSharingAction=()=>{
      const value=this.identityDraft??baseline;
      const shown=value.playerShared;
      sharingAction.title=shown?"Hide Territory boundary from players":"Share explored Territory boundary with players";
      sharingAction.setAttribute("aria-label",sharingAction.title);
      sharingAction.setAttribute("aria-pressed",String(shown));
      sharingAction.disabled=!editable||this.busy||sharingInvalid||
        (!shown&&(!summary?.linked||!geographyDraft()||native.hidden===true||!isGridExplorationTerritory(native)));
      const icon=el("i",undefined,shown?"fa-solid fa-eye":"fa-solid fa-eye-slash");
      icon.setAttribute("aria-hidden","true");
      sharingAction.replaceChildren(icon);
    };
    sharingAction.addEventListener("click",async()=>{
      if(sharingAction.disabled||this.busy)return;
      stageField("playerShared",!(this.identityDraft??baseline).playerShared);
      await this.render(true);
      this.element?.querySelector?.(".atlas-territory-settings-footer button[aria-pressed]")?.focus();
    });
    updateSharingAction();
    footer.prepend(sharingAction);
    footer.append(status,cancel,save);syncDraft();
    root.appendChild(footer);
    return root;
  }

  _replaceHTML(result,content){
    content.replaceChildren(result);
    const body=content.querySelector?.("[data-atlas-territory-settings-body]");
    if(body)body.scrollTop=this._scrollY;
  }
}

const windows=new Map();
/** Reopen/focus the same Scene + Region editor, preserving its selected tab. */
export function openAtlasTerritorySettings(scene,regionId,actions,refresh,onLocate){
  if(!game.user?.isGM||!scene?.canUserModify?.(game.user,"update"))
    throw Error("Only a Scene-authorized GM can edit Territory settings.");
  const key=`${scene.id}:${regionId}`;
  let app=windows.get(key);
  if(!app){
    app=new AtlasTerritorySettings({scene,regionId,actions,refresh,onLocate});
    windows.set(key,app);
    const originalClose=app.close.bind(app);
    app.close=async options=>{
      if(app.busy){ui.notifications.error("Finish the current Territory operation before closing.");return app;}
      if(app.identityDraft||app.journalDraft!==undefined){ui.notifications.error("Save or cancel your Territory changes before closing.");return app;}
      app._unwatchMembership();
      const result=await originalClose(options);
      if(windows.get(key)===app)windows.delete(key);
      return result;
    };
  }else{
    app.actions=actions;app.externalRefresh=refresh;app.onLocate=onLocate;
  }
  if(!app.busy)void app.render(true);
  return app;
}
