import test from "node:test";
import assert from "node:assert/strict";
import {createSettingsInput,settingsFormValues} from "../scripts/settings-input.js";

test("native color picker retains Atlas field names and hex form values",()=>{
  const previous=globalThis.foundry;
  const fields=[];
  globalThis.foundry={applications:{elements:{HTMLColorPickerElement:{create(config){
    const attrs=new Map();
    const field={...config,attrs,setAttribute:(key,value)=>attrs.set(key,value)};
    fields.push(field);return field;
  }}}}};
  try{
    const picker=createSettingsInput("color","#123456",{name:"atlasRoadColor",ariaLabel:"Road color"});
    assert.equal(picker,fields[0]);
    assert.equal(picker.attrs.get("value"),"#123456");
    assert.equal(picker.attrs.get("aria-label"),"Road color");
    assert.deepEqual(settingsFormValues([picker]),{atlasRoadColor:"#123456"});
    picker.value="#abcdef";
    assert.deepEqual(settingsFormValues([picker]),{atlasRoadColor:"#abcdef"});
    const local=createSettingsInput("color","#ff00ff");
    assert.equal(local.named,false);
    assert.deepEqual(settingsFormValues([local]),{});
  }finally{globalThis.foundry=previous;}
});
