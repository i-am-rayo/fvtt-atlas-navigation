/** Pure navigation instructions; image-local coordinates are north-up map coordinates. */
const DIRECTIONS=["north","northeast","east","southeast","south","southwest","west","northwest"];
export function navigationDirection(points) {
  const first=points?.[0], last=points?.at(-1);
  if(!first || !last)return "";
  let dx=last.x-first.x,dy=last.y-first.y;
  if(Math.hypot(dx,dy)<1e-8)return "";
  const sector=Math.round(Math.atan2(dx,-dy)/(Math.PI/4));
  return DIRECTIONS[(sector+8)%8];
}

/** Compass arrows point in the same map direction as the instruction. */
export const NAVIGATION_ARROWS=Object.freeze({north:"↑",northeast:"↗",east:"→",
  southeast:"↘",south:"↓",southwest:"↙",west:"←",northwest:"↖"});

export function navigationInstruction({kind,roadId,regionName,direction,first,nextRoadId},roadName,
  {preferRoadName=false}={}){
  const road=roadId?roadName(roadId):null;
  const namedRegion=regionName && !regionName.includes(" → ") ? regionName : null;
  const destination=preferRoadName&&road?road:namedRegion??road;
  if(kind==="road")return `${first?"Head":"Continue"}${direction?" "+direction:""} ${preferRoadName&&road?"on":first?"to":"on"} ${destination}`;
  const next=nextRoadId?roadName(nextRoadId):null;
  return `${first?"Head":"Continue"}${direction?" "+direction:""} ${preferRoadName&&next?"on":"to"} ${next??"the destination"}`;
}

/** Split meaningful turns and terrain transitions; merge only straight-enough repeats. */
export function buildNavigationSteps(legs, roadName = id => id, options = {}) {
  const steps=[];
  for(const [legIndex,leg] of legs.entries()){
    if(!Number.isFinite(leg.distance)||leg.distance<0.005)continue;
    const slices=leg.terrainSlices?.length ? leg.terrainSlices :
      [{terrain:"Unspecified terrain",distance:leg.distance,multiplier:1}];
    for(const slice of slices){
      if(slice.distance<0.005)continue;
      const kind=leg.kind;
      const direction=navigationDirection(leg.points);
      const roadId=kind==="road"?leg.roadId:null;
      const terrain=slice.terrain;
      const prev=steps.at(-1);
      const cost=slice.distance*slice.multiplier;
      const component=slice.multiplier!==1?{
        distance:slice.distance,multiplier:slice.multiplier,
        costSource:slice.costSource??(slice.regionId?"terrain":"road-type"),
        costLabel:slice.costLabel??(slice.regionId?
          slice.regionName??slice.terrain??"terrain":"road conditions"),
        movementAction:slice.movementAction??""
      }:null;
      if(prev && prev.kind===kind && prev.roadId===roadId && prev.terrain===terrain &&
          prev.direction===direction &&
          (prev.regionId??null)===(slice.regionId??null)){
        prev.distance+=slice.distance;prev.cost+=cost;
        if(component)(prev.costComponents??=[]).push(component);
      }else{
        steps.push({kind,roadId,terrain,regionId:slice.regionId??null,
          regionName:slice.regionName??null,direction,distance:slice.distance,cost,
          ...(component?{costComponents:[component]}:{}),
          instruction:navigationInstruction({kind,roadId,regionName:slice.regionName,
            direction,first:steps.length===0,
            nextRoadId:legs.slice(legIndex+1).find(next=>next.kind==="road")?.roadId},roadName,options)});
      }
    }
  }
  return steps;
}
