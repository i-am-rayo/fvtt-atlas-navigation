import assert from "node:assert/strict";
import test from "node:test";
import {hasUnfinishedApprovedTransport,approvedTransportRecoverySelection,
  restoreApprovedTransportPlan}
  from "../scripts/navigation-transport-recovery.js";

test("a completed checkpoint does not make the next land route an approved ship leg",()=>{
  const completed={status:"paused",legs:[{
    completedPercent:100,
    transport:{methodId:"ship-passage",arrivalCheckpointId:"dock"}
  }]};
  assert.equal(hasUnfinishedApprovedTransport(completed),false);
  assert.equal(hasUnfinishedApprovedTransport({...completed,status:"interrupted"}),false);
  const unfinished={...completed,status:"interrupted",legs:[{
    ...completed.legs[0],completedPercent:29
  }]};
  assert.equal(hasUnfinishedApprovedTransport(unfinished),true);
  assert.equal(hasUnfinishedApprovedTransport({status:"interrupted",legs:[{
    completedPercent:45,travelMethod:{id:"riding-horse"}
  }]}),false);
});

test("a checkpoint-bound owned mount restores its saved selection before rerouting",()=>{
  const catalog=[{id:"walking",kind:"foot",surface:"land"},
    {id:"riding-horse",kind:"mount",surface:"land"}];
  const saved={status:"interrupted",legs:[{completedPercent:49,
    transport:{methodId:"riding-horse",kind:"mount",surface:"land",
      arrangement:"owned",operation:"normal"}}]};
  assert.deepEqual(approvedTransportRecoverySelection(saved,catalog),{
    methodId:"riding-horse",arrangement:"owned",operation:"normal"});
  assert.equal(approvedTransportRecoverySelection({...saved,status:"completed"},catalog),null);
  assert.throws(()=>approvedTransportRecoverySelection(saved,[catalog[0]]),
    /no longer compatible/);
  assert.throws(()=>approvedTransportRecoverySelection(saved,[{
    id:"riding-horse",kind:"vehicle",surface:"land"}]),/no longer compatible/);
});

test("approved Journey recovery is surface- and method-neutral",()=>{
  for(const transport of [
    {methodId:"walking",kind:"foot",surface:"land",arrangement:"owned",operation:"normal"},
    {methodId:"riding-horse",kind:"mount",surface:"land",arrangement:"owned",operation:"normal"},
    {methodId:"ship-passage",kind:"vehicle",surface:"water",arrangement:"hire",operation:"continuous"},
    {methodId:"warship",kind:"vehicle",surface:"water",arrangement:"owned",operation:"continuous"},
    {methodId:"airship",kind:"vehicle",surface:"air",arrangement:"hire",operation:"continuous"}
  ]){
    const catalog=[{id:transport.methodId,kind:transport.kind,
      surface:transport.surface}];
    const saved={status:"interrupted",legs:[{completedPercent:25,transport}]};
    assert.deepEqual(approvedTransportRecoverySelection(saved,catalog),{
      methodId:transport.methodId,arrangement:transport.arrangement,
      operation:transport.operation},transport.methodId);
  }
});

test("interrupted approved land overtime survives recovery without rebooking",()=>{
  const end={x:30,y:0};
  const route={status:"ok",start:{x:10,y:0},end,distance:20,cost:20,
    legs:[{kind:"road",points:[{x:10,y:0},end],distance:20,cost:20}]};
  const projected={hasTransitions:false,validTransfers:true,legs:[{
    index:0,firstRouteLeg:0,lastRouteLeg:0,surface:"land",start:route.start,end,
    distance:20,weightedDistance:20,roadIds:["road"],roadNames:["Coast road"],
    departureCheckpoint:null,arrivalCheckpoint:{id:"arrival",name:"Dirwest"},
    transferValid:true
  }]};
  const approved={status:"interrupted",legs:[{
    completedPercent:40,destination:end,distance:50,speedPerHour:3,
    terrainAware:false,transport:{
      methodId:"carriage",methodName:"Carriage",kind:"vehicle",
      surface:"land",arrangement:"hire",operation:"overtime",
      arrivalCheckpointId:"arrival",arrivalCheckpointName:"Dirwest"
    }
  }]};
  const catalog=[{id:"carriage",name:"Carriage",kind:"vehicle",surface:"land",
    speedMph:3,capacity:4,hireEnabled:true,hireCostCp:400,hireBasis:"day",
    hireApplies:"unit",overtimeEnabled:false,continuousEnabled:false}];
  const recovered=restoreApprovedTransportPlan(route,projected,approved,catalog,
    null,{gridSize:100,gridDistance:5});
  assert.equal(recovered.legs[0].operation,"overtime");
  assert.equal(recovered.legs[0].selectedOption.method.overtimeEnabled,true,
    "a saved approved shift cannot silently downgrade after World preset edits");
  assert.equal(recovered.legs[0].costCp,0,"recovery cannot charge a fare twice");
  assert.equal(recovered.legs[0].recovered,true);
});

for(const surface of ["land","water","air"])test("explicit "+surface+" replan keeps the approved arrival and fare",()=>{
  const start={x:22,y:0}, end={x:100,y:0};
  const route={status:"ok",start,end,distance:7.8,cost:7.8,
    legs:[{kind:"road",points:[start,end],distance:7.8}]};
  const leg={index:0,firstRouteLeg:0,lastRouteLeg:0,surface,start,end,distance:7.8,
    weightedDistance:7.8,roadIds:["route"],roadNames:["Route"],
    arrivalCheckpoint:{id:"arrival",name:"Arrival"},transferValid:true};
  const transport={methodId:"vehicle",methodName:"Approved vehicle",arrangement:"hire",
    surface,kind:"vehicle",operation:"continuous",
    arrivalCheckpointId:"arrival",arrivalCheckpointName:"Arrival"};
  const record={status:"interrupted",lastConfirmedAnchor:{point:{x:0,y:0}},legs:[{
    completedPercent:25,destination:end,distance:20,speedPerHour:2,transport
  }]};
  const catalog=[{id:"vehicle",surface,kind:"vehicle"}];
  const context={gridSize:100,gridDistance:1};
  const restore=(projectedLeg,replan)=>restoreApprovedTransportPlan(route,{legs:[projectedLeg]},
    record,catalog,null,{...context,replan});
  assert.throws(()=>restore(leg,false),/inconsistent with that distance/);
  const restored=restore(leg,true);
  assert.equal(restored.legs[0].selectedValue,"hire|vehicle");
  assert.equal(restored.legs[0].operation,"continuous");
  assert.equal(restored.legs[0].hours,3.9);
  assert.equal(restored.totalCp,0);
  assert.throws(()=>restore({...leg,arrivalCheckpoint:{id:"other"}},true),/arrival checkpoint changed/);
  assert.throws(()=>restore({...leg,surface:"unspecified"},true),/travel surface changed/);
});
