import test from "node:test";
import assert from "node:assert/strict";
import {orderedTerrainRoadNodes,validateGeneratedTerrainV2,readGeneratedTerrainEvidence,
  terrainV2ShapeSignature,terrainV2Geometry,terrainSceneMeasurementGrid,terrainDisplaySizeFromCells,
  terrainCellsFromDisplaySize,sameTerrainV2Coverage,sameTerrainCoverage}
  from "../scripts/generated-region-v2-model.js";

function graph(){
 return {roads:[{id:"r",name:"North Road"},{id:"other",name:"Other"}],
  nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0},
    {id:"z",x:300,y:0}],
  segments:[{id:"s1",roadId:"r",from:"a",to:"b",via:[]},
    {id:"s2",roadId:"r",from:"b",to:"c",via:[]}],
  checkpoints:[{id:"gate",nodeId:"a",roadId:"r",name:"Gate"},
    {id:"shared",nodeId:"b",roadId:"other",name:"Shared Marker"},
    {id:"exit",nodeId:"c",roadId:"r",name:"Exit"}]};
}
const area=(overrides={})=>({
 schemaVersion:2,kind:"checkpoint",roadId:"r",checkpointIds:["gate"],
 nodeIds:["a"],pathSegmentIds:[],widthCells:.5,gridSize:100,
 shapeSignature:"0123abcd",areaShape:"circle",rotationDeg:0,
 gridRings:null,lengthEachWayCells:null,...overrides
});
const corridor=(overrides={})=>({
 schemaVersion:2,kind:"corridor",roadId:"r",checkpointIds:[],
 nodeIds:["a","c"],pathSegmentIds:["s1","s2"],widthCells:.5,
 gridSize:100,shapeSignature:"0123abcd",areaShape:null,rotationDeg:null,
 gridRings:null,lengthEachWayCells:null,...overrides
});
test("B1 ordered Road nodes are stable, open, name-attached and direction independent",()=>{
 const a=graph(),p=orderedTerrainRoadNodes(a,"r");
 assert.deepEqual(p.nodeIds,["a","b","c"]);
 assert.deepEqual(p.pathSegmentIds,["s1","s2"]);
 assert.deepEqual(p.nodes.map(n=>n.role),["Start of road","Point 1","End of road"]);
 assert.match(p.nodes[1].label,/Shared Marker/,"marker attached via node even if road hint differs");
 assert.equal(p.nodes[1].id,"b");
 const reversed=graph();reversed.segments.reverse();
 assert.deepEqual(orderedTerrainRoadNodes(reversed,"r").nodeIds,p.nodeIds);
});
test("B1 Road ordering refuses branches, loops, disconnected components and invalid bends",()=>{
 const branch=graph();branch.segments.push({id:"s3",roadId:"r",from:"b",to:"z",via:[]});
 assert.throws(()=>orderedTerrainRoadNodes(branch,"r"),/branches/);
 const loop=graph();loop.segments.push({id:"s3",roadId:"r",from:"c",to:"a",via:[]});
 assert.throws(()=>orderedTerrainRoadNodes(loop,"r"),/loop/);
 const disconnected=graph();disconnected.nodes.push({id:"zz",x:400,y:0});
 disconnected.segments.push({id:"s3",roadId:"r",from:"z",to:"zz",via:[]});
 assert.throws(()=>orderedTerrainRoadNodes(disconnected,"r"),/disconnected|loop/);
 const zero=graph();zero.segments[0].via=[{x:0,y:0}];
 assert.throws(()=>orderedTerrainRoadNodes(zero,"r"),/zero-length/);
});
test("B1 strict v2 validators require exact keys, valid shapes, stable nodes and path",()=>{
 const a=graph();
 assert.equal(validateGeneratedTerrainV2(area(),a).schemaVersion,2);
 assert.equal(validateGeneratedTerrainV2(corridor(),a).kind,"corridor");
 for(const invalid of [
   {...area(),future:1},area({schemaVersion:3}),area({nodeIds:["z"]}),
   area({checkpointIds:["missing"]}),area({widthCells:.3}),
   area({gridRings:1}),area({areaShape:"grid",gridRings:1,widthCells:.5}),
   area({areaShape:"linear",lengthEachWayCells:null}),
   corridor({pathSegmentIds:["s2","s1"]}),corridor({nodeIds:["a","a"]}),
   corridor({widthCells:Infinity}),corridor({shapeSignature:"bad"})])
   assert.throws(()=>validateGeneratedTerrainV2(invalid,a),/Terrain:/);
 assert.equal(validateGeneratedTerrainV2(area({areaShape:"grid",widthCells:null,gridRings:0}),a).areaShape,"grid");
 assert.equal(validateGeneratedTerrainV2(area({areaShape:"linear",lengthEachWayCells:1}),a).areaShape,"linear");
 const moved=graph();moved.checkpoints[0].nodeId="b";
 assert.throws(()=>validateGeneratedTerrainV2(area(),moved),/changed its node/);
});
test("B1 tolerant v1 reader resolves Map Marker nodes without mutating legacy flags",()=>{
 const a=graph(),v1=Object.freeze({schemaVersion:1,kind:"corridor",roadId:"r",
   checkpointIds:Object.freeze(["exit","gate"]),widthCells:.5,gridSize:100,
   shapeSignature:"1234abcd"});
 const evidence=readGeneratedTerrainEvidence(v1,a);
 assert.equal(evidence.invalid,false);
 assert.equal(evidence.stale,false);
 assert.deepEqual(evidence.nodeIds,["c","a"]);
 assert.deepEqual(evidence.pathSegmentIds,["s2","s1"]);
 assert.equal(v1.schemaVersion,1);
 assert.equal(readGeneratedTerrainEvidence(null,a),null);
 assert.equal(readGeneratedTerrainEvidence({...v1,unknown:true},a).invalid,true);
 const moved=graph();moved.checkpoints[0].nodeId="z";
 assert.equal(readGeneratedTerrainEvidence(v1,moved).invalid,true);
});
test("B1 circle, square and diamond are image-origin-relative native shapes",()=>{
 const a=graph(),options={origin:{x:10,y:20}};
 const circle=terrainV2Geometry(a,area(),options);
 assert.deepEqual(circle.points,[{x:10,y:20}]);
 assert.deepEqual([circle.shapes[0].x,circle.shapes[0].y,circle.shapes[0].radiusX],[10,20,50]);
 const square=terrainV2Geometry(a,area({areaShape:"square"}),options);
 assert.deepEqual([square.shapes[0].type,square.shapes[0].x,square.shapes[0].y,
   square.shapes[0].width,square.shapes[0].height],["rectangle",-40,-30,100,100]);
 const diamond=terrainV2Geometry(a,area({areaShape:"diamond"}),options);
 assert.deepEqual(diamond.shapes[0].points,[10,-30,60,20,10,70,-40,20]);
 assert.notEqual(circle.shapeSignature,square.shapeSignature);
 assert.notEqual(square.shapeSignature,diamond.shapeSignature);
});
test("B1 native grid offsets use grid adapter adjacency for square and hex rings",()=>{
 const a=graph(),shape=area({areaShape:"grid",widthCells:null,gridRings:1});
 const square={getOffset:()=>({i:0,j:0}),getAdjacentOffsets:({i,j})=>
   [{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1}]};
 const hex={getOffset:()=>({i:0,j:0}),getAdjacentOffsets:({i,j})=>
   [{i:i+1,j},{i:i-1,j},{i,j:j+1},{i,j:j-1},{i:i+1,j:j-1},{i:i-1,j:j+1}]};
 assert.equal(terrainV2Geometry(a,shape,{grid:square}).shapes[0].offsets.length,5);
 assert.equal(terrainV2Geometry(a,shape,{grid:hex}).shapes[0].offsets.length,7);
 assert.throws(()=>terrainV2Geometry(a,shape),/grid adapter/);
 assert.equal(terrainV2ShapeSignature([{type:"grid",offsets:[{i:1,j:0},{i:0,j:0}]}]),
   terrainV2ShapeSignature([{type:"grid",offsets:[{i:0,j:0},{i:1,j:0}]}]));
});
test("B1 corridor and linear geometry follow and clip a polyline by arclength",()=>{
 const a=graph();
 const road=terrainV2Geometry(a,corridor(),{origin:{x:10,y:5}});
 assert.deepEqual(road.points,[{x:10,y:5},{x:110,y:5},{x:210,y:5}]);
 assert.equal(road.shapes.filter(s=>s.type==="polygon").length,2);
 const linear=terrainV2Geometry(a,area({nodeIds:["b"],checkpointIds:["shared"],
   areaShape:"linear",widthCells:.25,lengthEachWayCells:.5}));
 assert.deepEqual(linear.points,[{x:50,y:0},{x:100,y:0},{x:150,y:0}]);
 assert.equal(linear.clipped,false);
 assert.equal(linear.shapes[0].points[1],25);
 const clipped=terrainV2Geometry(a,area({areaShape:"linear",lengthEachWayCells:1}));
 assert.equal(clipped.clipped,true);
 assert.deepEqual([clipped.points[0].x,clipped.points.at(-1).x],[0,100]);
});
test("B1 Atlas measuring units round-trip without changing Scene grid units",()=>{
 const grid={size:100,distance:5,units:"mi"};
 const settings={get:(ns,key)=>key==="measuringUnits"?"metric":null};
 const shown=terrainDisplaySizeFromCells(1,grid,settings,"dnd5e");
 assert.equal(shown.unit,"km");
 assert.ok(Math.abs(shown.value-8.04672)<1e-8);
 assert.equal(terrainCellsFromDisplaySize(shown.value,grid,settings,"dnd5e"),1);
 assert.throws(()=>terrainCellsFromDisplaySize(shown.value*.3,grid,settings,"dnd5e"),/quarter-cell/);
 assert.deepEqual(terrainDisplaySizeFromCells(.5,{distance:3,units:"fantasy"},settings),{value:1.5,unit:"fantasy"});
});
test("B1 only exact matching shape/size/node/path duplicates are rejected, overlaps allowed",()=>{
 const a=graph(),base=area();
 assert.equal(sameTerrainV2Coverage(base,area()),true);
 assert.equal(sameTerrainV2Coverage(base,area({widthCells:1})),false);
 assert.equal(sameTerrainV2Coverage(base,area({areaShape:"square"})),false);
 assert.equal(sameTerrainV2Coverage(base,area({nodeIds:["b"],checkpointIds:["shared"]})),false);
 assert.equal(sameTerrainV2Coverage(corridor(),corridor({nodeIds:["c","a"],
   pathSegmentIds:["s2","s1"]})),true);
 assert.equal(sameTerrainV2Coverage(corridor(),corridor({widthCells:1})),false);
 const legacy={schemaVersion:1,kind:"checkpoint",roadId:"r",checkpointIds:["gate"],
   widthCells:.5,gridSize:100,shapeSignature:"0123abcd"};
 assert.equal(sameTerrainCoverage(legacy,base,a),true);
 assert.equal(sameTerrainCoverage(legacy,area({areaShape:"square"}),a),false);
 assert.equal(sameTerrainCoverage(legacy,area({widthCells:1}),a),false);
});

