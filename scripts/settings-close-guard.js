/** Shared unsaved-changes policy for Atlas settings windows. */
export function editableSettingsSnapshot(root, extra = () => null) {
  const controls = Array.from(root?.querySelectorAll?.("input, select, textarea") ?? [])
    .filter(control => control.type !== "search" && !control.disabled && !Object.hasOwn(control.dataset??{}, "atlasIgnoreDirty"))
    .map(control => ({
      name: control.name || control.getAttribute("aria-label") || "",
      type: control.type,
      value: control.type === "checkbox" || control.type === "radio"
        ? control.checked : control.value
    }));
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

/** Guard the native Foundry window X even when its action bypasses close(). */
export function interceptDialogHeaderClose(dialog, isDirty) {
  const closeButton=dialog?.element?.querySelector?.('.window-header [data-action="close"]');
  if(!closeButton)return false;
  closeButton.addEventListener("click",event=>{
    if(!isDirty())return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void dialog.close();
  },true);
  return true;
}

/** Closing the prompt itself is the same as continuing to edit. */
export async function confirmUnsavedSettings(title = "Settings", {canSave=true}={}) {
  const choice = await foundry.applications.api.DialogV2.wait({classes:["atlas-cartography"],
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
  });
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
  dialog.close=(...args)=>options.saved?.()?nativeClose(...args):
    closeSettingsDraft(dialog,options,()=>nativeClose(...args));
  interceptDialogHeaderClose(dialog,options.isDirty);
  dialog.element?.addEventListener?.("click",event=>{
    if(!event.target?.closest?.('button[data-action="cancel"]')||!options.isDirty())return;
    event.preventDefault();event.stopImmediatePropagation();
    void dialog.close();
  },true);
}
