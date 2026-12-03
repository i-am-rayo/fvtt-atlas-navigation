import test from "node:test";
import assert from "node:assert/strict";
import { defaultAtlasJournalLinks, validateAtlasJournalLinks,
  journalUuidFor, setJournalUuid, validJournalUuid, normalizeJournalUuid,
  canOpenAtlasJournal }
  from "../scripts/atlas-journal-links.js";

const roadUuid="JournalEntry.abcdefghijklmnop";
const checkpointUuid="Compendium.world.travel.JournalEntry.ABCDEFGHIJKLMNOP";

test("unconfigured Scene has no Journal associations and is not migrated on read",()=>{
  const links=defaultAtlasJournalLinks();
  assert.deepEqual(validateAtlasJournalLinks(null),links);
  assert.equal(journalUuidFor(links,"road","r1"),null);
});
test("road and checkpoint Journal links are independent and reversible",()=>{
  let links=setJournalUuid(null,"road","road-one",roadUuid);
  links=setJournalUuid(links,"checkpoint","checkpoint-one",checkpointUuid);
  assert.equal(journalUuidFor(links,"road","road-one"),roadUuid);
  assert.equal(journalUuidFor(links,"checkpoint","checkpoint-one"),checkpointUuid);
  links=setJournalUuid(links,"road","road-one",null);
  assert.equal(journalUuidFor(links,"road","road-one"),null);
  assert.equal(journalUuidFor(links,"checkpoint","checkpoint-one"),checkpointUuid);
});
test("Journal Entry and Page UUIDs and rich UUID links are allowed",()=>{
  const page="JournalEntry.abcdefghijklmnop.JournalEntryPage.ABCDEFGHIJKLMNOP";
  const packPage=checkpointUuid+".JournalEntryPage.abcdefghijklmnop";
  assert.ok(validJournalUuid(page));
  assert.ok(validJournalUuid(packPage));
  const rich="@UUID["+page+"]{Kenku Woods}";
  assert.ok(validJournalUuid(rich));
  assert.equal(normalizeJournalUuid(rich),page);
  assert.equal(journalUuidFor(setJournalUuid(null,"checkpoint","c1",rich),"checkpoint","c1"),page);
  assert.ok(validJournalUuid(roadUuid));
  assert.ok(validJournalUuid(checkpointUuid));
  for (const bad of ["", "Actor.abcdefghijklmnop",
    "JournalEntry.abc", "Compendium.world.travel.Actor.ABCDEFGHIJKLMNOP",
    "JournalEntry.abcdefghijklmnop.Actor.abcdefghijklmnop",
    "JournalEntry.abcdefghijklmnop.JournalEntryPage.abc"]) {
    assert.ok(!validJournalUuid(bad),bad);
    assert.throws(()=>setJournalUuid(null,"road","r1",bad));
  }
  assert.throws(()=>validateAtlasJournalLinks({schemaVersion:1,roads:{},checkpoints:{},legacy:{}}));
});

test("page access follows the linked Page Observer permission, independently of parent",async()=>{
  const old=globalThis.foundry;
  const user={id:"player",isGM:false};
  const parent={documentName:"JournalEntry",testUserPermission:()=>true};
  const page={documentName:"JournalEntryPage",parent,
    testUserPermission:()=>false};
  globalThis.foundry={utils:{fromUuid:async()=>page}};
  try {
    const uuid="JournalEntry.abcdefghijklmnop.JournalEntryPage.ABCDEFGHIJKLMNOP";
    assert.equal(await canOpenAtlasJournal(uuid,user),false);
    page.testUserPermission=()=>true;
    assert.equal(await canOpenAtlasJournal(uuid,user),true);
    parent.testUserPermission=()=>false;
    assert.equal(await canOpenAtlasJournal(uuid,user),true);
  } finally { globalThis.foundry=old; }
});


import * as journalLinks from "../scripts/atlas-journal-links.js";
test("legacy version-1 Journal records normalize an optional Territory collection without mutating source",()=>{
  const legacy={schemaVersion:1,roads:{road1:roadUuid},checkpoints:{marker1:checkpointUuid}};
  const original=structuredClone(legacy);
  const normalized=journalLinks.validateAtlasJournalLinks(legacy);
  assert.deepEqual(normalized.territories,{});
  assert.deepEqual(legacy,original);
  assert.equal(journalLinks.journalUuidFor(normalized,"road","road1"),roadUuid);
  assert.equal(journalLinks.journalUuidFor(normalized,"checkpoint","marker1"),checkpointUuid);
});
test("Territory Journal source can be direct or inherit a selected Map Marker Journal",()=>{
  assert.equal(typeof journalLinks.setTerritoryJournalSource,"function");
  assert.equal(typeof journalLinks.territoryJournalSourceFor,"function");
  let links=journalLinks.setTerritoryJournalSource(null,"region1",
    {source:"direct",uuid:roadUuid});
  assert.deepEqual(journalLinks.territoryJournalSourceFor(links,"region1"),
    {source:"direct",uuid:roadUuid});
  assert.equal(journalLinks.journalUuidFor(links,"territory","region1"),roadUuid);
  links=journalLinks.setJournalUuid(links,"checkpoint","marker2",checkpointUuid);
  links=journalLinks.setTerritoryJournalSource(links,"region1",
    {source:"checkpoint",checkpointId:"marker2"});
  assert.deepEqual(journalLinks.territoryJournalSourceFor(links,"region1"),
    {source:"checkpoint",checkpointId:"marker2"});
  assert.equal(journalLinks.journalUuidFor(links,"territory","region1"),checkpointUuid);
  links=journalLinks.setTerritoryJournalSource(links,"region1",null);
  assert.equal(journalLinks.territoryJournalSourceFor(links,"region1"),null);
  assert.equal(journalLinks.journalUuidFor(links,"territory","region1"),null);
});
test("Territory Journal sources reject malformed references and preserve unrelated links",()=>{
  assert.equal(typeof journalLinks.setTerritoryJournalSource,"function");
  const before=journalLinks.setJournalUuid(null,"road","road1",roadUuid);
  assert.throws(()=>journalLinks.setTerritoryJournalSource(before,"region1",
    {source:"direct",uuid:"Actor.abcdefghijklmnop"}));
  assert.throws(()=>journalLinks.setTerritoryJournalSource(before,"region1",
    {source:"checkpoint",checkpointId:""}));
  assert.deepEqual(journalLinks.setTerritoryJournalSource(before,"region1",
    {source:"direct",uuid:checkpointUuid}).roads,before.roads);
});
