import {territoryBanner,territoryDetailSize} from "./territory-banner.js";
import {publishedTerritoryDetails} from "./territory-detail-publication.js";
import {effectiveTerritoryFillOpacity,DEFAULT_TERRITORY_FILL_OPACITY} from "./territory-fill-opacity.js";
import {territoryLineStyle,resolveTerritoryOverrides} from "./territory-appearance-model.js";
import {dashSegments,linePatternMetrics} from "./territory-line-pattern.js";
import {readTerritoryAppearance,readTerritoryPresets} from "./territory-appearance-store.js";
import {GEOGRAPHY_KINDS} from "./territory-geography-model.js";
import {measureTerritoryArea,formatTerritoryArea} from "./territory-native-area.js";
import {readNativeTerritoryTriangles} from "./territory-native-area.js";
export {readNativeTerritoryTriangles} from "./territory-native-area.js";
/**
 * Disposable GM/player Territory outlines and optional public labels.
 * Native RegionDocument polygons are the geometry source of truth. This preview
 * never changes native Shapes, Highlight Mode, selection, or Behaviors.
 */
import {projectTerritoryView, territoryTier} from "./territory-view-model.js";
import {nativeRegionColorNumber} from "./native-region-color.js";
import {readTerritoryCheckpointLink} from "./territory-checkpoint-link.js";
import {resolveCheckpointAppearance,checkpointFontIcon,checkpointIconPath,checkpointCanvasSize,checkpointLabelCanvasSize} from "./checkpoint-appearance.js";
import {territoryDisplayName} from "./territory-checkpoint-presentation.js";
import {isGridExplorationTerritory,readPlayerTerritorySharing} from "./player-territory-sharing.js";
import {readPublicTerritory} from "./region-narration.js";
import {readAtlas} from "./atlas-storage.js";
import {playerAtlasOverlay} from "./player-overlay-model.js";
import {readPartyExploration} from "./party-exploration-storage.js";
import {readRegionAtlasLink} from "./region-atlas.js";
import {readRegionGeography} from "./territory-geography-storage.js";
import {readAtlasJournalLinks,journalUuidFor,territoryJournalSourceFor,openAtlasJournal} from "./atlas-journal-links.js";
import {readManualFog} from "./atlas-manual-fog-storage.js";
import {OverlayJournalStatusCache,attachOverlayJournalSuffix}
  from "./overlay-journal-label.js";
import {cellKey} from "./atlas-manual-fog-model.js";
import {atlasPointExplored} from "./road-fog.js";
import {getGmAtlasCanvasLayers,clearUnusedGmAtlasCanvasLayers}
  from "./atlas-gm-canvas-stack.js";

const MAX_REGIONS = 80;
const MAX_VERTICES = 20000;
const MAX_LABELS = 45;
const MAX_FILL_TRIANGLES = 5000;

/** Journal hit targets are DOM events, not PIXI interactions. Re-check both
 * native and Atlas manual exploration so an obscured label cannot open lore. */
export function territoryLabelPointExplored(view, scene, point) {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return false;
  try {
    const fog=readManualFog(scene);
    if (!fog.enabled) return atlasPointExplored(view,point);
    const offset=view?.grid?.getOffset?.(point);
    if (!offset) return false;
    const center=view.grid.getCenterPoint?.(offset);
    const origin={x:Number(view.dimensions?.sceneX),y:Number(view.dimensions?.sceneY)};
    if (![center?.x,center?.y,origin.x,origin.y].every(Number.isFinite))return false;
    const cell={x:center.x-origin.x,y:center.y-origin.y};
    const key=cellKey(cell);
    if (fog.hidden.some(item=>cellKey(item)===key))return false;
    return fog.revealed.some(item=>cellKey(item)===key);
  }catch{return false;}
}

/** Native PIXI Polygon points use absolute canvas coordinates in Foundry v14. */
export function readNativeTerritoryPaths(region, {vertexBudget = MAX_VERTICES} = {}) {
  if (!Number.isSafeInteger(vertexBudget) || vertexBudget < 3) return null;
  let polygons;
  try { polygons = region?.polygons; } catch { return null; }
  if (!polygons || typeof polygons[Symbol.iterator] !== "function") return null;
  const result = [];
  let remaining = vertexBudget;
  for (const polygon of polygons) {
    const points = polygon?.points;
    if (!Array.isArray(points) && !ArrayBuffer.isView(points)) return null;
    if (points.length < 6 || points.length % 2 || points.length / 2 > remaining ||
        !Array.from(points).every(Number.isFinite)) return null;
    result.push(Array.from(points));
    remaining -= points.length / 2;
  }
  return result.length ? result : null;
}


