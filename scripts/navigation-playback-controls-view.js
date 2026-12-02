/**
 * Per-Journey visual timing controls. Only presentation callbacks; never
 * updates native Token movement, the Scene, World time or a Journal on render.
 */
import {formatPlaybackDuration,NAVIGATION_PLAYBACK_MIN,
  NAVIGATION_PLAYBACK_MAX} from "./navigation-playback.js";
import {projectNavigationRealPlayback}
  from "./navigation-playback-plan.js";
import {createSettingsNumberRange} from "./settings-number-range.js";

const el=(tag,text)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
};

export function renderNavigationPlaybackControls({model,secondsPerHour,
  legScoped=false,disabled=false,onChange,onError}={}){
  const info=projectNavigationRealPlayback({...model,secondsPerHour});
  const fastest=projectNavigationRealPlayback({...model,
    secondsPerHour:NAVIGATION_PLAYBACK_MIN});
  const slowest=projectNavigationRealPlayback({...model,
    secondsPerHour:NAVIGATION_PLAYBACK_MAX});
  const root=el("section");
  root.className="atlas-navigation-playback atlas-navigation-card";
  root.style.cssText="display:grid;gap:.65rem;min-width:0;";
  root.appendChild(el("strong",legScoped?"Playback speed · current leg":"Playback speed · this trip only"));
  const note=el("small","This is visual time only. World-time, "+
    "Actor rests and approved travel pace are unchanged.");
  note.style.opacity=".8";root.appendChild(note);

  const pace=el("div");
  pace.style.cssText="display:grid;gap:.3rem;font-size:.86em;";
  const value=el("strong",secondsPerHour.toFixed(2)+
    " real seconds per in-game hour");
  const speedControl=createSettingsNumberRange(secondsPerHour,{
    min:NAVIGATION_PLAYBACK_MIN,max:NAVIGATION_PLAYBACK_MAX,step:.01,
    label:"Animation seconds per in-game travel hour",width:"5rem",unit:"s/h",
    onInput:amount=>updateProjection(amount)
  });
  speedControl.slider.disabled=disabled;
  speedControl.number.disabled=disabled;
  const commitSpeed=()=>{
    if(disabled)return;
    try{onChange?.(speedControl.getValue());}
    catch(error){onError?.(error.message??String(error));}
  };
  speedControl.slider.addEventListener("change",commitSpeed);
  speedControl.number.addEventListener("change",commitSpeed);
  pace.append(value,speedControl.element);root.appendChild(pace);

  const targetTitle=el("strong",(legScoped?"Estimated real leg duration":"Estimated real trip duration")+
    " (including "+(model.longRestHours??8)+"h Long Rests)");
  const targetOutput=el("output");
  targetOutput.setAttribute?.("aria-live","polite");
  root.append(targetTitle,targetOutput);
  const range=el("small","Available timing: "+
    formatPlaybackDuration(fastest.fullLongRestSeconds)+" – "+
    formatPlaybackDuration(slowest.fullLongRestSeconds)+" (30 seconds/hour maximum).");
  range.style.opacity=".8";root.appendChild(range);
  const summary=el("div");
  summary.style.cssText="font-size:.86em;line-height:1.5;";
  const movement=el("div"),rest=el("div"),overnight=el("div");
  summary.append(movement,rest,overnight);root.appendChild(summary);
  const cap=el("small","Token animation retains the existing 10-minute "+
    "movement cap. This target is an estimate; extra GM pauses change the total.");
  cap.style.opacity=".75";root.appendChild(cap);
  function updateProjection(amount){
    const projected=projectNavigationRealPlayback({...model,secondsPerHour:amount});
    value.textContent=amount.toFixed(2)+" real seconds per in-game hour";
    targetOutput.textContent=formatPlaybackDuration(projected.fullLongRestSeconds);
    movement.textContent="Moving animation: "+formatPlaybackDuration(projected.movementSeconds);
    rest.textContent="Trip with "+projected.stops+" planned "+(model.longRestHours??8)+
      "h Long Rest(s): "+formatPlaybackDuration(projected.fullLongRestSeconds)+
      " · each: "+formatPlaybackDuration(projected.eachLongRestSeconds);
    overnight.textContent="With "+(model.overnightHours??16)+"h overnight stops instead: "+
      formatPlaybackDuration(projected.fullOvernightSeconds)+
      " · each: "+formatPlaybackDuration(projected.eachOvernightSeconds);
    cap.hidden=!projected.capped;
  }
  updateProjection(info.secondsPerHour);
  speedControl.slider.setAttribute?.("data-atlas-travel-focus","playback-speed-slider");
  speedControl.number.setAttribute?.("data-atlas-travel-focus","playback-speed-number");
  const caveat=el("small","Only actual GM-approved rest choices determine "+
    "World time. The per-trip slider never automatically takes a Long Rest.");
  caveat.style.opacity=".75";root.appendChild(caveat);
  return root;
}
