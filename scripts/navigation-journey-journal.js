import {validPublicCostBreakdown,publicCostBreakdown,formatBasePlusExtras} from "./navigation-cost-breakdown.js";
import { MODULE_ID } from "./atlas-storage.js";
import {validateWalkingCargoConvoy} from "./navigation-mixed-convoy.js";
import {validateMixedLandConvoy} from "./navigation-mixed-land.js";
import {describeConfirmedTravelers} from "./navigation-journey-manifest.js";
import {validateJourneyParticipation} from "./navigation-journey-participation.js";
import {validateJourneyLivestock} from "./navigation-journey-livestock.js";
import {mixedTransportFareBreakdown,dndCurrencyBreakdown,walkingCargoFareBreakdown,describeTransportationFareRows} from "./navigation-currency.js";
import {validateAggregateLandConvoy} from "./navigation-theater-convoy.js";
const validateApprovedConvoy=value=>value?.schemaVersion===3?
  validateAggregateLandConvoy(value):value?.schemaVersion===2?
    validateMixedLandConvoy(value):validateWalkingCargoConvoy(value);
import { formatNavigationDuration } from "./navigation-time.js";
import {validatePlaybackSetting} from "./navigation-playback.js";
import { atlasDisplayDistance,atlasDisplaySpeed } from "./navigation-measure-units.js";
import { confirmedJourneyDirections } from "./navigation-journey-timeline.js";
import {isRestUnderway,validatePassengerRestMetadata,confirmedJourneyMovingHours}
  from "./navigation-passenger-rest.js";
import {validateTransportJourneyInfo,confirmedTransportJourneyLines,isMixedLandTransport} from "./navigation-transport-journal.js";
import {validateHiredServiceApproval} from "./navigation-transport-service.js";
import {validateConfirmedOwnedVehicleApproval} from "./navigation-group-transport.js";
import {validateJourneyTargets,validateJourneyAnchor,confirmJourneyTarget}
  from "./navigation-route-targets.js";
import {validatePendingNativeMove}
  from "./navigation-native-movement-reconciliation.js";
import {validateApprovedJourneyPath} from "./navigation-approved-path.js";
import {JOURNEY_JOURNAL_FLAG,persistJourneyState}
  from "./navigation-journey-state-store.js";
import {JOURNEY_JOURNAL_PAGE,publishJourneySummary}
  from "./navigation-journey-summary-writer.js";

/** A Journal Entry owns the recoverable record and a generated human-readable page.
 * No Scene flag, token flag, or second persistent journey store is needed. */
export { JOURNEY_JOURNAL_FLAG, JOURNEY_JOURNAL_PAGE };
export const JOURNEY_JOURNAL_SCHEMA=1;
export const JOURNEY_JOURNAL_FOLDER="Atlas Navigation Logs";
const JOURNEY_FOLDER_FLAG="journeyLogFolder";
const RECOVERABLE=new Set(["moving","paused","interrupted"]);
const STATUSES=new Set([...RECOVERABLE,"completed","ended"]);
const point=p=>({x:Number(p.x),y:Number(p.y)});
const validPoint=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,char=>({
  "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"
})[char]);

/** Copy only the itinerary fields needed for a readable history and recovery.
 * The road solver is authoritative for any future token movement. */
const isTransportJourneyInfo=value=>{try{validateTransportJourneyInfo(value);return true;}catch{return false;}};
const isApprovedJourneyPath=value=>{try{validateApprovedJourneyPath(value);return true;}catch{return false;}};
const validJourneyMethod=value=>Boolean(value&&typeof value==="object"&&
  typeof value.id==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(value.id)&&
  typeof value.name==="string"&&value.name.trim()&&value.name.length<=240&&
  !/[\u0000-\u001f]/.test(value.name)&&
  ["owned","hire"].includes(value.arrangement)&&
  ["normal","overtime","continuous"].includes(value.operation)&&
  (value.serviceContinuation===undefined||value.serviceContinuation===true&&value.serviceApproval!==undefined)&&
  (value.ownedContinuation===undefined||value.ownedContinuation===true&&value.ownedApproval!==undefined)&&
  (value.ownedApproval===undefined||(()=>{
    try{
      const approved=validateConfirmedOwnedVehicleApproval(value.ownedApproval);
      return value.arrangement==="owned"&&value.serviceApproval===undefined&&
        approved.methodId===value.id&&approved.surface==="land"&&approved.operation===value.operation;
    }catch{return false;}
  })())&&
  (value.serviceApproval===undefined||(()=>{
    try{return value.arrangement==="hire"&&validateHiredServiceApproval(value.serviceApproval).operation===value.operation;}
    catch{return false;}
  })()));

export function journeyLegFromItinerary(itinerary){
  if(itinerary?.schemaVersion!==1||!validPoint(itinerary.endpoints?.departure)||
      !validPoint(itinerary.endpoints?.destination)||
      !Array.isArray(itinerary.directions)||itinerary.directions.length>4096)
    throw Error("A versioned Atlas itinerary is required for a Journey Journal.");
  const landOwned=itinerary.travel?.ownedApproval;
  if(landOwned!==undefined&&(itinerary.transport||!validJourneyMethod({
      ...itinerary.travel,id:itinerary.travel.methodId,
      name:itinerary.travel.methodName??itinerary.travel.methodId})))
    throw Error("Invalid approved owned land service.");
  const convoy=itinerary.convoy?validateApprovedConvoy(itinerary.convoy):null;
  if(convoy?.methods?.some(m=>m.ownedApproval)&&!itinerary.participation)
    throw Error("An approved owned convoy requires its traveler manifest.");
  return {
    sceneName:String(itinerary.scene?.name??"Scene"),
    departure:point(itinerary.endpoints.departure),
    destination:point(itinerary.endpoints.destination),
    units:String(itinerary.scene?.units??"units"),
    distance:itinerary.measurements.distance,
    movingHours:itinerary.measurements.travelHours,
    speedPerHour:itinerary.travel.speedPerHour,
    terrainAware:Boolean(itinerary.measurements.terrainAware),
    directions:itinerary.directions.map(step=>({
      instruction:String(step.instruction),distance:step.distance,
      cost:step.cost,kind:step.kind,
      terrain:String(step.terrain??""),roadId:step.roadId??null,
      ...(step.costBaseMinutes!==undefined?{
        costBaseMinutes:step.costBaseMinutes,costTotalMinutes:step.costTotalMinutes
      }:{}),
      ...(step.costBreakdown!==undefined?{
        costBreakdown:(()=>{
          if(!validPublicCostBreakdown(step.costBreakdown))
            throw Error("Invalid Journey cost breakdown snapshot.");
          return publicCostBreakdown(step.costBreakdown);
        })()
      }:{})
    })),
    completedMovingHours:0,completedPercent:0,events:[],
    worldTravelSeconds:0,worldRestSeconds:0,
    ...(itinerary.participation?{participation:validateJourneyParticipation(itinerary.participation,{
      ownedApproval:itinerary.transport?.ownedApproval??landOwned,convoy})}:{}),
    ...(itinerary.livestock?{livestock:validateJourneyLivestock(itinerary.livestock)}:{}),
    ...(convoy?{convoy}:{}),
    ...(itinerary.transport?{transport:validateTransportJourneyInfo(itinerary.transport)}
      :itinerary.travel?.methodId&&
        (itinerary.travel.methodId!=="walking"||itinerary.convoy)?
        {travelMethod:{
          id:String(itinerary.travel.methodId),
          name:String(itinerary.travel.methodName??itinerary.travel.methodId),
          arrangement:String(itinerary.travel.arrangement??"owned"),
          operation:String(itinerary.travel.operation??"normal"),
          ...(itinerary.travel.serviceApproval!==undefined?{serviceApproval:validateHiredServiceApproval(itinerary.travel.serviceApproval)}:{}),
          ...(landOwned!==undefined?{ownedApproval:validateConfirmedOwnedVehicleApproval(landOwned)}:{})
        }}:{})
  };
}

