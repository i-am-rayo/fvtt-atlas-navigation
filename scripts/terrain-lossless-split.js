/** Read-only proof that one Road-section edit is a geometric split, not a
 * reshape. Used solely for Terrain dependency preflight, never for writes. */
const close=(a,b)=>Math.abs(a-b)<=.001;
const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const line=(atlas,seg)=>{
  const byId=new Map(atlas.nodes.map(n=>[n.id,n]));
  return [byId.get(seg.from),...(seg.via??[]),byId.get(seg.to)];
};
function geometryEquivalent(before,after){
  if(before.some(p=>!point(p))||after.some(p=>!point(p)))return false;
  const sample=points=>{
    const distances=[0];for(let i=1;i<points.length;i++)
      distances.push(distances.at(-1)+Math.hypot(
        points[i].x-points[i-1].x,points[i].y-points[i-1].y));
    return {points,distances,total:distances.at(-1)};
  };
  const a=sample(before),b=sample(after);
  if(!close(a.total,b.total))return false;
  const at=(poly,s)=>{
    let i=1;while(i<poly.distances.length-1&&poly.distances[i]<s)i++;
    const start=poly.points[i-1],end=poly.points[i];
    const span=poly.distances[i]-poly.distances[i-1];
    if(!(span>0))return null;
    const t=Math.max(0,Math.min(1,(s-poly.distances[i-1])/span));
    return {x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t};
  };
  const matches=(x,y)=>x.points.every((p,i)=>{
    const hit=at(y,x.distances[i]);
    return hit&&Math.hypot(p.x-hit.x,p.y-hit.y)<=.001;
  });
  return matches(a,b)&&matches(b,a);
}
const properties=segment=>{
  const {id,from,to,via,...rest}=segment;
  return rest;
};
/** Supports a proven single new pass-through; more complex concurrent graph
 * changes are deliberately refused, not assumed to be safe. */
export function losslessTerrainRoadSplit(before,after){
  if(!before?.segments||!after?.segments||!before?.nodes||!after?.nodes||
     !same(before.roads,after.roads)||!same(before.checkpoints,after.checkpoints))
    return null;
  const oldNodes=new Map(before.nodes.map(n=>[n.id,n]));
  if(oldNodes.size!==before.nodes.length)return null;
  for(const n of after.nodes)if(oldNodes.has(n.id)&&!same(oldNodes.get(n.id),n))
    return null;
  const freshNodes=after.nodes.filter(n=>!oldNodes.has(n.id));
  if(freshNodes.length!==1||!point(freshNodes[0]))return null;
  const fresh=freshNodes[0];
  if(after.nodes.length!==before.nodes.length+1||
     after.segments.length!==before.segments.length+1||
     after.checkpoints?.some(cp=>cp.nodeId===fresh.id))return null;
  const original=new Map(before.segments.map(s=>[s.id,s]));
  const freshSegments=after.segments.filter(s=>!original.has(s.id));
  if(freshSegments.length!==1)return null;
  const suffix=freshSegments[0];
  const modified=after.segments.filter(s=>original.has(s.id)&&
    !same(original.get(s.id),s));
  if(modified.length!==1)return null;
  const first=modified[0],prior=original.get(first.id);
  if(first.from!==prior.from||first.to!==fresh.id||
     suffix.from!==fresh.id||suffix.to!==prior.to||
     !same(properties(first),properties(prior))||
     !same(properties(suffix),properties(prior)))return null;
  const incident=after.segments.filter(s=>s.from===fresh.id||s.to===fresh.id);
  if(incident.length!==2||!incident.some(s=>s.id===first.id)||
     !incident.some(s=>s.id===suffix.id))return null;
  const originalPath=line(before,prior);
  const splitPath=[...line(after,first),...line(after,suffix).slice(1)];
  if(!geometryEquivalent(originalPath,splitPath))return null;
  return {priorSegmentId:prior.id,continuationId:suffix.id,
    nodeId:fresh.id,roadId:prior.roadId};
}
