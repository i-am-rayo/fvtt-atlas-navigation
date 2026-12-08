import test from "node:test";
import assert from "node:assert/strict";
import {stepCostBreakdown,formatStepCostEffect,publicCostBreakdown,
 validPublicCostBreakdown} from "../scripts/navigation-cost-breakdown.js";
test("Road type, custom Road and native Terrain effects sum exactly to the displayed step delta",()=>{
 const step={distance:10,cost:15.5,costComponents:[
  {distance:3,multiplier:1.5,costSource:"road-type",costLabel:"Natural path",movementAction:"walk"},
  {distance:2,multiplier:.5,costSource:"road-custom",costLabel:"custom cost on this Road",movementAction:"walk"},
  {distance:5,multiplier:2,costSource:"terrain",costLabel:"Northern Bridge"}
 ]};
 const result=stepCostBreakdown(step,5);
 assert.equal(result.deltaMinutes,66);
 assert.equal(result.parts.reduce((sum,p)=>sum+p.deltaMinutes,0),66);
 assert.ok(result.parts.some(p=>formatStepCostEffect(p,h=>Math.round(h*60)+"m").includes("Natural path")));
 assert.ok(result.parts.some(p=>formatStepCostEffect(p,h=>Math.round(h*60)+"m").startsWith("−")));
 assert.ok(result.parts.some(p=>formatStepCostEffect(p,h=>Math.round(h*60)+"m").includes("Terrain: Northern Bridge")));
 const redacted=publicCostBreakdown(result.parts);
 assert.ok(validPublicCostBreakdown(redacted));
 assert.ok(!JSON.stringify(redacted).includes("Northern Bridge"));
 assert.ok(!JSON.stringify(redacted).includes("Natural path"));
});
test("neutral or unsupported source cannot fabricate time effects",()=>{
 assert.deepEqual(stepCostBreakdown({distance:10,cost:10,costComponents:[]},5),
  {deltaMinutes:0,parts:[]});
 assert.deepEqual(stepCostBreakdown({distance:10,cost:20,costComponents:[]},5),
  {deltaMinutes:0,parts:[]});
 assert.deepEqual(stepCostBreakdown({distance:10,cost:20,costComponents:[
  {distance:10,multiplier:2}]},5,{terrainAware:false}),{deltaMinutes:0,parts:[]});
});
