import test from "node:test";
import assert from "node:assert/strict";
import {defaultTerritoryPresets,validateTerritoryAppearance,validateTerritoryPresets,
  territoryIconSource,territoryIconAppearance,playerTerritoryLabel} from "../scripts/territory-appearance-model.js";

test("legacy icon behavior and explicit Territory source normalization",()=>{
  const base=defaultTerritoryPresets().presets.city;
  const {iconSource,...legacy}=base;
  assert.equal(territoryIconSource(legacy),"inherit");
  assert.equal(territoryIconSource({...legacy,components:["name"]}),"off");
  assert.equal(territoryIconAppearance(legacy,null),null);
  assert.equal(territoryIconAppearance(legacy,{}).size,base.iconSize);
  const off=validateTerritoryAppearance({...base,iconSource:"off",iconId:"location-dot",iconPlayerVisible:true});
  assert.equal(off.components.includes("icon"),false);
  assert.equal(off.iconId,undefined);
  assert.equal(off.iconPlayerVisible,undefined);
  assert.equal(territoryIconAppearance(off,{}),null);
  assert.throws(()=>validateTerritoryAppearance({...base,iconSource:"fa"}));
  assert.throws(()=>validateTerritoryAppearance({...base,iconSource:"foundry",iconPath:"../icon.svg"}));
});

test("custom icons require explicit opt-in and presets never propagate publication",()=>{
  const presets=defaultTerritoryPresets(),base=presets.presets.city;
  const fa=validateTerritoryAppearance({...base,components:["name"],iconSource:"fa",iconId:"location-dot",iconSize:38});
  assert.equal(fa.components.includes("icon"),true);
  assert.equal(territoryIconAppearance(fa,null).size,38);
  assert.equal(territoryIconAppearance(fa,null,{player:true}).icon,"location-dot");
  const image=validateTerritoryAppearance({...fa,iconSource:"foundry",iconPath:"icons/svg/mystery-man.svg",iconPlayerVisible:true});
  assert.equal(image.iconId,undefined);
  assert.equal(territoryIconAppearance(image,null,{player:true}).image,image.iconPath);
  assert.equal(playerTerritoryLabel(image,{}).icon,false);
  assert.equal(playerTerritoryLabel(image,{publicName:"Public"}).icon,true);
  assert.equal(playerTerritoryLabel(base,{publicName:"Public",markerAuthorized:false}).icon,false);
  presets.presets.city=image;
  assert.equal(validateTerritoryPresets(presets).presets.city.iconPlayerVisible,undefined);
});
