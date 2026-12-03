import { MODULE_ID, readAtlas } from "./atlas-storage.js";

export const ATLAS_JOURNALS_FLAG = "atlasJournalLinks";
export const ATLAS_JOURNALS_SCHEMA = 1;
export function defaultAtlasJournalLinks() {
  return {schemaVersion:ATLAS_JOURNALS_SCHEMA,roads:{},checkpoints:{},territories:{}};
}
export function validateAtlasJournalLinks(value) {
  if(value==null)return defaultAtlasJournalLinks();
  if(!value||typeof value!=="object"||Array.isArray(value)||
    value.schemaVersion!==ATLAS_JOURNALS_SCHEMA||
    Object.keys(value).some(key=>!["schemaVersion","roads","checkpoints","territories"].includes(key)))
    throw Error("Invalid Atlas Journal association data.");
  const clean={schemaVersion:ATLAS_JOURNALS_SCHEMA};
  for(const type of ["roads","checkpoints"]) {
    const mapping=value[type];
    if(!mapping||typeof mapping!=="object"||Array.isArray(mapping)||
      Object.keys(mapping).length>20000)throw Error("Invalid Atlas Journal links.");
    clean[type]={};
    for(const [id,uuid] of Object.entries(mapping)) {
      if(!id||id.length>160||!validJournalUuid(uuid))throw Error("Invalid Atlas Journal link.");
      clean[type][id]=normalizeJournalUuid(uuid);
    }
  }
  // Version-1 Scene flags predate Territory Journal sources. Missing data is
  // normalized in memory only; readAtlasJournalLinks never writes a migration.
  const territories=value.territories??{};
  if(!territories||typeof territories!=="object"||Array.isArray(territories)||
    Object.keys(territories).length>20000)throw Error("Invalid Atlas Territory Journal links.");
  clean.territories={};
  for(const [id,entry] of Object.entries(territories)){
    if(!id||id.length>160||!entry||typeof entry!=="object"||Array.isArray(entry))
      throw Error("Invalid Atlas Territory Journal link.");
    if(entry.source==="direct"&&Object.keys(entry).every(key=>["source","uuid"].includes(key))&&
      validJournalUuid(entry.uuid)){
      clean.territories[id]={source:"direct",uuid:normalizeJournalUuid(entry.uuid)};
      continue;
    }
    if(entry.source==="checkpoint"&&Object.keys(entry).every(key=>["source","checkpointId"].includes(key))&&
      typeof entry.checkpointId==="string"&&/^[A-Za-z0-9_-]{1,160}$/.test(entry.checkpointId)){
      clean.territories[id]={source:"checkpoint",checkpointId:entry.checkpointId};
      continue;
    }
    throw Error("Invalid Atlas Territory Journal source.");
  }
  return clean;
}
/** Accept world/pack Journal Entries and individual embedded Journal Entry Pages. */
export function normalizeJournalUuid(value) {
  if(typeof value!=="string")return "";
  const trimmed=value.trim();
  const rich=trimmed.match(/^@UUID\[([^\]]+)\](?:\{[^}]*\})?$/);
  return rich ? rich[1] : trimmed;
}
export function validJournalUuid(value) {
  const uuid=normalizeJournalUuid(value);
  return uuid.length<=300&&
    (/^JournalEntry\.[A-Za-z0-9]{16}(?:\.JournalEntryPage\.[A-Za-z0-9]{16})?$/.test(uuid)||
    /^Compendium\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.JournalEntry\.[A-Za-z0-9]{16}(?:\.JournalEntryPage\.[A-Za-z0-9]{16})?$/.test(uuid));
}
export function readAtlasJournalLinks(scene) {
  return validateAtlasJournalLinks(scene?.getFlag?.(MODULE_ID,ATLAS_JOURNALS_FLAG));
}
export function journalUuidFor(links,kind,id) {
  const state=validateAtlasJournalLinks(links);
  if(kind==="road"||kind==="checkpoint")
    return state[kind==="road"?"roads":"checkpoints"][id]??null;
  if(kind==="territory"){
    const source=state.territories[id];
    if(source?.source==="direct")return source.uuid;
    if(source?.source==="checkpoint")return state.checkpoints[source.checkpointId]??null;
    return null;
  }
  throw Error("Unknown Atlas Journal association type.");
}
export function territoryJournalSourceFor(links,id) {
  const source=validateAtlasJournalLinks(links).territories[id];
  return source?{...source}:null;
}
export function setTerritoryJournalSource(links,id,source) {
  if(typeof id!=="string"||!id||id.length>160)
    throw Error("Invalid Atlas Territory Journal association.");
  let nextSource=null;
  if(source!==null){
    if(source?.source==="direct"&&validJournalUuid(source.uuid)&&
      Object.keys(source).every(key=>["source","uuid"].includes(key)))
      nextSource={source:"direct",uuid:normalizeJournalUuid(source.uuid)};
    else if(source?.source==="checkpoint"&&typeof source.checkpointId==="string"&&
      /^[A-Za-z0-9_-]{1,160}$/.test(source.checkpointId)&&
      Object.keys(source).every(key=>["source","checkpointId"].includes(key)))
      nextSource={source:"checkpoint",checkpointId:source.checkpointId};
    else throw Error("Invalid Atlas Territory Journal source.");
  }
  const before=validateAtlasJournalLinks(links);
  const territories={...before.territories};
  if(nextSource)territories[id]=nextSource;
  else delete territories[id];
  return validateAtlasJournalLinks({...before,territories});
}
export function setJournalUuid(links,kind,id,uuid) {
  if(!["road","checkpoint"].includes(kind)||typeof id!=="string"||
    !id||id.length>160||(uuid!==null&&!validJournalUuid(uuid)))
    throw Error("Invalid Atlas Journal association.");
  const before=validateAtlasJournalLinks(links);
  const prop=kind==="road"?"roads":"checkpoints";
  const collection={...before[prop]};
  if(uuid===null)delete collection[id];
  else collection[id]=normalizeJournalUuid(uuid);
  return validateAtlasJournalLinks({...before,[prop]:collection});
}
async function resolveJournal(uuid) {
  const lookup=globalThis.foundry?.utils?.fromUuid??globalThis.fromUuid;
  if(typeof lookup!=="function")throw Error("Foundry Journal lookup is unavailable.");
  const doc=await lookup(uuid);
  if(!doc||!["JournalEntry","JournalEntryPage"].includes(doc.documentName))
    throw Error("That Journal Entry or Page does not exist or cannot be accessed.");
  return doc;
}
export async function canOpenAtlasJournal(uuid,user=globalThis.game?.user) {
  if(!validJournalUuid(uuid)||!user)return false;
  try {
    const doc=await resolveJournal(normalizeJournalUuid(uuid));
    if(user.isGM)return true;
    // A Journal Page can have Observer permission independent of its parent.
    return Boolean(doc.testUserPermission?.(user,"OBSERVER"));
  } catch { return false; }
}
export async function openAtlasJournal(uuid) {
  if(!validJournalUuid(uuid))throw Error("No valid Journal Entry or Page is linked.");
  const doc=await resolveJournal(normalizeJournalUuid(uuid));
  if(!await canOpenAtlasJournal(uuid))
    throw Error("You do not have permission to read this Journal or Page.");
  if(doc.documentName==="JournalEntryPage") {
    const sheet=doc.parent?.sheet;
    if(!sheet)throw Error("The parent Journal sheet is unavailable.");
    await sheet.render({force:true,pageId:doc.id});
    await sheet.goToPage?.(doc.id);
  } else await doc.sheet?.render({force:true});
  return doc;
}
export async function saveAtlasJournalLink(scene,{kind,id,uuid,source,expected}) {
  const user=globalThis.game?.user;
  if(!user?.isGM||!scene?.canUserModify?.(user,"update"))
    throw Error("Only a GM may change Atlas Journal links.");
  const before=readAtlasJournalLinks(scene);
  if(JSON.stringify(before)!==JSON.stringify(validateAtlasJournalLinks(expected)))
    throw Error("Atlas Journal links changed. Reopen this settings window.");
  const atlas=readAtlas(scene);
  let next;
  if(kind==="road"||kind==="checkpoint"){
    const records=kind==="road"?atlas.roads:atlas.checkpoints;
    if(!records?.some(item=>item.id===id))
      throw Error("Atlas road or Map Marker no longer exists.");
    if(uuid!==null)await resolveJournal(normalizeJournalUuid(uuid));
    next=setJournalUuid(before,kind,id,uuid);
  }else if(kind==="territory"){
    if(typeof id!=="string"||!id||id.length>160)
      throw Error("Invalid Atlas Territory Journal association.");
    if(source!==null){
      const region=scene.regions?.get?.(id);
      if(!region||region.parent?.id!==scene.id||
          !region.canUserModify?.(user,"update"))
        throw Error("This native Territory is unavailable or not editable.");
      if(source?.source==="direct")await resolveJournal(normalizeJournalUuid(source.uuid));
      else if(source?.source==="checkpoint"&&
        !atlas.checkpoints?.some(item=>item.id===source.checkpointId))
        throw Error("The selected Map Marker no longer exists.");
    }
    // Clearing a deleted Region's orphaned link is allowed after its native
    // RegionDocument is gone; it cannot create or retarget an association.
    next=setTerritoryJournalSource(before,id,source??null);
  }else throw Error("Unknown Atlas Journal association type.");
  if(JSON.stringify(next)!==JSON.stringify(before))
    await scene.setFlag(MODULE_ID,ATLAS_JOURNALS_FLAG,next);
  return next;
}
