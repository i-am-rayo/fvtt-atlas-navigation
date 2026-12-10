/** Handoff 31 application workflow: Road commit precedes any native Terrain
 * update. All platform dialogs, permissions and native writes are injected. */
export async function runTerrainRoadReview({phase,scene,changes,next},
  {confirm,regenerate,readRevision,notify}){
 if(phase==="before")return await confirm(phase,changes)===true;
 if(phase!=="after"||!changes.length)return;
 const update=await confirm("after",changes);
 const updated=[],skipped=[],left=[];
 if(update!==true){
   left.push(...changes.map(item=>item.name));
 }else{
   for(const impact of changes){
     try{
       if(readRevision(scene)!==next.revision)
         throw Error("Road revision changed since review");
       if(impact.schemaVersion!==1)
         throw Error("v2 Terrain regeneration is locked until B4");
       await regenerate(scene,impact);
       updated.push(impact.name);
     }catch(error){
       skipped.push(impact.name+" ("+(error.message??String(error))+")");
     }
   }
 }
 notify({updated,skipped,left});
 return {updated,skipped,left};
}
