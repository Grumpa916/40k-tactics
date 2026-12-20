import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { getRecordedCombatRules } from '../../src/rules/recorded-combat-rules.js';
import { getCombatFormationWeaponOptions, getDatasheetWeaponOptions, getProbabilisticUnitProfile } from '../../src/rules/saved-roster-combat-profile.js';
import { getExpectedDamage } from '../../src/rules/expected-damage.js';
import { getDamageOutcomeDistribution } from '../../src/rules/damage-outcome-distribution.js';
import { getAttackDamageForecast } from '../../src/rules/attack-damage-forecast.js';
import { getWeaponAbilityLabels } from '../../src/ui/weapon-ability-labels.js';
import { renderCombatAttackReference } from '../../src/ui/combat-attack-reference.js';

const text = readFileSync(new URL('../fixtures/jared-funfex-dec20.txt',import.meta.url),'utf8');
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
function setup(){
  const {roster}=importWarhammerAppRoster({text,faction:'Tyranids',name:'Funfex',pointsLimit:2000,id:'funfex'});
  const body=roster.units.find(u=>u.name==='Genestealers');
  const leader=roster.units.find(u=>u.name==='Broodlord');
  const custodes=ARMY_UNIT_CATALOG.find(u=>u.id==='adeptus-custodes:allarus-custodians');
  assert.ok(body&&leader&&custodes?.datasheet);
  assert.equal(leader.attachedToBodyguardId,body.id);
  const unit=(id,ownerId,name,rosterId,models,per,x)=>({id,ownerId,name,status:'deployed',
    position:{x,y:5},metadata:{rosterUnitId:rosterId,modelCount:models},
    startingStrength:models,currentStrength:models,startingWounds:models*per,wounds:models*per});
  return {phase:'fight',turn:1,activePlayer:'p1',
    battle:{status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],history:[],objectives:[],
    armyRosters:{p1:roster,p2:{faction:'Adeptus Custodes',
      units:[{id:'r-allarus',datasheetId:custodes.id,datasheet:custodes.datasheet,modelCount:2}]}},
    units:[unit('gen','p1','Genestealers',body.id,10,2,5),
      unit('brood','p1','Broodlord',leader.id,1,6,5),
      unit('allarus','p2','Allarus Custodians','r-allarus',2,6,5.6)]};
}
const entity=(s,id)=>s.units.find(u=>u.id===id);
const profile=(s,id)=>getProbabilisticUnitProfile(s,entity(s,id));
const weapons=s=>getCombatFormationWeaponOptions(s,entity(s,'gen'),{type:'melee'});
const genWeapon=s=>weapons(s).find(w=>w.sourceUnitId==='gen');
const leaderWeapon=s=>weapons(s).find(w=>w.sourceUnitId==='brood');
const damage=(s,weapon=genWeapon(s))=>getExpectedDamage({attacker:profile(s,'gen'),target:profile(s,'allarus'),weapon});

test('C-07: Broodlord confers Devastating Wounds to all 40 attached Genestealer attacks in card, forecast and distribution',()=>{
  const s=setup(), before=JSON.stringify(s);
  const w=genWeapon(s), leader=leaderWeapon(s);
  assert.ok(w&&leader);
  assert.equal(w.characteristics.attacks,40);
  assert.equal(leader.characteristics.attacks,5);
  assert.equal(w.characteristics.devastatingWounds,true);
  assert.ok(getWeaponAbilityLabels(w).includes('Devastating Wounds'),
    'Genestealer card must show the inherited weapon ability, not only the Broodlord card');
  assert.equal(leader.characteristics.devastatingWounds,true);
  assert.ok(getRecordedCombatRules(s,entity(s,'gen')).effects.includes('tyranid-vicious-insight'));
  const html=renderCombatAttackReference(s,{phase:'fight',attackerId:'gen',targetId:'allarus',
    weapons:weapons(s),selectedWeaponId:w.id,selectableWeapons:true});
  assert.match(html,/Genestealer claws and talons[\s\S]*?Devastating Wounds/);
  const expected=damage(s,w),distribution=getDamageOutcomeDistribution({
    attacker:profile(s,'gen'),target:profile(s,'allarus'),weapon:w});
  assert.ok(expected.contextualAbilities.appliedRules.some(label=>label.startsWith('Vicious Insight:')));
  near(expected.expectedDamage,distribution.expectedDamage);
  const forecast=getAttackDamageForecast(s,{attackerId:'gen',targetId:'allarus',weapon:w});
  assert.ok(forecast);
  near(forecast.expectedDamage,expected.expectedDamage);
  assert.ok(forecast.appliedRules.some(label=>label.startsWith('Vicious Insight:')));
  const detached=structuredClone(s);
  detached.armyRosters.p1.units.find(u=>u.name==='Broodlord').attachedToBodyguardId=null;
  detached.armyRosters.p1.units.find(u=>u.name==='Genestealers').attachedLeaderIds=[];
  const baseline=damage(detached);
  assert.ok(expected.expectedDamage>baseline.expectedDamage,
    'Devastating Wounds must increase damage against saved Allarus defenses');
  assert.equal(JSON.stringify(s),before,'read-only cards and forecasts may not mutate battle state');
});

