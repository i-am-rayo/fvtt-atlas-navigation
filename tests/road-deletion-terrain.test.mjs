import test from "node:test";
import assert from "node:assert/strict";
import {roadDeletionTerrainGroups,sameRoadDeletionTerrainGroups,deleteConfirmedRoadTerrain}
  from "../scripts/road-deletion-terrain.js";
import {saveRemovedRoad,setTerrainRoadReviewHandler} from "../scripts/road-storage.js";
import {listGeneratedRegions} from "../scripts/region-native-read.js";
import {shapeSignature} from "../scripts/generated-region-model.js";
import {terrainV2ShapeSignature} from "../scripts/generated-region-v2-model.js";

function fixture(){
  let atlas={schemaVersion:4,coordinateSpace:"image",revision:4,enabled:true,calibration:null,
    roads:[{id:"r",name:"Road"},{id:"other",name:"Other Road"}],
    nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0},{id:"c",x:200,y:0},{id:"d",x:300,y:0}],
    segments:[{id:"s1",roadId:"r",from:"a",to:"b",via:[],bidirectional:true},
      {id:"s2",roadId:"r",from:"b",to:"c",via:[],bidirectional:true},
      {id:"cross",roadId:"other",from:"c",to:"d",via:[],bidirectional:true}],
    checkpoints:[{id:"gate",roadId:"r",nodeId:"a",name:"Gate",elevationMeters:0}]};
  const shapes=[{type:"ellipse",x:0,y:0,radiusX:50,radiusY:50,rotation:0}];
  const owned={schemaVersion:1,kind:"checkpoint",roadId:"r",checkpointIds:["gate"],
    widthCells:.5,gridSize:100,shapeSignature:shapeSignature(shapes)};
  const covering={schemaVersion:2,kind:"corridor",roadId:"other",
    checkpointIds:[],nodeIds:["a","d"],pathSegmentIds:["s1","s2","cross"],
    widthCells:.5,gridSize:100,shapeSignature:terrainV2ShapeSignature(shapes),
    areaShape:null,rotationDeg:null,gridRings:null,lengthEachWayCells:null};
  function region(id,metadata,modified=false){
    return {id,name:id,color:new Number(0x55aaff),shapes:structuredClone(modified?
      [{...shapes[0],radiusX:75}]:shapes),behaviors:new Map(),
      getFlag:(_ns,key)=>key==="generatedRegion"?metadata:null,
      update(){throw Error("Native Region update is forbidden");}};
  }
  const regions=new Map([
    ["owned",region("owned",owned)],
    ["hand",region("hand",owned,true)],
    ["covering",region("covering",covering)],
    ["unrelated",region("unrelated",{...covering,nodeIds:["c","d"],pathSegmentIds:["cross"]})]
  ]);
  const approvedJourney={id:"approved",state:"approved",route:["s1","s2","cross"],distance:300};
  const events=[];
  const scene={id:"scene",regions,canUserModify:()=>true,
    getFlag:(_ns,key)=>key==="atlas"?atlas:null,
    async setFlag(_ns,key,value){assert.equal(key,"atlas");atlas=value;events.push("graph");},
    async deleteEmbeddedDocuments(type,ids){
      assert.equal(type,"Region");events.push(["delete",...ids]);
      for(const id of ids)regions.delete(id);
    }};
  return {scene,events,approvedJourney,get atlas(){return atlas;}};
}

test("Road Delete: owned unmodified only, covering and hand-edited stay stale, approved Journey untouched",async()=>{
  const old=globalThis.game;const f=fixture(),snapshot=structuredClone(f.approvedJourney);
  globalThis.game={user:{isGM:true},journal:new Map([[snapshot.id,f.approvedJourney]])};
  let allow=false;const reviews=[];
  setTerrainRoadReviewHandler(async context=>{reviews.push(context);return allow;});
  try{
    const groups=roadDeletionTerrainGroups(f.scene,f.atlas,"r");
    assert.deepEqual(groups.deletable.map(item=>item.id),["owned"]);
    assert.deepEqual(groups.retained.map(item=>item.id),["hand","covering"]);
    assert.ok(sameRoadDeletionTerrainGroups(groups,roadDeletionTerrainGroups(f.scene,f.atlas,"r")));
    assert.deepEqual(f.events,[]);
    const args={roadId:"r",expectedRevision:4,removeCheckpoints:true,deleteRegionIds:["owned"]};
    await assert.rejects(saveRemovedRoad(f.scene,args),/cancelled/);
    assert.deepEqual(f.events,[]);
    allow=true;
    await saveRemovedRoad(f.scene,args);
    assert.deepEqual(reviews.map(r=>r.phase),["before","before"]);
    assert.deepEqual(reviews.at(-1).changes.map(item=>[item.regionId,item.kind]),
      [["owned","delete-road"],["hand","delete-road"],["covering","delete-road"]]);
    await deleteConfirmedRoadTerrain(f.scene,"r",groups.deletable);
    assert.deepEqual(f.events,["graph",["delete","owned"]]);
    assert.deepEqual([...f.scene.regions.keys()],["hand","covering","unrelated"]);
    assert.deepEqual(listGeneratedRegions(f.scene).map(r=>[r.id,r.outOfDate]),
      [["hand",true],["covering",true],["unrelated",false]]);
    assert.deepEqual(f.approvedJourney,snapshot);
    assert.equal(f.atlas.revision,5);
  }finally{setTerrainRoadReviewHandler(null);globalThis.game=old;}
});

test("Road Delete rechecks native shape protection even after graph commit",async()=>{
  const old=globalThis.game;globalThis.game={user:{isGM:true}};
  const f=fixture();
  setTerrainRoadReviewHandler(async()=>true);
  try{
    const groups=roadDeletionTerrainGroups(f.scene,f.atlas,"r");
    await assert.rejects(deleteConfirmedRoadTerrain(f.scene,"r",groups.deletable),/Commit the confirmed/);
    await saveRemovedRoad(f.scene,{roadId:"r",expectedRevision:4,removeCheckpoints:true});
    f.scene.regions.get("owned").shapes[0].radiusX=90;
    await assert.rejects(deleteConfirmedRoadTerrain(f.scene,"r",groups.deletable),/no native Terrain/);
    assert.deepEqual(f.events,["graph"]);
    assert.equal(f.scene.regions.size,4);
  }finally{setTerrainRoadReviewHandler(null);globalThis.game=old;}
});
