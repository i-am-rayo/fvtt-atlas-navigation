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
  stagedAtlas=null}){
  if(editEntry){
    selected.legacyEdit=true;selected.anchorMode="marker";selected.areaShape="circle";
    return {v2Requested:false,nodeMode:false,sequence:null};
  }
  selected.legacyEdit=false;
  if(!checkpoints.length)selected.anchorMode="node";
  else selected.anchorMode??="marker";
  selected.areaShape??="grid";
  let sequence=null,topologyError=null;
  const viewAtlas=stagedAtlas??atlas;
  if(selected.roadId)try{sequence=orderedTerrainRoadNodes(viewAtlas,selected.roadId);}
  catch(error){topologyError=error.message??String(error);}
  const mode=makeSelect([["marker","Map Marker"],["node","Road node"]],
    selected.anchorMode,value=>{selected.anchorMode=value;selected.highlightNodeId=null;
      if(!selected.showRoadNodesEdited)selected.showRoadNodes=value==="node"||selected.kind==="corridor";});
  addField("Terrain anchor",createSettingsSelectToggle(mode,{label:"Terrain anchor"}));
  if(selected.kind==="checkpoint"){
    const choice=makeSelect([["grid","Grid cells"],["linear","Linear"]],
      selected.areaShape,value=>{selected.areaShape=value;selected.highlightNodeId=null;});
    addField("Area shape",createSettingsSelectToggle(choice,{label:"Area shape"}));
  }
  if(!checkpoints.length)section.appendChild(node("p",
    "No Map Markers are directly assigned to "+
    (atlas.roads?.find(r=>r.id===selected.roadId)?.name??"this Road")+
    ". Select Road nodes for a v2 preview.","hint"));
  if(topologyError&&(selected.kind==="corridor"||selected.areaShape==="linear"))
    section.appendChild(node("p","The selected Road cannot provide a path: "+
      topologyError,"atlas-inline-validation"));
  if(selected.pendingNodes?.length)section.appendChild(node("p",
    "A road node will be added when you save. Saving is enabled in the next build.",
    "hint"));
  if(selected.pendingStageError)section.appendChild(node("p",
    selected.pendingStageError,"atlas-inline-validation"));
  const nodeMode=selected.anchorMode==="node",v2Requested=true;
  selected.showRoadNodes??=nodeMode||selected.kind==="corridor";
  const show=createSettingsInput("checkbox",selected.showRoadNodes,
    {ariaLabel:"Show road nodes"});
  show.addEventListener("change",()=>{
    selected.showRoadNodes=show.checked;selected.showRoadNodesEdited=true;
    onPreviewChange?.();
  });
  const showLabel=node("label");showLabel.className="atlas-terrain-node-toggle";
  showLabel.append(show,node("span","Show road nodes"));
  addField("Map overlay",showLabel);
  if(nodeMode){
    const allNodes=new Map((sequence?.nodes??[]).map(n=>[n.id,n.label]));
    for(const road of viewAtlas.roads??[]){
      if(road.id===selected.roadId)continue;
      try{
        for(const point of orderedTerrainRoadNodes(viewAtlas,road.id).nodes)
          if(!allNodes.has(point.id))allNodes.set(point.id,
            String(road.name??road.id)+" · "+point.label);
      }catch{/* Incomplete Roads never prevent selecting a valid other Road. */}
    }
    for(const item of selected.pendingNodes??[])
      allNodes.set(item.pendingId,terrainPendingLabel(viewAtlas,item,
        scene.grid,globalThis.game?.settings,globalThis.game?.system?.id));
    const choices=[...allNodes];
    const ids=[...allNodes.keys()];
    if(!ids.includes(selected.v2Start))selected.v2Start=ids[0]??null;
    if(!ids.includes(selected.v2End)||selected.v2End===selected.v2Start)
      selected.v2End=ids.at(-1)??null;
    if(!ids.includes(selected.v2Center))selected.v2Center=ids[0]??null;
    const picker=(title,key)=>{
      const id=selected[key],entry=allNodes.get(id);
      const field=key==="v2Start"?"from":key==="v2End"?"to":"center";
      const select=makeSelect(choices,id,value=>{
        selected[key]=value;selected.highlightNodeId=value;
        selected.pendingNodes=(selected.pendingNodes??[])
          .filter(item=>item.field!==field);
        if(!selected.pendingNodes.length){
          selected.pendingBaseRevision=null;selected.ghostPoint=null;
          selected.ghostTarget=null;
        }
      });
      const locate=iconAction("location-dot","Locate "+(entry??"Road node"),()=>{
        selected.highlightNodeId=selected[key];onPreviewChange?.();
        return actions.selectTerrainNode?.(scene,selected[key]);
      });
      locate.disabled=!entry;
      const pick=iconAction("mouse-pointer-click","Pick on map",()=>onPickOnMap?.(field));
      const pair=createSettingsControlPair(select,locate,pick);
      pair.classList.add("atlas-terrain-anchor-control");
      addField(title,pair);
    };
    if(selected.kind==="corridor"){picker("Start node","v2Start");picker("End node","v2End");}
    else picker("Center node","v2Center");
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
    numeric("Reach each side","v2WidthCells",selected.widthCells??.5,3,
      {fractional:selected.areaShape==="linear"});
    if(selected.kind==="checkpoint"&&selected.areaShape==="linear")
      numeric("Length","linearLengthCells",2,40,{fractional:true});
  }
  section.appendChild(node("p",
    "Sizes use the configured Atlas/Scene measuring units. New Terrain is preview-only.","hint"));
  return {v2Requested,nodeMode,sequence,topologyError};
}
