import {TERRITORY_MAX_FILL_OPACITY} from "./territory-appearance-model.js";

/** Built-in defaults when neither the Territory nor its preset sets an opacity. */
export const DEFAULT_TERRITORY_FILL_OPACITY=Object.freeze({continent:.22,other:.12});

/** The player's Atlas Layers opacity slider is a multiplier from 0 to 1.
 * It can only lower what the GM chose. Anything unusable means 1 (no change). */
export function playerOpacityScale(value){
 const number=Number(value);
 return Number.isFinite(number)?Math.min(1,Math.max(0,number)):1;
}

/** Fill opacity actually drawn for one Territory:
 *   (Territory's own value, else the supplied default from its preset or the built-in one)
 *   x the viewer's Layers scale.
 * Example: GM sets 40% and 20%, a player sets Layers to 25% => 10% and 5%. */
export function effectiveTerritoryFillOpacity(appearance,{tierDefault,playerScale=1}={}){
 const chosen=Number.isFinite(appearance?.fillOpacity)?appearance.fillOpacity:tierDefault;
 const base=Number.isFinite(chosen)?Math.min(TERRITORY_MAX_FILL_OPACITY,Math.max(0,chosen)):0;
 return base*playerOpacityScale(playerScale);
}
