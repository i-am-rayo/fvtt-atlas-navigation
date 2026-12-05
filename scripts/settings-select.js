/**
 * Presentation-only select controls used throughout Atlas settings.
 * DialogV2 may serialize supplied DOM to HTML, so a live `select.value` is
 * insufficient: exactly one option also needs the reflected `selected` attr.
 * This module deliberately has no Foundry imports or persistence side effects.
 */
/** Sort visible, localized labels only; never reorder persisted catalogs. */
let labelCollator,language;
export const compareAtlasLabels=(a,b)=>{
  const current=globalThis.game?.i18n?.lang??undefined;
  if(!labelCollator||language!==current){
    language=current;
    labelCollator=new Intl.Collator(current,{sensitivity:"base",numeric:true});
  }
  return labelCollator.compare(String(a),String(b));
};
export const sortAtlasByLabel=(items,label=item=>item?.name??item?.label??"")=>
  [...items].sort((a,b)=>compareAtlasLabels(label(a),label(b))||
    compareAtlasLabels(a?.id??"",b?.id??""));
export const alphabetizeSettingsOptions=choices=>[...choices].sort((a,b)=>{
  // The blank action (None, Choose…, Automatic…) remains the first option.
  const neutral=new Set(["None","Unclassified","No type (uses Land)",
    "Automatic / none","General / Unspecified"]);
  const pinned=choice=>String(choice[0])===""||choice[2]?.pinned===true||
    neutral.has(String(choice[1]));
  if(pinned(a)!==pinned(b))return pinned(a)?-1:1;
  return compareAtlasLabels(a[1],b[1])||compareAtlasLabels(a[0],b[0]);
});

const create=(tag,text)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  return element;
};

/** Groups use {label: null|string, options: [[id, label, {disabled?}], ...]}. */
export function createSettingsGroupedSelect(groups,{
  selectedId=null,name=null,ariaLabel=null,onChange=null,alphabetize=true
}={}){
  const select=create("select");
  if(name!==null)select.name=name;
  if(ariaLabel)select.setAttribute("aria-label",ariaLabel);
  const options=[];
  const sortedGroups=alphabetize?[...groups].sort((a,b)=>
    a.label==null?(b.label==null?0:-1):
    b.label==null?1:compareAtlasLabels(a.label,b.label)):groups;
  const firstEnabled=sortedGroups.flatMap(group=>alphabetize?
    alphabetizeSettingsOptions(group.options):group.options)
    .find(([, ,metadata])=>metadata?.disabled!==true);
  for(const group of sortedGroups){
    const parent=group.label==null?select:create("optgroup");
    if(parent!==select)parent.label=group.label;
    for(const [id,label,metadata] of alphabetize?
      alphabetizeSettingsOptions(group.options):group.options){
      const option=create("option",label);
      const key=String(id);
      option.value=key;
      const disabled=metadata?.disabled===true;
      if(disabled)option.setAttribute("disabled","");
      options.push({element:option,key,disabled});
      parent.appendChild(option);
    }
    if(parent!==select)select.appendChild(parent);
  }
  const requested=String(selectedId??"");
  const active=options.some(option=>option.key===requested&&!option.disabled)
    ?requested:(firstEnabled?String(firstEnabled[0]):"");
  for(const option of options)option.element.defaultSelected=option.key===active;
  select.value=active;
  select.addEventListener("change",()=>{
    const current=String(select.value);
    for(const option of options)option.element.defaultSelected=option.key===current;
    onChange?.(current,select);
  });
  return select;
}

/** Small wrapper for ungrouped option lists; same default and event rules. */
export function createSettingsSelect(choices,options={}){
  return createSettingsGroupedSelect([{label:null,options:choices}],options);
}
