/**
 * Road type starter data. This pure, deterministic generator is the only source
 * of the 36 new-World defaults. Older authored catalogs never use this as an
 * implicit migration; legacy built-ins remain available during Phase A.
 */
export const LAND_ENVIRONMENTS=Object.freeze([
  {id:"desert",name:"Desert",penalty:.75,burrow:1.25,color:"#D5B66A"},
  {id:"forest",name:"Forest",penalty:.50,burrow:1.25,color:"#4F9068"},
  {id:"ice",name:"Ice",penalty:.50,burrow:2.00,color:"#9BCADC"},
  {id:"mountain",name:"Mountain",penalty:.75,burrow:1.75,color:"#8E8880"},
  {id:"plains",name:"Plains",penalty:0,burrow:1.00,color:"#8CAB65"},
  {id:"swamp",name:"Swamp",penalty:1.00,burrow:1.50,color:"#77634E"}
]);
export const LAND_ROAD_TIERS=Object.freeze([
  {id:"open-terrain",name:"Open terrain",improvement:0,factor:1.12},
  {id:"natural-path",name:"Natural path",improvement:.25,factor:1.06},
  {id:"trail",name:"Trail",improvement:.50,factor:1},
  {id:"road",name:"Road",improvement:.75,factor:.94},
  {id:"paved-road",name:"Paved road",improvement:1,factor:.88}
]);
export const ROAD_CONDITIONS=Object.freeze([
  {id:"calm",name:"Calm",factor:1.12,swimDelta:0},
  {id:"turbulent",name:"Turbulent",factor:.94,swimDelta:.25},
  {id:"rough",name:"Rough",factor:.76,swimDelta:.50}
]);
const scaleColor=(hex,factor)=>"#"+[1,3,5].map(index=>
  Math.min(255,Math.round(Number.parseInt(hex.slice(index,index+2),16)*factor))
    .toString(16).padStart(2,"0")).join("").toUpperCase();
const quarter=value=>Math.round(value*4)/4;

/** Old land presets used Swim ×3.00; keep that as a starter suggestion.
 * Burrow is terrain-specific rather than road-surface-specific: Plains ×1,
 * Forest/Desert ×1.25, Mountain ×1.75, Ice ×2, Swamp ×1.50.
 * Only Swim receives water/air weather deltas, matching the old Water
 * condition editor's defaults (+.25 Turbulent, +.50 Rough).
 */
export function starterTravelPresets(){
  const land=LAND_ENVIRONMENTS.flatMap(environment=>
    LAND_ROAD_TIERS.map((tier,rank)=>({
      id:`land-${environment.id}-${tier.id}`,mode:"land",
      name:`${environment.name} — ${tier.name}`,
      group:environment.name,variant:tier.name,rank,
      movementCostMultiplier:1,
      movementCosts:{walk:quarter(1+environment.penalty*(1-tier.improvement)),
        fly:1,swim:3,burrow:environment.burrow},
      color:scaleColor(environment.color,tier.factor)
    })));
  const conditions=["water","air"].flatMap(mode=>
    ROAD_CONDITIONS.map((condition,rank)=>({
      id:`${mode}-${condition.id}`,mode,
      name:`${condition.name} ${mode==="water"?"Water":"Air"}`,
      group:mode==="water"?"Water":"Air",variant:condition.name,rank,
      movementCostMultiplier:1,
      movementCosts:{walk:1,fly:1,swim:1+condition.swimDelta,burrow:1},
      color:scaleColor(mode==="water"?"#4B9FBF":"#869AC8",condition.factor),
      // Road line look belongs to the Road or World category.
    })));
  return [...land,...conditions];
}
