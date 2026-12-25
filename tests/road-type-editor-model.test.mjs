import test from "node:test";
import assert from "node:assert/strict";
import {defaultTravelPresets,removeTravelPreset} from "../scripts/travel-preset-model.js";
import {roadTypeEnvironmentOptions,roadTypeVariantOptions,canonicalRoadTypeValue,
  roadTypeDisplayName,roadTypeDuplicate,prepareRoadTypeSave,
  ROAD_TYPE_BEGINNING} from "../scripts/road-type-editor-model.js";

const catalog=()=>defaultTravelPresets();
const base=(mode,variant,environment,id,color="#2468AC",costs={walk:1})=>({
  id,mode,environment,variant,color,movementCosts:costs
});

test("Road type Environment options are catalog-derived, distinct A-Z, with Water/Air defaults",()=>{
 const current=catalog();
 assert.deepEqual(roadTypeEnvironmentOptions(current,"land"),
   ["Desert","Forest","Ice","Mountain","Plains","Swamp"]);
 assert.deepEqual(roadTypeEnvironmentOptions(current,"water"),["Water"]);
 assert.deepEqual(roadTypeEnvironmentOptions(current,"air"),["Air"]);
 assert.deepEqual(roadTypeVariantOptions(current,"water"),["Calm","Turbulent","Rough"]);
 assert.deepEqual(roadTypeVariantOptions(current,"land"),
   ["Open terrain","Natural path","Trail","Road","Paved road"]);
 assert.equal(canonicalRoadTypeValue(["Desert","Plains"]," desert "),"Desert");
 assert.equal(roadTypeDisplayName(" Open terrain "," Desert "),"Open terrain - Desert");
 assert.equal(roadTypeDisplayName("Calm","Water"),"Calm - Water");
 assert.equal(roadTypeDisplayName("Calm","Ocean"),"Calm - Ocean");
});

test("case-insensitive combination duplicates fail before World Save",()=>{
 const current=catalog();
 assert.equal(roadTypeDuplicate(current,{mode:"land",environment:" desert ",
   variant:" OPEN TERRAIN "}),true);
 assert.throws(()=>prepareRoadTypeSave(current,base("land","open terrain",
   "desert","new-duplicate")) ,/already exists/i);
 const original=current.presets.find(p=>p.id==="land-desert-open-terrain");
 assert.doesNotThrow(()=>prepareRoadTypeSave(current,base("land","Open terrain",
   "Desert",original.id)));
});

test("Custom Environment is reused case-insensitively and removed with its last Road type",()=>{
 let current=catalog();
 const result=prepareRoadTypeSave(current,base("water","Calm","Ocean",
   "custom-ocean-calm"));
 current=result.catalog;
 assert.equal(current.presets.find(p=>p.id==="custom-ocean-calm").name,"Calm - Ocean");
 assert.deepEqual(roadTypeEnvironmentOptions(current,"water"),["Ocean","Water"]);
 assert.throws(()=>prepareRoadTypeSave(current,base("water","Calm","ocean",
   "custom-dup-calm")),/already exists/i);
 current=removeTravelPreset(current,"custom-ocean-calm");
 assert.deepEqual(roadTypeEnvironmentOptions(current,"water"),["Water"]);
 assert.equal(current.presets.every(p=>p.id!=="custom-ocean-calm"),true);
});

test("Custom variant Place after inserts across a category and preserves other stored names",()=>{
 const original=catalog();
 const names=new Map(original.presets.map(p=>[p.id,p.name]));
 const result=prepareRoadTypeSave(original,{
   ...base("land","Cart track","Desert","custom-cart-track"),
   placeAfter:"Natural path"
 });
 const variants=roadTypeVariantOptions(result.catalog,"land");
 assert.deepEqual(variants,["Open terrain","Natural path","Cart track",
   "Trail","Road","Paved road"]);
 assert.equal(result.preset.rank,2);
 for(const road of result.catalog.presets){
   if(road.mode==="land"&&road.variant==="Trail")assert.equal(road.rank,3);
   if(names.has(road.id))assert.equal(road.name,names.get(road.id),
     "a rank edit must not rewrite another type's historical name");
 }
 const before=prepareRoadTypeSave(original,{
   ...base("air","Whisper","Air","custom-whisper"),
   placeAfter:ROAD_TYPE_BEGINNING
 });
 assert.equal(before.preset.rank,0);
 assert.equal(roadTypeVariantOptions(before.catalog,"air")[0],"Whisper");
 assert.equal(original.presets.some(p=>p.id==="custom-cart-track"),false,
   "model preview cannot mutate input or persist");
});

test("saving an existing type rewrites its name only after Save, fixes multiplier at 1 and preserves unselected costs",()=>{
 const original=catalog(),first=original.presets.find(p=>p.id==="land-desert-open-terrain");
 assert.match(first.name,/Desert — Open terrain/);
 const result=prepareRoadTypeSave(original,{
   ...base("land","open terrain","desert",first.id,first.color,{walk:2,burrow:1.5}),
   placeAfter:null
 });
 assert.equal(first.name,"Desert — Open terrain","reading does not rename");
 assert.equal(result.preset.name,"Open terrain - Desert");
 assert.equal(result.preset.movementCostMultiplier,1);
 assert.deepEqual(result.preset.movementCosts,{walk:2,burrow:1.5});
 assert.equal(Object.hasOwn(result.preset.movementCosts,"fly"),false,
   "unchecked Override is absent, not a forced Native multiplier");
 assert.deepEqual(original.presets.find(p=>p.id===first.id),first);
});

test("old descriptive multiplier-only v4 types remain readable until explicit editor Save",async()=>{
 const original=catalog(),type=original.presets.find(p=>p.mode==="land");
 const withLegacy={...original,presets:original.presets.map(p=>p.id===type.id?
   {...p,movementCosts:null,movementCostMultiplier:1.25}:p)};
 const {validateTravelPresets}=await import("../scripts/travel-preset-model.js");
 assert.equal(validateTravelPresets(withLegacy).presets.find(p=>p.id===type.id).movementCosts,null);
});