test("Terrain honors an explicit Atlas preference, otherwise the native Scene units",()=>{
 const settings={get:(ns,key)=>ns==="fvtt-atlas-navigation"&&key==="measuringUnits"?
   "system":ns==="dnd5e"&&key==="metricLengthUnits"?false:null};
 const scene={grid:{size:100,units:"km"},dimensions:{distance:5,units:"km"}};
 const grid=terrainSceneMeasurementGrid(scene);
 assert.deepEqual(grid,{size:100,distance:5,units:"km"});
 assert.deepEqual(terrainDisplaySizeFromCells(.5,grid,settings,"dnd5e"),{value:2.5,unit:"km"});
 assert.equal(terrainCellsFromDisplaySize(2.5,grid,settings,"dnd5e"),.5);
 assert.equal(terrainSceneMeasurementGrid({grid:{size:100,distance:5,units:"km"},
   dimensions:{distance:10}}).distance,5);
 const imperial={get:(ns,key)=>key==="measuringUnits"?"imperial":null};
 const value=terrainDisplaySizeFromCells(1,grid,imperial,"dnd5e");
 assert.equal(value.unit,"mi");
 assert.equal(terrainCellsFromDisplaySize(value.value,grid,imperial,"dnd5e"),1);
});
test("missing Scene distance is invalid but reading does not mutate Scene",()=>{
 const scene={grid:{size:100,units:"km"},dimensions:{distance:0}};
 const before=structuredClone(scene);
 assert.deepEqual(terrainSceneMeasurementGrid(scene),{size:100,distance:null,units:"km"});
 assert.deepEqual(scene,before);
 assert.throws(()=>terrainDisplaySizeFromCells(.5,terrainSceneMeasurementGrid(scene)),/distance/);
});
