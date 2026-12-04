import {createSettingsOverrideIndicator} from "./settings-override.js";
import {settingsLabel} from "./settings-labels.js";
import {createSettingsControlPair,createSettingsRows,setAppearanceSectionSummary} from "./settings-layout.js";
import { MODULE_ID } from "./atlas-storage.js";
import "./atlas-record-window-enhancements.js";
import { DEFAULT_WORLD_ROAD_APPEARANCE, DEFAULT_ROAD_TEXT_BORDER_COLOR, ROAD_APPEARANCE_SETTING, readWorldRoadAppearance,
  ROAD_LINE_PATTERNS, ROAD_LABEL_VISIBILITY, ROAD_APPEARANCE_MODES,
  ROAD_CURVE_SETTING, ROAD_CURVE_PRESETS, DEFAULT_ROAD_CURVE_PRESET,
  validateRoadAppearance, validateWorldRoadAppearance }
  from "./road-appearance.js";
import { createSettingsSelect } from "./settings-select.js";
import { createSettingsSegmentedChoice } from "./settings-segmented-choice.js";
import { createSettingsCategoryTabs } from "./settings-category-tabs.js";
import { createSettingsInput, settingsFormValues } from "./settings-input.js";
import { createSettingsNumberRange,parseBoundedRangeDraft } from "./settings-number-range.js";

const element = (tag, value = "") => {
  const result = document.createElement(tag);
  if (value) result.textContent = value;
  return result;
};

/** Reused by the world editor and one-road override; plain DOM for DialogV2.
 * Reading order mirrors the Map Marker editor:
 *   Line:  pattern toggle | width, opacity | color, border, border color
 *   Name:  banner toggle  | (when not Off) size, text color, outline, outline color */
