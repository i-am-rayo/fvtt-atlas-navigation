// Measure the actual Terrain form and a shared numeric range, not a mockup.
export async function terrainValidationMetrics(){
  const {openAtlasRegionGenerator}=await import("../../scripts/scene-config.js");
  const {createSettingsNumberRange}=await import("../../scripts/settings-number-range.js");
  const savedGame=globalThis.game;
  const base=foundry.applications.api.ApplicationV2.prototype,previousRender=base.render;
  base.render=function(){return this;};
  globalThis.game={...savedGame,i18n:{localize:key=>key,lang:"en"},users:[]};
  const atlas={schemaVersion:5,coordinateSpace:"image",revision:1,enabled:true,calibration:null,
    roads:[{id:"r",name:"North Road",travelPresetId:null}],
    nodes:[{id:"a",x:0,y:0},{id:"b",x:100,y:0}],
    segments:[{id:"s",roadId:"r",from:"a",to:"b",via:[],bidirectional:true}],
    checkpoints:[{id:"m",name:"North Gate",roadId:"r",nodeId:"a",elevationMeters:null}]};
  const scene={id:"h36-validation",grid:{type:1,size:100,distance:1,units:"km"},
    regions:new Map(),getFlag:(_scope,key)=>key==="atlas"?atlas:null};
  const frame=document.createElement("div");frame.className="application atlas-cartography";
  frame.style.cssText="position:fixed;left:10px;top:10px;width:630px";
  const content=document.createElement("div");content.className="window-content";
  frame.append(content);document.body.append(frame);
  try{
    const app=openAtlasRegionGenerator(scene,"r",{draft:()=>null},()=>{});
    const root=await app._renderHTML();content.append(root);
    const select=root.querySelector(".atlas-road-type-selection select");
    const field=select.parentElement;
    const message=field.querySelector(".atlas-inline-validation");
    const errors=[...root.querySelectorAll(".atlas-inline-validation")].filter(e=>!e.hidden&&
      /Choose a Road type/.test(e.textContent));
    app.element=root;
    app._showPreviewError(message.textContent);
    if(errors.length!==1||!root.querySelector("[data-atlas-generator-preview-error]").hidden||
       !root.querySelector("[data-atlas-terrain-preview]").disabled)
      throw Error("Terrain Road type validation duplicated or did not block Save");
    const check=(field,control,message)=>{
      const f=field.getBoundingClientRect(),c=control.getBoundingClientRect(),m=message.getBoundingClientRect();
      if(Math.abs(f.width-m.width)>2||m.top<c.bottom-.5||m.height<=0)
        throw Error("Inline validation is not a full-width next row: "+JSON.stringify({field:f.width,control:c.width,message:m.width,top:m.top,end:c.bottom}));
      return {fieldWidth:f.width,controlWidth:c.width,controlHeight:c.height,
        messageWidth:m.width,messageHeight:m.height,gap:m.top-c.bottom};
    };
    const measurements={roadType:check(field,select,message),matchingMessages:errors.length};
    const range=createSettingsNumberRange(2,{min:1,max:5});
    content.replaceChildren(range.element);
    range.number.value="99";
    range.number.dispatchEvent(new Event("input",{bubbles:true}));
    measurements.numeric=check(range.element,range.number,range.element.querySelector(".atlas-inline-validation"));
    globalThis.measuredAtlasTerrainValidation=measurements;
    return measurements;
  }finally{frame.remove();globalThis.game=savedGame;base.render=previousRender;}
}
