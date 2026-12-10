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
    if(selector==="[name]")return children.filter(child=>child.name);
    if(selector==="button")return children.filter(child=>child.tag==="button");
    return [];
  }
  set name(value) { this.setAttribute("name", value); }
  set required(value) { if (value) this.setAttribute("required", ""); }
  set maxLength(value) { this.setAttribute("maxlength", value); }
  set placeholder(value) { this.setAttribute("placeholder", value); }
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

test("Add/Edit Road type uses six ordered fields and a standard bounded dialog",async()=>{
  const old={document:globalThis.document,game:globalThis.game,
    foundry:globalThis.foundry};
  const seen=[];
  try{
    globalThis.document={createElement:tag=>new ElementStub(tag)};
    globalThis.game={user:{isGM:true},i18n:{localize:s=>s},
      scenes:[],settings:{get:()=>undefined}};
    globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:class{
      static schema={fields:{difficulties:{}}};
      constructor(data){this.data=data;}
      validate(){return true;}
      toObject(){return this.data;}
    }}},Token:{movement:{actions:{
      walk:{label:"Walk"},fly:{label:"Fly"},swim:{label:"Swim"},
      burrow:{label:"Burrow"}
    }}}};
    globalThis.foundry={applications:{api:{ApplicationV2:class{},
      DialogV2:{wait:async opts=>{seen.push(opts);return null;}}}}};
    const {AtlasTravelPresetSettings}=await import("../scripts/travel-preset-settings.js");
    const app=new AtlasTravelPresetSettings();
    const existing={id:"existing",mode:"air",name:"Calm Air",group:"Air",
      variant:"Calm",rank:0,color:"#869AC8",movementCosts:{walk:1.13},
      movementCostMultiplier:1.75};
    await app._editPreset(existing);
    await app._editPreset(null,"water");
    assert.deepEqual(seen.map(config=>config.window.title),
      ["Edit Road type","Add Road type"]);
    for(const [index,config] of seen.entries()){
      assert.equal(config.content.tag,"div");
      assert.equal(config.content.attributes.length,0,
        "Foundry v14 dialog must receive a plain wrapper");
      assert.equal(config.position.height,700);
      assert.deepEqual(config.buttons.map(button=>button.label),
        ["Cancel","Save Road type"]);
      const editor=config.content.children[0];
      const labels=editor.children.map(child=>
        child.children.find?.(node=>node.className==="atlas-settings-caption")?.text)
        .filter(Boolean);
      assert.deepEqual(labels,["Category","Environment","Road type","Name shown","Terrain colour"]);
      assert.equal(editor.children.some(child=>child.className==="atlas-road-type-choice-row"),false,
        "Environment and Road type each need their own full-width row");
      const customEnv=editor.children.find(child=>
        child.className==="atlas-road-type-custom-environment-row");
      const customVariant=editor.children.find(child=>
        child.className==="atlas-road-type-custom-variant-row");
      assert.equal(customEnv.children[0].getAttribute("placeholder"),
        "Enter environment name");
      assert.equal(customVariant.children[0].getAttribute("placeholder"),
        "Enter road type name");
      assert.equal(customVariant.children[1].children[0].text,"Place after");
      assert.equal(editor.querySelectorAll("[name]").some?.(node=>node.name==="presetCost"),
        false,"legacy all-actions multiplier is not available");
    }
    const first=seen[0].content;
    assert.equal(namedField(first,"presetColor").getAttribute("value"),"#869AC8");
    assert.equal(first.querySelectorAll("[name]").filter(node=>
      node.name?.startsWith("atlasAction_")).length,0,
      "Override checkboxes are removed");
    assert.equal(namedField(first,"atlasCost_walk").getAttribute("value"),"1.13");
    assert.equal(namedField(first,"atlasCost_fly").getAttribute("value"),"1.00",
      "missing historical action must render neutral without writing");
    assert.equal(namedField(seen[1].content,"presetColor").getAttribute("value"),"#4B9FBF");
    assert.equal(namedField(first,"presetColor").tag,"input",
      "unit stub falls back to the shared color input when Foundry element is absent");
    assert.ok(seen[0].content.children[0].children.some(child=>
      child.className==="atlas-road-type-cost-section"),
      "2x2 action cost grid is present");
    const source=(await import("node:fs")).readFileSync(
      new URL("../scripts/travel-preset-settings.js",import.meta.url),"utf8");
    assert.doesNotMatch(source,/Suggested movement-cost multiplier|Travel type|Preset name|atlasPerMode|name:"atlasPresetRank"|atlasAction_|Unchecked actions use Native/);
  }finally{Object.assign(globalThis,old);}
});

