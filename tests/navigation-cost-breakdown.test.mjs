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

test("base hour plus a 25% Road type cost equals 75 minutes",async()=>{
 const {stepBasePlusExtras,formatBasePlusExtras}=await import("../scripts/navigation-cost-breakdown.js");
 const step={distance:5,cost:6.25,costComponents:[
  {distance:5,multiplier:1.25,costSource:"road-type",costLabel:"Natural path"}]};
 const snapshot=stepBasePlusExtras(step,5);
 assert.equal(snapshot.baseMinutes,60);
 assert.equal(snapshot.totalMinutes,75);
 assert.equal(snapshot.parts[0].deltaMinutes,15);
 assert.equal(formatBasePlusExtras(snapshot,h=>Math.round(h*60)+"m"),
  "60m + 15m Natural path (×1.25)");
});
test("positive, negative and multiple effects sum exactly after minute rounding",async()=>{
 const {stepBasePlusExtras,formatBasePlusExtras}=await import("../scripts/navigation-cost-breakdown.js");
 const step={distance:15,cost:17.5,costComponents:[
  {distance:5,multiplier:1.5,costSource:"road-type",costLabel:"Natural path"},
  {distance:5,multiplier:0.5,costSource:"road-custom",costLabel:"custom cost on this Road"},
  {distance:5,multiplier:1.5,costSource:"terrain",costLabel:"Northern Bridge"}]};
 const effect=stepBasePlusExtras(step,10);
 assert.equal(effect.baseMinutes+effect.parts.reduce((a,p)=>a+p.deltaMinutes,0),
  effect.totalMinutes);
 const line=formatBasePlusExtras(effect,h=>Math.round(h*60)+"m");
 assert.match(line,/Natural path/);assert.match(line,/custom cost on this Road/);
 assert.match(line,/Northern Bridge/);assert.match(line,/ − /);assert.match(line,/ \+ /);
});