export function createJourneyRecord({sceneId,tokenId,atlasRevision,itinerary,
  journeyDestination=null,title=null,startedWorldTime=null,startedTimeLabel=null,
  routeTargets=null,initialAnchor=null,approvedPath=null,
  playbackSecondsPerHour=null,now=new Date().toISOString()}={}){
  if(!sceneId||!tokenId||!Number.isSafeInteger(atlasRevision))
    throw Error("Journey recovery requires a Scene, assigned token, and Atlas revision.");
  const leg=journeyLegFromItinerary(itinerary);
  if(approvedPath)leg.approvedPath=validateApprovedJourneyPath(approvedPath);
  const selectedDestination=journeyDestination??leg.destination;
  if(!validPoint(selectedDestination))throw Error("Journey destination must be a valid Point B.");
  return {
    schemaVersion:JOURNEY_JOURNAL_SCHEMA,status:"moving",
    sceneId:String(sceneId),tokenId:String(tokenId),atlasRevision,
    destination:point(selectedDestination),createdAt:now,updatedAt:now,
    ...(routeTargets?{routeTargets:validateJourneyTargets(routeTargets)}:{}),
    ...(playbackSecondsPerHour!==null?
      {playbackSecondsPerHour:validatePlaybackSetting(playbackSecondsPerHour)}:{}),
    ...(initialAnchor?{lastConfirmedAnchor:validateJourneyAnchor(initialAnchor)}:{}),
    ...(title?{title:String(title).trim()}:{}),
    ...(Number.isFinite(startedWorldTime)?{startedWorldTime}:{}),
    ...(startedTimeLabel?{startedTimeLabel:String(startedTimeLabel)}:{}),
    legs:[leg],day:{todayHours:0,permittedExtraUntil:0,restEvents:0,lastForcedCheck:null}
  };
}

