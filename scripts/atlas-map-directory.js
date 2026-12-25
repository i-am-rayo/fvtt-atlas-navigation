import { readTerritoryRoadDirectory } from "./territory-road-directory.js";
import { inspectCheckpointTerritoryMembership } from "./territory-checkpoint-membership.js";
import { territoryCheckpointLinks } from "./territory-checkpoint-link.js";
import { readPlayerTerritorySharing } from "./player-territory-sharing.js";
import { readPendingTerritoryCellTransfer } from "./territory-grid-transfer.js";
import { GEOGRAPHY_KINDS } from "./territory-geography-model.js";
import { CHECKPOINT_TYPE_GROUPS, CHECKPOINT_TYPES, CHECKPOINT_TYPE_FLAG, validateCheckpointCategories } from "./checkpoint-types.js";
import { createSettingsGroupedSelect,alphabetizeSettingsOptions,compareAtlasLabels,sortAtlasByLabel } from "./settings-select.js";
import { MODULE_ID } from "./atlas-storage.js";
import {roadAppearanceMode,readWorldRoadAppearance,resolveRoadAppearance} from "./road-appearance.js";
import {nativeRegionColorHex} from "./native-region-color.js";
import {resolveCheckpointAppearance,CHECKPOINT_ICONS,checkpointIconPath} from "./checkpoint-appearance.js";
import {createCheckpointIconGlyph} from "./checkpoint-icon-control.js";
import {readCheckpointTransportStore} from "./checkpoint-transportation.js";
import {listTransportationPresets} from "./navigation-transport-catalog.js";
import { readWorldTravelPresets } from "./travel-preset-settings.js";
import { createSettingsActionButton } from "./settings-controls.js";
import { openAtlasTerritorySettings } from "./atlas-territory-settings.js";
import { readPartyExploration } from "./party-exploration-storage.js";
import {confirmAtlasVisibilityChange} from "./atlas-visibility-confirmation.js";

function element(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}

