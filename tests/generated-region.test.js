import test from "node:test";
import assert from "node:assert/strict";
import { planSceneGeneratedRegion, saveGeneratedNativeRegion, listGeneratedRegions,
  setGeneratedRegionTravelPreset, applyGeneratedRegionPresetColor, planSceneExistingGeneratedTerrain, regenerateGeneratedTerrainV2 } from "../scripts/generated-region.js";
import {defaultTravelPresets} from "../scripts/travel-preset-model.js";
import { MODULE_ID } from "../scripts/atlas-storage.js";

function atlas() {
 return {
  schemaVersion:4,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
  roads:[{id:"r",name:"Ridge Path"}],
  nodes:[{id:"a",x:10,y:20},{id:"b",x:100,y:20}],
  segments:[{id:"s",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
  checkpoints:[{id:"cp1",roadId:"r",nodeId:"a",name:"Toll",elevationMeters:0},
   {id:"cp2",roadId:"r",nodeId:"b",name:"Pass",elevationMeters:10}]
 };
}
function setup() {
 const existing=new Map(), records=[];
 const scene={
  id:"scene1",grid:{size:100},regions:existing,
  canUserModify:()=>true,
  getFlag:()=>scene.state,
  state:atlas(),
  async createEmbeddedDocuments(kind,items) {
   records.push({kind,items});
   const d=items[0];
   const region={
    id:"new"+records.length,parent:scene,name:d.name,color:d.color ?? "#000000",
    shapes:JSON.parse(JSON.stringify(d.shapes)),
    behaviors:[{type:"custom",active:true}], flags:d.flags,
    getFlag(ns,key){return this.flags[ns]?.[key];},
    canUserModify:()=>true,
    async setFlag(ns,key,value){ this.flags[ns][key]=value; },
    async unsetFlag(ns,key){ delete this.flags[ns][key]; },
    async update(data) {
      if(data.shapes) this.shapes=data.shapes;
      if(Object.hasOwn(data,"color")) this.color=data.color;
      if(Object.hasOwn(data,"flags."+MODULE_ID+".generatedRegion")) {
        this.flags[MODULE_ID].generatedRegion=
          data["flags."+MODULE_ID+".generatedRegion"];
      }
    }
   };
   existing.set(region.id,region);
   return [region];
  }
 };
 globalThis.game={user:{isGM:true},settings:{get:()=>defaultTravelPresets()}};
 globalThis.canvas={ready:true,scene,dimensions:{sceneX:100,sceneY:50}};
 return {scene,records,existing};
}
const settings={kind:"corridor",roadId:"r",checkpointId:"cp1",
 endCheckpointId:"cp2",widthCells:0.5};
test("GM can create one native Region, no Behaviors added, duplicate rejected",async()=>{
 const {scene,records,existing}=setup();
 const plan=planSceneGeneratedRegion(scene,settings);
 const result=await saveGeneratedNativeRegion(scene,plan);
 assert.equal(result.created,true);
 assert.equal(records.length,1);
 assert.equal(records[0].kind,"Region");
 assert.deepEqual(records[0].items[0].behaviors,[]);
 assert.equal(records[0].items[0].flags[MODULE_ID].atlas.linked,true);
 assert.equal(existing.size,1);
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan),/already exists/);
});
test("explicit Terrain names are stored as native Region names, with validated bounds",async()=>{
 const {scene,records}=setup();
 const plan=planSceneGeneratedRegion(scene,settings);
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan,{regionName:"   "}),/name must/);
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan,{regionName:"x".repeat(121)}),/name must/);
 assert.equal(records.length,0,"invalid names cannot write Regions");
 const saved=await saveGeneratedNativeRegion(scene,plan,{regionName:"  Muddy road  "});
 assert.equal(saved.created,true);
 assert.equal(records[0].items[0].name,"Muddy road");
});
test("regeneration keeps native Behaviors, name, and blocks manual shape edits",async()=>{
 const {scene,existing}=setup();
 const initial=planSceneGeneratedRegion(scene,settings);
 await saveGeneratedNativeRegion(scene,initial);
 const native=existing.get("new1");
 native.name="GM customized";
 native.behaviors=[{type:"pauseGame",active:true}];
 const updated=planSceneGeneratedRegion(scene,{...settings,widthCells:1});
 const result=await saveGeneratedNativeRegion(scene,updated,{regenerate:true});
 assert.equal(result.created,false);
 assert.equal(native.name,"GM customized");
 assert.deepEqual(native.behaviors,[{type:"pauseGame",active:true}]);
 native.shapes[0].points[0]+=2;
 assert.equal(listGeneratedRegions(scene)[0].modified,true);
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,updated,{regenerate:true}),/edited by the GM/);
});
test("stale graph revision and padding refuse generation",async()=>{
 const {scene,records}=setup();
 const plan=planSceneGeneratedRegion(scene,settings);
 scene.state.revision++;
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan),/changed since preview/);
 assert.equal(records.length,0);
 scene.state.revision--;
 globalThis.canvas.dimensions.sceneX+=10;
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan),/changed since preview/);
});
test("non-GM and scene mismatch cannot generate",()=>{
 const {scene}=setup();
 globalThis.game.user.isGM=false;
 assert.throws(()=>planSceneGeneratedRegion(scene,settings),/Only a GM/);
 globalThis.game.user.isGM=true;
 globalThis.canvas.scene={id:"other"};
 assert.throws(()=>planSceneGeneratedRegion(scene,settings),/Open the chosen Scene/);
});

