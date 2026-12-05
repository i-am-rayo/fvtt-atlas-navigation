import test from "node:test";
import assert from "node:assert/strict";

// Minimal reflected-attribute DOM stub: DialogV2 serializes the supplied
// HTMLElement to markup, rather than reusing the original node.
class ElementStub {
  constructor(tag) {
    this.tag = tag;
    this.attributes = [];
    this.dataset={};
    this.classList={add:name=>{this.className=(this.className??"")+" "+name;}};
    this.children = [];
    this.style = {};
    Object.defineProperty(this.style, "cssText", {
      set: value => this.setAttribute("style", value)
    });
  }

  setAttribute(name, value) {
    const existing = this.attributes.find(attr => attr.name === name);
    if (existing) existing.value = String(value);
    else this.attributes.push({ name, value: String(value) });
  }

  getAttribute(name) {
    return this.attributes.find(attr => attr.name === name)?.value ?? null;
  }

  set textContent(value) { this.text = String(value); }
  get name(){return this.getAttribute("name");}
  get type(){return this.getAttribute("type");}
  get value(){return this.liveValue??this.getAttribute("value")??"";}
  get checked(){return this.liveChecked??this.getAttribute("checked")!==null;}
  set checked(value){this.liveChecked=Boolean(value);}
  querySelector(){return null;}
  querySelectorAll(selector){
    const children=this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]);
    return selector==="[name]"?children.filter(child=>child.name):[];
  }
  set name(value) { this.setAttribute("name", value); }
  set required(value) { if (value) this.setAttribute("required", ""); }
  set maxLength(value) { this.setAttribute("maxlength", value); }
  set defaultValue(value) { this.setAttribute("value", value); }
  set defaultSelected(value) { if (value) this.setAttribute("selected", ""); }
  set defaultChecked(value) { if (value) this.setAttribute("checked", ""); }
  set type(value) { this.setAttribute("type", value); }
  set step(value) { this.setAttribute("step", value); }
  set min(value) { this.setAttribute("min", value); }
  set max(value) { this.setAttribute("max", value); }
  set value(value) {
    // The live value of an input is not its serialized HTML default value.
    if (this.tag === "option") this.setAttribute("value", value);
    else this.liveValue = String(value);
  }

  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(name,handler) { (this.listeners??=new Map()).set(name,handler); }
}

function namedField(parent, name) {
  const queue = [parent];
  while (queue.length) {
    const current = queue.shift();
    if (current.getAttribute("name") === name) return current;
    queue.push(...current.children);
  }
  throw new Error("Missing dialog field " + name);
}

