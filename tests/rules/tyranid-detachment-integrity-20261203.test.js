import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { TYRANID_DETACHMENT_STRATAGEM_DATA } from '../../src/data/tyranid-detachment-stratagems.js';
import { recordFactionAbilityDecision } from '../../src/engine/faction-ability-transitions.js';
import { getTyranidDecisionReminders } from '../../src/rules/tyranid-decision-reminders.js';
import { getProbabilisticUnitProfile } from '../../src/rules/saved-roster-combat-profile.js';
import { applyRecordedCombatEffects } from '../../src/rules/contextual-datasheet-effects.js';
import { getExpectedDamage } from '../../src/rules/expected-damage.js';
import { getDamageOutcomeDistribution } from '../../src/rules/damage-outcome-distribution.js';
import { isEligibleTyranidEnhancementBearer,setTyranidEnhancement } from '../../src/rules/tyranid-enhancements.js';

const id='tyranids.hyper-adaptations';
const rosterUnit=(slug,id='r')=>{
  const entry=findArmyUnitCandidates({faction:'Tyranids'}).find(u=>u.id==='tyranids:'+slug);
  assert.ok(entry,slug);
  return {...entry,id,datasheetId:entry.id,modelCount:entry.defaultModelCount,points:entry.defaultPoints,unitUpgrades:[]};
};
const fixture=()=>{
  const saved=rosterUnit('hive-tyrant');
  return {battle:{status:'active',round:1,activePlayerId:'p2'},turn:1,phase:'command',activePlayer:'p2',
    players:[{id:'p1'},{id:'p2'}],commandPoints:{p1:3,p2:3},
    armyRosters:{p1:{faction:'Tyranids',detachments:['Invasion Fleet'],units:[saved]},p2:{faction:'Space Marines',units:[]}},
    units:[{id:'live',ownerId:'p1',status:'deployed',name:saved.name,wounds:saved.datasheet.characteristics.Wounds,
      startingStrength:1,currentStrength:1,metadata:{rosterUnitId:saved.id,datasheetId:saved.datasheetId}}],history:[]};
};
const choose=(state,choice)=>recordFactionAbilityDecision(state,{playerId:'p1',decisionId:id,choice});
const attackProfile={weaponType:'ranged',ap:-2,strength:8,toughness:8,hitModifier:0,woundModifier:0,sustainedHits:0,lethalHits:false,precision:false};
const gun={id:'test',name:'Test',type:'ranged',characteristics:{range:24,attacks:6,skill:3,strength:8,ap:-2,damage:2}};
const target=keywords=>({id:'enemy',keywords,modelCount:1,characteristics:{toughness:8,save:3}});
const profile=s=>getProbabilisticUnitProfile(s,s.units[0]);
const effects=(s,keywords,extra={})=>applyRecordedCombatEffects({attacker:profile(s),target:target(keywords),profile:{...attackProfile,...extra}});
const replay=s=>JSON.parse(JSON.stringify(s));

test('Invasion Fleet array and legacy roster select once in the first Command phase only',()=>{
  const s=fixture(),before=JSON.stringify(s);
  assert.ok(getTyranidDecisionReminders(s,'p1').some(r=>r.id===id));
  const late={...s,turn:2,activePlayer:'p1'};
  assert.ok(!getTyranidDecisionReminders(late,'p1').some(r=>r.id===id));
  assert.throws(()=>choose(late,'hyper-aggression'),/first Command phase/);
  const used=replay(choose(s,'hyper-aggression'));
  assert.equal(used.armyRosters.p1.battleAbilitySelections[id],'hyper-aggression');
  assert.deepEqual(used.commandPoints,s.commandPoints);
  assert.throws(()=>choose(used,'swarming-instincts'),/already been recorded/);
  assert.equal(JSON.stringify(s),before);
  const legacy=fixture();delete legacy.armyRosters.p1.detachments;
  legacy.armyRosters.p1.detachment='Invasion Fleet';
  assert.ok(getTyranidDecisionReminders(legacy,'p1').some(r=>r.id===id));
});

