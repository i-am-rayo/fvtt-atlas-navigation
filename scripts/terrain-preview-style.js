/** Transient PIXI-only preview paint. Never changes a native Region colour. */
export function terrainPreviewPaint(color){
 const tint=Number.isSafeInteger(color)&&color>=0&&color<=0xffffff?color:0x7bdb9c;
 const lighten=channel=>Math.min(255,Math.round(channel+(255-channel)*.60));
 const red=lighten((tint>>16)&255),green=lighten((tint>>8)&255),blue=lighten(tint&255);
 return Object.freeze({
  tint,fillAlpha:0.40,borderColor:(red<<16)|(green<<8)|blue,
  darkOutlineColor:0x10151c,borderScreenPx:3,outlineScreenPx:1
 });
}
export function terrainPreviewLineWidths(radius,zoom){
 if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(zoom)||zoom<=0)
  throw Error("Invalid terrain preview zoom or radius.");
 return {
  dark:radius*2+8/zoom,
  border:radius*2+6/zoom,
  fill:radius*2,
  circleBorder:3/zoom,circleOutline:1/zoom
 };
}