export function roadAppearanceForm(appearance, { previewFirst = false, roadName = "Road name", inherited=null } = {}) {
  const current=validateRoadAppearance(appearance);
  const root=element("div");
  root.className="atlas-road-customization";
  root.style.cssText="display:grid;gap:var(--atlas-gap-section);min-width:0;";
  const group=title=>{
    const section=element("fieldset");
    section.className="atlas-road-customization-section atlas-settings-rows";
    section.appendChild(element("legend",title));
    root.appendChild(section);
    return section;
  };
  const preview=previewFirst?group("Map preview"):null;
  let section=group(previewFirst?"Road line":"Road settings");
  const isRange=name=>name==="atlasRoadWidth"||name==="atlasRoadOpacity"||name==="atlasRoadLabelFontSize";
  const input=(label,name,type,value,options={})=>{
    const row=element("label");row.className="form-group";
    row.className+=" atlas-settings-appearance-field";
    row.appendChild(element("span",label));
    let field,setRange;
    if(type==="select"){
      field=createSettingsSelect(options.choices.map(choice=>
        [choice,choice.charAt(0).toUpperCase()+choice.slice(1)]),{selectedId:value,name});
    }else if(isRange(name)){
      const percent=name==="atlasRoadOpacity";
      const font=name==="atlasRoadLabelFontSize";
      const range=createSettingsNumberRange(percent?value*100:value,{
        min:font?8:percent?10:1,max:font?40:percent?100:16,step:font?1:percent?5:.5,
        numberStep:font?1:"any",label,unit:percent?"%":"px"
      });
      range.number.name=percent?"atlasRoadOpacityPercent":name;
      range.number.defaultValue=range.number.value;
      range.slider.dataset.atlasRoadRange=name;
      field=range.element;setRange=range.setValue;
    }else field=createSettingsInput(type,value,{
      name,min:options.min,max:options.max,step:options.step});
    field.style.maxWidth="none";
    row.appendChild(field);(options.container??section).appendChild(row);
    const key={atlasRoadWidth:"width",atlasRoadOpacity:"opacity",atlasRoadColor:"color",
      atlasRoadBorderEnabled:"borderEnabled",atlasRoadBorderColor:"borderColor",
      atlasRoadLabelFontSize:"labelFontSize",atlasRoadTextColor:"textColor",
      atlasRoadLabelBorderEnabled:"labelBorderEnabled",atlasRoadTextBorderColor:"textBorderColor"}[name];
    if(inherited&&key&&inherited[key]!==undefined){
      const resetValue=name==="atlasRoadOpacity"?inherited[key]*100:inherited[key];
      const inputControl=setRange?field.children[1]:field;
      const update=()=>{indicator.hidden=String(type==="checkbox"?inputControl.checked:inputControl.value)===String(resetValue);};
      const indicator=createSettingsOverrideIndicator(label,()=>{
        if(setRange)setRange(resetValue);
        else if(type==="checkbox")field.checked=resetValue;
        else field.value=resetValue;
        update();refreshRoadAppearancePreview(root);
        inputControl.dispatchEvent?.(new Event("change",{bubbles:true}));
      });
      indicator.dataset.atlasAppearanceOverride="";
      root.addEventListener("input",update);root.addEventListener("change",update);
      row.appendChild(indicator);update();
    }
    return row;
  };
  // Native select stays in serialized DialogV2 markup; toggle buttons drive it.
  const segmented=(label,name,value,list,items,container)=>{
    const row=input(label,name,"select",value,{choices:list,container});
    const select=row.children[1];
    const choices=createSettingsSegmentedChoice(select,items,{label,
      onChange:()=>refreshRoadAppearancePreview(root)});
    const field=element("div");
    field.className="atlas-settings-banner-choice";
    field.append(element("span",label),choices.element);
    if(typeof row.replaceWith==="function"){
      select.hidden=true;
      field.appendChild(select);
      row.replaceWith(field);
    }
    return field;
  };
  segmented("Line pattern","atlasRoadPattern",current.pattern,ROAD_LINE_PATTERNS,
    [["solid","Solid"],["dashed","Dashed"],["dotted","Dotted"]],section);
  const rangePair=createSettingsRows();
  rangePair.className+=" atlas-road-range-pair";section.appendChild(rangePair);
  input("Line width","atlasRoadWidth","number",current.width,{container:rangePair});
  input("Opacity","atlasRoadOpacity","number",current.opacity,{container:rangePair});
  const colorRow=createSettingsRows();
  colorRow.className+=" atlas-road-color-row";section.appendChild(colorRow);
  input("Road color","atlasRoadColor","color",current.color,{container:colorRow});
  const roadBorder=createSettingsControlPair();
  colorRow.appendChild(roadBorder);
  input("Road border","atlasRoadBorderEnabled","checkbox",current.borderEnabled,{container:roadBorder});
  input("Border color","atlasRoadBorderColor","color",current.borderColor,
    {container:roadBorder}).dataset.atlasRoadBorderColor="";
  section=group("Road name styling");
  section.classList.add("atlas-label-style");
  segmented("Banner display","atlasRoadLabels",current.labelVisibility,ROAD_LABEL_VISIBILITY,
    [["off","Off"],["hover","On hover"],["always","Always"]],section);
  const labelDetails=createSettingsRows();
  labelDetails.className+=" atlas-road-label-details";
  labelDetails.dataset.atlasRoadLabelDetails="";
  section.appendChild(labelDetails);
  input(settingsLabel("labelSize"),"atlasRoadLabelFontSize","number",current.labelFontSize??16,
    {container:labelDetails});
  input(settingsLabel("labelTextColor"),"atlasRoadTextColor","color",current.textColor,
    {container:labelDetails});
  const labelOutline=createSettingsControlPair();labelDetails.appendChild(labelOutline);
  input(settingsLabel("labelOutline"),"atlasRoadLabelBorderEnabled","checkbox",current.labelBorderEnabled!==false,
    {container:labelOutline});
  input(settingsLabel("outlineColor"),"atlasRoadTextBorderColor","color",
    current.textBorderColor??DEFAULT_ROAD_TEXT_BORDER_COLOR,{container:labelOutline});

  section=preview??group("Map preview");
  const svg=typeof document.createElementNS==="function"?
    document.createElementNS("http://www.w3.org/2000/svg","svg"):element("svg");
  svg.setAttribute?.("viewBox","0 0 300 100");
  svg.setAttribute?.("aria-label","Preview of the Road line appearance");
  svg.style.cssText="display:block;width:100%;height:80px;";
  const path=()=>typeof document.createElementNS==="function"?
    document.createElementNS("http://www.w3.org/2000/svg","path"):element("path");
  const outline=path(),line=path();
  for(const item of [outline,line]){
    item.setAttribute?.("d","M 12 76 Q 85 5 150 55 T 288 30");
    item.setAttribute?.("fill","none");
    item.setAttribute?.("stroke-linecap","round");
  }
  const label=typeof document.createElementNS==="function"?
    document.createElementNS("http://www.w3.org/2000/svg","text"):element("text");
  label.textContent=roadName;
  label.setAttribute?.("class","atlas-road-preview-name");
  label.setAttribute?.("x","150");
  label.setAttribute?.("y","37");
  label.setAttribute?.("text-anchor","middle");
  label.setAttribute?.("dominant-baseline","middle");
  label.setAttribute?.("aria-hidden","true");
  // Canvas places the label 18 screen pixels above the Road path at zoom 1.
  svg.append(outline,line,label);
  section.appendChild(svg);
  section.className+=" atlas-road-map-preview";
  root.addEventListener("input",()=>refreshRoadAppearancePreview(root));
  root.addEventListener("change",()=>refreshRoadAppearancePreview(root));
  refreshRoadAppearancePreview(root);
  return root;
}


