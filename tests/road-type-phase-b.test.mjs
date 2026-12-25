import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {defaultTravelPresets,validateTravelPresets,validateRegionTravelFlag}
  from "../scripts/travel-preset-model.js";
const root=resolve(fileURLToPath(new URL("..",import.meta.url)));
const read=path=>readFileSync(resolve(root,path),"utf8");
test("Phase B has no executable migration UI or legacy catalog generator",()=>{
 for(const path of ["scripts/road-type-migration.js","scripts/road-type-migration-model.js",
   "scripts/road-type-migration-window.js",
   "tests/road-type-migration.test.mjs","tests/road-type-migration-model.test.mjs"])
   assert.equal(existsSync(resolve(root,path)),false,path);
 const world=read("scripts/travel-preset-settings.js");
 for(const text of ["Migrate old road types","legacyRoadTypes","addMissingRecommendedWaterPresets",
   "addMissingRecommendedLandPresets","road-type-migration"])
   assert.equal(world.includes(text),false,text);
 const model=read("scripts/travel-preset-model.js");
 for(const text of ["legacyDefaultTravelPresets","DEFAULT_COLORS","RECOMMENDED_LAND_COSTS",
   "BUILTIN_WATER_IDS","addMissingRecommendedWaterPresets"])
   assert.equal(model.includes(text),false,text);
 const browser=read("tests/browser/appearance-layout.html");
 assert.equal(browser.includes("showStage2Migration"),false);
 assert.equal(read("tools/browser-regression.mjs").includes("stage2-migration-"),false);
});
test("Phase B v4-only reader preserves historical v4 appearance and rejects v1-v3",()=>{
 const valid=defaultTravelPresets(),copy=structuredClone(valid);
 assert.equal(valid.presets.length,36);
 for(const version of [1,2,3]){
   const obsolete={...copy,schemaVersion:version};
   const before=structuredClone(obsolete);
   assert.throws(()=>validateTravelPresets(obsolete),/unsupported data/);
   assert.deepEqual(obsolete,before);
 }
 const old={schemaVersion:4,presets:[{...copy.presets[0],appearance:null}]};
 assert.equal(Object.hasOwn(validateTravelPresets(old).presets[0],"appearance"),false);
 assert.equal(old.presets[0].appearance,null);
 assert.deepEqual(validateRegionTravelFlag({schemaVersion:1,presetId:"deleted-historical-type"}),
   {schemaVersion:1,presetId:"deleted-historical-type"});
});
test("Road routing keeps unknown IDs Land-safe, without changing native authority",()=>{
 const transition=read("scripts/navigation-transport-transitions.js");
 const method=read("scripts/navigation-travel-method.js");
 const foundry=read("scripts/navigation-foundry.js");
 assert.match(transition,/includes\(surface\)\?surface:"land"/);
 assert.doesNotMatch(method,/presetId&&!surface/);
 assert.match(foundry,/terrain:"Unknown Road type"/);
 for(const file of ["scripts/travel-preset-model.js","scripts/navigation-foundry.js",
   "scripts/navigation-transport-transitions.js","scripts/navigation-travel-method.js"])
   assert.doesNotMatch(read(file),/\.setFlag\(|\.updateEmbeddedDocuments\(/,file);
});