test("corridor travel preset references stay separate from native Behaviors and geometry",async()=>{
 const {scene,existing,records}=setup();
 scene.state={
   ...scene.state, schemaVersion:5,
   roads:[{id:"r",name:"Ridge Path",travelPresetId:"air-turbulent"}]
 };
 const plan=planSceneGeneratedRegion(scene,settings);
 await saveGeneratedNativeRegion(scene,plan,{presetId:"air-turbulent"});
 const native=existing.get("new1");
 assert.equal(native.flags[MODULE_ID].travelPreset.presetId,"air-turbulent");
 assert.deepEqual(records[0].items[0].behaviors,[]);
 const beforeShape=JSON.stringify(native.shapes);
 await setGeneratedRegionTravelPreset(scene,"new1","water-rough");
 assert.equal(listGeneratedRegions(scene)[0].presetId,"water-rough");
 assert.equal(JSON.stringify(native.shapes),beforeShape);
 assert.deepEqual(native.behaviors,[{type:"custom",active:true}]);
 const regen=planSceneGeneratedRegion(scene,{...settings,widthCells:1});
 await saveGeneratedNativeRegion(scene,regen,{regenerate:true});
 assert.equal(native.flags[MODULE_ID].travelPreset.presetId,"water-rough");
 assert.deepEqual(native.behaviors,[{type:"custom",active:true}]);
 await setGeneratedRegionTravelPreset(scene,"new1",null);
 assert.equal(listGeneratedRegions(scene)[0].presetId,null);
 await assert.rejects(()=>setGeneratedRegionTravelPreset(scene,"new1","missing"),
   /still configured/);
});

test("new corridors take preset color without native cost; regeneration preserves GM color",async()=>{
 const {scene,records,existing}=setup();
 const preset=defaultTravelPresets().presets.find(p=>p.id==="land-plains-paved-road");
 const plan=planSceneGeneratedRegion(scene,settings);
 await saveGeneratedNativeRegion(scene,plan,{presetId:preset.id,
   expectedColor:preset.color});
 assert.equal(records[0].items[0].color,preset.color);
 assert.deepEqual(records[0].items[0].behaviors,[]);
 const region=existing.get("new1");
 region.color="#123456";
 await saveGeneratedNativeRegion(scene,plan,{regenerate:true});
 assert.equal(region.color,"#123456");
 assert.equal(listGeneratedRegions(scene)[0].modified,false);
});

test("recoloring existing corridor requires current GM confirmation and protects native data",async()=>{
 const presetColor=defaultTravelPresets().presets.find(p=>p.id==="land-plains-paved-road").color;
 const {scene,existing}=setup();
 const plan=planSceneGeneratedRegion(scene,settings);
 await saveGeneratedNativeRegion(scene,plan,{presetId:"land-plains-paved-road"});
 const region=existing.get("new1");
 region.color="#102030";
 const originalBehaviors=structuredClone(region.behaviors);
 const signature=region.getFlag(MODULE_ID,"generatedRegion").shapeSignature;
 await assert.rejects(()=>applyGeneratedRegionPresetColor(scene,"new1",{
   expectedPresetId:"land-plains-paved-road",expectedColor:presetColor,
   expectedCurrentColor:"#FFFFFF"
 }),/manually changed/);
 assert.equal(await applyGeneratedRegionPresetColor(scene,"new1",{
   expectedPresetId:"land-plains-paved-road",expectedColor:presetColor,
   expectedCurrentColor:"#102030"
 }),true);
 assert.equal(region.color,presetColor);
 assert.deepEqual(region.behaviors,originalBehaviors);
 assert.equal(region.getFlag(MODULE_ID,"generatedRegion").shapeSignature,signature);
 await assert.rejects(()=>applyGeneratedRegionPresetColor(scene,"new1",{
   expectedPresetId:"land-plains-paved-road",expectedColor:"#AA0000",
   expectedCurrentColor:presetColor
 }),/preset color changed/);
 globalThis.game.user.isGM=false;
 await assert.rejects(()=>applyGeneratedRegionPresetColor(scene,"new1",{
   expectedPresetId:"land-plains-paved-road",expectedColor:presetColor,
   expectedCurrentColor:presetColor
 }),/Only a GM/);
});

