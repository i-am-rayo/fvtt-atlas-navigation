import {waitAtlasConfirmation} from "./settings-confirmation-content.js";
/** Shared unsaved-changes policy for Atlas settings windows. */
export function editableSettingsSnapshot(root, extra = () => null) {
  const controls = Array.from(root?.querySelectorAll?.("input, select, textarea") ?? [])
    .filter(control => control.type !== "search" && !control.disabled && !Object.hasOwn(control.dataset??{}, "atlasIgnoreDirty"))
    .map(control => ({
      name: control.name || control.getAttribute?.("aria-label") || "",
      type: control.type??"",
      value: control.type === "checkbox" || control.type === "radio"
        ? control.checked : control.value
    })).sort((a,b)=>a.name.localeCompare(b.name)||a.type.localeCompare(b.type));
  return JSON.stringify({ controls, extra: extra() });
}

export function trackSettingsChanges(root, extra) {
  const initial = editableSettingsSnapshot(root, extra);
  return () => editableSettingsSnapshot(root, extra) !== initial;
}

/** Read a staged control from its live editor, not a stale dialog result. */
export function liveSettingsFieldValue(root, name, fallback = undefined) {
  if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(name)) throw Error("Invalid settings field name.");
  const control = root?.querySelector?.('[name="' + name + '"]');
  return typeof control?.value === "string" ? control.value : fallback;
}

const headerCloseGuards=new WeakMap();

/** Guard the native Foundry window X even when its action bypasses close(). */
export function interceptDialogHeaderClose(dialog, isDirty) {
  const closeButton=dialog?.element?.querySelector?.('.window-header [data-action="close"]');
  if(!closeButton)return false;
  if(headerCloseGuards.has(closeButton)){
    headerCloseGuards.set(closeButton,isDirty);return true;
  }
  headerCloseGuards.set(closeButton,isDirty);
  closeButton.addEventListener("click",event=>{
    if(!headerCloseGuards.get(closeButton)?.())return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void dialog.close();
  },true);
  return true;
}

/** Closing the prompt itself is the same as continuing to edit. */
export async function confirmUnsavedSettings(title = "Settings", {canSave=true}={}) {
  const choice = await waitAtlasConfirmation({classes:["atlas-cartography"],
    window: { title: "Unsaved " + title },
    content: "<p>You have unsaved changes. What would you like to do?</p>"+
      (canSave?"":"<p>Save is unavailable. Keep editing to review the reason in the window.</p>"),
    buttons: [
      ...(canSave?[{ action: "save", label: "Save", icon: "fa-solid fa-floppy-disk" }]:[]),
      { action: "discard", label: "Discard", icon: "fa-solid fa-trash" },
      { action: "continue", label: "Keep editing", default: true }
    ],
    rejectClose: false,
    modal: true
  },{primary:canSave?"save":null});
  return choice==="discard"||choice==="save"&&canSave ? choice : "continue";
}

/** Return true only if it is safe to close. A failed Save keeps the form open. */
export async function approveSettingsClose({ isDirty, save, title, canSave=()=>typeof save==="function" }) {
  if (!isDirty?.()) return true;
  const choice = await confirmUnsavedSettings(title,{canSave:canSave()});
  if (choice === "continue") return false;
  if (choice === "discard") return true;
  if(!canSave())return false;
  try{return await save() === true;}
  catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));return false;}
}


/** Compare actual draft fields against the baseline, not interaction flags. */
export function trackDraftChanges(read){
  const baseline=JSON.stringify(read());
  return ()=>JSON.stringify(read())!==baseline;
}

/** Modeless close paths share one pending confirmation, without closing on failure. */
export async function closeSettingsDraft(app,options,close){
  if(app._settingsClosePending)return app;
  app._settingsClosePending=true;
  try{
    if(await approveSettingsClose(options))return await close();
    return app;
  }finally{app._settingsClosePending=false;}
}

/** Attach the shared policy to a native modal draft, not to native prototypes. */
export function guardSettingsDialog(dialog,options){
  if(typeof dialog.close!=="function"||dialog._atlasDraftCloseWired)return;
  dialog._atlasDraftCloseWired=true;
  const nativeClose=dialog.close.bind(dialog);
  dialog.close=(...args)=>options.saved?.()?nativeClose(...args):options.busy?.()?Promise.resolve(dialog):
    closeSettingsDraft(dialog,options,()=>nativeClose(...args));
  interceptDialogHeaderClose(dialog,()=>options.busy?.()||options.isDirty());
  dialog.element?.addEventListener?.("click",event=>{
    if(!event.target?.closest?.('button[data-action="cancel"]')||!options.isDirty()&&!options.busy?.())return;
    event.preventDefault();event.stopImmediatePropagation();
    void dialog.close();
  },true);
}

/** Native input editor: validate and persist before allowing Foundry to dismiss it.
 * A successful close-prompt Save returns the very same value as the primary button.
 */
export async function guardedSettingsInput(config,persist,optionsArg={}){
  let saved=false,saving=false,value=Object.hasOwn(optionsArg,"cancelValue")?optionsArg.cancelValue:null;
  const {ok={},buttons=[],render,...options}=config;
  const submit=async response=>{
    if(saving)throw Error("A save is already in progress.");
    saving=true;
    try{
      value=await persist(response);
      saved=true;
      return value;
    }finally{saving=false;}
  };
  const read=button=>new foundry.applications.ux.FormDataExtended(button.form).object;
  await foundry.applications.api.DialogV2.input({...options,
    ok:{...ok,action:"ok",callback:async(_event,button)=>submit(read(button))},
    buttons:[...buttons.map(button=>({...button,callback:async(...args)=>
      submit(await button.callback(...args))})),{action:"cancel",label:"Cancel",callback:()=>null}],
    render:(event,dialog)=>{
      render?.(event,dialog,()=>{saved=true;});
      const root=dialog?.element;
      if(!root)return;
      const isDirty=trackSettingsChanges(root);
      const primary=()=>root.querySelector('button[data-action="ok"]');
      const canSave=()=>{
        const button=primary();
        if(saving||!button?.form||button.disabled||button.form.checkValidity?.()===false)return false;
        try{return !optionsArg.canSave||optionsArg.canSave(read(button))===true;}
        catch{return false;}
      };
      guardSettingsDialog(dialog,{title:config.window?.title,isDirty,saved:()=>saved,busy:()=>saving,
        canSave,save:async()=>{
          const button=primary();
          if(!canSave()||button.form.reportValidity?.()===false)return false;
          await submit(read(button));
          return true;
        }});
    }
  });
  return value;
}

/** A form which stays open after a successful Save adopts its new baseline. */
export function createSettingsFormDraft(root,persist,{canSave=()=>true}={}){
  let baseline=editableSettingsSnapshot(root),saving=false;
  const isDirty=()=>editableSettingsSnapshot(root)!==baseline;
  return {
    isDirty,
    canSave:()=>!saving&&canSave(),
    async save(){
      if(saving||!canSave())return false;
      saving=true;
      try{
        const submitted=editableSettingsSnapshot(root);
        await persist();
        baseline=submitted;
        if(isDirty()){
          globalThis.ui?.notifications?.warn?.("Changes made during Save are still unsaved.");
          return false;
        }
        return true;
      }finally{saving=false;}
    }
  };
}

export function settingsDraftGroup(drafts){
  const changed=()=>Array.from(drafts()).filter(draft=>draft.isDirty());
  return {
    isDirty:()=>changed().length>0,
    canSave:()=>changed().every(draft=>draft.canSave()),
    save:async()=>{
      for(const draft of changed())if(!await draft.save())return false;
      return true;
    }
  };
}