function fillTriangle(graphics,points,color,alpha) {
  if (typeof graphics.poly==="function" && typeof graphics.fill==="function")
    graphics.poly(points).fill({color,alpha});
  else if(typeof graphics.beginFill==="function" &&
      typeof graphics.drawPolygon==="function" && typeof graphics.endFill==="function") {
    graphics.beginFill(color,alpha);graphics.drawPolygon(points);graphics.endFill();
  }
}

function outline(graphics, points, width, color, alpha) {
  if (typeof graphics.poly === "function" && typeof graphics.stroke === "function") {
    graphics.poly(points).stroke({width, color, alpha, join: "round"});
  } else if (typeof graphics.lineStyle === "function" &&
      typeof graphics.moveTo === "function" && typeof graphics.lineTo === "function") {
    graphics.lineStyle(width, color, alpha);
    graphics.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2)
      graphics.lineTo(points[i], points[i + 1]);
    graphics.lineTo(points[0], points[1]);
  } else throw Error("Atlas Territory preview requires supported Foundry Graphics.");
}

function patternedLine(graphics, segments, width, color, alpha) {
  const style={width,color,alpha,cap:"round"};
  const modern=typeof graphics.stroke==="function";
  if(!modern)graphics.lineStyle(style);
  for(const [x1,y1,x2,y2] of segments)graphics.moveTo(x1,y1).lineTo(x2,y2);
  if(modern)graphics.stroke(style);
}

function location(region, paths) {
  // Label the largest native contour, rather than the overall bounds between
  // disconnected islands. There is only one label per Region/archipelago.
  let selected = null;
  for (const path of paths) {
    let twiceArea = 0, weightedX = 0, weightedY = 0;
    for (let i = 0; i < path.length; i += 2) {
      const j = (i + 2) % path.length;
      const cross = path[i]*path[j+1] - path[j]*path[i+1];
      twiceArea += cross;
      weightedX += (path[i]+path[j])*cross;
      weightedY += (path[i+1]+path[j+1])*cross;
    }
    if (!Number.isFinite(twiceArea) || Math.abs(twiceArea) < 1e-6) continue;
    const position = {x:weightedX/(3*twiceArea),y:weightedY/(3*twiceArea)};
    if (!selected || Math.abs(twiceArea) > selected.size)
      selected = {size:Math.abs(twiceArea),position};
  }
  if (selected && [selected.position.x,selected.position.y].every(Number.isFinite))
    return selected.position;
  const bounds = region?.bounds;
  if (bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) &&
      bounds.width > 0 && bounds.height > 0)
    return {x:bounds.x+bounds.width/2, y:bounds.y+bounds.height/2};
  return null;
}

export class TerritoryViewOverlay {
  constructor() { this.layer = null; this.labelLayer=null;this.view = null; this.labels = [];
    this.labelCheckpointIds=new Set();this.hitLabels=[];
    this.journalStatuses=new OverlayJournalStatusCache();
    this.journalCanvasElement=null;this.journalDoubleClickHandler=null;
    this.hoverLabels=[];this.hoverStage=null;this.hoverHandler=null;
    this.hoverCanvasElement=null;this.hoverLeaveHandler=null; }

  clear() {
    this.hoverStage?.off?.("globalpointermove",this.hoverHandler);
    this.hoverCanvasElement?.removeEventListener?.("pointerleave",this.hoverLeaveHandler);
    this.hoverStage=null;this.hoverHandler=null;this.hoverCanvasElement=null;this.hoverLeaveHandler=null;
    this.hoverLabels=[];
    this.journalCanvasElement?.removeEventListener?.("dblclick",this.journalDoubleClickHandler,true);
    this.journalCanvasElement=null;this.journalDoubleClickHandler=null;
    const layer = this.layer;
    const labelLayer=this.labelLayer;
    const view=this.view;
    this.layer = null;
    this.labelLayer=null;
    this.view = null;
    this.labels = [];
    this.detailRows=[];
    this.icons = [];
    this.linkedStyles = [];
    this.labelCheckpointIds=new Set();this.hitLabels=[];
    if(labelLayer){
      labelLayer.parent?.removeChild?.(labelLayer);
      labelLayer.destroy?.({children:true});
    }
    if(layer){
      const parent=layer.parent;
      parent?.removeChild?.(layer);
      if (parent===view?.primary && "renderDirty" in parent)parent.renderDirty=true;
      layer.destroy?.({children:true});
    }
    clearUnusedGmAtlasCanvasLayers(view);
  }

