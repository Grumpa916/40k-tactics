import test from 'node:test';
import assert from 'node:assert/strict';
import { createShootingRenderCoordinator } from '../../src/ui/shooting-render-coordinator.js';
import { createShootingMapSurface, createShootingMapMarkerController } from '../../src/ui/shooting-map-surface.js';
import { createShootingComparisonCache } from '../../src/rules/tactical-shooting-comparison.js';
import { createStateScopedComputationCache } from '../../src/rules/state-scoped-computation-cache.js';

test('batch draws once after local cleanup, propagates exceptions, and never redraws a destroyed phase',()=>{
 let calls=0,selection='old';
 const coordinator=createShootingRenderCoordinator(()=>{calls++;return selection;});
 assert.equal(coordinator.request(),'old');
 coordinator.batch(()=>{coordinator.request();coordinator.batch(()=>coordinator.request());selection='new';coordinator.request();assert.equal(calls,1);});
 assert.equal(calls,2);
 assert.throws(()=>coordinator.batch(()=>{coordinator.request();throw new Error('failure');}),/failure/);
 assert.equal(calls,3);
 coordinator.batch(()=>{coordinator.request();coordinator.destroy();});
 coordinator.request();
 assert.equal(calls,3);
});

test('multiple weapon comparisons are reused on one state and discarded after every state replacement',()=>{
 let calls=0;
 const compare=createShootingComparisonCache((state,options)=>({call:++calls,phase:state.phase,damage:options.weapon.damage}));
 const state={phase:'shooting'},a={attackerId:'a',weapon:{id:'one',damage:1}},b={attackerId:'a',weapon:{id:'two',damage:2}};
 const first=compare(state,a);const second=compare(state,b);
 assert.equal(compare(state,structuredClone(a)),first);
 assert.equal(compare(state,structuredClone(b)),second);
 assert.equal(calls,2);
 assert.notEqual(compare(state,{...a,weapon:{...a.weapon,damage:3}}),first);
 assert.notEqual(compare({...state},a),first);
 assert.equal(calls,4);
});

test('bounded snapshot cache evicts least recently used results, including incoming forecast strings',()=>{
 let calls=0;const cache=createStateScopedComputationCache((s,o)=>String(++calls)+o.targetId,2);
 const state={};const a={targetId:'a'},b={targetId:'b'},c={targetId:'c'};
 assert.equal(cache(state,a),'1a');assert.equal(cache(state,b),'2b');
 assert.equal(cache(state,a),'1a');assert.equal(cache(state,c),'3c');
 assert.equal(cache(state,b),'4b');assert.equal(cache({},a),'5a');
});

test('retained map markers use current selection callback and remove outdated target eligibility and highlight',()=>{
 const attrs=new Map([['data-map-unit-id','enemy']]),events=new Map(),classes=new Set(),selected=[];
 const marker={style:{outline:'1px solid black',outlineOffset:'0px'},getAttribute:key=>attrs.get(key),
 setAttribute:(key,value)=>attrs.set(key,value),removeAttribute:key=>attrs.delete(key),
 classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},addEventListener:(name,fn)=>{assert.ok(!events.has(name));events.set(name,fn);}};
 const container={querySelectorAll:()=>[marker]},controller=createShootingMapMarkerController();
 controller.update(container,{selectUnit:id=>selected.push('old:'+id),targets:[{unitId:'enemy'}],selectableIds:new Set(['enemy']),selectedTargetId:'enemy',activeUnitId:'own'});
 assert.equal(marker.style.outline,'3px solid #ffd36a');
 assert.equal(attrs.get('data-shoot-target-marker'),'true');
 controller.update(container,{selectUnit:id=>selected.push('new:'+id),targets:[],selectableIds:new Set(),selectedTargetId:null,activeUnitId:'own'});
 assert.equal(marker.style.outline,'1px solid black');
 assert.equal(attrs.has('data-shoot-target-marker'),false);
 assert.equal(attrs.has('data-phase-map-select'),false);
 assert.equal(classes.has('is-targeted'),false);
 assert.equal(attrs.get('aria-pressed'),'false');
 events.get('click')();
 assert.deepEqual(selected,['new:enemy']);
});

