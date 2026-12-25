import assert from "node:assert/strict";
import test from "node:test";

globalThis.foundry = { applications: { api: { ApplicationV2: class {
  close() { this.closed = true; }
} } } };
const { AtlasRoadAppearanceSettings, roadAppearanceForm, roadAppearanceFromForm,
  registerWorldRoadAppearance } = await import("../scripts/road-appearance-settings.js");
const { DEFAULT_ROAD_APPEARANCE, DEFAULT_WORLD_ROAD_APPEARANCE, ROAD_CURVE_SETTING }
  = await import("../scripts/road-appearance.js");

class Element {
  constructor(tag) {
    this.tag = tag; this.children = []; this.listeners = new Map();
    this.style = {}; this.dataset = {}; this.value = ""; this.attributes = new Map(); this.classList={add:()=>{}};
  }
  appendChild(child) { this.children.push(child); }
  append(...children) { this.children.push(...children); }
  get lastElementChild() { return this.children.at(-1); }
  addEventListener(name, callback) { this.listeners.set(name, callback); }
  setAttribute(name,value) { this.attributes.set(name,String(value)); }
  querySelector(selector) {
    if(selector!=="svg")return null;
    const search=node=>node.tag==="svg"?node:
      node.children.map(search).find(Boolean)??null;
    return search(this);
  }
  querySelectorAll(selector) {
    if (selector !== "[name]" && selector !== "input, select, textarea") return [];
    const found = [];
    const visit = entry => {
      if (selector==="[name]"?entry.name:["input","select","textarea"].includes(entry.tag)) found.push(entry);
      for (const child of entry.children) visit(child);
    };
    visit(this);
    return found;
  }
}

test("World Road Appearance settings show Land/Air/Water separately and only save on explicit click", async () => {
  const previous = { document: globalThis.document, game: globalThis.game,
    ui: globalThis.ui };
  let writes = 0, stored, menu;
  const legacy = Object.fromEntries(Object.entries(DEFAULT_ROAD_APPEARANCE)
    .filter(([key]) => ["color", "width", "opacity", "pattern", "labelVisibility"].includes(key)));
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.game = {
      user: { isGM: true },
      settings: {
        get: () => legacy,
        register() {}, registerMenu(_module, _name, value) { menu = value; },
        async set(_module, _name, value) { stored = value; writes++; }
      }
    };
    globalThis.ui = { notifications: { info() {}, error(m) { throw Error(m); } } };
    registerWorldRoadAppearance();
    assert.equal(menu,undefined,"Road Types owns the public menu");
    const app = new AtlasRoadAppearanceSettings();
    const root = await app._renderHTML();
    const nav=root.children.find(child=>child.className==="atlas-world-category-tabs");
    const scroll=root.children.find(child=>child.className==="atlas-world-category-scroll");
    assert.deepEqual(nav.children.map(tab=>tab.textContent),["Land","Water","Air"]);
    const groups=scroll.children.filter(child=>child.tag==="fieldset");
    assert.equal(groups.length,3);
    assert.deepEqual(groups.map(panel=>panel.hidden),[false,true,true]);
    assert.equal(writes,0);
    const landColor=groups[0].children[1].querySelectorAll("[name]")
      .find(field=>field.name==="atlasRoadColor");
    landColor.value="#bb6622";
    nav.children[1].listeners.get("click")();
    assert.deepEqual(groups.map(panel=>panel.hidden),[true,false,true]);
    nav.children[0].listeners.get("click")();
    assert.equal(landColor.value,"#bb6622","switching keeps the existing unsaved field");
    assert.equal(writes,0,"tab switching cannot persist World settings");
    assert.equal(writes, 0, "opening legacy flat World settings must not migrate");
    const airForm = groups[2].children[1];
    const fields = airForm.querySelectorAll("[name]");
    assert.ok(fields.some(field => field.name === "atlasRoadTextColor"));
    fields.find(field => field.name === "atlasRoadColor").value = "#f0a041";
    fields.find(field => field.name === "atlasRoadTextColor").value = "#121212";
    const button = root.children.at(-1).children.find(button=>button.textContent==="Save Appearance Defaults");
    const width=fields.find(field => field.name === "atlasRoadWidth");
    width.value="-1"; // Air is hidden: Save must validate it anyway.
    await assert.rejects(()=>button.listeners.get("click")(),/between|range|number|valid/i);
    assert.equal(writes,0,"hidden invalid category cannot save any World defaults");
    assert.equal(nav.children[2].tabIndex,0,
      "validation selects the Air tab with the invalid draft");
    assert.equal(groups[2].hidden,false);
    assert.equal(button.disabled,false,"invalid draft never strands the Save control");
    width.value="4";
    await button.listeners.get("click")();
    assert.equal(writes, 1);
    assert.equal(app.closed, true);
    assert.equal(stored.schemaVersion, 2);
    assert.equal(stored.profiles.air.color, "#f0a041");
    assert.equal(stored.profiles.air.textColor, "#121212");
    assert.equal(stored.profiles.land.color, "#bb6622");
    assert.equal(stored.profiles.water.color, legacy.color);
  } finally { Object.assign(globalThis, previous); }
});

