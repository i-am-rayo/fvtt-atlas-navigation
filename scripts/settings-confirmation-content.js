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

/** Native DialogV2 retains its own callbacks, modal lifecycle and default
 * keyboard action. Atlas only lays out the existing buttons and content. */
export function formatAtlasConfirmation(dialog,{primary="yes",danger=false}={}){
 const root=dialog?.element;
 if(!root)return;
 const content=root.querySelector?.(".dialog-content");
 content?.classList?.add("atlas-confirmation-content");
 const footer=root.querySelector?.(".form-footer");
 if(!footer||!primary)return;
 const button=[...footer.querySelectorAll("button")].find(item=>item.dataset.action===primary);
 if(!button)return;
 button.classList.add("atlas-editor-primary");
 if(danger)button.classList.add("atlas-editor-primary-danger");
 if(footer.lastElementChild!==button){
  const focused=button.ownerDocument?.activeElement===button;
  footer.appendChild(button); // DOM and keyboard order agree; keep native listeners.
  if(focused)button.focus();
 }
}
function confirmationOptions(options,primary,danger){
 const {render,classes=[],...rest}=options;
 return {...rest,classes:[...new Set([...classes,"atlas-cartography","atlas-confirmation-dialog"])],
  render:(event,dialog)=>{
   render?.(event,dialog);
   formatAtlasConfirmation(dialog,{primary,danger});
  }};
}
export function confirmAtlas(options){
 const {yes={},no={},danger=false,...rest}=options;
 return globalThis.foundry.applications.api.DialogV2.confirm(confirmationOptions(
  {...rest,yes,no:{label:"Cancel",...no}},"yes",danger));
}
export function waitAtlasConfirmation(options,{primary=null,danger=false,
 Dialog=globalThis.foundry?.applications?.api?.DialogV2}={}){
 const {buttons,...rest}=options;
 const ordered=primary?[...buttons.filter(button=>button.action!==primary),
  ...buttons.filter(button=>button.action===primary)]:buttons;
 return Dialog.wait(confirmationOptions(
  {...rest,buttons:ordered},primary,danger));
}
export function inputAtlasConfirmation(options){
 const {danger=false,...rest}=options;
 return globalThis.foundry.applications.api.DialogV2.input(confirmationOptions(rest,"ok",danger));
}
