import assert from "node:assert/strict";
import test from "node:test";
import {resolveCheckpointAppearance,checkpointLabelCanvasSize,checkpointCanvasSize}
  from "../scripts/checkpoint-appearance.js";

test("legacy checkpoint labels receive a safe default size",()=>{
  const legacy=resolveCheckpointAppearance(null);
  delete legacy.labelFontSize;
  assert.equal(resolveCheckpointAppearance(legacy).labelFontSize,16);
});

test("checkpoint label and icon scale together without losing custom label color",()=>{
  const style=resolveCheckpointAppearance({...resolveCheckpointAppearance(null),
    size:24,labelFontSize:12,textColor:"#123456"});
  assert.equal(style.textColor,"#123456");
  assert.equal(checkpointLabelCanvasSize(style,1),12);
  for(const zoom of [.2,1,3])
    assert.equal(checkpointLabelCanvasSize(style,zoom),checkpointCanvasSize(style.size,zoom)/2);
  assert.throws(()=>resolveCheckpointAppearance({...style,labelFontSize:41}),/label size/);
});

test("label outline is independently validated and legacy records remain unchanged",async()=>{
  const {checkpointLabelBorder,checkpointLabelTextShadow,validateCheckpointAppearance,DEFAULT_CHECKPOINT_APPEARANCE}=await import("../scripts/checkpoint-appearance.js");
  const legacy={...DEFAULT_CHECKPOINT_APPEARANCE};
  assert.deepEqual(checkpointLabelBorder(legacy),{enabled:true,color:"#000000"});
  assert.deepEqual(validateCheckpointAppearance(legacy),legacy);
  const next=validateCheckpointAppearance({...legacy,labelBorderEnabled:false,labelBorderColor:"#aa33cc"});
  assert.deepEqual(checkpointLabelBorder(next),{enabled:false,color:"#aa33cc"});
  assert.equal(checkpointLabelTextShadow(next),"none");
  assert.throws(()=>validateCheckpointAppearance({...legacy,labelBorderEnabled:"false"}));
  assert.throws(()=>validateCheckpointAppearance({...legacy,labelBorderColor:"red"}));
});