export function createMapDirectory({scene, atlas, actions, refresh, locate, state, view}) {
  const directory = readTerritoryRoadDirectory(scene, atlas);
  const membership = inspectCheckpointTerritoryMembership(scene);
  const territoryIds = new Map();
  function associate(checkpoint, territory) {
    if (!territoryIds.has(checkpoint)) territoryIds.set(checkpoint, new Set());
    territoryIds.get(checkpoint).add(territory);
  }
  for (const match of membership.items) associate(match.checkpointId, match.regionId);
  for (const {regionId, link} of territoryCheckpointLinks(scene)) {
    if (link) associate(link.checkpointId, regionId);
  }
  const presets = readWorldTravelPresets().presets;
  const roadStyles=readWorldRoadAppearance();
  const transportByMarker=readCheckpointTransportStore(scene).entries;
  const transportNames=new Map(listTransportationPresets(
    globalThis.game?.settings,globalThis.game?.system?.id).map(method=>[method.id,method.name]));
  const categories = validateCheckpointCategories(scene.getFlag(MODULE_ID, CHECKPOINT_TYPE_FLAG));
  const categoryNames = new Map(CHECKPOINT_TYPES);
  const party = readPartyExploration(scene);
  const known = new Set([...party.discoveredCheckpointIds,...party.loreKnownCheckpointIds]);
  const pending = readPendingTerritoryCellTransfer(scene);
  const batch = actions.territoryBatchState?.(scene);
  const root = element("section");
  const filters = element("div");
  filters.className = "atlas-directory-filters";
  const list = element("div");
  const saved = state.filters[view] ??= {query:"", type:"", place:"", sort:"az"};
  saved.sort ??= "az";
  const places = new Map();
  function indexPlace(place) {
    places.set(place.id, place.name);
    place.children.forEach(indexPlace);
  }
  directory.tree.forEach(indexPlace);
  if(saved.place&&!places.has(saved.place))saved.place="";
  function territoryChoices(){
    const roots=new Map();
    const walk=(place,ancestors=[],continent=null)=>{
      const top=place.kind==="continent"?place:continent;
      const heading=top?.name??"Other / unclassified";
      const options=roots.get(heading)??[];
      options.push([place.id,[...ancestors,place.name].join(" › ")]);
      roots.set(heading,options);
      for(const child of place.children)walk(child,[...ancestors,place.name],top);
    };
    directory.tree.forEach(place=>walk(place));
    const groups=[{label:null,options:[["","All"]]}];
    for(const [label,options] of roots){
      const counts=new Map();
      for(const [,name] of options)counts.set(name,(counts.get(name)??0)+1);
      groups.push({label,options:options.map(([id,name])=>
        [id,counts.get(name)>1?name+" · "+id.slice(0,8):name])
        .sort((a,b)=>compareAtlasLabels(a[1],b[1])||compareAtlasLabels(a[0],b[0]))});
    }
    return groups;
  }
  const filterControls=new Map();
  function input(label, control, key, event) {
    filterControls.set(key,control);
    const field = element("label");
    field.appendChild(element("span",label));
    control.setAttribute("aria-label",label);
    control.dataset.atlasWorkspaceFocus="directory:"+view+":"+key;
    field.appendChild(control);
    filters.appendChild(field);
    control.value = saved[key];
    control.addEventListener(event, () => {
      saved[key] = control.value;
      draw();
    });
  }
  function select(label, key, options) {
    const control = element("select");
    for (const [id, name] of alphabetizeSettingsOptions([["","All"], ...options])) {
      const option = element("option", name);
      option.value = id;
      control.appendChild(option);
    }
    input(label, control, key, "change");
  }
  if (view === "directory") select("Territory type", "type", Object.entries(GEOGRAPHY_KINDS));
  if (view === "allRoads") select("Travel type", "type", [["land","Land"],["water","Water"],["air","Air"]]);
  if (view === "allCheckpoints") {
    const type=createSettingsGroupedSelect([
      {label:null,options:[["","All"]]},
      ...CHECKPOINT_TYPE_GROUPS.map(([label,options])=>({label,options}))
    ],{selectedId:saved.type,ariaLabel:"Map Marker type"});
    input("Map Marker type",type,"type","change");
    const territory=createSettingsGroupedSelect(territoryChoices(),{
      selectedId:saved.place,ariaLabel:"Territory"});
    input("Territory",territory,"place","change");
  }
  select("Sort by name","sort",[["az","A–Z"],["za","Z–A"]]);
  const search=element("input");
  search.type="search";
  const searchGroup=element("label");
  searchGroup.className="atlas-directory-search";
  search.setAttribute("aria-label","Search map records");
  search.dataset.atlasWorkspaceFocus="directory:"+view+":search";
  search.value=saved.query;
  searchGroup.appendChild(search);
  const icon=element("i");
  icon.className="fa-solid fa-magnifying-glass";
  icon.setAttribute("aria-hidden","true");
  searchGroup.appendChild(icon);
  filters.appendChild(searchGroup);
  search.addEventListener("input",()=>{saved.query=search.value;draw();});
  const clear=element("button","Clear filters");
  clear.type="button";
  clear.className="atlas-directory-clear-filters";
  clear.addEventListener("click",()=>{
    for(const key of ["query","type","place"])saved[key]="";
    search.value="";
    for(const key of ["type","place"]){
      const control=filterControls.get(key);
      if(control)control.value="";
    }
    draw();
    search.focus();
  });
  filters.appendChild(clear);

  function group(key,label,expanded,subtitle="",expandable=true) {
    const details=element(expandable?"details":"div");
    if(expandable)details.open=expanded||state.open.has(key);
    else details.className="atlas-directory-leaf";
    details.dataset.atlasDirectoryKey=key;
    details._atlasRoadIds=new Set();
    details._atlasMarkerIds=new Set();
    const summary=element(expandable?"summary":"div");
    if(!expandable)summary.className="atlas-directory-row-heading";
    if(expandable){
      summary.dataset.atlasWorkspaceFocus=JSON.stringify(["directory",view,key,"disclosure"]);
      const chevron=element("i");
      chevron.className="fa-solid fa-chevron-right atlas-directory-chevron";
      chevron.setAttribute("aria-hidden","true");
      summary.appendChild(chevron);
    }
    const identity=element("span");
    identity.className="atlas-directory-identity";
    identity.appendChild(element("span",label));
    if(subtitle) {
      const secondary=element("small",subtitle);
      secondary.className="atlas-directory-secondary";
      identity.appendChild(secondary);
    }
    summary.appendChild(identity);
    details._atlasSummaryIdentity=identity;
    details.appendChild(summary);
    if(expandable)details.addEventListener("toggle",()=>{
      if(!details.isConnected||expanded)return;
      if(details.open)state.open.add(key);
      else state.open.delete(key);
    });
    return details;
  }
  function collectCounts(parent,children){
    for(const child of children){
      for(const id of child._atlasRoadIds??[])parent._atlasRoadIds.add(id);
      for(const id of child._atlasMarkerIds??[])parent._atlasMarkerIds.add(id);
    }
  }
  function appendCounts(details){
    const counts=element("small","Map Markers ("+details._atlasMarkerIds.size+
      ") | Roads ("+details._atlasRoadIds.size+")");
    counts.className="atlas-directory-counts";
    // Keep the read-only metadata with the title, ahead of every action.
    details._atlasSummaryIdentity.appendChild(counts);
  }
  function symbol(type,item){
    const wrap=element("span");
    wrap.className="atlas-directory-symbol";
    wrap.setAttribute("aria-hidden","true");
    if(type==="checkpoint"){
      const style=resolveCheckpointAppearance(item.appearance);
      if(style.type==="dot"){
        const dot=element("span");
        dot.className="atlas-directory-color-dot";
        dot.style.backgroundColor=style.color;
        wrap.appendChild(dot);
      }else if(style.type==="image"){
        const image=element("img");
        image.src=checkpointIconPath(style);
        image.alt="";
        wrap.appendChild(image);
      }else if(CHECKPOINT_ICONS.includes(style.icon)){
        const glyph=element("span");
        glyph.className="atlas-directory-masked-icon";
        glyph.style.backgroundColor=style.color;
        glyph.style.maskImage="url('"+checkpointIconPath(style)+"')";
        glyph.style.webkitMaskImage=glyph.style.maskImage;
        wrap.appendChild(glyph);
      }else{
        const glyph=createCheckpointIconGlyph(style.icon);
        glyph.style.color=style.color;
        glyph.style.fontSize="1rem";
        wrap.appendChild(glyph);
      }
    }else{
      const color=type==="road"
        ?resolveRoadAppearance(item,roadStyles,roadAppearanceMode(item,presets),presets).color
        :nativeRegionColorHex(scene.regions?.get?.(item.id)?.color);
      const dot=element("span");
      dot.className="atlas-directory-color-dot";
      if(color)dot.style.backgroundColor=color;
      else dot.classList?.add?.("atlas-directory-color-unavailable");
      wrap.appendChild(dot);
    }
    return wrap;
  }
  function annotate(row,type,item){
    row._atlasSummaryIdentity.insertBefore(symbol(type,item),
      row._atlasSummaryIdentity.children[0]??null);
  }
  function tools(parent, item, type) {
    const bar = element("span");
    bar.className = "atlas-directory-actions";
    function add(icon, title, callback, danger = false) {
      const control=createSettingsActionButton({icon, label:title + " " + item.name, danger,
        onClick:async event => {
          event.preventDefault();
          event.stopPropagation?.();
          if(control.disabled)return;
          control.disabled=true;
          try { await callback(); }
          catch (error) { ui.notifications.error(error.message??String(error)); }
          finally {control.disabled=false;}
        }});
      // The icon can change with visibility or road-link state; the action cannot.
      const action=["eye","eye-slash"].includes(icon)?"visibility":
        ["link","unlink"].includes(icon)?"road-link":icon;
      control.dataset.atlasWorkspaceFocus=JSON.stringify([
        "directory",view,parent.dataset.atlasDirectoryKey,action]);
      return bar.appendChild(control);
    }
    if (type === "territory") {
      add("location-dot","Locate",()=>locate(item.id));
      const region = scene.regions?.get?.(item.id);
      let shared = false, valid = true;
      try { shared = Boolean(readPlayerTerritorySharing(region)); }
      catch { valid = false; }
      const visibility = add(shared?"eye":"eye-slash",
        shared?"Hide boundary from players; currently shared:":"Share boundary with players; currently hidden:",
        ()=>actions.configureTerritorySharing(scene,item.id,refresh));
      visibility.setAttribute("aria-pressed",String(shared));
      visibility.disabled = !valid || !region?.canUserModify?.(game.user,"update") ||
        Boolean(actions.draft(scene) || pending || (!shared && region.hidden));
      add("gear","Settings for",()=>openAtlasTerritorySettings(scene,item.id,actions,refresh,locate));
      const edit = add("draw-polygon","Edit boundary of",()=>actions.editTerritoryBoundary(scene,item.id,refresh));
      edit.disabled = Boolean(actions.draft(scene) || pending || (batch?.total && !batch.targets.some(t=>t.id===item.id)));
    } else if (type === "road") {
      add("location-dot","Locate",()=>actions.select(scene,item.id));
      const shown=item.playerVisible===true;
      const visibility=add(shown?"eye":"eye-slash",
        shown?"Hide Road from players; currently shown:":"Show Road to players; currently hidden:",
        ()=>actions.toggleRoadPlayerVisibility(scene,item,refresh));
      visibility.setAttribute("aria-pressed",String(shown));
      add("gear","Settings for",()=>actions.editRoadAppearance(scene,item,refresh));
      add("pen","Edit path of",()=>actions.beginPointEdit(scene,item.id,refresh));
      add("trash","Delete",()=>actions.remove(scene,item,refresh),true);
    } else {
      add("location-dot","Locate",()=>actions.selectCheckpoint(scene,item.id));
      if (party.enabled) {
        const shown=known.has(item.id);
        const visibility=add(shown?"eye":"eye-slash",
          shown?"Hide from party; currently known:":"Reveal through lore; currently unknown:",
          async()=>{
            if(!await confirmAtlasVisibilityChange({kind:"discovery",name:item.name,
              show:!shown}))return;
            await actions.setCheckpointKnowledge(scene,
              {checkpointId:item.id,knowledge:shown?"unknown":"lore",expected:party},refresh);
          });
        visibility.setAttribute("aria-pressed",String(shown));
      } else {
        const shown=item.playerVisible===true;
        const visibility=add(shown?"eye":"eye-slash",
          shown?"Hide Map Marker from players; currently shown:":"Show Map Marker to players; currently hidden:",
          ()=>actions.toggleCheckpointPlayerVisibility(scene,item,refresh));
        visibility.setAttribute("aria-pressed",String(shown));
      }
      add("gear","Settings for",()=>actions.editCheckpointAppearance(scene,item,refresh));
      add("pen","Move on map",()=>actions.moveMapMarker(scene,item.id,refresh));
      if(typeof actions.manageCheckpointRoad==="function"){
        const linked=(atlas.segments??[]).filter(edge=>
          edge.from===item.nodeId||edge.to===item.nodeId);
        if(linked.length<=1)add(linked.length?"unlink":"link",
          linked.length?"Review Road disconnection for":"Connect to Road:",
          ()=>actions.manageCheckpointRoad(scene,item.id,refresh));
      }
      add("trash","Delete",()=>actions.removeCheckpoint(scene,item,refresh),true);
    }
    (parent.children[0]??parent).appendChild(bar);
  }
  const roads=atlas.roads??[];
  const checkpoints=atlas.checkpoints??[];
  // Explicit authored roadId and actual incident graph segments only. No spatial guesses.
  const markerRoads=new Map(checkpoints.map(marker=>[
    marker.id,new Set(marker.roadId?[marker.roadId]:[])
  ]));
  const byNode=new Map();
  for(const marker of checkpoints){
    const ids=byNode.get(marker.nodeId)??[];
    ids.push(marker.id);byNode.set(marker.nodeId,ids);
  }
  for(const edge of atlas.segments??[])
    for(const nodeId of [edge.from,edge.to])
      for(const markerId of byNode.get(nodeId)??[])
        markerRoads.get(markerId)?.add(edge.roadId);
  function draw() {
    const sorted=items=>saved.sort==="za"?
      sortAtlasByLabel(items).reverse():sortAtlasByLabel(items);
    const query = saved.query.trim().toLocaleLowerCase();
    const matches = item => !query || item.name.toLocaleLowerCase().includes(query);
    const filtered = Boolean(query || saved.type || saved.place);
    clear.disabled=!(saved.query || saved.type || saved.place);
    function itemRow(item,type,path){
      const mode=type==="road"?roadAppearanceMode(item,presets):null;
      const subtitle=type==="road"?
        ({land:"Land",water:"Water",air:"Air"}[mode]??mode):
        categoryNames.get(categories[item.id]??"generic");
      const attached=type==="road"?sorted(checkpoints.filter(marker=>
        markerRoads.get(marker.id)?.has(item.id)&&
        (!query||matches(item)||matches(marker)))):[];
      const offers=type==="checkpoint"?transportByMarker[item.id]??[]:[];
      const row=group(path+"/"+type+"/"+item.id,item.name,false,subtitle,
        type==="road"?attached.length>0:offers.length>0);
      annotate(row,type,item);
      if(type==="road"){
        row._atlasRoadIds.add(item.id);
        const count=element("small","Map Markers ("+attached.length+")");
        count.className="atlas-directory-counts";
        row._atlasSummaryIdentity.appendChild(count);
      }else{
        row._atlasMarkerIds.add(item.id);
        const offered=sortAtlasByLabel(offers,offer=>transportNames.get(offer.methodId)??offer.methodId);
        const names=offered.map(offer=>transportNames.get(offer.methodId)??offer.methodId);
        const summary=element("small",names.length?
          "Transportation ("+names.length+"): "+names.slice(0,3).join(", ")+
          (names.length>3?" +"+(names.length-3)+" more":""):"No transportation");
        summary.className="atlas-directory-counts";
        row._atlasSummaryIdentity.appendChild(summary);
        if(offers.length){
          const list=element("ul");
          list.className="atlas-directory-transport-offers";
          for(const [index,offer] of offered.entries()){
            const entry=element("li",names[index]+" · "+
              ({land:"Land",water:"Water",sea:"Sea",air:"Air"}[offer.mode]??offer.mode));
            list.appendChild(entry);
          }
          row.appendChild(list);
        }
      }
      tools(row,item,type);
      if(type==="road"){
        const children=attached.map(marker=>itemRow(marker,"checkpoint",path+"/road/"+item.id));
        row.append(...children);
        collectCounts(row,children);
      }
      return row;
    }
    function section(key,label,entries,type,path){
      if(!entries.length)return null;
      const node=group(key,label+" ("+entries.length+")",Boolean(query));
      const rows=entries.map(item=>type==="territory"?item:itemRow(item,type,path));
      node.append(...rows);
      collectCounts(node,rows);
      return node;
    }
    const settlementKinds=new Set(["city","town","village","settlement"]);
    function placeRow(place,path,parentMatched=false){
      const key=path+"/"+place.id;
      const own=parentMatched||(matches(place)&&(!saved.type||place.kind===saved.type));
      const descendants=sorted(place.children).map(child=>placeRow(child,key,own)).filter(Boolean);
      const children=[];
      const settlements=descendants.filter(row=>settlementKinds.has(row._atlasKind));
      const other=descendants.filter(row=>!settlementKinds.has(row._atlasKind));
      for(const [name,entries] of [["Settlements",settlements],["Other territories",other]]){
        const node=section(key+"/"+name,name,entries,"territory",key);
        if(node)children.push(node);
      }
      for(const [type,entries] of [
        ["road",roads.filter(road=>directory.direct.get(place.id)?.has(road.id))],
        ["checkpoint",checkpoints.filter(marker=>territoryIds.get(marker.id)?.has(place.id))]
      ]){
        const found=sorted(entries.filter(item=>own||(!saved.type&&matches(item))));
        const name=type==="road"?"Roads":"Map Markers";
        const node=section(key+"/"+type,name,found,type,key);
        if(node)children.push(node);
      }
      if(!own&&!children.length)return null;
      const row=group(key,place.name,filtered,
        GEOGRAPHY_KINDS[place.kind]??"Territory",children.length>0);
      row._atlasKind=place.kind;
      annotate(row,"territory",place);
      tools(row,place,"territory");
      row.append(...children);
      collectCounts(row,children);
      appendCounts(row);
      return row;
    }
    let rows;
    if(view==="directory"){
      const rootPlaces=sorted(directory.tree).map(place=>placeRow(place,"territory")).filter(Boolean);
      const continents=rootPlaces.filter(item=>item._atlasKind==="continent");
      const other=rootPlaces.filter(item=>item._atlasKind!=="continent");
      rows=[];
      const continentGroup=section("continents","Continents",continents,"territory","root");
      if(continentGroup){
        appendCounts(continentGroup);
        rows.push(continentGroup);
      }
      const otherGroup=section("other-territories","Other / unclassified territories",
        other,"territory","root");
      if(otherGroup)rows.push(otherGroup);
      const outside=group("unclassified","Outside classified territories",filtered);
      const looseRoads=new Set(directory.unclassifiedRoadIds);
      const outsideRows=[];
      for(const [type,entries] of [
        ["road",roads.filter(road=>looseRoads.has(road.id))],
        ["checkpoint",checkpoints.filter(marker=>
          ![...(territoryIds.get(marker.id)??[])].some(id=>places.has(id)))]
      ]){
        const found=sorted(entries.filter(matches));
        const name=type==="road"?"Roads":"Map Markers";
        const groupRow=section("unclassified/"+type,name,found,type,"outside");
        if(groupRow)outsideRows.push(groupRow);
      }
      outside.append(...outsideRows);collectCounts(outside,outsideRows);
      if(!saved.type&&outsideRows.length)rows.push(outside);
    }else if(view==="allRoads"){
      rows=sorted(roads.filter(item=>matches(item)&&
        (!saved.type||roadAppearanceMode(item,presets)===saved.type)))
        .map(item=>itemRow(item,"road","all"));
    }else{
      rows=sorted(checkpoints.filter(item=>matches(item)&&
        (!saved.type||(categories[item.id]??"generic")===saved.type)&&
        (!saved.place||territoryIds.get(item.id)?.has(saved.place))))
        .map(item=>itemRow(item,"checkpoint","all"));
    }
    if (!rows.length) rows.push(element("p","No matching entries."));
    list.replaceChildren(...rows);
  }
  root.className = "atlas-map-directory";
  root.appendChild(filters);
  // These are unique guarded operations, not alternate manager screens.
  // Only show them in the view that owns the relevant Scene records.
  const contextual=element("div");
  contextual.className="atlas-directory-contextual-actions";
  const action=(label,handler,disabled=false)=>{
    const button=element("button",label);
    button.type="button";
    button.title=label;
    button.setAttribute("aria-label",label);
    button.disabled=disabled;
    button.addEventListener("click",async event=>{
      event.preventDefault?.();
      if(button.disabled)return;
      button.disabled=true;
      try{await handler();}
      catch(error){ui.notifications.error(error.message??String(error));}
      finally{button.disabled=disabled;}
    });
    contextual.appendChild(button);
  };
  if(view==="directory"){
    const blocked=Boolean(actions.draft?.(scene)||pending);
    if(pending&&typeof actions.resolveTerritoryCellTransfer==="function"){
      const warning=element("strong","Interrupted native Territory transfer needs GM recovery");
      contextual.appendChild(warning);
      action("Resume / Roll Back Transfer",
        ()=>actions.resolveTerritoryCellTransfer(scene,refresh));
    }else if(batch?.total){
      contextual.appendChild(element("span",
        "Territory batch: "+batch.count+" of "+batch.total+" staged"));
      for(const target of batch.targets)
        action("Paint "+target.name+(target.staged?" (staged)":""),
          ()=>actions.editTerritoryBoundary(scene,target.id,refresh),blocked);
      action("Review & Apply Batch",()=>actions.commitTerritoryBatch(scene,refresh),
        blocked||batch.count!==batch.total);
      action("Discard Staged Batch",()=>actions.discardTerritoryBatch(scene,refresh),blocked);
    }else if(typeof actions.startTerritoryBatch==="function"){
      action("Start Batch Edit",()=>actions.startTerritoryBatch(scene,refresh),blocked);
    }
    if(typeof actions.reconcileTerritoryBorders==="function")
      action("Analyze Borders",()=>actions.reconcileTerritoryBorders(scene,refresh),blocked);
  }else if(view==="allRoads"&&(atlas.nodes?.length||atlas.segments?.length)){
    if(atlas.schemaVersion===1&&typeof actions.anchor==="function")
      action("Anchor legacy Road graph",()=>actions.anchor(scene,refresh));
    else if(atlas.schemaVersion===2&&typeof actions.organize==="function")
      action("Organize legacy Roads",()=>actions.organize(scene,refresh));
  }
  if(contextual.children.length)root.appendChild(contextual);
  root.appendChild(list);
  draw();
  return root;
}
