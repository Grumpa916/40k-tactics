import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFightMapSurface,createFightMapMarkerController} from '../../src/ui/fight-map-surface.js';
import {createFightAnalysisCache,createFightAnalysisRequests} from '../../src/ui/fight-analysis-controller.js';
import {createFightDefenseReview} from '../../src/ui/fight-defense-review.js';
import {createShootingRenderCoordinator} from '../../src/ui/shooting-render-coordinator.js';
import {createFightReadContext,getFightViewModel,getFightAttackOptions} from '../../src/application/fight-workflow.js';
import {createGameState} from '../../src/state/game-state.js';

test('shared Fight read context produces the same models and ignores a stale snapshot',()=>{
 const state=createGameState({phase:'fight',turn:1,activePlayer:'p1',players:[{id:'p1'},{id:'p2'}],
  battle:{id:'b',status:'active',round:1,activePlayerId:'p1'},units:[]});
 const readContext=createFightReadContext(state);
 assert.deepEqual(getFightViewModel(state,{readContext}),getFightViewModel(state));
 assert.deepEqual(getFightAttackOptions(state,{readContext,includeCandidates:true}),getFightAttackOptions(state,{includeCandidates:true}));
 const next={...state,turn:2};
 assert.deepEqual(getFightViewModel(next,{readContext}),getFightViewModel(next));
});

test('detailed Fight request is specific to current selection and immutable snapshot; cache bounded and invalidated',()=>{
 let builds=0,own=0,incoming=0;
 const cache=createFightAnalysisCache(null,{enrich:s=>{builds++;return s;},own:()=>++own,incoming:()=>++incoming});
 const request=createFightAnalysisRequests(),state={};
 const a={attackerId:'a',targetId:'b',weapon:{id:'w'},incomingAttackMode:false};
 assert.equal(request.isRequested(state,a),false);assert.equal(own,0);
 request.toggle(state,a);assert.equal(request.isRequested(state,a),true);
 assert.equal(cache(state,a),1);assert.equal(cache(state,structuredClone(a)),1);assert.equal(builds,1);
 assert.equal(request.isRequested(state,{...a,targetId:'c'}),false);
 assert.equal(request.isRequested(state,a),false);
 request.toggle(state,a);
 assert.equal(request.isRequested({...state},a),false);
 for(let i=0;i<8;i++)cache(state,{...a,targetId:'t'+i});
 assert.equal(cache(state,a),10);assert.equal(builds,1);
 assert.equal(cache({...state},a),11);assert.equal(builds,2);
 assert.equal(cache(state,{...a,incomingAttackMode:true}),1);assert.equal(incoming,1);
});

test('Fight surface retains real map on same-state panel updates and rebuilds on state or inspected formation changes',()=>{
 let builds=0,full=0,patches=0,mounted=false;
 const rail={replaceWith(){patches++;}},panel={replaceWith(){patches++;}},map={querySelector:()=>({})};
 const mainSelector='.combat-workspace[data-combat-phase="fight"]',mapSelector='[data-tabletop-map-phase="fight"]';
 const main={className:'before',querySelector:s=>s==='.combat-workspace__rail'?rail:panel};
 const next={...main,className:'after'};
 const container={ownerDocument:{createElement:()=>({content:{querySelector:()=>next}})},
  querySelector:s=>!mounted?null:s===mainSelector?main:s===mapSelector?map:null,
  set innerHTML(v){full++;mounted=true;}};
 const surface=createFightMapSurface(container),state={};
 const options={state,inspectedId:'a',perspectivePlayerId:'p1',renderScreen:mapMarkup=>{if(mapMarkup===null)builds++;return 'markup';}};
 assert.equal(surface.render(options),false);
 assert.equal(surface.render(options),true);
 assert.equal(builds,1);assert.equal(full,1);assert.equal(patches,2);
 assert.equal(surface.render({...options,inspectedId:'b'}),false);
 assert.equal(surface.render({...options,state:{},inspectedId:'b'}),false);
 assert.equal(builds,3);
});

