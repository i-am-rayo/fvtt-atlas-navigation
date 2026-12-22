import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const source=readFileSync(new URL("../scripts/main.js",import.meta.url),"utf8");
const body=source.slice(source.indexOf("async function previewAndSaveRegion("),
 source.indexOf("/** Native DialogV2 picker shared"));
test("B4a real Save controller keeps draft on native confirmation cancel and only writes after acceptance",async()=>{
 const calls=[],messages=[];
 let approved=false,blocked=false;
 const plan={name:"Plan",kind:"corridor",alternatives:true,generatedRegion:{schemaVersion:2}};
 const controller=runInNewContext(body+"\npreviewAndSaveRegion",{
  ensureIdle:()=>{if(blocked)throw Error("Road editor opened");},
  planSceneGeneratedRegion:()=>plan,readAtlas:()=>({}),terrainSceneMeasurementGrid:()=>({}),
  terrainListSummary:()=>["Coverage: Along road"],
  readPreset:()=>({id:"type",name:"Road type",color:"#ABCDEF",movementCosts:{walk:1}}),
  game:{settings:{}},
  document:{createElement:()=>({children:[],append(item){this.children.push(item);}})},
  foundry:{applications:{api:{DialogV2:{confirm:async options=>{
   messages.push(options.content.children.map(item=>item.textContent).join("\n"));
   return approved;
  }}}}},
  saveGeneratedNativeRegion:async(_scene,passed,opts)=>{calls.push({passed,opts});return {created:true};},
  ui:{notifications:{info(){}}}
 });
 const settings={terrainName:"Cross road",presetId:"type",movementCosts:{walk:1}};
 assert.equal(await controller({},settings),null);
 assert.equal(calls.length,0);
 assert.match(messages[0],/Alternate paths/);
 assert.match(messages[0],/Overlapping Terrain/);
 approved=true;
 assert.equal((await controller({},settings)).created,true);
 assert.equal(calls.length,1);
 assert.equal(calls[0].passed,plan);
 assert.equal(calls[0].opts.regionName,"Cross road");
 assert.equal(calls[0].opts.applyNativeCost,false);
 assert.equal(calls[0].opts.expectedColor,"#ABCDEF");
 blocked=true;
 await assert.rejects(()=>controller({},settings),/Road editor opened/);
 assert.equal(calls.length,1);
});
