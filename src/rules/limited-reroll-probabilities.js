import {getRollSuccessProbabilities} from './attack-roll-probabilities.js';

// A limited reroll is reserved for an original failed die that has not
// already been rerolled. Policy: rescue one failure, never fish for criticals.
// A weapon forecast assumes the unit's two limited rerolls remain available.
export function rollStage(successTarget,criticalTarget,reroll,singleReroll){
  const raw=getRollSuccessProbabilities({successTarget,criticalTarget});
  const base=getRollSuccessProbabilities({successTarget,criticalTarget,reroll});
  const eligibleFailure=singleReroll
    ? (base.reroll==='failed'?0:base.reroll==='ones'?Math.max(0,Math.min(successTarget,criticalTarget)-2)/6:raw.failure)
    : 0;
  return {raw,base,eligibleFailure};
}

export function limitedOpportunity(count,stage){
  return 1-Math.pow(1-stage.eligibleFailure,count);
}

export function stageMeans(count,stage){
  const opportunity=limitedOpportunity(count,stage);
  return {success:count*stage.base.success+opportunity*stage.raw.success,
    critical:count*stage.base.critical+opportunity*stage.raw.critical};
}

// Hit-count distribution, not damage. Track a boolean for whether at least
// one untouched failed die is available. The fresh die is rolled only once,
// after the original batch; any failures on rerolled dice are ineligible.
export function hitCountOutcomes(count,profile,stage,trackSpent=false){
  if(profile.torrent)return [{normalHits:count,lethalHits:0,probability:1,...(trackSpent?{hitSpent:false}:{})}];
  const criticalNormal=(profile.lethalHits?0:1)+(profile.sustainedHits??0);
  const criticalLethal=profile.lethalHits?1:0;
  const add=(map,n,l,eligible,p)=>{
    if(p<=0)return;
    const key=n+':'+l+':'+Number(eligible);
    const prior=map.get(key);
    if(prior)prior.probability+=p;
    else map.set(key,{normalHits:n,lethalHits:l,eligible,probability:p});
  };
  let current=new Map();
  add(current,0,0,false,1);
  const advance=(map,row,roll,eligibleFailure)=>{
    const {normalHits:n,lethalHits:l,eligible,probability:p}=row;
    add(map,n+1,l,eligible,p*roll.nonCritical);
    add(map,n+criticalNormal,l+criticalLethal,eligible,p*roll.critical);
    add(map,n,l,eligible,p*Math.max(0,roll.failure-eligibleFailure));
    add(map,n,l,true,p*eligibleFailure);
  };
  for(let i=0;i<count;i++){
    const next=new Map();
    for(const row of current.values())advance(next,row,stage.base,stage.eligibleFailure);
    current=next;
  }
  const final=new Map(),spent=new Map();
  for(const row of current.values()){
    const available=row.eligible;
    const clean={...row,eligible:false};
    if(available)advance(trackSpent?spent:final,clean,stage.raw,0);
    else add(final,clean.normalHits,clean.lethalHits,false,clean.probability);
  }
  return trackSpent?[...[...final.values()].map(row=>({...row,hitSpent:false})),...[...spent.values()].map(row=>({...row,hitSpent:true}))]:[...final.values()];
}

export function attackCountValues(attacks){
  if(Number.isInteger(attacks)&&attacks>=0)return [[attacks,1]];
  const match=typeof attacks==='string'&&/^(\d*)D([36])(?:\+(\d+))?$/.exec(attacks);
  if(!match)throw new RangeError('Unsupported attack-count dice expression.');
  const count=Number(match[1]||1),sides=Number(match[2]);
  let distribution=new Map([[Number(match[3]||0),1]]);
  for(let i=0;i<count;i++){
    const next=new Map();
    for(const [a,p] of distribution)for(let die=1;die<=sides;die++)
      next.set(a+die,(next.get(a+die)??0)+p/sides);
    distribution=next;
  }
  return [...distribution];
}
