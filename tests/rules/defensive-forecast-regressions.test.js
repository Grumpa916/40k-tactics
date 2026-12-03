import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { getIncomingDamageComparison } from '../../src/rules/incoming-damage-comparison.js';
import { recordGuardiansStratagemUse } from '../../src/engine/guardians-stratagem-transitions.js';
import { getAttackDamageForecast } from '../../src/rules/attack-damage-forecast.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const weapon=(type,ap,damage)=>({id:'regression',name:'Regression weapon',type,
  characteristics:{range:24,attacks:4,skill:3,strength:8,ap,damage}});
const options=(targetId,w)=>({attackerId:'marine',targetId,weapon:w});
const record=(state,targetId,stratagemId)=>recordGuardiansStratagemUse(state,{
  playerId:'p1',unitId:targetId,stratagemId,enemyUnitId:'marine',timingConfirmed:true,unitLimitConfirmed:true
});

test('Auramite preview is monotonic, equals recorded protection, and preserves state across numeric and saved string AP',()=>{
  for(const [phase,type] of [['shooting','ranged'],['fight','melee']]){
    for(const ap of [0,-1,-2,-3,-4,'0','-1','-2','-3','-4']){
      const state=custodesReminderState({phase,activePlayer:'p2'});
      const args=options('sentinel',weapon(type,ap,2));
      const snapshot=JSON.stringify(state);
      const comparison=getIncomingDamageComparison(state,args);
      const preview=comparison?.previews?.find(p=>p.id==='in-auramite-clad');
      assert.ok(preview,`missing Auramite at ${phase} AP ${ap}`);
      assert.ok(preview.after<=preview.before+1e-9);
      if(Number(ap)===0)near(preview.after,preview.before);
      const used=record(state,'sentinel','in-auramite-clad');
      const active=getIncomingDamageComparison(used,args);
      assert.equal(active.mode,'active');
      near(active.before,preview.before);
      near(active.after,preview.after);
      assert.equal(used.commandPoints.p1,2);
      assert.equal(JSON.stringify(state),snapshot);
    }
  }
});

test('Vigil Unending previews its own damage reduction, matches recorded protection, and survives save/resume',()=>{
  for(const [phase,type] of [['shooting','ranged'],['fight','melee']]){
    for(const damage of [1,3,'D3','D6+2']){
      const state=custodesReminderState({phase,activePlayer:'p2'});
      state.armyRosters.p1.detachment='Lions of the Emperor';
      const args=options('allarus',weapon(type,0,damage));
      const snapshot=JSON.stringify(state);
      const comparison=getIncomingDamageComparison(state,args);
      const preview=comparison?.previews?.find(p=>p.id==='vigil-unending');
      assert.ok(preview,`missing Vigil at ${phase} Damage ${damage}`);
      assert.ok(preview.effects.some(rule=>rule.startsWith('Vigil Unending:')));
      assert.ok(!preview.effects.some(rule=>rule.startsWith('In Auramite Clad:')));
      if(damage===1)near(preview.after,preview.before);
      else assert.ok(preview.after<preview.before);
      const used=record(state,'allarus','vigil-unending');
      assert.equal(used.commandPoints.p1,1);
      const active=getIncomingDamageComparison(used,args);
      assert.equal(active.mode,'active');
      near(active.before,preview.before);
      near(active.after,preview.after);
      near(getAttackDamageForecast(JSON.parse(JSON.stringify(used)),args).expectedDamage,preview.after);
      assert.equal(JSON.stringify(state),snapshot);
    }
  }
});

test('Vigil preview is not available without CP, on non-Terminators, or after the enemy attack starts',()=>{
  const state=custodesReminderState({phase:'shooting',activePlayer:'p2'});
  state.armyRosters.p1.detachment='Lions of the Emperor';
  const w=weapon('ranged',-1,3);
  const hasVigil=(s,id)=>getIncomingDamageComparison(s,options(id,w))?.previews?.some(p=>p.id==='vigil-unending')??false;
  assert.equal(hasVigil(state,'sentinel'),false);
  assert.equal(hasVigil({...state,commandPoints:{...state.commandPoints,p1:1}},'allarus'),false);
  state.history.push({type:'combat.attack_resolved',payload:{attackerId:'marine',round:state.battle.round,turn:state.turn,phase:state.phase}});
  assert.equal(hasVigil(state,'allarus'),false);
});
