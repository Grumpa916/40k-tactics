import {getAllocationInputs} from './damage-outcome-distribution.js';
import {buildAttackProfile} from './combat-profile.js';
import {getContextualWeaponProfile} from './contextual-weapon-abilities.js';
import {getWoundLossValues} from './damage-mitigation.js';

const unknown=reason=>({available:false,reason});
const add=(map,key,p)=>{if(p>0)map.set(key,(map.get(key)??0)+p);};
const positive=n=>Number.isInteger(n)&&n>0;

// One identical attack pool: roll wounds using Bodyguard Toughness, then
// process the actual sorted save faces across allocation groups (05.03/05.04).
// Do not independently roll a fresh saving throw after a group is destroyed.
export function getAttachedAllocationForecast({attacker,bodyguard,leader,weapon,bodyguardWoundsPerModel,bodyguardModels,selectionModelCount=bodyguardModels+1,trackLimitedRerolls=false}={}){
  const bw=bodyguard?.wounds,lw=leader?.wounds;
  if(!positive(bodyguardWoundsPerModel)||!positive(bodyguardModels)||!positive(bw)||!positive(lw)||
    bw>bodyguardWoundsPerModel*bodyguardModels||bw<=(bodyguardModels-1)*bodyguardWoundsPerModel||
    leader?.modelCount!==1||bodyguardModels>10||bw+lw>100)
    return unknown('A uniform living bodyguard and one confirmed character are required.');
  if(attacker?.combatRules?.effects?.includes('tyranid-hyper-adaptation-hive-predators'))
    return unknown('Critical-only Precision requires separate attack pools.');
  const keywords=[...new Set([...(bodyguard.keywords??[]),...(leader.keywords??[])])];
  const target={...bodyguard,keywords,modelCount:selectionModelCount,wounds:bw+lw};
  const args={attacker,target,weapon,trackLimitedRerolls};
  const inputs=getAllocationInputs(args);
  if(!inputs.available)return inputs;
  const {profile,woundCounts,woundBudgetCounts}=inputs;
  if([...woundCounts].some(([n,p])=>p>0&&n>24))return unknown('Attached allocation exceeds the supported wound-roll count.');
  const allocatedLeader={...leader,keywords,modelCount:target.modelCount,
    characteristics:{...leader.characteristics,toughness:bodyguard.characteristics.toughness,cover:bodyguard.characteristics.cover}};
  const lp=getContextualWeaponProfile({attacker,target:allocatedLeader,profile:buildAttackProfile({attacker,target:allocatedLeader,weapon})});
  // Hit/wound modifiers are resolved for the formation, not chosen by
  // allocation. Withhold if member-specific effects disagree in that stage.
  const attackKeys=['attacks','strength','toughness','hitTarget','hitModifier','woundModifier','hitReroll','woundReroll','singleHitReroll','singleWoundReroll','lethalHits','sustainedHits','criticalWoundTarget','devastatingWounds','ignoreHitModifiers'];
  if(attackKeys.some(k=>profile[k]!==lp[k]))return unknown('Member-specific hit/wound effects require separate attack-pool review.');
  if([profile,lp].some(p=>p.devastatingWounds||p.saveRerollCount!=null||p.saveReroll!=='none'))
    return unknown('Devastating Wounds and save rerolls require separate sorted-save review.');
  function group(p,unit){
    const mod=p.saveModifier;
    const armour=Math.min(7,Math.max(2,p.save-p.ap+Math.min(1,Math.max(-1,mod))));
    const threshold=Math.min(armour,p.invulnerableSave??7);
    return {threshold,losses:getWoundLossValues(p)};
  }
  const bg=group(profile,bodyguard),lg=group(lp,leader);
  // Binomial number of remaining dice showing the current face given that
  // earlier faces were exhausted. This preserves the order of a single pool.
  const bins=new Map();
  function counts(n,face){
    const key=n+':'+face;if(bins.has(key))return bins.get(key);
    if(face===6)return [[n,1]];
    const p=1/(7-face),q=1-p;let probability=q**n;
    const rows=[[0,probability]];
    for(let k=1;k<=n;k++){probability*=((n-k+1)/k)*(p/q);rows.push([k,probability]);}
    bins.set(key,rows);return rows;
  }
  function scenario(precision){
    const result=new Map(),memo=new Map();
    function resolve(face,n,b,l){
      if(n===0||(!b&&!l)||face>6)return new Map([[b+':'+l,1]]);
      const key=[face,n,b,l].join(':');if(memo.has(key))return memo.get(key);
      const out=new Map(),layers=[new Map([[b+':'+l,1]])];
      for(const [k,p] of counts(n,face)){
        while(layers.length<=k){
          const next=new Map();
          for(const [state,weight] of layers.at(-1)){
            const [bb,ll]=state.split(':').map(Number);
            if(!bb&&!ll){add(next,state,weight);continue;}
            const character=ll>0&&(precision||bb===0),g=character?lg:bg;
            if(face>=g.threshold){add(next,state,weight);continue;}
            const hp=character?ll:(bb-1)%bodyguardWoundsPerModel+1;
            for(const [loss,q] of g.losses){
              const removed=Math.min(hp,loss);
              add(next,(bb-(character?0:removed))+':'+(ll-(character?removed:0)),weight*q);
            }
          }
          layers.push(next);
        }
        for(const [state,q] of layers[k]){
          const [bb,ll]=state.split(':').map(Number);
          for(const [end,r] of resolve(face+1,n-k,bb,ll))add(out,end,p*q*r);
        }
      }
      memo.set(key,out);return out;
    }
    for(const [n,p] of woundCounts)if(p>0)
      for(const [key,q] of resolve(1,n,bw,lw))add(result,key,p*q);
    let budgetOutcomes;
    if(trackLimitedRerolls){
      const budget=new Map();
      for(const [key,p] of woundBudgetCounts){
        if(p<=0)continue;
        const [n,h,w]=key.split(':').map(Number);
        for(const [state,q] of resolve(1,n,bw,lw))add(budget,state+':'+h+':'+w,p*q);
      }
      budgetOutcomes=[...budget].map(([key,probability])=>{
        const [bodyguardWounds,leaderWounds,h,w]=key.split(':').map(Number);
        return {bodyguardWounds,leaderWounds,hitSpent:!!h,woundSpent:!!w,probability};
      });
    }
    const outcomes=[...result].map(([key,probability])=>{
      const [bodyguardWounds,leaderWounds]=key.split(':').map(Number);
      return {bodyguardWounds,leaderWounds,remainingModels:Math.ceil(bodyguardWounds/bodyguardWoundsPerModel)+Number(leaderWounds>0),
        damage:bw+lw-bodyguardWounds-leaderWounds,probability};
    });
    const totalProbability=outcomes.reduce((s,o)=>s+o.probability,0);
    if(!Number.isFinite(totalProbability)||Math.abs(totalProbability-1)>1e-6)throw Error('Invalid formation distribution.');
    const mean=fn=>outcomes.reduce((s,o)=>s+fn(o)*o.probability,0);
    return {outcomes,totalProbability,...(trackLimitedRerolls?{budgetOutcomes}:{}),expectedDamage:mean(o=>o.damage),
      expectedModelsDestroyed:mean(o=>bodyguardModels+1-o.remainingModels),
      destructionProbability:mean(o=>Number(!o.bodyguardWounds&&!o.leaderWounds)),
      bodyguardDestructionProbability:mean(o=>Number(!o.bodyguardWounds)),
      leaderDestructionProbability:mean(o=>Number(!o.leaderWounds))};
  }
  return {available:true,model:'attached-ordered-saves',leaderName:leader.name??'Character',
    bodyguardName:bodyguard.name??'Bodyguard',normal:scenario(false),
    ...(profile.precision?{precision:scenario(true)}:{}),
    assumption:'One identical attack pool; bodyguard Toughness; lowest saves first; one uniform bodyguard and one character. Precision conditional on visibility and selection.'};
}