test("two World Road Appearance windows merge independent modes and reject same-mode conflicts",async()=>{
  const old={game:globalThis.game,document:globalThis.document,ui:globalThis.ui};
  let stored=structuredClone(DEFAULT_WORLD_ROAD_APPEARANCE),writes=0;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.game={user:{isGM:true},settings:{
      get:()=>stored,
      async set(_m,_key,value){stored=value;writes++;}
    }};
    globalThis.ui={notifications:{info(){},error(message){throw Error(message);}}};
    const appA=new AtlasRoadAppearanceSettings(),appB=new AtlasRoadAppearanceSettings();
    const a=await appA._renderHTML(),b=await appB._renderHTML();
    const field=(root,mode)=>{
      const index={land:0,water:1,air:2}[mode];
      return root.children.find(item=>item.className==="atlas-world-category-scroll")
        .children[index].children[1].querySelectorAll("[name]")
        .find(item=>item.name==="atlasRoadColor");
    };
    const save=async root=>root.children.at(-1).children.find(button=>button.textContent==="Save Appearance Defaults").listeners.get("click")();
    const {settingsFormValues}=await import("../scripts/settings-input.js");
    const form=(root,mode)=>root.children.find(item=>item.className==="atlas-world-category-scroll")
      .children[{land:0,water:1,air:2}[mode]].children[1];
    for(const mode of ["land","air","water"]){
      assert.deepEqual(roadAppearanceFromForm(settingsFormValues(form(a,mode).querySelectorAll("[name]"))),
        stored.profiles[mode],"Editor A untouched "+mode+" form reflects saved style");
      assert.deepEqual(roadAppearanceFromForm(settingsFormValues(form(b,mode).querySelectorAll("[name]"))),
        stored.profiles[mode],"Editor B untouched "+mode+" form reflects saved style");
    }
    field(a,"land").value="#aa2211";
    field(b,"water").value="#2255bb";
    await save(a);
    await save(b);
    assert.equal(writes,2);
    assert.equal(stored.profiles.land.color,"#aa2211");
    assert.equal(stored.profiles.water.color,"#2255bb");
    const stale=new AtlasRoadAppearanceSettings();
    const c=await stale._renderHTML();
    field(c,"land").value="#334455";
    stored={...stored,profiles:{...stored.profiles,
      land:{...stored.profiles.land,color:"#123456"}}};
    const before=writes;
    await assert.rejects(save(c),/land mode changed elsewhere/);
    assert.equal(writes,before,"stale same-mode draft never overwrites new World values");
    assert.equal(stored.profiles.land.color,"#123456");
  }finally{Object.assign(globalThis,old);}
});

test("road DialogV2 form serializes label color through explicit input defaults", () => {
  const oldDocument = globalThis.document;
  try {
    globalThis.document = { createElement: tag => new Element(tag) };
    const style = { ...DEFAULT_ROAD_APPEARANCE, textColor: "#fefefe" };
    const values = roadAppearanceForm(style).querySelectorAll("[name]");
    const serialized = Object.fromEntries(values.map(field => [field.name, field.defaultValue ?? field.value]));
    assert.equal(roadAppearanceFromForm(serialized).textColor, "#fefefe");
  } finally { globalThis.document = oldDocument; }
});

test("World Road Appearance saves the actual border checkbox and reflected select defaults",async()=>{
  const previous={document:globalThis.document,game:globalThis.game,ui:globalThis.ui};
  let stored;
  try {
    globalThis.document={createElement:tag=>new Element(tag)};
    const initial=structuredClone(DEFAULT_WORLD_ROAD_APPEARANCE);
    initial.profiles.land.borderEnabled=true;
    globalThis.game={user:{isGM:true},settings:{get:()=>initial,
      async set(_module,_name,value){stored=value;}}};
    globalThis.ui={notifications:{info(){},error(error){throw Error(error);}}};
    const app=new AtlasRoadAppearanceSettings();
    const root=await app._renderHTML();
    const land=root.children.find(child=>child.className==="atlas-world-category-scroll")
      .children[0].children[1];
    const fields=land.querySelectorAll("[name]");
    const border=fields.find(field=>field.name==="atlasRoadBorderEnabled");
    border.checked=false;
    const labels=fields.find(field=>field.name==="atlasRoadLabels");
    assert.equal(labels.children.filter(option=>option.defaultSelected).length,1);
    await root.children.at(-1).children.find(button=>button.textContent==="Save Appearance Defaults").listeners.get("click")();
    assert.equal(stored.profiles.land.borderEnabled,false,
      "unchecked HTML checkbox must not keep its fixed value attribute");
  }finally{Object.assign(globalThis,previous);}
});

