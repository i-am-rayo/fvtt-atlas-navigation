/** Reusable native DOM confirmation sections: text only, no HTML injection. */
export function createAtlasConfirmationContent({name="",sections=[]}={}){
 const root=document.createElement("div");root.className="atlas-confirmation-content";
 if(name){
  const p=document.createElement("p");p.className="atlas-confirmation-identity";
  p.textContent=name;root.appendChild(p);
 }
 for(const section of sections){
  if(!section.items?.length&&!section.text)continue;
  const block=document.createElement("section");block.className="atlas-confirmation-section";
  const title=document.createElement("h3");title.textContent=section.title;block.appendChild(title);
  if(section.text){const p=document.createElement("p");p.textContent=section.text;block.appendChild(p);}
  if(section.items?.length){
   const ul=document.createElement("ul");
   for(const label of section.items){const li=document.createElement("li");li.textContent=label;ul.appendChild(li);}
   block.appendChild(ul);
  }
  root.appendChild(block);
 }
 return root;
}
export function roadTypeCostConfirmation({before,after,usage,actions=[]}){
 const captions=new Map(actions.map(action=>[action.id,
  String(globalThis.game?.i18n?.localize?.(action.label)??action.label)]));
 const old=before.movementCosts??{},next=after.movementCosts??{};
 const changed=[...new Set([...Object.keys(old),...Object.keys(next)])]
  .filter(id=>(old[id]??1)!==(next[id]??1))
  .map(id=>(captions.get(id)??id)+" ×"+(old[id]??1).toFixed(2)+" → ×"+(next[id]??1).toFixed(2));
 const affected=[
  usage.count+" "+(usage.count===1?"Road uses":"Roads use")+" this type. "+
   (usage.count===1?"Its":"Their")+" travel estimates will change.",
  usage.custom?usage.custom+" "+(usage.custom===1?"Road has":"Roads have")+
   " custom costs of "+(usage.custom===1?"its":"their")+" own and "+
   (usage.custom===1?"keeps":"keep")+" them.":"No Roads have custom costs."
 ];
 if(usage.incomplete)affected.push(usage.incomplete+" "+
  (usage.incomplete===1?"Scene could":"Scenes could")+" not be read, so Roads there are not counted.");
 return createAtlasConfirmationContent({name:after.name,sections:[
  {title:"Changes",items:changed},{title:"Affected",items:affected},
  {title:"Not changed",items:["Native Regions and their Behaviors",
   "Levels and Road line appearance","Journeys already committed"]}
 ]});
}