test("Road type editor merges independent IDs, rewrites only saved derived names, and rejects stale edits",async()=>{
  const old={document:globalThis.document,game:globalThis.game,
    foundry:globalThis.foundry,ui:globalThis.ui,CONFIG:globalThis.CONFIG};
  try{
    const {defaultTravelPresets}=await import("../scripts/travel-preset-model.js");
    const {AtlasTravelPresetSettings,readWorldTravelPresets}=
      await import("../scripts/travel-preset-settings.js");
    let stored=defaultTravelPresets(),writes=0;
    globalThis.document={createElement:tag=>new ElementStub(tag)};
    globalThis.game={user:{isGM:true},scenes:[],i18n:{localize:value=>value},
      settings:{get:()=>stored,async set(_mod,_key,value){stored=value;writes++;}}};
    globalThis.CONFIG={RegionBehavior:{dataModels:{modifyMovementCost:class{
      static schema={fields:{difficulties:{}}};
      constructor(data){this.data=data;}
      validate(){return true;}
      toObject(){return this.data;}
    }}},Token:{movement:{actions:{walk:{label:"Walk"},fly:{label:"Fly"}}}}};
    let draft=null;
    globalThis.foundry={applications:{api:{ApplicationV2:class{},
      DialogV2:{wait:async()=>draft,confirm:async()=>true}},
      utils:{randomID:()=> "new-unit-id"}}};
    globalThis.ui={notifications:{info(){},error(message){throw Error(message);}}};
    const app=new AtlasTravelPresetSettings();app.render=async()=>{};
    const first=readWorldTravelPresets().presets[0];
    const second=readWorldTravelPresets().presets[1];
    draft={mode:first.mode,environment:first.group,variant:first.variant,
      placeAfter:"",color:first.color,movementCosts:first.movementCosts};
    await app._editPreset(first);
    assert.equal(stored.presets.find(p=>p.id===first.id).name,
      first.variant+" - "+first.group);
    assert.equal(stored.presets.find(p=>p.id===second.id).name,second.name,
      "unsaved historical names are not changed");
    const changed=readWorldTravelPresets().presets.find(p=>p.id===first.id);
    stored={...stored,presets:stored.presets.map(type=>type.id===first.id?
      {...type,color:"#224466"}:type)};
    await assert.rejects(()=>app._editPreset(changed),/changed elsewhere/);
    assert.equal(writes,1);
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

test("Road Types editor keeps a Terrain list and an independent Appearance view",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../scripts/travel-preset-settings.js",import.meta.url),"utf8");
 for(const term of ["Category","Environment","Road type","Name shown",
   "Terrain colour","Movement cost","atlas-road-types-appearance",
   "atlas-road-types-terrain","ROAD_TYPE_CUSTOM","prepareRoadTypeSave"])
   assert.ok(source.includes(term),term);
 assert.doesNotMatch(source,/atlasPresetRank|atlasPerMode|mapLook=node/);
 assert.match(source,/roadTypeUsage\(existing\.id\)/);
});

test("assigned Road type locks Category with a tooltip and never writes on read",async()=>{
  const old={document:globalThis.document,game:globalThis.game,
    foundry:globalThis.foundry,CONFIG:globalThis.CONFIG};
  try{
    const {defaultTravelPresets}=await import("../scripts/travel-preset-model.js");
    const catalog=defaultTravelPresets();
    const assigned=catalog.presets.find(type=>type.mode==="land");
    const atlas={schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,
      calibration:null,roads:[{id:"road-a",name:"Assigned",travelPresetId:assigned.id}],
      nodes:[{id:"a",x:0,y:0},{id:"b",x:10,y:10}],
      segments:[{id:"s",roadId:"road-a",from:"a",to:"b",via:[],bidirectional:true}],
      checkpoints:[]};
    globalThis.document={createElement:tag=>new ElementStub(tag)};
    globalThis.game={user:{isGM:true},scenes:[{name:"Test World",getFlag:()=>atlas}],
      i18n:{localize:value=>value},settings:{get:()=>catalog,set(){throw Error("write on read");}}};
    globalThis.CONFIG={RegionBehavior:{dataModels:{}},Token:{movement:{actions:{}}}};
    let captured;
    globalThis.foundry={applications:{api:{ApplicationV2:class{},
      DialogV2:{wait:async options=>{captured=options;return null;}}}}};
    const {AtlasTravelPresetSettings}=await import("../scripts/travel-preset-settings.js");
    await new AtlasTravelPresetSettings()._editPreset(assigned);
    const editor=captured.content.children[0];
    assert.match(editor.children[0].text,/Used by 1 Roads in this World/);
    const category=editor.children[1];
    const buttons=category.children[1].querySelectorAll("button");
    assert.equal(buttons.length,3);
    assert.ok(buttons.every(button=>button.disabled));
    assert.ok(buttons.every(button=>button.title==="This type is used by Roads"));
    assert.equal(namedField(editor,"presetMode").disabled,true);
  }finally{Object.assign(globalThis,old);}
});

test("Road type cost-change review has readable singular, plural, missing-scene and change details",async()=>{
 const previous=globalThis.document;
 class Stub{
  constructor(tag){this.tag=tag;this.children=[];}
  appendChild(child){this.children.push(child);}
  set textContent(value){this.text=String(value);}
  get textContent(){return [this.text??"",...this.children.map(x=>x.textContent)].join(" ");}
 }
 try{
  globalThis.document={createElement:tag=>new Stub(tag)};
  const {roadTypeCostConfirmation}=await import("../scripts/settings-confirmation-content.js");
  const before={name:"Plains — Trail",movementCosts:{walk:1,fly:1}};
  const after={name:"Plains — Trail",movementCosts:{walk:1.5,fly:1}};
  const one=roadTypeCostConfirmation({before,after,usage:{count:1,custom:0,incomplete:0},
   actions:[{id:"walk",label:"Walk"},{id:"fly",label:"Fly"}]});
  assert.match(one.textContent,/Walk ×1\.00 → ×1\.50/);
  assert.doesNotMatch(one.textContent,/Fly ×/);
  assert.match(one.textContent,/1 Road uses this type/);
  assert.match(one.textContent,/No Roads have custom costs/);
  assert.doesNotMatch(one.textContent,/Scene could/);
  assert.match(one.textContent,/Native Regions and their Behaviors/);
  const many=roadTypeCostConfirmation({before,after,usage:{count:5,custom:2,incomplete:3}});
  assert.match(many.textContent,/5 Roads use this type/);
  assert.match(many.textContent,/2 Roads have custom costs/);
  assert.match(many.textContent,/3 Scenes could not be read/);
 }finally{globalThis.document=previous;}
});
