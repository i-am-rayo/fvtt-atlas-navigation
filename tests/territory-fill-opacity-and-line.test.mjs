import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultTerritoryPresets,validateTerritoryAppearance,validateTerritoryPresets,
  territoryLineStyle,TERRITORY_MAX_FILL_OPACITY
} from "../scripts/territory-appearance-model.js";
import {
  DEFAULT_TERRITORY_FILL_OPACITY,effectiveTerritoryFillOpacity,playerOpacityScale
} from "../scripts/territory-fill-opacity.js";
import {dashSegments,linePatternMetrics} from "../scripts/territory-line-pattern.js";

const base=()=>structuredClone(defaultTerritoryPresets().presets.continent);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test("existing Territory appearance and presets are unchanged: new fields are sparse",()=>{
  const stored=base();
  assert.deepEqual(validateTerritoryAppearance(stored),stored);
  const presets=defaultTerritoryPresets();
  assert.deepEqual(validateTerritoryPresets(presets),presets);
  const style=territoryLineStyle(validateTerritoryAppearance(stored));
  assert.deepEqual(style,{enabled:true,color:null,pattern:"solid"});
});

test("a Territory can carry its own fill opacity up to the 50% cap",()=>{
  assert.equal(TERRITORY_MAX_FILL_OPACITY,.5);
  assert.equal(validateTerritoryAppearance({...base(),fillOpacity:.3}).fillOpacity,.3);
  assert.equal(validateTerritoryAppearance({...base(),fillOpacity:0}).fillOpacity,0);
  assert.equal("fillOpacity" in validateTerritoryAppearance({...base(),fillOpacity:null}),false);
  for(const bad of [.51,-.1,"0.2",Number.NaN])
    assert.throws(()=>validateTerritoryAppearance({...base(),fillOpacity:bad}),/opacity|border/i,String(bad));
});

test("the player's Layers slider scales the GM opacity down, never up",()=>{
  // GM: one Territory at 40%, another at 20%; player Layers at 25% => 10% and 5%.
  close(effectiveTerritoryFillOpacity({fillOpacity:.4},{tierDefault:.12,playerScale:.25}),.1);
  close(effectiveTerritoryFillOpacity({fillOpacity:.2},{tierDefault:.12,playerScale:.25}),.05);
  close(effectiveTerritoryFillOpacity({fillOpacity:.4},{tierDefault:.12,playerScale:1}),.4);
  close(effectiveTerritoryFillOpacity({fillOpacity:.4},{tierDefault:.12,playerScale:5}),.4);
  close(effectiveTerritoryFillOpacity({fillOpacity:.4},{tierDefault:.12,playerScale:0}),0);
  assert.equal(playerOpacityScale(undefined),1);
  assert.equal(playerOpacityScale("x"),1);
  assert.equal(playerOpacityScale(-1),0);
});

test("a Territory without its own opacity uses the supplied preset or built-in default",()=>{
  assert.deepEqual(DEFAULT_TERRITORY_FILL_OPACITY,{continent:.22,other:.12});
  close(effectiveTerritoryFillOpacity(null,{tierDefault:DEFAULT_TERRITORY_FILL_OPACITY.continent}),.22);
  close(effectiveTerritoryFillOpacity({},{tierDefault:.3,playerScale:.5}),.15);
  close(effectiveTerritoryFillOpacity({fillOpacity:0},{tierDefault:.3}),0,"zero is a real value, not missing");
  close(effectiveTerritoryFillOpacity(null,{}),0);
});

test("presets carry fill opacity and border line style",()=>{
  const presets=defaultTerritoryPresets();
  presets.presets.city={...presets.presets.city,fillOpacity:.2,linePattern:"dashed",lineColor:"#aa3322"};
  const checked=validateTerritoryPresets(presets);
  assert.equal(checked.presets.city.fillOpacity,.2);
  assert.equal(checked.presets.city.linePattern,"dashed");
  assert.equal(checked.presets.city.lineColor,"#aa3322");
  assert.equal("fillOpacity" in checked.presets.town,false);
});

test("border line can be switched off, recolored and patterned independently of the outline",()=>{
  const off=validateTerritoryAppearance({...base(),lineEnabled:false});
  assert.equal(off.lineEnabled,false);
  assert.equal(territoryLineStyle(off).enabled,false);
  assert.equal(off.regionBorderEnabled,true,"the outline setting is separate");
  const dotted=validateTerritoryAppearance({...base(),linePattern:"dotted",lineColor:"#112233"});
  assert.deepEqual(territoryLineStyle(dotted),{enabled:true,color:"#112233",pattern:"dotted"});
  assert.equal("linePattern" in validateTerritoryAppearance({...base(),linePattern:"solid"}),false);
  for(const bad of [{linePattern:"wavy"},{lineColor:"red"},{lineEnabled:"yes"}])
    assert.throws(()=>validateTerritoryAppearance({...base(),...bad}),/border line|opacity/i);
});

test("dashed and dotted lines are drawn as bounded segments along a closed outline",()=>{
  const square=[0,0,100,0,100,100,0,100];
  assert.equal(linePatternMetrics("solid",4),null);
  const {dash}=linePatternMetrics("dashed",4);
  assert.equal(dash,16);
  const segments=dashSegments(square,{dash:10,gap:10});
  assert.equal(segments.length,20);
  for(const [x1,y1,x2,y2] of segments)assert.ok(Math.abs(Math.hypot(x2-x1,y2-y1)-10)<1e-6);
  const dots=dashSegments(square,{...linePatternMetrics("dotted",4)});
  assert.ok(dots.length>40);
  assert.equal(dashSegments(square,{dash:1,gap:1,maxSegments:10}),null,"over budget falls back to solid");
  assert.equal(dashSegments([0,0,1,1],{dash:1,gap:1}),null);
  assert.equal(dashSegments(square,{dash:0,gap:1}),null);
});