/** Works with live DOM and DialogV2-cloned Road forms; never writes settings. */
export function refreshRoadAppearancePreview(root){
  const fields=new Map([...root.querySelectorAll("[name]")].map(field=>[field.name,field]));
  const value=name=>fields.get(name)?.value;
  // Label details apply only when the banner is shown; values stay in the form.
  const details=root.querySelector?.("[data-atlas-road-label-details]");
  if(details)details.hidden=value("atlasRoadLabels")==="off";
  const svg=root.querySelector("svg");
  if(!svg)return;
  const [outline,line,label]=svg.children;
  const width=Number(value("atlasRoadWidth"));
  const opacity=Number(value("atlasRoadOpacityPercent"))/100;
  if(!Number.isFinite(width)||width<=0||!Number.isFinite(opacity))return;
  const pattern=value("atlasRoadPattern");
  const dash=pattern==="dashed"?`${width*3} ${width*2}`:
    pattern==="dotted"?`${Math.max(1,width*.3)} ${Math.max(4,width*2)}`:"none";
  line.style.stroke=value("atlasRoadColor");
  line.style.strokeWidth=width+"px";
  line.style.strokeDasharray=dash;
  line.style.opacity=String(opacity);
  outline.style.stroke=value("atlasRoadBorderColor");
  outline.style.strokeWidth=(width+3)+"px";
  outline.style.opacity=fields.get("atlasRoadBorderEnabled")?.checked?String(opacity):"0";
  label.style.fill=value("atlasRoadTextColor");
  label.style.stroke=value("atlasRoadTextBorderColor")??DEFAULT_ROAD_TEXT_BORDER_COLOR;
  const size=Number(value("atlasRoadLabelFontSize"));
  if(Number.isInteger(size)&&size>=8&&size<=40)label.style.fontSize=size+"px";
  label.style.strokeWidth=fields.get("atlasRoadLabelBorderEnabled")?.checked===false?"0":"2px";
  root.dataset.atlasRoadPreviewMode=value("atlasRoadLabels");
  label.hidden=value("atlasRoadLabels")==="off";
  // The same summaries appear on the shared collapsed bars in every record window.
  for(const section of root.children??[]){
    const title=section.children?.[0]?.textContent;
    const count=Array.from(section.querySelectorAll?.("[data-atlas-appearance-override]")??[]).filter(item=>!item.hidden).length;
    if(title==="Road line"||title==="Road settings")
      setAppearanceSectionSummary(section,
        [pattern,Number(value("atlasRoadWidth"))+"px",
          Math.round(opacity*100)+"%",value("atlasRoadColor"),count+" changed"].join(" · "));
    else if(title==="Road name styling")
      setAppearanceSectionSummary(section,value("atlasRoadLabels")==="off"?"Off · Hidden":
        [value("atlasRoadLabels"),value("atlasRoadLabelFontSize")+"px",
          value("atlasRoadTextColor"),count+" changed"].join(" · "));
  }
}

