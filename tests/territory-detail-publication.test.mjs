import test from "node:test";
import assert from "node:assert/strict";
import {eligiblePublishedParent,publishedTerritoryDetails} from "../scripts/territory-detail-publication.js";
const scene={id:"scene",regions:new Map(),grid:{type:1,size:100,distance:5,units:"mi"}};
function region(id,kind,parentRegionId=null){
 const flags={atlas:{schemaVersion:1,linked:true},territoryGeography:{schemaVersion:1,kind,parentRegionId,roadOverrides:{}},
  playerTerritory:{schemaVersion:1,visible:true},publicTerritory:{schemaVersion:1,enabled:true,label:"Public "+id},
  territoryPublicDetails:{schemaVersion:1,parent:true,area:true}};
 const doc={id,parent:scene,hidden:false,name:"Private "+id,shapes:[{type:"grid"}],
  triangulation:{vertices:[0,0,100,0,0,100],indices:[0,1,2]},getFlag:(_,key)=>flags[key]};
 scene.regions.set(id,doc);
 return {doc,flags};
}
test("parent must be independently published, classified, linked and shared; no private fallback",()=>{
 scene.regions.clear();
 const parent=region("parent","continent"),child=region("child","city","parent");
 assert.deepEqual(publishedTerritoryDetails(scene,child.doc),{parent:"Public parent",area:"12.5 mi²"});
 for(const key of ["atlas","playerTerritory","publicTerritory","territoryGeography"]){
  const prior=parent.flags[key];delete parent.flags[key];
  assert.equal(eligiblePublishedParent(scene,"child","parent"),null);
  assert.deepEqual(publishedTerritoryDetails(scene,child.doc),{area:"12.5 mi²"});
  parent.flags[key]=prior;
 }
 parent.doc.hidden=true;assert.equal(eligiblePublishedParent(scene,"child","parent"),null);parent.doc.hidden=false;
 assert.equal(eligiblePublishedParent(scene,"parent","parent"),null);
 child.flags.publicTerritory=null;
 assert.deepEqual(publishedTerritoryDetails(scene,child.doc),{});
});
