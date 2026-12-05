import test from "node:test";
import assert from "node:assert/strict";
import {LAND_ENVIRONMENTS,LAND_ROAD_TIERS,ROAD_CONDITIONS} from "../scripts/travel-preset-starters.js";
import {defaultTravelPresets,legacyDefaultTravelPresets,validateTravelPresets} from "../scripts/travel-preset-model.js";
test("v4 new World starter set has 36 unique concrete types with deterministic costs and colours",()=>{
 const catalog=defaultTravelPresets(),items=catalog.presets;
 assert.equal(catalog.schemaVersion,4);assert.equal(items.length,36);
 assert.equal(new Set(items.map(x=>x.id)).size,36);
 assert.equal(new Set(items.map(x=>x.mode+":"+x.name)).size,36);
 assert.equal(items.filter(x=>x.mode==="land").length,30);
 assert.equal(items.filter(x=>x.mode==="water").length,3);
 assert.equal(items.filter(x=>x.mode==="air").length,3);
 assert.equal(LAND_ENVIRONMENTS.length*LAND_ROAD_TIERS.length+ROAD_CONDITIONS.length*2,36);
 for(const [env,expected] of Object.entries({
 plains:[1,1,1,1,1],forest:[1.5,1.5,1.25,1.25,1],
 ice:[1.5,1.5,1.25,1.25,1],desert:[1.75,1.5,1.5,1.25,1],
 mountain:[1.75,1.5,1.5,1.25,1],swamp:[2,1.75,1.5,1.25,1]
 })) assert.deepEqual(items.filter(x=>x.id.startsWith("land-"+env+"-"))
   .map(x=>x.movementCosts.walk),expected,env);
 assert.deepEqual(items.filter(x=>x.mode==="water").map(x=>x.movementCosts.swim),[1,1.25,1.5]);
 assert.deepEqual(items.filter(x=>x.mode==="air").map(x=>x.movementCosts.swim),[1,1.25,1.5]);
 assert.equal(items.find(x=>x.id==="land-forest-trail").color,"#4F9068");
 assert.equal(items.find(x=>x.id==="land-plains-open-terrain").color,"#9DC071");
 assert.ok(items.every(x=>!Object.hasOwn(x,"appearance")));
 assert.deepEqual(validateTravelPresets(catalog),catalog);
 assert.equal(legacyDefaultTravelPresets().presets.length,39);
});
test("v1–v3 input normalizes to schema v4 only in memory",()=>{
 for(const version of [1,2,3]){
  const raw={schemaVersion:version,presets:[{id:"old",mode:"land",name:"Old",movementCostMultiplier:1,
   ...(version>=2?{movementCosts:{walk:1.5}}:{}),
   ...(version>=3?{color:"#123456"}:{})}]};
  const before=structuredClone(raw);
  const result=validateTravelPresets(raw);
  assert.equal(result.schemaVersion,4);assert.equal(result.presets[0].appearance,undefined);
  assert.equal(result.presets[0].group,undefined);assert.deepEqual(raw,before);
 }
});
test("v4 drops historical type appearance without modifying the World catalog",()=>{
 const item=defaultTravelPresets().presets[0];
 const look={color:"#ABCDEF",width:2,opacity:.8,pattern:"dashed",labelVisibility:"hover",textColor:"#123456"};
 const saved=validateTravelPresets({schemaVersion:4,presets:[{...item,appearance:look}]});
 assert.equal(saved.presets[0].appearance,undefined);
 const raw={schemaVersion:4,presets:[{...item,appearance:null}]};
 const before=structuredClone(raw);
 const normalized=validateTravelPresets(raw);
 assert.equal(Object.hasOwn(normalized.presets[0],"appearance"),false);
 assert.deepEqual(raw,before,"read never rewrites original v4 data");
 for(const change of [{rank:100},{group:""},{variant:" "},{extra:5}])
   assert.throws(()=>validateTravelPresets({schemaVersion:4,presets:[{...item,...change}]}));
});
