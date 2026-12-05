import {captureRoadTypeMigration,applyRoadTypeMigration,
  roadTypeMigrationBackupPayload} from "./road-type-migration.js";
import {planRoadTypeMigration} from "./road-type-migration-model.js";
import {defaultTravelPresets} from "./travel-preset-model.js";
import {createSettingsSelect,sortAtlasByLabel} from "./settings-select.js";
const node=(tag,text=null)=>{
  const item=document.createElement(tag);if(text!==null)item.textContent=text;return item;
};
const group=(label,body)=>{
  const container=node("section");container.className="atlas-migration-section";
  container.append(node("h3",label),body);return container;
};
export class AtlasRoadTypeMigrationWindow extends foundry.applications.api.ApplicationV2{
  static DEFAULT_OPTIONS={
    classes:["atlas-cartography"],id:"atlas-road-types-migration",
    window:{title:"Migrate old Road types — Phase A",resizable:true},
    position:{width:850,height:660}
  };
  constructor(options={}){
    super(options);
    this.overrides={};this.backupDownloaded=false;this.backupOptOut=false;
    this.lastResult=null;this.isApplying=false;
  }
  async _renderHTML(){
    if(!globalThis.game?.user?.isGM)throw Error("Only a GM may open Road type migration.");
    const current=captureRoadTypeMigration();
    const plan=planRoadTypeMigration({...current,overrides:this.overrides});
    this.plan=plan;
    const root=node("div");root.className="atlas-road-type-migration atlas-record-editor";
    root.appendChild(node("h3","Migration preview — nothing has been changed"));
    root.appendChild(node("p","Review counts and cost changes first. Native Region shapes, colour, Levels "+
      "and Behaviors, Journey history and Token movement are never rewritten. "+
      "Apply affects Atlas-owned World, Scene Road and Region association IDs only."));
    const scroller=node("div");scroller.className="atlas-migration-scroll";
    const table=node("table");table.className="atlas-migration-preview";
    const head=node("thead"),headRow=node("tr");
    for(const title of ["Old type","New type","Roads","Regions","Other","Movement-cost differences"]){
      const cell=node("th",title);cell.scope="col";headRow.appendChild(cell);
    }
    head.appendChild(headRow);table.appendChild(head);
    const body=node("tbody");
    for(const row of plan.rows){
      const tr=node("tr");
      const changes=row.costChanges.length?row.costChanges.map(cost=>
        cost.action+": ×"+cost.from+" → ×"+cost.to).join("; "):"No change";
      for(const value of [row.oldName,row.newName??"Keep original",
        row.roads,row.regions,row.other,changes])
        tr.appendChild(node("td",String(value)));
      body.appendChild(tr);
    }
    table.appendChild(body);scroller.appendChild(table);
    if(!plan.rows.length)scroller.appendChild(node("p","No legacy Road types need migration."));
    root.appendChild(group("Reference mapping and movement-cost preview",scroller));
    const unknown=node("div");unknown.className="atlas-migration-custom-list";
    const customized=sortAtlasByLabel(plan.unmapped,p=>p.name);
    if(customized.length){
      unknown.appendChild(node("p","Custom and unknown IDs are kept by default. You may map "+
        "a custom type to a new type in its same category; its original definition is preserved."));
      for(const item of customized){
        const row=node("label");row.className="atlas-settings-captioned-control";
        row.appendChild(node("span",item.name+" ("+item.id+")"));
        const choices=[["","Keep original"],...sortAtlasByLabel(
          defaultTravelPresets().presets.filter(p=>p.mode===item.mode),p=>p.name)
          .map(p=>[p.id,p.name])];
        const select=createSettingsSelect(choices,{
          selectedId:this.overrides[item.id]??"",alphabetize:false});
        select.addEventListener("change",()=>{
          if(select.value)this.overrides[item.id]=select.value;
          else delete this.overrides[item.id];
          this.backupDownloaded=false;this.backupOptOut=false;
          this.render();
        });
        row.appendChild(select);unknown.appendChild(row);
      }
      root.appendChild(group("Optional custom type mapping",unknown));
    }
    const skipped=node("div");skipped.className="atlas-migration-skipped";
    const warnings=plan.skipped.length?plan.skipped:
      ["All readable Scenes included. No unreadable Scene counts were assumed."];
    for(const item of warnings)skipped.appendChild(node("p",item));
    if(plan.skipped.length)skipped.prepend(node("p",
      "Skipped Scenes block Apply until all Scenes can be inspected. Overlapping old/new IDs must not be changed while references are unknown."));
    root.appendChild(group("Scene coverage",skipped));
    const backupRow=node("div");backupRow.className="atlas-migration-backup";
    const download=node("button","Download backup JSON");download.type="button";
    download.addEventListener("click",()=>{
      try{
        foundry.utils.saveDataToFile(roadTypeMigrationBackupPayload(plan),
          "application/json","atlas-road-types-before-migration-"+new Date()
            .toISOString().slice(0,10)+".json");
        this.backupDownloaded=true;this.backupOptOut=false;
        optOut.checked=false;enableApply();
        ui.notifications.info("Atlas Road type backup download requested.");
      }catch(error){ui.notifications.error(error.message??String(error));}
    });
    const optLabel=node("label");optLabel.className="atlas-settings-checkbox-field";
    const optOut=node("input");optOut.type="checkbox";optOut.checked=this.backupOptOut;
    optLabel.append(optOut,node("span","I do not need a backup (not recommended)"));
    optOut.addEventListener("change",()=>{
      this.backupOptOut=optOut.checked;if(optOut.checked)this.backupDownloaded=false;
      enableApply();
    });
    backupRow.append(download,optLabel);
    root.appendChild(group("Backup before any changes",backupRow));
    const results=node("div");results.className="atlas-migration-results";
    results.setAttribute("role","status");results.setAttribute("aria-live","polite");
    if(this.lastResult){
      const outcome=this.lastResult;
      results.appendChild(node("p",outcome.failed?"Migration halted: "+outcome.failed:
        "Migration applied; this is an automated result, not real-data PO acceptance."));
      results.appendChild(node("p","Road references: "+outcome.sceneRoads+
        " · Region associations: "+outcome.regionAssociations+
        " · old types removed: "+outcome.oldTypesRemoved));
      if(outcome.remainingLegacyIds?.length)results.appendChild(node("p",
        "Legacy IDs retained: "+outcome.remainingLegacyIds.join(", ")));
      if(outcome.partial)results.appendChild(node("p",
        "Some writes may have completed. Preserve the downloaded backup; diagnose before retrying."));
    }
    root.appendChild(results);
    const footer=node("div");footer.className="atlas-migration-footer";
    const apply=node("button","Apply migration");apply.type="button";
    const close=node("button","Close");close.type="button";
    const enableApply=()=>{
      apply.disabled=this.isApplying||plan.skipped.length>0||
        (!this.backupDownloaded&&!this.backupOptOut)||
        (plan.rows.length===0&&Object.keys(this.overrides).length===0);
    };
    enableApply();
    apply.addEventListener("click",async()=>{
      if(apply.disabled||this.isApplying)return;
      this.isApplying=true;enableApply();
      try{
        const confirmed=await foundry.applications.api.DialogV2.confirm({
          classes:["atlas-cartography"],modal:true,rejectClose:false,
          window:{title:"Apply World Road type migration?"},
          content:"<p>This writes the World Road Type catalogue and Atlas-owned Road/Region "+
            "association IDs in accessible Scenes. Native Region geometry, native "+
            "colours, Levels, Behaviors and past Journeys remain untouched.</p>",
          yes:{label:"Apply migration",default:false},
          no:{label:"Cancel",default:true}
        });
        if(!confirmed)return;
        const report=await applyRoadTypeMigration(plan,{
          backupAcknowledged:this.backupDownloaded||this.backupOptOut});
        this.lastResult=report;
        this.isApplying=false;
        ui.notifications.info("Atlas Road type migration applied to accessible data. Verify real World data before Phase B.");
        this.render();
      }catch(error){
        this.lastResult=error.report??{failed:error.message,partial:false,
          sceneRoads:0,regionAssociations:0,oldTypesRemoved:0};
        this.isApplying=false;
        ui.notifications.error(error.message??String(error));
        this.render();
      }finally{this.isApplying=false;enableApply();}
    });
    close.addEventListener("click",()=>this.close());
    footer.append(apply,close);
    root.appendChild(footer);
    return root;
  }
  _replaceHTML(result,content){content.replaceChildren(result);}
}