test("color confirmation rejects changed world preset before creating a Region",async()=>{
 const {scene,records}=setup();
 const plan=planSceneGeneratedRegion(scene,settings);
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan,{
   presetId:"land-plains-paved-road",expectedColor:"#BADA55"
 }),/color changed since confirmation/);
 assert.equal(records.length,0);
});

test("B4a saves native Square and Hex Grid cells with exact ring offsets and v2 provenance",async()=>{
 for(const [type,hex,counts] of [[1,false,[1,5,13,25]],[2,true,[1,7,19,37]]]){
  const {scene,records,existing}=setup();
  scene.grid={size:100,distance:5,units:"km",type};
  const readGraph=structuredClone(scene.state);
  scene.setFlag=()=>{throw Error("B4a must not write road graph");};
  let offsetPoint;
  globalThis.canvas.grid={
    getOffset:p=>{offsetPoint=p;return {i:1,j:0};},
    getAdjacentOffsets:({i,j})=>[
      {i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1},
      ...(hex?[{i:i+1,j:j-1},{i:i-1,j:j+1}]:[])]
  };
  const observed=[];
  for(let ring=0;ring<4;ring++){
    const draft={kind:"checkpoint",roadId:"r",first:"cp1",areaShape:"grid",gridRings:ring};
    const plan=planSceneGeneratedRegion(scene,{terrainV2Draft:draft,expectedRevision:1});
    assert.deepEqual(offsetPoint,{x:110,y:70});
    const offsets=plan.shapes[0].offsets;
    observed.push(offsets.length);
    assert.equal(offsets.length,counts[ring]);
    assert.deepEqual(offsets,[...offsets].sort((a,b)=>a.i-b.i||a.j-b.j));
    assert.equal(new Set(offsets.map(p=>p.i+","+p.j)).size,offsets.length);
    assert.equal(records.length,0,"read and plan never write");
  }
  console.log("B4a "+(hex?"hex":"square")+" ring offsets 0–3:",observed);
  const plan=planSceneGeneratedRegion(scene,{terrainV2Draft:{
    kind:"checkpoint",roadId:"r",first:"cp1",areaShape:"grid",gridRings:2}});
  const preset=defaultTravelPresets().presets.find(p=>p.id==="land-plains-paved-road");
  const result=await saveGeneratedNativeRegion(scene,plan,{regionName:"Native Grid",presetId:preset.id,expectedColor:preset.color});
  assert.equal(result.created,true);
  const native=existing.get(result.id),flag=native.getFlag(MODULE_ID,"generatedRegion");
  assert.deepEqual(Object.keys(flag).sort(),["schemaVersion","kind","roadId","checkpointIds","nodeIds",
    "pathSegmentIds","widthCells","gridSize","shapeSignature","areaShape","rotationDeg","gridRings","lengthEachWayCells"].sort());
  assert.deepEqual(flag.checkpointIds,["cp1"]);assert.deepEqual(flag.nodeIds,["a"]);
  assert.equal(flag.widthCells,null);assert.equal(flag.lengthEachWayCells,null);
  assert.equal(flag.areaShape,"grid");assert.equal(flag.gridRings,2);
  assert.deepEqual(records[0].items[0].shapes,plan.shapes);
  assert.deepEqual(records[0].items[0].behaviors,[]);
  // Native Region shapes are DataModels, and Color is a Foundry value object.
  native.shapes=native.shapes.map(data=>({toObject:()=>structuredClone(data)}));
  native.color={toHTML:()=>preset.color};
  const entry=listGeneratedRegions(scene)[0];
  assert.equal(entry.modified,false);
  assert.equal(entry.color,preset.color.toUpperCase());
  assert.equal(entry.outOfDate,false);
  const changed=structuredClone(plan.shapes[0]);changed.offsets.pop();
  native.shapes=[{toObject:()=>changed}];
  assert.equal(listGeneratedRegions(scene)[0].modified,true,"hand-edited grid offsets detected on read");
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan),/Terrain already exists: Native Grid/);
  await assert.rejects(()=>saveGeneratedNativeRegion(scene,plan,{regenerate:true}),/Reopen the Regenerate Terrain preview/);
  assert.throws(()=>planSceneExistingGeneratedTerrain(scene,native.id),/geometry was edited/);
  assert.deepEqual(scene.state,readGraph);
  assert.equal(records.length,1);
 }
});

