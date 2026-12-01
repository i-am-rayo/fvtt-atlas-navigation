/**
 * Foundry v14 adapter: bounded native TokenDocument moves through authored bends.
 * Each interval is submitted only after the preceding Journal confirmation.
 * No game rules, Journal writes, or World time are owned by this adapter.
 */
import {matchesNativeIntervalPath,preservesAuthoredNativePath} from "./navigation-native-movement-reconciliation.js";

const near=(a,b,tolerance)=>Number.isFinite(a?.x)&&Number.isFinite(a?.y)&&
  Number.isFinite(b?.x)&&Number.isFinite(b?.y)&&
  Math.hypot(a.x-b.x,a.y-b.y)<=tolerance;
const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)?
  {x:p.x,y:p.y}:null;
const separation=(a,b)=>point(a)&&point(b)?Math.hypot(a.x-b.x,a.y-b.y):null;
/**
 * A native continuation can report its full-path origin instead of the
 * previous Atlas interval's origin. Accept that form only if Foundry's
 * documented passed waypoints prove this exact approved interval, in order,
 * without a detour away from the submitted native path.
 */
function verifiedPassedInterval(movement,plan,checkpoint,tolerance){
  const passed=movement?.passed?.waypoints;
  if(!Array.isArray(passed)||passed.length<2)return false;
  const last=passed.findLastIndex(p=>near(p,checkpoint.point,tolerance));
  if(last<1)return false;
  let first=-1;
  for(let i=last-1;i>=0;i--){
    if(near(passed[i],checkpoint.from,tolerance)){first=i;break;}
  }
  if(first<0)return false;
  const start=checkpoint.pathStartIndex??
    plan.path.findIndex(p=>near(p,checkpoint.from,tolerance));
  const finish=checkpoint.pathEndIndex??
    plan.path.findIndex((p,i)=>i>start&&near(p,checkpoint.point,tolerance));
  if(start<0||finish<=start)return false;
  if(!near(plan.path[start],checkpoint.from,tolerance)||
      !near(plan.path[finish],checkpoint.point,tolerance))return false;
  const approved=plan.path.slice(start,finish+1);
  if(last!==passed.length-1)return false;
  return matchesNativeIntervalPath(approved,{
    id:movement.id,origin:passed[first],destination:movement.destination,
    passed:{waypoints:passed.slice(first,last+1)}
  },tolerance,plan.nativePath);
}

function checkpointDetails({token,movement,operationId,checkpoint,index,tolerance,
  originMatches,destinationMatches,documentMatches,reconciledFromPassed,
  observationPhase="move-hook",failureReason=null,failedChecks=[]}){
  const passed=movement?.passed?.waypoints;
  const pending=movement?.pending?.waypoints;
  return {
    observationPhase,failureReason,failedChecks,
    nativeOperationId:operationId,nativeMovementId:movement?.id??null,
    movementChain:Array.isArray(movement?.chain)?movement.chain.slice(0,16):[],
    nativeSubpathId:movement?.subpathId??null,
    nativeCheckpointKey:checkpoint?`${operationId}:${checkpoint.index}`:null,
    nativeCheckpointIndex:checkpoint?.index??index,
    atlasCheckpointId:checkpoint?.atlasCheckpointId??null,
    roadId:checkpoint?.roadId??null,segmentId:checkpoint?.segmentId??null,
    nearestRoadId:checkpoint?.nearestRoadId??null,
    nearestSegmentId:checkpoint?.nearestSegmentId??null,
    routeSeparationPixels:checkpoint?.routeSeparationPixels??null,
    expectedFrom:point(checkpoint?.from),expectedTo:point(checkpoint?.point),
    nativeOrigin:point(movement?.origin),nativeDestination:point(movement?.destination),
    tokenDocument:point(token),
    originDifferencePixels:separation(movement?.origin,checkpoint?.from),
    destinationDifferencePixels:separation(movement?.destination,checkpoint?.point),
    documentDifferencePixels:separation(token,checkpoint?.point),
    originMatches,destinationMatches,documentMatches,reconciledFromPassed,
    nativePathConstrained:movement?.constrained===true,
    passedWaypointCount:Array.isArray(passed)?passed.length:null,
    passedStart:point(passed?.[0]),passedEnd:point(passed?.at(-1)),
    pendingWaypointCount:Array.isArray(pending)?pending.length:null,
    pendingStart:point(pending?.[0]),pendingEnd:point(pending?.at(-1)),
    tolerancePixels:tolerance,
    ...(failureReason?{passedWaypoints:passed?.slice(0,4096),
      pendingWaypoints:pending?.slice(0,4096)}:{})
  };
}

