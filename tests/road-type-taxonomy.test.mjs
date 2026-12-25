import test from "node:test";
import assert from "node:assert/strict";
import {defaultTravelPresets} from "../scripts/travel-preset-model.js";
import {roadTypeGroups,roadTypeGroup,sortedRoadTypes,roadTypeForCondition}
 from "../scripts/road-type-taxonomy.js";
test("Land Environment is alphabetical, with five rank-ordered tiers",()=>{
 const catalog=defaultTravelPresets().presets;
 assert.deepEqual(roadTypeGroups(catalog,"land"),["Desert","Forest","Ice","Mountain","Plains","Swamp"]);
 assert.deepEqual(sortedRoadTypes(catalog,"land","Plains").map(p=>p.variant),
  ["Open terrain","Natural path","Trail","Road","Paved road"]);
 assert.equal(roadTypeForCondition(catalog,"water","Rough").id,"water-rough");
 assert.equal(roadTypeForCondition(catalog,"air","Calm").id,"air-calm");
});
test("Custom types without classification remain under Other",()=>{
 const custom={id:"custom-unclassified",mode:"land",name:"Unclassified Road",movementCostMultiplier:1,
   movementCosts:null,color:"#334455"};
 const mixed=[...defaultTravelPresets().presets,custom];
 assert.equal(roadTypeGroup(mixed.at(-1)),"Other");
 assert.equal(roadTypeGroups(mixed,"land").at(-1),"Other");
 assert.equal(sortedRoadTypes(mixed,"land","Other")[0].name,"Unclassified Road");
});
