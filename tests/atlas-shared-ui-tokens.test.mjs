import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";

const root=new URL("../",import.meta.url);
const manifest=JSON.parse(readFileSync(new URL("module.json",root),"utf8"));
const css=name=>readFileSync(new URL("styles/"+name,root),"utf8");

test("every stylesheet is shipped; tokens load first and components load last",()=>{
  const files=readdirSync(new URL("styles/",root)).filter(name=>name.endsWith(".css")).map(name=>"styles/"+name);
  for(const file of files)assert.ok(manifest.styles.includes(file),file+" must be listed in module.json");
  assert.equal(manifest.styles[0],"styles/atlas-tokens.css");
  assert.equal(manifest.styles.at(-1),"styles/atlas-components.css");
});

test("shared tokens hold the approved typography and control sizes",()=>{
  const tokens=css("atlas-tokens.css");
  const expected={
    "--atlas-font-family":"var(--font-body, inherit)",
    "--atlas-font-size-title":"16px",
    "--atlas-font-size-body":"13px",
    "--atlas-control-height":"32px",
    "--atlas-checkbox-size":"16px",
    "--atlas-number-input-width":"64px",
    "--atlas-swatch-width":"32px",
    "--atlas-slider-min-width":"96px",
    "--atlas-swatch-height":"32px",
    "--atlas-icon-button-size":"32px",
    "--atlas-tab-height":"36px",
    "--atlas-panel-padding":"16px",
    "--atlas-panel-radius":"7px",
    "--atlas-identity-tile-size":"48px",
    "--atlas-footer-padding":"8px",
    "--atlas-footer-gap":"8px"
  };
  for(const [name,value] of Object.entries(expected)){
    const match=tokens.match(new RegExp(name+":\\s*([^;]+);"));
    assert.ok(match,name+" must be defined");
    assert.equal(match[1].trim(),value,name);
  }
});

test("component layer consumes tokens instead of hard-coded sizes or fonts",()=>{
  const components=css("atlas-components.css").replace(/\/\*[\s\S]*?\*\//g,"");
  // (?!\s|...) stops \s* from backtracking to zero spaces and flagging var(...).
  assert.doesNotMatch(components,/font-family:\s*(?!\s|var\()/);
  assert.doesNotMatch(components,/(?<![-\w])font-size:\s*(?!\s|var\()(?!inherit)(?!1em)/);
  for(const token of ["--atlas-checkbox-size","--atlas-number-input-width","--atlas-swatch-width","--atlas-swatch-height","--atlas-control-height",
    "--atlas-icon-button-size","--atlas-tab-height","--atlas-tab-padding","--atlas-panel-padding","--atlas-panel-radius",
    "--atlas-identity-tile-size","--atlas-footer-padding","--atlas-footer-gap"])
    assert.ok(components.includes("var("+token+")"),"component layer must use "+token);
});

test("shared appearance rows stack, inline related controls wrap, and collapsed bars keep their clearance",()=>{
  const layout=css("atlas-layouts.css");
  assert.match(layout,/\.atlas-settings-rows\s*\{[^}]*grid-template-columns:minmax\(0,1fr\)/s);
  for(const group of ["atlas-settings-control-pair","atlas-settings-checklist"])
    assert.ok(layout.split("."+group+" {")[1]?.split("}")[0].includes("flex-wrap:wrap"));
  assert.match(css("atlas-layouts-sections.css"),/fieldset\[data-atlas-collapsed="true"\]\s*\{[^}]*min-height: 48px;[^}]*margin-block: 8px;/s);
});

test("all record windows use summarized collapsible bars and the one-row icon/size layout",()=>{
  const shared=css("atlas-layouts.css");
  const collapsible=css("atlas-layouts-sections.css");
  assert.match(shared,/\.atlas-settings-icon-size-row\s*\{[^}]*grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/s);
  assert.match(collapsible,/atlas-settings-section-summary/,
    "collapsed legends display live draft summaries");
  const source=name=>readFileSync(new URL("scripts/"+name,root),"utf8");
  for(const name of ["atlas-territory-settings.js","checkpoint-appearance-editor.js","road-appearance-settings.js"])
    assert.match(source(name),/setAppearanceSectionSummary/,
      name+" must expose a one-line summary from staged controls");
  assert.doesNotMatch(source("territory-icon-controls.js"),/Show icon to players/,
    "custom Territory icons expose explicit publication");
});

test("H33 Terrain pick reuses the native Road dock rather than independent CSS placement",()=>{
 const css=readFileSync(new URL("../styles/road-settings-dialog.css",import.meta.url),"utf8");
 assert.doesNotMatch(css,/data-atlas-side|atlas-canvas-pick-panel-/);
 const source=readFileSync(new URL("../scripts/scene-config.js",import.meta.url),"utf8");
 assert.match(source,/new AtlasRoadEditorDock/);
});
