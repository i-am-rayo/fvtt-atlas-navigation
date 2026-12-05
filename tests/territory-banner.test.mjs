import test from "node:test";
import assert from "node:assert/strict";
import {areaUnitLabel,settingsLabel} from "../scripts/settings-labels.js";
import {territoryBanner,territoryBannerScreenSizes} from "../scripts/territory-banner.js";
import {defaultTerritoryPresets,validateTerritoryAppearance,resolveTerritoryOverrides} from "../scripts/territory-appearance-model.js";
import {readFileSync} from "node:fs";

test("localized labels use Scene area units with a true superscript",()=>{
 const lang=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url)));
 for(const unit of ["km","mi","ft","","furlong"])
  assert.equal(areaUnitLabel({grid:{units:unit}}),"Area ("+(unit||"units")+"²)");
 assert.equal(settingsLabel("territoryType"),lang["FVTTATLAS.UIReview.territoryType"]);
});
test("GM and player Territory banner share lines and policy inputs",()=>{
 const base=defaultTerritoryPresets().presets.city;
 const appearance=validateTerritoryAppearance({...base,components:["kind","parent","area"],
  iconSource:"fa",iconId:"location-dot"});
 assert.ok(appearance.components.includes("journal")&&appearance.components.includes("name"));
 const banner=territoryBanner(appearance,{name:"Public",kind:"City",area:"12 km²",journal:true});
 assert.deepEqual([banner.name,banner.detail,banner.journal],["Public","City · 12 km²",true]);
 assert.equal(territoryBanner(appearance,{name:"Public",player:true}).icon.icon,"location-dot");
 assert.equal(territoryBanner({...appearance,labelMode:"off"},{name:"Public"}).shown,false);
 assert.equal(territoryBanner(appearance,{player:true}).shown,false);
 assert.notDeepEqual(territoryBannerScreenSizes(banner,1),territoryBannerScreenSizes(banner,.35));
});
test("reset fields follow later preset edits while authored fields stay fixed",()=>{
 const base=defaultTerritoryPresets().presets.city;
 const appearance=validateTerritoryAppearance({...base,fontSize:30,iconSize:45,inheritFields:["fontSize"]});
 const result=resolveTerritoryOverrides(appearance,{...base,fontSize:28,iconSize:16});
 assert.equal(result.fontSize,28);
 assert.equal(result.iconSize,45);
});