  sync(scene, entries, {mode="combined", showNames=false,asPlayer=false,
    playerScale=1,corridorPreview=false,checkpointsById=new Map()} = {}) {
    this.clear();
    const view = globalThis.canvas;
    const pixi = globalThis.PIXI;
    if (!globalThis.game?.user || !scene?.id || !view?.ready ||
        view.scene?.id !== scene.id ||
        !pixi?.Graphics || !pixi?.Container) return {shown:0, skipped:0};
    const gm=game.user.isGM===true;
    // A GM can inspect Atlas's player projection, but is never impersonated:
    // native Foundry fog, scene permissions and vision remain those of the GM.
    const playerProjection=!gm||asPlayer===true;
    const gmLayers=playerProjection?null:getGmAtlasCanvasLayers(view);
    // Foundry's interface is above vision/fog. Player Territories must instead
    // live in Primary, behind native vision and Atlas's own Primary fog mask.
    const parent=playerProjection?view.primary:(gmLayers?.terrain??view.interface);
    const sort=globalThis.foundry?.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS;
    if (!parent?.addChild || (playerProjection && !Number.isFinite(sort?.TILES)))
      return {shown:0,skipped:0}; // Never fall back to a fog-bypassing interface.

    const projected = projectTerritoryView(entries, mode, {drawOrder:true})
      .filter(entry=>territoryTier(entry)!=="unclassified");
    const layer = new pixi.Container();
    layer.eventMode = "none";
    const labelLayer=gmLayers?new pixi.Container():null;
    if(labelLayer)labelLayer.eventMode="none";
    if (playerProjection) {
      layer.sortLayer=sort.TILES+1;
      layer.elevation=0;
      layer.sort=1e90; // Atlas manual Fog uses this layer with sort=1e100.
    }
    // A filled triangle's GraphicsContext must never share a stroke path with
    // the Region outline. Isolating the contexts prevents any fill path from
    // inheriting an outline style (the likely source of the reported fans).
    const fills = new pixi.Graphics();
    const borders = new pixi.Graphics();
    fills.eventMode = "none";
    borders.eventMode = "none";
    layer.addChild(fills);
    layer.addChild(borders);
    let shown = 0, skipped = 0, vertices = 0;
    let fillTriangles=0,segmentsLeft=20000;
    let presets={};
    try{presets=readTerritoryPresets().presets;}catch{/* Use built-in opacity defaults. */}
    const labels = [],icons=[],detailRows=[],linkedStyles=[],hitLabels=[],labelCheckpointIds=new Set();
    const journalLabelRequests=[],hoverEntries=[];
    let journalLinks=null;
    try{journalLinks=readAtlasJournalLinks(scene);}catch{/* Invalid links cannot create Journal actions. */}
    try {
      const authorizedMarkers=playerProjection?new Set(playerAtlasOverlay(readAtlas(scene),readPartyExploration(scene)).checkpoints.map(cp=>cp.id)):null;
      for (const entry of projected) {
        if (shown >= MAX_REGIONS) { skipped++; continue; }
        const region = scene.regions?.get?.(entry.id);
        if(playerProjection){
          // Defence in depth: a caller-provided entry never grants visibility.
          if(!entry.playerShared||region?.hidden===true||!isGridExplorationTerritory(region)){skipped++;continue;}
          try{
            if(!readPlayerTerritorySharing(region)||!readRegionAtlasLink(region)||
                readRegionGeography(region)?.kind!==entry.geography?.kind){
              skipped++;continue;
            }
          }
          catch{skipped++;continue;}
        }
        const paths = readNativeTerritoryPaths(region,
          {vertexBudget:MAX_VERTICES-vertices});
        if (!paths) { skipped++; continue; }
        const count = paths.reduce((n,p)=>n+p.length/2,0);
        const broad = territoryTier(entry)==="continent";
        const color = nativeRegionColorNumber(region.color);
        // No misleading amber substitute for an unavailable native color.
        // A missing/unsupported color is observable as a skipped Region.
        if (color === null) {
          console.warn("Atlas Territory preview skipped unavailable native Region color",{
            regionId:entry.id,colorType:typeof region.color});
          skipped++;continue;
        }
        vertices += count;
        const territoryAppearance=(()=>{try{return resolveTerritoryOverrides(readTerritoryAppearance(region),presets[entry.geography?.kind]);}catch{return null;}})();
        const tierDefault=presets[entry.geography?.kind]?.fillOpacity??
          DEFAULT_TERRITORY_FILL_OPACITY[entry.geography?.kind==="continent"?"continent":"other"];
        const fillOpacity=corridorPreview ? .28 :
          effectiveTerritoryFillOpacity(territoryAppearance,{tierDefault,playerScale});
        if(Number.isFinite(fillOpacity) && fillOpacity>0 && fillOpacity<=.5){
          const triangles=readNativeTerritoryTriangles(region,
            {maxTriangles:MAX_FILL_TRIANGLES-fillTriangles});
          if(triangles){
            for(const triangle of triangles)fillTriangle(fills,triangle,color,fillOpacity);
            fillTriangles+=triangles.length;
          }
        }
        const style=territoryLineStyle(corridorPreview?null:territoryAppearance);
        const lineColor=nativeRegionColorNumber(style.color)??color;
        const width=broad?3:4,alpha=broad?.67:1;
        const metrics=linePatternMetrics(style.pattern,width);
        if(style.enabled)for(const path of paths){
          const segments=metrics&&segmentsLeft>0&&dashSegments(path,{...metrics,maxSegments:segmentsLeft});
          if(segments){
            patternedLine(borders,segments,width,lineColor,alpha);
            segmentsLeft-=segments.length;
          }else outline(borders,path,width,lineColor,alpha);
        }
        shown++;
        if (showNames && labels.length < MAX_LABELS && pixi.Text) {
          let publicName=null;
          if(playerProjection){
            try{publicName=readPublicTerritory(region)?.label??null;}
            catch{/* A malformed/publicly revoked name cannot be displayed. */}
            if(!publicName)continue;
          }
          const at = location(region,paths);
          if (at && [at.x,at.y].every(Number.isFinite)) {
            let linkedCheckpoint=null;
            try{
              const link=readTerritoryCheckpointLink(region);
              linkedCheckpoint=link&&(!playerProjection||authorizedMarkers.has(link.checkpointId))?checkpointsById.get(link.checkpointId)??null:null;
            }catch{/* Malformed association cannot publish a new label or Journal action. */}
            const custom=territoryAppearance;
            if(custom?.labelMode==="off")continue;
            let journalSource=null,journalUuid=null;
            try{
              journalSource=territoryJournalSourceFor(journalLinks,region.id);
              journalUuid=journalSource?journalUuidFor(journalLinks,"territory",region.id):
                linkedCheckpoint?journalUuidFor(journalLinks,"checkpoint",linkedCheckpoint.id):null;
            }catch{/* A malformed Journal source cannot create an action. */}
            let labelName=!playerProjection?
              String(territoryDisplayName(entry.name??"Unnamed Region",linkedCheckpoint)).slice(0,64):
              publicName.slice(0,64);
            const markerStyle=linkedCheckpoint?resolveCheckpointAppearance(linkedCheckpoint.appearance):null;
            const approved=playerProjection?publishedTerritoryDetails(scene,region):null;
            const banner=territoryBanner(custom,{name:labelName,marker:linkedCheckpoint,player:playerProjection,
              journal:Boolean(journalUuid),kind:GEOGRAPHY_KINDS[entry.geography?.kind],
              parent:playerProjection?approved?.parent:scene.regions?.get?.(entry.geography?.parentRegionId)?.name,
              area:playerProjection?approved?.area:formatTerritoryArea(measureTerritoryArea(region,scene)),
              fontSize:markerStyle?.labelFontSize??(broad?17:20),
              color:markerStyle?.textColor??(broad?"#f4e0b4":"#ffffff")});
            const {fontSize,mode:labelMode,icon:appearance}=banner;
            labelName=banner.name;
            // Foundry v14's PIXI.Text expects (text, style). Passing a single
            // options object is rendered literally as "[object Object]".
            const label = new pixi.Text(labelName,
              {fontFamily:"Arial",fontSize,
                fontWeight:"bold",fill:banner.color,
                stroke:banner.outline??"#121827",strokeThickness:banner.outline?5:0});
            label.eventMode = "none";
            label.visible=labelMode!=="hover";
            label.anchor?.set?.(.5,.5);
            label.position?.set?.(at.x,at.y);
            (labelLayer??layer).addChild(label);
            labels.push(label);
            const hoverEntry=labelMode==="hover"?{region,label,priority:
              ["continent","area","city","town","village","settlement"].indexOf(entry.geography?.kind),icons:[]}:null;
            if(hoverEntry)hoverEntries.push(hoverEntry);
            if(banner.detail){
              const detail=new pixi.Text(banner.detail,{fontFamily:"Arial",fontSize:territoryDetailSize(fontSize),
                fontWeight:"bold",fill:banner.color,stroke:banner.outline??"#121827",strokeThickness:banner.outline?5:0});
              detail.anchor?.set?.(.5,0);detail.eventMode="none";detail.visible=label.visible;
              (labelLayer??layer).addChild(detail);
              detailRows.push({detail,label,at,fontSize});
              if(hoverEntry)hoverEntry.icons.push(detail);
            }
            if(markerStyle)linkedStyles.push({label,appearance:{...markerStyle,size:custom?.iconSize??markerStyle.size,labelFontSize:fontSize}});
            if(appearance){
              const font=appearance.type==="fa"?checkpointFontIcon(appearance.icon):null;
              const path=checkpointIconPath(appearance);
              const attachIcon=(icon,sprite=false)=>{
                icon.anchor?.set?.(1,.5);
                icon.eventMode="none";
                (labelLayer??layer).addChild(icon);
                icon.visible=label.visible;
                icons.push({icon,label,at,appearance,sprite});
                if(hoverEntry)hoverEntry.icons.push(icon);
              };
              const attachTexture=texture=>{
                if(!texture||!pixi.Sprite)return;
                const sprite=new pixi.Sprite(texture);
                if(appearance.type==="fa")sprite.tint=Number.parseInt(appearance.color.slice(1),16);
                attachIcon(sprite,true);
              };
              if(path&&pixi.Assets?.cache?.has?.(path)){
                attachTexture(pixi.Assets.get(path));
              }else if(path&&pixi.Assets?.load){
                void Promise.resolve().then(()=>pixi.Assets.load(path)).then(texture=>{
                  if(this.layer!==layer||this.view!==view||label.destroyed)return;
                  attachTexture(texture);
                  this.updateLabelScale();
                  if(playerProjection&&"renderDirty" in parent)parent.renderDirty=true;
                }).catch(()=>{});
              }else if(font){
                attachIcon(new pixi.Text(font.glyph,{fontFamily:font.family,fontWeight:font.weight,
                  fontSize:appearance.size,fill:appearance.color}));
              }
              // A player-facing public alias need not be the same as the
              // Checkpoint title; suppress only genuinely duplicate labels.
            }
            if(linkedCheckpoint&&(!custom||custom.components.includes("name"))&&(!playerProjection||publicName===linkedCheckpoint.name))
                labelCheckpointIds.add(linkedCheckpoint.id);
            const journalEnabled=banner.journal;
            if(journalUuid&&!asPlayer&&journalEnabled){
              const sourceKind=journalSource?.source??"legacy-checkpoint";
              const journalCheckpointId=journalSource?.source==="checkpoint"?
                journalSource.checkpointId:journalSource?.source==="direct"?null:linkedCheckpoint?.id??null;
              const hit={at,checkpointId:journalCheckpointId,regionId:region.id,
                name:labelName,fontSize,label,journalSource:sourceKind};
              hitLabels.push(hit);
              journalLabelRequests.push({uuid:journalUuid,label,base:labelName,hit,
                at,regionId:region.id,checkpointId:journalCheckpointId,
                journalSource:sourceKind});
            }
          }
        }
      }
      if(!shown){
        layer.destroy?.({children:true});
        labelLayer?.destroy?.({children:true});
        clearUnusedGmAtlasCanvasLayers(view);
        return {shown,skipped};
      }
      parent.addChild(layer);
      if(labelLayer)gmLayers.territoryNames.addChild(labelLayer);
      if (playerProjection && "renderDirty" in parent)parent.renderDirty=true;
      this.layer = layer;
      this.labelLayer=labelLayer;
      this.view = view;
      this.labels = labels;
      this.detailRows=detailRows;
      this.icons = icons;
      this.linkedStyles = linkedStyles;
      this.hitLabels=asPlayer?[]:hitLabels;
      this.labelCheckpointIds=labelCheckpointIds;
      this.hoverLabels=hoverEntries;
      for(const request of journalLabelRequests){
        const {uuid,label,base,hit,at,regionId,checkpointId,journalSource}=request;
        const eligible=()=>{
          if(this.layer!==layer||this.view!==view||layer.parent!==parent||
              view.scene?.id!==scene.id||game.user?.isGM!==gm||
              label.destroyed)return false;
          try{
            const current=scene.regions?.get?.(regionId);
            const currentAppearance=readTerritoryAppearance(current);
            if(currentAppearance&&(currentAppearance.labelMode==="off"||
                !currentAppearance.components.includes("journal")))return false;
            const currentLinks=readAtlasJournalLinks(scene);
            const currentSource=territoryJournalSourceFor(currentLinks,regionId);
            const currentUuid=currentSource?journalUuidFor(currentLinks,"territory",regionId):
              checkpointId?journalUuidFor(currentLinks,"checkpoint",checkpointId):null;
            if(currentUuid!==uuid||(journalSource==="legacy-checkpoint"&&
                readTerritoryCheckpointLink(current)?.checkpointId!==checkpointId)||
                (journalSource==="direct"&&currentSource?.source!=="direct")||
                (journalSource==="checkpoint"&&
                  (currentSource?.source!=="checkpoint"||currentSource.checkpointId!==checkpointId)))
              return false;
            if(!gm){
              if(current?.hidden||!isGridExplorationTerritory(current)||!readPlayerTerritorySharing(current)||
                  !readRegionAtlasLink(current)||!readPublicTerritory(current)||
                  !territoryLabelPointExplored(view,scene,at))return false;
              if(checkpointId&&(journalSource==="legacy-checkpoint"||journalSource==="checkpoint")&&
                  !playerAtlasOverlay(readAtlas(scene),readPartyExploration(scene))
                    .checkpoints.some(cp=>cp.id===checkpointId))return false;
            }
            return true;
          }catch{return false;}
        };
        attachOverlayJournalSuffix(this.journalStatuses,uuid,label,base,eligible,
          suffix=>{
            hit.name=base+suffix;
            this.updateLabelScale();
            if(!gm&&"renderDirty" in parent)parent.renderDirty=true;
          });
      }
      this.updateLabelScale();
      this.#trackJournalDoubleClick(scene);
      if(hoverEntries.length&&typeof view.stage?.on==="function"){
        const stage=view.stage;
        const updateHover=event=>{
          if(this.layer!==layer||this.view!==view||view.scene?.id!==scene.id)return;
          const point=stage.toLocal?.(event?.global);
          if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return;
          let selected=null;
          for(const item of hoverEntries){
            let inside=false;
            try{
              if(typeof item.region?.polygonTree?.testPoint==="function")
                inside=item.region.polygonTree.testPoint(point);
              else if(typeof item.region?.testPoint==="function")
                inside=item.region.testPoint({...point,elevation:0});
            }catch{/* Invalid geometry fails closed for hover. */}
            if(inside&&(!selected||item.priority>selected.priority))selected=item;
          }
          for(const item of hoverEntries){
            const visible=item===selected;
            item.label.visible=visible;
            for(const icon of item.icons)icon.visible=visible;
          }
          if("renderDirty" in parent)parent.renderDirty=true;
        };
        stage.on("globalpointermove",updateHover);
        this.hoverStage=stage;this.hoverHandler=updateHover;
        const element=view.app?.canvas??view.app?.view;
        if(element?.addEventListener){
          const leave=()=>{
            for(const item of hoverEntries){item.label.visible=false;for(const icon of item.icons)icon.visible=false;}
            if("renderDirty" in parent)parent.renderDirty=true;
          };
          element.addEventListener("pointerleave",leave);
          this.hoverCanvasElement=element;this.hoverLeaveHandler=leave;
        }
      }
    } catch (error) {
      layer.parent?.removeChild?.(layer);
      layer.destroy?.({children:true});
      labelLayer?.parent?.removeChild?.(labelLayer);
      labelLayer?.destroy?.({children:true});
      clearUnusedGmAtlasCanvasLayers(view);
      throw error;
    }
    return {shown, skipped};
  }