test('C-07: no inherited ability without a live, correct and explicitly attached Broodlord',()=>{
  const cases=[
    ['detached',s=>{
      s.armyRosters.p1.units.find(u=>u.name==='Broodlord').attachedToBodyguardId=null;
      s.armyRosters.p1.units.find(u=>u.name==='Genestealers').attachedLeaderIds=[];
    }],
    ['leader destroyed',s=>{entity(s,'brood').status='destroyed';entity(s,'brood').wounds=0;}],
    ['leader zero wounds',s=>{entity(s,'brood').wounds=0;}],
    ['bodyguard destroyed',s=>{entity(s,'gen').status='destroyed';entity(s,'gen').wounds=0;}],
    ['obsolete rule text',s=>{
      s.armyRosters.p1.units.find(u=>u.name==='Broodlord').datasheet.abilities
        .find(a=>a.name==='Vicious Insight').description='Previous edition rule.';
    }]
  ];
  for(const [label,change] of cases){
    const s=setup();change(s);
    assert.equal(getRecordedCombatRules(s,entity(s,'gen')).effects.includes('tyranid-vicious-insight'),false,label);
    const w=getDatasheetWeaponOptions(s,entity(s,'gen'),{type:'melee'})[0];
    if(label==='bodyguard destroyed'){
      assert.equal(w,undefined,'destroyed bodyguard has no active weapon to show');
      continue;
    }
    assert.ok(w,label);
    assert.notEqual(w.characteristics.devastatingWounds,true,label);
    assert.ok(!getWeaponAbilityLabels(w).includes('Devastating Wounds'),label);
    assert.ok(!damage(s,w).contextualAbilities.appliedRules.some(rule=>rule.startsWith('Vicious Insight:')),label);
  }
  const standalone=setup();
  standalone.armyRosters.p1.units.find(u=>u.name==='Broodlord').attachedToBodyguardId=null;
  standalone.armyRosters.p1.units.find(u=>u.name==='Genestealers').attachedLeaderIds=[];
  const personal=getDatasheetWeaponOptions(standalone,entity(standalone,'brood'),{type:'melee'})[0];
  assert.equal(personal.characteristics.devastatingWounds,true,
    'Broodlord retains its native Devastating Wounds after detachment');
});


test('C-07B: 40 Genestealer Devastating Wound attacks return exact bounded Fight forecasts for two and three Allarus',async()=>{
  const {getTacticalAllocationImpact}=await import('../../src/rules/tactical-allocation-impact.js');
  const {getFightOpportunityRecommendations}=await import('../../src/rules/tactical-fight-opportunities.js');
  const {fightAdvisory}=await import('../../src/ui/fight-advisor.js');
  const started=performance.now();
  for(const models of [2,3]){
    const s=setup(),target=entity(s,'allarus');
    s.armyRosters.p2.units[0].modelCount=models;
    target.metadata.modelCount=models;
    target.startingStrength=models;
    target.currentStrength=models;
    target.startingWounds=models*6;
    target.wounds=models*6;
    const w=genWeapon(s),before=JSON.stringify(s);
    const attacker=profile(s,'gen'),defender=profile(s,'allarus');
    const args={attacker,target:defender,weapon:w};
    const impact=getTacticalAllocationImpact(s,target,args);
    assert.equal(impact.model,'uniform-no-spillover',impact.reason);
    assert.equal(impact.allocation.available,true,impact.allocation.reason);
    assert.ok(Number.isFinite(impact.expectedDamage));
    near(impact.allocation.totalProbability,1);

    // An independent damage-1 oracle: a 2+ hit, normal 5+ wound / 4+ save,
    // or a critical 6 wound ignoring saves but with Aegis mortal FNP 5+.
    // All damage packets have size one, so their total is binomial before
    // capping at the target's confirmed 12 or 18 wounds.
    const p=(5/6)*((1/6)*(1/2)+(1/6)*(2/3));
    let probability=(1-p)**40,expected=0,kill=0;
    for(let wounds=0;wounds<=40;wounds++){
      expected+=Math.min(wounds,models*6)*probability;
      if(wounds>=models*6)kill+=probability;
      if(wounds<40)probability*=((40-wounds)/(wounds+1))*(p/(1-p));
    }
    near(impact.expectedDamage,expected);
    near(impact.destructionProbability,kill);
    const forecast=getAttackDamageForecast(s,{attackerId:'gen',targetId:'allarus',weapon:w,includeAllocation:true});
    assert.ok(forecast,models+' models should have a full Fight forecast');
    assert.equal(forecast.allocation.available,true,forecast.allocation.reason);
    near(forecast.allocation.expectedDamage,expected);
    const advice=getFightOpportunityRecommendations(s,{playerId:'p1',options:[
      {unitId:'gen',targetUnitId:'allarus',weapon:w}
    ]})[0];
    assert.ok(advice,models+' Allarus Fight advice exists');
    near(advice.expectedDamage,expected);
    assert.notEqual(advice.damageModel,'allocation-unknown');
    const html=fightAdvisory('gen',w.id,'allarus',s,weapons(s),'p1',{compact:true});
    assert.match(html,/expected wounds removed/);
    assert.doesNotMatch(html,/Separate critical and normal wound forecast exceeds supported calculation size/);
    assert.equal(JSON.stringify(s),before,'damage previews must not change the battle');
  }
  // A generous CI guard; the deterministic upper bound in the production
  // algorithm prevents excessive work on tablet-sized attack pools.
  assert.ok(performance.now()-started<8000,'two tablet-target previews exceeded 8 seconds');
});