test("B4a Linear and cross-Road corridor create exactly one Region each; stale and pending saves write nothing",async()=>{
 const {scene,records,existing}=setup();
 scene.grid={size:100,distance:5,units:"km",type:1};
 scene.state.nodes.push({id:"c",x:200,y:20},{id:"d",x:300,y:20});
 scene.state.roads.push({id:"other",name:"Other Road"});
 scene.state.segments.push({id:"s2",roadId:"r",from:"b",to:"c",via:[],bidirectional:true},
  {id:"s3",roadId:"other",from:"c",to:"d",via:[],bidirectional:true});
 const snapshot=structuredClone(scene.state);
 scene.setFlag=()=>{throw Error("B4a graph write forbidden");};
 const linearDraft={kind:"checkpoint",roadId:"r",first:"cp2",areaShape:"linear",linearLengthCells:1};
 const linear=planSceneGeneratedRegion(scene,{terrainV2Draft:linearDraft});
 assert.equal(linear.generatedRegion.lengthEachWayCells,.5);
 assert.equal(linear.generatedRegion.widthCells,.5);
 const pixels=linear.points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-linear.points[i].x,p.y-linear.points[i].y),0);
 assert.equal(pixels,100);
 console.log("B4a Linear length:",pixels/100,"cells,",pixels/100*scene.grid.distance,scene.grid.units);
 const corridorDraft={kind:"corridor",roadId:"r",v2Start:"d",v2End:"a",areaShape:"grid"};
 const corridor=planSceneGeneratedRegion(scene,{terrainV2Draft:corridorDraft});
 assert.deepEqual(corridor.generatedRegion.pathSegmentIds,["s3","s2","s"]);
 assert.equal(corridor.generatedRegion.roadId,"r");
 assert.deepEqual(corridor.generatedRegion.nodeIds,["d","a"]);
 assert.equal(corridor.points.length-1,3);
 console.log("B4a cross-road path edges:",corridor.points.length-1);
 assert.throws(()=>planSceneGeneratedRegion(scene,{terrainV2Draft:{...corridorDraft,pendingNodes:[{}]}}),/Adding road nodes/);
 scene.state.revision++;
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,linear),/changed since preview/);
 scene.state.revision--;
 globalThis.game.user.isGM=false;
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,linear),/Only a GM/);
 globalThis.game.user.isGM=true;
 scene.canUserModify=()=>false;
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,linear),/Scene editing access/);
 scene.canUserModify=()=>true;
 assert.equal(records.length,0);
 await saveGeneratedNativeRegion(scene,linear,{regionName:"Linear"});
 assert.equal(listGeneratedRegions(scene)[0].modified,false);
 // Distinct coverage may overlap; the adapter must not reject by bounding box.
 await saveGeneratedNativeRegion(scene,corridor,{regionName:"Cross road"});
 assert.equal(records.length,2);
 assert.equal(existing.get("new1").getFlag(MODULE_ID,"generatedRegion").schemaVersion,2);
 const reverse=planSceneGeneratedRegion(scene,{terrainV2Draft:{...corridorDraft,
   roadId:"other",v2Start:"a",v2End:"d"}});
 await assert.rejects(()=>saveGeneratedNativeRegion(scene,reverse),/Terrain already exists: Cross road/);
 assert.equal(records.length,2);
 assert.deepEqual(scene.state,snapshot);
});

