import {readSceneGridScale} from "./scene-grid.js";

/** Uses native clipped triangulation, so grid islands and holes stay exact. */
export function readNativeTerritoryTriangles(region,{maxTriangles=5000}={}) {
  let data;
  try { data=region?.triangulation; } catch { return null; }
  const indices=data?.indices,vertices=data?.vertices;
  if (!indices || !vertices || !Number.isSafeInteger(maxTriangles) || maxTriangles<1 ||
      indices.length<3 || indices.length%3 || indices.length/3>maxTriangles ||
      vertices.length<6 || vertices.length%2 ||
      !Array.from(vertices).every(Number.isFinite) ||
      !Array.from(indices).every(i=>Number.isSafeInteger(i)&&i>=0&&i*2+1<vertices.length))
    return null;
  const result=[];
  for(let j=0;j<indices.length;j+=3){
    const triangle=[];
    for(let k=j;k<j+3;k++)triangle.push(vertices[indices[k]*2],vertices[indices[k]*2+1]);
    result.push(triangle);
  }
  return result;
}

/** Native clipped mesh area, never a bounding-box estimate. */
export function measureTerritoryArea(region,scene){
  const scale=readSceneGridScale(scene);
  if(!scale?.unit)return null;
  const triangles=readNativeTerritoryTriangles(region,{maxTriangles:20000});
  if(!triangles)return null;
  let pixels=0;
  for(const [ax,ay,bx,by,cx,cy] of triangles)
    pixels+=Math.abs((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))/2;
  let spacing=scale.pixelsPerSpace;
  if([2,3,4,5].includes(scale.gridType)){
    // Use native adjacent hex centers, not the hex bounding-box width.
    const grid=scene.id&&globalThis.canvas?.scene?.id===scene.id?globalThis.canvas.grid:null;
    if(!grid?.isHexagonal||grid.type!==scale.gridType||grid.size!==scale.pixelsPerSpace||grid.distance!==scale.unitsPerSpace)return null;
    try{
      const origin={i:0,j:0},center=grid.getCenterPoint(origin);
      const adjacent=grid.getAdjacentOffsets(origin);
      if(adjacent.length!==6)return null;
      const distances=adjacent.map(offset=>{const point=grid.getCenterPoint(offset);return Math.hypot(point.x-center.x,point.y-center.y);});
      spacing=distances[0];
      if(!Number.isFinite(spacing)||spacing<=0||distances.some(distance=>!Number.isFinite(distance)||Math.abs(distance-spacing)>spacing*1e-6))return null;
    }catch{return null;}
  }else if(scale.gridType!==null&&![0,1].includes(scale.gridType))return null;
  const area=(pixels/spacing/spacing)*scale.unitsPerSpace**2;
  return Number.isFinite(area)&&area>0?{area,unit:scale.unit}:null;
}
export function formatTerritoryArea(measured){
  if(!measured)return "Area unavailable";
  return new Intl.NumberFormat(undefined,{maximumSignificantDigits:6}).format(measured.area)+" "+measured.unit+"²";
}
