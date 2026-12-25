import test from "node:test";
import assert from "node:assert/strict";
import { editableSettingsSnapshot,trackSettingsChanges,
  approveSettingsClose,confirmUnsavedSettings,liveSettingsFieldValue,
  interceptDialogHeaderClose }
  from "../scripts/settings-close-guard.js";

test("settings dirty tracking captures typed, checked, selected and icon values",()=>{
  const state=[
    {name:"name",type:"text",value:"Bridge",dataset:{}},
    {name:"visible",type:"checkbox",checked:false,dataset:{}},
    {name:"terrain",type:"select-one",value:"dirt",dataset:{}},
    {name:"search",type:"search",value:"",dataset:{}}
  ];
  const root={querySelectorAll:()=>state};
  let icon="bridge";
  const dirty=trackSettingsChanges(root,()=>icon);
  assert.equal(dirty(),false);
  state[3].value="anchor";
  assert.equal(dirty(),false,"transient icon searches are not settings edits");
  state[1].checked=true;
  assert.equal(dirty(),true);
  state[1].checked=false;
  assert.equal(dirty(),false);
  icon="archway";
  assert.equal(dirty(),true);
  assert.match(editableSettingsSnapshot(root),/Bridge/);
});

test("live road travel selection wins over absent or stale DialogV2 form results",()=>{
  const select={name:"atlasRoadPresetId",type:"select-one",value:"land-gravel",dataset:{}};
  const root={querySelectorAll:()=>[select],querySelector:selector=>
    selector==='[name="atlasRoadPresetId"]'?select:null};
  const dirty=trackSettingsChanges(root);
  const nativeDialogResult={atlasRoadPresetId:""};
  assert.equal(dirty(),false);
  select.value="land-dirt";
  assert.equal(dirty(),true,"the live select is tracked even when the dialog form is incomplete");
  const selected=liveSettingsFieldValue(root,"atlasRoadPresetId",nativeDialogResult.atlasRoadPresetId);
  assert.equal(selected,"land-dirt");
  assert.equal(liveSettingsFieldValue(null,"atlasRoadPresetId","land-stone"),"land-stone");
});

test("Foundry's header X asks the Road editor before discarding live edits",async()=>{
  let clicked,closeCount=0,prevented=false,stopped=false;
  const button={addEventListener:(name,handler,capture)=>{
    assert.equal(name,"click");assert.equal(capture,true);clicked=handler;
  }};
  const dialog={element:{querySelector:()=>button},close:async()=>{closeCount++;}};
  let dirty=true;
  assert.equal(interceptDialogHeaderClose(dialog,()=>dirty),true);
  clicked({preventDefault:()=>{prevented=true;},stopImmediatePropagation:()=>{stopped=true;}});
  assert.equal(closeCount,1);
  assert.equal(prevented,true);
  assert.equal(stopped,true);
  dirty=false;prevented=false;stopped=false;
  clicked({preventDefault:()=>{prevented=true;},stopImmediatePropagation:()=>{stopped=true;}});
  assert.equal(closeCount,1,"clean windows retain Foundry's normal close action");
  assert.equal(prevented,false);
  assert.equal(stopped,false);
});

test("closing with edits offers Discard, Keep editing and Save in that order",async()=>{
  const previous=globalThis.foundry;
  let presented;
  globalThis.foundry={applications:{api:{DialogV2:{wait:async options=>{
    presented=options;return "continue";
  }}}}};
  try{
    assert.equal(await confirmUnsavedSettings("Road Settings"),"continue");
    assert.deepEqual(presented.buttons.map(button=>button.action),
      ["discard","continue","save"]);
    assert.equal(presented.modal,true);
    assert.ok(presented.classes.includes("atlas-cartography"),"Atlas close dialog opts into shared window theme");
  }finally{globalThis.foundry=previous;}
});

test("unsaved close guard keeps editing on canceled or unsuccessful Save",async()=>{
  const previous=globalThis.foundry;
  let choice="save",saves=0;
  globalThis.foundry={applications:{api:{DialogV2:{wait:async()=>choice}}}};
  try{
    const guard=()=>approveSettingsClose({title:"Checkpoint Settings",isDirty:()=>true,
      save:async()=>{saves++;return false;}});
    assert.equal(await guard(),false);
    assert.equal(saves,1);
    choice="continue";
    assert.equal(await guard(),false);
    assert.equal(saves,1);
    choice="discard";
    assert.equal(await guard(),true);
    assert.equal(await approveSettingsClose({isDirty:()=>false,save:async()=>false}),true);
  }finally{globalThis.foundry=previous;}
});

test("empty ignored marker and disabled range controls never dirty Road Settings",()=>{
 const state=[
  {name:"atlasRoadName",type:"text",value:"Road",dataset:{}},
  {name:"",type:"select-one",value:"land",dataset:{atlasIgnoreDirty:""}},
  {name:"",type:"number",value:"1.25",disabled:true,dataset:{}}
 ];
 const isDirty=trackSettingsChanges({querySelectorAll:()=>state});
 state[1].value="water";state[2].value="2";
 assert.equal(isDirty(),false);
 state[0].value="Edited";assert.equal(isDirty(),true);
 state[0].value="Road";assert.equal(isDirty(),false);
});