test("B4a refuses gridless, unsupported shapes and more than 100 geometry edges without writing",()=>{
 const {scene,records}=setup();
 scene.grid.type=0;
 assert.throws(()=>planSceneGeneratedRegion(scene,{terrainV2Draft:{
    kind:"checkpoint",roadId:"r",first:"cp1",areaShape:"grid"}}),/gridless/);
 assert.throws(()=>planSceneGeneratedRegion(scene,{terrainV2Draft:{
    kind:"checkpoint",roadId:"r",first:"cp1",areaShape:"circle"}}),/approved new Terrain kind/);
 scene.grid.type=1;
 scene.state.segments[0].via=Array.from({length:99},(_,i)=>({x:10+(i+1)*.8,y:20}));
 const exact=planSceneGeneratedRegion(scene,{terrainV2Draft:{
    kind:"corridor",roadId:"r",v2Start:"a",v2End:"b",areaShape:"linear"}});
 assert.equal(exact.points.length-1,100);
 console.log("B4a geometry edge cap:",exact.points.length-1);
 scene.state.segments[0].via.push({x:90,y:20});
 assert.throws(()=>planSceneGeneratedRegion(scene,{terrainV2Draft:{
    kind:"corridor",roadId:"r",v2Start:"a",v2End:"b",areaShape:"linear"}}),/100/);
 assert.equal(records.length,0);
});

test("B4b regenerates native Grid cells only after preview, preserving all native metadata",async()=>{
 for(const [type,hex,count] of [[1,false,13],[2,true,19]]){
  const {scene,records,existing}=setup();
  scene.grid={size:100,distance:5,units:"km",type};
  globalThis.canvas.grid={
   getOffset:({x,y})=>({i:Math.floor(y/100),j:Math.floor(x/100)}),
   getAdjacentOffsets:({i,j})=>[{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1},
      ...(hex?[{i:i+1,j:j-1},{i:i-1,j:j+1}]:[])]
  };
  scene.setFlag=()=>{throw Error("B4b never writes the Road graph");};
  const created=await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,{
    terrainV2Draft:{kind:"checkpoint",roadId:"r",first:"cp1",areaShape:"grid",gridRings:2}
  }));
  const native=existing.get(created.id);
  native.name="GM name";native.color={toHTML:()=>"#123456"};native.hidden=true;
  native.levels=["level1"];native.flags.other={manual:true};
  native.behaviors=[{id:"manual",type:"pauseGame"}];
  const beforeFlag=structuredClone(native.getFlag(MODULE_ID,"generatedRegion"));
  let writes=0;
  const update=native.update.bind(native);
  native.update=async patch=>{
    writes++;
    assert.deepEqual(Object.keys(patch).sort(),["flags."+MODULE_ID+".generatedRegion","shapes"]);
    await update(patch);
  };
  scene.state.nodes[0].x+=110;scene.state.revision++;
  assert.equal(listGeneratedRegions(scene)[0].outOfDate,true);
  assert.equal(listGeneratedRegions(scene)[0].modified,false);
  const plan=planSceneExistingGeneratedTerrain(scene,native.id);
  assert.equal(plan.shapes[0].offsets.length,count);
  assert.equal(writes,0);
  assert.deepEqual(native.getFlag(MODULE_ID,"generatedRegion"),beforeFlag);
  await regenerateGeneratedTerrainV2(scene,native.id,plan);
  assert.equal(writes,1);assert.equal(existing.size,1);assert.equal(records.length,1);
  assert.equal(native.name,"GM name");assert.equal(native.color.toHTML(),"#123456");
  assert.equal(native.hidden,true);assert.deepEqual(native.levels,["level1"]);
  assert.deepEqual(native.flags.other,{manual:true});
  assert.deepEqual(native.behaviors,[{id:"manual",type:"pauseGame"}]);
  assert.equal(listGeneratedRegions(scene)[0].outOfDate,false);
  assert.equal(listGeneratedRegions(scene)[0].modified,false);
  console.log("B4b regenerated "+(hex?"hex":"square")+" ring 2 offsets:",count);
 }
});

