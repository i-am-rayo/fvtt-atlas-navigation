import test from "node:test";
import assert from "node:assert/strict";
import {terrainDefaultName} from "../scripts/terrain-default-name.js";
const atlas={roads:[{id:"r",name:"Millstone Road"},{id:"s",name:"Forest Road"}],
 nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0}],
 segments:[{id:"ab",roadId:"r",from:"a",to:"b",via:[]},
  {id:"bc",roadId:"s",from:"b",to:"c",via:[]}],
 checkpoints:[{id:"gate",roadId:"r",nodeId:"a",name:"South Gate"}]};
test("H29 name remains blank until every selected Road node exists",()=>{
 const draft={roadId:"r",kind:"corridor",anchorMode:"node",
   v2Start:null,v2End:null};
 assert.equal(terrainDefaultName(atlas,draft,{nodeMode:true}),"");
 assert.equal(terrainDefaultName(atlas,{...draft,v2Start:"a"},{nodeMode:true}),"");
 assert.equal(terrainDefaultName(atlas,{...draft,v2Start:"a",v2End:"c"},{nodeMode:true}),
  "Millstone Road — South Gate → Forest Road · End of road");
 assert.equal(terrainDefaultName(atlas,{...draft,kind:"checkpoint",v2Center:"b"},
  {nodeMode:true}),"Millstone Road — End of road");
});
test("H29 marker and staged nodes use real names without Road node placeholders",()=>{
 const marker={roadId:"r",kind:"checkpoint",first:"gate"};
 assert.equal(terrainDefaultName(atlas,marker),"Millstone Road — South Gate");
 assert.equal(terrainDefaultName(atlas,{...marker,first:null}),"");
 const pending={roadId:"r",kind:"corridor",v2Start:"a",v2End:"pending",
   pendingNodes:[{field:"to",pendingId:"pending",roadId:"s"}]};
 const stage={...atlas,nodes:[...atlas.nodes,{id:"pending",x:150,y:0}]};
 assert.equal(terrainDefaultName(stage,pending,{nodeMode:true}),
   "Millstone Road — South Gate → New point on Forest Road");
 assert.equal(terrainDefaultName(atlas,pending,{nodeMode:true}),"");
});
