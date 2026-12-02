import { MODULE_ID, readAtlas } from "./atlas-storage.js";
import { readManualFog } from "./atlas-fog-readers.js";
import { CHECKPOINT_METHOD_FLAG, readCheckpointDiscoveryMethods,
  validateCheckpointDiscoveryMethods, checkpointDiscoveryMethod,
  withCheckpointDiscoveryMethod } from "./checkpoint-discovery-method.js";
import { PARTY_EXPLORATION_FLAG, validatePartyExploration,
  setCheckpointKnowledge } from "./party-exploration-model.js";

export function readPartyExploration(scene) {
  if (!scene || typeof scene.getFlag !== "function") {
    throw new Error("Select a Scene for party exploration.");
  }
  return validatePartyExploration(scene.getFlag(MODULE_ID, PARTY_EXPLORATION_FLAG));
}

function authorize(scene) {
  if (!globalThis.game?.user?.isGM ||
      !scene?.canUserModify?.(game.user, "update")) {
    throw new Error("Only a GM with Scene update permission can change Atlas exploration.");
  }
}

/**
 * Separate from the Atlas road-graph flag. A snapshot check detects a stale
 * single-GM form; Foundry flag writes are not atomic compare-and-swap.
 */
async function savePartyState(scene, expected, update) {
  authorize(scene);
  const before = readPartyExploration(scene);
  if (JSON.stringify(before) !== JSON.stringify(validatePartyExploration(expected))) {
    throw new Error("Party exploration changed. Reopen the Scene Atlas tab.");
  }
  const after = validatePartyExploration(update(before));
  await scene.setFlag(MODULE_ID, PARTY_EXPLORATION_FLAG, after);
  return after;
}

export async function savePartyExplorationConfig(scene, {
  enabled, tokenId, radius, expected
}) {
  if (typeof enabled !== "boolean") throw new Error("Enable exploration explicitly.");
  if (tokenId !== null && !scene?.tokens?.get?.(tokenId)) {
    throw new Error("Select an existing token on this Scene.");
  }
  if (enabled && !tokenId) throw new Error("Choose the party token first.");
  return savePartyState(scene, expected, before => ({
    ...before, enabled: enabled || (readManualFog(scene).enabled && before.enabled), tokenId, radius
  }));
}

export async function saveCheckpointKnowledge(scene, {
  checkpointId, knowledge, expected,
  method, expectedMethods
}) {
  authorize(scene);
  const before = readPartyExploration(scene);
  if (JSON.stringify(before) !== JSON.stringify(validatePartyExploration(expected))) {
    throw new Error("Checkpoint knowledge changed. Reopen its settings.");
  }
  const methods = readCheckpointDiscoveryMethods(scene);
  if (expectedMethods !== undefined && JSON.stringify(methods) !==
      JSON.stringify(validateCheckpointDiscoveryMethods(expectedMethods))) {
    throw new Error("Checkpoint discovery method changed. Reopen its settings.");
  }
  const atlas = readAtlas(scene);
  if (!atlas.checkpoints?.some(checkpoint => checkpoint.id === checkpointId)) {
    throw new Error("Checkpoint no longer exists.");
  }
  const manual = readManualFog(scene);
  const source = manual.enabled ? {...before,enabled:true} : before;
  const after = setCheckpointKnowledge(source, checkpointId, knowledge);
  const updates = {
    ["flags." + MODULE_ID + "." + PARTY_EXPLORATION_FLAG]: after
  };
  if (method !== undefined) {
    const nextMethods = withCheckpointDiscoveryMethod(methods,checkpointId,method);
    if (JSON.stringify(nextMethods) !== JSON.stringify(methods)) {
      updates["flags." + MODULE_ID + "." + CHECKPOINT_METHOD_FLAG] = nextMethods;
    }
  }
  // Marker knowledge is independent of terrain and manual Hide overrides.
  await scene.update(updates);
  return after;
}

/** GM-only automatic checkpoint visits from a recorded explorer movement. */
export async function saveAutomaticCheckpointVisits(scene, checkpointIds) {
  authorize(scene);
  const before=readPartyExploration(scene);
  if(!before.enabled||!before.tokenId||!checkpointIds?.length)return [];
  const atlas=readAtlas(scene);
  const valid=new Set(atlas.checkpoints?.map(c=>c.id)??[]);
  const methods=readCheckpointDiscoveryMethods(scene);
  const lore=new Set(before.loreKnownCheckpointIds);
  const seen=new Set(before.discoveredCheckpointIds);
  const added=checkpointIds.filter(id=>valid.has(id)&&!lore.has(id)&&!seen.has(id)&&
    checkpointDiscoveryMethod(methods,id)==="automatic");
  if(!added.length)return [];
  const after=validatePartyExploration({...before,
    discoveredCheckpointIds:[...before.discoveredCheckpointIds,...added]});
  const updates={["flags."+MODULE_ID+"."+PARTY_EXPLORATION_FLAG]:after};
  await scene.update(updates);
  return added;
}