test('map surface retains the actual map node on same-state browsing and rebuilds on state or shooter changes',()=>{
 let builds=0,full=0,patches=0,identityUpdates=0;
 const replacement=()=>({replaceWith(){patches++;}});
 const label={replaceWith(){identityUpdates++;},remove(){identityUpdates++;}};
 const viewport={querySelector(){throw Error('The board must not be searched for the identity');}};
 const toolbar={querySelector:s=>s==='[data-shoot-map-identity]'?label:null};
 const map={querySelector:s=>s==='.live-map__tools'?toolbar:s==='[data-live-map-viewport]'?viewport:null};
 const rail=replacement(),panel=replacement();
 const find=selector=>selector==='#live-units'?rail:selector==='.shoot-tabletop__control-panel'?panel:null;
 const main={className:'before',querySelector:find};
 const next={className:'after',querySelector:find};
 let mounted=false;
 const container={ownerDocument:{createElement:()=>({content:{querySelector:selector=>selector==='.shoot-screen--tabletop'?next:selector==='[data-shoot-map-identity]'?label:null}})},
 querySelector:selector=>!mounted?null:selector==='.shoot-screen--tabletop'?main:selector==='[data-tabletop-map-phase="shooting"]'?map:null,
 set innerHTML(value){full++;mounted=true;}};
 const surface=createShootingMapSurface(container);
 const state={};const options={state,shooterId:'a',perspectivePlayerId:'p1',identity:'<div data-shoot-map-identity>Target</div>',renderMap:()=>{builds++;return 'map';},renderScreen:markup=>markup};
 assert.equal(surface.render(options),false);
 assert.equal(surface.render({...options,identity:'<div data-shoot-map-identity>Other target</div>'}),true);
 assert.equal(builds,1);assert.equal(full,1);assert.equal(patches,2);assert.equal(identityUpdates,1);assert.equal(main.className,'after');
 assert.equal(surface.render({...options,shooterId:'b'}),false);
 assert.equal(surface.render({...options,shooterId:'b',state:{}}),false);
 assert.equal(builds,3);assert.equal(full,3);
});

test('retained Shooting toolbar inserts and removes identity without moving the viewport',()=>{
 let full=0, patches=0, inserts=0, removals=0, mounted=false, identityNode=null;
 const viewport={querySelector(){throw Error('No map overlay');}};
 const toolbar={
   querySelector:selector=>selector==='[data-shoot-map-identity]'?identityNode:null,
   insertAdjacentHTML(position,markup){
     assert.equal(position,'afterbegin'); assert.match(markup,/data-shoot-map-identity/);
     inserts++; identityNode={replaceWith(){throw Error('Unexpected replacement');},remove(){removals++;identityNode=null;}};
   }
 };
 const map={querySelector:s=>s==='.live-map__tools'?toolbar:s==='[data-live-map-viewport]'?viewport:null};
 const el={replaceWith(){patches++;}};
 const find=selector=>['#live-units','.shoot-tabletop__control-panel'].includes(selector)?el:null;
 const main={className:'before',querySelector:find}, next={className:'after',querySelector:find};
 const container={ownerDocument:{createElement:()=>{
   let markup=''; return {set innerHTML(v){markup=v;},content:{querySelector:selector=>selector==='.shoot-screen--tabletop'?next:selector==='[data-shoot-map-identity]'&&markup?{}:null}};
 }},
 querySelector:selector=>!mounted?null:selector==='.shoot-screen--tabletop'?main:selector==='[data-tabletop-map-phase="shooting"]'?map:null,
 set innerHTML(v){full++;mounted=true;}};
 const surface=createShootingMapSurface(container),state={};
 const options={state,shooterId:'a',perspectivePlayerId:'p1',identity:'',renderMap:()=> 'map',renderScreen:markup=>markup};
 assert.equal(surface.render(options),false);
 assert.equal(surface.render({...options,identity:'<div data-shoot-map-identity>Target</div>'}),true);
 assert.equal(surface.render(options),true);
 assert.equal(full,1);assert.equal(inserts,1);assert.equal(removals,1);assert.equal(patches,4);
});