/** Validating untrusted Journal flags must fail closed, never move a token. */
export function validateJourneyRecord(value){
  if(!value||value.schemaVersion!==JOURNEY_JOURNAL_SCHEMA||
      !STATUSES.has(value.status)||!value.sceneId||!value.tokenId||
      !Number.isSafeInteger(value.atlasRevision)||!validPoint(value.destination)||
      (value.playbackSecondsPerHour!==undefined&&
        (!Number.isFinite(value.playbackSecondsPerHour)||
          value.playbackSecondsPerHour<0.5||value.playbackSecondsPerHour>30))||
      (value.title!==undefined&&(typeof value.title!=="string"||
        !value.title.trim()||value.title.length>240))||
      ["startedWorldTime","arrivedWorldTime"].some(key=>
        value[key]!==undefined&&!Number.isFinite(value[key]))||
      ["startedTimeLabel","arrivedTimeLabel"].some(key=>
        value[key]!==undefined&&(typeof value[key]!=="string"||
          !value[key].trim()||value[key].length>100))||
      !Array.isArray(value.legs)||!value.legs.length||value.legs.length>24||
      value.legs.some(leg=>!validPoint(leg.departure)||!validPoint(leg.destination)||
        !Number.isFinite(leg.movingHours)||leg.movingHours<=0||
        !Number.isFinite(leg.speedPerHour)||leg.speedPerHour<=0||
        !Number.isFinite(leg.distance)||leg.distance<0||
        !Number.isFinite(leg.completedMovingHours)||leg.completedMovingHours<0||
        leg.completedMovingHours>leg.movingHours+1e-4||
        !Number.isFinite(leg.completedPercent)||leg.completedPercent<0||leg.completedPercent>100||
        !Array.isArray(leg.events)||leg.events.length>2048||
        leg.events.some(event=>!event||typeof event!=="object"||
          ["startedWorldTime","endedWorldTime"].some(key=>
            event[key]!==undefined&&!Number.isFinite(event[key]))||
          ["startedTimeLabel","endedTimeLabel"].some(key=>
            event[key]!==undefined&&(typeof event[key]!=="string"||
              event[key].length>100)))||
        !Array.isArray(leg.directions)||leg.directions.length>4096||
        leg.directions.some(step=>
          (step.costBreakdown!==undefined&&!validPublicCostBreakdown(step.costBreakdown))||
          (step.costBaseMinutes!==undefined&&
           (!Array.isArray(step.costBreakdown)||!Number.isSafeInteger(step.costBaseMinutes)||
            step.costBaseMinutes<0||!Number.isSafeInteger(step.costTotalMinutes)||
            step.costTotalMinutes<0||
            step.costBaseMinutes+step.costBreakdown.reduce((sum,p)=>sum+p.deltaMinutes,0)!==
              step.costTotalMinutes)))||
        (leg.participation!==undefined&&
          !(()=>{try{validateJourneyParticipation(leg.participation);return true;}catch{return false;}})())||
        (leg.livestock!==undefined&&
          (!(()=>{try{validateJourneyLivestock(leg.livestock);return true;}catch{return false;}})()||
            !(leg.transport?.methodId===leg.livestock.methodId&&
              leg.transport?.surface===leg.livestock.surface||
              leg.livestock.surface==="land"&&
                (leg.travelMethod?.id===leg.livestock.methodId||
                  !leg.travelMethod&&!leg.transport&&
                  leg.livestock.methodId==="walking"))))||
        (leg.approvedPath!==undefined&&
          !isApprovedJourneyPath(leg.approvedPath))||
        (leg.transport!==undefined&&!isTransportJourneyInfo(leg.transport))||
        (leg.convoy!==undefined&&(leg.transport!==undefined?
          !isMixedLandTransport(leg.transport)||leg.convoy?.schemaVersion!==2:
          !leg.travelMethod||leg.travelMethod.id!=="walking"))||
        (isMixedLandTransport(leg.transport)&&leg.convoy===undefined)||
        (leg.travelMethod!==undefined&&!validJourneyMethod(leg.travelMethod))||
        (leg.transport!==undefined&&leg.travelMethod!==undefined))||
      !Number.isFinite(value.day?.todayHours)||value.day.todayHours<0||
      value.day.todayHours>24||
      !Number.isFinite(value.day?.permittedExtraUntil)||
      value.day.permittedExtraUntil<0||value.day.permittedExtraUntil>24||
      !Number.isSafeInteger(value.day?.restEvents)||value.day.restEvents<0||
      value.day.restEvents>48)
    throw Error("This Atlas Journey Journal has invalid recovery metadata.");
  for(const [index,leg] of value.legs.entries()){
    const service=leg.transport?.serviceApproval??leg.travelMethod?.serviceApproval;
    if(service&&(leg.transport?.continuation||leg.travelMethod?.serviceContinuation)){
      const prior=value.legs[index-1];
      const priorService=prior?.transport?.serviceApproval??prior?.travelMethod?.serviceApproval;
      if(!priorService||prior.completedPercent>=99.999||
          (prior.transport?.methodId??prior.travelMethod?.id)!==(leg.transport?.methodId??leg.travelMethod?.id)||
          JSON.stringify(validateHiredServiceApproval(priorService))!==JSON.stringify(validateHiredServiceApproval(service)))
        throw Error("Invalid approved service continuation.");
    }
    const owned=leg.transport?.ownedApproval??leg.travelMethod?.ownedApproval;
    const priorOwned=value.legs[index-1];
    const priorApproval=priorOwned?.transport?.ownedApproval??priorOwned?.travelMethod?.ownedApproval;
    const continuesOwned=priorApproval&&priorOwned.completedPercent<99.999;
    const ownedContinuation=leg.transport?.continuation||leg.travelMethod?.ownedContinuation;
    if(continuesOwned&&(!owned||!ownedContinuation))
      throw Error("Invalid replacement of unfinished owned service.");
    if(owned){
      const approval=validateConfirmedOwnedVehicleApproval(owned);
      if(leg.participation!==undefined)
        validateJourneyParticipation(leg.participation,{ownedApproval:approval});
      if(ownedContinuation){
        if(!continuesOwned||
            Boolean(priorOwned.transport)!==Boolean(leg.transport)||
            priorOwned.transport?.arrivalCheckpointId!==leg.transport?.arrivalCheckpointId||
            priorOwned.speedPerHour!==leg.speedPerHour||
            priorOwned.destination.x!==leg.destination.x||
            priorOwned.destination.y!==leg.destination.y||
            JSON.stringify(priorApproval)!==JSON.stringify(approval)||
            JSON.stringify(priorOwned.participation)!==JSON.stringify(leg.participation))
          throw Error("Invalid approved owned service continuation.");
      }
    }
    const priorMixed=value.legs[index-1];
    if(priorMixed?.convoy?.methods?.some(m=>m.ownedApproval)&&priorMixed.completedPercent<99.999&&
        (JSON.stringify(priorMixed.convoy)!==JSON.stringify(leg.convoy)||
          JSON.stringify(priorMixed.participation)!==JSON.stringify(leg.participation)||
          priorMixed.destination.x!==leg.destination.x||priorMixed.destination.y!==leg.destination.y||
          priorMixed.terrainAware!==leg.terrainAware||
          Boolean(priorMixed.transport)!==Boolean(leg.transport)||
          priorMixed.transport?.arrivalCheckpointId!==leg.transport?.arrivalCheckpointId))
      throw Error("Invalid approved owned convoy continuation.");
    if(leg.convoy!==undefined){
      const convoy=validateApprovedConvoy(leg.convoy);
      if(convoy.methods?.some(m=>m.ownedApproval)){
        if(!leg.participation)throw Error("The approved owned convoy traveler manifest is missing.");
        validateJourneyParticipation(leg.participation,{convoy});
      }
      if(Math.abs(convoy.speedPerHour-leg.speedPerHour)>1e-7)
        throw Error("Approved convoy speed differs from the saved journey leg.");
    }
  }
  for(const leg of value.legs)
    if(leg.uncreditedNativeMove!==undefined)validatePendingNativeMove(leg.uncreditedNativeMove);
  if(value.passengerRest!==undefined)validatePassengerRestMetadata(value.passengerRest);
  if(value.pendingNativeMove!==undefined&&value.pendingNativeMove!==null)
    validatePendingNativeMove(value.pendingNativeMove);
  // Optional in schema 1: existing Journeys continue to load without a forced
  // migration or a write-on-read. Newly created Journeys use A/B/C targets.
  if(value.routeTargets!==undefined)validateJourneyTargets(value.routeTargets);
  if(value.lastConfirmedAnchor!==undefined)
    validateJourneyAnchor(value.lastConfirmedAnchor);
  return structuredClone(value);
}

export function checkpointJourneyRecord(record,{schedule,progress,status,
  worldTravelSeconds=0,worldRestSeconds=0,
  arrivedWorldTime=null,arrivedTimeLabel=null,confirmedAnchor=null,
  arrivedCheckpoint=null,checkpointTolerancePixels=.01,
  now=new Date().toISOString()}={}){
  const next=validateJourneyRecord(record);
  if(!STATUSES.has(status)||!Number.isFinite(progress)||progress<0||progress>100||
      !schedule||!Number.isFinite(schedule.completedHours)||
      !Number.isFinite(worldTravelSeconds)||!Number.isFinite(worldRestSeconds))
    throw Error("Invalid confirmed journey checkpoint.");
  // Terminal decisions are durable GM history, never a transient animation
  // phase. A late canvas teardown or pending UI callback cannot reopen them.
  if(["completed","ended"].includes(next.status)&&status!==next.status)
    throw Error("A finalized Journey cannot return to an active or interrupted state.");
  if(status==="completed"&&next.pendingNativeMove)
    throw Error("A pending native TokenDocument move cannot be marked as arrived.");
  const leg=next.legs.at(-1);
  leg.completedMovingHours=schedule.completedHours;
  leg.completedPercent=progress;
  leg.events=structuredClone(schedule.events);
  leg.worldTravelSeconds=Math.max(0,Math.round(worldTravelSeconds));
  leg.worldRestSeconds=Math.max(0,Math.round(worldRestSeconds));
  next.day={todayHours:schedule.todayHours,
    permittedExtraUntil:schedule.permittedExtraUntil,
    restEvents:schedule.restEvents,
    lastForcedCheck:structuredClone(schedule.lastForcedCheck)};
  next.status=status;next.updatedAt=now;
  if(confirmedAnchor)next.lastConfirmedAnchor=validateJourneyAnchor(confirmedAnchor);
  if(next.routeTargets&&progress>=99.999&&arrivedCheckpoint?.id){
    next.routeTargets=confirmJourneyTarget(next.routeTargets,{
      checkpointId:arrivedCheckpoint.id,position:arrivedCheckpoint.point,
      tolerancePixels:checkpointTolerancePixels,
      transport:leg.transport
    });
  }
  if(status==="completed"&&next.routeTargets&&progress>=99.999)
    next.routeTargets.nextTargetIndex=next.routeTargets.targets.length;
  if(status==="completed"){
    if(Number.isFinite(arrivedWorldTime))next.arrivedWorldTime=arrivedWorldTime;
    if(arrivedTimeLabel)next.arrivedTimeLabel=String(arrivedTimeLabel);
  }
  return validateJourneyRecord(next);
}

