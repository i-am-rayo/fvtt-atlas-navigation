import test from "node:test";
import assert from "node:assert/strict";
import {createSettingsSegmentedChoice} from "../scripts/settings-segmented-choice.js";

class Element {
  constructor(tag){this.tag=tag;this.children=[];this.listeners=new Map();this.attrs=new Map();}
  setAttribute(key,value){this.attrs.set(key,String(value));}
  addEventListener(key,callback){this.listeners.set(key,callback);}
  appendChild(child){this.children.push(child);}
}
test("segmented choices stage native select values, expose accessible selection and respect disabled state",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const select=new Element("select");select.value="hover";select.disabled=false;
    const received=[];
    const control=createSettingsSegmentedChoice(select,[["off","Off"],["hover","On hover"],["always","Always"]],{
      onChange:value=>received.push(value)});
    assert.equal(control.element.attrs.get("role"),"group");
    assert.equal(control.element.attrs.get("aria-label"),"Banner display");
    assert.deepEqual(control.element.children.map(button=>button.attrs.get("aria-pressed")),["false","true","false"]);
    control.element.children[2].listeners.get("click")();
    assert.equal(select.value,"always");
    assert.deepEqual(received,["always"]);
    assert.equal(control.element.children[2].attrs.get("aria-pressed"),"true");
    select.disabled=true;control.sync();
    control.element.children[0].listeners.get("click")();
    assert.equal(select.value,"always","disabled controls cannot change a staged select");
    assert.equal(received.length,1);
  }finally{globalThis.document=previous;}
});
