/** Reopen a modeless record without rendering over its current draft or tab. */
export async function focusAtlasRecordWindow(app){
  if(app.minimized)await app.maximize();
  app.bringToFront?.();
  // Foundry raises the z-index but does not promise DOM keyboard focus.
  // Keep the current control when focus is already inside this window;
  // otherwise focus the frame without scrolling or rebuilding its draft.
  const frame=app.element;
  if(frame?.focus&&!frame.contains?.(frame.ownerDocument?.activeElement)){
    if(!frame.hasAttribute?.("tabindex"))frame.tabIndex=-1;
    frame.focus({preventScroll:true});
  }
  return app;
}

/** Claim a key before the first render completes, including simultaneous opens. */
export function createAtlasRecordWindows(){
  const entries=new Map();
  return {
    get(key){return entries.get(key)?.app??null;},
    focus(key){
      const entry=entries.get(key);
      return entry?entry.ready.then(()=>entries.get(key)===entry?focusAtlasRecordWindow(entry.app):entry.app):null;
    },
    track(key,app,render){
      const entry={app,ready:null};
      entries.set(key,entry);
      entry.ready=Promise.resolve().then(render).then(()=>app).catch(error=>{
        if(entries.get(key)===entry)entries.delete(key);
        throw error;
      });
      return entry.ready;
    },
    forget(key,app){
      if(entries.get(key)?.app===app)entries.delete(key);
    }
  };
}


/** Native Settings menus construct their own ApplicationV2 instances.
 * Let their first render reuse the registered record, while a deliberate
 * internal refresh of that same instance still uses Foundry's render. */
export function renderAtlasRecordWindow(windows,key,app,render){
  const existing=windows.get(key);
  if(existing===app)return render();
  if(existing)return windows.focus(key);
  return windows.track(key,app,render);
}
