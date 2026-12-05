import test from "node:test";
import assert from "node:assert/strict";
import { createSettingsSelect,createSettingsGroupedSelect } from "../scripts/settings-select.js";

class Element {
  constructor(tag){this.tag=tag;this.children=[];this.attributes=new Map();
    this.listeners=new Map();this.value="";}
  appendChild(child){this.children.push(child);return child;}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  set defaultSelected(value){
    if(value)this.setAttribute("selected","");
    else this.attributes.delete("selected");
  }
  addEventListener(name,handler){this.listeners.set(name,handler);}
}
const flatten=element=>[element,...element.children.flatMap(flatten)];
const serializedSelected=element=>flatten(element)
  .filter(child=>child.tag==="option"&&child.attributes.has("selected"));

test("plain settings selects reflect the saved default for DialogV2 cloning",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const values=[];
    const select=createSettingsSelect([["","None"],["dirt","Dirt Road"],["stone","Stone Road"]],{
      selectedId:"stone",name:"atlasPreset",ariaLabel:"Travel preset",
      onChange:value=>values.push(value)
    });
    assert.equal(select.value,"stone");
    assert.equal(select.name,"atlasPreset");
    assert.equal(select.attributes.get("aria-label"),"Travel preset");
    assert.deepEqual(serializedSelected(select).map(option=>option.value),["stone"]);
    select.value="dirt";
    select.listeners.get("change")();
    assert.deepEqual(values,["dirt"]);
    assert.deepEqual(serializedSelected(select).map(option=>option.value),["dirt"],
      "a changed selection must remain reflected if Foundry serializes the dialog again");
    const missing=createSettingsSelect([["first","First"],["second","Second"]],{
      selectedId:"removed"});
    assert.deepEqual(serializedSelected(missing).map(option=>option.value),["first"]);
  }finally{globalThis.document=previous;}
});

test("grouped settings selects serialize one selected option without losing groups",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const select=createSettingsGroupedSelect([
      {label:null,options:[["","None"]]},
      {label:"Land",options:[["dirt","Dirt Road"]]},
      {label:"Water — River",options:[["river","Calm River"]]},
      {label:"Air",options:[["clear","Clear Skies"]]}
    ],{selectedId:"river"});
    assert.deepEqual(select.children.filter(item=>item.tag==="optgroup")
      .map(item=>item.label),["Air","Land","Water — River"]);
    assert.deepEqual(serializedSelected(select).map(option=>option.value),["river"]);
    assert.equal(select.value,"river");
    select.value="clear";
    select.listeners.get("change")();
    assert.deepEqual(serializedSelected(select).map(option=>option.value),["clear"]);
  }finally{globalThis.document=previous;}
});

test("disabled locations stay visible but cannot be selected through the serialized picker",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const select=createSettingsGroupedSelect([
      {label:null,options:[["","No association"]]},
      {label:"Available",options:[["town","Town"]]},
      {label:"Already linked",options:[["used","Used Town",{disabled:true}]]}
    ],{name:"regionId",selectedId:"used"});
    assert.equal(select.value,"","disabled entries cannot be preselected");
    const options=flatten(select).filter(item=>item.tag==="option");
    assert.equal(options.find(option=>option.value==="used").attributes.has("disabled"),true,
      "DialogV2 cloning must retain disabled alternatives");
    assert.deepEqual(serializedSelected(select).map(option=>option.value),[""]);
    const available=createSettingsGroupedSelect([
      {label:null,options:[["used","Used",{disabled:true}],["open","Open"]]}
    ],{selectedId:"missing"});
    assert.equal(available.value,"open");
  }finally{globalThis.document=previous;}
});

