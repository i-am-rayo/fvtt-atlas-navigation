/** Presentation-only segmented choice with native select fallback for cloned markup. */
export function createSettingsSegmentedChoice(select,choices,{label="Banner display",onChange=()=>{}}={}){
  const group=document.createElement("div");
  group.className="atlas-marker-display-choices atlas-settings-segmented-choice";
  group.setAttribute("role","group");group.setAttribute("aria-label",label);
  const buttons=new Map();
  const sync=()=>{
    for(const [value,button] of buttons){
      button.setAttribute("aria-pressed",String(select.selectedIndex!==-1&&select.value===value));
      button.disabled=select.disabled||Boolean(choices.find(choice=>choice[0]===value)?.[2]?.disabled);
    }
  };
  for(const [value,title,options] of choices){
    const button=document.createElement("button");
    button.type="button";button.textContent=title;
    if(options?.title)button.title=options.title;
    button.addEventListener("click",()=>{
      if(button.disabled)return;
      select.value=value;
      sync();onChange(value);
    });
    buttons.set(value,button);group.appendChild(button);
  }
  select.addEventListener("change",sync);
  sync();
  return {element:group,sync};
}
