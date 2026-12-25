// Actual Atlas renderers mounted in a Foundry-shaped frame; browser layout,
// not screenshots. The licensed Foundry runtime is not part of CI.
export async function navigationSizingMetrics(){
  const {AtlasNavigationController}=await import("../../scripts/navigation-controller.js");
  const {GuidedTravelDayTracker}=await import("../../scripts/navigation-travel-day.js");
  const prev=globalThis.game;
  globalThis.game={user:{isGM:true},system:{id:"test"},settings:{get:()=>undefined}};
  const scene={id:"scene",name:"Paedor",grid:{size:100,units:"km",distance:1},
    getFlag:()=>null,regions:new Map(),tokens:new Map(),canUserModify:()=>true};
  const atlas={revision:7,roads:[{id:"road",name:"North Road"}],
    checkpoints:[{id:"gate",name:"North Gate",nodeId:"b",roadId:"road"}],
    nodes:[{id:"a",x:0,y:0},{id:"b",x:1000,y:0}],
    segments:[{id:"segment",roadId:"road",from:"a",to:"b",via:[]}]};
  const view={scene,ready:true};
  const nav=new AtlasNavigationController({canvasProvider:()=>view,atlasProvider:()=>atlas,
    partyTokenProvider:()=>null});
  nav.scene=scene;
  const dimensions=AtlasNavigationController.DEFAULT_OPTIONS.position;
  const frame=document.createElement("section");
  frame.className=["application",...AtlasNavigationController.DEFAULT_OPTIONS.classes].join(" ");
  frame.id=AtlasNavigationController.DEFAULT_OPTIONS.id;
  frame.style.cssText="position:fixed;top:50px;left:70px;display:flex;flex-direction:column;box-sizing:border-box;width:"+dimensions.width+"px;";
  const header=document.createElement("header");header.className="window-header";
  header.style.cssText="height:32px;flex:none";header.textContent="Atlas — Navigation";
  const content=document.createElement("div");content.className="window-content";
  content.style.cssText="display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden";
  frame.append(header,content);document.body.append(frame);
  const metrics={};
  const setHeight=height=>{frame.style.height=height==="auto"?"auto":height+"px";};
  try{
    const measure=async(name)=>{
      const root=await nav._renderHTML();
      content.replaceChildren(root);
      setHeight(480);
      const body=root.querySelector('[role="tabpanel"]:not([hidden])')??root.children[1];
      const footer=root.querySelector(".atlas-navigation-footer");
      const box=frame.getBoundingClientRect(),foot=footer.getBoundingClientRect();
      const bodyBox=body.getBoundingClientRect();
      const initial={width:box.width,height:box.height,body:bodyBox.height,
        bodyContent:body.scrollHeight,footerVisible:foot.bottom<=box.bottom+.5};
      // Unconstrained natural height, exactly the same content.
      const oldMax=frame.style.maxHeight;
      frame.style.maxHeight="none";setHeight("auto");
      const natural=frame.getBoundingClientRect().height;
      frame.style.maxHeight=oldMax;setHeight(dimensions.height);
      const fresh=frame.getBoundingClientRect(),freshFooter=footer.getBoundingClientRect();
      const freshBody=body.getBoundingClientRect(),freshBodyContent=body.scrollHeight;
      if(dimensions.height!=="auto"||fresh.height>innerHeight-96+.5||
          freshFooter.bottom>fresh.bottom+.5||freshBody.height<0||
          Math.abs(fresh.height-Math.min(natural,innerHeight-96))>2||
          (natural>fresh.height+2&&freshBodyContent<=freshBody.height))
        throw Error("Navigation intrinsic height or footer mismatch: "+name+" "+JSON.stringify({natural,height:fresh.height,footer:freshFooter.bottom,frame:fresh.bottom}));
      setHeight(600);
      const replacement=await nav._renderHTML();content.replaceChildren(replacement);
      if(Math.abs(frame.getBoundingClientRect().height-600)>.5)
        throw Error("Navigation rerender changed a manually sized frame");
      metrics[name]={before:initial,natural,after:{width:fresh.width,height:fresh.height,
        body:freshBody.height,bodyContent:freshBodyContent,footerVisible:true},manual:600};
    };
    await measure("empty");
    nav.start={x:0,y:0};nav.end={x:1000,y:0};
    nav.result={status:"ok",start:nav.start,end:nav.end,distance:10,cost:10,
      terrainAware:false,legs:[{kind:"road",roadId:"road",segmentId:"segment",
        points:[nav.start,nav.end],distance:10,cost:10}]};
    await measure("route");
    const rules={dailyHours:8,overnightHours:8,longRestHours:8,shortRestHours:1,forcedMarch:"custom"};
    nav.travelSession={phase:"moving",schedule:new GuidedTravelDayTracker({travelHours:2,rules}),
      completedDistance:0,totalDistance:10};
    await measure("moving");
    nav.travelSession.phase="rest-choice";
    await measure("rest-choice");
    nav.travelSession=null;
    nav.pendingTransfer={checkpoint:{id:"gate",name:"North Gate"}};
    await measure("checkpoint");
    nav.pendingTransfer=null;nav.completedRoute=true;
    nav.completedRecord={status:"completed",title:"North Road journey",legs:Array.from({length:5},()=>({
      sceneName:"Paedor",distance:10,units:"km",completedMovingHours:2,events:[],travelMethod:{name:"Walking"}}))};
    await measure("completed-five-legs");
    // Other modeless Atlas windows: measure actual rendered first view,
    // including their existing scroll host rather than guessing from defaults.
    async function audit(label,app,oldHeight=app.constructor.DEFAULT_OPTIONS.position.height){
      const options=app.constructor.DEFAULT_OPTIONS;
      frame.className=["application",...(options.classes??[])].join(" ");
      frame.id=options.id??"";
      frame.style.width=options.position.width+"px";
      const root=await app._renderHTML();
      content.replaceChildren(root);setHeight(oldHeight);
      const scrolls=[root,...root.querySelectorAll("*")].filter(node=>
        ["auto","scroll"].includes(getComputedStyle(node).overflowY)&&node.clientHeight>0);
      const overflow=scrolls.reduce((max,node)=>Math.max(max,node.scrollHeight-node.clientHeight),0);
      const initial=frame.getBoundingClientRect().height;
      frame.style.maxHeight="none";setHeight("auto");
      const natural=frame.getBoundingClientRect().height;
      frame.style.maxHeight="";setHeight(options.position.height);
      metrics[label]={default:initial,natural,scrollOverflow:overflow,
        after:frame.getBoundingClientRect().height};
    }
    const {createNavigationMapPickPrompt}=await import("../../scripts/navigation-map-pick-prompt.js");
    await audit("map-pick",createNavigationMapPickPrompt({onCancel(){}}),150);
    const {AtlasLayersWindow}=await import("../../scripts/atlas-layers.js");
    const {DEFAULT_ATLAS_LAYERS}=await import("../../scripts/atlas-layer-preferences.js");
    await audit("layers",new AtlasLayersWindow({read:()=>DEFAULT_ATLAS_LAYERS,playerPreview:false}));
    const {AtlasCheckpointPresetSettings}=await import("../../scripts/checkpoint-preset-settings.js");
    await audit("marker-presets",new AtlasCheckpointPresetSettings());
    const {AtlasTerritoryPresetSettings}=await import("../../scripts/territory-preset-settings.js");
    await audit("territory-presets",new AtlasTerritoryPresetSettings());
    const {AtlasTravelPresetSettings}=await import("../../scripts/travel-preset-settings.js");
    await audit("road-types",new AtlasTravelPresetSettings());
    const {AtlasRoadAppearanceSettings}=await import("../../scripts/road-appearance-settings.js");
    await audit("road-appearance",new AtlasRoadAppearanceSettings());
    globalThis.game=prev;
    const {AtlasTransportationSettings}=await import("../../scripts/navigation-transport-settings.js");
    await audit("transportation-presets",new AtlasTransportationSettings());
    const {AtlasGroupTransportationSettings}=await import("../../scripts/navigation-group-transport-settings.js");
    const group=prev.actors.contents.find(actor=>actor.type==="group");
    await audit("party-transportation",new AtlasGroupTransportationSettings(group.id));
    globalThis.measuredAtlasNavigationWindows=metrics;
    return metrics;
  }finally{frame.remove();globalThis.game=prev;}
}
