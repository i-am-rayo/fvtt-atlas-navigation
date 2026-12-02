import test from "node:test";
import assert from "node:assert/strict";
import {measureTerritoryArea,readNativeTerritoryTriangles,formatTerritoryArea} from "../scripts/territory-native-area.js";
const scene={grid:{size:100,distance:5,units:"mi"}};
test("native clipped mesh measures disconnected triangles in squared Scene units",()=>{
 const region={triangulation:{vertices:[0,0,100,0,0,100,300,0,400,0,300,100],indices:[0,1,2,3,4,5]}};
 assert.deepEqual(measureTerritoryArea(region,scene),{area:25,unit:"mi"});
 assert.equal(formatTerritoryArea(measureTerritoryArea(region,scene)),"25 mi²");
 assert.equal(readNativeTerritoryTriangles(region,{maxTriangles:1}),null);
});
test("native mesh preserves a square hole",()=>{
 const vertices=[0,0,100,0,100,100,0,100,25,25,75,25,75,75,25,75];
 const indices=[0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
 assert.equal(measureTerritoryArea({triangulation:{vertices,indices}},scene).area,18.75);
});
test("missing, malformed or uncalibrated native geometry fails closed",()=>{
 assert.equal(measureTerritoryArea({},scene),null);
 assert.equal(measureTerritoryArea({triangulation:{vertices:[0,0,1,0,0,1],indices:[0,1,9]}},scene),null);
 assert.equal(measureTerritoryArea({triangulation:{vertices:[0,0,1,0,0,1],indices:[0,1,2]}},{grid:{size:0,distance:5,units:"mi"}}),null);
 assert.equal(formatTerritoryArea(null),"Area unavailable");
});

test("hex area uses native center spacing and fails closed without matching grid",()=>{
 const original=globalThis.canvas;
 const scene={id:"hex",grid:{type:2,size:100,distance:5,units:"mi"}};
 const region={triangulation:{vertices:[0,0,80,0,0,80],indices:[0,1,2]}};
 try{
  globalThis.canvas={scene:{id:"other"}};
  assert.equal(measureTerritoryArea(region,scene),null);
  globalThis.canvas={scene,grid:{isHexagonal:true,type:2,size:100,distance:5,
    getAdjacentOffsets:()=>Array.from({length:6},(_,i)=>({angle:i*Math.PI/3})),
    getCenterPoint:offset=>offset.angle===undefined?{x:0,y:0}:{x:80*Math.cos(offset.angle),y:80*Math.sin(offset.angle)}}};
  assert.equal(measureTerritoryArea(region,scene).area,12.5);
 }finally{globalThis.canvas=original;}
});
