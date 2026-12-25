import {createAtlasRecordWindows} from "./atlas-record-window.js";
import {createRecordSaveStatus,createSettingsSaveButton} from "./settings-layout.js";
import {validateSettingsFields} from "./settings-input.js";
const roadWindows=createAtlasRecordWindows();
export const focusOpenRoadSettingsWindow=id=>roadWindows.focus(id);
/**
 * Modeless Road Settings form, using Atlas's ApplicationV2 window convention.
 * This owns presentation and form collection only; the existing Road workflow
 * in main.js retains authorization, stale-write validation and persistence.
 */
export function openRoadSettingsWindow({id,title,position,content,onRender,onSave,onSubmitted,canSave,creating=false}){
  if(typeof id!=="string"||!id)throw Error("Road Settings requires an editor identity.");
  const existing=focusOpenRoadSettingsWindow(id);
  if(existing)return existing.then(()=>null);
  const Base=foundry.applications.api.ApplicationV2;
  class RoadSettingsWindow extends Base {
    static DEFAULT_OPTIONS={
    classes:["atlas-cartography"],
      id:"fvtt-atlas-road-settings",
      window:{title:"Atlas — Road Settings",resizable:true,minimizable:true}
    };

    constructor(resolve){
      super({id:"fvtt-atlas-road-settings-"+id,
        window:{title,resizable:true,minimizable:true},position});
      this.resolveResult=resolve;
    }

    get form(){
      return this.element?.querySelector?.("form[data-atlas-road-form]")??null;
    }

    setCloseGuard(guard){
      if(typeof guard!=="function")throw Error("Invalid Road Settings close guard.");
      this.closeGuard=guard;
    }

    async close(options){
      if(this.closePending||this.savePending)return this;
      this.closePending=true;
      try{
        if(this.closeGuard&&!await this.closeGuard())return this;
        return await super.close(options);
      }finally{this.closePending=false;}
    }

    async _renderHTML(){
      const form=document.createElement("form");
      form.dataset.atlasRoadForm="";
      form.className="atlas-road-settings-form";
      const footer=document.createElement("footer");
      footer.className="form-footer";
      const save=createSettingsSaveButton("Save Road",{type:"submit"});
      save.dataset.atlasRoadSubmit="";
      this.status=createRecordSaveStatus(save);
      footer.append(this.status.element,save);
      form.append(content,footer);
      return form;
    }

    _replaceHTML(result,element){ element.replaceChildren(result); }

    _onRender(...args){
      if(this.element?.dataset)this.element.dataset.atlasMode=creating&&!this.submittedResult?"create":"edit";
      super._onRender?.(...args);
      const form=this.form;
      if(!form||form.dataset.atlasSubmissionWired)return;
      form.dataset.atlasSubmissionWired="true";
      form.addEventListener("submit",event=>{
        event.preventDefault();
        void this.submitDraft({close:!canSave});
      });
      onRender?.(null,this);
    }

    updateSaveStatus(dirty){
      this.status?.update(dirty,{savedUntil:this.savedUntil,disabled:this.savePending});
    }

    /** Collect the native form once; never close on failed persistence. */
    async submitDraft({close=true}={}){
      const form=this.form;
      if(this.savePending||(!canSave&&this.submittedResult)||(canSave&&!canSave())||!validateSettingsFields(form)||!form?.reportValidity())return false;
      this.savePending=true;
      form.inert=true;
      form.setAttribute("aria-busy","true");
      try{
        const result=new foundry.applications.ux.FormDataExtended(form).object;
        if(onSave&&await onSave(result)!==true)return false;
        onSubmitted?.();
        this.submittedResult=result;
        this.savedUntil=Date.now()+3000;
        this.status?.update(false,{savedUntil:this.savedUntil});
        if(this.element?.dataset)this.element.dataset.atlasMode="edit";
      }catch(error){
        if(canSave)this.status?.update(true,{error:error.message??String(error),disabled:!canSave()});
        else ui.notifications.error(error.message??String(error));
        return false;
      }finally{
        this.savePending=false;
        form.inert=false;
        form.setAttribute("aria-busy","false");
      }
      if(close)await this.close();
      return true;
    }

    _onClose(...args){
      roadWindows.forget(id,this);
      this.resolveResult?.(this.submittedResult??null);
      this.resolveResult=null;
      return super._onClose?.(...args);
    }
  }

  return new Promise((resolve,reject)=>{
    const app=new RoadSettingsWindow(resolve);
    roadWindows.track(id,app,()=>app.render(true)).catch(error=>{
      console.error("[fvtt-atlas-navigation] Road Settings render failed",error);
      reject(error);
    });
  });
}
