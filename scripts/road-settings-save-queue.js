/** Serialize Road Settings saves in this GM client per Scene. Existing revision
 * guards remain authoritative; this is not a cross-client distributed lock. */
const pending=new WeakMap();
export async function serializeRoadSettingsSave(scene,operation){
  const previous=pending.get(scene)??Promise.resolve();
  const next=previous.catch(()=>{}).then(operation);
  pending.set(scene,next);
  try{return await next;}
  finally{if(pending.get(scene)===next)pending.delete(scene);}
}
