/** Keep the existing form's submit button in its footer.
 * DialogV2 and the ApplicationV2 Road window both preserve form submission;
 * never move Save outside the form or replace its action handler.
 */
export function arrangeRoadDialogFooter(dialog) {
  const bar=dialog?.element?.querySelector?.("[data-atlas-road-actions]");
  const footer=dialog?.form?.querySelector?.(".form-footer") ??
    dialog?.element?.querySelector?.(".form-footer");
  const save=footer?.querySelector?.("button[data-atlas-road-submit]") ??
    footer?.querySelector?.('button[data-action="ok"]') ??
    footer?.querySelector?.("button");
  const visible=bar?.querySelector?.("[data-atlas-road-visibility]");
  if(!footer||!save||!bar)return null;
  const cancel = dialog.element.ownerDocument.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", () => dialog.close());
  const status=footer.querySelector?.(".atlas-record-save-status")??save;
  if(visible)footer.insertBefore(visible,status);
  for(const action of Array.from(bar.querySelectorAll?.("button[data-atlas-road-tool]")??[])){
    footer.insertBefore(action,status);
  }
  cancel.className="atlas-editor-cancel";
  footer.insertBefore(cancel,save);
  // Keep the original submit button and its form ownership authoritative.
  save.title="Save Road";
  save.setAttribute("aria-label","Save Road");
  save.replaceChildren();
  const icon=dialog.element.ownerDocument.createElement("i");
  icon.className="fa-solid fa-floppy-disk";
  icon.setAttribute("aria-hidden","true");
  save.appendChild(icon);
  const label=dialog.element.ownerDocument.createElement("span");
  label.textContent="Save Road";
  save.appendChild(label);
  save.classList.add("atlas-editor-primary");
  bar.hidden=true;
  return save;
}

/** Presentation-only footer for Atlas-owned standalone settings applications.
 * Move the existing callback-bearing primary button, not a cloned button:
 * preview/confirmation remains the only authority to create Terrain. */
export function arrangeAtlasPrimaryFooter(root,{actionSelector}={}){
  const primary=root.querySelector(actionSelector);
  const footer=root.ownerDocument.createElement("footer");
  footer.className="form-footer atlas-terrain-generator-footer";
  if(primary){
    primary.classList.add("atlas-editor-primary","atlas-settings-save");
    // Retain the existing callback; only supply the same icon+label structure
    // used by the shared Save Road button.
    const label=primary.textContent;
    primary.replaceChildren();
    const icon=root.ownerDocument.createElement("i");
    icon.className="fa-solid fa-floppy-disk";
    icon.setAttribute("aria-hidden","true");
    const title=root.ownerDocument.createElement("span");
    title.textContent=label;
    primary.append(icon,title);
    footer.appendChild(primary);
  }
  root.appendChild(footer);
  return footer;
}
