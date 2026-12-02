import test from "node:test";
import assert from "node:assert/strict";
import { checkpointRevealKeys, clearHiddenForCheckpoint } from "../scripts/checkpoint-exploration.js";
import { defaultPartyExploration, setCheckpointKnowledge, setCheckpointRevealRadius, checkpointKnowledge } from "../scripts/party-exploration-model.js";
const atlas={schemaVersion:9,nodes:[{id:"n1",x:100,y:100}],checkpoints:[{id:"cp1",nodeId:"n1"}]};
const cells=[{x:100,y:100},{x:150,y:100},{x:200,y:200}];
for(const status of ["unknown","visited","lore"]){
  test(status+" marker never exposes terrain, including legacy nonzero radius",()=>{
    let party={...defaultPartyExploration(),enabled:true};
    party=setCheckpointRevealRadius(party,"cp1",100);
    party=setCheckpointKnowledge(party,"cp1",status);
    assert.equal(checkpointKnowledge(party,"cp1"),status);
    assert.deepEqual(checkpointRevealKeys(cells,atlas,party,50),new Set());
    assert.deepEqual(checkpointRevealKeys(cells,atlas,party,50,{x:0,y:0},new Set(["cp1"])),new Set());
    assert.equal(party.checkpointRevealRadiusCells.cp1,100);
  });
}
test("marker discovery never removes manual Hide overrides",()=>{
  const hidden=[{x:100,y:100},{x:200,y:200}];
  assert.deepEqual(clearHiddenForCheckpoint(hidden,new Set(["100,100"])),hidden);
});
test("legacy Scene default radius remains readable",()=>{
  assert.equal(defaultPartyExploration().defaultRevealRadiusCells,2);
});
