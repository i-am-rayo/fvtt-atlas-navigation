import assert from "node:assert/strict";
import test from "node:test";
import {cellCoveredByBoundary} from "../scripts/territory-authoring-model.js";

const outline=x=>[{x:-3,y:-3},{x,y:-3},{x,y:3},{x:-3,y:3}];
for(const [name,cell] of [
  ["square",[{x:-1,y:-1},{x:1,y:-1},{x:1,y:1},{x:-1,y:1}]],
  ["hex",[{x:-1,y:0},{x:-.5,y:-1},{x:.5,y:-1},{x:1,y:0},{x:.5,y:1},{x:-.5,y:1}]]
])test(name+" uses a strict majority of area",()=>{
  for(const ring of [cell,[...cell].reverse()]){
    assert.equal(cellCoveredByBoundary(outline(-.01),ring),false);
    assert.equal(cellCoveredByBoundary(outline(0),ring),false);
    assert.equal(cellCoveredByBoundary(outline(.01),ring),true);
  }
});
test("a concave outline with disconnected overlap counts only covered area",()=>{
  const cell=[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
  const arms=width=>[
    {x:-1,y:-2},{x:11,y:-2},{x:11,y:11},{x:10-width,y:11},
    {x:10-width,y:-1},{x:width,y:-1},{x:width,y:11},{x:-1,y:11}
  ];
  assert.equal(cellCoveredByBoundary(arms(2.4),cell),false);
  assert.equal(cellCoveredByBoundary(arms(2.6),cell),true);
});
