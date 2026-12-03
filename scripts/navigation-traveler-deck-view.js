/** Native keyboard- and pointer-accessible Journey party draft.
 * Render callbacks change transient planning state, never World or Actor data.
 */
const el=(tag,text)=>{const n=document.createElement(tag);
  if(text!==undefined)n.textContent=String(text);return n;};
const css=(node,style)=>{node.style.cssText=style;return node;};
import {travelMethodIconClass} from "./navigation-selection-view.js";
import {compareAtlasLabels} from "./settings-select.js";

/** A single method uses checkboxes; multiple methods expose drag destinations
 * plus a compact per-person keyboard alternative. All names appear once.
 */
export function renderNavigationTravelRoster({travelers=[],selectedIds=[],
  methods=[],assignments={},units={},disabled=false,previewOnly=false,
  transferColumns=false,mountBoard=null,ownedSummary=null,onInclude,onAssign,onUnits}={}){
  const root=css(el("section"),"display:grid;gap:.55rem;min-width:0;");
  root.className="atlas-navigation-traveler-deck";
  const selected=new Set(selectedIds);
  const active=travelers.filter(t=>selected.has(t.id));
  const multiple=methods.length>1||transferColumns;
  const title=el("h3",multiple?"3 · Who goes where?":"3 · Who is going?");
  title.style.cssText="margin:.2rem 0 0;font-size:1em;";
  const heading=css(el("div"),"display:flex;align-items:baseline;justify-content:space-between;gap:.4rem;flex-wrap:wrap;");
  const status=el("small",active.length+"/"+travelers.length+
    " travelers · "+active.reduce((n,t)=>n+t.seats,0)+" seats · Unapproved draft");
  status.style.cssText="opacity:.8;";
  heading.append(title,status);root.append(heading);
  if(ownedSummary)root.append(css(el("small",ownedSummary),"opacity:.85;line-height:1.4;"));

  if(!multiple){
    const grid=css(el("div"),"display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:.35rem;");
    for(const t of travelers){
      const label=css(el("label"),"display:flex;align-items:center;gap:.4rem;"+
        "padding:.45rem .6rem;border:1px solid var(--atlas-marker-edge,var(--color-border-light-tertiary,#555));"+
        "border-radius:6px;cursor:pointer;min-width:0;");
      const check=el("input");check.type="checkbox";check.checked=selected.has(t.id);
      check.disabled=disabled||Boolean(t.fixed);
      check.setAttribute?.("aria-label","Travel with "+t.name+(t.fixed?" (crew assigned to operating unit)":""));
      check.setAttribute?.("data-atlas-travel-focus","traveler-check:"+t.id);
      check.addEventListener("change",()=>{if(!check.disabled)onInclude?.(t.id,check.checked);});
      const name=el("span",t.name+(t.crew?" · Crew · "+t.crew:t.seats===0?" · no seat":""));
      name.style.cssText="min-width:0;overflow-wrap:anywhere;font-size:.88em;";
      label.append(check,name);grid.append(label);
    }
    root.append(grid);
  }else{
    const board=css(el("div"),"display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));gap:.5rem;");
    const names=new Map(travelers.map(t=>[t.id,t]));
    const keys=methods.map(m=>m.key);
    const card=t=>{
      const pill=css(el("div"),"display:flex;align-items:center;gap:.35rem;"+
        "flex-wrap:wrap;padding:.4rem .45rem;border-radius:5px;"+
        "border:1px solid var(--atlas-marker-edge,var(--color-border-light-tertiary,#555));"+
        "background:var(--atlas-marker-field,var(--color-bg-option,#23212b));min-width:0;");
      pill.draggable=!disabled&&!t.fixed;
      pill.setAttribute?.("aria-label",t.name+(t.fixed?", crew assigned to operating unit":", draggable traveler"));
      pill.addEventListener("dragstart",event=>{
        if(disabled||t.fixed){event.preventDefault();return;}
        event.dataTransfer?.setData("text/plain",t.id);
        if(event.dataTransfer)event.dataTransfer.effectAllowed="move";
      });
      const name=css(el("span",t.name+(t.crew?" · Crew · "+t.crew:"")),"flex:1;min-width:0;overflow-wrap:anywhere;font-size:.83em;");
      const move=el("button","↔");
      move.type="button";move.disabled=disabled||Boolean(t.fixed);
      move.title="Move "+t.name;
      move.setAttribute?.("aria-label","Move "+t.name+" to a travel method");
      move.setAttribute?.("aria-expanded","false");
      const focusKey="traveler-move:"+t.id;
      move.setAttribute?.("data-atlas-travel-focus",focusKey);
      move.style.cssText="min-width:1.6rem;padding:.1rem .25rem;";
      const chooser=el("select");chooser.hidden=true;
      chooser.setAttribute?.("aria-label","Destination method for "+t.name);
      chooser.setAttribute?.("data-atlas-travel-focus",focusKey);
      chooser.style.cssText="max-width:100%;min-width:0;flex-basis:100%;";
      for(const method of [...methods].sort((a,b)=>
        compareAtlasLabels(a.name,b.name)||compareAtlasLabels(a.key,b.key))){
        const opt=el("option",method.name);opt.value=method.key;chooser.append(opt);
      }
      const stay=el("option","Not traveling");stay.value="";chooser.append(stay);
      let current=selected.has(t.id)?assignments[t.id]??keys[0]:"";
      chooser.value=current;
      chooser.disabled=move.disabled;
      const closeChooser=()=>{
        chooser.hidden=true;
        move.setAttribute?.("aria-expanded","false");
        move.focus?.({preventScroll:true});
      };
      chooser.addEventListener("change",()=>{
        if(chooser.disabled||chooser.hidden)return;
        const value=chooser.value;
        if(value!==""&&!keys.includes(value)){
          chooser.value=current;closeChooser();return;
        }
        current=value;closeChooser();
        if(value)onAssign?.(t.id,value);
        else onInclude?.(t.id,false);
      });
      chooser.addEventListener("keydown",event=>{
        if(event.key!=="Escape"||chooser.hidden)return;
        event.preventDefault();event.stopPropagation();
        chooser.value=current;closeChooser();
      });
      move.addEventListener("click",()=>{
        if(move.disabled)return;
        if(!chooser.hidden){chooser.value=current;closeChooser();return;}
        chooser.hidden=false;
        move.setAttribute?.("aria-expanded","true");
        chooser.focus?.();
      });
      pill.append(name,move,chooser);
      return pill;
    };
    for(const method of methods){
      const assigned=active.filter(t=>assignments[t.id]===method.key);
      const used=assigned.reduce((n,t)=>n+t.seats,0);
      const limit=method.capacity??null;
      const column=css(el("div"),"display:grid;align-content:start;gap:.3rem;"+
        "min-width:0;min-height:5.6rem;border:1px solid var(--atlas-marker-edge,var(--color-border-light-tertiary,#555));"+
        "border-radius:8px;padding:.5rem;");
      column.className="atlas-navigation-travel-column";
      column.setAttribute?.("aria-label",method.name+" travelers");
      const header=css(el("strong"),"font-size:.84em;overflow-wrap:anywhere;");
      const symbol=el("i");
      symbol.className=travelMethodIconClass(method.key,method.name);
      symbol.setAttribute?.("aria-hidden","true");
      header.append(symbol,el("span"," "+method.name));
      const info=el("small",(method.speedLabel??"")+
        (limit===null?"":" · "+used+"/"+limit+" seats"));
      info.style.cssText="opacity:.8;font-size:.76em;"+
        (limit!==null&&used>limit?"color:var(--color-text-warning,#d7a85a);":"");
      column.append(header,info);
      if(method.key!=="owned|walking"&&method.costLabel!==undefined){
        const price=css(el("strong",method.costLabel),"font-size:.84em;overflow-wrap:anywhere;");
        price.title="Estimated cost; not charged";
        column.append(price);
        if(method.costDetail)column.append(css(el("small",method.costDetail),
          "font-size:.76em;opacity:.8;overflow-wrap:anywhere;"));
      }
      if(method.arrangement==="hire"&&method.showUnits!==false){
        const quantity=css(el("label"),"display:flex;gap:.3rem;align-items:center;font-size:.75em;");
        quantity.append(el("span","Units"));
        const input=el("input");input.type="number";input.step="1";input.min="1";
        input.max=String(method.available===null?100:method.available);
        input.value=String(units[method.key]??method.minimumUnits??1);
        input.disabled=disabled;input.style.cssText="width:3.5rem;";
        input.setAttribute?.("aria-label","Units of "+method.name);
        input.setAttribute?.("data-atlas-travel-focus","units:"+method.key);
        input.addEventListener("change",()=>{if(!input.disabled)onUnits?.(method.key,Number(input.value));});
        quantity.append(input);column.append(quantity);
      }
      const landing=css(el("div"),"display:grid;gap:.25rem;min-height:1.9rem;");
      landing.setAttribute?.("aria-label","Drop travelers into "+method.name);
      for(const t of assigned)landing.append(card(t));
      if(!assigned.length)landing.append(css(el("small","Drop here"),
        "opacity:.55;align-self:center;text-align:center;"));
      column.addEventListener("dragover",event=>{
        if(disabled)return;event.preventDefault();
        if(event.dataTransfer)event.dataTransfer.dropEffect="move";
      });
      column.addEventListener("drop",event=>{
        event.preventDefault();
        const t=event.dataTransfer?.getData("text/plain");
        if(!disabled&&names.has(t)&&!names.get(t).fixed)onAssign?.(t,method.key);
      });
      column.append(landing);board.append(column);
    }
    // Always show the draft-only destination, including when nobody is left
    // behind. Both drop and keyboard Move share the same include callback.
    const waiting=travelers.filter(t=>!selected.has(t.id));
    const stay=css(el("div"),"display:grid;align-content:start;gap:.3rem;"+
      "min-width:0;min-height:5.6rem;border:1px dashed var(--atlas-marker-edge,var(--color-border-light-tertiary,#555));"+
      "border-radius:8px;padding:.5rem;");
    stay.className="atlas-navigation-travel-column atlas-navigation-not-traveling";
    stay.setAttribute?.("aria-label","Not traveling");
    stay.append(css(el("strong","Not traveling"),"font-size:.84em;"),
      css(el("small",waiting.length+" staying"),"opacity:.8;font-size:.76em;"));
    const waitingLanding=css(el("div"),"display:grid;gap:.25rem;min-height:1.9rem;");
    waitingLanding.setAttribute?.("aria-label","Drop travelers to stay behind");
    for(const t of waiting)waitingLanding.append(card(t));
    if(!waiting.length)waitingLanding.append(css(el("small","Drop here"),
      "opacity:.55;text-align:center;"));
    stay.addEventListener("dragover",event=>{
      if(disabled)return;
      event.preventDefault();
      if(event.dataTransfer)event.dataTransfer.dropEffect="move";
    });
    stay.addEventListener("drop",event=>{
      event.preventDefault();
      const id=event.dataTransfer?.getData("text/plain");
      if(!disabled&&names.has(id)&&!names.get(id).fixed&&selected.has(id))onInclude?.(id,false);
    });
    stay.append(waitingLanding);board.append(stay);
    root.append(board);
  }
  // Mount boarding shares section 3's draft and Save/approval lifecycle, but
  // animal capacity stays independent from traveler seats.
  if(mountBoard)root.append(mountBoard);
  if(previewOnly){
    const hint=el("small","Atlas records who is traveling for this leg. The native Group "+
      "explorer token represents this traveling subset; Group membership is unchanged.");
    hint.style.cssText="opacity:.85;line-height:1.4;";
    root.append(hint);
  }
  return root;
}

