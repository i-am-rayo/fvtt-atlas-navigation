import {nativeRegionColorHex} from "../scripts/native-region-color.js";
import test from "node:test";
import assert from "node:assert/strict";
import {MODULE_ID} from "../scripts/atlas-storage.js";
import {defaultTravelPresets} from "../scripts/travel-preset-model.js";
import {planSceneGeneratedRegion,saveGeneratedNativeRegion}
 from "../scripts/generated-region.js";
import {captureGeneratedTerrainEdit,saveEditedGeneratedTerrain}
 from "../scripts/generated-terrain-editor.js";

class NativeModel{
 static schema={fields:{difficulties:{}}};
 constructor(data){this.data=data;}
 validate(){return true;}
 toObject(){return structuredClone(this.data);}
}
function setup(){
 const world=defaultTravelPresets();
 const selected=world.presets.find(type=>type.id==="land-plains-paved-road");
 const changes=[];
 const scene={
  id:"edit-scene",grid:{size:100},regions:new Map(),canUserModify:()=>true,
  state:{schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
   roads:[{id:"r",name:"Ridge",travelPresetId:selected.id}],
   nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0}],
   segments:[{id:"segment",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
   checkpoints:[{id:"first",roadId:"r",nodeId:"a",name:"First",elevationMeters:null},
    {id:"last",roadId:"r",nodeId:"b",name:"Last",elevationMeters:null}]},
  getFlag(){return this.state;},
  async createEmbeddedDocuments(type,items){
   assert.equal(type,"Region");
   const d=items[0];
   const region={
    id:"terrain1",name:d.name,color:d.color,shapes:structuredClone(d.shapes),
    flags:structuredClone(d.flags),behaviors:[],levels:{bottom:-10,top:60},
    canUserModify:()=>true,
    getFlag(ns,key){return this.flags[ns]?.[key];},
    async update(patch){
     changes.push({type:"region",patch});
     if(Object.hasOwn(patch,"name"))this.name=patch.name;
     if(Object.hasOwn(patch,"color"))this.color=patch.color;
     if(patch.shapes)this.shapes=structuredClone(patch.shapes);
     for(const [k,v] of Object.entries(patch)){
      if(k.startsWith("flags."+MODULE_ID+"."))this.flags[MODULE_ID][k.slice(("flags."+MODULE_ID+".").length)]=structuredClone(v);
     }
   },
   async createEmbeddedDocuments(kind,items){
    assert.equal(kind,"RegionBehavior");changes.push({type:"behavior-create"});
    const docs=items.map((item,i)=>({...structuredClone(item),id:"behavior"+(i+1),
      canUserModify:()=>true,getFlag(ns,key){return this.flags[ns]?.[key];}}));
    this.behaviors.push(...docs);return docs;
   },
   async updateEmbeddedDocuments(kind,items){
    assert.equal(kind,"RegionBehavior");changes.push({type:"behavior-update"});
    const updated=[];
    for(const item of items){
     const b=this.behaviors.find(b=>b.id===item._id);
     b.system.difficulties=structuredClone(item["system.difficulties"]);
     b.flags[MODULE_ID].nativeMovementCost=structuredClone(item["flags."+MODULE_ID+".nativeMovementCost"]);
     b.name=item.name;updated.push(b);
    }
    return updated;
   },
   async deleteEmbeddedDocuments(kind,ids){
    assert.equal(kind,"RegionBehavior");changes.push({type:"behavior-delete"});
    const found=this.behaviors.filter(b=>ids.includes(b.id));
    this.behaviors=this.behaviors.filter(b=>!ids.includes(b.id));return found;
   }
   };
   scene.regions.set(region.id,region);return[region];
  }
 };
 globalThis.game={user:{isGM:true},settings:{get:()=>world}};
 globalThis.canvas={ready:true,scene,dimensions:{sceneX:0,sceneY:0}};
 globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:NativeModel}},
  Token:{movement:{actions:{walk:{label:"Walk"},fly:{label:"Fly"}}}}};
 return {scene,world,selected,changes};
}
class FoundryColor extends Number {toHTML(){return "#"+Number(this).toString(16).padStart(6,"0");}}
const input=(snapshot,changes={})=>({
 kind:snapshot.metadata.kind,roadId:snapshot.metadata.roadId,
 checkpointId:snapshot.metadata.checkpointIds[0],
 endCheckpointId:snapshot.metadata.kind==="corridor"?snapshot.metadata.checkpointIds[1]:null,
 widthCells:snapshot.metadata.widthCells,
 terrainName:snapshot.name,presetId:snapshot.presetId,
 movementCosts:{walk:1,fly:1},...changes
});
async function terrain(scene,typeId){
 const plan=planSceneGeneratedRegion(scene,{kind:"corridor",roadId:"r",
  checkpointId:"first",endCheckpointId:"last",widthCells:.5});
 return saveGeneratedNativeRegion(scene,plan,{presetId:typeId});
}
test("Edit Terrain renames and changes size, preserves ID, Levels, priorities and neutral Behavior",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 const before=captureGeneratedTerrainEdit(scene,"terrain1");
 const result=await saveEditedGeneratedTerrain(scene,"terrain1",
  input(before,{terrainName:"  Marsh track  ",widthCells:1}),before);
 const region=scene.regions.get("terrain1");
 assert.equal(result.updated,true);
 assert.equal(region.name,"Marsh track");
 assert.equal(region.flags[MODULE_ID].generatedRegion.widthCells,1);
 assert.equal(region.behaviors.length,0);
 assert.deepEqual(region.levels,{bottom:-10,top:60});
 assert.deepEqual(changes.map(item=>item.type),["region"]);
});
test("Edit Terrain can add and refresh only its own native cost Behavior",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 const original=captureGeneratedTerrainEdit(scene,"terrain1");
 await saveEditedGeneratedTerrain(scene,"terrain1",
  input(original,{movementCosts:{walk:1.5,fly:1}}),original);
 const native=scene.regions.get("terrain1").behaviors[0];
 assert.equal(native.system.difficulties.walk,1.5);
 const id=native.id;
 const next=captureGeneratedTerrainEdit(scene,"terrain1");
 await saveEditedGeneratedTerrain(scene,"terrain1",
  input(next,{movementCosts:{walk:2,fly:1}}),next);
 assert.equal(scene.regions.get("terrain1").behaviors[0].id,id);
 assert.equal(scene.regions.get("terrain1").behaviors[0].system.difficulties.walk,2);
 assert.deepEqual(changes.map(item=>item.type),["behavior-create","behavior-update"]);
});
test("stale state, manual shapes and manual Behavior changes block before writing",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 const snapshot=captureGeneratedTerrainEdit(scene,"terrain1");
 scene.regions.get("terrain1").name="Manually renamed";
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(snapshot,{terrainName:"new"}),snapshot),/changed since/);
 scene.regions.get("terrain1").name=snapshot.name;
 scene.regions.get("terrain1").shapes[0].points[0]+=3;
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(snapshot,{widthCells:1}),snapshot),/native shapes were manually edited/);
 assert.equal(changes.length,0);
});
test("non-GM editing fails closed without native changes",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 const before=captureGeneratedTerrainEdit(scene,"terrain1");
 globalThis.game.user.isGM=false;
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(before,{terrainName:"No"}),before),/Only a Scene-authorized GM/);
 assert.equal(changes.length,0);
});

