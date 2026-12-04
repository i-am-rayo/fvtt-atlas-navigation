import {createSettingsIconButton} from "./settings-controls.js";

/** Reset is an explicit draft action, independent of the editor Save state. */
export function createSettingsOverrideIndicator(label,reset,disabled=false){
  const indicator=document.createElement("span");
  indicator.className="atlas-settings-override";
  const dot=document.createElement("span");dot.textContent="•";dot.setAttribute("aria-hidden","true");
  const button=createSettingsIconButton({icon:"rotate-left",label:"Reset "+label,onClick:reset});
  button.disabled=disabled;
  indicator.append(dot,button);
  return indicator;
}