test("H34 disabled Save is omitted, Keep editing and failed Save retain the draft",async()=>{
  const previous=globalThis.foundry;let choices=[],response="save",closed=0;
  const {closeSettingsDraft,trackDraftChanges}=await import("../scripts/settings-close-guard.js");
  const draft={name:"Default",rings:1};const dirty=trackDraftChanges(()=>draft);
  const app={};
  globalThis.foundry={applications:{api:{DialogV2:{wait:async options=>{
    choices=options.buttons.map(b=>b.label);return response;
  }}}}};
  try{
    const close=()=>{closed++;};
    const options={isDirty:dirty,canSave:()=>false,save:()=>{throw Error("must not save");}};
    await closeSettingsDraft(app,options,close);assert.equal(closed,1);
    draft.name="Edited";await closeSettingsDraft(app,options,close);
    assert.deepEqual(choices,["Discard","Keep editing"]);assert.equal(closed,1);
    draft.name="Default";await closeSettingsDraft(app,options,close);assert.equal(closed,2);
    draft.rings=2;response="save";
    await closeSettingsDraft(app,{...options,canSave:()=>true,save:async()=>false},close);
    assert.equal(closed,2);
    response="discard";await closeSettingsDraft(app,options,close);assert.equal(closed,3);
  }finally{globalThis.foundry=previous;}
});

test("guarded native input never dismisses a failed save and returns the close-prompt save result",async()=>{
  const {guardedSettingsInput}=await import("../scripts/settings-close-guard.js");
  const oldFoundry=globalThis.foundry,oldUi=globalThis.ui;
  let closed=0,prompts=0,writes=0,choice="continue",failed=true,enabled=true;
  const notices=[];
  const field={name:"draft",type:"text",value:"Initial"};
  const root=new EventTarget(),header=new EventTarget();
  const form={reportValidity:()=>true};
  const primary={form,get disabled(){return !enabled;}};
  root.querySelectorAll=()=>[field];
  root.querySelector=selector=>selector.includes("window-header")?header:primary;
  const dialog={element:root,close:async()=>{closed++;}};
  globalThis.ui={notifications:{error:message=>notices.push(message)}};
  globalThis.foundry={applications:{ux:{FormDataExtended:class{
    constructor(){this.object={draft:field.value};}
  }},api:{DialogV2:{
    wait:async options=>{
      prompts++;
      assert.equal(options.buttons.some(button=>button.action==="save"),enabled);
      return choice;
    },
    input:async options=>{
      options.render(new Event("render"),dialog);
      field.value="Edited";
      await dialog.close();
      assert.equal(closed,0);
      field.value="Initial";
      await dialog.close();
      assert.equal(closed,1,"Reverted value closes without a prompt");
      assert.equal(prompts,1);
      field.value="Edited";
      choice="save";enabled=false;
      await dialog.close();
      assert.equal(closed,1,"Disabled Save is unavailable");
      enabled=true;
      await dialog.close();
      assert.equal(closed,1,"Failed save leaves dialog open");
      assert.deepEqual(notices,["Rejected"]);
      failed=false;await dialog.close();
      assert.equal(closed,2);
      return null;
    }
  }}}};
  try{
    const value=await guardedSettingsInput({window:{title:"Crew"}},response=>{
      if(failed)throw Error("Rejected");
      writes++;
      return response.draft;
    });
    assert.equal(value,"Edited");
    assert.equal(writes,1);
    assert.equal(prompts,4);
  }finally{globalThis.foundry=oldFoundry;globalThis.ui=oldUi;}
});

test("Workspace form groups compare last saved controls and preserve a failed second draft",async()=>{
  const {createSettingsFormDraft,settingsDraftGroup}=await import("../scripts/settings-close-guard.js");
  const first={name:"hours",type:"number",value:"8"},second={name:"pace",type:"number",value:"2"};
  let writes=0,blocked=true;
  const travel=createSettingsFormDraft({querySelectorAll:()=>[first]},async()=>{writes++;});
  const playback=createSettingsFormDraft({querySelectorAll:()=>[second]},async()=>{
    if(blocked)throw Error("Stale World setting");
    writes++;
  });
  const group=settingsDraftGroup(()=>[travel,playback]);
  assert.equal(group.isDirty(),false);
  first.value="9";second.value="3";
  assert.equal(group.isDirty(),true);
  await assert.rejects(group.save(),/Stale World setting/);
  assert.equal(travel.isDirty(),false,"Already saved settings adopt the new baseline");
  assert.equal(playback.isDirty(),true,"Failed settings remain unsaved");
  blocked=false;await group.save();
  assert.equal(group.isDirty(),false);
  assert.equal(writes,2,"Retry never rewrites the already saved panel");
  first.value="8";assert.equal(group.isDirty(),true);
  first.value="9";assert.equal(group.isDirty(),false,"Reverting to last saved value is clean");
});

test("edits made during a form Save are not marked as persisted",async()=>{
  const {createSettingsFormDraft}=await import("../scripts/settings-close-guard.js");
  const field={name:"name",type:"text",value:"Start"};
  let resume,stored;
  const draft=createSettingsFormDraft({querySelectorAll:()=>[field]},async()=>{
    const submitted=field.value;
    await new Promise(resolve=>{resume=resolve;});
    stored=submitted;
  });
  field.value="Submitted";
  const saving=draft.save();
  field.value="Changed during write";
  resume();
  assert.equal(await saving,false);
  assert.equal(stored,"Submitted");
  assert.equal(draft.isDirty(),true);
  field.value=stored;assert.equal(draft.isDirty(),false);
});
