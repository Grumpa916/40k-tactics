import {getDamageOutcomeDistribution} from './damage-outcome-distribution.js';

// One formation, one combat activation, ordered legal weapon/target batches.
// Spend each Magna reroll on the first eligible failure, carry unused rolls
// forward. Never infer actual dice expenditure from recorded wound totals.
// Different activations must call this function separately.
export function getFormationAttackDistribution(batches,{damageCap=Infinity}={}){
  if(!Array.isArray(batches)||!batches.length)throw new TypeError('Provide ordered weapon batches for one formation activation.');
  const magna=batches.filter(batch=>batch.attacker?.combatRules?.effects?.includes('magna-imperator'));
  const flags=key=>new Set(magna.map(batch=>batch.attacker.combatRules.magnaImperatorBudget?.[key]!==false));
  const hits=flags('hit'),wounds=flags('wound');
  if(hits.size>1||wounds.size>1)throw new Error('Conflicting initial shared reroll budgets.');
  const hitAvailable=hits.has(true),woundAvailable=wounds.has(true);
  const saveCount=batch=>batch.target?.characteristics?.saveRerollCount??batch.target?.profile?.characteristics?.saveRerollCount??null;
  const budgets=new Set(batches.map(saveCount));
  const limitedSave=batches.some(b=>saveCount(b)!=null);
  if(batches.some(b=>b.weapon?.characteristics?.saveRerollCount!=null))throw new Error('Weapon-specific save budget requires separate review.');
  if(limitedSave&&(budgets.size!==1||new Set(batches.map(b=>b.target?.id??b.target)).size!==1))
    throw new Error('Limited save rerolls require one confirmed target and shared budget.');
  const saveBudget=limitedSave?saveCount(batches[0]):0;
  if(!Number.isInteger(saveBudget)||saveBudget<0||saveBudget>10)throw new Error('Unsupported limited save budget.');
  let rows=[{damage:0,hit:hitAvailable,wound:woundAvailable,save:saveBudget,probability:1}];
  for(const batch of batches){
    const next=new Map(),cache=new Map();
    for(const row of rows){
      const key=[Number(row.hit),Number(row.wound),row.save].join(':');
      if(!cache.has(key)){
        const attacker={...batch.attacker,combatRules:{...batch.attacker?.combatRules,
          magnaImperatorBudget:{hit:row.hit,wound:row.wound}}};
        const target=limitedSave?{...batch.target,characteristics:{...(batch.target.characteristics??batch.target.profile?.characteristics),saveRerollCount:row.save}}:batch.target;
        cache.set(key,getDamageOutcomeDistribution({...batch,attacker,target,trackLimitedRerolls:true}).budgetOutcomes);
      }
      for(const outcome of cache.get(key)){
        const probability=row.probability*outcome.probability;
        if(probability<=0)continue;
        const damage=Math.min(damageCap,row.damage+outcome.damage);
        const hit=row.hit&&!outcome.hitSpent,wound=row.wound&&!outcome.woundSpent;
        const save=row.save-(outcome.saveSpent??0);
        const k=[damage,Number(hit),Number(wound),save].join(':');
        if(next.has(k))next.get(k).probability+=probability;
        else next.set(k,{damage,hit,wound,save,probability});
      }
    }
    rows=[...next.values()];
  }
  const totals=new Map();
  for(const row of rows)totals.set(row.damage,(totals.get(row.damage)??0)+row.probability);
  const outcomes=[...totals].sort((a,b)=>a[0]-b[0]).map(([damage,probability])=>({damage,probability}));
  return {outcomes,expectedDamage:outcomes.reduce((sum,o)=>sum+o.damage*o.probability,0),
    totalProbability:outcomes.reduce((sum,o)=>sum+o.probability,0),
    hitRerollUsedProbability:rows.reduce((sum,r)=>sum+(hitAvailable&&!r.hit?r.probability:0),0),
    woundRerollUsedProbability:rows.reduce((sum,r)=>sum+(woundAvailable&&!r.wound?r.probability:0),0),
    expectedSaveRerollsUsed:rows.reduce((sum,r)=>sum+(saveBudget-r.save)*r.probability,0),
    policy:'Ordered weapon batches; use each limited reroll on first eligible failure.'};
}
