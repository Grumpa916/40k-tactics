import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveUnitAttack} from '../../src/engine/combat-transitions.js';
import {getEndgameReview} from '../../src/rules/endgame-review.js';
import {getFightState} from '../../src/rules/fight-state.js';
import {getShootingState} from '../../src/rules/shooting-state.js';
const seed=phase=>({phase,turn:2,activePlayer:'p1',battle:{status:'active',round:2,activePlayerId:'p1'},players:[{id:'p1'},{id:'p2'}],units:[
{id:'a',ownerId:'p1',status:'deployed',wounds:12,currentStrength:1},{id:'b',ownerId:'p2',status:'deployed',wounds:8,currentStrength:1},{id:'c',ownerId:'p2',status:'deployed',wounds:10,currentStrength:1}],
history:[{type:phase+'.unit_activated',payload:{unitId:'a',turn:2,round:2,actionType:phase==='fight'?'fight':'shoot'}}]});
const record=(s,targetId,actualDamage,extra={})=>resolveUnitAttack(s,{attackerId:'a',targetId,actualDamage,combinedResult:true,...extra});
for(const phase of ['shooting','fight'])test(phase+' total damage records split targets, destruction and unknown weapon forecast',()=>{
 const s=seed(phase), first=record(s,'b',8), next=record(JSON.parse(JSON.stringify(first)),'c',3);
 assert.equal(s.units[1].wounds,8);assert.equal(next.units[1].status,'destroyed');assert.equal(next.units[2].wounds,7);
 const events=next.history.filter(e=>e.type==='combat.attack_resolved');
 assert.equal(events.length,2);
 for(const {payload:p} of events){assert.equal(p.recordingMode,'combined');assert.equal(p.weaponId,null);assert.equal(p.expectedDamage,null);assert.equal(p.reviewSnapshot,null);assert.equal(p.profile,null);assert.equal(p.hazardousWeapon,null);assert.equal(p.sourceAttackerId,'a');}
 const view=phase==='fight'?getFightState(next):getShootingState(next);
 assert.deepEqual(view.attacks.map(a=>a.expectedDamage),[null,null]);
 const review=getEndgameReview(next);assert.equal(review.coverage.attacks,2);assert.equal(review.coverage.comparisons,0);assert.equal(review.units.find(u=>u.id==='a').recordedDamage,11);assert.equal(review.units.find(u=>u.id==='a').kills,1);
});
test('total damage cannot simulate dice, bypass activation, precision, deck selection or finished unit',()=>{
 const s=seed('fight');
 assert.throws(()=>record(s,'b',null),/Total damage requires/);
 assert.throws(()=>record(s,'b',2,{combinedResult:'true'}),/flag must be boolean/);
 assert.throws(()=>record(s,'b',2,{weapon:{id:'fake'}}),/Total damage requires/);
 assert.throws(()=>record(s,'b',2,{allocationTargetId:'c'}),/Total damage requires/);
 assert.throws(()=>record(s,'b',2,{firingDeckSelectionConfirmed:true}),/Total damage requires/);
 assert.throws(()=>record({...s,history:[]},'b',1),/activated first/);
 assert.throws(()=>record({...s,history:[...s.history,{type:'combat.activation_finished',payload:{unitId:'a',phase:'fight',round:2,turn:2}}]},'b',1),/finished/);
 const friendly={...s,units:s.units.map(u=>u.id==='b'?{...u,ownerId:'p1'}:u)};
 assert.throws(()=>record(friendly,'b',1),/opposing deployed/);
});
