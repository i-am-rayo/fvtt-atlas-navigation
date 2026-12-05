import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {openRoadSettingsWindow} from "../scripts/road-settings-window.js";
import {saveRoadSettings} from "../scripts/road-storage.js";
import {readAtlas} from "../scripts/atlas-storage.js";
import {defaultTravelPresets} from "../scripts/travel-preset-model.js";

// Compile the actual callback expressions from main.js. These tests deliberately
// execute production handler text, not an independently rewritten fixture.
const main=readFileSync(new URL("../scripts/main.js",import.meta.url),"utf8");
const editHandler=main.match(/editTypes\.addEventListener\("click",(\(\)=>\{[\s\S]*?\n      \})\);/)?.[1];
const canSaveExpression=main.match(/canSave:(\(\)=>[^\n]+)\n/)?.[1];
assert.ok(editHandler,"real Road Settings Edit handler must exist");
assert.ok(canSaveExpression,"real Road Settings canSave callback must exist");

class Element {
  constructor(tag){
    this.tag=tag;this.dataset={};this.children=[];this.listeners=new Map();
    this.attrs=new Map();this.className="";this.style={};this.valid=true;
    this.disabled=false;this.textContent="";
  }
  append(...items){this.children.push(...items);}
  appendChild(item){this.append(item);return item;}
  replaceChildren(...items){this.children=items;}
  addEventListener(name,listener){this.listeners.set(name,listener);}
  setAttribute(name,value){this.attrs.set(name,String(value));}
  querySelector(selector){
    if(selector==="form[data-atlas-road-form]")
      return this.children.find(item=>item.tag==="form"&&"atlasRoadForm" in item.dataset)??null;
    return null;
  }
  reportValidity(){return this.valid;}
}
class MockApplicationV2 {
  constructor(options){this.options=options;}
  async render(){
    this.element=new Element("application");
    this._replaceHTML(await this._renderHTML(),this.element);
    this._onRender();
    return this;
  }
  async close(){this.closed=true;this._onClose();}
}

function roadScene(){
  let state={schemaVersion:4,coordinateSpace:"image",revision:6,enabled:true,
    calibration:null,roads:[{id:"r",name:"Original Road"}],
    nodes:[{id:"a",x:10,y:10},{id:"b",x:90,y:90}],
    segments:[{id:"s",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
    checkpoints:[]};
  let writes=0;
  return {scene:{
    canUserModify:()=>true,getFlag:()=>state,
    async setFlag(_scope,_key,next){state=next;writes++;}
  },getWrites:()=>writes};
}

test("real Edit handler dispatches Land, Water and Air to GM-only World editor",async()=>{
  const install=runInNewContext(
    "(function(editTypes,roadType,game,ui){editTypes.addEventListener(\"click\","+editHandler+");})");
  const presets=defaultTravelPresets().presets;
  for(const mode of ["land","water","air"]){
    const type=presets.find(p=>p.mode===mode);
    assert.ok(type,"starter type in "+mode);
    const button=new Element("button"),calls=[],errors=[];
    const game={user:{isGM:true}};
    install.call({openWorldPresetEditor:async(...args)=>calls.push(args)},
      button,()=>type,game,{notifications:{error:message=>errors.push(message)}});
    button.listeners.get("click")();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(calls,[["surfaces",mode,type.id]],"GM Edit opens selected "+mode+" type");
    assert.deepEqual(errors,[]);
    const playerButton=new Element("button"),playerCalls=[];
    install.call({openWorldPresetEditor:async(...args)=>playerCalls.push(args)},
      playerButton,()=>type,{user:{isGM:false}},{notifications:{error:()=>{}}});
    playerButton.listeners.get("click")();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(playerCalls,[],"non-GM click cannot open World editor");
  }
  assert.match(main,/editTypes\.hidden=!game\.user\?\.isGM\|\|!selected/,
    "non-GM button must be omitted from display");
  assert.doesNotMatch(main.slice(main.indexOf("async editRoadAppearance("),
    main.indexOf("async resetRoadAppearance(")),/\broadActions\b/,
    "Road Settings must not capture a variable outside its lexical scope");
});

test("real canSave runs through ApplicationV2 submitDraft and commits Land, Water and Air Roads",async()=>{
  const old={game:globalThis.game,foundry:globalThis.foundry,
    document:globalThis.document,ui:globalThis.ui};
  const makeEligibility=runInNewContext(
    "(function(roadDirty,roadSaveBlocked){return "+canSaveExpression+";})");
  try{
    globalThis.game={user:{isGM:true},settings:{get:()=>defaultTravelPresets()}};
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.foundry={applications:{api:{ApplicationV2:MockApplicationV2},
      ux:{FormDataExtended:class {
        constructor(){this.object={atlasRoadName:"Road Updated",atlasRoadVisible:false};}
      }}}};
    globalThis.ui={notifications:{error:()=>{}}};
    for(const mode of ["land","water","air"]){
      let windowApp,writeFailure;
      const {scene,getWrites}=roadScene();
      const preset=defaultTravelPresets().presets.find(p=>p.mode===mode);
      const canSave=makeEligibility(()=>true,false);
      assert.equal(canSave(),true,"actual Save eligibility accepts a safe "+mode+" Road");
      const pending=openRoadSettingsWindow({id:"real-save-"+mode,title:"Road Settings",
        position:{width:560},content:new Element("div"),canSave,
        onRender:(_event,app)=>{windowApp=app;},
        onSave:async result=>{
          assert.equal(result.atlasRoadName,"Road Updated");
          try{
            await saveRoadSettings(scene,{roadId:"r",name:result.atlasRoadName,
              playerVisible:false,appearance:null,presetId:preset.id,expectedRevision:6});
            return true;
          }catch(error){writeFailure=error;throw error;}
        }});
      await new Promise(resolve=>setImmediate(resolve));
      assert.ok(windowApp?.form,"native "+mode+" Road Settings form rendered");
      const submitted=await windowApp.submitDraft({close:false});
      assert.equal(submitted,true,writeFailure?.stack??mode+" Road form blocked before persistence");
      assert.equal(getWrites(),1,mode+" Road saved once");
      assert.equal(readAtlas(scene).roads[0].name,"Road Updated");
      assert.equal(readAtlas(scene).roads[0].travelPresetId,preset.id);
      assert.equal(windowApp.closed,undefined,"modeless Save keeps editor open");
      await windowApp.close();
      await pending;
    }
    assert.equal(makeEligibility(()=>true,true)(),false,
      "unsafe post-write blocked state disables Save");
  }finally{Object.assign(globalThis,old);}
});