export function resumeJourneyRecord(record,{itinerary,atlasRevision,
  journeyDestination=null,approvedPath=null,leavePendingMoveUncredited=false,
  now=new Date().toISOString()}={}){
  const next=validateJourneyRecord(record);
  if(!RECOVERABLE.has(next.status)||atlasRevision!==next.atlasRevision||
      next.legs.length>=24)throw Error("This journey cannot safely resume. Plan a new route.");
  const resumed=journeyLegFromItinerary(itinerary);
  const old=next.legs.at(-1);
  if(next.pendingNativeMove||leavePendingMoveUncredited){
    const intent=next.pendingNativeMove;
    if(!leavePendingMoveUncredited||!intent||intent.arrivalEvidence||intent.partialEvidence||
        next.status!=="interrupted"||!isUnfinishedJourneyLeg(next))
      throw Error("The native checkpoint requires reconciliation before travel.");
    old.uncreditedNativeMove=intent;
    next.pendingNativeMove=null;
  }
  if(isUnfinishedJourneyLeg(next)&&old?.convoy){
    if(Math.abs(resumed.speedPerHour-old.speedPerHour)>1e-7)
      throw Error("The saved convoy speed must be retained before recovery.");
    if(old.convoy.methods?.some(m=>m.ownedApproval)&&
        (JSON.stringify(resumed.convoy)!==JSON.stringify(old.convoy)||
          old.destination.x!==resumed.destination.x||old.destination.y!==resumed.destination.y||
          old.terrainAware!==resumed.terrainAware))
      throw Error("Recovery cannot change the approved owned convoy.");
    resumed.convoy=validateApprovedConvoy(old.convoy);
    if(isMixedLandTransport(old.transport)){
      if(!isMixedLandTransport(resumed.transport)||
          resumed.transport.arrivalCheckpointId!==old.transport.arrivalCheckpointId||
          resumed.destination.x!==old.destination.x||
          resumed.destination.y!==old.destination.y||
          resumed.terrainAware!==old.terrainAware)
        throw Error("The approved convoy checkpoint and terrain mode must be retained before recovery.");
    }else{
      if(resumed.transport!==undefined)
        throw Error("An ordinary approved convoy cannot change to checkpoint transport during recovery.");
      resumed.travelMethod=structuredClone(old.travelMethod);
    }
  }
  if(isUnfinishedJourneyLeg(next)){
    const approvedService=old.transport?.serviceApproval??old.travelMethod?.serviceApproval;
    const resumedService=resumed.transport?.serviceApproval??resumed.travelMethod?.serviceApproval;
    if(approvedService!==undefined||resumedService!==undefined){
      if(JSON.stringify(approvedService)!==JSON.stringify(resumedService)||
          old.transport?.methodId!==resumed.transport?.methodId||
          old.transport?.arrivalCheckpointId!==resumed.transport?.arrivalCheckpointId||
          old.travelMethod?.id!==resumed.travelMethod?.id)
        throw Error("Recovery cannot change the approved hired service.");
      if(resumed.travelMethod)resumed.travelMethod.serviceContinuation=true;
    }
    const approvedOwned=old.transport?.ownedApproval??old.travelMethod?.ownedApproval;
    const resumedOwned=resumed.transport?.ownedApproval??resumed.travelMethod?.ownedApproval;
    if(approvedOwned!==undefined||resumedOwned!==undefined){
      if(JSON.stringify(approvedOwned)!==JSON.stringify(resumedOwned)||
          Boolean(old.transport)!==Boolean(resumed.transport)||
          old.transport?.methodId!==resumed.transport?.methodId||
          old.travelMethod?.id!==resumed.travelMethod?.id||
          old.transport?.arrivalCheckpointId!==resumed.transport?.arrivalCheckpointId||
          old.speedPerHour!==resumed.speedPerHour||resumed.transport&&!resumed.transport.continuation||
          old.destination.x!==resumed.destination.x||old.destination.y!==resumed.destination.y)
        throw Error("Recovery cannot change the approved owned service.");
      if(resumed.travelMethod)resumed.travelMethod.ownedContinuation=true;
    }
    // Interruption never authorizes changing a previously approved roster.
    if(old.participation!==undefined){
      if(resumed.participation!==undefined&&
          JSON.stringify(resumed.participation)!==JSON.stringify(old.participation))
        throw Error("Recovery cannot change approved Journey participation.");
      resumed.participation=validateJourneyParticipation(old.participation);
    }else if(resumed.participation!==undefined){
      throw Error("An older unfinished Journey cannot gain an unapproved traveler manifest.");
    }
    if(old.livestock!==undefined){
      if(resumed.livestock!==undefined&&
          JSON.stringify(resumed.livestock)!==JSON.stringify(old.livestock))
        throw Error("Recovery cannot change the approved livestock boarding manifest.");
      resumed.livestock=validateJourneyLivestock(old.livestock);
    }else if(resumed.livestock!==undefined){
      throw Error("An unfinished Journey cannot add an unapproved livestock manifest.");
    }
  }
  if(approvedPath)resumed.approvedPath=validateApprovedJourneyPath(approvedPath);
  next.legs.push(resumed);
  // The final Point B is independent of each checkpoint-bound travel leg.
  // A new destination may replace it only after an explicit GM route choice.
  if(journeyDestination!==null){
    if(!validPoint(journeyDestination))throw Error("Journey destination must be a valid Point B.");
    next.destination=point(journeyDestination);
  }
  next.status="moving";next.updatedAt=now;
  // A recovered active leg is not an arrival, even if an older beta left a
  // terminal stamp in otherwise recoverable metadata. Do not repeat it on the
  // following leg or display a false arrival after an interruption.
  delete next.arrivedWorldTime;
  delete next.arrivedTimeLabel;
  return validateJourneyRecord(next);
}

