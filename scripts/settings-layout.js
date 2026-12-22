/**
 * Stateless layout primitives for Atlas settings editors.
 * Callers own data, permission checks, persistence, and dialog lifecycle.
 */
export function createSettingsFieldRow(title,control,{variant="native",readOnly=false}={}){
  if(typeof title!=="string"||!title.trim()||typeof control?.appendChild!=="function")
    throw new Error("Atlas settings fields require a label and DOM control.");
  const row=document.createElement((variant==="native-div"||variant==="atlas-grid")?"div":"label");
  if(variant==="native"||variant==="native-div")row.className="form-group";
  else if(variant==="atlas-grid")row.className="atlas-settings-field-grid";
  else if(variant==="split"){
    row.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:1rem;";
    control.style.maxWidth="16rem";
  }else if(variant==="grid"){
    row.style.cssText="display:grid;grid-template-columns:minmax(130px,1fr) minmax(160px,1.4fr);gap:.6rem;align-items:center;";
  }else throw new Error("Unknown Atlas settings row layout.");
  if(readOnly){
    markSettingsReadOnlyValue(control);
    row.className+=" atlas-settings-readonly-row";
  }
  const caption=createSettingsCaption(title);
  row.append(caption,control);
  return row;
}

export function appendSettingsField(parent,title,control,options){
  parent.appendChild(createSettingsFieldRow(title,control,options));
  return control;
}

/** A display value, optionally containing a Locate button. Caption stays outside. */
export function markSettingsReadOnlyValue(control){
  control.className=(control.className?control.className+" ":"")+"atlas-settings-readonly-value";
  return control;
}

/** Keep an enabling checkbox beside its related control without nesting labels. */
export function createSettingsControlPair(...fields){
  const pair=document.createElement("div");
  pair.className="atlas-settings-control-pair";
  pair.append(...fields);
  return pair;
}

/** Shared appearance stack. Each child owns a full row. */
export function createSettingsRows(...fields){
  const rows=document.createElement("div");
  rows.className="atlas-settings-rows";
  rows.append(...fields);
  return rows;
}

/** Icon source and icon size are one related control row in every record editor.
 * This is presentation-only: callers retain staging, validation and authority. */
export function createSettingsIconSizeRow(iconControl,sizeControl){
  const row=createSettingsControlPair(iconControl,sizeControl);
  row.className+=" atlas-settings-icon-size-row atlas-settings-picker-size";
  return row;
}

/** Write a compact one-line summary into the existing fieldset legend.
 * CSS displays it only when collapsed; no draft or document is mutated. */
export function setAppearanceSectionSummary(section,summary){
  const legend=section?.children?.[0];
  if(!legend?.dataset)return;
  let line=[...section.children].find(child=>child.className==="atlas-settings-section-summary");
  if(!line){line=document.createElement("small");line.className="atlas-settings-section-summary";section.appendChild(line);}
  line.textContent=String(summary??"");
}

export function createSettingsCaption(text,{for:target}={}){
  const caption=document.createElement(target?"label":"span");
  caption.className="atlas-settings-caption";
  caption.textContent=text;
  if(target)caption.htmlFor=target;
  return caption;
}
export function createIncludeInBanner(caption,choices){
  const group=document.createElement("div");
  group.className="atlas-settings-banner-group";
  group.setAttribute("role","group");
  group.setAttribute("aria-label",caption);
  const checklist=document.createElement("div");
  checklist.className="atlas-settings-checklist";
  for(const [label,input] of choices){
    const cell=document.createElement("label");
    cell.append(createSettingsCaption(label),input);
    checklist.appendChild(cell);
  }
  group.append(createSettingsCaption(caption),checklist);
  return group;
}

export function createRecordMenuItem({label,icon,danger=false,disabled=false,title=label}){
  const button=document.createElement("button");
  button.type="button";
  button.className="atlas-record-menu-item"+(danger?" atlas-record-menu-item-danger":"");
  button.disabled=disabled;
  button.title=title;
  button.setAttribute("aria-label",label);
  const glyph=document.createElement("i");
  glyph.className="fa-solid fa-"+icon;
  glyph.setAttribute("aria-hidden","true");
  const caption=document.createElement("span");
  caption.textContent=label;
  button.append(glyph,caption);
  return button;
}

export function createSettingsSaveButton(label,{type="button",accessibleLabel=label}={}){
  const button=document.createElement("button");
  button.type=type;button.className="atlas-settings-save atlas-editor-primary";
  button.title=accessibleLabel;button.setAttribute("aria-label",accessibleLabel);
  const icon=document.createElement("i");icon.className="fa-solid fa-floppy-disk";
  icon.setAttribute("aria-hidden","true");
  const text=document.createElement("span");text.textContent=label;
  button.append(icon,text);
  return button;
}

export function settingsRecordSubtitle(type,measure,unit){
  const value=measure==null||measure===""?"":[measure,unit].filter(Boolean).join(" ");
  return [type,value].filter(Boolean).join(" · ");
}

let nextMenuId=0;
export function createSettingsRecordMenu(label){
  const element=document.createElement("div");
  element.className="atlas-record-menu";
  const trigger=document.createElement("button");
  trigger.type="button";trigger.textContent="☰";trigger.className="atlas-record-menu-trigger";
  trigger.setAttribute("aria-label",label);
  trigger.setAttribute("aria-expanded","false");
  const menu=document.createElement("div");menu.className="atlas-record-menu-popover";
  menu.id="atlas-record-menu-"+(++nextMenuId);
  menu.popover="auto";
  trigger.setAttribute("popovertarget",menu.id);
  trigger.setAttribute("aria-controls",menu.id);
  trigger.popoverTargetElement=menu;
  menu.addEventListener("toggle",event=>trigger.setAttribute("aria-expanded",String(event.newState==="open")));
  menu.addEventListener("beforetoggle",event=>{
    if(event.newState!=="open")return;
    const rect=trigger.getBoundingClientRect();
    menu.style.right=Math.max(8,window.innerWidth-rect.right)+"px";
    menu.style.left="auto";
    const below=window.innerHeight-rect.bottom>=Math.max(100,menu.scrollHeight);
    menu.style.top=below?(rect.bottom+4)+"px":"auto";
    menu.style.bottom=below?"auto":(window.innerHeight-rect.top+4)+"px";
  });
  menu.addEventListener("click",event=>{
    if(event.target.closest?.("button")&&menu.matches?.(":popover-open"))menu.hidePopover();
  });
  element.append(trigger,menu);
  return {element,trigger,menu};
}

export function createRecordSaveStatus(save,{dirtyLabel="Unsaved changes",savedLabel="Saved"}={}){
  const element=document.createElement("small");
  element.className="atlas-record-save-status";
  element.setAttribute("role","status");
  let timer;
  const update=(dirty,{savedUntil=0,error="",disabled=false,allowClean=false}={})=>{
    clearTimeout(timer);
    const remaining=savedUntil-Date.now();
    const message=error||(dirty?dirtyLabel:remaining>0?savedLabel:"");
    if(element.textContent!==message)element.textContent=message;
    save.disabled=disabled||(!dirty&&!allowClean);
    if(!error&&!dirty&&remaining>0)timer=setTimeout(()=>update(false),remaining);
  };
  return {element,update};
}
