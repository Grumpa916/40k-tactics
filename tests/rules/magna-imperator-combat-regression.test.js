import test from 'node:test';
import assert from 'node:assert/strict';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {getRecordedCombatRules} from '../../src/rules/recorded-combat-rules.js';
import {getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const args=(extra={},effects=['magna-imperator'])=>({
  attacker:{characteristics:{weaponSkill:4,ballisticSkill:4},combatRules:{effects}},
  target:{characteristics:{toughness:4,save:7},keywords:['Infantry']},
  weapon:{type:'melee',characteristics:{attacks:2,skill:4,strength:4,ap:0,damage:1,...extra}}
});
function check(a,expected){
  const mean=getExpectedDamage(a),dist=getDamageOutcomeDistribution(a);
  near(dist.totalProbability,1);near(mean.expectedDamage,dist.expectedDamage);
  if(expected!=null)near(dist.expectedDamage,expected);
  for(const x of dist.outcomes)assert.ok(x.probability>=0);
  return dist;
}

// Independent literal D6 enumeration: reroll matching original dice first,
// then one untouched failed die. Track criticals explicitly.
function rollBatch(count,threshold,crit,mode,limited){
  let states=[{hits:[],eligible:-1,p:1}];
  for(let i=0;i<count;i++){
    const next=[];
    for(const s of states)for(let d=1;d<=6;d++){
      const auto=mode==='ones'?d===1:mode==='failed'?d<Math.min(threshold,crit):false;
      const values=auto?[1,2,3,4,5,6]:[d];
      for(const v of values)next.push({hits:[...s.hits,v],eligible:!auto&&d<Math.min(threshold,crit)&&s.eligible===-1?i:s.eligible,p:s.p/6/values.length});
    }
    states=next;
  }
  const out=new Map();
  for(const s of states){
    const dice=limited&&s.eligible!==-1?[1,2,3,4,5,6]:[null];
    for(const d of dice){
      const vals=[...s.hits];if(d!=null)vals[s.eligible]=d;
      const success=vals.filter(v=>v>=Math.min(threshold,crit)).length;
      const critical=vals.filter(v=>v>=crit).length;
      const key=success+':'+critical;
      out.set(key,(out.get(key)??0)+s.p/dice.length);
    }
  }
  return [...out].map(([key,p])=>({success:Number(key.split(':')[0]),critical:Number(key.split(':')[1]),p}));
}
function independent(extra,{hitMode='none',woundMode='none',hitTarget=4,woundTarget=4,woundCritical=6}={}){
  const out=new Map(),count=extra.attacks??2;
  const hitRows=extra.torrent?[{success:count,critical:0,p:1}]:rollBatch(count,hitTarget,6,hitMode,true);
  for(const h of hitRows){
    const lethal=extra.lethalHits?h.critical:0;
    const normal=h.success-lethal+h.critical*(extra.sustainedHits??0);
    for(const w of rollBatch(normal,woundTarget,woundCritical,woundMode,true)){
      const d=lethal+w.success;out.set(d,(out.get(d)??0)+h.p*w.p);
    }
  }
  return out;
}
function compare(a,reference){
  const dist=check(a),out=new Map(dist.outcomes.map(x=>[x.damage,x.probability]));
  for(const d of new Set([...out.keys(),...reference.keys()]))near(out.get(d)??0,reference.get(d)??0);
}
test('Magna single attack: one Hit and one Wound reroll increases 4+/4+ probability from 1/4 to 9/16',()=>{
  check(args({attacks:1},[]),1/4);check(args({attacks:1}),9/16);
  compare(args(),independent({}));
});
test('Captain-General and Moritoi rerolls of one leave untouched failed 2s/3s eligible, never failed rerolled 1s',()=>{
  const reference=independent({},{hitMode:'ones',woundMode:'ones'});
  for(const effect of ['captain-general-aura','moritoi-hit-ones']){
    const effects=effect==='moritoi-hit-ones'?[effect,'moritoi-wound-ones','magna-imperator']:[effect,'magna-imperator'];
    compare(args({},effects),reference);
    assert.ok(check(args({},effects)).expectedDamage>check(args({},effects.filter(e=>e!=='magna-imperator'))).expectedDamage);
  }
});
test('full rerolls and 2+ rerolls of ones already cover all failures',()=>{
  const extra={hitReroll:'failed',twinLinked:true};
  near(check(args(extra)).expectedDamage,check(args(extra,[])).expectedDamage);
  const two={skill:2,strength:8,hitReroll:'ones',woundReroll:'ones'};
  near(check(args(two)).expectedDamage,check(args(two,[])).expectedDamage);
});
test('limited hit rerolls generate criticals, including Rendax and Sustained Hits, without chaining',()=>{
  for(const extra of [{attacks:1,lethalHits:true},{attacks:1,sustainedHits:1},{attacks:1,lethalHits:true,sustainedHits:1}]){
    compare(args(extra),independent(extra));
  }
  const extra={attacks:1,lethalHits:true};
  const rendax=args({attacks:1},['magna-imperator','katah-rendax']);rendax.target.keywords=['Vehicle'];
  compare(rendax,independent(extra));
});
test('random attack counts, Torrent, Anti, devastating wounds and zero attacks remain normalized',()=>{
  const d=check(args({attacks:'D3'}));
  near(d.expectedDamage,[1,2,3].reduce((sum,n)=>sum+check(args({attacks:n})).expectedDamage,0)/3);
  compare(args({torrent:true}),independent({torrent:true}));
  check(args({attacks:0}),0);
  const anti=args({attacks:1,anti:[{keyword:'infantry',threshold:3}],devastatingWounds:true});
  anti.target.characteristics.save=2;
  check(anti);
});
test('actual roster Magna Imperator and Dacatarai effects apply to the same weapon forecast',()=>{
  const s=custodesReminderState({phase:'fight',activePlayer:'p2'});
  s.armyRosters.p1.detachments=["Emperor's Chosen"];s.armyRosters.p1.detachment="Emperor's Chosen";
  const u=s.units.find(u=>u.id==='allarus');
  s.history.push({type:'custodes.katah_expended',payload:{unitId:u.id,playerId:'p1',katahName:'Dacatarai',phase:'fight',round:s.battle.round,turn:s.turn}});
  const rules=getRecordedCombatRules(s,u);
  assert.ok(rules.effects.includes('magna-imperator'));assert.ok(rules.effects.includes('katah-dacatarai'));
  const a=args({},rules.effects);check(a);
  const sister=s.units.find(u=>u.id==='prosecutors');
  assert.ok(!getProbabilisticUnitProfile(s,sister).combatRules.effects.includes('magna-imperator'));
});
