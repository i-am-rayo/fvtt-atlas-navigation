/** Shared Canvas editor shortcut list. Native DOM only, never Scene data. */
export function createAtlasEditorShortcuts(gestures,{element}={}){
  if(typeof element!=="function")throw Error("Canvas shortcut element factory is unavailable.");
  const shortcuts=element("aside");
  shortcuts.className="atlas-road-editor-shortcuts";
  shortcuts.setAttribute?.("aria-label","Canvas editor shortcuts");
  shortcuts.appendChild(element("strong","Shortcuts"));
  const list=element("div");list.className="atlas-road-editor-gestures";
  for(const [key,description] of gestures){
    const row=element("div");
    row.append(element("kbd",key),element("span",description));
    list.appendChild(row);
  }
  shortcuts.appendChild(list);
  return shortcuts;
}