/** A canvas interruption must finish the approved leg before proceeding to Point B. */
export function isUnfinishedJourneyLeg(record){
  const leg=record?.legs?.at(-1);
  return Boolean(leg&&Number.isFinite(leg.completedPercent)&&
    leg.completedPercent<99.999);
}

/** Resolve the safe re-entry target without mutating saved Journal metadata. */
export function journeyRecoveryRouteDestination(record){
  const saved=validateJourneyRecord(record);
  const current=isUnfinishedJourneyLeg(saved)?saved.legs.at(-1):saved;
  return point(current.destination);
}

export function eligibleJourneyRecord(record,{sceneId,tokenId,atlasRevision}={}){
  try{
    const saved=validateJourneyRecord(record);
    return RECOVERABLE.has(saved.status)&&saved.sceneId===sceneId&&
      saved.tokenId===tokenId&&saved.atlasRevision===atlasRevision;
  }catch{return false;}
}

export function formatJourneyJournalHTML(raw,{settings=globalThis.game?.settings,
  systemId=globalThis.game?.system?.id}={}){
  const record=validateJourneyRecord(raw);
  const title=record.status==="completed"?"Completed":record.status==="ended"?"Ended":
    record.status==="interrupted"?(record.pendingNativeMove?
      "Interrupted — native checkpoint review required":"Interrupted — may resume"):
    record.status==="paused"?"Paused — may resume":"In progress";
  const confirmedMoving=confirmedJourneyMovingHours(record);
  const underway=validatePassengerRestMetadata(record.passengerRest);
  const pendingRestText=underway?
    `<p class="atlas-journey-notice"><strong>Passenger rest aboard underway:</strong> ${escapeHTML(underway.action)} rest, `+
    `${escapeHTML(formatNavigationDuration(Math.max(0,underway.startedAtMovingHours+
      underway.hours-confirmedMoving),24))} of sailing time remaining. `+
    `Rest progress continues across a recovered voyage; no extra World time is added.</p>`:"";
  const confirmedBreaks=record.legs.reduce((sum,leg)=>sum+
    leg.events.reduce((hours,event)=>hours+(isRestUnderway(event.action)?0:(Number(event.hours)||0)),0),0);
  const clockMoving=record.legs.reduce((sum,leg)=>sum+leg.worldTravelSeconds,0);
  const clockBreaks=record.legs.reduce((sum,leg)=>sum+leg.worldRestSeconds,0);
  let shownService=null,shownConvoy=null,shownOwned=null,shownLivestock=null;
  const legGroups=[];
  for(const [index,leg] of record.legs.entries()){
    const prior=record.legs[index-1];
    const continues=prior&&prior.completedPercent<99.999&&
      (leg.transport?.continuation&&leg.transport.methodId===prior.transport?.methodId&&
        leg.transport.arrivalCheckpointId===prior.transport.arrivalCheckpointId||
        (leg.travelMethod?.ownedContinuation||leg.travelMethod?.serviceContinuation)&&
        leg.travelMethod.id===prior.travelMethod?.id);
    if(!continues)legGroups.push([]);
    legGroups.at(-1).push({leg,prior});
  }
  const legs=legGroups.map((group,index)=>{
    const label="Leg "+(index+1);
    const segments=group.map(({leg,prior},segmentIndex)=>{
      const sectionLabel=group.length===1?label:"Segment "+(segmentIndex+1);
      const heading=group.length===1?"h3":"h4";
      // Render from retained native Scene units; never rewrite historical Journal flags.
      const displayDistance=amount=>{
        const display=atlasDisplayDistance(amount,leg.units,settings,systemId);
        return Number(display.value).toFixed(2)+" "+display.unit;
      };
      const timeline=confirmedJourneyDirections(leg.directions,leg.events,{
        travelHours:leg.movingHours,speed:leg.speedPerHour,
        terrainAware:leg.terrainAware,confirmedHours:leg.completedMovingHours});
      const transportLines=confirmedTransportJourneyLines(leg.transport,{
        movingHours:leg.completedMovingHours,
        complete:leg.completedPercent>=99.999}).map(line=>
        `<li class="atlas-journey-transport-event">${escapeHTML(line)}</li>`).join("");
      const convoySpeed=n=>{
        const shown=atlasDisplaySpeed(n,leg.units,settings,systemId);
        const unit=shown.unit==="mi/hour"?"mph":
          shown.unit==="km/hour"?"kph":shown.unit;
        return Number(shown.value).toFixed(2)+" "+unit;
      };
      const fare=leg.convoy&&[2,3].includes(leg.convoy.schemaVersion)?
        mixedTransportFareBreakdown(leg.convoy.methods,
          systemId==="dnd5e"?globalThis.CONFIG?.DND5E?.currencies:undefined):null;
      const tiered=leg.convoy?.sharedDailyHours!==undefined;
      const cargo=leg.convoy?.schemaVersion===1;
      const cargoFare=cargo?walkingCargoFareBreakdown(leg.convoy.hires,
        systemId==="dnd5e"?globalThis.CONFIG?.DND5E?.currencies:undefined):null;
      const tracksQuote=tiered||cargo;
      const convoyKey=tracksQuote?JSON.stringify(leg.convoy):null;
      const continuingConvoy=tracksQuote&&prior?.completedPercent<99.999&&
        JSON.stringify(prior.convoy)===convoyKey;
      if(!continuingConvoy)shownConvoy=null;
      const repeatMixed=continuingConvoy&&shownConvoy===convoyKey;
      const convoyLines=leg.convoy&&leg.completedMovingHours>0?(
        [2,3].includes(leg.convoy.schemaVersion)?[
          "The Group traveled together using mixed transportation at "+
            convoySpeed(leg.convoy.speedPerHour)+".",
          ...leg.convoy.methods.map(m=>{
            const assignment=describeConfirmedTravelers(leg.convoy)
              .find(item=>item.key===m.key);
            const riders=m.passengers+" "+(m.passengers===1?"traveler":"travelers");
            const label=m.role==="walking"?"Walking: "+
              (assignment?.travelers??riders):m.methodName+": "+
              (m.role==="cargo"?"Cargo only":(assignment?.travelers??riders+" riding"))+
              " · "+m.units+" "+(m.units===1?"unit":"units");
            const cost=fare.rows.find(row=>row.key===m.key);
            const service=m.serviceApproval;
            const tier=service?" · "+service.serviceLevel+" service · "+service.advertisedCrew+
              " advertised crew per unit · supports "+service.advertisedDailyHours+
              "h/day; shared "+service.dailyHours+"h/day":"";
            const owned=m.ownedApproval;
            const staffing=owned?" · "+owned.passengerSeats+"/"+owned.passengerCapacity+
              " passenger seats · shared "+owned.dailyHours+"h/day · "+
              owned.units.map(u=>u.name+" — Unit "+u.unitIndex+": "+
                (u.configured?u.staffedCrew+"/"+u.requiredCrew+" crew":"Roster unconfigured")+
                " · "+u.paidCrew+" paid"+(u.namedCrew.length?" · "+u.namedCrew.map(c=>c.name).join(", "):"")).join("; ")+
              (owned.belowMinimum?" · Below-minimum staffing acknowledged":""):"";
            return label+tier+staffing+(cost&&!repeatMixed?" · "+cost.label:"");
          }),
          (repeatMixed?"Continuing previously approved mixed service; no new fare.":
            !tiered&&isMixedLandTransport(leg.transport)&&leg.transport.continuation?
            "Previously approved transportation cost: "+fare.total.label+
              " (not an additional quote; no currency deducted).":
            "Estimated transportation cost: "+fare.total.label+
              " (planned leg quote; no currency deducted)."),
          ...(leg.convoy.gmWalkingPaceOverride?[
            "GM-approved walking pace exception: recommended "+
              convoySpeed(leg.convoy.suggestedSpeedPerHour)+
              ", approved "+convoySpeed(leg.convoy.speedPerHour)+
              " for this Journey; Actor speeds were not changed."]:[])
        ]:[
          "The party walked together with hired cargo transport at "+
            convoySpeed(leg.convoy.speedPerHour)+" (approved convoy pace).",
          ...(leg.convoy.gmWalkingPaceOverride?[
            "GM-approved walking pace exception: recommended "+
              convoySpeed(leg.convoy.suggestedSpeedPerHour)+
              ", approved "+convoySpeed(leg.convoy.speedPerHour)+
              " for this Journey; Actor movement speeds were not changed."]:[]),
          ...leg.convoy.hires.map(h=>h.units+" cargo-only "+h.methodName+
            (repeatMixed?"": " (estimated fare "+cargoFare.rows.find(row=>row.key===h.methodId).label+
              "; not charged).")),
          repeatMixed?"Continuing previously approved cargo service; no new fare.":
            "Estimated transportation cost: "+cargoFare.total.label+" (planned leg quote; no currency deducted)."
        ]).map(line=>'<li class="atlas-journey-transport-event">'+escapeHTML(line)+"</li>").join(""):"";
      if(tracksQuote&&leg.completedMovingHours>0)shownConvoy=convoyKey;
      const landMethod=leg.travelMethod&&leg.completedMovingHours>0&&
        !leg.convoy?
        `<li class="atlas-journey-transport-event">The party traveled using ${escapeHTML(leg.travelMethod.name)} (`+
          `${escapeHTML(leg.travelMethod.arrangement==="hire"?"hired":"party-owned")}).`+
          ` No automatic purchase, booking or currency deduction occurred.</li>`:"";
      const service=leg.transport?.serviceApproval??leg.travelMethod?.serviceApproval;
      const continuingService=Boolean(leg.transport?.continuation||leg.travelMethod?.serviceContinuation);
      if(!continuingService||!service)shownService=null;
      let serviceLines="";
      if(service&&leg.completedMovingHours>0){
        const approved=validateHiredServiceApproval(service);
        const key=JSON.stringify(approved);
        const money=cp=>systemId==="dnd5e"?(cp<0?"-":"")+
          dndCurrencyBreakdown(Math.abs(cp),globalThis.CONFIG?.DND5E?.currencies).label:cp+" CP";
        const line=continuingService&&shownService===key?
          "Continuing previously approved service; no new fare.":
          "Approved hired service: "+approved.serviceLevel+" · "+approved.advertisedCrew+
          " advertised crew per unit · "+approved.units+" unit(s) · "+approved.dailyHours+"h/day. "+
          "Original estimated total: "+money(approved.totalCp)+" ("+
          describeTransportationFareRows(approved).map(([label,value])=>label+": "+value).join("; ")+
          "). Fare components before rounding. No currency deducted.";
        serviceLines=`<li class="atlas-journey-transport-event">${escapeHTML(line)}</li>`;
        shownService=key;
      }
      const owned=leg.transport?.ownedApproval??leg.travelMethod?.ownedApproval;
      const continuingOwned=Boolean(leg.transport?.continuation||leg.travelMethod?.ownedContinuation);
      if(!owned||!continuingOwned)shownOwned=null;
      if(owned&&leg.completedMovingHours>0){
        const approved=validateConfirmedOwnedVehicleApproval(owned);
        const key=JSON.stringify(approved);
        const money=cp=>systemId==="dnd5e"?
          dndCurrencyBreakdown(cp,globalThis.CONFIG?.DND5E?.currencies).label:cp+" CP";
        const lines=continuingOwned&&shownOwned===key?
          ["Continuing previously approved owned service; no new fare."]:[
            "Approved owned service: "+approved.units.length+" unit(s) · "+approved.passengerSeats+
              "/"+approved.passengerCapacity+" passenger seats · "+approved.dailyHours+"h/day. "+
              (approved.belowMinimum?"Below-minimum staffing acknowledged. ":""),
            ...approved.units.map(unit=>unit.name+" — Unit "+unit.unitIndex+": "+
              (unit.configured?unit.staffedCrew+"/"+unit.requiredCrew+" crew · "+unit.tier:
                "Roster unconfigured · "+unit.requiredCrew+" reference crew")+" · "+
              unit.paidCrew+" paid crew"+(unit.namedCrew.length?" · "+
                unit.namedCrew.map(c=>c.name+(c.duty?" ("+c.duty+")":"")).join(", "):"")),
            "Original estimated total: "+money(approved.totalCp)+" ("+
              describeTransportationFareRows(approved,{owned:true}).map(([label,value])=>label+": "+value).join("; ")+
              "). Fare components before rounding. No currency deducted."
          ];
        serviceLines+=lines.map(line=>'<li class="atlas-journey-transport-event">'+escapeHTML(line)+'</li>').join("");
        shownOwned=key;
      }
      const participants=leg.participation&&leg.completedMovingHours>0?
        (p=>`<div class="atlas-journey-leg-group"><h4>Confirmed Travelers</h4>`+
          `<p>The Group explorer token represents only the travelers listed as traveling `+
          `for this Atlas leg; native Group membership is unchanged.</p><ul>`+
          p.people.map(person=>`<li>${escapeHTML(person.name)} — `+
            (person.traveling?"Traveling ("+escapeHTML(person.methodKey)+")":"Not traveling")+
            `</li>`).join("")+`</ul></div>`)(validateJourneyParticipation(leg.participation)):"";
      const mountKey=leg.livestock?JSON.stringify(leg.livestock):null;
      const continuingMounts=mountKey!==null&&prior?.completedPercent<99.999&&
        JSON.stringify(prior.livestock)===mountKey;
      if(!continuingMounts)shownLivestock=null;
      const repeatedMounts=continuingMounts&&shownLivestock===mountKey;
      // Only suppress a manifest subtotal when the retained service actually
      // accounts for the same physical animals and amount.
      const mountInService=service&&leg.livestock&&service.livestockCount>0&&
        service.livestockCount===leg.livestock.resources.reduce((n,m)=>n+m.aboard,0)&&
        service.livestockFareCp===leg.livestock.estimatedFareCp;
      const livestock=leg.livestock&&leg.completedMovingHours>0?
        (manifest=>`<div class="atlas-journey-leg-group"><h4>Confirmed Mount Movement</h4>`+
          `<p>Physical mount participation is Atlas Journey metadata; the native Group `+
          `and Actor quantities are unchanged.</p><ul>`+
          manifest.resources.map(m=>`<li>${escapeHTML(m.name)}: `+
            (m.aboard?m.aboard+" of "+m.quantity+
              (manifest.carried?" carried":manifest.surface==="land"?" accompanied":" embarked"):
              "Stayed behind ("+m.quantity+")")+`</li>`).join("")+`</ul>`+
          (manifest.surface==="land"&&!manifest.carried?"":
            `<p>Animal accommodation: ${manifest.capacityPerUnit===null?
              "unlimited by default":manifest.capacityPerUnit+" spaces/vehicle"} `+
            `· ${manifest.units} vehicle(s). `+
            (repeatedMounts?"Previously approved animal accommodation; no new fare.":
              mountInService?"Mount fare is included in the approved service breakdown; no deduction.":
              "Estimated animal fare: "+escapeHTML(systemId==="dnd5e"?
                dndCurrencyBreakdown(manifest.estimatedFareCp,
                  globalThis.CONFIG?.DND5E?.currencies).label:
                manifest.estimatedFareCp+" CP")+" (included in total; no deduction).")+`</p>`)+
          `</div>`)(validateJourneyLivestock(leg.livestock)):"";
      if(mountKey!==null&&leg.completedMovingHours>0)shownLivestock=mountKey;
      const rows=timeline.map(step=>step.kind==="journey-event"?
        `<li class="atlas-journey-rest-event"><strong>${escapeHTML(step.label)}</strong> after `+
        `${escapeHTML(formatNavigationDuration(step.atHours,24))} on this leg`+
        (step.todayHours!==null?
          ` (${escapeHTML(formatNavigationDuration(step.todayHours,24))} traveled today)`:
          "")+
        (step.hours?(isRestUnderway(step.action)?
          ` — ${escapeHTML(formatNavigationDuration(step.hours,24))} resting while underway`:
          ` (+${escapeHTML(formatNavigationDuration(step.hours,24))})`):"")+
        (step.startedTimeLabel?` — World time: ${escapeHTML(step.startedTimeLabel)}`:"")+
        (step.endedTimeLabel&&step.endedTimeLabel!==step.startedTimeLabel?
          ` to ${escapeHTML(step.endedTimeLabel)}`:
          (step.hours&&!isRestUnderway(step.action)&&step.endedTimeLabel===step.startedTimeLabel?
            " (World clock unchanged)":""))+"</li>":
        `<li class="atlas-journey-direction">${escapeHTML(step.instruction)} — ${escapeHTML(displayDistance(Number(step.distance)))}</li>`).join("");
      // Estimate from the approved, player-safe snapshot only. Never re-read
      // current World types, native Regions or previously committed time.
      const effects=leg.directions.flatMap(direction=>{
        const parts=direction.costBreakdown??[];
        if(!parts.length)return [];
        const line=direction.costBaseMinutes!==undefined?
          formatBasePlusExtras({baseMinutes:direction.costBaseMinutes,parts},
            hours=>formatNavigationDuration(hours,24)):
          // Legacy H23 snapshots have deltas but no base. Never remeasure them.
          parts.map(part=>(part.deltaMinutes<0?"−":"+")+
            formatNavigationDuration(Math.abs(part.deltaMinutes)/60,24)+
            " from "+part.label+" (×"+part.multiplier.toFixed(2)+")").join(" · ");
        return [{instruction:direction.instruction,line}];
      });
      const costText=effects.length?'<div class="atlas-journey-leg-group">'+
        '<h4>Estimated travel cost effects at approval</h4><ul>'+
        effects.map(part=>'<li>'+escapeHTML(part.instruction)+': '+
          escapeHTML(part.line)+'</li>').join("")+'</ul></div>':"";
      // Use the same tolerance as the confirmed-arrival predicate.
      const percent=leg.completedPercent>=99.999?100:Math.floor(leg.completedPercent);
      return `<section class="atlas-journey-leg" aria-label="${sectionLabel}">`+
        `<div class="atlas-journey-leg-header"><${heading}>${sectionLabel}: ${escapeHTML(leg.sceneName)}</${heading}>`+
        `<span class="atlas-journey-leg-progress-label">${percent}% confirmed</span></div>`+
        `<div class="atlas-journey-progress-track" role="progressbar" aria-label="${sectionLabel} confirmed progress" `+
        `aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">`+
        `<span class="atlas-journey-progress-fill" style="width:${percent}%"></span></div>`+
        `<p>Distance: ${escapeHTML(displayDistance(Number(leg.distance)))}; `+
        `Moving time: ${escapeHTML(formatNavigationDuration(leg.movingHours,24))}; `+
        `Confirmed progress: ${percent}% `+
        `(${escapeHTML(formatNavigationDuration(leg.completedMovingHours,24))} moving).</p>`+
        (leg.uncreditedNativeMove?`<p>GM replanned from the party token. Native checkpoint ${leg.uncreditedNativeMove.checkpointIndex+1} remained unverified and received no movement or World-time credit.</p>`:"")+
        participants+livestock+costText+
        (transportLines||landMethod||convoyLines||serviceLines?
          `<div class="atlas-journey-leg-group"><h4>Confirmed Transportation and Transfers</h4>`+
          `<ul>${transportLines}${landMethod}${convoyLines}${serviceLines}</ul></div>`:"")+
        `<div class="atlas-journey-leg-group"><h4>Confirmed Directions and Stops</h4>`+
        `<p class="atlas-journey-caption">The full planned route remains in this Journey's saved metadata. `+
        `Only confirmed travel and approved stops appear below.</p>`+
        (rows?`<ol>${rows}</ol>`:`<p>No confirmed directions or stops yet.</p>`)+
        "</div></section>";
    }).join("");
    return group.length===1?segments:
      `<section class="atlas-journey-leg" aria-label="${label}"><h3>${label}</h3>`+
      segments+"</section>";
  }).join("");
  const movingText=escapeHTML(formatNavigationDuration(confirmedMoving,24));
  const downtimeText=escapeHTML(formatNavigationDuration(confirmedBreaks,24));
  const elapsedText=escapeHTML(formatNavigationDuration(confirmedMoving+confirmedBreaks,24));
  const statusClass=record.status; // validated to a finite set above; never from arbitrary HTML.
  return `<article class="atlas-journey-journal atlas-journey-status-${statusClass}">`+
    `<header class="atlas-journey-banner">`+
    `<p class="atlas-journey-eyebrow">Atlas Navigation / Journey Log</p>`+
    `<h1>${escapeHTML(record.title??"Atlas Journey")} — ${escapeHTML(title)}</h1>`+
    `<p class="atlas-journey-status-badge">${escapeHTML(title)}</p>`+
    `<div class="atlas-journey-banner-times">`+
      (record.startedTimeLabel?`<p><strong>Departed (World time):</strong> `+
        `${escapeHTML(record.startedTimeLabel)}</p>`:"")+
      (record.status==="completed"&&record.arrivedTimeLabel?
        `<p><strong>Arrived (World time):</strong> `+
        `${escapeHTML(record.arrivedTimeLabel)}</p>`:"")+
    `</div></header>`+
    `<p class="atlas-journey-caption">Atlas automatically maintains this summary. `+
      `Add personal notes as a separate Journal page.</p>`+
    `<p class="atlas-journey-updated"><strong>Last updated:</strong> `+
      `${escapeHTML(record.updatedAt)}</p>`+
    `<section class="atlas-journey-overview" aria-label="Journey Overview">`+
      `<h2>Journey Overview</h2>`+pendingRestText+
      (record.pendingNativeMove?`<p class="atlas-journey-notice"><strong>Unresolved native checkpoint ${record.pendingNativeMove.checkpointIndex+1}:</strong> `+
        `Only durably confirmed travel is included below. Pending movement and time require GM review.</p>`:"")+
      `<div class="atlas-journey-metrics">`+
        `<div><span>Moving</span><strong>${movingText}</strong></div>`+
        `<div><span>Downtime</span><strong>${downtimeText}</strong></div>`+
        `<div><span>Elapsed</span><strong>${elapsedText}</strong></div>`+
      `</div>`+
      `<p class="atlas-journey-timing">Confirmed moving: ${movingText}; `+
        `confirmed downtime: ${downtimeText}; elapsed: ${elapsedText}.</p>`+
      `<p class="atlas-journey-clock">Foundry World time recorded: `+
        `${escapeHTML(formatNavigationDuration((clockMoving+clockBreaks)/3600,24))} `+
        `(moving ${escapeHTML(formatNavigationDuration(clockMoving/3600,24))}, `+
        `breaks ${escapeHTML(formatNavigationDuration(clockBreaks/3600,24))}).</p>`+
    `</section>`+legs+`</article>`;
}

