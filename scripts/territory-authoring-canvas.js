import {confirmAtlas} from "./settings-confirmation-content.js";
import {closeSettingsDraft} from "./settings-close-guard.js";
/** Modeless GM canvas authoring surface. Only Save commits a RegionDocument;
 * pointer input, keyboard Undo, brush strokes and previews are transient. */
import {compareAtlasLabels} from "./settings-select.js";
import {paintGridCells,MAX_TERRITORY_NODES} from "./territory-authoring-model.js";
import {smoothClosedBoundary} from "./region-boundary-model.js";
import {acquireAtlasCanvasEditorFocus} from "./atlas-canvas-editor-focus.js";
import {acquireAtlasTerritoryEditorFog} from "./atlas-territory-editor-fog.js";
import {createSettingsNumberRange} from "./settings-number-range.js";

const el=(tag,label)=>{const result=document.createElement(tag);
  if(label!==undefined)result.textContent=label;return result;};
const copy=v=>structuredClone(v);
function edgeDistance(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
  const t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)):0;
  return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
}

/** Foundry v14 canvas instances may expose either the modern Graphics shape
 * builder or the legacy lineStyle/draw* surface (as elsewhere in Atlas).
 * Keep preview compatibility entirely in Canvas: native Shapes are untouched. */
function drawOutline(graphics,points,zoom=1){
  if(typeof graphics.moveTo!=="function"||typeof graphics.lineTo!=="function")
    throw Error("Foundry Canvas cannot draw Territory boundary lines.");
  const modern=typeof graphics.stroke==="function";
  if(!modern&&typeof graphics.lineStyle!=="function")
    throw Error("Foundry Canvas does not support Territory outline styling.");
  // The editor lives in the interface group above Atlas's PrimaryCanvas fog.
  // A dark halo and light core remain legible over revealed *and* masked tiles.
  for(const [width,color] of [[8,0x121826],[3.5,0xffe3a2]]){
    const pixelWidth=Math.min(40,width/Math.max(0.2,zoom));
    if(!modern)graphics.lineStyle(pixelWidth,color,1);
    graphics.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++)graphics.lineTo(points[i].x,points[i].y);
    if(points.length>=3)graphics.lineTo(points[0].x,points[0].y);
    if(modern)graphics.stroke({width:pixelWidth,color,alpha:1});
  }
}

function drawControlNode(graphics,point,selected,zoom=1){
  const color=selected?0xffc347:0x75f0f4;
  const radius=Math.min(40,(selected?11:9)/Math.max(0.2,zoom));
  const halo=Math.min(48,(selected?15:13)/Math.max(0.2,zoom));
  if(typeof graphics.circle==="function"&&typeof graphics.fill==="function"){
    graphics.circle(point.x,point.y,halo).fill({color:0x121826,alpha:1});
    graphics.circle(point.x,point.y,radius).fill({color,alpha:1});
  }else if(typeof graphics.beginFill==="function"&&
      typeof graphics.drawCircle==="function"&&typeof graphics.endFill==="function"){
    graphics.beginFill(0x121826,1);
    graphics.drawCircle(point.x,point.y,halo);
    graphics.endFill();
    graphics.beginFill(color,1);
    graphics.drawCircle(point.x,point.y,radius);
    graphics.endFill();
  }else throw Error("Foundry Canvas cannot draw Territory control nodes.");
}

function drawGridSpace(graphics,points){
  if(typeof graphics.poly==="function"&&typeof graphics.fill==="function"){
    graphics.poly(points).fill({color:0x43bca2,alpha:0.4});
  }else if(typeof graphics.beginFill==="function"&&
      typeof graphics.drawPolygon==="function"&&typeof graphics.endFill==="function"){
    graphics.beginFill(0x43bca2,0.4);
    graphics.drawPolygon(points);
    graphics.endFill();
  }else throw Error("Foundry Canvas cannot draw Territory grid cells.");
}

/** Gold ghost cells are suggested native shared-frontier candidates, not
 * authoritative ownership or a write. The GM must paint to stage them. */
function drawSeamHint(graphics,points,zoom){
  const width=1.7/Math.max(.2,zoom),color=0xffc35a;
  if(typeof graphics.poly==="function"&&typeof graphics.fill==="function"&&
      typeof graphics.stroke==="function"){
    graphics.poly(points).fill({color,alpha:.12});
    graphics.poly(points).stroke({width,color,alpha:.85,join:"round"});
  }else if(typeof graphics.lineStyle==="function"&&
      typeof graphics.beginFill==="function"&&typeof graphics.drawPolygon==="function"&&
      typeof graphics.moveTo==="function"&&typeof graphics.lineTo==="function"){
    graphics.beginFill(color,.12);graphics.drawPolygon(points);graphics.endFill();
    graphics.lineStyle(width,color,.85);
    graphics.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)graphics.lineTo(points[i],points[i+1]);
    graphics.lineTo(points[0],points[1]);
  }else throw Error("Foundry Canvas cannot draw a shared-boundary hint.");
}

/** Transient brush footprint; the preview cannot modify draft/native cells. */
function drawBrushFootprint(graphics,points,erase,zoom){
  const color=erase?0xff7992:0x8df8e6;
  const width=2.8/Math.max(.2,zoom);
  if(typeof graphics.poly==="function"&&typeof graphics.fill==="function"&&
      typeof graphics.stroke==="function"){
    graphics.poly(points).fill({color,alpha:.16});
    graphics.poly(points).stroke({width:width+2.5/Math.max(.2,zoom),
      color:0x101321,alpha:1,join:"round"});
    graphics.poly(points).stroke({width,color,alpha:1,join:"round"});
  }else if(typeof graphics.lineStyle==="function"&&
      typeof graphics.beginFill==="function"&&typeof graphics.drawPolygon==="function"&&
      typeof graphics.moveTo==="function"&&typeof graphics.lineTo==="function"){
    graphics.beginFill(color,.16);graphics.drawPolygon(points);graphics.endFill();
    for(const [weight,strokeColor] of [[width+2.5/Math.max(.2,zoom),0x101321],
      [width,color]]){
      graphics.lineStyle(weight,strokeColor,1);
      graphics.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)graphics.lineTo(points[i],points[i+1]);
      graphics.lineTo(points[0],points[1]);
    }
  }else throw Error("Foundry Canvas cannot draw Territory brush footprints.");
}

