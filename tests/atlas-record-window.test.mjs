import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

class NativeWindow{
  constructor(options){
    this.options=options;this.minimized=false;this.renderCount=0;this.frontCount=0;this.focusEvents=[];
    this.element={ownerDocument:{activeElement:null},focus:options=>{
      assert.equal(this.minimized,false,"Focus follows completion of native maximize");
      assert.deepEqual(options,{preventScroll:true});
      this.focusEvents.push("focus");
      this.element.ownerDocument.activeElement=this.element;
    },contains:target=>target===this.element};
  }
  async render(){this.renderCount++;return this;}
  async maximize(){await Promise.resolve();this.minimized=false;this.focusEvents.push("maximize");}
  bringToFront(){this.frontCount++;this.focusEvents.push("raise");}
  async close(){this._onClose?.();return this;}
}
globalThis.foundry={applications:{api:{ApplicationV2:NativeWindow}}};
globalThis.window={innerWidth:1200,innerHeight:900};
globalThis.game={user:{isGM:true}};
const {openAtlasCheckpointAppearanceEditor}=await import("../scripts/checkpoint-appearance-editor.js");
const {AtlasTravelPresetSettings}=await import("../scripts/travel-preset-settings.js");

test("H33 Map Marker settings reuse same record including during initial render and retain drafts",async()=>{
  const scene={id:"scene",getFlag:()=>null,canUserModify:()=>true};
  const options={scene,checkpointId:"marker-a"};
  const opening=openAtlasCheckpointAppearanceEditor(options);
  const pending=openAtlasCheckpointAppearanceEditor(options);
  const first=await opening;
  assert.equal(await pending,first);
  assert.equal(first.renderCount,1);
  first.activePage="Terrain";first.draft={name:"edited"};first.minimized=true;
  first.focusEvents.length=0;first.element.ownerDocument.activeElement=null;
  assert.equal(await openAtlasCheckpointAppearanceEditor(options),first);
  assert.equal(first.minimized,false);
  assert.equal(first.frontCount,2);
  assert.deepEqual(first.focusEvents,["maximize","raise","focus"]);
  assert.equal(first.element.ownerDocument.activeElement,first.element);
  assert.equal(await openAtlasCheckpointAppearanceEditor(options),first);
  assert.equal(first.frontCount,3);
  assert.deepEqual(first.focusEvents,["maximize","raise","focus","raise"],"Already focused window does not steal control focus");
  assert.deepEqual(first.draft,{name:"edited"});
  assert.equal(first.activePage,"Terrain");
  assert.equal(first.renderCount,1);
  const other=await openAtlasCheckpointAppearanceEditor({...options,checkpointId:"marker-b"});
  assert.notEqual(other,first);
  assert.notEqual(other.options.id,first.options.id);
  first._skipClosePrompt=true;
  await first.close();
  const reopened=await openAtlasCheckpointAppearanceEditor(options);
  assert.notEqual(reopened,first);
  assert.equal(reopened.renderCount,1);
  for(const app of [other,reopened]){app._skipClosePrompt=true;await app.close();}
});

test("H33 native Road Types menu and Atlas shortcut share the same draft and tab",async()=>{
  const first=new AtlasTravelPresetSettings();
  const opening=first.render(true);
  const second=new AtlasTravelPresetSettings();
  assert.equal(await second.render(true),first);
  await opening;
  first.activeCategory="water";first.appearanceForms=new Map([["water","draft"]]);first.minimized=true;
  first.focusEvents.length=0;first.element.ownerDocument.activeElement=null;
  assert.equal(await AtlasTravelPresetSettings.focusOpen(),first);
  assert.equal(first.minimized,false);
  assert.deepEqual(first.focusEvents,["maximize","raise","focus"]);
  assert.equal(first.activeCategory,"water");
  assert.equal(first.appearanceForms.get("water"),"draft");
  assert.equal(first.renderCount,1);
  await first.close();
  assert.equal(AtlasTravelPresetSettings.focusOpen(),null);
  assert.equal(await second.render(true),second);
  await second.close();
});

test("H33 main shared Road/Map Marker action uses record identity before constructing a draft",()=>{
  const source=readFileSync(new URL("../scripts/main.js",import.meta.url),"utf8");
  const road=source.slice(source.indexOf("async editRoadAppearance"),source.indexOf("async resetRoadAppearance"));
  assert.ok(road.includes('const roadDialogToken=`${scene.id}-${actual.id}`'));
  assert.ok(road.indexOf("focusOpenRoadSettingsWindow(roadDialogToken)")<road.indexOf("document.createElement"));
  const marker=source.slice(source.indexOf("editCheckpointAppearance(scene, checkpoint, refresh) {"),source.indexOf("async editCheckpoint(scene"));
  assert.ok(marker.includes("return openAtlasCheckpointAppearanceEditor("));
});

test("H34 shared entry points route to the record openers, including shortcut errors",()=>{
  const main=readFileSync(new URL("../scripts/main.js",import.meta.url),"utf8");
  const directory=readFileSync(new URL("../scripts/scene-config.js",import.meta.url),"utf8");
  const workspace=readFileSync(new URL("../scripts/atlas-scene-workspace.js",import.meta.url),"utf8");
  assert.match(main,/if \(checkpoint\) return roadActions\.editCheckpointAppearance/);
  assert.match(main,/if \(road\) return roadActions\.editRoadAppearance/);
  assert.match(main,/roadActions\.openRoadSettings=\(scene,road,refresh\)=>roadActions\.editRoadAppearance/);
  assert.match(directory,/actions\.editCheckpointAppearance\(scene,checkpoint,refresh\)/);
  assert.match(directory,/openAtlasRegionGenerator\(scene,road\.id,actions,refresh\)/);
  assert.match(main,/return openAtlasRegionGenerator\(scene,snapshot\.metadata\.roadId/);
  assert.match(workspace,/this\.actions\.openWorldPresetEditor\(kind\)/);
  assert.match(main,/const existing=Editor\.focusOpen\(\)/);
});
