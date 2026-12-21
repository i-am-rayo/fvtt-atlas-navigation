import {resolveCheckpointAppearance,checkpointMarkerPosition} from "../scripts/checkpoint-appearance.js";
import test from "node:test";
import assert from "node:assert/strict";
import {terrainNodeOverlay,terrainNodePaint,terrainHoverNode,
  MAX_TERRAIN_OVERLAY_NODES,TERRAIN_NODE_SNAP_SCREEN_PX}
  from "../scripts/terrain-node-overlay.js";
function atlas(){
 return {roads:[{id:"selected",name:"Main Road"},{id:"side",name:"Side Road"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0},
    {id:"d",x:100,y:100}],
  segments:[{id:"s1",roadId:"selected",from:"a",to:"b",via:[]},
    {id:"s2",roadId:"selected",from:"b",to:"c",via:[]},
    {id:"s3",roadId:"side",from:"b",to:"d",via:[]}],
  checkpoints:[{id:"gate",nodeId:"b",roadId:"selected",name:"South Gate"}]};
}
test("H28 overlay selects full and dim graph nodes with Scene/Atlas measurements",()=>{
 const input=atlas(),before=structuredClone(input);
 const items=terrainNodeOverlay(input,"selected",{selectedIds:["b"],show:true,
   origin:{x:15,y:25},grid:{size:100,distance:10,units:"km"},
   settings:{get:(ns,key)=>key==="measuringUnits"?"system":null}});
 assert.equal(items.length,4);
 assert.equal(items.filter(n=>n.primary).length,3);
 assert.equal(items.filter(n=>!n.primary).length,1);
 const chosen=items.find(n=>n.id==="b");
 assert.equal(chosen.chosen,true);assert.deepEqual([chosen.x,chosen.y],[115,25]);
 assert.match(chosen.label,/10 km from start/);
 assert.deepEqual(chosen.markerNames,["South Gate"]);
 assert.match(items.find(n=>n.id==="d").label,/Side Road/);
 assert.deepEqual(input,before);
 assert.deepEqual(terrainNodeOverlay(input,"selected",{show:false}),[]);
});
test("H28 overlay styles stay screen-fixed across two zoom levels",()=>{
 const primary={primary:true,chosen:false},other={primary:false,chosen:false};
 assert.deepEqual(terrainNodePaint(primary,1),
   {color:0xf0bf6c,alpha:.96,radius:6});
 assert.deepEqual(terrainNodePaint(other,2),
   {color:0x87a1bb,alpha:.35,radius:2});
 assert.equal(terrainNodePaint({primary:true,chosen:true},2).radius,4.5);
 assert.equal(TERRAIN_NODE_SNAP_SCREEN_PX,14);
 const nodes=[{id:"a",x:10,y:10,primary:true}];
 assert.equal(terrainHoverNode(nodes,{x:22,y:10},1)?.id,"a");
 assert.equal(terrainHoverNode(nodes,{x:22,y:10},2),null);
 assert.equal(terrainHoverNode(nodes,{x:16,y:10},2)?.id,"a");
});
test("H30 node picker draws the Road editor's bend handles",()=>{
 const data=atlas();data.segments[0].via=[{x:50,y:25}];
 const items=terrainNodeOverlay(data,"selected",{show:true,origin:{x:10,y:20}});
 const bend=items.find(item=>item.kind==="bend");
 assert.ok(bend);
 assert.deepEqual([bend.x,bend.y],[60,45]);
 assert.equal(bend.primary,true);
 assert.equal(terrainNodePaint({...bend,hovered:true},2).radius,3);
});
test("H30 Map Marker-only overlay includes independent saved marker nodes",()=>{
 const data=atlas();
 data.nodes.push({id:"orphan",x:400,y:300});
 data.checkpoints.push({id:"orphan-marker",nodeId:"orphan",roadId:null,name:"Orchard"});
 const markers=terrainNodeOverlay(data,"selected",{markersOnly:true,show:true});
 assert.deepEqual(new Set(markers.map(marker=>marker.id)),new Set(["b","orphan"]));
 assert.equal(markers.some(marker=>marker.kind==="bend"),false);
 assert.ok(markers.find(marker=>marker.id==="orphan").markerNames.includes("Orchard"));
});
test("H28 node cap and selected priority are deterministic",()=>{
 const data=atlas();
 for(let i=0;i<400;i++){
   const id="x"+i;data.nodes.push({id,x:500+i,y:0});
   data.segments.push({id:"link"+i,roadId:"side",from:i?"x"+(i-1):"d",to:id,via:[]});
 }
 const items=terrainNodeOverlay(data,"selected",{show:true});
 assert.equal(items.length,MAX_TERRAIN_OVERLAY_NODES);
 assert.ok(items.some(n=>n.id==="a"));
 assert.ok(items.some(n=>n.id==="c"));
});

test("H32 highlighted marker overlay labels anchor at the actual visible glyph",()=>{
 const data=atlas();
 data.checkpoints[0].appearance={type:"fa",icon:"location-dot",image:"",
  size:24,color:"#9c7bf0",borderColor:"#000000",borderEnabled:true,
  labelMode:"off",showRoadName:false,textColor:"#ffffff",labelFontSize:16};
 const node=data.nodes.find(item=>item.id===data.checkpoints[0].nodeId);
 const view=terrainNodeOverlay(data,"selected",{markersOnly:true,zoom:2});
 const chosen=view.find(item=>item.id===node.id);
 const visual=checkpointMarkerPosition(node,
   resolveCheckpointAppearance(data.checkpoints[0].appearance),2);
 assert.deepEqual({x:chosen.x,y:chosen.y},visual);
 assert.ok(chosen.markerNames.includes(data.checkpoints[0].name));
});
