import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {getCustodesKatahState} from '../../src/rules/custodes-tactical-advisor.js';
import {recordCustodesKatahUse} from '../../src/engine/custodes-katah-transitions.js';
import {getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';

const choices={Conservai:'command',Calistus:'movement',Salvus:'shooting',
  Dacatarai:'fight',Kaptaris:'fight',Rendax:'fight'};
const phases=['command','movement','shooting','charge','fight'];
const clone=s=>JSON.parse(JSON.stringify(s));
const ready=(s,id='allarus')=>getCustodesKatahState(s,{playerId:'p1',unitId:id});
const spend=(s,name,id='allarus')=>recordCustodesKatahUse(s,{playerId:'p1',unitId:id,katahName:name});
function state(phase='fight',activePlayer='p1'){
  const s=custodesReminderState({phase,activePlayer});
  s.battle.round=2;s.battle.firstPlayerId='p2';
  s.turn=activePlayer==='p1'?4:3;
  return s;
}
function next(s,phase,round,player,turn){
  const result=clone(s);
  result.phase=phase;result.turn=turn;result.activePlayer=player;
  Object.assign(result.battle,{round,activePlayerId:player});
  result.history.push({type:'turn.phase_changed',payload:{phase,round,turn}});
  return result;
}
const unit=(s,id)=>s.units.find(u=>u.id===id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

for(const [name,allowedPhase] of Object.entries(choices)){
  test(`Ka'tah ${name}: phase/owner timing matrix, one expenditure and JSON restore`,()=>{
    for(const phase of phases)for(const player of ['p1','p2']){
      const s=state(phase,player),before=JSON.stringify(s);
      const legal=phase===allowedPhase&&(phase==='fight'||player==='p1');
      assert.equal(ready(s).readied,true,'fixture must have reached its own previous Command phase');
      if(!legal){
        assert.throws(()=>spend(s,name),/phase\/turn timing/);
      }else{
        const used=spend(s,name);
        assert.equal(used.history.at(-1).type,'custodes.katah_expended');
        assert.equal(used.history.at(-1).payload.katahName,name);
        assert.equal(used.history.at(-1).payload.phase,phase);
        const loaded=clone(used);
        assert.equal(ready(loaded).readied,false);
        assert.equal(ready(loaded).lastKatah,name);
        assert.equal(ready(loaded,'galatus').readied,true,'another unit keeps readiness');
        assert.deepEqual(loaded.commandPoints,s.commandPoints,'Ka’tah itself does not spend CP');
        assert.throws(()=>spend(loaded,name),/already expended/);
      }
      assert.equal(JSON.stringify(s),before,'source state must not change');
    }
  });
}

test('second-player readiness survives round boundary and resets only at own next Command',()=>{
  const used=spend(state('shooting'),'Salvus');
  const enemyFight=next(used,'fight',3,'p2',5);
  assert.equal(ready(enemyFight).cycleRound,2);
  assert.equal(ready(enemyFight).readied,false);
  assert.throws(()=>spend(enemyFight,'Kaptaris'),/already expended/);
  const ownCommand=next(enemyFight,'command',3,'p1',6);
  assert.equal(ready(ownCommand).cycleRound,3);
  assert.equal(ready(ownCommand).readied,true);
  assert.equal(ready(ownCommand).lastKatah,null);
  assert.equal(ready(spend(ownCommand,'Conservai')).readied,false);
});

test('Trajann and attached Allarus share one expenditure; separate Galatus is unaffected',()=>{
  const s=state();
  const roster=s.armyRosters.p1.units;
  roster.find(u=>u.id==='r-trajann').attachedToBodyguardId='r-allarus';
  roster.find(u=>u.id==='r-wardens').attachedLeaderIds=[];
  roster.find(u=>u.id==='r-allarus').attachedLeaderIds=['r-trajann'];
  const used=clone(spend(s,'Kaptaris','trajann'));
  assert.equal(used.history.at(-1).payload.unitId,'allarus');
  assert.equal(ready(used,'trajann').readied,false);
  assert.equal(ready(used,'allarus').readied,false);
  assert.equal(ready(used,'galatus').readied,true);
  assert.throws(()=>spend(used,'Rendax','allarus'),/already expended/);
});

test('wrong owner, Sisters and non-deployed units cannot expend Martial Ka’tah',()=>{
  const s=state(),before=JSON.stringify(s);
  assert.throws(()=>recordCustodesKatahUse(s,{playerId:'p2',unitId:'allarus',katahName:'Rendax'}));
  assert.throws(()=>spend(s,'Rendax','prosecutors'),/not eligible/);
  assert.throws(()=>recordCustodesKatahUse(s,{playerId:'p2',unitId:'marine',katahName:'Rendax'}),/not eligible/);
  for(const status of ['reserve','destroyed']){
    const copy=clone(s);unit(copy,'allarus').status=status;
    assert.throws(()=>spend(copy,'Rendax'),/not eligible/);
  }
  assert.equal(JSON.stringify(s),before);
});

test('Fight-start windows close after the first recorded activation, not for Rendax',()=>{
  const s=state();
  s.history.push({type:'fight.unit_activated',payload:{unitId:'marine',round:2,turn:4}});
  for(const name of ['Dacatarai','Kaptaris'])assert.throws(()=>spend(s,name),/start of the Fight phase/);
  assert.equal(ready(spend(s,'Rendax')).lastKatah,'Rendax');
});

// Diagnostic acceptance tests: these deliberately assert the tabletop effect
// after recording the choice, not merely the advisory preview. A failing test
// is evidence to investigate, not permission to change the expected result.
const weapon=(type='melee',extra={})=>({id:'test',name:'Test attack',type,
  characteristics:{attacks:3,skill:3,strength:8,ap:-2,damage:3,range:24,...extra}});
function combat(phase='fight',targetKeyword='Infantry'){
  const s=state(phase);
  s.armyRosters.p1.detachment=null;
  s.armyRosters.p1.detachments=[];
  unit(s,'trajann').status='destroyed'; // isolate Ka'tah from Captain-General aura
  const target=unit(s,'marine');
  target.keywords=[targetKeyword];
  target.profile.characteristics.toughness=10;
  return s;
}
function args(s,w,reverse=false,id='allarus'){
  return {attacker:getProbabilisticUnitProfile(s,unit(s,reverse?'marine':id)),
    target:getProbabilisticUnitProfile(s,unit(s,reverse?id:'marine')),weapon:w};
}
function mean(s,w,reverse=false,id='allarus'){
  return getDamageOutcomeDistribution(args(s,w,reverse,id)).expectedDamage;
}

test('recorded Rendax changes live damage against vehicles, not infantry; expires next Fight',()=>{
  const s=combat('fight','Vehicle'),w=weapon();
  const expected=mean(s,weapon('melee',{lethalHits:true}));
  assert.ok(expected>mean(s,w));
  const used=clone(spend(s,'Rendax'));
  const forecast=getAttackDamageForecast(used,{attackerId:'allarus',targetId:'marine',weapon:w});
  assert.ok(forecast);
  near(forecast.expectedDamage,expected);
  near(mean(used,w),expected);
  const infantry=clone(used);unit(infantry,'marine').keywords=['Infantry'];
  const baseline=clone(s);unit(baseline,'marine').keywords=['Infantry'];
  near(mean(infantry,w),mean(baseline,w));
  near(mean(next(used,'fight',3,'p2',5),w),mean(s,w));
});

test('recorded Dacatarai applies hit rerolls of one only to melee against non-vehicles',()=>{
  const s=combat(),w=weapon(),used=clone(spend(s,'Dacatarai'));
  const expected=getExpectedDamage(args(s,weapon('melee',{hitReroll:'ones'})));
  assert.equal(expected.hitReroll,'ones');
  assert.equal(getExpectedDamage(args(used,w)).hitReroll,'ones');
  near(mean(used,w),mean(s,weapon('melee',{hitReroll:'ones'})));
  const vehicle=clone(used);unit(vehicle,'marine').keywords=['Vehicle'];
  const baseline=clone(s);unit(baseline,'marine').keywords=['Vehicle'];
  near(mean(vehicle,w),mean(baseline,w));
  near(mean(used,weapon('ranged')),mean(s,weapon('ranged')));
  near(mean(next(used,'fight',3,'p2',5),w),mean(s,w));
});

test('recorded Salvus ignores hit and wound roll modifiers for shooting, without leaking to Fight',()=>{
  const s=combat('shooting'),w=weapon('ranged',{hitModifier:1,woundModifier:1});
  const neutral=weapon('ranged'),used=clone(spend(s,'Salvus'));
  assert.ok(mean(s,w)<mean(s,neutral));
  near(mean(used,w),mean(s,neutral));
  near(mean(next(used,'fight',2,'p1',4),weapon('melee',{hitModifier:1,woundModifier:1})),
    mean(next(s,'fight',2,'p1',4),weapon('melee',{hitModifier:1,woundModifier:1})));
});

test('recorded Kaptaris reduces incoming melee damage only for selected unit and current Fight',()=>{
  const s=combat(),w=weapon(),used=clone(spend(s,'Kaptaris'));
  assert.ok(mean(used,w,true)<mean(s,w,true));
  near(mean(used,w,true,'galatus'),mean(s,w,true,'galatus'));
  near(mean(used,weapon('ranged'),true),mean(s,weapon('ranged'),true));
  near(mean(next(used,'fight',3,'p2',5),w,true),mean(s,w,true));
});

test('Rendax covers Monsters and preserves ranged baseline; separate formation gets no bonus',()=>{
  const s=combat('fight','Monster'),w=weapon(),used=clone(spend(s,'Rendax'));
  near(mean(used,w),mean(s,weapon('melee',{lethalHits:true})));
  near(mean(used,weapon('ranged')),mean(s,weapon('ranged')));
  near(mean(used,w,false,'galatus'),mean(s,w,false,'galatus'));
  assert.ok(getAttackDamageForecast(used,{attackerId:'allarus',targetId:'marine',weapon:w}).appliedRules.some(rule=>rule.includes('Rendax')));
});

test('Dacatarai does not downgrade full hit rerolls or apply against Monsters',()=>{
  const s=combat(),used=clone(spend(s,'Dacatarai')),w=weapon('melee',{hitReroll:'failed'});
  assert.equal(getExpectedDamage(args(used,w)).hitReroll,'failed');
  const monster=clone(used);unit(monster,'marine').keywords=['Monster'];
  const baseline=clone(s);unit(baseline,'marine').keywords=['Monster'];
  near(mean(monster,weapon()),mean(baseline,weapon()));
});

test('Salvus also ignores degraded hit penalties in both calculators, only for its formation',()=>{
  const s=combat('shooting'),used=clone(spend(s,'Salvus')),w=weapon('ranged',{hitModifier:1,woundModifier:1});
  const neutral=weapon('ranged');
  const degraded=args(used,w);
  degraded.attacker={...degraded.attacker,wounds:1,characteristics:{...degraded.attacker.characteristics,
    woundBrackets:[{maxWoundsRemaining:5,hitModifier:1}]}};
  near(getDamageOutcomeDistribution(degraded).expectedDamage,mean(s,neutral));
  near(getExpectedDamage(degraded).expectedDamage,getExpectedDamage(args(s,neutral)).expectedDamage);
  near(mean(used,w,false,'galatus'),mean(s,w,false,'galatus'));
  near(mean(next(used,'shooting',3,'p1',6),w),mean(s,w));
});

test('Rendax and Moritoi Ancients combine on damaged Galatus without losing passive rerolls',()=>{
  const s=combat('fight','Vehicle');
  s.armyRosters.p1.detachments=['Might of the Moritoi'];
  Object.assign(unit(s,'galatus'),{startingStrength:1,currentStrength:1,startingWounds:12,wounds:5});
  const w=weapon(),used=clone(spend(s,'Rendax','galatus'));
  const actual=getExpectedDamage(args(used,w,false,'galatus'));
  assert.equal(actual.hitReroll,'ones');assert.equal(actual.woundReroll,'ones');
  const expected=mean(s,weapon('melee',{lethalHits:true}),false,'galatus');
  near(mean(used,w,false,'galatus'),expected);near(actual.expectedDamage,expected);
  const f=getAttackDamageForecast(used,{attackerId:'galatus',targetId:'marine',weapon:w});
  assert.ok(f.appliedRules.some(rule=>rule.includes('Rendax')));
  assert.ok(f.appliedRules.some(rule=>rule.includes('Moritoi Ancients')));
  near(f.expectedDamage,expected);
  const later=next(used,'fight',3,'p2',5);
  near(mean(later,w,false,'galatus'),mean(s,w,false,'galatus'));
});
test('Dacatarai and Moritoi rerolls of one never compound on the same Dreadnought',()=>{
  const s=combat('fight','Infantry');
  s.armyRosters.p1.detachments=['Might of the Moritoi'];
  Object.assign(unit(s,'galatus'),{startingStrength:1,currentStrength:1,startingWounds:12,wounds:5});
  const w=weapon(),used=clone(spend(s,'Dacatarai','galatus'));
  const actual=getExpectedDamage(args(used,w,false,'galatus'));
  assert.equal(actual.hitReroll,'ones');assert.equal(actual.woundReroll,'ones');
  near(mean(used,w,false,'galatus'),mean(s,w,false,'galatus'));
  near(actual.expectedDamage,mean(used,w,false,'galatus'));
  const strong=weapon('melee',{hitReroll:'failed',twinLinked:true});
  const upgraded=getExpectedDamage(args(used,strong,false,'galatus'));
  assert.equal(upgraded.hitReroll,'failed');assert.equal(upgraded.woundReroll,'failed');
});
