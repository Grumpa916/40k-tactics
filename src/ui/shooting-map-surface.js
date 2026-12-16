// Retain the real map DOM during UI-only changes (same state, shooter and
// perspective). State replacement or missing DOM capabilities uses a full
// redraw. Map preferences, scroll position and native listeners stay intact.
export function createShootingMapSurface(container) {
  let previousState, previousShooter, previousPerspective, previousMap;
  const mapSelector='[data-tabletop-map-phase="shooting"]';
  const mainSelector='.shoot-screen--tabletop';
  const railSelector='#live-units';
  const panelSelector='.shoot-tabletop__control-panel';
  const dialogSelector='[data-shoot-reference-dialog]';
  function render({state,shooterId,perspectivePlayerId,identity,renderMap,renderScreen}) {
    const main=container.querySelector?.(mainSelector);
    const map=container.querySelector?.(mapSelector);
    const viewport=map?.querySelector?.('[data-live-map-viewport]');
    const toolbar=map?.querySelector?.('.live-map__tools');
    if(state===previousState&&shooterId===previousShooter&&perspectivePlayerId===previousPerspective&&
        map&&map===previousMap&&viewport&&toolbar&&main?.querySelector&&container.ownerDocument?.createElement){
      const template=container.ownerDocument.createElement('template');
      if(template?.content?.querySelector){
        template.innerHTML=renderScreen('');
        const next=template.content.querySelector(mainSelector);
        const rail=main.querySelector(railSelector), panel=main.querySelector(panelSelector);
        const nextRail=next?.querySelector(railSelector), nextPanel=next?.querySelector(panelSelector);
        const dialog=main.querySelector(dialogSelector), nextDialog=next?.querySelector(dialogSelector);
        const oldIdentity=toolbar.querySelector('[data-shoot-map-identity]');
        if(next&&rail?.replaceWith&&panel?.replaceWith&&nextRail&&nextPanel&&
            Boolean(dialog)===Boolean(nextDialog)&&(!dialog||dialog.replaceWith)&&
            (oldIdentity?.replaceWith||(!oldIdentity&&(!identity||toolbar.insertAdjacentHTML)))) {
          // Build the identity replacement before touching live controls.
          const label=container.ownerDocument.createElement('template');
          label.innerHTML=identity;
          const nextIdentity=label.content.querySelector('[data-shoot-map-identity]');
          if(!identity||nextIdentity){
            main.className=next.className;
            rail.replaceWith(nextRail);
            panel.replaceWith(nextPanel);
            if(dialog)dialog.replaceWith(nextDialog);
            if(oldIdentity){
              if(nextIdentity)oldIdentity.replaceWith(nextIdentity);
              else oldIdentity.remove();
            }else if(nextIdentity)toolbar.insertAdjacentHTML('afterbegin',identity);
            return true;
          }
        }
      }
    }
    container.innerHTML=renderScreen(renderMap());
    previousState=state;previousShooter=shooterId;previousPerspective=perspectivePlayerId;
    previousMap=container.querySelector?.(mapSelector);
    return false;
  }
  return {render};
}

// Map handlers are attached once per marker. Their delegate always reads the
// most recent selection context, including changed weapon eligibility.
export function createShootingMapMarkerController() {
  const originals=new WeakMap();
  let select=()=>{};
  return {update(container,{selectUnit,targets,selectableIds,selectedTargetId,activeUnitId}){
    select=selectUnit;
    for(const marker of container.querySelectorAll?.('[data-map-unit-id]')??[]){
      const id=marker.getAttribute?.('data-map-unit-id');
      const isTarget=targets.some(target=>target.unitId===id);
      const targeted=id===selectedTargetId;
      if(!originals.has(marker)){
        originals.set(marker,{outline:marker.style?.outline??'',offset:marker.style?.outlineOffset??''});
        marker.addEventListener?.('click',()=>select(id));
        marker.addEventListener?.('keydown',event=>{
          if(event?.key==='Enter'||event?.key===' '){event.preventDefault?.();select(id);}
        });
      }
      marker.setAttribute?.('role','button');
      marker.setAttribute?.('tabindex','0');
      marker.setAttribute?.('aria-pressed',String(targeted||id===activeUnitId));
      if(selectableIds.has(id))marker.setAttribute?.('data-phase-map-select','true');
      else marker.removeAttribute?.('data-phase-map-select');
      if(isTarget)marker.setAttribute?.('data-shoot-target-marker','true');
      else marker.removeAttribute?.('data-shoot-target-marker');
      if(targeted)marker.classList?.add?.('is-targeted');
      else marker.classList?.remove?.('is-targeted');
      if(marker.style){
        const original=originals.get(marker);
        marker.style.touchAction='none';
        marker.style.outline=targeted?'3px solid #ffd36a':original.outline;
        marker.style.outlineOffset=targeted?'2px':original.offset;
      }
    }
  }};
}
