import test from 'node:test';
import assert from 'node:assert/strict';
import {applyRecordedCombatEffects} from '../../src/rules/contextual-datasheet-effects.js';
import {targetAfterModifier} from '../../src/rules/resolved-attack-context.js';
import {getRecordedCombatRules} from '../../src/rules/recorded-combat-rules.js';
import {getActiveGuardiansEffects} from '../../src/rules/stratagem-use-state.js';
import {rulesContextKey} from '../../src/rules/rules-phase-window.js';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';

const base={weaponType:'melee',attacks:4,hitTarget:3,strength:8,toughness:8,
  ap:-3,damage:3,save:3,hitModifier:0,woundModifier:0,sustainedHits:1,hitReroll:'none'};
const resolve=(own=[],enemy=[],patch={},extra={})=>applyRecordedCombatEffects({
  attacker:{id:'marine',combatRules:{effects:own,...extra.attacker}},
  target:{keywords:['Infantry'],combatRules:{effects:enemy,...extra.target}},
  profile:{...base,...patch}
});

test('Strength-dependent protection uses modified Strength at the equal-Toughness boundary',()=>{
  for(const defense of ['sentinel-shield','unyielding-ancient']){
    assert.equal(resolve([], [defense]).woundModifier,0);
    const boosted=resolve(['marine-laurels-of-triumph'],[defense]);
    assert.equal(boosted.strength,9);
    assert.equal(boosted.woundModifier,1);
    assert.equal(boosted.modifierChanges.filter(x=>x.field==='woundModifier').length,1);
    assert.equal(resolve(['tyranid-parasitic-biomorphology'],[defense],{strength:7}).woundModifier,0);
  }
});

test('Repeated copies of one reviewed ability do not stack, distinct AP effects do',()=>{
  const own=['marine-laurels-of-triumph','marine-laurels-of-triumph'];
  const enemy=['living-fortress','living-fortress','golden-laurels','golden-laurels'];
  const result=resolve(own,enemy);
  assert.equal(result.strength,9);
  assert.equal(result.ap,-2);
  assert.equal(result.modifierChanges.filter(x=>x.field==='ap').length,3);
  assert.equal(resolve([],enemy,{ap:-1}).ap,0);
  assert.equal(base.ap,-3);
});

test('Overlapping weapon abilities use strongest Sustained Hits and reroll mode, not additive or chained effects',()=>{
  const own=['marine-furious-assault','quicksilver-execution','captain-general-aura','moritoi-hit-ones'];
  const result=resolve(own,[],{sustainedHits:2,hitReroll:'failed'},{attacker:{chargedThisTurn:true}});
  assert.equal(result.sustainedHits,2);
  assert.equal(result.hitReroll,'failed');
  assert.equal(result.woundReroll,'ones');
});

test('Opposing hit modifiers combine before applying the final roll cap',()=>{
  const result=resolve(['tyranid-ocular-adaptation'],[],{},{
    target:{kaptaris:true,goldenLightOfMoirades:true}
  });
  assert.equal(result.hitModifier,1);
  assert.equal(targetAfterModifier(3,result.hitModifier),4);
  const stacked=resolve([],[],{},{target:{kaptaris:true,goldenLightOfMoirades:true}});
  assert.equal(stacked.hitModifier,2);
  assert.equal(targetAfterModifier(3,stacked.hitModifier),4);
  assert.equal(targetAfterModifier(3,stacked.hitModifier-1),4);
  assert.equal(targetAfterModifier(3,stacked.hitModifier-2),3);
});

test('Kaptaris is scoped to the recorded unit, owner, round, turn and Fight phase',()=>{
  const s=custodesReminderState({phase:'fight'});
  const unit=id=>s.units.find(u=>u.id===id);
  const event={type:'custodes.katah_expended',payload:{unitId:'sentinel',playerId:'p1',
    katahName:'Kaptaris',round:s.battle.round,turn:s.turn,phase:'fight'}};
  const rules=state=>getRecordedCombatRules(state,unit('sentinel'));
  const withEvent=patch=>({...s,history:[{...event,payload:{...event.payload,...patch}}]});
  assert.equal(rules(withEvent({})).kaptaris,true);
  assert.equal(rules(JSON.parse(JSON.stringify(withEvent({})))).kaptaris,true);
  for(const patch of [{phase:'shooting'},{playerId:'p2'},{unitId:'galatus'},
    {round:s.battle.round+1},{turn:s.turn+1}]){
    assert.equal(rules(withEvent(patch)).kaptaris,false);
  }
  assert.equal(rules({...withEvent({}),phase:'shooting'}).kaptaris,false);
});

test('Attack-scoped Guardians defenses expire after their recorded attacker finishes and at phase boundary',()=>{
  const s=custodesReminderState({phase:'shooting'});
  const use={type:'custodes.guardians_stratagem_used',payload:{
    playerId:'p1',unitId:'sentinel',enemyUnitId:'marine',stratagemId:'in-auramite-clad',
    phase:s.phase,round:s.battle.round,turn:s.turn,contextKey:rulesContextKey(s)}};
  const active={...s,history:[use]};
  const effects=state=>getActiveGuardiansEffects(state,'sentinel');
  assert.equal(effects(active).length,1);
  assert.equal(effects(JSON.parse(JSON.stringify(active))).length,1);
  const finish=unitId=>({type:'combat.activation_finished',payload:{
    unitId,phase:s.phase,round:s.battle.round,turn:s.turn}});
  assert.equal(effects({...active,history:[use,finish('other')]}).length,1);
  assert.equal(effects({...active,history:[use,finish('marine')]}).length,0);
  assert.equal(effects({...active,phase:'fight'}).length,0);
  assert.equal(effects({...active,turn:s.turn+1}).length,0);
});