/**
 * A TokenMovementOptions.id is set before any Document update. Subsequent
 * native checkpoints may carry that ID in movement.chain instead of id.
 * An interval contains exactly one terminal checkpoint.
 */
async function moveNativeInterval({
  token,plan,operationId,movementSpeed,animate=true,hooks,
  prepareCheckpoint,confirmCheckpoint,recordCheckpointEvidence=async()=>{},shouldStop=()=>false,
  tolerancePixels=1,signal=null,suspensionSignal=null,
  recordSuspendedEvidence=async()=>{},onCheckpointDiagnostics=null
}={}){
  if(typeof token?.move!=="function"||
      typeof token?.stopMovement!=="function"||
      typeof hooks?.on!=="function"||typeof hooks?.off!=="function"||
      typeof prepareCheckpoint!=="function"||
      typeof confirmCheckpoint!=="function"||
      !Array.isArray(plan?.path)||!plan.path.length||
      !Array.isArray(plan?.checkpoints)||!plan.checkpoints.length||
      !Number.isFinite(movementSpeed)||movementSpeed<=0||
      typeof operationId!=="string"||!operationId||
      (onCheckpointDiagnostics!==null&&typeof onCheckpointDiagnostics!=="function")||
      !Number.isFinite(tolerancePixels)||tolerancePixels<0||tolerancePixels>1)
    throw Error("Native checkpoint movement cannot start without v14 public movement controls.");

  let checkpointIndex=0;
  let failure=null;
  let inFlight=Promise.resolve(),evidenceWrite=null,observedMovement=null;
  let ended=false;
  let nativeStarted=false;
  let retryBoundaryPath=false;
  let abortListener=null;
  let abortPromise=null,suspendListener=null;
  const suspended=()=>suspensionSignal?.aborted&&!signal?.aborted;
  const suspensionPromise=new Promise(resolve=>{
    if(!suspensionSignal)return;
    suspendListener=resolve;
    suspensionSignal.addEventListener("abort",suspendListener,{once:true});
    if(suspensionSignal.aborted)resolve();
  });
  const fail=(error)=>{
    if(!failure)failure=error instanceof Error?error:Error(String(error));
    if(suspended()||!nativeStarted)return;
    try{token.stopMovement();}
    catch{/* The original movement failure remains authoritative. */}
  };
  const report=(mismatch,details)=>{
    try{onCheckpointDiagnostics?.({mismatch,details:mismatch?{
      ...details,approvedPath:plan.path.map(point),normalizedNativePath:plan.nativePath??null}:details});}
    catch{/* Diagnostics cannot alter native movement or checkpoint authority. */}
  };
  // A post-movement hook can precede the public document update. Save
  // evidence at the first point where both the operation and the document
  // prove arrival, independently of the animation promise.
  const persistEvidence=()=>{
    if(evidenceWrite)return evidenceWrite;
    const movement=observedMovement,checkpoint=plan.checkpoints[0];
    if(!movement||ended||signal?.aborted||(!suspended()&&shouldStop())||
        movement.constrained!==false||!Array.isArray(movement.pending?.waypoints)||
        movement.pending.waypoints.length||!movement.passed?.waypoints?.length||
        !near(token,checkpoint.point,tolerancePixels)||
        !matchesNativeIntervalPath(plan.path,movement,tolerancePixels,plan.nativePath))return;
    evidenceWrite=Promise.resolve().then(()=>recordCheckpointEvidence(checkpoint,movement))
      .catch(fail);
    return evidenceWrite;
  };
  const onDocument=document=>{if(document===token)persistEvidence();};
  const onPreMove=(document,movement)=>{
    if(ended||!nativeStarted||document!==token)return;
    if(movement.id!==operationId&&!movement.chain?.includes(operationId))return;
    if(suspended())return false;
    const checkpoint=plan.checkpoints[0];
    const passed=movement.passed?.waypoints,pending=movement.pending?.waypoints;
    const canMove=!signal?.aborted&&!shouldStop()&&movement.constrained!==true&&
      Array.isArray(passed)&&Array.isArray(pending);
    if(canMove){
      const finalized={id:movement.id,origin:movement.origin,
        destination:movement.destination,passed:{waypoints:[...passed,...pending]}};
      if(matchesNativeIntervalPath(plan.path,finalized,tolerancePixels,plan.nativePath))return;
      if(plan.alternateNativePath&&near(token,checkpoint.from,.25)&&
          matchesNativeIntervalPath(plan.path,finalized,tolerancePixels,plan.alternateNativePath)){
        retryBoundaryPath=true;
        return false;
      }
    }
    const error=Error("Foundry movement does not match the approved native checkpoint.");
    if(!failure)failure=error;
    report(true,checkpointDetails({token,movement,operationId,checkpoint,index:0,
      tolerance:tolerancePixels,observationPhase:"pre-move",
      failureReason:"native-preflight-mismatch",failedChecks:["finalized-native-path"]}));
    return false;
  };
  const onMove=(document,movement)=>{
    if(ended||document!==token)return;
    const checkpoint=plan.checkpoints[checkpointIndex];
    const chain=Array.isArray(movement?.chain)?movement.chain:[];
    if(movement?.id!==operationId&&!chain.includes(operationId)){
      report(true,checkpointDetails({token,movement,operationId,checkpoint,
        index:checkpointIndex,tolerance:tolerancePixels,
        failureReason:"foreign-native-movement-id",failedChecks:["movement-id"]}));
      fail(Error("Another native movement displaced the Atlas party token."));return;
    }
    if(!checkpoint){
      report(true,checkpointDetails({token,movement,operationId,checkpoint,
        index:checkpointIndex,tolerance:tolerancePixels,
        failureReason:"unexpected-native-checkpoint",failedChecks:["checkpoint-count"]}));
      fail(Error("Foundry issued an unexpected extra movement checkpoint."));return;
    }
    // Foundry can issue moveToken for an approved native endpoint before the
    // TokenDocument's x/y fields show that endpoint. Identity and route proof
    // are mandatory now; document arrival is verified after animation.ended,
    // before any Journey/World-time confirmation is allowed.
    const originMatches=near(movement.origin,checkpoint.from,tolerancePixels);
    const destinationMatches=near(movement.destination,checkpoint.point,tolerancePixels);
    const documentMatches=near(token,checkpoint.point,tolerancePixels);
    const reconciledFromPassed=!originMatches&&destinationMatches&&
      verifiedPassedInterval(movement,plan,checkpoint,tolerancePixels);
    const pathMismatch=originMatches&&destinationMatches&&
      (plan.nativePath!==undefined||Array.isArray(movement.passed?.waypoints))&&
      !matchesNativeIntervalPath(plan.path,movement,tolerancePixels,plan.nativePath);
    const constrained=movement.constrained===true||Boolean(movement.pending?.waypoints?.length);
    const mismatch=!(originMatches||reconciledFromPassed)||!destinationMatches||pathMismatch||constrained;
    const failedChecks=[
      ...(!(originMatches||reconciledFromPassed)?["origin-and-passed-path"]:[]),
      ...(!destinationMatches?["destination"]:[]),
      ...(pathMismatch?["ordered-passed-path"]:[]),
      ...(constrained?["native-constraints-or-pending"]:[])
    ];
    report(mismatch,checkpointDetails({token,movement,operationId,checkpoint,
      index:checkpointIndex,tolerance:tolerancePixels,originMatches,
      destinationMatches,documentMatches,reconciledFromPassed,
      failureReason:mismatch?"native-checkpoint-mismatch":null,failedChecks}));
    if(mismatch){
      // A canvas replacement may terminate a native operation between
      // checkpoints. Its terminal TokenDocument evidence is reviewed after
      // move() settles, not by stopping it a second time in this hook.
      if(suspended())return;
      fail(Error("Foundry movement does not match the approved native checkpoint."));
      return;
    }
    // A bounded move has no unapproved successor to release.
    checkpointIndex++;
    observedMovement=movement;
    persistEvidence();
    inFlight=inFlight.then(async()=>{
      // The native animation signal alone is not proof of a persisted Token
      // position; verify the authoritative document *after* it resolves.
      await Promise.race([movement.animation?.ended??Promise.resolve(),abortPromise,suspensionPromise]);
      if(suspended())return;
      if(signal?.aborted||shouldStop())
        throw Error("Native movement stopped by the GM or canvas lifecycle.");
      const settledDocumentMatches=near(token,checkpoint.point,tolerancePixels);
      report(!settledDocumentMatches,checkpointDetails({token,movement,operationId,
        checkpoint,index:checkpoint.index,tolerance:tolerancePixels,
        originMatches,destinationMatches,documentMatches:settledDocumentMatches,
        reconciledFromPassed,observationPhase:"animation-ended",
        failureReason:settledDocumentMatches?null:"native-document-checkpoint-mismatch",
        failedChecks:settledDocumentMatches?[]:["token-document"]}));
      if(!settledDocumentMatches)
        throw Error("The native TokenDocument missed its approved checkpoint.");
      await persistEvidence();
      if(failure)throw failure;
      if(suspended())return;
      if(signal?.aborted||shouldStop())throw Error("Native movement stopped before confirmation.");
      await confirmCheckpoint(checkpoint,movement);
      if(!suspended()&&shouldStop())throw Error("Native movement interrupted after Journal confirmation.");
    }).catch(fail);
  };
  const hookId=hooks.on("moveToken",onMove);
  const preHookId=hooks.on("preMoveToken",onPreMove);
  const updateHookId=hooks.on("updateToken",onDocument);
  try{
    // A prepared, durable pending intent must exist before the first native
    // TokenDocument update. The caller persists each successor before submission.
    await prepareCheckpoint(plan.checkpoints[0]);
    if(failure)throw failure;
    if(shouldStop()||signal?.aborted||suspended())
      return {completed:false,confirmed:0,error:null};
    abortPromise=new Promise((_,reject)=>{
      if(!signal)return;
      abortListener=()=>reject(Error("Canvas lifecycle cancelled native travel."));
      signal.addEventListener("abort",abortListener,{once:true});
      if(signal.aborted)abortListener();
    });
    nativeStarted=true;
    // The first path element is our authoritative TokenDocument origin, not a
    // destination to send to Foundry's public move(waypoints) operation.
    const nativePromise=token.move(plan.path.slice(1),{
      id:operationId,animate,autoRotate:false,showRuler:false,pan:false,
      animation:{movementSpeed}
    });
    const completed=await Promise.race([nativePromise,abortPromise]);
    if(completed||suspended())await persistEvidence();
    await inFlight;
    if(failure)throw failure;
    if(retryBoundaryPath&&!completed&&!checkpointIndex&&!observedMovement&&
        !evidenceWrite&&!suspended()&&!signal?.aborted&&!shouldStop()&&
        near(token,plan.checkpoints[0].from,.25))return {retryBoundaryPath:true};
    if(suspended()){
      // Do not release an unsent successor. A settled native operation
      // can prove an endpoint or a genuine partial prefix even if PIXI's
      // animation was destroyed. The Journal decides what can be credited.
      const checkpoint=plan.checkpoints[0];
      if(!evidenceWrite){
        const movement=token.movement;
        if(["completed","stopped"].includes(movement?.state)&&movement.id===operationId&&
            near(token,checkpoint.point,tolerancePixels)&&
            matchesNativeIntervalPath(plan.path,movement,tolerancePixels,plan.nativePath)){
          observedMovement=movement;
          await persistEvidence();
        }
        if(!evidenceWrite)await recordSuspendedEvidence(checkpoint,movement);
      }
      if(failure)throw failure;
      return {completed:false,confirmed:0,error:null};
    }
    // If the movement hook was missed, the public native completion result
    // and current terminal TokenDocument evidence can prove this same bounded
    // interval. Animation is not a requirement for durable confirmation.
    if(completed&&checkpointIndex===0&&!signal?.aborted&&!shouldStop()){
      const checkpoint=plan.checkpoints[0];
      const movement=token.movement;
      const valid=movement?.state==="completed"&&
        (movement.id===operationId||movement.chain?.includes(operationId))&&
        movement.constrained!==true&&!movement.pending?.waypoints?.length&&
        near(token,checkpoint.point,tolerancePixels)&&
        matchesNativeIntervalPath(plan.path,movement,tolerancePixels,plan.nativePath);
      if(valid){
        checkpointIndex++;
        report(false,checkpointDetails({token,movement,operationId,checkpoint,
          index:checkpoint.index,tolerance:tolerancePixels,originMatches:true,
          destinationMatches:true,documentMatches:true,reconciledFromPassed:false,
          observationPhase:"native-completed"}));
        observedMovement=movement;
        await persistEvidence();
        if(failure)throw failure;
        if(signal?.aborted||shouldStop())throw Error("Native movement stopped before confirmation.");
        await confirmCheckpoint(checkpoint,movement);
        if(!suspended()&&shouldStop())throw Error("Native movement interrupted after Journal confirmation.");
      }
    }
    if(!completed||checkpointIndex!==plan.checkpoints.length)
      throw Error("Native movement stopped before every checkpoint was confirmed.");
    return {completed:true,confirmed:checkpointIndex,error:null};
  }catch(error){
    if(nativeStarted)fail(error);
    // Keep the old session alive until an already-started confirmation
    // (especially a World-clock write) settles. Recovery must not race it.
    await inFlight;
    await evidenceWrite;
    throw error;
  }finally{
    ended=true;
    if(abortListener)signal?.removeEventListener("abort",abortListener);
    if(suspendListener)suspensionSignal?.removeEventListener("abort",suspendListener);
    hooks.off("moveToken",hookId);
    hooks.off("preMoveToken",preHookId);
    hooks.off("updateToken",updateHookId);
  }
}

