import {getCombatFormationRootId} from '../rules/battle-unit-reference.js';

// Fight only: preserve the actual map DOM and its native handlers while the
// immutable battle snapshot and inspected formation remain unchanged.
export function createFightMapSurface(container){
 let previousState,previousInspected,previousPerspective,previousMap,previousIdentity;
 const mainSelector='.combat-workspace[data-combat-phase="fight"]';
 const mapSelector='[data-tabletop-map-phase="fight"]';
 const railSelector='.combat-workspace__rail',panelSelector='.combat-workspace__panel';
 return {render({state,inspectedId,perspectivePlayerId,identity='',renderScreen}){
   const main=container.querySelector?.(mainSelector),map=container.querySelector?.(mapSelector);
   if(state===previousState&&inspectedId===previousInspected&&perspectivePlayerId===previousPerspective&&
      map&&map===previousMap&&map.querySelector?.('[data-live-map-viewport]')&&main?.querySelector&&container.ownerDocument?.createElement){
     const template=container.ownerDocument.createElement('template');
     if(template?.content?.querySelector){
       template.innerHTML=renderScreen('');
       const next=template.content.querySelector(mainSelector);
       const rail=main.querySelector(railSelector),panel=main.querySelector(panelSelector);
       const nextRail=next?.querySelector(railSelector),nextPanel=next?.querySelector(panelSelector);
       // Patch just the identity when the recording selection changes. Do not
       // replace or reposition the viewport or its marker/listener instances.
       const identityChanged=identity!==previousIdentity;
       const oldIdentity=identityChanged?map.querySelector('[data-fight-map-identity]'):null;
       let nextIdentity=null;
       if(identityChanged&&identity){
         const label=container.ownerDocument.createElement('template');
         label.innerHTML=identity;
         nextIdentity=label.content?.querySelector('[data-fight-map-identity]');
       }
       if(next&&rail?.replaceWith&&panel?.replaceWith&&nextRail&&nextPanel&&
          (!identityChanged||(oldIdentity?.replaceWith&&nextIdentity))){
         main.className=next.className;
         rail.replaceWith(nextRail);panel.replaceWith(nextPanel);
         if(identityChanged)oldIdentity.replaceWith(nextIdentity);
         previousIdentity=identity;
         return true;
       }
     }
   }
   container.innerHTML=renderScreen(null);
   previousState=state;previousInspected=inspectedId;previousPerspective=perspectivePlayerId;previousIdentity=identity;
   previousMap=container.querySelector?.(mapSelector);
   return false;
 }};
}

// A retained marker must use today's callback, not the selection that was
// current when its native listener was first attached.
export function createFightMapMarkerController(){
 const bound=new WeakMap();let select=()=>{};
 return {update(container,{state,selectedUnitId,targetIds=[],selectableIds=[],onSelect}){
   select=onSelect;
   const targets=new Set(targetIds),selectable=new Set(selectableIds);
   for(const marker of container.querySelectorAll?.('[data-map-unit-id]')??[]){
     const id=getCombatFormationRootId(state,marker.getAttribute('data-map-unit-id'));
     let entry=bound.get(marker);
     if(!entry){
       entry={id};bound.set(marker,entry);
       marker.addEventListener('click',()=>select(entry.id));
       marker.addEventListener('keydown',event=>{
         if(event.key==='Enter'||event.key===' '){event.preventDefault?.();select(entry.id);}
       });
     }
     entry.id=id;
     if(targets.has(id))marker.classList?.add?.('is-targeted');
     else marker.classList?.remove?.('is-targeted');
     if(selectable.has(id))marker.setAttribute?.('data-phase-map-select','true');
     else marker.removeAttribute?.('data-phase-map-select');
     marker.setAttribute?.('role','button');
     marker.setAttribute?.('tabindex','0');
     marker.setAttribute?.('aria-pressed',String(id===selectedUnitId||targets.has(id)));
     marker.setAttribute?.('aria-label',(marker.getAttribute('title')??id)+(targets.has(id)?' · selected target':selectable.has(id)?' · available':''));
   }
 }};
}
