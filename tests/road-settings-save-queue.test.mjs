import test from "node:test";
import assert from "node:assert/strict";
import {serializeRoadSettingsSave} from "../scripts/road-settings-save-queue.js";
test("Road editors serialize within a Scene, independent Scenes progress, and failure releases queue",async()=>{
  const scene={},other={},order=[];let finish;
  const first=serializeRoadSettingsSave(scene,()=>new Promise((resolve,reject)=>{order.push("first");finish=()=>reject(Error("failed"));}));
  const second=serializeRoadSettingsSave(scene,async()=>{order.push("second");return 2;});
  const rejected=assert.rejects(first,/failed/);
  await serializeRoadSettingsSave(other,async()=>order.push("other"));
  assert.deepEqual(order,["first","other"]);
  finish();await rejected;assert.equal(await second,2);
  assert.deepEqual(order,["first","other","second"]);
});
