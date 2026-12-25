/** Handoff 27: transient, v2-only Terrain controls. Native documents are never modified. */
import {orderedTerrainRoadNodes,terrainSceneMeasurementGrid,
  terrainDisplaySizeFromCells,terrainCellsFromDisplaySize}
  from "./generated-region-v2-model.js";
import {createSettingsSelectToggle} from "./settings-controls.js";
import {createSettingsControlPair,markSettingsReadOnlyValue} from "./settings-layout.js";
import {createSettingsNumberRange} from "./settings-number-range.js";
import {terrainPendingLabel} from "./terrain-pending-junction.js";

export function addTerrainV2Controls({atlas,scene,selected,checkpoints,editEntry,
  addField,makeSelect,iconAction,actions,section,onPreviewChange,onPickOnMap,node,
  stagedAtlas=null,activePickField=null,onClearNode=null}){
  if(editEntry&&editEntry.metadata.schemaVersion!==2){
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
      if(editEntry){
        const identity=node("span",entry??id??"Unavailable node","atlas-terrain-selected-node");
        const locate=iconAction("location-dot","Locate "+(entry??id),
          ()=>actions.selectTerrainNode?.(scene,id,[]));
        locate.disabled=!entry;
        const pair=createSettingsControlPair(identity,locate);
        pair.classList.add("atlas-terrain-anchor-control");
        addField(title,pair,{readOnly:true});return;
      }
      const active=activePickField===field;
      const choose=node("button","Choose");
      choose.type="button";choose.className="atlas-terrain-choose-node";
      choose.setAttribute("aria-label","Choose "+caption+" node on map");
      choose.setAttribute("aria-pressed",String(active));
      choose.addEventListener("click",()=>onPickOnMap?.(field));
      if(!entry){
        const empty=node("span","No node selected","atlas-terrain-selected-node");
        const controls=createSettingsControlPair(markSettingsReadOnlyValue(empty),choose);
        controls.classList.add("atlas-terrain-pick-split");
        addField(title,controls);
        return;
      }
      const selectedNode=node("span",entry,"atlas-terrain-selected-node");
      selectedNode.setAttribute("role","status");
      selectedNode.setAttribute("title",entry);
      const locate=iconAction("location-dot","Locate "+entry,()=>{
        selected.highlightNodeId=id;onPreviewChange?.();
        return actions.selectTerrainNode?.(scene,id,selected.pendingNodes??[]);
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
      const change=iconAction("crosshairs","Change node",()=>onPickOnMap?.(field));
      const identity=createSettingsControlPair(selectedNode,locate);
      identity.classList.add("atlas-terrain-anchor-control");
      markSettingsReadOnlyValue(identity);
      const buttons=createSettingsControlPair(change,clear);
      buttons.classList.add("atlas-terrain-node-actions");
      const controls=createSettingsControlPair(identity,buttons);
      controls.classList.add("atlas-terrain-node-selected","atlas-terrain-pick-split");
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
    const choose=node("button","Pick on map");
    choose.type="button";choose.className="atlas-terrain-choose-node";
    choose.setAttribute("aria-label","Pick Map Marker on map");
    choose.setAttribute("aria-pressed",String(active));
    choose.addEventListener("click",()=>onPickOnMap?.("marker"));
    const markerChoice=createSettingsControlPair(selector,locate);
    markerChoice.classList.add("atlas-terrain-anchor-control");
    const row=createSettingsControlPair(markerChoice,choose);
    row.classList.add("atlas-terrain-pick-split");
    if(editEntry){
      const fixed=createSettingsControlPair(node("span",chosen?.name??selected.first??"Unavailable Map Marker"),locate);
      fixed.classList.add("atlas-terrain-anchor-control");
      addField("Map Marker",fixed,{readOnly:true});
    }else addField("Map Marker",row);
    if(editEntry&&(!selected.roadId||editEntry.modified)){
      addField("Area shape",node("span",selected.areaShape==="linear"?"Linear":"Grid cells"),{readOnly:true});
    }else{
      const choice=makeSelect([["grid","Grid cells"],["linear","Linear"]],
        selected.areaShape,value=>{selected.areaShape=value;selected.highlightNodeId=null;});
      addField("Area shape",createSettingsSelectToggle(choice,{label:"Area shape"}));
    }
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
    const current=Number.isFinite(selected[key])?selected[key]:defaultCells;
    const shown=display(current);
    const value=Number(shown.value.toPrecision(12));
    const min=Number(display(.1).value.toPrecision(12));
    const sliderMax=Number(display(10).value.toPrecision(12));
    const numberMax=Number(display(maxCells).value.toPrecision(12));
    const equivalence=node("span","≈ "+Number(current.toFixed(4))+" cells","hint");
    const pair=createSettingsNumberRange(value,{
      min,max:sliderMax,numberMax,step:"any",numberStep:"any",
      label:title,unit:shown.unit,
      onInput:amount=>{
        try{
          const cells=terrainCellsFromDisplaySize(amount,grid,
            settings,systemId,{fractional});
          if(!Number.isFinite(cells)||cells<.1||cells>maxCells)
            throw Error("Terrain Length is outside its validated limits.");
          selected[key]=cells;
          equivalence.textContent="≈ "+Number(cells.toFixed(4))+" cells";
        }catch{selected[key]=NaN;}
        onPreviewChange?.();
      },
      onInvalid:()=>{selected[key]=NaN;onPreviewChange?.();}
    });
    pair.element.classList.add("atlas-terrain-linear-length");
    pair.element.appendChild(equivalence);
    pair.slider.disabled=!measured||!!editEntry?.modified;pair.number.disabled=!measured||!!editEntry?.modified;
    addField(title,pair.element);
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
    rings.slider.disabled=!!editEntry?.modified;rings.number.disabled=!!editEntry?.modified;
    labelWidth(initial);
    rings.element.appendChild(hint);
    addField("Rings around the center cell",rings.element);
  }else if(selected.kind==="checkpoint"&&selected.areaShape==="linear"){
    numeric("Length","linearLengthCells",2,40,{fractional:true});
  }
  if(editEntry?.modified)section.appendChild(node("p",
    "Native shapes were manually edited; geometry is protected. Name, Road type and costs remain editable.","hint"));
  return {v2Requested,nodeMode,sequence,topologyError};
}
