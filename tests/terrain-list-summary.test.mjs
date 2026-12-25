import test from "node:test";
import assert from "node:assert/strict";
import {terrainListSummary} from "../scripts/terrain-list-summary.js";

const atlas={roads:[{id:"r",name:"King's Road"}],
 nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0}],
 segments:[{id:"s1",roadId:"r",from:"a",to:"b",via:[]},
  {id:"s2",roadId:"r",from:"b",to:"c",via:[]}],
 checkpoints:[{id:"gate",nodeId:"a",roadId:"r",name:"South Gate"},
  {id:"market",nodeId:"b",roadId:"r",name:"Market"},
  {id:"port",nodeId:"c",roadId:"r",name:"Port"}]};
const grid={distance:5,size:100,units:"km"};
const settings={get:(_ns,key)=>key==="measuringUnits"?"metric":null};
const v1={schemaVersion:1,kind:"corridor",roadId:"r",
 checkpointIds:["gate","port"],widthCells:.5,gridSize:100,shapeSignature:"00000000"};
const v2={schemaVersion:2,kind:"corridor",roadId:"r",checkpointIds:[],
 nodeIds:["c","a"],pathSegmentIds:["s2","s1"],widthCells:.5,gridSize:100,
 shapeSignature:"00000000",areaShape:null,rotationDeg:null,gridRings:null,
 lengthEachWayCells:null};

test("Terrain list preserves legacy marker identity and displays Atlas units",()=>{
 const [coverage,anchors]=terrainListSummary(v1,atlas,grid,settings,"dnd5e");
 assert.match(coverage,/Along road/);
 assert.match(coverage,/Reach each side: 0.5 cells \(2.5 km\)/);
 assert.equal(anchors,"Map Markers: South Gate ↔ Port");
});
test("Terrain list shows stable ordered v2 node anchors and marker names",()=>{
 const [coverage,anchors]=terrainListSummary(v2,atlas,grid,settings,"dnd5e");
 assert.match(coverage,/Along road/);
 assert.match(anchors,/End of road — Port → Start of road — South Gate/);
 const gridArea={...v2,kind:"checkpoint",checkpointIds:[],nodeIds:["b"],
  pathSegmentIds:[],widthCells:null,areaShape:"grid",rotationDeg:0,gridRings:2};
 const [area,center]=terrainListSummary(gridArea,atlas,grid,settings,"dnd5e");
 assert.equal(area,"Coverage: Grid cells · Grid rings: 2");
 assert.match(center,/Center node: Point 1 — Market/);
});
test("missing legacy markers and stale v2 node order remain inspectable without writes",()=>{
 const inputs=structuredClone(atlas);
 const orphan={...v1,kind:"checkpoint",checkpointIds:["lost"]};
 assert.match(terrainListSummary(orphan,atlas,grid)[1],/Missing Map Marker lost/);
 assert.equal(terrainListSummary(orphan,atlas,grid,settings,"dnd5e",{confirmation:true})[1],"Center Map Marker: Missing Map Marker");
 const branch=structuredClone(atlas);branch.nodes.push({id:"d",x:100,y:100});
 branch.segments.push({id:"s3",roadId:"r",from:"b",to:"d",via:[]});
 assert.match(terrainListSummary(v2,branch,grid)[1],/Port → Start of road — South Gate/,
  "branch node labels stay inspectable without inventing one linear order");
 assert.deepEqual(atlas,inputs);
});


test("H28-4 owner Terrain row labels additional covered Roads",()=>{
 const a=structuredClone(atlas);
 a.roads.push({id:"other",name:"Eastern Route"});
 a.nodes.push({id:"d",x:300,y:0});
 a.segments.push({id:"cross",roadId:"other",from:"c",to:"d",via:[]});
 const flag={...v2,nodeIds:["a","d"],pathSegmentIds:["s1","s2","cross"]};
 assert.equal(terrainListSummary(flag,a,grid,settings).at(-1),"also covers: Eastern Route");
 assert.equal(terrainListSummary(v2,atlas,grid,settings).some(x=>x.includes("also covers")),false);
});
