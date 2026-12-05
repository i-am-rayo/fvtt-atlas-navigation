import { journalUuidFor, normalizeJournalUuid, validJournalUuid, openAtlasJournal } from "./atlas-journal-links.js";

import {createSettingsCaption} from "./settings-layout.js";
export function journalLinkFields(links,kind,id,{fieldName="atlasJournalUuid"}={}) {
  return createLinkedJournalField({current:journalUuidFor(links,kind,id),fieldName});
}

export function createLinkedJournalField({current=null,fieldName="atlasJournalUuid",source,disabled=false,readOnly=false,onInput}={}){
  const wrap=document.createElement("fieldset");
  wrap.className="atlas-linked-journal";
  const legend=document.createElement("legend");
  legend.textContent="Linked Journal Entry or Page";
  wrap.append(legend);
  if(source)wrap.append(source);
  const uuidLabel=document.createElement("label");
  uuidLabel.className="atlas-linked-journal-input";
  const captionRow=document.createElement("span");captionRow.className="atlas-linked-journal-caption";
  captionRow.append(createSettingsCaption("Journal Entry or Page"));
  uuidLabel.append(captionRow);
  const input=document.createElement("input");
  input.type="text";input.name=fieldName;
  input.placeholder="Journal link";input.disabled=disabled;input.readOnly=readOnly;
  input.value=current??"";input.defaultValue=current??"";
  input.maxLength=300;
  input.addEventListener("dragover",event=>{if(!input.readOnly&&!input.disabled)event.preventDefault();});
  input.addEventListener("drop",event=>{
    if(input.readOnly||input.disabled)return;
    event.preventDefault();
    try {
      const data=JSON.parse(event.dataTransfer?.getData("text/plain")??"");
      if(!["JournalEntry","JournalEntryPage"].includes(data.type)||typeof data.uuid!=="string"||!validJournalUuid(data.uuid))
        throw Error("Drop a Journal Entry or Journal Entry Page.");
      input.value=data.uuid;
      input.dispatchEvent(new Event("input",{bubbles:true}));
      input.dispatchEvent(new Event("change",{bubbles:true}));
    } catch(error) {
      ui.notifications?.warn?.(error.message||"Drop a Foundry Journal Entry.");
    }
  });
  uuidLabel.append(input);wrap.append(uuidLabel);
  const help=document.createElement("small");
  help.textContent="Paste a Journal link, or drag a Journal Entry or Page here.";
  const open=document.createElement("button");
  open.type="button";open.textContent="Open Journal";
  const resolved=document.createElement("small");
  resolved.className="atlas-linked-journal-resolved";
  resolved.setAttribute("role","status");
  let revision=0;
  const sync=async()=>{
    const version=++revision,uuid=normalizeJournalUuid(input.value);
    open.disabled=!uuid;
    resolved.textContent="";resolved.removeAttribute?.("title");
    input.removeAttribute?.("aria-invalid");
    if(!uuid)return;
    const lookup=globalThis.foundry?.utils?.fromUuid??globalThis.fromUuid;
    if(!lookup)return;
    let entry;
    try{if(validJournalUuid(uuid))entry=await lookup(uuid);}catch{/* Keep the source value. */}
    if(version!==revision)return;
    if(!entry){
      input.setAttribute("aria-invalid","true");
      resolved.className="atlas-linked-journal-resolved atlas-inline-validation";
      resolved.textContent="Linked to: Journal not found";
      return;
    }
    resolved.className="atlas-linked-journal-resolved";
    const icon=document.createElement("i");icon.className="fa-solid fa-book-open";
    icon.setAttribute("aria-hidden","true");
    const title=document.createElement("span");title.textContent="Linked to: "+(entry.name??uuid);
    resolved.title=(entry.name??uuid)+"\n"+uuid;resolved.append(icon,title);
  };
  input.addEventListener("input",()=>{onInput?.(input.value);void sync();});
  open.addEventListener("click",()=>void openAtlasJournal(normalizeJournalUuid(input.value)).catch(error=>
    ui.notifications.error(error.message||String(error))));
  captionRow.append(resolved);
  wrap.append(help,open);
  void sync();
  return wrap;
}
export function journalUuidFromForm(value) {
  const uuid=String(value??"").trim();
  return uuid||null;
}