export function roadAppearanceFromForm(values) {
  return validateRoadAppearance({
    color: String(values.atlasRoadColor ?? ""),
    borderColor: String(values.atlasRoadBorderColor ?? ""),
    borderEnabled: values.atlasRoadBorderEnabled === true || values.atlasRoadBorderEnabled === "true",
    textColor: String(values.atlasRoadTextColor ?? ""),
    ...(values.atlasRoadTextBorderColor===undefined?{}:{
      textBorderColor: String(values.atlasRoadTextBorderColor)
    }),
    ...(values.atlasRoadLabelFontSize===undefined?{}:{labelFontSize:parseBoundedRangeDraft(values.atlasRoadLabelFontSize,{min:8,max:40,step:1})}),
    ...(values.atlasRoadLabelBorderEnabled===undefined?{}:{labelBorderEnabled:values.atlasRoadLabelBorderEnabled===true||values.atlasRoadLabelBorderEnabled==="true"}),
    width: parseBoundedRangeDraft(values.atlasRoadWidth,{min:1,max:16,step:"any"}),
    opacity:values.atlasRoadOpacityPercent===undefined?
      Number(values.atlasRoadOpacity):
      parseBoundedRangeDraft(values.atlasRoadOpacityPercent,{min:10,max:100,step:"any"})/100,
    pattern: String(values.atlasRoadPattern ?? ""),
    labelVisibility: String(values.atlasRoadLabels ?? "")
  });
}

