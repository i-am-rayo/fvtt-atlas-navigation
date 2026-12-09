/** Handoff 27: transient, v2-only Terrain controls. Native documents are never modified. */
import {orderedTerrainRoadNodes,terrainSceneMeasurementGrid,
  terrainDisplaySizeFromCells,terrainCellsFromDisplaySize}
  from "./generated-region-v2-model.js";
import {createSettingsSelectToggle} from "./settings-controls.js";
import {createSettingsInput} from "./settings-input.js";
import {createSettingsControlPair} from "./settings-layout.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {terrainPendingLabel} from "./terrain-pending-junction.js";

export function addTerrainV2Controls({atlas,scene,selected,checkpoints,editEntry,
  addField,makeSelect,iconAction,actions,section,onPreviewChange,onPickOnMap,node,
  stagedAtlas=null,activePickField=null,onClearNode=null}){
  if(editEntry){
    selected.legacyEdit=true;selected.anchorMode="marker";selected.areaShape="circle";
    return {v2Requested:false,nodeMode:false,sequence:null};
  }
  selected.legacyEdit=false;
  selected.areaShape??="grid";
  let sequence=null,topologyError=null;
  const viewAtlas=stagedAtlas??atlas;
  if(selected.roadId)try{sequence=orderedTerrainRoadNodes(viewAtlas,selected.roadId);}
  catch(error){topologyError=error.message??String(error);}
  // Handoff 30: no Terrain anchor toggle; corridor uses nodes, area uses a Map Marker.
  if(topologyError&&(selected.kind==="corridor"||selected.areaShape==="linear"))
    section.appendChild(node("p","The selected Road cannot provide a path: "+
      topologyError,"atlas-inline-validation"));
  if(selected.pendingNodes?.length)section.appendChild(node("p",
    "A road node will be added when you save. Saving is enabled in the next build.",
    "hint"));
  if(selected.pendingStageError)section.appendChild(node("p",
    selected.pendingStageError,"atlas-inline-validation"));
  const nodeMode=selected.kind==="corridor",v2Requested=true;
  if(nodeMode){
    const gridSize=terrainSceneMeasurementGrid(scene);
    const nodeLabel=(road,point)=>{
      const marker=point.markers?.map(m=>m.name).filter(Boolean).join(", ");
      let distance="";
      if(Number.isFinite(point.distancePixels)&&gridSize.size&&gridSize.distance)try{
        const measured=terrainDisplaySizeFromCells(point.distancePixels/gridSize.size,
          gridSize,globalThis.game?.settings,globalThis.game?.system?.id);
        distance=" · "+Number(measured.value.toFixed(2))+" "+measured.unit+" from start";
      }catch{/* A missing native unit is never invented. */}
      return String(road?.name??road?.id??"Road")+" · "+(marker??point.role)+distance;
    };
    const owner=viewAtlas.roads?.find(r=>r.id===selected.roadId);
    const allNodes=new Map((sequence?.nodes??[])
      .map(n=>[n.id,nodeLabel(owner,n)]));
    for(const road of viewAtlas.roads??[]){
      if(road.id===selected.roadId)continue;
      try{
        for(const point of orderedTerrainRoadNodes(viewAtlas,road.id).nodes)
          if(!allNodes.has(point.id))allNodes.set(point.id,
            nodeLabel(road,point));
      }catch{/* Incomplete Roads never prevent selecting a valid other Road. */}
    }
    for(const item of selected.pendingNodes??[])
      allNodes.set(item.pendingId,terrainPendingLabel(viewAtlas,item,
        scene.grid,globalThis.game?.settings,globalThis.game?.system?.id));
    const picker=(title,key,field,caption)=>{
      const id=selected[key],entry=allNodes.get(id);
      const active=activePickField===field;
      const action=(text,change=false)=>{
        const button=node("button",active?
          "Click a node on the map… (Esc to cancel)":text);
        button.type="button";
        button.className="atlas-terrain-choose-node";
        button.setAttribute("aria-label",active?
          "Click a node on the map, Escape to cancel":text);
        button.addEventListener("click",()=>onPickOnMap?.(field));
        return button;
      };
      if(!entry){
        addField(title,action("Choose "+caption+" node…"));
        return;
      }
      const selectedNode=node("span",entry,"atlas-terrain-selected-node");
      selectedNode.setAttribute("role","status");
      const locate=iconAction("location-dot","Locate "+entry,()=>{
        selected.highlightNodeId=id;onPreviewChange?.();
        return actions.selectTerrainNode?.(scene,id);
      });
      const clear=iconAction("x","Clear "+caption+" node",()=>{
        selected[key]=null;selected.highlightNodeId=null;
        selected.pendingNodes=(selected.pendingNodes??[]).filter(p=>p.field!==field);
        if(!selected.pendingNodes.length){
          selected.pendingBaseRevision=null;selected.ghostPoint=null;
          selected.ghostTarget=null;
        }
        onClearNode?.();
      });
      const controls=createSettingsControlPair(selectedNode,locate,action("Change…",true),clear);
      controls.classList.add("atlas-terrain-node-selected");
      addField(title,controls);
    };
    picker("Start node","v2Start","from","start");
    picker("End node","v2End","to","end");
  }else{
    const markers=viewAtlas.checkpoints??[];
    const chosen=markers.find(marker=>marker.id===selected.first);
    const selector=makeSelect([["","Choose Map Marker…"],
      ...markers.map(marker=>[marker.id,marker.name])],selected.first??"",
      value=>{selected.first=value||null;selected.highlightNodeId=null;});
    const locate=iconAction("location-dot","Locate "+(chosen?.name??"Map Marker"),
      ()=>chosen&&actions.selectCheckpoint?.(scene,chosen.id));
    locate.disabled=!chosen;
    const active=activePickField==="marker";
    const choose=node("button",active?
      "Click a Map Marker on the map… (Esc to cancel)":"Choose on map…");
    choose.type="button";choose.className="atlas-terrain-choose-node";
    choose.setAttribute("aria-label",active?
      "Click a Map Marker on the map; Escape to cancel":"Choose Map Marker on map");
    choose.addEventListener("click",()=>onPickOnMap?.("marker"));
    addField("Map Marker",createSettingsControlPair(selector,locate,choose));
    const choice=makeSelect([["grid","Grid cells"],["linear","Linear"]],
      selected.areaShape,value=>{selected.areaShape=value;selected.highlightNodeId=null;});
    addField("Area shape",createSettingsSelectToggle(choice,{label:"Area shape"}));
  }
  const grid=terrainSceneMeasurementGrid(scene);
  const settings=globalThis.game?.settings,systemId=globalThis.game?.system?.id;
  const measured=Number.isFinite(grid.distance)&&grid.distance>0;
  if(!measured&&!(selected.kind==="checkpoint"&&selected.areaShape==="grid"))
    section.appendChild(node("p",
      "This Scene has no positive grid distance. Set the distance in Scene Configuration.",
      "atlas-inline-validation"));
  const display=cells=>measured?
    terrainDisplaySizeFromCells(cells,grid,settings,systemId):
    {value:cells,unit:"grid cells"};
  const numeric=(title,key,defaultCells,maxCells,{fractional=false}={})=>{
    const current=selected[key]??defaultCells,shown=display(
      Number.isFinite(current)?current:defaultCells);
    const input=createSettingsInput("number",
      Number.isFinite(current)?Number(shown.value.toFixed(7)):"",
      {ariaLabel:title+" ("+shown.unit+")",min:0,step:"any"});
    input.disabled=!measured;
    const pair=createSettingsControlPair(input,node("span",shown.unit,"hint"));
    pair.classList.add("atlas-terrain-unit-control");
    const warning=node("small","","atlas-inline-validation");
    warning.setAttribute("role","alert");warning.hidden=true;
    const equivalence=node("small","≈ "+Number(current.toFixed(4))+
      " cells","hint");
    input.addEventListener("input",()=>{
      if(!measured)return;
      try{
        const cells=terrainCellsFromDisplaySize(Number(input.value),grid,
          settings,systemId,{fractional});
        if(!Number.isFinite(cells)||cells<=0||cells>maxCells)
          throw Error("Choose a positive distance within the Terrain limits.");
        selected[key]=cells;
        equivalence.textContent="≈ "+Number(cells.toFixed(4))+" cells";
        warning.hidden=true;input.removeAttribute("aria-invalid");
      }catch(error){
        selected[key]=NaN;warning.textContent=error.message??String(error);
        warning.hidden=false;input.setAttribute("aria-invalid","true");
      }
      onPreviewChange?.();
    });
    addField(title,pair);section.appendChild(equivalence);section.appendChild(warning);
  };
  if(selected.kind==="checkpoint"&&selected.areaShape==="grid"){
    const initial=selected.gridRings??1;
    const hint=node("p","","hint");
    const labelWidth=rings=>{
      const distance=display(2*rings+1);
      hint.textContent=measured?"About "+
        Number(distance.value.toFixed(4))+" "+distance.unit+" across":
        "Grid rings follow the native Scene grid.";
    };
    const rings=createSettingsNumberRange(initial,{
      min:0,max:8,step:1,label:"Rings around the center cell",
      onInput:value=>{selected.gridRings=value;labelWidth(value);onPreviewChange?.();}
    });
    labelWidth(initial);
    addField("Rings around the center cell",rings.element);
    section.appendChild(hint);
  }else{
    section.appendChild(node("p","Width: 0.5 cells each side","hint"));
    if(selected.kind==="checkpoint"&&selected.areaShape==="linear")
      numeric("Length","linearLengthCells",2,40,{fractional:true});
  }
  section.appendChild(node("p",
    "Sizes use the configured Atlas/Scene measuring units. New Terrain is preview-only.","hint"));
  return {v2Requested,nodeMode,sequence,topologyError};
}