test("Add and Edit use plain v14 DialogV2 content and persist serialized form defaults", async () => {
  const seen = [];
  globalThis.document = { createElement: tag => new ElementStub(tag) };
  globalThis.game = { user: { isGM: true }, i18n: {localize: s=>s} };
  class CostModel {
    static schema = { fields: { difficulties: {} } };
    constructor(data) { this.data = data; }
    validate() {return true;}
    toObject() {return this.data;}
  }
  globalThis.CONFIG = {
    RegionBehavior: {dataModels: {modifyMovementCost: CostModel}},
    Token: {movement: {actions: {
      walk:{label:"Walk"}, fly:{label:"Fly"}, burrow:{label:"Burrow"}
    }}}
  };
  globalThis.foundry = {
    applications: { api: {
      ApplicationV2: class {},
      DialogV2: { input: async ({ content }) => {
        assert.equal(content.tag, "div");
        assert.equal(content.attributes.length, 0,
          "Foundry v14 rejects attributes on the outermost dialog content div");
        seen.push(content);
        return null; // Cancel: no changes to world settings.
      } }
    } }
  };

  const { AtlasTravelPresetSettings } = await import("../scripts/travel-preset-settings.js");
  const settings = new AtlasTravelPresetSettings();

  await settings._editPreset({ id: "existing", mode: "air",
    name: "Rock & Ridge <North>", movementCostMultiplier: 1.75 });
  assert.equal(namedField(seen[0], "presetName").getAttribute("value"),
    "Rock & Ridge <North>");
  assert.equal(namedField(seen[0], "presetCost").getAttribute("value"), "1.75");
  assert.equal(namedField(seen[0], "presetColor").getAttribute("value"), "#869AC8");
  const editMode = namedField(seen[0], "presetMode");
  assert.equal(editMode.children.find(option => option.getAttribute("selected") !== null)
    .getAttribute("value"), "air");

  await settings._editPreset({ id: "mode", mode: "land", name: "Stone",
    movementCostMultiplier: 1, movementCosts:{walk:0.75,burrow:2.25},
    color:"#2288AA" });
  assert.equal(namedField(seen[1], "atlasPerMode").getAttribute("checked"), "");
  assert.equal(namedField(seen[1], "presetColor").getAttribute("value"), "#2288AA");
  assert.equal(namedField(seen[1], "atlasAction_walk").getAttribute("checked"), "");
  assert.equal(namedField(seen[1], "atlasAction_burrow").getAttribute("checked"), "");
  assert.equal(namedField(seen[1], "atlasAction_fly").getAttribute("checked"), null);
  assert.equal(namedField(seen[1], "atlasCost_walk").getAttribute("value"), "0.75");
  assert.equal(namedField(seen[1], "atlasCost_burrow").getAttribute("value"), "2.25");

  await settings._editPreset({ id: "fractional", mode: "water", name: "Custom",
    movementCostMultiplier: 1, movementCosts:{walk:1.1} });
  assert.equal(namedField(seen[2], "atlasCost_walk").tag, "input");
  assert.equal(namedField(seen[2], "atlasCost_walk").getAttribute("value"), "1.1");
  await settings._editPreset(null, "water");
  assert.equal(namedField(seen[3], "presetName").getAttribute("value"), "");
  assert.equal(namedField(seen[3], "presetCost").getAttribute("value"), "1");
  assert.equal(namedField(seen[3], "presetColor").getAttribute("value"), "#4B9FBF");
  const addMode = namedField(seen[3], "presetMode");
  assert.equal(addMode.children.find(option => option.getAttribute("selected") !== null)
    .getAttribute("value"), "water");
});

test("Surface Preset editors merge unrelated IDs and reject stale same-preset saves",async()=>{
  const old={document:globalThis.document,game:globalThis.game,
    foundry:globalThis.foundry,ui:globalThis.ui};
  try{
    const {defaultTravelPresets,validateTravelPresets}=await import("../scripts/travel-preset-model.js");
    const {AtlasTravelPresetSettings,readWorldTravelPresets}=
      await import("../scripts/travel-preset-settings.js");
    let stored=validateTravelPresets(defaultTravelPresets()),writes=0;
    let nextName="Updated";
    globalThis.document={createElement:tag=>new ElementStub(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:value=>value},settings:{
      get:(_module,key)=>key==="roadAppearanceDefaults"?
        {schemaVersion:2,profiles:Object.fromEntries(["land","water","air"].map(mode=>[mode,{
          color:"#35c9ef",borderColor:"#1c1c1c",borderEnabled:false,width:4,
          opacity:.9,pattern:"solid",labelVisibility:"off",textColor:"#ffffff"
        }]))}:stored,
      async set(_module,_key,value){stored=value;writes++;}
    }};
    globalThis.foundry={applications:{api:{ApplicationV2:class{},
      DialogV2:{input:async()=>({
        presetCost:"1.5",presetMode:active.mode,presetName:nextName,
        presetColor:active.color,atlasPerMode:false
      })}}},utils:{randomID:()=> "new-unit-id"}};
    globalThis.ui={notifications:{info(){},error(message){throw Error(message);}}};
    const app=new AtlasTravelPresetSettings();app.render=async()=>{};
    const first=readWorldTravelPresets().presets[0];
    const second=readWorldTravelPresets().presets[1];
    let active=first;nextName="First New";await app._editPreset(first);
    active=second;nextName="Second New";await app._editPreset(second);
    assert.equal(writes,2);
    assert.equal(stored.presets.find(p=>p.id===first.id).name,"First New");
    assert.equal(stored.presets.find(p=>p.id===second.id).name,"Second New");
    const stale=readWorldTravelPresets().presets.find(p=>p.id===first.id);
    stored={...stored,presets:stored.presets.map(p=>p.id===first.id?
      {...p,name:"External Save"}:p)};
    active=first;nextName="Stale Overwrite";
    await assert.rejects(()=>app._editPreset(stale),/changed elsewhere/);
    assert.equal(writes,2);
    assert.equal(stored.presets.find(p=>p.id===first.id).name,"External Save");
  }finally{Object.assign(globalThis,old);}
});