test("every Edit Terrain Save applies selected Road type color, even after a manual native recolor",async()=>{
 const {scene,world,selected,changes}=setup();
 await terrain(scene,selected.id);
 scene.regions.get("terrain1").color=new FoundryColor(parseInt(selected.color.slice(1),16));
 const next=world.presets.find(p=>p.mode==="land"&&p.id!==selected.id);
 const region=scene.regions.get("terrain1");
 const initial=captureGeneratedTerrainEdit(scene,"terrain1");
 await saveEditedGeneratedTerrain(scene,"terrain1",
  input(initial,{presetId:next.id}),initial);
 assert.equal(region.color,next.color);
 assert.equal(region.getFlag(MODULE_ID,"travelPreset").presetId,next.id);
 region.color=new FoundryColor(0xbada55);
 const manual=captureGeneratedTerrainEdit(scene,"terrain1");
 const result=await saveEditedGeneratedTerrain(scene,"terrain1",
  input(manual,{presetId:selected.id}),manual);
 assert.equal(Object.hasOwn(result,"colorPreserved"),false);
 assert.equal(nativeRegionColorHex(region.color),selected.color.toUpperCase());
 assert.equal(region.getFlag(MODULE_ID,"travelPreset").presetId,selected.id);
 assert.equal(changes.length,2);
 const sameType=captureGeneratedTerrainEdit(scene,"terrain1");
 region.color=new FoundryColor(0xabcd12);
 // Capture the authorized external edit before the next Save.
 const changedColor=captureGeneratedTerrainEdit(scene,"terrain1");
 await saveEditedGeneratedTerrain(scene,"terrain1",
  input(changedColor,{presetId:selected.id}),changedColor);
 assert.equal(nativeRegionColorHex(region.color),selected.color.toUpperCase());
 assert.equal(changes.length,3);
});
test("manual or duplicated native cost Behaviors block all edits before any write",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 const before=captureGeneratedTerrainEdit(scene,"terrain1");
 await saveEditedGeneratedTerrain(scene,"terrain1",
  input(before,{movementCosts:{walk:2,fly:1}}),before);
 changes.length=0;
 const region=scene.regions.get("terrain1");
 const original=region.behaviors[0];
 original.system.difficulties.walk=3;
 const edited=captureGeneratedTerrainEdit(scene,"terrain1");
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(edited,{terrainName:"Unsafe"}),edited),/Atlas will not overwrite it/);
 assert.equal(changes.length,0);
 original.system.difficulties.walk=2;
 region.behaviors.push({...original,id:"manual-second",
  system:structuredClone(original.system),flags:structuredClone(original.flags)});
 const duplicated=captureGeneratedTerrainEdit(scene,"terrain1");
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(duplicated,{terrainName:"Unsafe"}),duplicated),/Atlas will not overwrite it/);
 assert.equal(changes.length,0);
});
test("a later native Behavior failure reports already committed Region fields",async()=>{
 const {scene,selected}=setup();
 await terrain(scene,selected.id);
 const before=captureGeneratedTerrainEdit(scene,"terrain1");
 const region=scene.regions.get("terrain1");
 region.createEmbeddedDocuments=async()=>{throw Error("Test native Behavior failure");};
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(before,{terrainName:"Saved name",movementCosts:{walk:2,fly:1}}),before),
  /native Region fields were already saved.*Test native Behavior failure/);
 assert.equal(region.name,"Saved name");
 assert.equal(region.behaviors.length,0);
});