export function findRecoverableJourney(journals,{sceneId,tokenId,atlasRevision}){
  const found=[...(journals??[])].filter(journal=>eligibleJourneyRecord(
    journal.getFlag?.(MODULE_ID,JOURNEY_JOURNAL_FLAG),
    {sceneId,tokenId,atlasRevision}));
  found.sort((a,b)=>String(b.getFlag(MODULE_ID,JOURNEY_JOURNAL_FLAG).updatedAt)
    .localeCompare(String(a.getFlag(MODULE_ID,JOURNEY_JOURNAL_FLAG).updatedAt)));
  return found[0]??null;
}

let folderCreation=null;
/** Keep Journal organization separate from persisted journey state. Existing
 * matching World folders are reused, and concurrent new journeys share one
 * in-flight folder creation. Never move the user's other Journal Entries. */
export async function ensureJourneyLogFolder({folders=globalThis.game?.folders,
  create=globalThis.foundry?.documents?.Folder?.create?.bind(
    globalThis.foundry?.documents?.Folder)}={}){
  if(!globalThis.game?.user?.isGM)throw Error("Only a GM may organize Atlas Journey Journals.");
  const entries=[...(folders?.contents??folders??[])];
  const existing=entries.find(folder=>folder.type==="JournalEntry"&&
    (folder.getFlag?.(MODULE_ID,JOURNEY_FOLDER_FLAG)===true||
      folder.name===JOURNEY_JOURNAL_FOLDER));
  if(existing)return existing;
  if(folderCreation)return folderCreation;
  if(typeof create!=="function")throw Error("Foundry Journal folder creation is unavailable.");
  folderCreation=Promise.resolve().then(()=>create({name:JOURNEY_JOURNAL_FOLDER,
    type:"JournalEntry",flags:{[MODULE_ID]:{[JOURNEY_FOLDER_FLAG]:true}}}));
  try{
    const created=await folderCreation;
    if(!created?.id)throw Error("Foundry did not create the Atlas Journey folder.");
    return created;
  }finally{folderCreation=null;}
}