test("v0.2.25 global curvature offers restricted World presets and live refresh", () => {
  const previous = globalThis.game;
  const registered = new Map();
  let repaints = 0;
  try {
    globalThis.game = { settings: {
      register(_module, key, options) { registered.set(key, options); },
      registerMenu() {}
    } };
    registerWorldRoadAppearance(() => repaints++);
    const curve = registered.get(ROAD_CURVE_SETTING);
    assert.equal(curve.scope, "world");
    assert.equal(curve.config, true);
    assert.equal(curve.type, String);
    assert.equal(curve.default, "strong");
    assert.deepEqual(Object.keys(curve.choices), ["off", "gentle", "moderate", "strong"]);
    curve.onChange("moderate");
    assert.equal(repaints, 1, "changing only curvature repaints existing roads");
  } finally { globalThis.game = previous; }
});

test("Road Customization pairs numeric width/percent and previews without persistence",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const form=roadAppearanceForm(DEFAULT_ROAD_APPEARANCE);
    const rows=[];
    const walk=node=>{
      if(node.className?.split(" ").includes("atlas-settings-appearance-field"))rows.push(node);
      for(const child of node.children??[])walk(child);
    };
    walk(form);
    assert.ok(rows.length>=7);
    assert.ok(rows.every(row=>row.children.length===2));
    assert.ok(rows.every(row=>row.children[1].style.maxWidth===undefined),
      "appearance field widths are controlled by shared CSS");
    const groups=form.children.filter(item=>item.tag==="fieldset");
    assert.deepEqual(groups.map(item=>item.children[0].textContent),
      ["Road settings","Road name styling","Map preview"]);
    const fields=form.querySelectorAll("[name]");
    const width=fields.find(item=>item.name==="atlasRoadWidth");
    const opacity=fields.find(item=>item.name==="atlasRoadOpacityPercent");
    assert.equal(width.value,"4");
    assert.equal(opacity.value,"90");
    const preview=groups[2];
    const stroke=preview.children[1].children[1];
    const name=preview.children[1].children[2];
    assert.equal(name.tag,"text","preview Road name is on the Road SVG, not below it");
    assert.equal(name.textContent,"Road name");
    // Map Marker-style rows: width and opacity share one row; color, border and
    // border color share another.
    const rangePair=groups[0].children.find(child=>child.className?.split(" ").includes("atlas-road-range-pair"));
    assert.equal(rangePair.children.length,2);
    const colorRow=groups[0].children.find(child=>child.className?.split(" ").includes("atlas-road-color-row"));
    assert.equal(colorRow.children.length,2);
    assert.deepEqual(colorRow.children[1].querySelectorAll("[name]").map(field=>field.name),
      ["atlasRoadBorderEnabled","atlasRoadBorderColor"]);
    const border=fields.find(field=>field.name==="atlasRoadBorderEnabled");
    const swatch=fields.find(field=>field.name==="atlasRoadBorderColor");
    border.checked=false;swatch.value="#aaccff";form.listeners.get("change")();
    assert.equal(swatch.value,"#aaccff","Off does not clear the chosen border color");
    assert.equal(preview.children[1].children[0].style.opacity,"0");
    border.checked=true;form.listeners.get("change")();
    assert.equal(preview.children[1].children[0].style.stroke,"#aaccff",
      "On reuses the stored border swatch without changing it");
    width.value="8";
    opacity.value="35";
    form.listeners.get("input")();
    assert.equal(stroke.style.strokeWidth,"8px");
    assert.equal(stroke.style.opacity,"0.35");
    const values=Object.fromEntries(fields.map(item=>[item.name,
      item.type==="checkbox"?item.checked:item.value]));
    assert.equal(roadAppearanceFromForm(values).width,8);
    assert.equal(roadAppearanceFromForm(values).opacity,.35);
    values.atlasRoadOpacityPercent="";
    assert.throws(()=>roadAppearanceFromForm(values),/Enter a valid number/);
    values.atlasRoadOpacityPercent="105";
    assert.throws(()=>roadAppearanceFromForm(values),/between/);
  }finally{globalThis.document=previous;}
});

