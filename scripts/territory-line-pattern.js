/** Pure geometry for dashed and dotted Territory border lines. No PIXI, no I/O. */

/** Dash and gap lengths (canvas units) for a pattern at a given line width.
 * Returns null for a solid line. Dots are zero-length dashes drawn with round caps. */
export function linePatternMetrics(pattern,width){
 const w=Math.max(1,Number(width)||1);
 if(pattern==="dashed")return {dash:w*4,gap:w*2.5};
 if(pattern==="dotted")return {dash:.01,gap:w*2.2};
 return null;
}

/** Split a closed polygon (flat [x,y,...]) into drawn dash segments [x1,y1,x2,y2].
 * The pattern continues across corners. Returns null when the segment budget is
 * exceeded or the input is unusable, so callers can fall back to a solid line. */
export function dashSegments(points,{dash,gap,maxSegments=20000}={}){
 if(!(points?.length>=6)||points.length%2||!(dash>0)||!(gap>=0)||!points.every(Number.isFinite))return null;
 const count=points.length/2,segments=[];
 let drawing=true,remaining=dash,guard=0;
 for(let i=0;i<count;i++){
  const ax=points[2*i],ay=points[2*i+1];
  const bx=points[2*((i+1)%count)],by=points[2*((i+1)%count)+1];
  const length=Math.hypot(bx-ax,by-ay);
  if(!(length>0))continue;
  const ux=(bx-ax)/length,uy=(by-ay)/length;
  let travelled=0;
  while(travelled<length){
   if(++guard>maxSegments*20)return null;
   const step=Math.min(remaining,length-travelled);
   if(drawing){
    segments.push([ax+ux*travelled,ay+uy*travelled,ax+ux*(travelled+step),ay+uy*(travelled+step)]);
    if(segments.length>maxSegments)return null;
   }
   travelled+=step;remaining-=step;
   if(remaining<=1e-9){drawing=!drawing;remaining=drawing?dash:gap;}
  }
 }
 return segments;
}