/** All writes go through one Journal; its Atlas flag is the recovery source.
 * Generated text lives in one dedicated managed page; users may add other pages. */
export async function saveJourneyJournal(record,{journal=null,create=null,
  folderProvider=ensureJourneyLogFolder,updatePage=true}={}){
  if(!globalThis.game?.user?.isGM)throw Error("Only a GM may save an Atlas Journey Journal.");
  const state=validateJourneyRecord(record);
  // Native movement checkpoints update the authoritative flag frequently;
  // do not regenerate the display page until a visible Journal sync is due.
  const html=!journal||updatePage?formatJourneyJournalHTML(state):null;
  if(!journal){
    const folder=await folderProvider();
    const JournalEntry=globalThis.foundry?.documents?.JournalEntry;
    const creator=create??(JournalEntry?.create?.bind(JournalEntry));
    if(typeof creator!=="function")throw Error("Foundry Journal creation is unavailable.");
    const page={name:JOURNEY_JOURNAL_PAGE,type:"text",text:{
      format:globalThis.CONST?.JOURNAL_ENTRY_PAGE_FORMATS?.HTML??1,content:html
    }};
    const data={name:state.title??`Atlas Journey — ${state.legs[0].sceneName}`,
      folder:folder.id,
      ownership:{default:globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.NONE??0},
      pages:[page],flags:{[MODULE_ID]:{[JOURNEY_JOURNAL_FLAG]:state}}};
    journal=await creator(data);
    if(!journal?.id)throw Error("Foundry did not create the Atlas Journey Journal.");
    return journal;
  }
  await persistJourneyState(journal,state);
  if(updatePage)await publishJourneySummary(journal,html);
  return journal;
}