  updateLabelScale() {
    if (!this.layer || this.view !== globalThis.canvas) return;
    const zoom = Math.max(.2, Number(this.view.stage?.scale?.x) || 1);
    for (const label of this.labels) label.scale?.set?.(1/zoom);
    for(const {label,appearance} of this.linkedStyles??[])
      label.scale?.set?.(checkpointLabelCanvasSize(appearance,zoom)/appearance.labelFontSize);
    for(const {detail,label,at,fontSize} of this.detailRows??[]){
      const scale=label.scale?.x??1/zoom;
      detail.scale?.set?.(scale);
      detail.position?.set?.(at.x,at.y+fontSize*scale*.65);
    }
    for (const {icon,label,at,appearance,sprite} of this.icons??[]){
      const size=checkpointCanvasSize(appearance.size,zoom);
      if(sprite){icon.width=size;icon.height=size;}
      else icon.scale?.set?.(size/appearance.size);
      icon.position?.set?.(at.x-(label.width??0)/2-5/zoom,at.y);
    }
  }

  #trackJournalDoubleClick(scene){
    const view=this.view;
    const element=view?.app?.canvas??view?.app?.view;
    if(!this.hitLabels.length||!element?.addEventListener)return;
    this.journalCanvasElement=element;
    this.journalDoubleClickHandler=event=>{
      if(event.button!==0||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey||
          !globalThis.game?.user||this.view!==globalThis.canvas||
          view.scene?.id!==scene.id)return;
      const point=view.canvasCoordinatesFromClient?.({x:event.clientX,y:event.clientY});
      if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return;
      const zoom=Math.max(.2,Number(view.stage?.scale?.x)||1);
      // Only a double-click on the visible text opens its Checkpoint Journal.
      for(const hit of [...this.hitLabels].reverse()){
        if(hit.label?.visible===false)continue;
        const halfWidth=((hit.label?.width??Math.max(30,hit.name.length*hit.fontSize*.65)/zoom)+16/zoom)/2;
        const halfHeight=((hit.label?.height??hit.fontSize/zoom)+12/zoom)/2;
        if(Math.abs(point.x-hit.at.x)>halfWidth||Math.abs(point.y-hit.at.y)>halfHeight)
          continue;
        try{
          const current=scene.regions?.get?.(hit.regionId);
          const currentAppearance=readTerritoryAppearance(current);
          if(currentAppearance&&!currentAppearance.components.includes("journal"))continue;
          const links=readAtlasJournalLinks(scene);
          const source=territoryJournalSourceFor(links,hit.regionId);
          if(hit.journalSource==="legacy-checkpoint"){
            if(readTerritoryCheckpointLink(current)?.checkpointId!==hit.checkpointId)continue;
          }else if(source?.source!==hit.journalSource||
              (source.source==="checkpoint"&&source.checkpointId!==hit.checkpointId))continue;
          if(!game.user.isGM){
            if(!territoryLabelPointExplored(view,scene,point))continue;
            if(current?.hidden===true||!isGridExplorationTerritory(current)||!readPlayerTerritorySharing(current)||
                !readPublicTerritory(current)||!readRegionAtlasLink(current))continue;
            if(hit.checkpointId&&(hit.journalSource==="legacy-checkpoint"||hit.journalSource==="checkpoint")&&
                !playerAtlasOverlay(readAtlas(scene),readPartyExploration(scene))
                  .checkpoints.some(checkpoint=>checkpoint.id===hit.checkpointId))continue;
          }
          const uuid=hit.journalSource==="legacy-checkpoint"?
            journalUuidFor(links,"checkpoint",hit.checkpointId):
            journalUuidFor(links,"territory",hit.regionId);
          if(!uuid)continue;
          event.preventDefault?.();event.stopImmediatePropagation?.();
          void openAtlasJournal(uuid).catch(error=>
            globalThis.ui?.notifications?.warn?.(error.message??String(error)));
          return;
        }catch{/* Invalid or stale Journal association: leave native canvas alone. */}
      }
    };
    element.addEventListener("dblclick",this.journalDoubleClickHandler,true);
  }
}
