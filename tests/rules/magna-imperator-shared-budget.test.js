import test from 'node:test';
import assert from 'node:assert/strict';
import {getFormationAttackDistribution} from '../../src/rules/formation-attack-distribution.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const batch=(extra={},effects=['magna-imperator'],target={characteristics:{toughness:4,save:7}})=>({attacker:{characteristics:{weaponSkill:4,ballisticSkill:4},combatRules:{effects}},target,weapon:{type:'melee',characteristics:{attacks:1,skill:4,strength:4,ap:0,damage:1,...extra}}});
// Independent literal die recursion for one attack in each batch, no saves.
// Failed rerolls consume the allowance even when they fail again.
function enumerate(count){
 let rows=[{d:0,h:true,w:true,p:1}];
 for(let i=0;i<count;i++){
  const next=[];
  for(const r of rows)for(let h=1;h<=6;h++){
   const retryH=h<4&&r.h;
   for(const hh of retryH?[1,2,3,4,5,6]:[h]){
    const p=r.p/6/(retryH?6:1),leftH=r.h&&!retryH;
    if(hh<4){next.push({...r,h:leftH,p});continue;}
    for(let w=1;w<=6;w++){
     const retryW=w<4&&r.w;
     for(const ww of retryW?[1,2,3,4,5,6]:[w])
       next.push({d:r.d+Number(ww>=4),h:leftH,w:r.w&&!retryW,p:p/6/(retryW?6:1)});
    }
   }
  }
  rows=next;
 }
 const out=new Map();for(const r of rows)out.set(r.d,(out.get(r.d)??0)+r.p);
 return {out,h:rows.reduce((n,r)=>n+(r.h?0:r.p),0),w:rows.reduce((n,r)=>n+(r.w?0:r.p),0)};
}
test('two separate weapons share exactly one Hit and one Wound reroll across their batches',()=>{
 const b=batch(),a=getFormationAttackDistribution([b,b]),ref=enumerate(2);
 near(a.totalProbability,1);for(const o of a.outcomes)near(o.probability,ref.out.get(o.damage)??0);
 near(a.hitRerollUsedProbability,ref.h);near(a.woundRerollUsedProbability,ref.w);
 assert.ok(a.expectedDamage<2*getDamageOutcomeDistribution(b).expectedDamage);
 assert.ok(a.expectedDamage>2*getDamageOutcomeDistribution(batch({},[])).expectedDamage);
});
test('single batch unchanged; unused rerolls carry past Torrent and full automatic rerolls',()=>{
 for(const extra of [{},{attacks:'D3',lethalHits:true,sustainedHits:1},{torrent:true},{twinLinked:true},{devastatingWounds:true}]){
  const b=batch(extra),a=getFormationAttackDistribution([b]),d=getDamageOutcomeDistribution(b);
  near(a.totalProbability,1);near(a.expectedDamage,d.expectedDamage);
  near(a.expectedDamage,getExpectedDamage(b).expectedDamage);
 }
 const first=batch({hitReroll:'failed',twinLinked:true});
 const second=batch();
 const a=getFormationAttackDistribution([first,second]);
 near(a.expectedDamage,getDamageOutcomeDistribution(first).expectedDamage+getDamageOutcomeDistribution(second).expectedDamage);
 near(getFormationAttackDistribution([first]).hitRerollUsedProbability,0);
 near(getFormationAttackDistribution([first]).woundRerollUsedProbability,0);
});
test('shared formation budget crosses attached members and targets without double-counting; separate activations reset',()=>{
 const leader=batch({damage:2}),bodyguard=batch({damage:3},['magna-imperator'],{characteristics:{toughness:5,save:5}});
 leader.attacker.combatRules.formationRootId='allarus';bodyguard.attacker.combatRules.formationRootId='allarus';
 const before=JSON.stringify([leader,bodyguard]);
 const together=getFormationAttackDistribution([leader,bodyguard]);
 const separate=getFormationAttackDistribution([leader]).expectedDamage+getFormationAttackDistribution([bodyguard]).expectedDamage;
 assert.ok(together.expectedDamage<separate);near(together.totalProbability,1);
 assert.equal(JSON.stringify([leader,bodyguard]),before);
 const capped=getFormationAttackDistribution([leader,bodyguard],{damageCap:2});
 assert.ok(capped.outcomes.every(o=>o.damage<=2));near(capped.totalProbability,1);
});
test('non-Magna profiles have independent ordinary rerolls and cannot consume the shared allowance',()=>{
 const a=batch({hitReroll:'ones',woundReroll:'ones'},[]),b=batch();
 const combined=getFormationAttackDistribution([a,b]);
 near(combined.expectedDamage,getDamageOutcomeDistribution(a).expectedDamage+getDamageOutcomeDistribution(b).expectedDamage);
 near(getFormationAttackDistribution([a]).hitRerollUsedProbability,0);
 near(getFormationAttackDistribution([a]).woundRerollUsedProbability,0);
});
