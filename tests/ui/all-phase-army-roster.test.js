import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderPhaseArmyRoster, refreshPhaseArmyRoster } from '../../src/ui/phase-army-roster.js';
import { renderCombatWorkspace } from '../../src/ui/combat-workspace.js';
import { renderMovementRosterRail } from '../../src/ui/movement-dashboard-view.js';
const state = {phase:'command',activePlayer:'opponent',turn:1,battle:{round:1},history:[],objectives:[],players:[{id:'me'},{id:'opponent'}],units:[
 {id:'a',ownerId:'me',name:'Guard <1>',status:'deployed'},
 {id:'b',ownerId:'opponent',name:'Enemy',status:'deployed'},
 {id:'c',ownerId:'me',name:'Reserve',status:'reserves'},
 {id:'d',ownerId:'opponent',name:'Lost',status:'destroyed'},
 {id:'e',ownerId:'me',name:'Passenger',status:'embarked'}]};
test('both full army lists remain referenceable on the opponent turn without mutation',()=>{
 const before=JSON.stringify(state);const html=renderPhaseArmyRoster(state,'me');
 for(const unit of state.units) assert.ok(html.includes(`data-open-unit-details="${unit.id}"`));
 const mine=html.split('data-phase-army-list="mine">')[1].split('data-phase-army-list="opponent"')[0];
 assert.ok(mine.includes('Guard &lt;1&gt;'));assert.ok(!mine.includes('data-open-unit-details="b"'));
 assert.doesNotMatch(html,/data-move-roster-unit|data-attack|data-charge-unit/);
 assert.equal(JSON.stringify(state),before);
});
test('Command Charge and Fight render the shared rail alongside their controls',()=>{
 for(const phase of ['command','charge','fight']) {
 const html=renderCombatWorkspace({state:{...state,phase},phase,perspectivePlayerId:'me',controls:'phase controls',mapView:{render:()=>'<div>map</div>'}});
 assert.match(html,/<aside class="combat-workspace__rail" id="live-units"/);
 assert.match(html,/data-phase-army-view="opponent"/);assert.match(html,/phase controls/);
 }
 const source=fs.readFileSync(new URL('../../src/ui/shooting-screen.js',import.meta.url),'utf8');
 assert.match(source,/renderPhaseArmyRoster\(state, perspectivePlayerId,/);
});
test('switching army tabs changes only reference visibility and pressed state',()=>{
 const node=(attribute,value)=>({hidden:false,attributes:{[attribute]:value},getAttribute(k){return this.attributes[k]},setAttribute(k,v){this.attributes[k]=v}});
 const buttons=['mine','opponent'].map(x=>node('data-phase-army-view',x));
 const lists=['mine','opponent'].map(x=>node('data-phase-army-list',x));
 const container={querySelectorAll:s=>s==='[data-phase-army-view]'?buttons:lists};
 refreshPhaseArmyRoster(container,'opponent');assert.equal(lists[0].hidden,true);assert.equal(lists[1].hidden,false);assert.equal(buttons[1].attributes['aria-pressed'],'true');
 refreshPhaseArmyRoster(container,'mine');assert.equal(lists[0].hidden,false);assert.equal(buttons[1].attributes['aria-pressed'],'false');
});
test('Movement keeps acting selection separate from both armies reference buttons',()=>{
 const mine=renderMovementRosterRail(state,{playerId:'me',perspectivePlayerId:'me'});
 assert.match(mine,/data-move-roster-unit="a"/);assert.match(mine,/data-open-unit-details="a"/);
 assert.match(mine,/data-open-unit-details="e"/);assert.match(mine,/EMBARKED/);
 const other=renderMovementRosterRail(state,{playerId:'me',perspectivePlayerId:'me',rosterView:'opponent'});
 assert.match(other,/data-open-unit-details="b"/);assert.match(other,/data-open-unit-details="d"/);assert.doesNotMatch(other,/data-move-roster-unit/);
});

test('active army-list rows contain independent wound and Battle-shock controls for both armies',()=>{
 const active={...state,battle:{status:'active',round:1},
   units:state.units.map(unit=>({...unit,wounds:unit.id==='a'?7:5,startingWounds:10}))};
 const before=JSON.stringify(active);
 const html=renderPhaseArmyRoster(active,'me',{selectedUnitId:'a',enableAdjust:true});
 const friendly=html.split('data-phase-army-list="mine">')[1].split('data-phase-army-list="opponent"')[0];
 const opponent=html.split('data-phase-army-list="opponent" hidden>')[1];
 assert.match(friendly,/data-roster-adjust-toggle="a" aria-controls="roster-unit-editor-a" aria-expanded="false"/,'unit row controls its collapsed editor');
 assert.match(friendly,/class="roster-unit-editor" id="roster-unit-editor-a" data-view-key="roster-unit-editor-a"/);
 assert.doesNotMatch(friendly,/roster-unit-editor-a"[^>]* open/,'no unit expands automatically');
 assert.doesNotMatch(friendly,/Adjust W \/ BS<\/summary>/,'no separate adjustment header');
 assert.match(friendly,/data-adjust-unit-wounds="-1" data-unit-id="a"/);
 assert.match(friendly,/data-adjust-unit-wounds="1" data-unit-id="a"/);
 assert.match(friendly,/data-toggle-live-battle-shock data-unit-id="a"/);
 assert.match(opponent,/data-roster-adjust-toggle="b"/,'opponent row also opens corrections');
 assert.match(opponent,/data-adjust-unit-wounds="-1" data-unit-id="b"/);
 assert.match(opponent,/data-toggle-live-battle-shock data-unit-id="b"/);
 assert.doesNotMatch(opponent,/data-toggle-live-battle-shock data-unit-id="d"/,'destroyed units cannot be edited');
 assert.match(opponent,/data-open-unit-details="d"/,'non-editable units still open details');
 assert.doesNotMatch(friendly,/data-toggle-live-battle-shock data-unit-id="e"/,'embarked units cannot be edited');
 assert.equal(JSON.stringify(active),before,'rendering cannot mutate battle state');
 const historical=renderPhaseArmyRoster(active,'me',{selectedUnitId:'a',enableAdjust:false});
 assert.doesNotMatch(historical,/data-adjust-unit-wounds|data-toggle-live-battle-shock/);
});

test('both roster implementations partition destroyed units last, preserve living order, and flag only destroyed rows',()=>{
 const active={...state,phase:'movement',battle:{status:'active',round:1},units:[
   {id:'lost-mine',ownerId:'me',name:'Lost mine',status:'destroyed',wounds:0,startingWounds:5},
   {id:'lost-other',ownerId:'opponent',name:'Lost other',status:'destroyed',wounds:0,startingWounds:5},
   ...state.units.filter(u=>u.id!=='d').map(u=>({...u,wounds:5,startingWounds:5}))
 ]};
 const before=JSON.stringify(active);
 const phase=renderPhaseArmyRoster(active,'me',{sections:[{label:'Ready',unitIds:new Set(['a','lost-mine','lost-other'])}],selectableIds:['a','lost-mine']});
 const mine=phase.split('data-phase-army-list="mine">')[1].split('data-phase-army-list="opponent"')[0];
 const other=phase.split('data-phase-army-list="opponent" hidden>')[1];
 const rowIds=html=>[...html.matchAll(/data-open-unit-details="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(rowIds(mine),['a','c','e','lost-mine']);
 assert.deepEqual(rowIds(other),['b','lost-other']);
 assert.match(mine,/roster-destroyed-heading">Destroyed/);
 assert.match(mine,/class="phase-army-roster__unit is-destroyed"[^>]*data-roster-adjust-toggle="lost-mine"/);
 assert.doesNotMatch(mine,/data-select-phase-unit="lost-mine"/);
 const movement=renderMovementRosterRail(active,{playerId:'me',perspectivePlayerId:'me'});
 const opponent=renderMovementRosterRail(active,{playerId:'me',perspectivePlayerId:'me',rosterView:'opponent'});
 assert.deepEqual(rowIds(movement),['a','c','e','lost-mine']);
 assert.deepEqual(rowIds(opponent),['b','lost-other']);
 assert.match(movement,/class="movement-roster__row is-destroyed"/);
 assert.doesNotMatch(movement,/data-move-roster-unit="lost-mine"/);
 assert.equal(JSON.stringify(active),before,'sorting must not mutate the snapshot');
 const corrected={...active,units:active.units.map(u=>u.id==='lost-mine'?{...u,status:'deployed',wounds:1}:u)};
 const restored=renderMovementRosterRail(corrected,{playerId:'me',perspectivePlayerId:'me'});
 assert.deepEqual(rowIds(restored),['lost-mine','a','c','e']);
 assert.doesNotMatch(restored,/is-destroyed|roster-destroyed-heading/);
});