/** Read-only, native-grid ownership report for the existing Preview & Save
 * confirmation. It never authorizes a write: the Save adapter must recompute
 * the full geometry/permission/stale preflight after the GM confirms. */
export function territoryGridReviewLines(review){
  if(!review)return [];
  if(Array.isArray(review.lines))return review.lines;
  const lines=[
    `Native cells: ${review.originalCells} → ${review.proposedCells} `+
      `(+${review.addedCells}, −${review.removedCells}).`,
    `Proposed additions: ${review.unclaimedAddedCells} unclaimed; `+
      `${review.peerOwnedAddedCells} claimed by same-tier peers; `+
      `${review.contestedAddedCells} claimed by multiple peers.`
  ];
  if(review.peers?.length)lines.push("Cell owners affected: "+review.peers
    .map(peer=>`${peer.name} (${peer.cells})`).join("; ")+".");
  if(review.peers?.length)lines.push("Proposed native ownership transfer: "+review.peers
    .map(peer=>`${peer.name} → ${review.targetName??"target Territory"} (${peer.cells} cells)`)
    .join("; ")+". Source removal requires the separate transfer confirmation.");
  if(review.seamInspectionAvailable){
    lines.push(`Existing shared border: ${review.sharedBorderEdges} native grid `+
      `neighbor edge${review.sharedBorderEdges===1?"":"s"}.`);
    if(review.adjacentPeers?.length)lines.push("Adjacent Territories: "+
      review.adjacentPeers.map(peer=>`${peer.name} (${peer.touchingEdges} edges)`)
        .join("; ")+".");
    if(review.existingOverlapCells)lines.push(`Warning: ${review.existingOverlapCells} `+
      "previously owned cells also overlap same-tier peers. Review native ownership.");
  }else lines.push("Shared-border adjacency unavailable or too large to inspect; " +
    "the native Save preflight remains mandatory.");
  if(review.contestedAddedCells)lines.push("Conflict: several peer Territories own " +
    "the same proposed cells. Saving is blocked until ownership is resolved.");
  lines.push("Preview is read-only. Confirming will recheck native Region ownership, " +
    "permissions, geometry and recovery state before any write.");
  return lines;
}

