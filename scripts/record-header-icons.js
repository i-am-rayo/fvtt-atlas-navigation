import {sortAtlasByLabel} from "./settings-select.js";
import {normalizeJournalUuid,openAtlasJournal} from "./atlas-journal-links.js";

export const LAND_TRANSPORT_ICON="horse";
export const LAND_TRANSPORT_ICON_CANDIDATES=[LAND_TRANSPORT_ICON,"caravan","route"];

export function headerTooltipLines(lines){
  return [...lines.slice(0,8),...(lines.length>8?["and "+(lines.length-8)+" more"]:[])].join("\n");
}

export function journalReaders(document,users){
  return sortAtlasByLabel(Array.from(users??[]).filter(user=>!user.isGM),user=>user.name).flatMap(user=>{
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

export function createRecordHeaderIcons({linked=false}={}){
  const element=document.createElement("span");
  element.className="atlas-record-header-icons";
  const groups={
    link:linked?[recordHeaderIcon({icon:"link",label:"Linked to Atlas Territory"})]:[],
    journal:[],visibility:[],connections:[],transport:[]
  };
  const update=(key,items)=>{
    groups[key]=items;
    element.replaceChildren(...Object.values(groups).flat());
  };
  update("journal",[]);
  let revision=0;
  const setJournal=async value=>{
    const sequence=++revision,uuid=normalizeJournalUuid(value);
    if(!uuid){
      update("journal",[recordHeaderIcon({icon:"book",label:"No Journal linked",tone:"muted"})]);
      return;
    }
    let entry;
    try{entry=await (globalThis.foundry?.utils?.fromUuid??globalThis.fromUuid)?.(uuid);}catch{}
    if(sequence!==revision)return;
    if(!entry){
      update("journal",[recordHeaderIcon({icon:"book",badge:"exclamation",label:"Journal not found",tone:"danger"})]);
      return;
    }
    const readers=journalReaders(entry,globalThis.game?.users);
    const label="Journal: "+(entry.name??uuid)+(readers.length?"\n"+headerTooltipLines(readers):". GM only.");
    update("journal",[recordHeaderIcon({icon:"book-open",badge:readers.length?null:"lock",
      label,tone:readers.length?"readable":"private",action:()=>openAtlasJournal(uuid)})]);
  };
  return {element,setJournal,
    setVisibility:(shown,label,action=null)=>update("visibility",[
      recordHeaderIcon({icon:shown?"eye":"eye-slash",label,action})
    ].map(node=>{
      if(action)node.setAttribute("aria-pressed",String(shown));
      return node;
    })),
    setConnections:items=>update("connections",items.map(recordHeaderIcon)),
    setTransport:items=>update("transport",items.map(recordHeaderIcon))};
}
