/** Faithful input-dialog callback dispatch for existing form-response fixtures. */
export const nativeDialogInput=fixture=>async config=>{
  const response=await fixture(config);
  if(response==null||!config.ok?.callback)return response;
  const ux=globalThis.foundry.applications.ux??={};
  const previous=ux.FormDataExtended;
  ux.FormDataExtended=class {constructor(form){this.object=form.response;}};
  try{
    const button=config.buttons?.find(item=>item.action===response.__atlasSaveScope)??config.ok;
    return await button.callback(null,{form:{response}},null);
  }finally{ux.FormDataExtended=previous;}
};
