import test from 'node:test';
import assert from 'node:assert/strict';
import { getNecronHealingCandidate, getNecronReanimationOpportunities } from '../../src/rules/necron-reanimation.js';
import { renderNecronReanimationControls, renderNecronReanimationEditor,
  getNecronReanimationPreview, updateNecronReanimationForm, readNecronReanimationForm } from '../../src/ui/necron-reanimation-controls.js';
import { createCommandScreen } from '../../src/ui/command-screen.js';

function fixture(){
 const units=['a','b','c'].map((id,i)=>({id,name:'Warriors '+id,ownerId:'p1',status:'deployed',
  metadata:{rosterUnitId:'r'+id,datasheetId:'necrons:necron-warriors'},currentStrength:i===2?10:8,wounds:i===2?10:8}));
 return {phase:'command',turn:2,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1',firstPlayerId:'p1'},
  players:[{id:'p1',name:'Necrons'},{id:'p2',name:'Opponent'}],units,history:[],objectives:[],
  armyRosters:{p1:{faction:'Necrons',units:units.map(u=>({id:u.metadata.rosterUnitId,datasheetId:'necrons:necron-warriors',
   modelCount:10,datasheet:{characteristics:{Wounds:'1'},weapons:[]}}))},p2:{faction:'Space Marines',units:[]}}};
}

test('compact list renders no forms until a unit is selected and hides recorded units',()=>{
 const state=fixture();
 const initial=renderNecronReanimationControls(state,{playerId:'p1'});
 assert.match(initial,/2 to resolve/);
 assert.doesNotMatch(initial,/<form|name="roll"/);
 const selected=renderNecronReanimationControls(state,{playerId:'p1',selectedUnitId:'b'});
 assert.equal((selected.match(/<form/g)??[]).length,1);
 assert.match(selected,/data-necron-reanimation="b"/);
 assert.match(selected,/name="roll" value="3"/);
 state.history.push({type:'necrons.reanimation_recorded',payload:{unitId:'b',turnKey:'1:2',kind:'command'}});
 const recorded=renderNecronReanimationControls(state,{playerId:'p1',selectedUnitId:'b'});
 assert.match(recorded,/1 to resolve/);
 assert.doesNotMatch(recorded,/data-necron-reanimation="b"|data-necron-reanimation-select="b"/);
});

test('batched history preserves per-unit wound and recorded results without caching stale state',()=>{
 const state=fixture();
 state.units[0].wounds=undefined;
 state.history=[
  {type:'combat.attack_resolved',payload:{targetId:'a',actualDamage:1}},
  {type:'combat.attack_resolved',payload:{targetId:'b',allocationTargetId:'a',result:{damage:{totalDamage:1}}}},
  {type:'necrons.reanimation_recorded',payload:{unitId:'a',turnKey:'1:2',kind:'command'}}
 ];
 const entries=getNecronReanimationOpportunities(state,'p1');
 for(const entry of entries){
  const direct=getNecronHealingCandidate(state,state.units.find(u=>u.id===entry.unitId));
  const {used,...candidate}=entry;
  assert.deepEqual(candidate,direct);
  assert.equal(used,entry.unitId==='a');
 }
 state.history.push({type:'combat.attack_resolved',payload:{targetId:'a',actualDamage:1}});
 assert.equal(getNecronReanimationOpportunities(state,'p1').find(e=>e.unitId==='a').vitals.wounds,7);
});

test('preview matches model return boundaries and requires loadout review only for returned models',()=>{
 const v={wounds:7,startingWounds:12,models:3,startingModels:4,canRestore:false};
 assert.deepEqual(getNecronReanimationPreview(v,1),{afterWounds:8,afterModels:3,returnsModels:false,needsLoadoutReview:false});
 assert.deepEqual(getNecronReanimationPreview(v,3),{afterWounds:10,afterModels:4,returnsModels:true,needsLoadoutReview:true});
 assert.equal(getNecronReanimationPreview({...v,canRestore:true},9).afterWounds,12);
 assert.equal(getNecronReanimationPreview(v,0),null);
});

test('form updates bonus and placement controls without dispatching or rebuilding the screen',()=>{
 const field=(value='')=>({value,checked:false,hidden:false,required:false,disabled:false,textContent:''});
 const roll=field('2'),source=field('reanimator'),bonus=field('1'),range=field(),placement=field();
 const rangeBox={hidden:true,querySelector:()=>range},placementBox={hidden:true,querySelector:()=>placement};
 const preview=field(),warning=field(),button=field(),error=field();
 const fields={'[name="roll"]:checked':roll,'[name="reanimatorUnitId"]':source,'[name="reanimatorRoll"]':bonus,
  '[data-necron-range]':rangeBox,'[data-necron-placement]':placementBox,'[data-necron-preview]':preview,
  '[data-necron-warning]':warning,'[data-necron-record]':button,'[data-necron-error]':error,
  '[name="rangeConfirmed"]':range,'[name="placementConfirmed"]':placement};
 const attrs={'data-necron-reanimation':'a','data-wounds':'7','data-starting-wounds':'12',
  'data-models':'3','data-starting-models':'4','data-can-restore':'true'};
 const form={querySelector:s=>fields[s]??null,getAttribute:s=>attrs[s]??null};
 updateNecronReanimationForm(form);
 assert.equal(rangeBox.hidden,false);assert.equal(bonus.required,true);
 assert.equal(placementBox.hidden,false);assert.equal(placement.required,true);
 assert.equal(button.disabled,false);
 assert.deepEqual(readNecronReanimationForm(form,'p1'),{playerId:'p1',unitId:'a',roll:2,rerolled:false,
  reanimatorUnitId:'reanimator',reanimatorRoll:1,projectorUnitId:null,rangeConfirmed:false,placementConfirmed:false});
 source.value='';roll.value='1';updateNecronReanimationForm(form);
 assert.equal(rangeBox.hidden,true);assert.equal(placementBox.hidden,true);assert.equal(bonus.disabled,true);
});

test('selecting a unit updates the editor without redrawing the Command screen',()=>{
 const state=fixture(),listeners=new Map(),editor={innerHTML:''};
 const buttons=['a','b'].map(id=>({getAttribute:()=>id,setAttribute(){}}));
 let writes=0,html='';
 const root={replaceChildren(){},contains:()=>true,addEventListener:(name,fn)=>listeners.set(name,fn),
  removeEventListener(){},querySelector:s=>s==='[data-necron-reanimation-editor]'?editor:null,
  querySelectorAll:s=>s==='[data-necron-reanimation-select]'?buttons:[],
  set innerHTML(value){writes++;html=value;},get innerHTML(){return html;}};
 const screen=createCommandScreen(root,{session:{getState:()=>state,subscribe:()=>()=>{}},layoutMode:'classic',perspectivePlayerId:'p1'});
 const before=writes;
 const choice={hasAttribute:name=>name==='data-necron-reanimation-select',getAttribute:()=> 'b'};
 listeners.get('click')({target:{closest:()=>choice}});
 assert.equal(writes,before);
 assert.match(editor.innerHTML,/data-necron-reanimation="b"/);
 listeners.get('click')({target:{closest:()=>choice}});
 assert.equal(editor.innerHTML,'');
 screen.destroy();
});