test('recorded Swarming Instincts and Hyper-aggression alter only matching target profiles across turns and reload',()=>{
  const s=fixture(),baseline={...s,phase:'shooting'};
  const swarm={...replay(choose(s,'swarming-instincts')),phase:'shooting',turn:5,battle:{...s.battle,round:3}};
  assert.equal(effects(swarm,['Infantry']).sustainedHits,1);
  assert.equal(effects(swarm,['Swarm'],{sustainedHits:2}).sustainedHits,2);
  assert.equal(effects(swarm,['Vehicle']).sustainedHits,0);
  const aggression={...replay(choose(s,'hyper-aggression')),phase:'fight',turn:6,battle:{...s.battle,round:3}};
  assert.equal(effects(aggression,['Monster'],{weaponType:'melee'}).lethalHits,true);
  assert.equal(effects(aggression,['Vehicle']).lethalHits,true);
  assert.equal(effects(aggression,['Infantry']).lethalHits,false);
  for(const [active,keywords] of [[swarm,['Infantry']],[aggression,['Vehicle']]]){
    const args={attacker:profile(active),target:target(keywords),weapon:gun};
    const base=getExpectedDamage({...args,attacker:profile(baseline)}).expectedDamage;
    assert.ok(getExpectedDamage(args).expectedDamage>base);
    assert.ok(Math.abs(getDamageOutcomeDistribution(args).expectedDamage-getExpectedDamage(args).expectedDamage)<1e-9);
  }
  delete swarm.armyRosters.p1.battleAbilitySelections;
  assert.equal(effects(swarm,['Infantry']).sustainedHits,1,'legacy recorded event fallback');
  swarm.armyRosters.p1.detachments=['Crusher Stampede'];
  assert.equal(effects(swarm,['Infantry']).sustainedHits,0);
});

test('Hive Predators remains critical-hit-only and does not grant unconditional Precision',()=>{
  const s={...choose(fixture(),'hive-predators'),phase:'shooting'};
  const character=effects(s,['Character','Infantry']);
  assert.equal(character.precision,false);
  assert.match(character.appliedRules.join(' '),/Precision only on Critical Hits/);
  assert.doesNotMatch(effects(s,['Infantry']).appliedRules.join(' '),/Hive Predators/);
});

test('Vanguard Intellect checks actual Deep Strike ability, not unrelated Fly or a keyword alone',()=>{
  const winged=rosterUnit('winged-hive-tyrant','w'),neuro=rosterUnit('neurotyrant','n');
  const roster={faction:'Tyranids',detachments:['Subterranean Assault'],units:[winged,neuro],pointsLimit:2000};
  assert.ok(isEligibleTyranidEnhancementBearer(winged,'Vanguard Intellect',roster));
  assert.equal(isEligibleTyranidEnhancementBearer(neuro,'Vanguard Intellect',roster),false);
  assert.equal(isEligibleTyranidEnhancementBearer({...neuro,keywords:['Deep Strike']},'Vanguard Intellect',roster),false);
  const assigned=setTyranidEnhancement(roster,winged.id,'Vanguard Intellect',{basePoints:winged.points});
  assert.equal(assigned.units[0].points,winged.points+15);
});

test('Invasion Fleet reference keeps all six CP costs and explicit multi-target Synapse limits',()=>{
  const entries=TYRANID_DETACHMENT_STRATAGEM_DATA['Invasion Fleet'].stratagems;
  assert.equal(entries.length,6);
  const get=name=>entries.find(x=>x.name===name);
  assert.equal(get('Adrenal Surge').cpCost,2);
  for(const name of ['Adrenal Surge','Predatory Imperative','Endless Swarm']){
    assert.match(get(name).description,/up to two/i);
    assert.match(get(name).description,/Synapse Range, or one other/i);
  }
  assert.match(get('Rapid Regeneration').timing,/either Fight phase/);
  assert.match(get('Rapid Regeneration').description,/until the phase ends/);
  assert.match(get('Predatory Imperative').description,/Add a different Hyper-adaptation/);
});
