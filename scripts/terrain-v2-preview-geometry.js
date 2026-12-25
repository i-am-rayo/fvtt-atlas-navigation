/** Transient v2 native Region shape outlines for PIXI preview only.
 * Native grid vertices are supplied by the active Foundry v14 grid adapter. */
const finite=n=>typeof n==="number"&&Number.isFinite(n);
export function terrainShapeOutlines(shape,grid=null){
  if(!shape||typeof shape!=="object")throw Error("Missing Terrain preview shape.");
  if(shape.type==="ellipse"){
    if(![shape.x,shape.y,shape.radiusX,shape.radiusY].every(finite)||
      shape.radiusX<=0||shape.radiusY<=0)
      throw Error("Invalid Terrain ellipse.");
    return [Array.from({length:64},(_,i)=>{
      const angle=i*Math.PI/32;
      return {x:shape.x+shape.radiusX*Math.cos(angle),
        y:shape.y+shape.radiusY*Math.sin(angle)};
    })];
  }
  if(shape.type==="rectangle"){
    const {x,y,width,height}=shape;
    if(![x,y,width,height].every(finite)||width<=0||height<=0)
      throw Error("Invalid Terrain rectangle.");
    if(shape.rotation&&shape.rotation!==0)
      throw Error("Rotated rectangle previews require a polygon plan.");
    return [[{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}]];
  }
  if(shape.type==="polygon"){
    if(!Array.isArray(shape.points)||shape.points.length<6||
      shape.points.length%2!==0||shape.points.some(p=>!finite(p)))
      throw Error("Invalid Terrain polygon.");
    return [Array.from({length:shape.points.length/2},(_,i)=>
      ({x:shape.points[i*2],y:shape.points[i*2+1]}))];
  }
  if(shape.type==="grid"){
    if(typeof grid?.getVertices!=="function"||!Array.isArray(shape.offsets))
      throw Error("Grid-cell preview requires native grid vertices.");
    return shape.offsets.map(offset=>{
      const vertices=grid.getVertices(offset);
      if(!Array.isArray(vertices)||vertices.length<3||
        vertices.some(p=>!finite(p.x)||!finite(p.y)))
        throw Error("Native grid returned invalid Terrain cell vertices.");
      return vertices.map(p=>({x:p.x,y:p.y}));
    });
  }
  throw Error("Unsupported Terrain preview shape "+shape.type);
}
export function terrainV2PreviewOutlines(plan,grid){
  if(!plan?.terrainV2||!Array.isArray(plan.shapes))
    throw Error("This is not a v2 Terrain preview plan.");
  return plan.shapes.flatMap(shape=>terrainShapeOutlines(shape,grid));
}
