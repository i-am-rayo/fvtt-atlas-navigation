import test from "node:test";
import assert from "node:assert/strict";
import {legacyDefaultTravelPresets,defaultTravelPresets,validateTravelPresets}
 from "../scripts/travel-preset-model.js";
import {LEGACY_ROAD_TYPE_MAPPING,planRoadTypeMigration,migrateRoadTypeAtlasFlag,
 migrateRoadTypeRegionFlag,pruneUnusedLegacyRoadTypes,legacyRoadTypes}
 from "../scripts/road-type-migration-model.js";
const old=()=>legacyDefaultTravelPresets();
test("all 39 historical built-ins map to a target in the 36-item v4 starter",()=>{
 const ids=new Set(defaultTravelPresets().presets.map(p=>p.id));
 assert.equal(Object.keys(LEGACY_ROAD_TYPE_MAPPING).length,39);
 for(const item of old().presets){
  assert.ok(LEGACY_ROAD_TYPE_MAPPING[item.id],item.id);
  assert.ok(ids.has(LEGACY_ROAD_TYPE_MAPPING[item.id]),item.id);
 }
 assert.equal(LEGACY_ROAD_TYPE_MAPPING["land-stone"],"land-plains-paved-road");
 assert.equal(LEGACY_ROAD_TYPE_MAPPING["land-beach-sand"],"land-desert-open-terrain");
 assert.equal(LEGACY_ROAD_TYPE_MAPPING["water-marsh-rough"],"water-rough");
});
test("preview counts Road IDs, Region association and immutable Behavior provenance",()=>{
 const src=old();
 const atlas={revision:5,schemaVersion:5,roads:[
  {id:"a",travelPresetId:"land-stone"},
  {id:"b",travelPresetId:"land-beach-sand"},
  {id:"c",travelPresetId:"water-calm"}]};
 const region={id:"reg",flag:{schemaVersion:1,presetId:"land-stone"},behaviors:[
  {flag:{schemaVersion:2,presetId:"land-stone",movementCosts:{walk:1.5}}}]};
 const scene={id:"s",name:"Keep",atlas,regions:[region]};
 const snap=JSON.stringify([src,scene]);
 const plan=planRoadTypeMigration({catalog:src,scenes:[scene],skipped:["No Access"]});
 assert.equal(plan.rows.find(r=>r.id==="land-stone").roads,1);
 assert.equal(plan.rows.find(r=>r.id==="land-stone").regions,1);
 assert.equal(plan.rows.find(r=>r.id==="land-stone").other,1);
 assert.deepEqual(plan.rows.find(r=>r.id==="land-beach-sand").costChanges
   .find(change=>change.action==="walk"),{action:"walk",from:1.25,to:1.75});
 assert.equal(plan.rows.find(r=>r.id==="water-calm").targetId,"water-calm");
 assert.equal(plan.catalogNext.presets.length,72,"36 starters plus 36 noncolliding legacy records");
 assert.equal(plan.backup.worldCatalog.schemaVersion,4);
 assert.deepEqual(plan.backup.scenes[0].atlas,atlas);
 assert.deepEqual(plan.backup.scenes[0].regions[0].atlasTravelPresetFlag,region.flag);
 assert.equal(JSON.stringify([src,scene]),snap,"preview must be read-only");
 const migrated=migrateRoadTypeAtlasFlag(atlas,plan.mapping);
 assert.equal(migrated.atlas.revision,6);
 assert.equal(migrated.atlas.roads[0].travelPresetId,"land-plains-paved-road");
 assert.equal(migrated.atlas.roads[2].travelPresetId,"water-calm",
  "same-ID collision is an intentional catalog update");
 const changed=migrateRoadTypeRegionFlag(region.flag,plan.mapping);
 assert.equal(changed.flag.presetId,"land-plains-paved-road");
 assert.equal(region.behaviors[0].flag.presetId,"land-stone","native provenance untouched");
 assert.deepEqual(migrateRoadTypeAtlasFlag(migrated.atlas,plan.mapping).atlas,migrated.atlas);
 const pruned=pruneUnusedLegacyRoadTypes(plan.catalogNext,new Set(["land-stone"]),{
  hasSkipped:true});
 assert.equal(pruned.presets.length,72,"skipped Scene prevents unsafe deletion");
 assert.equal(pruneUnusedLegacyRoadTypes(plan.catalogNext,["land-stone"]).presets.length,37);
});
test("same-category custom map selection can map or preserve an unknown ID",()=>{
 const raw=old();
 raw.presets.push({id:"custom-cove",mode:"water",name:"Hidden Cove",
  color:"#112233",movementCostMultiplier:1,movementCosts:null,appearance:null});
 const before=JSON.stringify(raw);
 const keep=planRoadTypeMigration({catalog:raw});
 assert.ok(keep.unmapped.some(p=>p.id==="custom-cove"));
 assert.ok(keep.catalogNext.presets.some(p=>p.id==="custom-cove"));
 const mapped=planRoadTypeMigration({catalog:raw,overrides:{"custom-cove":"water-calm"}});
 assert.equal(mapped.mapping["custom-cove"],"water-calm");
 assert.throws(()=>planRoadTypeMigration({catalog:raw,
  overrides:{"custom-cove":"land-plains-road"}}),/category/);
 assert.equal(JSON.stringify(raw),before);
 assert.ok(validateTravelPresets(mapped.catalogNext));
});

test("an old road reference survives a World with no persisted v3 preset catalog",async()=>{
 const catalog=defaultTravelPresets();
 const scene={id:"old",name:"Old",atlas:{revision:2,
  roads:[{id:"a",travelPresetId:"land-stone"},{id:"b",travelPresetId:"water-sea"}]},
  regions:[]};
 const {discoverLegacyTypeReferences}=await import("../scripts/road-type-migration-model.js");
 const found=discoverLegacyTypeReferences(catalog,[scene]);
 assert.deepEqual(found.map(p=>p.id).sort(),["land-stone","water-sea"]);
 const plan=planRoadTypeMigration({catalog,scenes:[scene]});
 assert.equal(plan.mapping["land-stone"],"land-plains-paved-road");
 assert.equal(plan.mapping["water-sea"],"water-calm");
 assert.deepEqual(plan.updates[0].roadIds,["a","b"]);
 assert.equal(plan.catalogNext.presets.length,36);
});

test("new 36-item catalogue is not presented as custom/unmapped during migration",()=>{
 const plan=planRoadTypeMigration({catalog:defaultTravelPresets()});
 assert.deepEqual(plan.unmapped,[]);
 assert.deepEqual(plan.rows,[]);
 assert.equal(plan.catalogNext.presets.length,36);
});