test('Fight target identity changes patch only the identity, not the retained map',()=>{
 let full=0,patches=0,identityPatches=0,mounted=false;
 const rail={replaceWith(){patches++;}},panel={replaceWith(){patches++;}};
 const identityNode={replaceWith(next){identityPatches++;assert.equal(next.markup,'target B');}};
 const viewport={};
 const map={querySelector:s=>s==='[data-fight-map-identity]'?identityNode:viewport};
 const mainSelector='.combat-workspace[data-combat-phase="fight"]',mapSelector='[data-tabletop-map-phase="fight"]';
 const main={className:'before',querySelector:s=>s==='.combat-workspace__rail'?rail:panel};
 const next={...main,className:'after'};
 const container={ownerDocument:{createElement:()=>{
  let markup='';
  return {set innerHTML(v){markup=v;},content:{querySelector:s=>s==='[data-fight-map-identity]'?{markup}:next}};
 }},
 querySelector:s=>!mounted?null:s===mainSelector?main:s===mapSelector?map:null,
 set innerHTML(v){full++;mounted=true;}};
 const surface=createFightMapSurface(container),state={};
 const options={state,inspectedId:'a',perspectivePlayerId:'p1',identity:'target A',renderScreen:()=> 'markup'};
 assert.equal(surface.render(options),false);
 assert.equal(surface.render({...options,identity:'target B'}),true);
 assert.equal(surface.render({...options,identity:'target B'}),true);
 assert.equal(full,1);assert.equal(identityPatches,1);assert.equal(patches,4);
});

test('retained Fight map marker has only one listener per event and uses latest selection',()=>{
 const state={units:[{id:'enemy',status:'deployed',ownerId:'p2'}]};
 const attrs=new Map([['data-map-unit-id','enemy']]),classes=new Set(),events=new Map(),selected=[];
 const marker={getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),
  classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
  addEventListener:(k,v)=>{assert.ok(!events.has(k));events.set(k,v);}};
 const container={querySelectorAll:()=>[marker]},controller=createFightMapMarkerController();
 controller.update(container,{state,targetIds:['enemy'],selectableIds:['enemy'],onSelect:id=>selected.push('old:'+id)});
 assert.ok(classes.has('is-targeted'));
 controller.update(container,{state,targetIds:[],selectableIds:[],onSelect:id=>selected.push('new:'+id)});
 assert.equal(classes.has('is-targeted'),false);assert.equal(attrs.has('data-phase-map-select'),false);
 events.get('click')();assert.deepEqual(selected,['new:enemy']);
});

test('Fight coordinator uses one cached read model, retained map, batched actions and requested analysis',()=>{
 const source=readFileSync(new URL('../../src/ui/fight-tabletop-screen.js',import.meta.url),'utf8');
 assert.equal((source.match(/const options = optionsFor\(/g)??[]).length,1);
 assert.match(source,/if\(!mapReused\)mapView.bind/);
 assert.match(source,/if \(analysisOpen\)/);
 assert.match(source,/showAdaptiveExecution:adaptiveOpen/);
 assert.match(source,/renderCoordinator.batch\(/);
 assert.doesNotMatch(source,/container\.innerHTML\s*=/);
});

test('Fight defensive reminders are computed once per recipient and not repeated in the separate panel',()=>{
 let calls=0;const state={};
 const review=createFightDefenseReview(state,{attackerId:'a',weapon:{id:'w'},phase:'fight'},(s,o)=>{
   assert.equal(s,state);assert.equal(o.attackerId,'a');calls++;
   return [{id:'living-fortress'},{id:'personal-fnp'},{id:'ap-zero'}];
 });
 assert.deepEqual(review.inlineEntries('bodyguard'),[{id:'living-fortress'}]);
 assert.deepEqual(review.remainingEntries('bodyguard'),[{id:'personal-fnp'},{id:'ap-zero'}]);
 assert.equal(calls,1);
 // A recipient not already displayed inline retains the entire reminder list.
 assert.equal(review.remainingEntries('leader').length,3);assert.equal(calls,2);
});

test('Fight uses the shared render batch: dispatch notifications and final local update draw once',()=>{
 let draws=0,selection='before';
 const coordinator=createShootingRenderCoordinator(()=>{draws++;return selection;});
 coordinator.request();
 coordinator.batch(()=>{coordinator.request();coordinator.request();selection='after';coordinator.request();assert.equal(draws,1);});
 assert.equal(draws,2);assert.equal(coordinator.request(),'after');
 coordinator.destroy();coordinator.request();assert.equal(draws,3);
});