/** Never submit an uncommitted future interval to Foundry. A canvas replacement
 * can invalidate native pause callbacks but cannot release an unsent path. */
export async function coordinateNativeTokenMovement({plan,operationId,
  createOperationId=()=>globalThis.foundry.utils.randomID(),
  prepareCheckpoint,confirmCheckpoint,recordCheckpointEvidence,recordSuspendedEvidence,
  shouldStop=()=>false,signal,suspensionSignal,...options}={}){
  if(!Array.isArray(plan?.path)||!Array.isArray(plan?.checkpoints)||
      !plan.checkpoints.length||typeof operationId!=="string"||!operationId||
      typeof prepareCheckpoint!=="function"||typeof confirmCheckpoint!=="function")
    throw Error("Native movement requires an approved checkpoint plan.");
  let confirmed=0,start=0;
  const usedIds=new Set();
  for(const checkpoint of plan.checkpoints){
    if(signal?.aborted||suspensionSignal?.aborted||shouldStop())return {completed:false,confirmed,error:null};
    const end=checkpoint.pathEndIndex??plan.path.findIndex((p,i)=>
      i>start&&near(p,checkpoint.point,1));
    if(end<=start||end>=plan.path.length||
        !near(plan.path[start],checkpoint.from,1)||
        !near(plan.path[end],checkpoint.point,1))
      throw Error("Invalid bounded native checkpoint path.");
    const path=plan.path.slice(start,end+1);
    // Foundry requires a unique native ID, not an Atlas checkpoint key.
    const reserveId=id=>{
      if(typeof id!=="string"||!/^[A-Za-z0-9]{16}$/.test(id)||usedIds.has(id)||
          id===options.token?.movement?.id)
        throw Error("Invalid or repeated native movement ID before checkpoint preparation.");
      usedIds.add(id);
      return id;
    };
    const id=reserveId(confirmed===0?operationId:createOperationId());
    // Use the public native direct-path calculator, not a larger pixel
    // corridor. Keep the original submitted waypoints unchanged.
    const token=options.token;
    let nativePath,alternateNativePath;
    if(typeof token?.getCompleteMovementPath==="function"){
      const defaults={};
      for(const key of ["elevation","width","height","depth","shape","level"])
        if(token[key]!==undefined)defaults[key]=token[key];
      const authored=path.map((p,i)=>({
        ...defaults,x:p.x,y:p.y,snapped:false,explicit:false,checkpoint:i===path.length-1
      }));
      const expanded=token.getCompleteMovementPath(authored);
      // Region Behaviors insert their own native terrain-boundary waypoints.
      // Expand through Foundry's public terrain API before persisting the
      // independently predicted path; never trust a new point from the hook.
      const terrain=Array.isArray(expanded)&&typeof token.object?.createTerrainMovementPath==="function"?
        token.object.createTerrainMovementPath(expanded):expanded;
      nativePath=Array.isArray(terrain)?terrain.map(point):null;
      if(!preservesAuthoredNativePath(path,nativePath))
        throw Error("Foundry native direct-path preview does not preserve the approved Atlas waypoints.");
      if(typeof token.object?.createTerrainMovementPath==="function"){
        // Foundry can locate Region boundaries on the authored segments
        // before expanding the grid steps. Predict that order independently.
        const regional=token.object.createTerrainMovementPath(authored);
        if(Array.isArray(regional)){
          const candidate=token.getCompleteMovementPath(regional)?.map(point);
          if(preservesAuthoredNativePath(path,candidate)&&JSON.stringify(candidate)!==JSON.stringify(nativePath))
            alternateNativePath=candidate;
        }
      }
    }
    const submit=(id,nativePath,alternateNativePath)=>moveNativeInterval({
      ...options,plan:{path,nativePath,alternateNativePath,checkpoints:[{
        ...checkpoint,pathStartIndex:0,pathEndIndex:path.length-1}]},operationId:id,
      shouldStop,signal,suspensionSignal,prepareCheckpoint:()=>prepareCheckpoint(checkpoint,id,path,nativePath),
      recordSuspendedEvidence:(_point,movement)=>recordSuspendedEvidence?.(checkpoint,movement,id),
      recordCheckpointEvidence:(_point,movement)=>recordCheckpointEvidence?.(checkpoint,movement,id),
      confirmCheckpoint:(_point,movement)=>confirmCheckpoint(checkpoint,movement,id)});
    let result=await submit(id,nativePath,alternateNativePath);
    if(result.retryBoundaryPath)
      result=await submit(reserveId(createOperationId()),alternateNativePath);
    if(!result.completed)return {completed:false,confirmed,error:null};
    confirmed++;start=end;
  }
  if(start!==plan.path.length-1)
    throw Error("The bounded native plan did not cover its approved destination.");
  return {completed:true,confirmed,error:null};
}
