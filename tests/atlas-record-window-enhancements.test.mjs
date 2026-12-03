import test from "node:test";
import assert from "node:assert/strict";
import {
  ATLAS_RECORD_WINDOW, applyRecordWindowDefaults, collapseStateKey,
  enhanceAppearanceSections, initialCollapsed, isRecordWindowId, isTransparentColor,
  recordWindowSize, windowKind
} from "../scripts/atlas-record-window-enhancements.js";

test("Road, Map Marker and Territory settings share one default window size",()=>{
  const calls=[];
  const app=id=>({id,setPosition:size=>calls.push([id,size])});
  for(const id of ["fvtt-atlas-road-settings-abc","fvtt-atlas-map-marker-settings-abc-def","fvtt-atlas-territory-settings-scene-region"])
    assert.equal(applyRecordWindowDefaults(app(id),{isFirstRender:true}),true,id);
  assert.equal(calls.length,3);
  for(const [,size] of calls)assert.deepEqual(size,recordWindowSize());
  assert.equal(recordWindowSize({width:2000,height:1500}).width,ATLAS_RECORD_WINDOW.width);
  assert.equal(recordWindowSize({width:2000,height:1500}).height,ATLAS_RECORD_WINDOW.height);
});

test("window defaults never reset a window the GM already resized or unrelated windows",()=>{
  const app={id:"fvtt-atlas-road-settings-abc",setPosition(){throw Error("must not resize");}};
  assert.equal(applyRecordWindowDefaults(app,{isFirstRender:false}),false);
  assert.equal(applyRecordWindowDefaults({id:"fvtt-atlas-road-appearance",setPosition(){throw Error("no");}},{isFirstRender:true}),false);
  assert.equal(isRecordWindowId("fvtt-atlas-layers"),false);
});

test("window size is clamped to small viewports",()=>{
  const size=recordWindowSize({width:500,height:600});
  assert.equal(size.width,460);
  assert.equal(size.height,540);
});

test("collapsible sections are remembered per window kind and section title",()=>{
  assert.equal(windowKind("fvtt-atlas-road-settings-abc"),"road");
  assert.equal(windowKind("fvtt-atlas-map-marker-settings-abc-def"),"map-marker");
  assert.equal(windowKind("fvtt-atlas-territory-settings-scene-region"),"territory");
  assert.equal(windowKind("fvtt-atlas-road-appearance"),null);
  assert.equal(windowKind(undefined),null);
  assert.equal(collapseStateKey("road","  Road Line "),"road:road line");
  assert.notEqual(collapseStateKey("road","Banner"),collapseStateKey("map-marker","Banner"));
});

test("sections start open when creating, closed when editing, and a remembered choice wins when editing",()=>{
  assert.equal(initialCollapsed({mode:"create"}),false);
  assert.equal(initialCollapsed({mode:"create",remembered:true}),false,"creating always opens everything");
  assert.equal(initialCollapsed({mode:"edit"}),true,"editing starts closed");
  assert.equal(initialCollapsed({mode:"edit",remembered:false}),false,"remembered open stays open");
  assert.equal(initialCollapsed({mode:"edit",remembered:true}),true);
  assert.equal(initialCollapsed({}),false,"unknown mode never hides anything unasked");
  assert.equal(initialCollapsed({remembered:true}),true);
  assert.equal(initialCollapsed(),false);
});

test("the frozen preview takes the first opaque background above it",()=>{
  assert.equal(isTransparentColor("rgba(0, 0, 0, 0)"),true);
  assert.equal(isTransparentColor("transparent"),true);
  assert.equal(isTransparentColor(""),true);
  assert.equal(isTransparentColor(undefined),true);
  assert.equal(isTransparentColor("rgb(15, 26, 43)"),false);
  assert.equal(isTransparentColor("rgba(15, 26, 43, 0.5)"),false);
  assert.equal(isTransparentColor("rgb(15 26 43 / 0)"),true);
});

test("section enhancement ignores missing or unrelated roots",()=>{
  assert.equal(enhanceAppearanceSections(null,"road"),0);
  assert.equal(enhanceAppearanceSections({},"road"),0);
  assert.equal(enhanceAppearanceSections({querySelectorAll:()=>[]},null),0);
  assert.equal(enhanceAppearanceSections({querySelectorAll:()=>[]},"road"),0);
});
