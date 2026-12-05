import {sortAtlasByLabel} from "./settings-select.js";
/** UI-only display order; never mutate authored Checkpoint or graph order. */
export function roadCheckpointsAlphabetical(checkpoints,roadId){
  return sortAtlasByLabel((checkpoints??[]).filter(item=>item.roadId===roadId));
}