export class AtlasRoadAppearanceSettings extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes:["atlas-cartography"],
    id: "fvtt-atlas-road-appearance",
    window: { title: "Atlas — Road Appearance", resizable: true },
    position: { width: 560, height: 670 }
  };

  async _renderHTML() {
    const root = element("div");
    root.style.cssText = "padding:1rem;display:flex;flex-direction:column;"+
      "gap:.75rem;overflow:hidden;height:100%;box-sizing:border-box;";
    root.appendChild(element("p", "WORLD ROAD APPEARANCE — Land, Water and Air " +
      "share category defaults across Scenes. A named road takes the category of its assigned " +
      "travel surface preset (or Land when unassigned). These visuals do not alter native " +
      "Region colors, geometry or movement costs."));
    const catalog = readWorldRoadAppearance();
    const forms = new Map();
    const categoryTabs=createSettingsCategoryTabs({
      id:"atlas-road-appearance",modes:[["land","Land"],["water","Water"],["air","Air"]],
      active:this.activeCategory??"land",onChange:id=>{this.activeCategory=id;}
    });
    root.appendChild(categoryTabs.nav);
    const scroll=element("div");
    scroll.className="atlas-world-category-scroll";
    scroll.style.cssText="flex:1 1 auto;min-height:0;overflow:auto;";
    root.appendChild(scroll);
    for (const mode of ["land","water","air"]) {
      const fieldset = element("fieldset");
      const title = mode.charAt(0).toUpperCase() + mode.slice(1);
      const legend = element("legend", title + " Road Overlay");
      legend.style.fontWeight = "bold";
      fieldset.appendChild(legend);
      const form = roadAppearanceForm(catalog.profiles[mode]);
      form.dataset.atlasRoadAppearance = mode;
      form.style.padding = "0.5rem";
      fieldset.appendChild(form);
      scroll.appendChild(categoryTabs.addPanel(mode,fieldset));
      forms.set(mode, form);
    }
    const save = element("button", "Save Appearance Defaults");
    save.type = "button";
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        if (!game.user?.isGM) throw new Error("Only a GM may edit road appearance defaults.");
        const profiles={};
        for(const [mode,form] of forms){
          try{
            const values=settingsFormValues(form.querySelectorAll("[name]"));
            profiles[mode]=roadAppearanceFromForm(values);
          }catch(error){
            categoryTabs.activate(mode);
            form.querySelector?.(":invalid")?.focus?.();
            throw error;
          }
        }
        // Merge only the profiles actually edited in this window; a change to
        // the same mode still conflicts instead of replacing another GM's work.
        const latest=readWorldRoadAppearance();
        // These validated profiles contain only scalar fields. Compare values,
        // not JSON property insertion order (form objects use a different order).
        const equal=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&
          Object.keys(a).every(key=>a[key]===b[key]);
        const changed=ROAD_APPEARANCE_MODES.filter(mode=>
          !equal(profiles[mode],catalog.profiles[mode]));
        const conflicts=changed.filter(mode=>
          !equal(latest.profiles[mode],catalog.profiles[mode]));
        if(conflicts.length)
          throw Error("World Road appearance "+conflicts.join(", ")+" mode changed elsewhere. Reopen and review.");
        if(changed.length)
          await game.settings.set(MODULE_ID, ROAD_APPEARANCE_SETTING,
            validateWorldRoadAppearance({schemaVersion:2,profiles:{
              ...latest.profiles,...Object.fromEntries(changed.map(mode=>[mode,profiles[mode]]))
            }}));
        ui.notifications.info("Atlas world road appearance defaults saved.");
        this.close();
      } catch (error) {
        save.disabled = false;
        ui.notifications.error(error.message);
      }
    });
    const footer=element("div");
    footer.className="atlas-world-category-footer";
    footer.style.cssText="flex:0 0 auto;display:flex;justify-content:flex-end;"+
      "padding:.5rem 0;border-top:1px solid var(--color-border-light-tertiary,#666);";
    footer.appendChild(save);
    root.appendChild(footer);
    return root;
  }

  _replaceHTML(result, content) { content.replaceChildren(result); }
}

export function registerWorldRoadAppearance(onChange = () => {}) {
  game.settings.register(MODULE_ID, ROAD_CURVE_SETTING, {
    name: "Atlas — Global Road Curvature",
    hint: "Visual-only smoothing for existing and new Land, Air and Water roads in all Scenes. " +
      "Off keeps straight segments; Strong is the default. Changes do not alter nodes, " +
      "distances, native Regions, or movement costs. Two-point roads remain straight.",
    scope: "world", config: true, type: String,
    choices: Object.fromEntries(Object.keys(ROAD_CURVE_PRESETS).map(preset =>
      [preset, preset.charAt(0).toUpperCase() + preset.slice(1)])),
    default: DEFAULT_ROAD_CURVE_PRESET, onChange
  });
  game.settings.register(MODULE_ID, ROAD_APPEARANCE_SETTING, {
    name: "Atlas Road Overlay Appearance Profiles",
    hint: "Land / Air / Water World-shared line and road-name styles; separate from native Regions.",
    scope: "world", config: false, type: Object,
    default: structuredClone(DEFAULT_WORLD_ROAD_APPEARANCE), onChange
  });
  game.settings.registerMenu(MODULE_ID, "atlasRoadAppearanceMenu", {
    name: "Atlas — Road Appearance", label: "Configure Road Appearance",
    hint: "World Land, Water and Air Road line and label defaults. This does not edit native Region colors, Shapes or movement Behaviors.",
    icon: "fa-solid fa-palette", type: AtlasRoadAppearanceSettings, restricted: true
  });
}
