/** Legacy projection API: marker discovery no longer reveals any terrain. */
export function checkpointRevealKeys(){return new Set();}

/** Legacy API: discovering a marker never clears authored hidden cells. */
export function clearHiddenForCheckpoint(hidden){return [...hidden];}
