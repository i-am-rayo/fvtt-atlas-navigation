import test from "node:test";
import assert from "node:assert/strict";
import {defaultTerritoryPresets} from "../scripts/territory-appearance-model.js";
import {saveTerritoryPresets} from "../scripts/territory-appearance-store.js";
test("preset writes require GM, valid data and a matching baseline",async()=>{
 const original=globalThis.game;
 let stored=defaultTerritoryPresets(),writes=0;
 globalThis.game={user:{isGM:false},settings:{get:()=>structuredClone(stored),set:async(ns,key,value)=>{writes++;stored=value;}}};
 try{
  const baseline=structuredClone(stored),next=structuredClone(stored);
  next.presets.city.fontSize=30;
  await assert.rejects(saveTerritoryPresets(baseline,next),/GM/);
  game.user.isGM=true;
  await assert.rejects(saveTerritoryPresets(baseline,{...next,schemaVersion:99}),/Invalid/);
  assert.equal(writes,0);
  await saveTerritoryPresets(baseline,next);
  assert.equal(stored.presets.city.fontSize,30);
  await assert.rejects(saveTerritoryPresets(baseline,next),/changed/);
  assert.equal(writes,1);
 }finally{globalThis.game=original;}
});
