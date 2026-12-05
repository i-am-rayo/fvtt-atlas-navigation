import {territoryIconAppearance} from "./territory-appearance-model.js";
import {checkpointCanvasSize,checkpointLabelCanvasSize} from "./checkpoint-appearance.js";

export const territoryDetailSize=fontSize=>Math.max(8,fontSize*.75);

/** Shared render data for Atlas settings DOM and the native PIXI projection. */
export function territoryBanner(appearance,{name,kind,parent,area,journal=false,marker=null,
  player=false,fontSize=20,color="#ffffff"}={}){
  const mode=appearance?.labelMode??"always";
  const shown=Boolean(name)&&mode!=="off";
  const detail=shown?[["kind",kind],["parent",parent],["area",area]]
    .filter(([key,value])=>value&&appearance?.components.includes(key)).map(([,value])=>value).join(" · "):"";
  return {mode,shown,name:shown?name:"",journal:shown&&journal,detail,
    icon:shown?territoryIconAppearance(appearance,marker,{player}):null,
    fontSize:appearance?.fontSize??fontSize,color:appearance?.nameColor??color,
    outline:appearance?.nameBorderEnabled===false?null:appearance?.nameBorderColor??"#121827"};
}
export function territoryBannerScreenSizes(banner,zoom){
  const size=banner.icon?.size??24;
  const name=checkpointLabelCanvasSize({size,labelFontSize:banner.fontSize},zoom)*zoom;
  return {name,detail:territoryDetailSize(name),icon:checkpointCanvasSize(size,zoom)*zoom};
}