test("B4b Linear and cross-Road corridor regeneration verifies saved anchor/path identity and current revision",async()=>{
 const {scene,existing}=setup();
 scene.state.nodes.push({id:"c",x:200,y:20},{id:"d",x:300,y:20});
 scene.state.roads.push({id:"other",name:"Other"});
 scene.state.segments.push({id:"s2",roadId:"r",from:"b",to:"c",via:[],bidirectional:true},
    {id:"s3",roadId:"other",from:"c",to:"d",via:[],bidirectional:true});
 const linear=await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,{
  terrainV2Draft:{kind:"checkpoint",roadId:"r",first:"cp2",areaShape:"linear",linearLengthCells:1}
 }));
 const corridor=await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,{
  terrainV2Draft:{kind:"corridor",roadId:"r",v2Start:"d",v2End:"a"}
 }));
 scene.state.segments[1].via.push({x:150,y:40});scene.state.revision++;
 for(const created of [linear,corridor]){
  const plan=planSceneExistingGeneratedTerrain(scene,created.id);
  assert.equal(listGeneratedRegions(scene).find(e=>e.id===created.id).outOfDate,true);
  const edges=plan.points.length-1;
  assert.equal(plan.shapes.length,edges*2+1);
  console.log("B4b "+plan.kind+" regenerated edges:",edges,"shapes:",plan.shapes.length);
  scene.state.revision++;
  await assert.rejects(()=>regenerateGeneratedTerrainV2(scene,created.id,plan),/changed since preview/);
  const fresh=planSceneExistingGeneratedTerrain(scene,created.id);
  globalThis.canvas.dimensions.sceneX++;
  await assert.rejects(()=>regenerateGeneratedTerrainV2(scene,created.id,fresh),/changed since preview/);
  globalThis.canvas.dimensions.sceneX--;
  const result=await regenerateGeneratedTerrainV2(scene,created.id,fresh);
  assert.equal(result.id,created.id);
  assert.equal(listGeneratedRegions(scene).find(e=>e.id===created.id).outOfDate,false);
 }
 const before=structuredClone(existing.get(linear.id).shapes);
 scene.state.checkpoints[1].nodeId="c";scene.state.revision++;
 assert.equal(listGeneratedRegions(scene).find(e=>e.id===linear.id).outOfDate,true);
 assert.throws(()=>planSceneExistingGeneratedTerrain(scene,linear.id),/Map Marker changed its node/);
 assert.deepEqual(existing.get(linear.id).shapes,before);
 const native=existing.get(corridor.id),flag=structuredClone(native.getFlag(MODULE_ID,"generatedRegion"));
 scene.state.segments[2].id="new-path";scene.state.revision++;
 assert.throws(()=>planSceneExistingGeneratedTerrain(scene,corridor.id),/approved Terrain path changed/);
 assert.deepEqual(native.getFlag(MODULE_ID,"generatedRegion"),flag);
});

test("B4b explicitly resolves a pass-through split without rewriting saved provenance on read",async()=>{
 const {scene,existing}=setup();
 const created=await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,{
  terrainV2Draft:{kind:"corridor",roadId:"r",v2Start:"a",v2End:"b"}
 }));
 const native=existing.get(created.id);
 scene.state.nodes.push({id:"junction",x:50,y:20});
 scene.state.segments[0].to="junction";
 scene.state.segments.push({id:"continuation",roadId:"r",from:"junction",to:"b",via:[],bidirectional:true});
 scene.state.revision++;
 const plan=planSceneExistingGeneratedTerrain(scene,created.id);
 assert.deepEqual(plan.generatedRegion.pathSegmentIds,["s","continuation"]);
 assert.deepEqual(native.getFlag(MODULE_ID,"generatedRegion").pathSegmentIds,["s"]);
 assert.equal(plan.points.length-1,2);
 assert.equal(plan.shapes.length,5);
 await regenerateGeneratedTerrainV2(scene,created.id,plan);
 assert.deepEqual(native.getFlag(MODULE_ID,"generatedRegion").pathSegmentIds,["s","continuation"]);
 assert.equal(listGeneratedRegions(scene)[0].outOfDate,false);
});

test("B4b rejects native Region or Behavior changes while a regenerate confirmation is open",async()=>{
 const {scene,existing}=setup();
 const result=await saveGeneratedNativeRegion(scene,planSceneGeneratedRegion(scene,{
  terrainV2Draft:{kind:"corridor",roadId:"r",v2Start:"a",v2End:"b"}
 }));
 const native=existing.get(result.id);
 const original=structuredClone(native.shapes);
 let plan=planSceneExistingGeneratedTerrain(scene,native.id);
 native.name="Changed by another GM";
 await assert.rejects(()=>regenerateGeneratedTerrainV2(scene,native.id,plan),/changed since preview/);
 plan=planSceneExistingGeneratedTerrain(scene,native.id);
 native.behaviors[0].active=false;
 await assert.rejects(()=>regenerateGeneratedTerrainV2(scene,native.id,plan),/changed since preview/);
 plan=planSceneExistingGeneratedTerrain(scene,native.id);
 native.levels=["new level"];
 await assert.rejects(()=>regenerateGeneratedTerrainV2(scene,native.id,plan),/changed since preview/);
 assert.deepEqual(native.shapes,original);
});
