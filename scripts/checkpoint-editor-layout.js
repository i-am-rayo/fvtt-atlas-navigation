/** Native render-only editor shell. Control values and callbacks remain owned by the editor. */
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
export function mountMarkerEditorTabs({root,identity,pages,activePage,tabPrefix,onActivate}){
    const editorTabs = el("nav");
    editorTabs.className="atlas-marker-tabs";
    editorTabs.setAttribute("role","tablist");
    editorTabs.setAttribute("aria-label","Map Marker settings sections");
    const tabs=new Map();
    const activate=name=>{
      onActivate(name);
      for(const [key,page] of pages){
        const selected=key===name;
        page.hidden=!selected;
        const tab=tabs.get(key);
        tab.setAttribute("aria-selected",String(selected));
        tab.tabIndex=selected?0:-1;
      }
    };
    for (const [index,[name,page]] of pages.entries()) {
      const item=el("button",name);
      item.type="button";
      item.id=tabPrefix+"-tab-"+index;
      page.id=tabPrefix+"-panel-"+index;
      item.setAttribute("role","tab");
      item.setAttribute("aria-controls",page.id);
      page.setAttribute("role","tabpanel");
      page.setAttribute("aria-labelledby",item.id);
      item.addEventListener("click",()=>activate(name));
      tabs.set(name,item);
      editorTabs.appendChild(item);
    }
    editorTabs.addEventListener("keydown",event=>{
      const index=pages.findIndex(([name])=>tabs.get(name)===event.target);
      if(index<0)return;
      const next=event.key==="ArrowRight"?(index+1)%pages.length:
        event.key==="ArrowLeft"?(index+pages.length-1)%pages.length:
        event.key==="Home"?0:event.key==="End"?pages.length-1:-1;
      if(next<0)return;
      event.preventDefault?.();
      activate(pages[next][0]);
      tabs.get(pages[next][0]).focus?.();
    });
    pages.forEach(([,page])=>{
      page.className+=" atlas-checkpoint-settings-page";
      page.style.flex="1 1 auto";
      page.style.minHeight="0";
      page.style.overflowY="auto";
    });
    activate(activePage);

    root.prepend(identity,editorTabs);
    root.append(...pages.map(([,page])=>page));
}
