// Native dialog adapter tested with the real browser DOM. No image capture.
export async function confirmationLayoutMetrics(){
 const {confirmAtlas,waitAtlasConfirmation,inputAtlasConfirmation}=await import("../../scripts/settings-confirmation-content.js");
 const api=foundry.applications.api.DialogV2,saved={...api};
 const metrics={};
 const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255)
   .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
   .reduce((total,v,i)=>total+v*[.2126,.7152,.0722][i],0);
 const simulate=(kind,options,buttons,expected)=>{
   const frame=document.createElement("div");frame.className=["application","dialog",...options.classes].join(" ");
   frame.style.cssText="width:450px;position:fixed;top:12px;left:12px";
   const content=document.createElement("div");content.className="window-content";
   const copy=document.createElement("div");copy.className="dialog-content";copy.textContent="Review these changes.";
   const footer=document.createElement("footer");footer.className="form-footer";
   for(const item of buttons){
     const button=document.createElement("button");button.dataset.action=item.action;
     button.textContent=item.label;footer.append(button);
   }
   content.append(copy,footer);frame.append(content);document.body.append(frame);
   try{
     options.render(new Event("render"),{element:frame});
     const order=[...footer.children].map(b=>b.dataset.action);
     if(order.join()!==expected.join())throw Error(kind+" incorrect confirmation order: "+order);
     const button=footer.lastElementChild,style=getComputedStyle(button),box=button.getBoundingClientRect();
     const contrast=(luminance(style.backgroundColor)+.05)/(luminance(style.color)+.05);
     if(!button.classList.contains("atlas-editor-primary")||contrast<7)
       throw Error(kind+" primary not styled or contrast too low: "+contrast+" "+style.backgroundColor);
     if(!copy.classList.contains("atlas-confirmation-content"))throw Error("Missing shared copy format");
     metrics[kind]={order,width:box.width,height:box.height,radius:style.borderRadius,
       font:style.font,padding:style.padding,background:style.backgroundColor,ink:style.color,contrast};
     return kind==="dirty"?"continue":false;
   }finally{frame.remove();}
 };
 try{
   api.confirm=async options=>simulate(options.window.title,options,
     [{action:"yes",label:"Confirm"},{action:"no",label:"Cancel"}],["no","yes"]);
   await confirmAtlas({window:{title:"gold"},content:"Confirm?"});
   await confirmAtlas({window:{title:"red"},content:"Delete?",danger:true});
   api.wait=async options=>simulate("dirty",options,options.buttons,["discard","continue","save"]);
   await waitAtlasConfirmation({buttons:[{action:"save",label:"Save"},{action:"discard",label:"Discard"},
     {action:"continue",label:"Keep editing"}]},{primary:"save"});
   api.input=async options=>simulate("delete-input",options,
     [{action:"ok",label:"Confirm"},{action:"cancel",label:"Cancel"}],["cancel","ok"]);
   await inputAtlasConfirmation({danger:true});
   for(const key of ["width","height","radius","font","padding"])
     if(metrics.red[key]!==metrics.gold[key])throw Error("Gold/red mismatch: "+key);
   if(metrics.red.contrast<metrics.gold.contrast)throw Error("Red does not match gold contrast");
   globalThis.measuredAtlasConfirmationLayout=metrics;
 }finally{Object.assign(api,saved);}
}
