import test from "node:test";
import assert from "node:assert/strict";
import {runTerrainRoadReview} from "../scripts/terrain-road-review-workflow.js";
const changes=[
 {regionId:"v1",name:"Brook Crossing",kind:"update",schemaVersion:1},
 {regionId:"edited",name:"Hand-Edited Terrain",kind:"update",schemaVersion:1},
 {regionId:"v2",name:"Future v2 Terrain",kind:"update",schemaVersion:2}
];
test("H31 destructive Terrain confirmation is before Road write; Cancel is false",async()=>{
 const calls=[];
 const make=approved=>runTerrainRoadReview({phase:"before",changes,scene:{},next:{}},{
  confirm:async(phase,items)=>{calls.push([phase,items.length]);return approved;},
  regenerate:()=>{throw Error("no regeneration before Road save");},
  readRevision:()=>0,notify:()=>{throw Error("no notification before write");}
 });
 assert.equal(await make(false),false);
 assert.equal(await make(true),true);
 assert.deepEqual(calls,[["before",3],["before",3]]);
});
test("H31 Leave Terrain never regenerates and reports each attached name once",async()=>{
 let calls=0,summary=null;
 const result=await runTerrainRoadReview({phase:"after",changes,scene:{},next:{revision:5}},{
  confirm:async(phase)=>{assert.equal(phase,"after");return false;},
  regenerate:async()=>{calls++;},readRevision:()=>5,
  notify:message=>{assert.equal(summary,null);summary=message;}
 });
 assert.equal(calls,0);
 assert.deepEqual(result.left,changes.map(item=>item.name));
 assert.deepEqual(summary.left,result.left);
});
test("H31 Update Terrain skips hand edits/v2, commits only supported native v1",async()=>{
 let calls=0,summary=null;
 const result=await runTerrainRoadReview({
  phase:"after",changes,scene:{},next:{revision:5}
 },{
  confirm:async()=>true,readRevision:()=>5,
  regenerate:async(_scene,impact)=>{
   calls++;
   if(impact.regionId==="edited")throw Error("native Terrain shapes were hand edited");
   assert.equal(impact.regionId,"v1");
  },
  notify:value=>{assert.equal(summary,null);summary=value;}
 });
 assert.equal(calls,2,"v2 never reaches regenerate");
 assert.deepEqual(result.updated,["Brook Crossing"]);
 assert.match(result.skipped.join("|"),/Hand-Edited Terrain.*hand edited/);
 assert.match(result.skipped.join("|"),/Future v2 Terrain.*locked until B4/);
 assert.deepEqual(summary,result);
});
test("H31 revision changes skip native Terrain regeneration instead of replaying",async()=>{
 let calls=0;
 const result=await runTerrainRoadReview({phase:"after",changes:changes.slice(0,1),
  scene:{},next:{revision:5}},{
   confirm:async()=>true,readRevision:()=>6,
   regenerate:async()=>{calls++;},notify:()=>{}
 });
 assert.equal(calls,0);
 assert.match(result.skipped[0],/Road revision changed/);
});
