import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {recordRulesReminderUse} from '../../src/engine/rules-reminder-transitions.js';
import {recordCustodesKatahUse} from '../../src/engine/custodes-katah-transitions.js';
import {getDatasheetWeaponOptions,getProbabilisticUnitProfile,getCombatFormationWeaponOptions} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';

const clone=s=>JSON.parse(JSON.stringify(s));
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8,`${a} != ${b}`);
const unit=(s,id)=>s.units.find(u=>u.id===id);
const p=(s,id)=>getProbabilisticUnitProfile(s,unit(s,id));
const use=(s,choice)=>recordRulesReminderUse(s,{playerId:'p1',unitId:'trajann',ruleId:'moment-shackle',choice});
function battle(phase='fight',activePlayer='p1'){
  const s=custodesReminderState({phase,activePlayer});
  Object.assign(s.battle,{round:2,firstPlayerId:'p1'});
  s.turn=activePlayer==='p1'?3:4;
  s.armyRosters.p1.detachment=null;
  s.armyRosters.p1.detachments=[];
  const roster=s.armyRosters.p1.units;
  roster.find(u=>u.id==='r-trajann').attachedToBodyguardId='r-allarus';
  roster.find(u=>u.id==='r-wardens').attachedLeaderIds=[];
  roster.find(u=>u.id==='r-allarus').attachedLeaderIds=['r-trajann'];
  unit(s,'marine').keywords=['Vehicle'];
  unit(s,'marine').profile.characteristics.toughness=10;
  return s;
}
const axe=s=>getDatasheetWeaponOptions(s,unit(s,'trajann'),{type:'melee'}).find(w=>/watcher/i.test(w.name));
const gun=s=>getDatasheetWeaponOptions(s,unit(s,'trajann'),{type:'ranged'})[0];
const weapon=(name='Other melee weapon',type='melee')=>({name,type,characteristics:{attacks:6,skill:2,strength:12,ap:-3,damage:4,range:24}});
const args=(s,w,attacker='trajann',target='marine')=>({attacker:p(s,attacker),target:p(s,target),weapon:w});
const mean=(s,w,attacker='trajann',target='marine')=>getDamageOutcomeDistribution(args(s,w,attacker,target)).expectedDamage;
function later(s,phase='shooting',turn=s.turn+1){
  const n=clone(s);n.phase=phase;n.turn=turn;n.history.push({type:'turn.phase_changed',payload:{phase}});return n;
}
test('Moment Shackle offensive choice gives exactly 9 Watcher Axe attacks in both damage engines and live forecast',()=>{
  const s=battle(),w=axe(s);assert.ok(w);assert.equal(Number(w.characteristics.attacks),6);
  const n=clone(use(s,'attacks'));
  const base=getExpectedDamage(args(s,w)),actual=getExpectedDamage(args(n,w));
  assert.equal(actual.attacks,9);
  near(actual.expectedDamage,base.expectedDamage*1.5);
  near(mean(n,w),actual.expectedDamage);
  const forecast=getAttackDamageForecast(n,{attackerId:'trajann',targetId:'marine',weapon:w});
  assert.ok(forecast);near(forecast.expectedDamage,actual.expectedDamage);
  assert.ok(forecast.appliedRules.some(r=>r.includes('Moment Shackle')));
  const formation=getCombatFormationWeaponOptions(n,unit(n,'allarus'),{type:'melee'});
  const own=formation.find(w=>w.sourceUnitId==='trajann'&&/watcher/i.test(w.name));
  assert.ok(own);
  const attached=getAttackDamageForecast(n,{attackerId:'allarus',targetId:'marine',weapon:own});
  assert.ok(attached);near(attached.expectedDamage,actual.expectedDamage);
  near(mean(n,axe(n)),actual.expectedDamage);
  near(mean(n,w),actual.expectedDamage);
});
test('Offensive Shackle is specific to bearer and Axe, expires at phase boundary and cannot be spent twice',()=>{
  const s=battle(),n=use(s,'attacks'),w=axe(s);
  near(mean(n,gun(s)),mean(s,gun(s)));
  near(mean(n,weapon()),mean(s,weapon()));
  near(mean(n,w,'allarus'),mean(s,w,'allarus'));
  near(mean(later(n,'fight'),w),mean(s,w));
  near(mean(later(n,'shooting',n.turn),w),mean(s,w));
  assert.throws(()=>use(n,'save'));
  assert.throws(()=>use(later(n,'fight'),'attacks'));
  assert.deepEqual(n.commandPoints,s.commandPoints);
});
test('Defensive Shackle improves only allocated Trajann save; no Axe increase, reload and expiry',()=>{
  for(const [phase,activePlayer] of [['shooting','p2'],['fight','p1'],['fight','p2']]){
    const s=battle(phase,activePlayer),n=clone(use(s,'save'));
    const w=weapon('Incoming',phase==='fight'?'melee':'ranged');
    const plain=getExpectedDamage(args(s,w,'marine','trajann')),buff=getExpectedDamage(args(n,w,'marine','trajann'));
    assert.ok(buff.expectedDamage<plain.expectedDamage);
    near(buff.expectedDamage,plain.expectedDamage*2/3);
    near(mean(n,w,'marine','trajann'),buff.expectedDamage);
    near(mean(n,w,'marine','allarus'),mean(s,w,'marine','allarus'));
    near(mean(n,axe(s)),mean(s,axe(s)));
    near(mean(later(n,phase),w,'marine','trajann'),mean(s,w,'marine','trajann'));
    assert.throws(()=>use(n,'attacks'));
  }
});
test('Moment Shackle on attached Trajann combines with recorded Rendax on Allarus only during the same phase',()=>{
  const s=battle(),w=axe(s),n=use(s,'attacks');
  const used=recordCustodesKatahUse(n,{playerId:'p1',unitId:'allarus',katahName:'Rendax'});
  const expected=mean(s,{...w,characteristics:{...w.characteristics,attacks:9,lethalHits:true}});
  near(mean(used,w),expected);
  const f=getAttackDamageForecast(used,{attackerId:'trajann',targetId:'marine',weapon:w});
  assert.ok(f);assert.ok(f.appliedRules.some(r=>r.includes('Rendax')));assert.ok(f.appliedRules.some(r=>r.includes('Moment Shackle')));
  near(f.expectedDamage,expected);
});
test('Moment Shackle rejects a late activation and invalid choice without spending resources',()=>{
  const s=battle(),n=clone(s);
  n.history.push({type:'fight.unit_activated',payload:{unitId:'marine',round:2,turn:3}});
  const before=JSON.stringify(n);assert.throws(()=>use(n,'attacks'));assert.equal(JSON.stringify(n),before);
  assert.throws(()=>use(s,'both'));assert.deepEqual(s.history,[]);
});

test('standalone Trajann receives both Moment Shackle options without bodyguard leakage',()=>{
  for(const choice of ['attacks','save']){
    const s=battle();
    const roster=s.armyRosters.p1.units;
    roster.find(u=>u.id==='r-trajann').attachedToBodyguardId=null;
    roster.find(u=>u.id==='r-allarus').attachedLeaderIds=[];
    const n=use(s,choice),w=axe(s),incoming=weapon('Incoming');
    const f=getAttackDamageForecast(n,{attackerId:'trajann',targetId:'marine',weapon:w});
    assert.ok(f);near(f.expectedDamage,mean(n,w));
    near(mean(n,w),mean(s,w)*(choice==='attacks'?1.5:1));
    near(mean(n,incoming,'marine','trajann'),mean(s,incoming,'marine','trajann')*(choice==='save'?2/3:1));
    near(mean(n,incoming,'marine','allarus'),mean(s,incoming,'marine','allarus'));
    near(mean(later(n,'fight'),w),mean(s,w));
    assert.deepEqual(n.commandPoints,s.commandPoints);
  }
});
