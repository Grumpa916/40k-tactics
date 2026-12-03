import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { recordCustodesDetachmentStratagemUse } from '../../src/engine/custodes-detachment-stratagem-transitions.js';
import { recordGuardiansStratagemUse } from '../../src/engine/guardians-stratagem-transitions.js';
import { getActiveCustodesDetachmentStratagemUse, getActiveGuardiansEffects, getStratagemUseBlock } from '../../src/rules/stratagem-use-state.js';
import { getCommandRerollBlock, recordCommandReroll } from '../../src/engine/command-reroll-transitions.js';
import { getOverwatchOffer, recordOverwatchUse } from '../../src/rules/overwatch-interrupt.js';
import { adjustUnitWounds } from '../../src/engine/unit-vitals-transitions.js';
import { getUnitDestructionsForTurn } from '../../src/rules/scoring-evidence-state.js';
import { getEndgameReview } from '../../src/rules/endgame-review.js';

const reload=s=>JSON.parse(JSON.stringify(s));
const at=(s,phase,turn=s.turn,activePlayer=s.activePlayer,round=s.battle.round)=>({
  ...reload(s),phase,turn,activePlayer,battle:{...s.battle,round,activePlayerId:activePlayer}
});
const reroll=(s,unitId,rollType,extra={})=>recordCommandReroll(s,{unitId,rollType,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true,...extra});

test('Golden Light survives its intended cross-phase window but never reactivates after the next owner turn',()=>{
  const s=custodesReminderState({phase:'movement',activePlayer:'p1'});
  s.armyRosters.p1.detachment='Dread Host';
  s.units.find(u=>u.id==='allarus').status='reserves';
  const used=recordCustodesDetachmentStratagemUse(s,{playerId:'p1',unitId:'allarus',stratagemId:'golden-light-of-the-moiraides',timingConfirmed:true,unitLimitConfirmed:true});
  assert.equal(used.commandPoints.p1,1);
  const active=s=>!!getActiveCustodesDetachmentStratagemUse(s,{unitId:'allarus',stratagemId:'golden-light-of-the-moiraides'});
  for(const phase of ['shooting','charge','fight','end_turn'])assert.equal(active(at(used,phase)),true);
  for(const phase of ['command','movement','shooting','charge','fight'])assert.equal(active(at(used,phase,2,'p2',2)),true);
  assert.equal(active(at(used,'start_turn',3,'p1',2)),false);
  assert.equal(active(at(used,'shooting',4,'p2',3)),false);
  assert.equal(active(at(used,'fight',10,'p2',5)),false);
  assert.equal(s.commandPoints.p1,3);
});

test('stratagem use locks survive reload per formation, player and phase, then reset at the next phase',()=>{
  const s=custodesReminderState({phase:'fight',activePlayer:'p2'});
  const used=recordGuardiansStratagemUse(s,{playerId:'p1',unitId:'wardens',stratagemId:'shield-of-honour',timingConfirmed:true,unitLimitConfirmed:true});
  const restored=reload(used);
  assert.equal(restored.commandPoints.p1,2);
  assert.match(getStratagemUseBlock(restored,{playerId:'p1',unitId:'trajann',stratagemId:'command-reroll'}),/already received/);
  assert.match(getStratagemUseBlock(restored,{playerId:'p1',unitId:'allarus',stratagemId:'shield-of-honour'}),/Already used/);
  assert.throws(()=>reroll(restored,'trajann','save'),/already received/);
  const enemy=reroll(restored,'marine','hit');
  assert.equal(enemy.commandPoints.p2,2);
  const next=at(enemy,'shooting',2,'p1',2);
  assert.equal(getActiveGuardiansEffects(next,'wardens').length,0);
  assert.equal(getStratagemUseBlock(next,{playerId:'p1',unitId:'trajann',stratagemId:'command-reroll'}),null);
  assert.equal(reroll(next,'trajann','hit').commandPoints.p1,1);
});

test('combat dice cannot spend CP outside combat windows, but movement defender saves and legal phase-specific rolls remain possible',()=>{
  const s=custodesReminderState({phase:'movement',activePlayer:'p2'});
  const before=JSON.stringify(s);
  for(const phase of ['command','movement','charge'])for(const rollType of ['hit','wound','save','damage','attacks']){
    const next=at(s,phase);
    assert.match(getCommandRerollBlock(next,{unitId:'marine',rollType}),/Combat dice/);
    assert.throws(()=>reroll(next,'marine',rollType),/Combat dice/);
  }
  assert.throws(()=>reroll(s,'sentinel','save',{snapShooting:true}),/Combat dice/);
  assert.equal(reroll(s,'marine','save',{snapShooting:true}).commandPoints.p2,2);
  assert.equal(reroll(s,'marine','advance').commandPoints.p2,2);
  assert.equal(reroll(at(s,'charge'),'marine','charge').commandPoints.p2,2);
  assert.match(getCommandRerollBlock(at(s,'command'),{unitId:'marine',rollType:'hazard'}),/Hazardous/);
  assert.equal(JSON.stringify(s),before);
});

test('lethal Overwatch with defender re-roll counts one combat destruction, not its paired wound adjustment',()=>{
  const s=custodesReminderState({phase:'movement',activePlayer:'p2'});
  s.units.find(u=>u.id==='marine').startingWounds=12;
  const offer=getOverwatchOffer(s);
  assert.ok(offer.firingUnits.some(u=>u.id==='sentinel'));
  const used=recordOverwatchUse(s,{triggerKey:offer.triggerKey,firingUnitId:'sentinel',targetUnitId:'marine',
    timingConfirmed:true,inRangeConfirmed:true,visibilityConfirmed:true,unengagedConfirmed:true,actualDamage:12,defenderRerollConfirmed:true});
  assert.deepEqual(used.commandPoints,{p1:2,p2:2});
  assert.equal(used.history.filter(e=>e.type==='unit.wounds_adjusted').length,1);
  assert.equal(used.history.filter(e=>e.type==='combat.attack_resolved').length,1);
  const saved=reload(used);
  const losses=getUnitDestructionsForTurn(saved,s.turn);
  assert.equal(losses.length,1);
  assert.equal(losses[0].source,'combat.attack_resolved');
  assert.equal(losses[0].attackerId,'sentinel');
  const report=getEndgameReview(saved);
  assert.equal(report.context.losses.length,1);
  assert.equal(report.units.find(u=>u.id==='sentinel').kills,1);
  const corrected=adjustUnitWounds(at(saved,'shooting'),{unitId:'marine',amount:1});
  assert.equal(getUnitDestructionsForTurn(corrected,s.turn).length,0);
  assert.equal(getEndgameReview(corrected).units.find(u=>u.id==='sentinel').kills,0);
  assert.equal(getEndgameReview(corrected).units.find(u=>u.id==='sentinel').recordedDamage,12);
  assert.deepEqual(corrected.commandPoints,used.commandPoints);
});