test("Road Types tabs preserve mode, Water subgroups and legend Add without writes",async()=>{
  const previous={document:globalThis.document,game:globalThis.game};
  let writes=0;
  try{
    globalThis.document={createElement:tag=>new ElementStub(tag)};
    globalThis.game={user:{isGM:true},settings:{
      get:()=>undefined,async set(){writes++;}
    }};
    const {AtlasTravelPresetSettings}=await import("../scripts/travel-preset-settings.js");
    const app=new AtlasTravelPresetSettings();
    const root=await app._renderHTML();
    const nav=root.children[0],view=root.children[1],scroll=root.children[2];
    assert.equal(view.children[1].getAttribute("aria-label"),"Road Types view");
    assert.equal(nav.getAttribute("role"),"tablist");
    assert.deepEqual(nav.children.map(tab=>tab.text),["Land","Water","Air"]);
    assert.equal(scroll.children.length,3);
    assert.deepEqual(scroll.children.map(panel=>panel.hidden),[false,true,true]);
    assert.equal(writes,0,"opening the catalog must not write or migrate");
    const landLegend=scroll.children[0].children[1].children[0].children[0];
    assert.equal(landLegend.children[0].text,"Road types");
    assert.equal(landLegend.children[1].getAttribute("aria-label"),"Add Land Road type");
    const calls=[];
    app._editPreset=async(preset,mode)=>{calls.push([preset,mode]);};
    await landLegend.children[1].listeners.get("click")();
    assert.deepEqual(calls,[[null,"land"]],"legend Add uses current category");
    nav.children[1].listeners.get("click")();
    assert.equal(app.activeCategory,"water");
    assert.deepEqual(scroll.children.map(panel=>panel.hidden),[true,false,true]);
    const water=scroll.children[1].children[1].children[0];
    const subgroupTitles=water.children.flatMap(child=>
      child.tag==="section"?child.children.filter(x=>x.tag==="h4").map(x=>x.text):[]);
    assert.equal(subgroupTitles.length,0,"New World Water categories are single properties");
    await water.children[0].children[1].listeners.get("click")();
    assert.deepEqual(calls.at(-1),[null,"water"]);
    const reopened=await app._renderHTML();
    assert.equal(reopened.children[0].children[1].getAttribute("aria-selected"),"true",
      "add/edit/delete rerenders retain the active Water category");
    assert.equal(writes,0,"tabs and Add invocation do not auto-save World settings");
  }finally{Object.assign(globalThis,previous);}
});

test("Road Types editor limits changes to Travel/Classification and supports distinct views",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../scripts/travel-preset-settings.js",import.meta.url),"utf8");
 for(const text of ["Travel","Classification","atlasPresetGroup","atlasPresetVariant","atlasPresetRank","atlas-road-types-appearance","atlas-road-types-terrain"])
   assert.ok(source.includes(text),text);
 assert.doesNotMatch(source,/atlasTypeLook|mapLook=node/);
 assert.match(source,/roadTypeUsage\(existing\.id\)/);
});
