import test from "node:test";
import assert from "node:assert/strict";
import {terrainPreviewPaint,terrainPreviewLineWidths} from "../scripts/terrain-preview-style.js";
test("light and dark map previews keep a 40% tint and light edge with dark outline",()=>{
 for(const color of [0x223322,0x777777,0xaaccee,0xffffff]){
  const style=terrainPreviewPaint(color);
  assert.equal(style.fillAlpha,0.4);
  assert.equal(style.borderScreenPx,3);
  assert.equal(style.outlineScreenPx,1);
  assert.equal(style.darkOutlineColor,0x10151c);
  assert.ok(style.borderColor>=0&&style.borderColor<=0xffffff);
 }
});
test("zoom scaling preserves a 3px coloured border and underlying dark stroke",()=>{
 for(const zoom of [.5,1,2,4]){
  const width=terrainPreviewLineWidths(25,zoom);
  assert.equal((width.border-width.fill)*zoom/2,3);
  assert.equal((width.dark-width.border)*zoom/2,1);
  assert.equal(width.circleBorder*zoom,3);
  assert.equal(width.circleOutline*zoom,1);
 }
 assert.throws(()=>terrainPreviewLineWidths(10,0),/Invalid/);
});
