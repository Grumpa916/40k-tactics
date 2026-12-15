import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {ADEPTUS_CUSTODES_DATASHEET_DETAILS as sheets} from '../../src/data/adeptus-custodes-datasheet-details.js';
import {resolveUnitAttack} from '../../src/engine/combat-transitions.js';
import {finishCombatActivation} from '../../src/engine/combat-activation-transitions.js';
import {getRecordedCombatRules} from '../../src/rules/recorded-combat-rules.js';
import {inspectBattleAttackContext} from '../../src/rules/battle-attack-context.js';
import {getTargetDefenseReminders} from '../../src/rules/battle-rules-reminders.js';
import {adjustUnitWounds} from '../../src/engine/unit-vitals-transitions.js';
const makeWeapon=phase=>({id:'precision',name:'Precision fixture',type:phase==='fight'?'melee':'ranged',
 characteristics:{attacks:2,skill:3,strength:8,ap:-3,damage:2,range:24,precision:true}});
function fixture(phase='fight'){
 const state=custodesReminderState({phase,activePlayer:'p2'});
 const roster=state.armyRosters.p1.units.find(u=>u.id==='r-trajann');
 roster.name='Valerian';
 roster.datasheet=structuredClone(sheets['adeptus-custodes:valerian']);
 const leader=state.units.find(u=>u.id==='trajann');
 leader.name='Valerian';leader.wounds=6;
 const attacker=state.units.find(u=>u.id==='marine');
 state.units.push({...attacker,id:'other',name:'Other attacker'});
 state.history.push({type:phase==='fight'?'fight.unit_activated':'shooting.unit_activated',
  payload:{unitId:'marine',round:1,turn:1,actionType:phase==='fight'?'fight':'shoot'}});
 return state;
}
const unit=(s,id)=>s.units.find(u=>u.id===id);
const rules=(s,id='wardens',attacker='marine')=>getRecordedCombatRules(s,unit(s,id),{incomingAttackerId:attacker});
const kill=(s)=>resolveUnitAttack(s,{attackerId:'marine',targetId:'wardens',allocationTargetId:'trajann',
 weapon:makeWeapon(s.phase),actualDamage:100});
for(const phase of ['shooting','fight'])test(phase+': destroyed Leader bonus persists for the same unit only until its attacks finish',()=>{
 const s=fixture(phase),weapon=makeWeapon(phase);
 assert.ok(rules(s).effects.includes('golden-laurels'));
 const next=kill(s);
 assert.equal(unit(next,'trajann').status,'destroyed');
 assert.ok(rules(next).effects.includes('golden-laurels'));
 assert.ok(rules(next).pendingAttachedEffects.some(e=>e.sourceUnitId==='trajann'));
 assert.ok(!getRecordedCombatRules(next,unit(next,'wardens')).effects.includes('golden-laurels'));
 assert.ok(!rules(next,'wardens','other').effects.includes('golden-laurels'));
 assert.ok(!rules(next,'allarus').effects.includes('golden-laurels'));
 const same=inspectBattleAttackContext(next,{attackerId:'marine',targetId:'wardens',weapon});
 assert.ok(same.context,same.reason);
 assert.ok(same.context.profile.appliedRules.some(x=>x.includes('Golden Laurels')));
 assert.ok(getTargetDefenseReminders(next,{attackerId:'marine',targetUnitId:'wardens',weapon}).some(x=>x.id==='attached-effect-pending-expiration'));
 const persisted=JSON.parse(JSON.stringify(next));
 assert.ok(rules(persisted).effects.includes('golden-laurels'));
 const done=finishCombatActivation(persisted,{unitId:'marine'});
 assert.ok(!rules(done).effects.includes('golden-laurels'));
 assert.equal(rules(done).pendingAttachedEffects,undefined);
 assert.equal(unit(done,'trajann').status,'destroyed');
});
test('bodyguard-conferred defense persists for surviving Leader but destroyed bodyguard is not restored',()=>{
 const s=fixture();
 const next=resolveUnitAttack(s,{attackerId:'marine',targetId:'wardens',weapon:makeWeapon('fight'),actualDamage:100});
 assert.equal(unit(next,'wardens').status,'destroyed');
 assert.equal(unit(next,'trajann').status,'deployed');
 assert.ok(rules(next,'trajann').effects.includes('living-fortress'));
 assert.ok(!rules(finishCombatActivation(next,{unitId:'marine'}),'trajann').effects.includes('living-fortress'));
});
test('no deferral from non-attack correction; stale phase and new actual attacker do not inherit effects',()=>{
 const s=fixture();
 const manuallyDestroyed=adjustUnitWounds(s,{unitId:'trajann',amount:-100});
 assert.ok(!rules(manuallyDestroyed).effects.includes('golden-laurels'));
 const next=kill(s);
 assert.ok(!rules({...next,phase:'movement'}).effects.includes('golden-laurels'));
 const switched={...next,history:[...next.history,{type:'combat.attack_resolved',payload:{attackerId:'other',phase:'fight',round:1,turn:1}}]};
 assert.ok(!rules(switched).effects.includes('golden-laurels'));
});