export class TerritoryAuthoringCanvas{
  constructor({manualFog=null}={}){this.manualFog=manualFog;}
  session=null;
  async begin(scene,draft,onSave,
    {onStage=null,afterStage=null,batchContext=null,reviewDraft=null,seamGuide=null,outlineToGrid=null,prepareDraft=null,importBoundary=null}={}){
    if(this.session)throw Error("Finish or cancel the existing Territory draft first.");
    const view=globalThis.canvas;
    if(!globalThis.game?.user?.isGM||!view?.ready||view.scene?.id!==scene?.id||
        !view.interface?.addChild||!globalThis.PIXI?.Graphics)
      throw Error("Open this Scene as GM to author its Territory.");
    const surface=view.app?.canvas??view.app?.view;
    if(!surface||typeof view.canvasCoordinatesFromClient!=="function")
      throw Error("Native canvas pointer coordinates are unavailable.");
    const layer=new PIXI.Graphics();layer.eventMode="none";
    view.interface.addChild(layer);
    const panel=el("section");panel.className="atlas-territory-authoring";
    panel.style.cssText="position:fixed;top:90px;left:24px;z-index:10000;"+
      "width:360px;max-width:calc(100vw - 48px);max-height:calc(100vh - 110px);"+
      "overflow-y:auto;box-sizing:border-box;padding:1rem;background:#111019;color:#f4e8d7;"+
      "border:1px solid #caad83;border-radius:8px;box-shadow:0 8px 24px #0009";
    panel.setAttribute("role","region");
    panel.setAttribute("aria-label","Atlas Territory boundary editor");
    const editorTitle=batchContext?`Atlas · Paint ${batchContext.name}`:
      "Atlas · "+(outlineToGrid?"Select Territory Cells":draft.kind==="grid"?"Paint Territory":"Edit Territory Nodes");
    const head=el("h3",editorTitle);
    head.tabIndex=0;
    head.setAttribute("aria-label",editorTitle+
      ". Drag or use arrow keys to move this editor.");
    head.style.cssText="margin:0 0 .35rem;cursor:move;user-select:none;touch-action:none;";
    const purpose=el("p",outlineToGrid?
      "Paint cells (Shift to erase), or draw an outline to add cells with more than 50% coverage.":draft.kind==="grid"?
      (!batchContext&&seamGuide?.available&&seamGuide.peers?.length?
        "Paint cells to add them. Hold Shift to erase. To work along a shared border, "+
          "choose a neighboring Territory below.":
        "Paint cells to add them. Hold Shift to erase. Review before saving."):
      "Edit boundary nodes on the map. Changes remain drafts until Preview & Save.");
    purpose.style.cssText="margin:.2rem 0 .4rem;line-height:1.35;";
    const info=el("p");
    const batchNote=batchContext?el("p",`Batch destination ${batchContext.index} of `+
      `${batchContext.total}: ${batchContext.name}. Paint cells INTO this destination. `+
      "Atlas will remove them from their current owner only after the final batch " +
      "approval. Do not separately erase the source. Switching destinations " +
      "keeps the current draft locally; Stage proceeds to the next unfinished " +
      "destination or opens the final review when all are staged. " +
      "Only final approval updates native Regions."):null;
    if(batchNote)batchNote.style.cssText="color:#bce9e3;white-space:pre-line;";
    const actions=el("div");actions.style.cssText="display:flex;flex-wrap:wrap;gap:0.4rem";
    const addButton=(label,handler)=>{const b=el("button",label);b.type="button";
      b.addEventListener("click",handler);actions.appendChild(b);return b;};
    const shortcuts=el("aside");shortcuts.className="atlas-territory-shortcuts";
    shortcuts.setAttribute("aria-label","Territory editor shortcuts");
    shortcuts.style.cssText="border-top:1px solid #6b5e61;padding-top:.6rem;"+
      "margin:.5rem 0;font-size:.82rem;line-height:1.35;";
    const shortcutsTitle=el("strong","Shortcuts");
    shortcutsTitle.style.cssText="display:block;margin-bottom:.35rem;";
    shortcuts.appendChild(shortcutsTitle);
    const renderShortcuts=kind=>{
      const legacyBindings=kind==="grid"?[
        ["Click / drag","Paint cells"],
        ["Shift + click / drag","Erase cells"],
        ["Scroll","Zoom map (Foundry default)"],
        ["Shift + scroll","Brush size"],
        ["Cmd / Ctrl + Z","Undo last edit"],
        ["Esc","Close and return to Atlas Workspace"],
        ["Arrow keys on title","Move the editor without painting"]
      ]:[
        ["Left click","Add / select node"],
        ["Drag","Move selected node"],
        ["Right click","Remove last node"],
        ["Cmd / Ctrl + Z","Undo last node edit"],
        ["Esc","Close and return to Atlas Workspace"],
        ["Arrow keys on title","Move the editor without editing nodes"]
      ];
      const brush=kind==="grid";
      const bindings=!outlineToGrid?legacyBindings:brush?[
        ["Click / drag","Paint cells"],
        ["Shift + click / drag","Erase cells"],
        ["Shift + scroll","Brush size"]
      ]:[
        ["Left click","Add / select outline node"],
        ["Drag","Move selected node"],
        ["Right click","Remove last node"]
      ];
      if(outlineToGrid)bindings.push(
        ["Scroll","Zoom map (Foundry default)"],
        ["Cmd / Ctrl + Z","Undo last edit"],
        ["Cmd / Ctrl + Shift + Z","Redo last edit"],
        ["Esc","Close and return to Atlas Workspace"],
        ["Arrow keys on title","Move the editor"]
      );
      while(shortcuts.children.length>1)shortcuts.children[1].remove();
      for(const [hotkey,description] of bindings){
        const row=el("div");row.style.cssText="display:flex;gap:.65rem;justify-content:space-between;"+
          "align-items:baseline;padding:.1rem 0;";
        const keyLabel=el("kbd",hotkey);keyLabel.style.cssText="color:#f6d99e;white-space:nowrap;";
        row.append(keyLabel,el("span",description));shortcuts.appendChild(row);
      }
    };
    renderShortcuts(draft.kind);
    const session={sceneId:scene.id,view,surface,layer,panel,info,draft:copy(draft),
      history:[],redo:[],radius:0,strokeErase:false,hoverErase:false,
      pointerSnapshot:null,dragNode:-1,selectedNode:-1,painting:false,saving:false,
      hoverAnchor:null,hoverOffsets:[],raf:null,end:null,close:null,onSave,
      selectedSeam:null,seamCellKeys:null,dockDrag:null,dockLeft:24,dockTop:90};
    const progress=el("div");
    progress.setAttribute("role","status");progress.setAttribute("aria-live","polite");
    progress.className="atlas-territory-transfer-progress";
    const progressLabel=el("p","Preparing transfer…");
    const progressBar=el("progress");progressBar.max=4;progressBar.value=0;
    progressBar.style.cssText="display:block;width:100%;height:1.2rem;accent-color:#68c8bb;";
    progress.append(progressLabel,progressBar);
    const priorDisplays=new Map();
    const reportProgress=({step,total,message})=>{
      // Hide ALL paint controls, including brush radius and smoothing, while
      // keeping a full-size, legible progress surface. Restore on any failure.
      if(!priorDisplays.size){
        for(const child of panel.children){
          if(child===head||child===progress)continue;
          priorDisplays.set(child,child.style.display);
          child.style.display="none";
        }
        panel.style.minWidth="370px";panel.style.minHeight="190px";
        head.textContent="Atlas · Transferring Territory";
      }
      progress.style.display="block";
      progressBar.max=total;progressBar.value=step;
      progressLabel.textContent=message;
    };
    const restoreProgress=()=>{
      for(const [child,display] of priorDisplays)child.style.display=display;
      priorDisplays.clear();
      progress.style.display="none";
      panel.style.minWidth="";panel.style.minHeight="";
      head.textContent=editorTitle;
    };
    const syncHistory=()=>{
      if(undo)undo.disabled=!session.history.length;
      if(redo)redo.disabled=!session.redo.length;
    };
    const remember=prior=>{
      session.history.push(prior);
      if(session.history.length>40)session.history.shift();
      session.redo.length=0;
      syncHistory();
    };
    const restoreDraft=(from,to)=>{
      if(session.saving||session.painting||session.dragNode>=0||!from.length)return;
      to.push(session.draft);
      session.draft=from.pop();
      session.selectedNode=-1;session.hoverAnchor=null;session.hoverOffsets=[];
      session.syncSelectionTool?.();
      if(session.smoothingSelect)session.smoothingSelect.value=String(session.draft.smoothing??0);
      syncHistory();this.#draw(session);
    };
    const undoDraft=()=>restoreDraft(session.history,session.redo);
    const redoDraft=()=>restoreDraft(session.redo,session.history);
    const historyButton=(label,icon,handler)=>{
      const button=addButton("",handler);
      button.title=label;button.setAttribute("aria-label",label);
      button.style.width="2rem";
      const glyph=el("i");glyph.className="fa-solid "+icon;
      glyph.setAttribute("aria-hidden","true");button.appendChild(glyph);
      return button;
    };
    const undo=outlineToGrid?historyButton("Undo","fa-rotate-left",undoDraft):null;
    const redo=outlineToGrid?historyButton("Redo","fa-rotate-right",redoDraft):null;
    syncHistory();
    if(outlineToGrid)actions.style.cssText+=";border-top:1px solid #6b5e61;padding-top:.6rem";
    if(draft.kind==="grid"){
      const radiusLabel=el("label"," Brush radius ");
      const radiusValue=el("output","1 cell");
      let radiusPair;
      const setRadius=value=>{
        // Wheel/keyboard brush shortcuts retain bounded legacy behavior.
        session.radius=Math.max(0,Math.min(4,Math.round(Number(value)||0)));
        radiusPair?.setValue(session.radius);
        radiusValue.textContent=session.radius===0?"1 cell":
          `${session.radius} ring${session.radius===1?"":"s"}`;
        if(session.hoverAnchor)session.hoverOffsets=brushOffsets(session.hoverAnchor)
          .filter(o=>within(view.grid.getCenterPoint(o))&&
            (!session.seamCellKeys||session.seamCellKeys.has(`${o.i},${o.j}`)));
        this.#scheduleDraw(session);
      };
      radiusPair=createSettingsNumberRange(0,{min:0,max:4,step:1,
        label:"Territory paint brush radius in grid rings",width:"3.5rem",
        onInput:setRadius});
      session.setRadius=setRadius;
      radiusLabel.appendChild(radiusPair.element);
      radiusLabel.appendChild(radiusValue);
      panel.appendChild(radiusLabel);
      if(outlineToGrid){
        const tools=el("div"),brush=el("button","Brush"),outline=el("button","Outline");
        const toggle=el("div");
        toggle.setAttribute("role","group");toggle.setAttribute("aria-label","Territory selection tool");
        toggle.style.cssText="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.3rem;";
        tools.style.cssText="display:grid;gap:.35rem;margin-bottom:.35rem;";
        brush.type=outline.type="button";toggle.append(brush,outline);tools.appendChild(toggle);
        panel.insertBefore(tools,radiusLabel);
        session.syncSelectionTool=()=>{
          const drawing=session.draft.kind==="polygon";
          radiusLabel.hidden=drawing;
          renderShortcuts(session.draft.kind);
          brush.setAttribute("aria-pressed",String(!drawing));
          outline.setAttribute("aria-pressed",String(drawing));
          const active="background:#203833;border-color:#68c8bb;";
          brush.style.cssText=drawing?"":active;
          outline.style.cssText=drawing?active:"";
        };
        const choose=kind=>{
          if(session.saving||session.painting||session.dragNode>=0||session.draft.kind===kind)return;
          try{
            const current=session.draft;
            const next=kind==="grid"&&current.points.length?outlineToGrid(copy(current)):
              {...current,kind,points:[],smoothing:0};
            remember(copy(current));session.draft=next;
            session.selectedNode=-1;session.hoverAnchor=null;session.hoverOffsets=[];
            session.syncSelectionTool();this.#draw(session);
          }catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));}
        };
        brush.addEventListener("click",()=>choose("grid"));
        outline.addEventListener("click",()=>choose("polygon"));
        if(importBoundary){
          const walls=el("button","Import selected Blank Walls");
          walls.type="button";tools.appendChild(walls);
          walls.addEventListener("click",()=>{
            if(session.saving||session.painting||session.dragNode>=0)return;
            try{
              const current=session.draft;
              const grid=outlineToGrid(copy(current));
              const imported=importBoundary();
              const next=outlineToGrid({...grid,kind:"polygon",smoothing:0,points:imported.nodes,
                wallIds:[...new Set([...(grid.wallIds??[]),...imported.wallIds])]});
              remember(copy(current));session.draft=next;
              session.selectedNode=-1;session.hoverAnchor=null;session.hoverOffsets=[];
              session.syncSelectionTool();this.#draw(session);
            }catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));}
          });
        }
        session.syncSelectionTool();
      }
      if(!batchContext&&seamGuide?.available&&seamGuide.peers?.length){
        const picker=el("label"," Shared boundary ");
        picker.style.cssText="display:block;margin:.65rem 0;";
        const select=el("select");select.setAttribute("aria-label",
          "Select a neighboring Territory for seam-only painting");
        const regular=el("option","Free paint — all cells");
        regular.value="";select.appendChild(regular);
        for(const peer of [...seamGuide.peers].sort((a,b)=>
          compareAtlasLabels(a.name,b.name)||compareAtlasLabels(a.id,b.id))){
          const option=el("option",`${peer.name} — ${peer.offsets.length} edge cells`+
            (peer.tooLarge?" (use smaller free-paint strokes)":""));
          option.value=peer.id;option.disabled=!!peer.tooLarge;
          select.appendChild(option);
        }
        select.addEventListener("change",()=>{
          session.selectedSeam=seamGuide.peers.find(peer=>peer.id===select.value&&
            !peer.tooLarge)??null;
          session.seamCellKeys=session.selectedSeam?
            new Set(session.selectedSeam.offsets.map(cell=>`${cell.i},${cell.j}`)):null;
          session.hoverAnchor=null;session.hoverOffsets=[];
          this.#scheduleDraw(session);
        });
        picker.appendChild(select);panel.appendChild(picker);
        const guidance=el("p","Shared-boundary selection limits painting to eligible " +
          "edge cells. Preview & Save still checks native ownership and permissions.");
        guidance.style.cssText="font-size:.82rem;color:#e3d1b8;margin:.4rem 0;";
        panel.appendChild(guidance);
      }
      if(!batchContext&&seamGuide){
        const warnings=[];
        if(!seamGuide.available)warnings.push(seamGuide.reason);
        else{
          if(!seamGuide.peers?.length)warnings.push("No editable directly adjacent peer cells.");
          if(seamGuide.conflictedCells)warnings.push(`${seamGuide.conflictedCells} `+
            "multiply owned frontier cells excluded.");
          if(seamGuide.protectedCells)warnings.push(`${seamGuide.protectedCells} `+
            "protected frontier cells excluded.");
        }
        if(warnings.length){
          const note=el("p",`Shared boundary assistance: ${warnings.join(" ")}`);
          note.style.cssText="font-size:.82rem;color:#f4c998;";
          panel.appendChild(note);
        }
      }
    }else{
      const smoothingLabel=el("label"," Smoothing ");
      const smoothingSelect=el("select");
      session.smoothingSelect=smoothingSelect;
      for(const [value,title] of [[0,"Off (exact nodes)"],[1,"Gentle"],[2,"Moderate"]]){
        const option=el("option",title);option.value=String(value);
        option.selected=value===(draft.smoothing??0);smoothingSelect.appendChild(option);
      }
      smoothingSelect.addEventListener("change",()=>{
        remember(copy(session.draft));
        session.draft.smoothing=Number(smoothingSelect.value);this.#draw(session);
      });
      smoothingLabel.appendChild(smoothingSelect);panel.appendChild(smoothingLabel);
      addButton("Delete selected node",()=>{
        if(session.selectedNode<0||session.draft.points.length<=3)return;
        remember(copy(session.draft));
        session.draft.points.splice(session.selectedNode,1);
        session.selectedNode=-1;this.#draw(session);
      });
    }
    if(draft.kind==="grid"&&typeof onStage==="function"){
      const stage=async({advance=false,targetId=null,review=false}={})=>{
        if(session.saving)return;
        session.saving=true;
        let releaseFocus=null;
        try{
          await onStage(copy(session.draft));
          if(this.#live(session)){
            // Keep the Workspace minimized between consecutive Paint editors
            // and while reviewing a batch. Release after the next editor opens
            // or after the GM exits/finishes; do not change saved window state.
            releaseFocus=acquireAtlasCanvasEditorFocus();
            await session.close(true);
            await afterStage?.({advance,targetId,review});
          }
        }catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));}
        finally{await releaseFocus?.();session.saving=false;}
      };
      addButton("Stage",()=>stage(batchContext?.nextName?
        {advance:true}:{review:true}));
      if(Array.isArray(batchContext?.targets)&&batchContext.targets.length>1){
        const picker=el("label","Switch batch destination");
        picker.style.cssText="display:block;margin:.65rem 0 .35rem";
        const select=el("select");
        select.setAttribute("aria-label","Switch to selected batch Territory");
        const prompt=el("option","Choose another Territory…");
        prompt.value="";select.appendChild(prompt);
        const otherTargets=batchContext.targets.filter(target=>target.id!==batchContext.regionId)
          .sort((a,b)=>compareAtlasLabels(a.name,b.name)||compareAtlasLabels(a.id,b.id));
        for(const target of otherTargets){
          const option=el("option",`${target.name} — ${target.staged?"Staged":"Not staged"}`);
          option.value=target.id;select.appendChild(option);
        }
        select.value="";
        picker.appendChild(select);panel.appendChild(picker);
        select.addEventListener("change",()=>{
          if(select.value)stage({targetId:select.value});
        });
      }
    }
    const snapshot=state=>JSON.stringify({...state,
      ...(Array.isArray(state.offsets)?{offsets:[...state.offsets].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))}:{})});
    const baseline=snapshot(session.draft);
    let saveBoundary=null;
    const requestClose=()=>session.saving?false:closeSettingsDraft(session,{
      title:"Territory boundary",isDirty:()=>snapshot(session.draft)!==baseline,
      canSave:()=>!session.saving&&typeof saveBoundary==="function"&&
        (session.draft.kind==="grid"?session.draft.offsets.length>0:session.draft.points.length>=3),
      save:()=>saveBoundary()
    },()=>session.close(false));
    addButton("Cancel",requestClose);
    if(!batchContext){
      saveBoundary=async()=>{
      if(save.disabled)return false;save.disabled=true;
      // Freeze the transient paint draft while its nonmodal map-side review is open.
      session.saving=true;
      try{
        const text=draft.kind==="grid"?
          `Save ${session.draft.offsets.length} native grid cells?`:
          `Save ${session.draft.points.length} editable boundary nodes?`;
        let candidate=copy(session.draft);
        if(prepareDraft){
          candidate=await prepareDraft(candidate);
          if(!candidate||!this.#live(session))return;
        }
        const review=typeof reviewDraft==="function"?
          await reviewDraft(copy(candidate)):null;
        if(!this.#live(session))return;
        if(review?.outlineOffsets){session.outlinePreview=review.outlineOffsets;this.#draw(session);}
        const content=review?document.createElement("div"):null;
        if(content){
          for(const line of [review.outlineOffsets?`Save ${review.outlineOffsets.length} native grid cells?`:text,...territoryGridReviewLines(review)]){
            const paragraph=el("p",line);content.appendChild(paragraph);
          }
        }
        const accepted=await confirmAtlas({classes:["atlas-cartography"],window:{title:"Save Territory boundary"},
          position:{left:Math.max(24,(globalThis.window?.innerWidth??1200)-490),
            top:90,width:450},
          content:content??`<p>${text}</p><p>Atlas will verify parent containment, peer overlaps, `+
            `permissions and native geometry before changing a Region. Cancel does not write.</p>`,
          yes:{label:"Save Native Region"},rejectClose:false,modal:false});
        if(!accepted)return;
        if(review?.blocked)throw Error(review.reason??"Resolve native Territory conflicts before saving.");
        if(review?.contestedAddedCells)
          throw Error("Resolve multiply owned native grid cells before saving this Territory.");
        if(!this.#live(session))return;
        if(globalThis.canvas?.scene?.id!==scene.id)
          throw Error("The active Scene changed; reopen the Territory editor.");
        if(review&&typeof reviewDraft==="function"){
          const fresh=await reviewDraft(copy(candidate));
          if(JSON.stringify(fresh)!==JSON.stringify(review))
            throw Error("Native Territory ownership changed during review. Preview again; no changes saved.");
        }
        const saved=await onSave(copy(candidate),reportProgress);
        if(saved!==false){session.close(true);return true;}
        return false;
      }catch(error){globalThis.ui?.notifications?.error?.(error.message??String(error));}
      finally{
          const hadOutline=Boolean(session.outlinePreview);
          session.outlinePreview=null;
          session.saving=false;save.disabled=false;restoreProgress();
          if(hadOutline&&this.#live(session))this.#scheduleDraw(session);
        }
      };
      const save=addButton("Preview & Save",saveBoundary);
      if(outlineToGrid)save.style.marginInlineStart="auto";
    }
    progress.style.display="none";
    panel.prepend(head,purpose,info);
    panel.append(shortcuts);
    if(batchNote)panel.appendChild(batchNote);
    panel.append(actions,progress);
    document.body.appendChild(panel);
    // Reuse this transient canvas session instead of introducing a second
    // ApplicationV2 lifecycle around native pointer/Stage/Save ownership.
    const positionDock=(left,top)=>{
      const width=globalThis.window?.innerWidth??1280;
      const height=globalThis.window?.innerHeight??900;
      const rect=panel.getBoundingClientRect?.();
      const dockWidth=rect?.width??panel.offsetWidth??360;
      const dockHeight=rect?.height??panel.offsetHeight??240;
      session.dockLeft=Math.round(Math.max(8,Math.min(left,
        Math.max(8,width-Math.min(dockWidth,width-16)-8))));
      session.dockTop=Math.round(Math.max(8,Math.min(top,
        Math.max(8,height-Math.min(dockHeight,height-16)-8))));
      panel.style.left=`${session.dockLeft}px`;
      panel.style.top=`${session.dockTop}px`;
    };
    const startDockDrag=event=>{
      if(!this.#live(session)||session.saving||session.painting||
          session.dragNode>=0||event.button!==0||
          !Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
      session.dockDrag={pointerId:event.pointerId,x:event.clientX,y:event.clientY,
        left:session.dockLeft,top:session.dockTop};
      event.preventDefault?.();event.stopImmediatePropagation?.();
    };
    const onResize=()=>positionDock(session.dockLeft,session.dockTop);
    head.addEventListener("pointerdown",startDockDrag);
    globalThis.window?.addEventListener?.("resize",onResize);
    const point=event=>view.canvasCoordinatesFromClient({x:event.clientX,y:event.clientY});
    const within=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&
      p.x>=view.dimensions.sceneX&&
      p.x<=view.dimensions.sceneX+view.dimensions.sceneWidth&&
      p.y>=view.dimensions.sceneY&&
      p.y<=view.dimensions.sceneY+view.dimensions.sceneHeight;
    const brushOffsets=center=>{
      const grid=view.grid,results=[center],seen=new Set([`${center.i},${center.j}`]);
      let fringe=[center];
      for(let i=0;i<session.radius;i++){
        const next=[];
        for(const cell of fringe)for(const candidate of grid.getAdjacentOffsets(cell)){
          const k=`${candidate.i},${candidate.j}`;
          if(seen.has(k))continue;seen.add(k);results.push(candidate);next.push(candidate);
        }
        fringe=next;
      }
      return results;
    };
    const previewBrush=(p,erase=false)=>{
      const offset=view.grid.getOffset(p);
      if(!Number.isSafeInteger(offset?.i)||!Number.isSafeInteger(offset?.j))return;
      if(session.hoverAnchor?.i===offset.i&&session.hoverAnchor?.j===offset.j&&
          session.hoverErase===erase)return;
      session.hoverAnchor=offset;
      session.hoverErase=erase;
      session.hoverOffsets=brushOffsets(offset)
        .filter(o=>within(view.grid.getCenterPoint(o))&&
          (!session.seamCellKeys||session.seamCellKeys.has(`${o.i},${o.j}`)));
      this.#scheduleDraw(session);
    };
    const clearPreview=()=>{
      if(!session.hoverAnchor)return;
      session.hoverAnchor=null;session.hoverOffsets=[];this.#scheduleDraw(session);
    };
    const applyBrush=(p,erase)=>{
      const offset=view.grid.getOffset(p);
      if(!Number.isSafeInteger(offset?.i)||!Number.isSafeInteger(offset?.j))return;
      const inside=brushOffsets(offset).filter(o=>within(view.grid.getCenterPoint(o))&&
        (!session.seamCellKeys||session.seamCellKeys.has(`${o.i},${o.j}`)));
      if(!inside.length)return;
      session.draft.offsets=paintGridCells(session.draft.offsets,
        inside,erase);this.#scheduleDraw(session);
    };
    const down=event=>{
      if(!this.#live(session)||session.saving||
          (event.button!==0&&!(session.draft.kind==="polygon"&&event.button===2)))return;
      const p=point(event);if(!within(p))return;
      event.preventDefault();event.stopImmediatePropagation();
      if(event.button===2){
        if(session.draft.points.length){remember(copy(session.draft));session.draft.points.pop();
          session.selectedNode=-1;this.#draw(session);}
        return;
      }
      session.pointerSnapshot=copy(session.draft);
      if(session.draft.kind==="grid"){
        session.strokeErase=!!event.shiftKey;
        previewBrush(p,session.strokeErase);session.painting=true;
        applyBrush(p,session.strokeErase);return;
      }
      const zoom=Math.max(0.1,view.stage?.scale?.x??1);
      const near=session.draft.points.findIndex(q=>Math.hypot(p.x-q.x,p.y-q.y)<12/zoom);
      if(near>=0){session.dragNode=near;session.selectedNode=near;}
      else if(session.draft.points.length<MAX_TERRITORY_NODES){
        const id=globalThis.crypto?.randomUUID?.().replaceAll("-","")??
          `p${Date.now()}_${session.draft.points.length}`;
        const nodes=session.draft.points;
        const closest=nodes.length>=2?nodes.map((q,i)=>edgeDistance(p,q,
          nodes[(i+1)%nodes.length])):[];
        const edge=closest.indexOf(Math.min(...closest));
        const insertion=edge>=0&&closest[edge]<14/zoom?edge+1:nodes.length;
        nodes.splice(insertion,0,{id,x:p.x,y:p.y});
        session.selectedNode=insertion;
      }
      this.#scheduleDraw(session);
    };
    let lastCell="";
    const move=event=>{
      if(!this.#live(session))return;
      if(session.dockDrag){
        const drag=session.dockDrag;
        if(drag.pointerId!==undefined&&event.pointerId!==drag.pointerId)return;
        if(Number.isFinite(event.clientX)&&Number.isFinite(event.clientY))
          positionDock(drag.left+event.clientX-drag.x,
            drag.top+event.clientY-drag.y);
        event.preventDefault?.();event.stopImmediatePropagation?.();
        return;
      }
      const onSurface=event.target===surface||surface.contains?.(event.target);
      const p=point(event);
      if(!within(p)||(!onSurface&&!session.painting&&session.dragNode<0)){
        if(session.draft.kind==="grid")clearPreview();return;
      }
      if(session.draft.kind==="grid")previewBrush(p,
        session.painting?session.strokeErase:!!event.shiftKey);
      if(session.draft.kind==="grid"&&session.painting){
        const offset=view.grid.getOffset(p),k=`${offset.i},${offset.j}`;
        if(k!==lastCell){event.preventDefault();event.stopImmediatePropagation();
          lastCell=k;applyBrush(p,session.strokeErase);}return;
      }
      if(session.dragNode>=0){event.preventDefault();event.stopImmediatePropagation();
        session.draft.points[session.dragNode].x=p.x;
        session.draft.points[session.dragNode].y=p.y;this.#scheduleDraw(session);}
    };
    const up=event=>{
      if(session.dockDrag){
        if(session.dockDrag.pointerId===undefined||
            session.dockDrag.pointerId===event?.pointerId)session.dockDrag=null;
        return;
      }
      if(session.pointerSnapshot&&JSON.stringify(session.pointerSnapshot)!==JSON.stringify(session.draft))
        remember(session.pointerSnapshot);
      session.pointerSnapshot=null;session.dragNode=-1;
      session.painting=false;lastCell="";
    };
    const leave=()=>{if(session.draft.kind==="grid"&&!session.painting)clearPreview();};
    const contextmenu=event=>{if(session.draft.kind==="polygon"&&this.#live(session)){
      event.preventDefault();event.stopImmediatePropagation();}};
    const wheel=event=>{
      // Only Shift+wheel changes the brush. Leave ordinary wheel/trackpad
      // scrolling to Foundry's own map zoom handler; some browsers translate
      // Shift+vertical-wheel into a horizontal delta instead.
      if(!this.#live(session)||session.saving||session.draft.kind!=="grid"||
          !event.shiftKey||event.altKey||event.ctrlKey||event.metaKey)return;
      const delta=Number.isFinite(event.deltaY)&&event.deltaY!==0?
        event.deltaY:event.deltaX;
      if(!Number.isFinite(delta)||delta===0)return;
      event.preventDefault();event.stopImmediatePropagation();
      session.setRadius(session.radius+(delta<0?1:-1));
    };
    const key=event=>{
      if(!this.#live(session)||session.saving||session._settingsClosePending)return;
      if(event.target===head&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"]
          .includes(event.key)){
        const step=event.shiftKey?20:10;
        event.preventDefault?.();event.stopImmediatePropagation?.();
        positionDock(session.dockLeft+(event.key==="ArrowRight"?step:
          event.key==="ArrowLeft"?-step:0),
        session.dockTop+(event.key==="ArrowDown"?step:
          event.key==="ArrowUp"?-step:0));
        return;
      }
      const shortcut=String(event.key).toLowerCase();
      if((event.metaKey||event.ctrlKey)&&!event.altKey&&
          (shortcut==="z"||outlineToGrid&&shortcut==="y")){
        const tag=String(event.target?.tagName??"").toLowerCase();
        if(tag==="input"||tag==="textarea"||event.target?.isContentEditable)return;
        if(session.painting||session.dragNode>=0)return;
        if(!outlineToGrid&&event.shiftKey)return;
        event.preventDefault();event.stopImmediatePropagation();
        if(event.shiftKey||shortcut==="y")redoDraft();else undoDraft();
        return;
      }
      if(event.key==="Escape"){
        // Foundry also listens for Escape to close ApplicationV2 windows.
        // Consume it so the minimized Atlas Workspace can be maximized.
        event.preventDefault();event.stopImmediatePropagation();
        void requestClose();return;
      }
      if(event.key==="Shift"&&session.draft.kind==="grid"&&
          !session.painting&&session.hoverAnchor){
        session.hoverErase=true;this.#scheduleDraw(session);}
    };
    const keyup=event=>{
      if(event.key==="Shift"&&this.#live(session)&&!session.painting&&
          session.draft.kind==="grid"&&session.hoverAnchor){
        session.hoverErase=false;this.#scheduleDraw(session);}
    };
    const cancelDock=()=>{session.dockDrag=null;};
    session.close=success=>{
      if(this.session!==session)return;
      surface.removeEventListener("pointerdown",down,true);
      surface.removeEventListener("contextmenu",contextmenu,true);
      surface.removeEventListener("wheel",wheel,true);
      surface.removeEventListener("pointerleave",leave,true);
      document.removeEventListener("pointermove",move,true);
      document.removeEventListener("pointerup",up,true);
      document.removeEventListener("pointercancel",cancelDock,true);
      document.removeEventListener("keydown",key,true);
      document.removeEventListener("keyup",keyup,true);
      head.removeEventListener("pointerdown",startDockDrag);
      globalThis.window?.removeEventListener?.("resize",onResize);
      session.dockDrag=null;
      if(session.raf!==null)globalThis.cancelAnimationFrame?.(session.raf);
      panel.remove();layer.parent?.removeChild?.(layer);layer.destroy?.();
      session.restoreFog?.();
      const restoration=session.restoreWindows?.();
      this.session=null;session.end?.(success);
      return restoration;
    };
    surface.addEventListener("pointerdown",down,true);
    surface.addEventListener("contextmenu",contextmenu,true);
    surface.addEventListener("wheel",wheel,{capture:true,passive:false});
    surface.addEventListener("pointerleave",leave,true);
    document.addEventListener("pointermove",move,true);
    document.addEventListener("pointerup",up,true);
    document.addEventListener("pointercancel",cancelDock,true);
    document.addEventListener("keydown",key,true);
    document.addEventListener("keyup",keyup,true);
    this.session=session;
    session.restoreWindows=acquireAtlasCanvasEditorFocus();
    try{
      session.restoreFog=acquireAtlasTerritoryEditorFog({view,manualFog:this.manualFog});
      this.#draw(session);
    }catch(error){session.close(false);throw error;}
    return new Promise(resolve=>{session.end=resolve;});
  }
  #live(session){return this.session===session&&
    globalThis.canvas?.scene?.id===session.sceneId&&globalThis.game?.user?.isGM;}
  cancel(){this.session?.close?.(false);}
  #scheduleDraw(session){
    if(session.raf!==null)return;
    if(!globalThis.requestAnimationFrame){this.#draw(session);return;}
    session.raf=requestAnimationFrame(()=>{
      session.raf=null;
      if(!this.#live(session))return;
      try{this.#draw(session);}catch(error){
        globalThis.ui?.notifications?.error?.(error.message??String(error));
        session.close(false);
      }
    });
  }
  #draw(session){
    const graphics=session.layer,view=session.view,draft=session.draft;
    const zoom=Number.isFinite(view.stage?.scale?.x)&&view.stage.scale.x>0?
      view.stage.scale.x:1;
    graphics.clear();
    if(session.outlinePreview){
      const shape=view.grid.getShape();
      for(const offset of session.outlinePreview){
        const center=view.grid.getCenterPoint(offset);
        drawGridSpace(graphics,shape.flatMap(p=>[center.x+p.x,center.y+p.y]));
      }
      session.info.textContent=`${session.outlinePreview.length} native grid cells in the reviewed outline.`;
    }else if(draft.kind==="polygon"){
      const points=draft.points;
      if(session.syncSelectionTool){
        const shape=view.grid.getShape();
        for(const offset of draft.offsets){
          const center=view.grid.getCenterPoint(offset);
          drawGridSpace(graphics,shape.flatMap(p=>[center.x+p.x,center.y+p.y]));
        }
      }
      if(points.length>=2){
        let contour=points;
        if(points.length>=3&&draft.smoothing){
          try{const flat=smoothClosedBoundary(points.flatMap(p=>[p.x,p.y]),draft.smoothing);
            contour=[];for(let i=0;i<flat.length;i+=2)
              contour.push({x:flat[i],y:flat[i+1]});}
          catch{contour=points;}
        }
        drawOutline(graphics,contour,zoom);
      }
      for(const [i,p] of points.entries())drawControlNode(graphics,p,
        i===session.selectedNode,zoom);
      session.info.textContent=session.syncSelectionTool?
        `${draft.offsets.length} cells staged · ${points.length} outline nodes. Select Brush to add this outline.`:
        `${points.length} control nodes staged · `+
        `Smoothing: ${["Off","Gentle","Moderate"][draft.smoothing??0]??"Custom"}.`;
    }else{
      const shape=view.grid.getShape(),cells=draft.offsets;
      if(session.selectedSeam){
        const chosen=new Set(cells.map(c=>`${c.i},${c.j}`));
        for(const cell of session.selectedSeam.offsets){
          if(chosen.has(`${cell.i},${cell.j}`))continue;
          const center=view.grid.getCenterPoint(cell);
          drawSeamHint(graphics,shape.flatMap(q=>[center.x+q.x,center.y+q.y]),zoom);
        }
      }
      for(const p of cells){
        const center=view.grid.getCenterPoint(p);
        drawGridSpace(graphics,shape.flatMap(q=>[center.x+q.x,center.y+q.y]));
      }
      for(const cell of session.hoverOffsets){
        const center=view.grid.getCenterPoint(cell);
        drawBrushFootprint(graphics,shape.flatMap(q=>[center.x+q.x,center.y+q.y]),
          session.hoverErase,zoom);
      }
      const chosen=new Set(cells.map(c=>`${c.i},${c.j}`));
      const changing=session.hoverOffsets.filter(c=>
        chosen.has(`${c.i},${c.j}`)===session.hoverErase).length;
      session.info.textContent=`${cells.length} grid cells staged.`+
        (session.selectedSeam?` Shared boundary: ${session.selectedSeam.name}, `+
          `${session.selectedSeam.offsets.filter(c=>chosen.has(`${c.i},${c.j}`)).length}`+
          ` of ${session.selectedSeam.offsets.length} eligible cells staged.`:"")+
        (session.hoverAnchor?` Hover: ${session.hoverErase?"erase":"add"} `+
          `${changing} cell${changing===1?"":"s"} (${session.hoverOffsets.length} in brush).`:"");
    }
  }
}