test("named Atlas dropdown choices sort A–Z without changing IDs, groups or saved values",()=>{
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:tag=>new Element(tag)};
    const input=[["","Choose a method"],["z","Zulu"],["b","Alpha"],
      ["a","Alpha"],["e","Éclair"]];
    const select=createSettingsSelect(input,{selectedId:"z"});
    assert.deepEqual(select.children.map(option=>option.value),["","a","b","e","z"]);
    assert.equal(select.value,"z");
    assert.deepEqual(serializedSelected(select).map(option=>option.value),["z"]);
    assert.deepEqual(input.map(option=>option[0]),["","z","b","a","e"],
      "sorting is presentation-only and never mutates stored data");
    const grouped=createSettingsGroupedSelect([
      {label:"Land",options:[["z","Zebra"],["a","Antelope"]]},
      {label:"Air",options:[["p","Pegasus"],["g","Griffon"]]}
    ],{selectedId:"p"});
    assert.deepEqual(grouped.children.map(group=>group.label),["Air","Land"]);
    assert.deepEqual(grouped.children[0].children.map(option=>option.value),["g","p"]);
    assert.deepEqual(grouped.children[1].children.map(option=>option.value),["a","z"]);
    assert.deepEqual(serializedSelected(grouped).map(option=>option.value),["p"]);
    const ordered=createSettingsSelect([["last","Third"],["first","First"]],
      {selectedId:"last",alphabetize:false});
    assert.deepEqual(ordered.children.map(option=>option.value),["last","first"],
      "purposefully ordered action lists may opt out");
    const missing=createSettingsSelect([["z","Zebra"],["a","Antelope"]],
      {selectedId:"retired"});
    assert.equal(missing.value,"a","an invalid saved ID uses the first sorted available value");
  }finally{globalThis.document=previous;}
});

test("A–Z helper uses natural numbers, pinned defaults and unchanged stored order",async()=>{
 const {sortAtlasByLabel,alphabetizeSettingsOptions}=await import("../scripts/settings-select.js");
 assert.deepEqual(sortAtlasByLabel([{name:"Road 10"},{name:"Éclair"},{name:"road 2"}]).map(x=>x.name),
  ["Éclair","road 2","Road 10"]);
 assert.deepEqual(alphabetizeSettingsOptions([["z","Zulu"],["","None"],["a","Alpha"]]).map(x=>x[0]),
  ["","a","z"]);
});

test("Architecture: named UI list renderers rely on the shared A–Z helper",async()=>{
 const {readFileSync}=await import("node:fs");
 for(const path of ["scripts/main.js","scripts/road-type-details.js",
   "scripts/atlas-map-directory.js","scripts/travel-preset-settings.js",
   "scripts/atlas-territory-settings.js","scripts/checkpoint-appearance.js",
   "scripts/record-header-icons.js","scripts/settings-controls.js"]){
  const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  if(path==="scripts/main.js")continue; // Road delegates to the shared picker.
  assert.match(source,/sortAtlasByLabel|compareAtlasLabels|createSettingsGroupedSelect/,
    path+" should share Atlas's collator");
 }
});

test("Review 15 named-list renderers do not bypass the shared label collator",async()=>{
 const {readFileSync}=await import("node:fs");
 const paths=["scripts/main.js","scripts/road-type-details.js","scripts/settings-controls.js",
   "scripts/atlas-map-directory.js","scripts/atlas-territory-settings.js",
   "scripts/travel-preset-settings.js","scripts/record-header-icons.js",
   "scripts/checkpoint-appearance.js"];
 for(const path of paths){
  const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  assert.equal(source.includes(".localeCompare("),false,
    path+" must use the common A–Z comparator for named UI lists");
 }
});

test("Review 15 nonblank neutral choices remain pinned ahead of alphabetized items",async()=>{
 const {alphabetizeSettingsOptions}=await import("../scripts/settings-select.js");
 const entries=[["z","Zulu"],["x","General / Unspecified"],["b","Bravo"],
  ["u","Unclassified"],["a","Alpha"]];
 assert.deepEqual(alphabetizeSettingsOptions(entries).map(x=>x[1]),
  ["General / Unspecified","Unclassified","Alpha","Bravo","Zulu"]);
});
test("Review 15 named presets and riders use the shared A-Z label helper",async()=>{
 const {readFileSync}=await import("node:fs");
 for(const path of ["scripts/territory-preset-settings.js",
   "scripts/checkpoint-preset-settings.js",
   "scripts/navigation-transport-settings.js",
   "scripts/territory-checkpoint-presentation.js",
   "scripts/road-settings-linked-items.js"]){
  const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  assert.match(source,/sortAtlasByLabel|compareAtlasLabels/);
  assert.equal(source.includes(".localeCompare("),false,path);
 }
 const code=readFileSync(new URL("../scripts/travel-preset-settings.js",import.meta.url),"utf8");
 assert.match(code,/queueMicrotask\(\(\)=>void this\._editPreset\(preset,preset\.mode\)/);
});
