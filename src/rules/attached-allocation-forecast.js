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
  const target={...bodyguard,keywords,modelCount:selectionModelCount,cleaveSelectionModelCount:selectionModelCount,wounds:bw+lw};
  const args={attacker,target,weapon,trackLimitedRerolls,allowSpecial:true,forceSpecial:true};
  const inputs=getAllocationInputs(args);
  if(!inputs.available)return inputs;
  const {profile,jointCounts}=inputs;
  if([...jointCounts].some(([k,p])=>p>0&&k.split(':').slice(0,2).map(Number).reduce((a,b)=>a+b,0)>24)||inputs.saveBudget>4)
    return unknown('Attached allocation exceeds supported wound-roll count or save budget.');
  const allocatedLeader={...leader,keywords,modelCount:target.modelCount,cleaveSelectionModelCount:selectionModelCount,
    characteristics:{...leader.characteristics,toughness:bodyguard.characteristics.toughness,cover:bodyguard.characteristics.cover}};
  const lp=getContextualWeaponProfile({attacker,target:allocatedLeader,profile:buildAttackProfile({attacker,target:allocatedLeader,weapon})});
  // Hit/wound modifiers are resolved for the formation, not chosen by
  // allocation. Withhold if member-specific effects disagree in that stage.
  const attackKeys=['attacks','strength','toughness','hitTarget','hitModifier','woundModifier','hitReroll','woundReroll','singleHitReroll','singleWoundReroll','lethalHits','sustainedHits','criticalWoundTarget','devastatingWounds','ignoreHitModifiers'];
  if(attackKeys.some(k=>profile[k]!==lp[k]))return unknown('Member-specific hit/wound effects require separate attack-pool review.');
  const activeReroll=p=>p.saveReroll!=='none'&&p.saveRerollCount!==0;
  const rerolls=activeReroll(profile)||activeReroll(lp);
  function group(p,unit){
    const mod=p.saveModifier;
    const armour=Math.min(7,Math.max(2,p.save-p.ap+Math.min(1,Math.max(-1,mod))));
    const threshold=Math.min(armour,p.invulnerableSave??7);
    return {threshold,losses:getWoundLossValues(p),mortalLosses:getWoundLossValues({...p,damagePrevention:p.mortalDamagePrevention})};
  }
  const bg=group(profile,bodyguard),lg=group(lp,leader);
  if(rerolls&&(bg.threshold!==lg.threshold||profile.saveReroll!==lp.saveReroll||profile.saveRerollCount!==lp.saveRerollCount))
    return unknown('Different member saves or reroll budgets need an explicit sorted-save reroll policy.');
  // With the same save threshold, count failures after original-die rerolls;
  // all failed dice precede successful dice in the sorted allocation.
  const failedLayers=[new Map([['0:0',1]])];
  function failedCounts(n){
    while(failedLayers.length<=n){
      const next=new Map();
      for(const [k,p] of failedLayers.at(-1)){
        const [f,spent]=k.split(':').map(Number),r=spent<inputs.saveBudget?inputs.eligible:0;
        add(next,f+':'+spent,p*(1-inputs.fail));
        add(next,(f+1)+':'+spent,p*(inputs.fail-r));
        add(next,f+':'+(spent+1),p*r*(1-inputs.fail));
        add(next,(f+1)+':'+(spent+1),p*r*inputs.fail);
      }
      failedLayers.push(next);
    }
    return failedLayers[n];
  }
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
    const packetMemo=new Map(),budget=new Map();
    function applyPackets(n,b,l,mortal){
      if(!n||(!b&&!l))return new Map([[b+':'+l,1]]);
      const k=[n,b,l,Number(mortal)].join(':');
      if(packetMemo.has(k))return packetMemo.get(k);
      const out=new Map(),character=l>0&&(precision||b===0),g=character?lg:bg;
      const hp=character?l:(b-1)%bodyguardWoundsPerModel+1;
      for(const [loss,p] of (mortal?g.mortalLosses:g.losses)){
        if(!p)continue;
        const removed=Math.min(hp,loss);
        for(const [end,q] of applyPackets(n-1,b-(character?0:removed),l-(character?removed:0),mortal))add(out,end,p*q);
      }
      packetMemo.set(k,out);return out;
    }
    for(const [key,p] of jointCounts){
      if(!p)continue;
      const [n,m,h,w]=key.split(':').map(Number);
      const normal=new Map();
      if(rerolls){
        for(const [k,q] of failedCounts(n)){
          const [failed,spent]=k.split(':').map(Number);
          for(const [end,r] of applyPackets(failed,bw,lw,false))add(normal,end+':'+spent,q*r);
        }
      }else for(const [end,q] of resolve(1,n,bw,lw))add(normal,end+':0',q);
      for(const [k,q] of normal){
        const [b,l,spent]=k.split(':').map(Number);
        for(const [end,r] of applyPackets(m,b,l,true)){
          add(result,end,p*q*r);
          if(trackLimitedRerolls)add(budget,end+':'+h+':'+w+':'+spent,p*q*r);
        }
      }
    }
    const budgetOutcomes=trackLimitedRerolls?[...budget].map(([key,probability])=>{
      const [bodyguardWounds,leaderWounds,h,w,saveSpent]=key.split(':').map(Number);
      return {bodyguardWounds,leaderWounds,hitSpent:!!h,woundSpent:!!w,saveSpent,probability};
    }):undefined;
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
    assumption:'One identical attack pool; bodyguard Toughness; lowest saves first, then capped mortal packets. Limited rerolls supported for shared identical save threshold. Precision conditional on visibility and selection.'};
}