/** Show a pace choice only when selected travel methods actually differ. */
export function renderNavigationPaceChoice({methods=[],selected=null,unit="mph",
  disabled=false,maxSpeed=null,onPace}={}){
  if(new Set(methods.map(m=>m.speed.toFixed(5))).size<2)return null;
  const root=css(el("section"),"display:grid;gap:.35rem;");
  root.className="atlas-navigation-pace-choice";
  root.append(css(el("h3","4 · How fast?"),"margin:.25rem 0 0;font-size:1em;"));
  const speeds=methods.map(m=>m.speed),slowest=Math.min(...speeds);
  // Keep the exact converted value for the callback. Rounding kph to
  // display precision can otherwise accidentally exceed a 4-mph vehicle.
  const faster=speeds.filter(s=>s>slowest+1e-7)
    .filter(s=>maxSpeed===null||s<=maxSpeed+1e-7)
    .filter((s,i,all)=>all.findIndex(n=>Math.abs(n-s)<1e-7)===i);
  const choices=css(el("div"),"display:flex;flex-wrap:wrap;gap:.4rem;");
  const opt=(value,name,checked)=>{
    const label=css(el("label"),"display:flex;align-items:center;gap:.25rem;"+
      "border:1px solid var(--atlas-marker-edge,var(--color-border-light-tertiary,#555));"+
      "border-radius:6px;padding:.35rem .5rem;cursor:pointer;");
    const radio=el("input");radio.type="radio";radio.name="atlas-travel-shared-pace";
    radio.checked=checked;radio.disabled=disabled;
    radio.setAttribute?.("data-atlas-travel-focus","pace:"+(value??"recommended"));
    radio.addEventListener("change",()=>{if(!radio.disabled&&radio.checked)onPace?.(value);});
    label.append(radio,el("span",name));choices.append(label);
  };
  const display=n=>n.toFixed(2)+" "+unit;
  opt(null,display(slowest)+" · Recommended",selected===null);
  for(const fast of faster)opt(fast,display(fast)+" · GM",selected!==null&&
    Math.abs(selected-fast)<1e-5);
  const customSelected=selected!==null&&
    !faster.some(fast=>Math.abs(selected-fast)<1e-5);
  const custom=css(el("label"),"display:flex;gap:.3rem;align-items:center;");
  const choose=el("input");choose.type="radio";choose.name="atlas-travel-shared-pace";
  choose.checked=customSelected;choose.disabled=disabled;
  choose.setAttribute?.("data-atlas-travel-focus","pace:custom");
  const field=el("input");field.type="number";field.step="any";field.min="0.01";
  field.value=customSelected?String(selected):"";
  field.disabled=disabled;field.style.cssText="width:5.7rem;";
  field.setAttribute?.("aria-label","Custom journey speed in "+unit);
  field.setAttribute?.("data-atlas-travel-focus","pace:custom-value");
  field.addEventListener("change",()=>{if(!field.disabled)onPace?.(Number(field.value));});
  choose.addEventListener("change",()=>{
    if(!choose.disabled&&choose.checked)onPace?.(Number(field.value)||slowest);
  });
  custom.append(choose,el("span","Custom"),field,el("span",unit));
  choices.append(custom);root.append(choices);
  return root;
}
