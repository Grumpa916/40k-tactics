import {getAttachedAllocationForecast} from './attached-allocation-forecast.js';
import {getUniformAllocationDistribution} from './damage-outcome-distribution.js';
const unknown=reason=>({available:false,reason});
const add=(map,key,p)=>{if(p>0)map.set(key,(map.get(key)??0)+p);};
// One activation, ordered legal identical-attack pools, confirmed uniform
// bodyguards and one character. Unit-wide recorded effects persist through
// the activation; live surviving keywords and Toughness change between pools.
// Blast uses the number of models at Select Targets (24.05).
export function getAttachedWeaponSequenceDistribution({bodyguard,leader,bodyguardWoundsPerModel,batches}={}){
 const bw=bodyguard?.wounds,lw=leader?.wounds,per=bodyguardWoundsPerModel;
 if(!Number.isInteger(per)||per<1||!Number.isInteger(bw)||bw<0||!Number.isInteger(lw)||lw<0||bw+lw<1||bw+lw>40)
   return unknown('Confirmed attached wound capacity within 40 wounds required.');
 const bm=Math.ceil(bw/per);
 if(bodyguard.modelCount!==bm||leader.modelCount!==Number(lw>0)||bm>10)
   return unknown('Confirmed uniform bodyguard and single character required.');
 if(!Array.isArray(batches)||!batches.length||batches.length>6||batches.some(b=>!b.attacker||!b.weapon?.characteristics||b.weapon.quantityUncertain))
   return unknown('One to six confirmed legal weapon pools required.');
 if(new Set(batches.map(b=>b.weapon.type)).size!==1)return unknown('Do not combine Shooting and Fight in one activation.');
 const roots=new Set(batches.map(b=>b.attacker.combatRules?.formationRootId).filter(Boolean));
 if(roots.size>1)return unknown('One formation activation required.');
 const magna=batches.filter(b=>b.attacker.combatRules?.effects?.includes('magna-imperator'));
 const flags=k=>new Set(magna.map(b=>b.attacker.combatRules.magnaImperatorBudget?.[k]!==false));
 const h=flags('hit'),w=flags('wound');
 if(h.size>1||w.size>1)return unknown('Conflicting shared reroll budgets.');
 const saveCounts=[...(bw?[bodyguard.characteristics?.saveRerollCount??null]:[]),...(lw?[leader.characteristics?.saveRerollCount??null]:[])];
 if(new Set(saveCounts).size>1||batches.some(b=>b.weapon.characteristics.saveRerollCount!=null||b.weapon.characteristics.saveReroll!=null))
   return unknown('Distinct member or weapon-specific save rerolls need separate budget review.');
 const saveBudget=saveCounts[0];
 if(saveBudget!=null&&(!Number.isInteger(saveBudget)||saveBudget<0||saveBudget>4))return unknown('Unsupported attached shared save reroll budget.');
 const selectionModelCount=bm+Number(lw>0),key=(b,l,h,w,s)=>[b,l,Number(h),Number(w),s].join(':');
 let states=new Map([[key(bw,lw,h.has(true),w.has(true),saveBudget??0),1]]);
 const withBudget=(unit,save)=>saveBudget==null?unit:{...unit,characteristics:{...unit.characteristics,saveRerollCount:save}};
 // Bound the number of separate dynamic-programming solves before rendering.
 let solves=0;
 for(const batch of batches){
   const next=new Map();
   for(const [k,p] of states){
     if(!p)continue;
     const [b,l,hit,wound,save]=k.split(':').map(Number);
     if(!b&&!l){add(next,k,p);continue;}
     if(++solves>160)return unknown('Attached sequence exceeds supported tablet workload.');
     const attacker={...batch.attacker,combatRules:{...batch.attacker.combatRules,magnaImperatorBudget:{hit:!!hit,wound:!!wound}}};
     let rows;
     if(b&&l){
       const r=getAttachedAllocationForecast({attacker,bodyguard:{...withBudget(bodyguard,save),wounds:b,modelCount:Math.ceil(b/per)},
         leader:{...withBudget(leader,save),wounds:l},weapon:batch.weapon,bodyguardWoundsPerModel:per,bodyguardModels:Math.ceil(b/per),
         selectionModelCount,trackLimitedRerolls:true});
       if(!r.available)return r;
       if(batch.precision===true&&!r.precision)return unknown('Requested Precision scenario is unavailable.');
       rows=(batch.precision===true?r.precision:r.normal).budgetOutcomes;
     }else{
       const survivor=b?bodyguard:leader,remaining=b||l,models=b?Math.ceil(b/per):1;
       // Retain unit-wide effects already attached for this activation but
       // the surviving member's own Toughness and keywords drive new rolls.
       const target={...withBudget(survivor,save),wounds:remaining,modelCount:selectionModelCount,cleaveSelectionModelCount:selectionModelCount};
       const r=getUniformAllocationDistribution({attacker,target,weapon:batch.weapon,woundsPerModel:b?per:Math.max(1,lw),
         modelCount:models,trackLimitedRerolls:true});
       if(!r.available)return r;
       rows=r.budgetOutcomes.map(o=>({...o,bodyguardWounds:b?o.remainingWounds:0,leaderWounds:l?o.remainingWounds:0}));
     }
     for(const o of rows)add(next,key(o.bodyguardWounds,o.leaderWounds,hit&&!o.hitSpent,wound&&!o.woundSpent,save-(o.saveSpent??0)),p*o.probability);
   }
   states=next;
 }
 const totals=new Map();let expectedSaveRerollsUsed=0;
 for(const [k,p] of states){const [b,l,h,w,s]=k.split(':').map(Number);add(totals,b+':'+l,p);expectedSaveRerollsUsed+=p*((saveBudget??0)-s);}
 const outcomes=[...totals].map(([k,probability])=>{
   const [bodyguardWounds,leaderWounds]=k.split(':').map(Number);
   return {bodyguardWounds,leaderWounds,remainingWounds:bodyguardWounds+leaderWounds,
     remainingModels:Math.ceil(bodyguardWounds/per)+Number(leaderWounds>0),damage:bw+lw-bodyguardWounds-leaderWounds,probability};
 });
 const totalProbability=outcomes.reduce((s,o)=>s+o.probability,0);
 if(!Number.isFinite(totalProbability)||Math.abs(totalProbability-1)>1e-6)return unknown('Invalid attached sequence probability mass.');
 const mean=fn=>outcomes.reduce((s,o)=>s+fn(o)*o.probability,0);
 return {available:true,model:'attached-sequential-pools',outcomes,totalProbability,expectedSaveRerollsUsed,expectedDamage:mean(o=>o.damage),
   destructionProbability:mean(o=>Number(!o.remainingWounds)),bodyguardDestructionProbability:mean(o=>Number(!o.bodyguardWounds)),
   leaderDestructionProbability:mean(o=>Number(!o.leaderWounds)),
   assumption:'Ordered legal pools, normal bodyguard-first unless conditional Precision selected, shared limited rerolls, unchanged target-selection range context.'};
}