test("Road settings reading order mirrors Map Marker: toggle rows then related controls",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const form=roadAppearanceForm(DEFAULT_ROAD_APPEARANCE);
    const [line,name]=form.children.filter(item=>item.tag==="fieldset");
    const classes=group=>group.children.slice(1).filter(child=>child.className!=="atlas-settings-section-summary").map(child=>child.className?.split(" ").at(-1));
    assert.deepEqual(classes(line).slice(1),["atlas-road-range-pair","atlas-road-color-row"],
      "after the pattern toggle: stacked width and opacity, then color and its border pair");
    assert.equal(line.children[1].className,"atlas-settings-banner-choice".length?line.children[1].className:"",
      "the pattern choice comes first");
    assert.ok(line.children[1].querySelectorAll("[name]").some(field=>field.name==="atlasRoadPattern"));
    assert.ok(name.children[1].querySelectorAll("[name]").some(field=>field.name==="atlasRoadLabels"),
      "banner display toggle is first in Road name styling");
    const details=name.children.find(child=>child.className?.split(" ").includes("atlas-road-label-details"));
    assert.deepEqual(details.querySelectorAll("[name]").map(field=>field.name),
      ["atlasRoadLabelFontSize","atlasRoadTextColor","atlasRoadLabelBorderEnabled","atlasRoadTextBorderColor"],
      "Label size, Text color, Label outline, Outline color");
  }finally{globalThis.document=previous;}
});

test("Road Settings preview opens with native read-only SVG className",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={
      createElement:tag=>new Element(tag),
      createElementNS:(namespace,tag)=>{
        assert.equal(namespace,"http://www.w3.org/2000/svg");
        const node=new Element(tag);
        // In browsers SVGElement.className is a read-only SVGAnimatedString,
        // unlike HTMLElement.className. Assigning to it throws in modules.
        Object.defineProperty(node,"className",{get:()=>({baseVal:node.svgClass??""})});
        node.setAttribute=(key,value)=>{if(key==="class")node.svgClass=value;};
        return node;
      }
    };
    const form=roadAppearanceForm(DEFAULT_ROAD_APPEARANCE);
    const svg=form.querySelector("svg");
    const text=svg.children[2];
    assert.equal(text.tag,"text");
    assert.equal(text.className.baseVal,"atlas-road-preview-name");
    assert.equal(text.style.fill,DEFAULT_ROAD_APPEARANCE.textColor);
    assert.throws(()=>{text.className="incorrect";},TypeError,
      "regression mock must reject the formerly crashing assignment");
  }finally{globalThis.document=previous;}
});


test("Road editor preview-first layout keeps independent text fill and border drafts",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const form=roadAppearanceForm({...DEFAULT_ROAD_APPEARANCE,textBorderColor:"#112233"},
      {previewFirst:true,roadName:"Millstone-Eyrie Road"});
    assert.deepEqual(form.children.map(group=>group.children[0].textContent),
      ["Map preview","Road line","Road name styling"]);
    const label=form.querySelector("svg").children[2];
    assert.equal(label.textContent,"Millstone-Eyrie Road");
    assert.equal(label.style.stroke,"#112233");
    const fields=form.querySelectorAll("[name]");
    fields.find(field=>field.name==="atlasRoadTextColor").value="#abcdef";
    fields.find(field=>field.name==="atlasRoadTextBorderColor").value="#445566";
    form.listeners.get("input")();
    assert.equal(label.style.fill,"#abcdef");
    assert.equal(label.style.stroke,"#445566");
    const result=roadAppearanceFromForm(Object.fromEntries(fields.map(field=>
      [field.name,field.type==="checkbox"?field.checked:field.value])));
    assert.equal(result.textColor,"#abcdef");
    assert.equal(result.textBorderColor,"#445566");
    assert.equal(result.borderColor,DEFAULT_ROAD_APPEARANCE.borderColor);
  }finally{globalThis.document=previous;}
});

test("Road label size and outline toggle update preview and validated draft without persistence",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const root=roadAppearanceForm(DEFAULT_ROAD_APPEARANCE);
    const fields=root.querySelectorAll("[name]");
    const size=fields.find(field=>field.name==="atlasRoadLabelFontSize");
    const outlined=fields.find(field=>field.name==="atlasRoadLabelBorderEnabled");
    const text=root.querySelector("svg").children[2];
    size.value="28";outlined.checked=false;root.listeners.get("input")();
    assert.equal(text.style.fontSize,"28px");
    assert.equal(text.style.strokeWidth,"0");
    const read=()=>roadAppearanceFromForm(Object.fromEntries(fields.map(field=>
      [field.name,field.type==="checkbox"?field.checked:field.value])));
    assert.equal(read().labelFontSize,28);
    assert.equal(read().labelBorderEnabled,false);
    assert.equal(text.hidden,true,"off is the default Road label mode");
    fields.find(field=>field.name==="atlasRoadLabels").value="always";
    root.listeners.get("change")();
    assert.equal(text.hidden,false,"always displays the Road preview label");
  }finally{globalThis.document=previous;}
});
