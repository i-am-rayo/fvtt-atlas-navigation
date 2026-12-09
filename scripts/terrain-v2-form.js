/** B3: shared, draft-only Terrain anchor/shape controls. No storage or native writes. */
import {orderedTerrainRoadNodes,terrainSceneMeasurementGrid,terrainDisplaySizeFromCells,terrainCellsFromDisplaySize}
  from "./generated-region-v2-model.js";
import {terrainV2IsDraft} from "./terrain-v2-draft.js";
import {createSettingsSelectToggle} from "./settings-controls.js";
import {createSettingsInput} from "./settings-input.js";
import {createSettingsControlPair} from "./settings-layout.js";

export function addTerrainV2Controls({atlas,scene,selected,checkpoints,editEntry,
  addField,makeSelect,iconAction,actions,section,onPreviewChange,node}){
  if(editEntry){selected.anchorMode="marker";selected.areaShape="circle";
    return {v2Requested:false,nodeMode:false,sequence:null};}
  if(!checkpoints.length)selected.anchorMode="node";
  else selected.anchorMode??="marker";
  selected.areaShape??="circle";
  let sequence=null,topologyError=null;
  try{sequence=orderedTerrainRoadNodes(atlas,selected.roadId);}
  catch(error){topologyError=error.message??String(error);}
  const mode=makeSelect([["marker","Map Marker"],["node","Road node"]],
    selected.anchorMode,value=>{selected.anchorMode=value;selected.highlightNodeId=null;});
  addField("Terrain anchor",createSettingsSelectToggle(mode,{label:"Terrain anchor"}));
  if(selected.kind==="checkpoint")
    addField("Area shape",makeSelect([
      ["circle","Circle"],["square","Square"],["diamond","Diamond"],
      ["grid","Grid cells"],["linear","Linear"]
    ],selected.areaShape,value=>{selected.areaShape=value;selected.highlightNodeId=null;}));
  if(!checkpoints.length)section.appendChild(node("p",
    "No Map Markers are directly assigned to "+(atlas.roads?.find(r=>r.id===selected.roadId)?.name??"this Road")+". Select Road nodes for a v2 preview.","hint"));
  if(topologyError)section.appendChild(node("p",
    "New Terrain needs one simple open Road: "+topologyError,"hint"));
  const nodeMode=selected.anchorMode==="node",v2Requested=terrainV2IsDraft(selected);
  if(nodeMode){
    const choices=sequence?.nodes.map(n=>[n.id,n.label])??[];
    const ids=sequence?.nodeIds??[];
    if(!ids.includes(selected.v2Start))selected.v2Start=ids[0]??null;
    if(!ids.includes(selected.v2End)||selected.v2End===selected.v2Start)
      selected.v2End=ids.at(-1)??null;
    if(!ids.includes(selected.v2Center))selected.v2Center=ids[0]??null;
    const picker=(title,key)=>{
      const id=selected[key],entry=sequence?.nodes.find(n=>n.id===id);
      const select=makeSelect(choices,id,value=>{
        selected[key]=value;selected.highlightNodeId=value;
      });
      const locate=iconAction("location-dot","Locate "+(entry?.label??"Road node"),()=>{
        selected.highlightNodeId=selected[key];onPreviewChange?.();
        return actions.selectTerrainNode?.(scene,selected[key]);
      });
      locate.disabled=!entry;
      const pair=createSettingsControlPair(select,locate);
      pair.classList.add("atlas-terrain-anchor-control");
      addField(title,pair);
    };
    if(selected.kind==="corridor"){
      picker("Start node","v2Start");picker("End node","v2End");
    }else picker("Center node","v2Center");
  }
  if(v2Requested){
    const grid=terrainSceneMeasurementGrid(scene);
    const settings=globalThis.game?.settings,systemId=globalThis.game?.system?.id;
    const measured=Number.isFinite(grid.distance)&&grid.distance>0;
    if(!measured)section.appendChild(node("p",
      "This Scene has no positive grid distance. Set its distance and units in Scene Configuration to preview measured Terrain sizes.",
      "atlas-inline-validation"));
    const measurement=(title,key,initial,max)=>{
      const current=selected[key]??initial;
      const amount=measured?terrainDisplaySizeFromCells(
        Number.isFinite(current)?current:initial,grid,settings,systemId):
        {value:current,unit:"grid cells"};
      const input=createSettingsInput("number",Number.isFinite(current)?amount.value:"",{
        ariaLabel:title+" ("+amount.unit+")",min:0,step:"any"});
      input.disabled=!measured;
      const field=createSettingsControlPair(input,node("span",amount.unit,"hint"));
      field.classList.add("atlas-terrain-unit-control");
      const warning=node("small","","atlas-inline-validation");
      warning.setAttribute("role","alert");
      warning.hidden=Number.isFinite(current);
      input.addEventListener("input",()=>{
        if(!measured)return;
        try{
          const next=terrainCellsFromDisplaySize(Number(input.value),grid,settings,systemId);
          if(next<.25||next>max)throw Error("Use quarter-cell increments within the Terrain limits.");
          selected[key]=next;input.removeAttribute("aria-invalid");warning.hidden=true;
        }catch(error){
          selected[key]=NaN;warning.textContent=error.message??String(error);
          input.setAttribute("aria-invalid","true");warning.hidden=false;
        }
        onPreviewChange?.();
      });
      addField(title,field);section.appendChild(warning);
    };
    if(selected.kind==="checkpoint"&&selected.areaShape==="grid"){
      addField("Grid-cell rings",makeSelect(Array.from({length:9},(_,i)=>
        [String(i),i===0?"Center cell only":i+" ring"+(i===1?"":"s")]),
        String(selected.gridRings??1),v=>{selected.gridRings=Number(v);}));
    }else measurement(selected.kind==="corridor"||
      selected.areaShape==="linear"?"Reach each side":"Radius / half-size",
      "v2WidthCells",selected.widthCells??.5,3);
    if(selected.kind==="checkpoint"&&selected.areaShape==="linear")
      measurement("Length each way","linearLengthCells",1,20);
    section.appendChild(node("p",
      "Sizes use Atlas measuring units. This new coverage is preview-only.","hint"));
  }
  return {v2Requested,nodeMode,sequence,topologyError};
}
