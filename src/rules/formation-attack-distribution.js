import {getDamageOutcomeDistribution} from './damage-outcome-distribution.js';

// One formation, one combat activation, ordered legal weapon/target batches.
// Spend each Magna reroll on the first eligible failure, carry unused rolls
// forward. Never infer actual dice expenditure from recorded wound totals.
// Different activations must call this function separately.
export function getFormationAttackDistribution(batches,{damageCap=Infinity}={}){
  if(!Array.isArray(batches)||!batches.length)throw new TypeError('Provide ordered weapon batches for one formation activation.');
  let rows=[{damage:0,hit:true,wound:true,probability:1}];
  for(const batch of batches){
    const next=new Map(),cache=new Map();
    for(const row of rows){
      const key=Number(row.hit)+':'+Number(row.wound);
      if(!cache.has(key)){
        const attacker={...batch.attacker,combatRules:{...batch.attacker?.combatRules,
          magnaImperatorBudget:{hit:row.hit,wound:row.wound}}};
        cache.set(key,getDamageOutcomeDistribution({...batch,attacker,trackLimitedRerolls:true}).budgetOutcomes);
      }
      for(const outcome of cache.get(key)){
        const probability=row.probability*outcome.probability;
        if(probability<=0)continue;
        const damage=Math.min(damageCap,row.damage+outcome.damage);
        const hit=row.hit&&!outcome.hitSpent,wound=row.wound&&!outcome.woundSpent;
        const k=[damage,Number(hit),Number(wound)].join(':');
        if(next.has(k))next.get(k).probability+=probability;
        else next.set(k,{damage,hit,wound,probability});
      }
    }
    rows=[...next.values()];
  }
  const totals=new Map();
  for(const row of rows)totals.set(row.damage,(totals.get(row.damage)??0)+row.probability);
  const outcomes=[...totals].sort((a,b)=>a[0]-b[0]).map(([damage,probability])=>({damage,probability}));
  return {outcomes,expectedDamage:outcomes.reduce((sum,o)=>sum+o.damage*o.probability,0),
    totalProbability:outcomes.reduce((sum,o)=>sum+o.probability,0),
    hitRerollUsedProbability:rows.reduce((sum,r)=>sum+(r.hit?0:r.probability),0),
    woundRerollUsedProbability:rows.reduce((sum,r)=>sum+(r.wound?0:r.probability),0),
    policy:'Ordered weapon batches; use each limited reroll on first eligible failure.'};
}
