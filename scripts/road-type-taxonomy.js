import {compareAtlasLabels,sortAtlasByLabel} from "./settings-select.js";

/** v4 category classification; legacy catalog entries remain explicitly
 * available as Other until the GM runs migration on their real World. */
export const ROAD_TYPE_CONDITIONS=Object.freeze(["Calm","Turbulent","Rough"]);
export const roadTypeGroup=type=>type?.group??"Other";
export const roadTypeVariant=type=>type?.variant??type?.name??"";
export function roadTypeGroups(types,mode){
  const keys=new Set((types??[]).filter(type=>type.mode===mode).map(roadTypeGroup));
  return [...keys].sort((a,b)=>a==="Other"?1:b==="Other"?-1:compareAtlasLabels(a,b));
}
export function sortedRoadTypes(types,mode,group){
  const relevant=(types??[]).filter(type=>type.mode===mode&&
    (group===undefined||roadTypeGroup(type)===group));
  return [...relevant].sort((a,b)=>{
    if(mode==="land"&&Number.isInteger(a.rank)&&Number.isInteger(b.rank)&&a.rank!==b.rank)
      return a.rank-b.rank;
    if(["water","air"].includes(mode)){
      const ai=ROAD_TYPE_CONDITIONS.indexOf(roadTypeVariant(a));
      const bi=ROAD_TYPE_CONDITIONS.indexOf(roadTypeVariant(b));
      if(ai>=0&&bi>=0&&ai!==bi)return ai-bi;
    }
    return compareAtlasLabels(roadTypeVariant(a),roadTypeVariant(b))||
      compareAtlasLabels(a.id,b.id);
  });
}
export function roadTypeForCondition(types,mode,condition){
  return sortedRoadTypes(types,mode).find(type=>roadTypeVariant(type)===condition&&
    roadTypeGroup(type)!=="Other")??null;
}
