/** Shared presentation-only movement cost grid. No native Region/Scene writes. */
import {availableMovementActions} from "./native-movement-cost.js";
import {compareAtlasLabels} from "./settings-select.js";
import {createSettingsCaption} from "./settings-layout.js";

const order=["walk","fly","swim","burrow"];
const node=(tag)=>document.createElement(tag);
export function sortedMovementActions(actions=availableMovementActions()){
  return [...actions].sort((a,b)=>{
    const left=order.indexOf(a.id),right=order.indexOf(b.id);
    return (left<0?order.length:left)-(right<0?order.length:right)||
      compareAtlasLabels(a.id,b.id);
  });
}
export function movementCostValues(actions,source={}){
  return Object.fromEntries(actions.map(({id})=>[id,source?.[id]??1]));
}
/** Preserve unknown historical actions, but never render or apply them. */
export function createAtlasMovementCostGrid({actions=availableMovementActions(),
  costs={},onChange=null,namePrefix="atlasCost_",wire=true}={}){
  const sorted=sortedMovementActions(actions);
  const grid=node("div");grid.className="atlas-road-type-cost-grid atlas-movement-cost-grid";
  const fields=new Map();
  for(const {id,label} of sorted){
    const cell=node("div");cell.className="atlas-road-type-cost-cell atlas-movement-cost-cell";
    cell.dataset.atlasCostAction=id;
    const caption=String(globalThis.game?.i18n?.localize?.(label)??label);
    cell.append(createSettingsCaption(caption[0]?.toUpperCase()+caption.slice(1)));
    const pair=node("div");
    pair.className="atlas-number-range atlas-road-type-cost-range atlas-movement-cost-range";
    const initial=Number(costs?.[id]??1);
    const range=node("input");range.type="range";range.min="0.1";range.max="10";
    range.step="0.05";range.value=String(initial);range.defaultValue=range.value;
    range.setAttribute("aria-label",id+" cost slider");
    const number=node("input");number.type="number";number.min="0.1";number.max="10";
    number.step="any";number.name=namePrefix+id;number.value=initial.toFixed(2);
    number.defaultValue=number.value;
    number.setAttribute("aria-label",id+" cost number");
    pair.append(range,number);cell.append(pair);grid.append(cell);
    fields.set(id,{range,number});
    if(wire){
      range.addEventListener("input",()=>{
        number.value=Number(range.value).toFixed(2);
        onChange?.(read(false));
      });
      number.addEventListener("input",()=>{
        range.value=number.value;
        onChange?.(read(false));
      });
      number.addEventListener("change",()=>{
        if(Number.isFinite(Number(number.value)))
          number.value=Number(number.value).toFixed(2);
        onChange?.(read(false));
      });
    }
  }
  function read(strict=true){
    const values={};
    for(const [id,{number}] of fields){
      const raw=number.value.trim(),cost=Number(raw);
      if(!raw||!Number.isFinite(cost)||cost<0.1||cost>10||
        (strict&&number.checkValidity?.()===false)){
        if(strict)throw Error("Enter a movement cost between ×0.10 and ×10.00 for "+id+".");
        return null;
      }
      values[id]=cost;
    }
    return values;
  }
  return {grid,read,fields,actions:sorted};
}
