import test from "node:test";
import assert from "node:assert/strict";
import {defaultTerritoryPresets,validateTerritoryAppearance,validateTerritoryPresets,territoryLabelText} from "../scripts/territory-appearance-model.js";
test("all six geographic defaults have independent font and icon sizes",()=>{
 const p=defaultTerritoryPresets();
 assert.equal(p.presets.city.fontSize,24);
 assert.equal(p.presets.city.iconSize,32);
 assert.equal(p.presets.settlement.fontSize,14);
 assert.equal(p.presets.continent.iconSize,48);
 assert.deepEqual(validateTerritoryPresets(p),p);
});
test("reject invalid sizes, fields and versions",()=>{
 const a=defaultTerritoryPresets().presets.city;
 for(const patch of [{fontSize:0},{iconSize:65},{schemaVersion:2},{components:["secret"]},{components:["name","name"]}])
   assert.throws(()=>validateTerritoryAppearance({...a,...patch}));
});
test("label uses selected components and marker name fallback, without empty separators",()=>{
 const a={...defaultTerritoryPresets().presets.city,components:["name","kind","parent","area"]};
 assert.equal(territoryLabelText(a,{name:"Marker",kind:"City",parent:"",area:"12 mi²"}),"Marker · City · 12 mi²");
 assert.equal(territoryLabelText({...a,components:["icon"]},{name:"Marker"}),"Marker");
});

import {playerTerritoryLabel} from "../scripts/territory-appearance-model.js";
test("player appearance cannot infer private parent, full area or marker name",()=>{
 const a={...defaultTerritoryPresets().presets.city,components:["name","icon","kind","parent","journal","area"]};
 assert.deepEqual(playerTerritoryLabel(a,{publicName:"Public alias",kind:"City",parent:"Secret",area:"100 mi²",name:"Secret marker"}),{text:"Public alias · City",icon:false,journal:false});
 assert.deepEqual(playerTerritoryLabel(a,{publicName:null,kind:"City",markerAuthorized:true}),{text:"",icon:false,journal:false});
 assert.deepEqual(playerTerritoryLabel(a,{publicName:"Public alias",markerAuthorized:true}),{text:"Public alias",icon:true,journal:true});
});

test("explicitly approved details are filtered by appearance and never substitute for publication",()=>{
 const a={...defaultTerritoryPresets().presets.city,components:["name","parent","area"]};
 const approvedDetails={parent:"Published kingdom",area:"12 mi²"};
 assert.equal(playerTerritoryLabel(a,{publicName:"City",approvedDetails}).text,"City · Published kingdom · 12 mi²");
 assert.equal(playerTerritoryLabel(a,{approvedDetails}).text,"");
 assert.equal(playerTerritoryLabel({...a,components:["name"]},{publicName:"City",approvedDetails}).text,"City");
});


test("legacy Territory appearances normalize new color, outline and display controls in memory",()=>{
 const legacy={schemaVersion:1,fontSize:24,iconSize:32,components:["name","journal"]};
 const normalized=validateTerritoryAppearance(legacy);
 assert.equal(normalized.regionColor,null);
 assert.equal(normalized.regionBorderEnabled,true);
 assert.equal(normalized.regionBorderColor,"#0e1524");
 assert.equal(normalized.nameColor,null);
 assert.equal(normalized.nameBorderEnabled,true);
 assert.equal(normalized.nameBorderColor,"#121827");
 assert.equal(normalized.labelMode,"always");
 assert.deepEqual(legacy,{schemaVersion:1,fontSize:24,iconSize:32,components:["name","journal"]});
});
test("Territory appearance accepts explicit colors, independent outlines and Off/Hover/Always",()=>{
 const base=defaultTerritoryPresets().presets.city;
 const styled={...base,regionColor:"#123456",regionBorderEnabled:false,
  regionBorderColor:"#abcdef",nameColor:"#fedcba",nameBorderEnabled:true,
  nameBorderColor:"#654321",labelMode:"hover"};
 assert.deepEqual(validateTerritoryAppearance(styled),styled);
 for(const patch of [{regionColor:"red"},{regionBorderColor:"#abc"},
   {nameColor:"#12345g"},{nameBorderEnabled:1},{labelMode:"sometimes"}])
   assert.throws(()=>validateTerritoryAppearance({...base,...patch}));
});
