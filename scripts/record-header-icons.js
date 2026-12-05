import {normalizeJournalUuid,openAtlasJournal} from "./atlas-journal-links.js";

export function headerTooltipLines(lines){
  return [...lines.slice(0,8),...(lines.length>8?["and "+(lines.length-8)+" more"]:[])].join("\n");
}

export function journalReaders(document,users){
  return Array.from(users??[]).filter(user=>!user.isGM).flatMap(user=>{
    if(document.testUserPermission?.(user,"OWNER"))return [user.name+": Owner"];
    if(document.testUserPermission?.(user,"OBSERVER"))return [user.name+": Observer"];
    return [];
  });
}

export function recordHeaderIcon({icon,label,action,tone="",badge}){
  const node=document.createElement(action?"button":"span");
  node.className="atlas-record-header-icon"+(tone?" is-"+tone:"");
  node.title=label;node.setAttribute("aria-label",label);
  if(action){
    node.type="button";
    node.addEventListener("click",()=>Promise.resolve().then(action).catch(error=>
      globalThis.ui?.notifications?.error?.(error.message??String(error))));
  }else node.setAttribute("role","img");
  const glyph=document.createElement("i");glyph.className="fa-solid fa-"+icon;
  glyph.setAttribute("aria-hidden","true");node.appendChild(glyph);
  if(badge){
    const mark=document.createElement("i");
    mark.className="atlas-record-header-badge fa-solid fa-"+badge;
    mark.setAttribute("aria-hidden","true");node.appendChild(mark);
  }
  return node;
}

export function createRecordHeaderIcons(){
  const element=document.createElement("span");
  element.className="atlas-record-header-icons";
  const journal=document.createElement("span");
  const visibility=document.createElement("span");
  const connections=document.createElement("span");
  const transport=document.createElement("span");
  element.append(journal,visibility,connections,transport);
  let revision=0;
  const setJournal=async value=>{
    const sequence=++revision,uuid=normalizeJournalUuid(value);
    if(!uuid){
      journal.replaceChildren(recordHeaderIcon({icon:"book",label:"No Journal linked",tone:"muted"}));
      return;
    }
    let entry;
    try{entry=await (globalThis.foundry?.utils?.fromUuid??globalThis.fromUuid)?.(uuid);}catch{}
    if(sequence!==revision)return;
    if(!entry){
      journal.replaceChildren(recordHeaderIcon({icon:"book",badge:"exclamation",label:"Journal not found",tone:"danger"}));
      return;
    }
    const readers=journalReaders(entry,globalThis.game?.users);
    const label="Journal: "+(entry.name??uuid)+(readers.length?"\n"+headerTooltipLines(readers):". GM only.");
    journal.replaceChildren(recordHeaderIcon({icon:"book-open",badge:readers.length?null:"lock",
      label,tone:readers.length?"readable":"private",action:()=>openAtlasJournal(uuid)}));
  };
  return {element,setJournal,
    setVisibility:(shown,label)=>visibility.replaceChildren(recordHeaderIcon({icon:shown?"eye":"eye-slash",label})),
    setConnections:items=>connections.replaceChildren(...items.map(recordHeaderIcon)),
    setTransport:items=>transport.replaceChildren(...items.map(recordHeaderIcon))};
}