test("native Behavior delete permission blocks before any Region update",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 const original=captureGeneratedTerrainEdit(scene,"terrain1");
 await saveEditedGeneratedTerrain(scene,"terrain1",
  input(original,{movementCosts:{walk:2,fly:1}}),original);
 scene.regions.get("terrain1").behaviors[0].canUserModify=
  (_user,permission)=>permission!=="delete";
 const before=captureGeneratedTerrainEdit(scene,"terrain1");
 changes.length=0;
 await assert.rejects(()=>saveEditedGeneratedTerrain(scene,"terrain1",
  input(before,{terrainName:"Should not save",movementCosts:{walk:1,fly:1}}),before),
  /cannot be deleted/);
 assert.equal(changes.length,0);
 assert.equal(scene.regions.get("terrain1").name,before.name);
});

test("Color-like native Region input is a stable read-only edit snapshot",async()=>{
 const {scene,selected,changes}=setup();
 await terrain(scene,selected.id);
 scene.regions.get("terrain1").color=new FoundryColor(parseInt(selected.color.slice(1),16));
 const before=captureGeneratedTerrainEdit(scene,"terrain1");
 assert.equal(before.color,selected.color.toUpperCase());
 const result=await saveEditedGeneratedTerrain(scene,"terrain1",input(before,{terrainName:"Color-safe"}),before);
 assert.equal(result.updated,true);
 assert.equal(scene.regions.get("terrain1").name,"Color-safe");
 assert.equal(changes.length,1);
});
