import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=name=>readFileSync(new URL("../styles/"+name,import.meta.url),"utf8");
const js=name=>readFileSync(new URL("../scripts/"+name,import.meta.url),"utf8");
test("Atlas record windows share a scoped font family and baseline size",()=>{
  const shared=css("atlas-cartography.css");
  assert.match(shared,/--atlas-ui-font:system-ui,sans-serif/);
  assert.match(shared,/--atlas-ui-size:13px/);
  assert.match(shared,/\.atlas-road-settings-tabs,\.atlas-territory-settings-tabs/);
  for(const file of ["atlas-scene-workspace.css","atlas-manual-fog.css","atlas-journey-journal.css","atlas-announcements.css"])
    assert.match(css(file),/font-family:var\(--atlas-ui-font,system-ui,sans-serif\)/,
      file+" must follow the shared Atlas base family");
  assert.match(css("atlas-marker-editor.css"),/font-family:system-ui,sans-serif;font-size:13px/,
    "Map Marker remains the accepted base scale");
});
test("Road and Territory record headers, tabs and footers match Map Marker structure",()=>{
  const road=css("road-settings-dialog.css");
  const territory=css("atlas-territory-settings.css");
  assert.match(road,/\.atlas-road-settings-heading h3 \{\s*margin:0;font-size:1\.35rem/);
  assert.match(road,/\.atlas-road-settings-tabs \{\s*padding:4px;margin:0 16px 12px/);
  assert.match(road,/\.atlas-road-detail-card > legend \{\s*position:absolute/,
    "redundant Details legend is visually hidden, retaining its accessible fieldset label");
  assert.match(road,/\.form-footer \{\s*display:flex;align-items:center;flex-wrap:wrap;gap:8px;\s*margin:4px 16px 12px;padding:8px;border:0;border-radius:6px;\s*background:var\(--atlas-marker-panel\)/);
  assert.match(territory,/\.window-content \{\s*padding:0;min-height:0;overflow:hidden/);
  assert.match(territory,/\.atlas-territory-header-controls \.atlas-marker-labeled-action \{\s*display:inline-flex/);
  assert.match(territory,/\.atlas-territory-overflow:popover-open \{display:grid;\}/);
});
test("Record overflow menus retain labels without redundant visible descriptions",()=>{
  for(const file of ["main.js","checkpoint-appearance-editor.js","atlas-territory-settings.js"]){
    const source=js(file);
    assert.doesNotMatch(source,/Requires confirmation\. Review connected Map Markers before deleting/);
    assert.doesNotMatch(source,/Requires confirmation; review connected Roads and Journey links/);
  }
  const territory=js("atlas-territory-settings.js");
  assert.match(territory,/overflow\.popover="auto"/);
  assert.match(territory,/overflowToggle\.popoverTargetElement=overflow/);
});
