const defaults={
  "icon": "Icon",
  "off": "Off",
  "inheritIcon": "Inherit from Map Marker",
  "fontIcon": "Font Awesome Free icon",
  "foundryImage": "Custom Foundry image",
  "defaultDot": "Default dot",
  "iconSize": "Icon size (px)",
  "bannerDisplay": "Banner display",
  "hover": "On hover",
  "always": "Always",
  "border": "Border",
  "borderColor": "Border color",
  "borderPattern": "Border pattern",
  "solid": "Solid",
  "dashed": "Dashed",
  "dotted": "Dotted",
  "opacity": "Opacity",
  "regionColor": "Region color",
  "includeBanner": "Include in banner",
  "noTerritory": "None / No Territory",
  "territoryType": "Territory Type",
  "parentTerritory": "Parent Territory",
  "area": "Area ({unit}²)",
  "labelTextColor": "Label text color",
  "labelOutline": "Label outline",
  "outlineColor": "Outline color",
  "labelSize": "Label size",
  "chooseIcon": "Choose icon",
  "imageFile": "Image file",
  "markerName": "Marker name",
  "territory": "Territory",
  "gm": "GM",
  "player": "Player",
  "near": "Near",
  "far": "Far",
  "invalidHex": "Enter a hex color such as #aabbcc.",
  "required": "Enter a value.",
  "invalidRange": "Enter a number within the indicated range."
};
export function settingsLabel(key,data={}){
  const id="FVTTATLAS.UIReview."+key;
  const i18n=globalThis.game?.i18n;
  const result=Object.keys(data).length?i18n?.format?.(id,data):i18n?.localize?.(id);
  return result&&result!==id?result:String(defaults[key]).replace(/\{(\w+)\}/g,(_,name)=>data[name]??"");
}
export function areaUnitLabel(scene){
  const unit=String(scene?.grid?.units??"").trim()||"units";
  return settingsLabel("area",{unit});
}
