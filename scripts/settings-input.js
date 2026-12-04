import {settingsLabel} from "./settings-labels.js";

function showFieldError(input,key){
  if(key){
    input.setAttribute?.("aria-invalid","true");
    let message=input.nextElementSibling;
    if(!message?.classList?.contains("atlas-inline-validation")){
      message=document.createElement("small");message.className="atlas-inline-validation";
      message.setAttribute("role","alert");input.after?.(message);
    }
    message.textContent=settingsLabel(key);message.hidden=false;
  }else{
    input.removeAttribute?.("aria-invalid");
    const message=input.nextElementSibling;
    if(message?.classList?.contains("atlas-inline-validation"))message.hidden=true;
  }
}

/** Validate modeless forms that save through explicit buttons. */
export function validateSettingsFields(root){
  for(const field of root?.querySelectorAll?.("[required]")??[]){
    if(!field.disabled&&typeof field.value==="string")showFieldError(field,field.value.trim()?"":"required");
  }
  const invalid=[...(root?.querySelectorAll?.('[aria-invalid="true"]')??[])]
    .find(field=>!field.disabled);
  invalid?.focus?.();
  return !invalid;
}

/**
 * Small, presentation-only primitives for settings forms. Set both the live
 * state and its HTML-serializable default: Foundry v14 may recreate DialogV2
 * content from markup, and other Atlas editors render DOM nodes directly.
 */
export function createSettingsInput(type, value, {
  name=null, ariaLabel=null, min=null, max=null, step=null
}={}) {
  const picker=globalThis.foundry?.applications?.elements?.HTMLColorPickerElement;
  if(type==="color"&&typeof picker?.create==="function"){
    const color=picker.create({...(name===null?{named:false}:{name}),value:String(value??"")});
    color.setAttribute("value",String(value??""));
    if(ariaLabel)color.setAttribute("aria-label",ariaLabel);
    const validate=event=>{
      const typed=event.target!==color&&event.target?.type==="text"?event.target.value:color.value;
      showFieldError(color,/^#[0-9a-f]{6}$/i.test(String(typed??""))?"":"invalidHex");
    };
    color.addEventListener?.("input",validate);
    return color;
  }
  const input=document.createElement("input");
  input.type=type;
  if(type==="checkbox") {
    input.checked=Boolean(value);
    input.defaultChecked=Boolean(value);
  } else {
    const initial=String(value??"");
    input.value=initial;
    input.defaultValue=initial;
  }
  if(name!==null)input.name=name;
  if(ariaLabel)input.setAttribute("aria-label",ariaLabel);
  if(min!=null)input.min=String(min);
  if(max!=null)input.max=String(max);
  if(step!=null)input.step=String(step);
  if(type==="checkbox")input.addEventListener("change",()=>{
    input.defaultChecked=Boolean(input.checked);
  });
  else input.addEventListener("input",()=>{input.defaultValue=input.value;});
  return input;
}

/** Read the actual checked state, never an HTML checkbox's fixed value attr. */
export function settingsFormValues(fields) {
  return Object.fromEntries([...fields].filter(field=>field.name).map(field =>
    [field.name,field.type==="checkbox"?Boolean(field.checked):field.value]));
}
