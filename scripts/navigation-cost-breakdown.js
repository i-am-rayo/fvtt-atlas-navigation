/** Pure per-step cost attribution. Never query live Scene, Journal or Token state. */
export function stepCostBreakdown(step,speed,{terrainAware=true}={}){
 if(!terrainAware||!Number.isFinite(speed)||speed<=0||
    !Number.isFinite(step?.distance)||!Number.isFinite(step?.cost))
  return {deltaMinutes:0,parts:[]};
 const slices=(step.costComponents??[]).filter(s=>
  Number.isFinite(s.distance)&&s.distance>=0&&
  Number.isFinite(s.multiplier)&&s.multiplier>0&&s.multiplier!==1);
 if(!slices.length)return {deltaMinutes:0,parts:[]};
 const target=Math.round((step.cost-step.distance)*60/speed);
 const amounts=slices.map(s=>Math.round((s.multiplier-1)*s.distance*60/speed));
 // Allocate the rounding remainder once, so displayed signed minutes add up.
 amounts[amounts.length-1]+=target-amounts.reduce((sum,n)=>sum+n,0);
 return {deltaMinutes:target,parts:slices.map((s,i)=>({
  kind:s.costSource??"road-type",label:String(s.costLabel??"road conditions"),
  action:String(s.movementAction??""),multiplier:s.multiplier,
  deltaMinutes:amounts[i]
 })).filter(p=>p.deltaMinutes!==0)};
}
export function formatStepCostEffect(part,formatDuration){
 const action=part.kind==="terrain"?"":(part.action?part.action+" ":"");
 return (part.deltaMinutes<0?"−":"+")+formatDuration(Math.abs(part.deltaMinutes)/60)+
  " from "+(part.kind==="terrain"?"Terrain: ":"")+part.label+
  " ("+action+"×"+part.multiplier.toFixed(2)+")";
}
/** Journal flags may be readable by players. Never store private Region names. */
export function publicCostBreakdown(parts){
 return parts.map(item=>({
  kind:["terrain","road-custom","road-type"].includes(item.kind)?item.kind:"road-type",
  label:item.kind==="terrain"?"terrain":item.kind==="road-custom"?
   "custom cost on this Road":"road conditions",
  multiplier:item.multiplier,deltaMinutes:item.deltaMinutes
 }));
}
export function validPublicCostBreakdown(parts){
 return Array.isArray(parts)&&parts.length<=256&&parts.every(item=>
  item&&["terrain","road-custom","road-type"].includes(item.kind)&&
  item.label===(item.kind==="terrain"?"terrain":item.kind==="road-custom"?
   "custom cost on this Road":"road conditions")&&
  Number.isFinite(item.multiplier)&&item.multiplier>0&&item.multiplier<=1000000&&
  Number.isSafeInteger(item.deltaMinutes)&&Math.abs(item.deltaMinutes)<10000000);
}

/** Display arithmetic only: rounded base plus signed extras equals rounded total. */
export function stepBasePlusExtras(step,speed,{terrainAware=true}={}){
 const effect=stepCostBreakdown(step,speed,{terrainAware});
 if(!effect.parts.length)return null;
 const baseMinutes=Math.round(step.distance*60/speed);
 const totalMinutes=Math.round(step.cost*60/speed);
 const parts=effect.parts.map(item=>({...item}));
 parts[parts.length-1].deltaMinutes+=totalMinutes-baseMinutes-effect.deltaMinutes;
 return {baseMinutes,totalMinutes,deltaMinutes:totalMinutes-baseMinutes,
   parts:parts.filter(item=>item.deltaMinutes!==0)};
}
/** Share formatting with newly approved immutable Journal snapshots. */
export function formatBasePlusExtras(snapshot,formatDuration){
 if(!snapshot||!Number.isSafeInteger(snapshot.baseMinutes)||
    !snapshot.parts?.length)return null;
 return formatDuration(snapshot.baseMinutes/60)+snapshot.parts.map(part=>
  " "+(part.deltaMinutes<0?"−":"+")+" "+
  formatDuration(Math.abs(part.deltaMinutes)/60)+" "+
  part.label+" (×"+part.multiplier.toFixed(2)+")").join("");
}
