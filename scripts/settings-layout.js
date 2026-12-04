/**
 * Stateless layout primitives for Atlas settings editors.
 * Callers own data, permission checks, persistence, and dialog lifecycle.
 */
export function createSettingsFieldRow(title,control,{variant="native"}={}){
  if(typeof title!=="string"||!title.trim()||typeof control?.appendChild!=="function")
    throw new Error("Atlas settings fields require a label and DOM control.");
  const row=document.createElement(variant==="native-div"?"div":"label");
  if(variant==="native"||variant==="native-div")row.className="form-group";
  else if(variant==="split"){
    row.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:1rem;";
    control.style.maxWidth="16rem";
  }else if(variant==="grid"){
    row.style.cssText="display:grid;grid-template-columns:minmax(130px,1fr) minmax(160px,1.4fr);gap:.6rem;align-items:center;";
  }else throw new Error("Unknown Atlas settings row layout.");
  const caption=createSettingsCaption(title);
  row.append(caption,control);
  return row;
}

export function appendSettingsField(parent,title,control,options){
  parent.appendChild(createSettingsFieldRow(title,control,options));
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
  if(legend?.dataset)legend.dataset.atlasSummary=String(summary??"");
}

export function createSettingsCaption(text,{for:target}={}){
  const caption=document.createElement(target?"label":"span");
  caption.className="atlas-settings-caption";
  caption.textContent=text;
  if(target)caption.htmlFor=target;
  return caption;
}
export function createSettingsChecklist(caption,checklist){
  const group=document.createElement("fieldset");
  group.className="atlas-settings-banner-group";
  const legend=document.createElement("legend");
  legend.appendChild(createSettingsCaption(caption));
  group.append(legend,checklist);
  return group;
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
