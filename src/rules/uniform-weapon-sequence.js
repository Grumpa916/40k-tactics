import {getUniformAllocationDistribution} from './damage-outcome-distribution.js';

const unknown=reason=>({available:false,reason});
const add=(map,key,p)=>{if(p>0)map.set(key,(map.get(key)??0)+p);};
// Caller supplies an ordered, legally selected set of attack pools against
// one confirmed homogeneous target. No live state is mutated. Preserve the
// target-selection model count for Blast in every pool in this activation.
export function getUniformWeaponSequenceDistribution({target,woundsPerModel,batches}={}){
  const initial=target?.wounds,models=target?.modelCount;
  if(!Number.isInteger(initial)||initial<1||initial>40||
    !Number.isInteger(models)||models<1||!Number.isInteger(woundsPerModel)||woundsPerModel<1||
    initial>models*woundsPerModel||initial<=(models-1)*woundsPerModel)
    return unknown('Confirmed uniform target, at most one wounded model, and no more than 40 wounds are required.');
  if(!Array.isArray(batches)||!batches.length||batches.length>6)
    return unknown('Supply one to six ordered legal weapon pools.');
  if(batches.some(b=>!b?.attacker||!b?.weapon?.characteristics||b.weapon.quantityUncertain))
    return unknown('Weapon bearer, profile or surviving weapon quantity is unconfirmed.');
  if(new Set(batches.map(b=>b.weapon.type)).size!==1)
    return unknown('One activation at a time; do not mix Shooting and Fight pools.');
  const formationIds=new Set(batches.map(b=>b.attacker?.combatRules?.formationRootId).filter(Boolean));
  if(formationIds.size>1)return unknown('Shared rerolls require weapon pools from one formation activation.');
  const magna=batches.filter(b=>b.attacker?.combatRules?.effects?.includes('magna-imperator'));
  const initialBudget=key=>new Set(magna.map(b=>b.attacker.combatRules.magnaImperatorBudget?.[key]!==false));
  const h=initialBudget('hit'),w=initialBudget('wound');
  if(h.size>1||w.size>1)return unknown('Conflicting initial shared reroll budgets.');
  const hitAvailable=h.has(true),woundAvailable=w.has(true);
  const saveBudget=target.characteristics?.saveRerollCount??target.profile?.characteristics?.saveRerollCount??null;
  if(batches.some(b=>b.weapon.characteristics.saveRerollCount!=null||b.weapon.characteristics.saveReroll!=null))
    return unknown('Weapon-specific save rerolls need a separate shared budget.');
  if(saveBudget!=null&&(!Number.isInteger(saveBudget)||saveBudget<0||saveBudget>10))
    return unknown('Unsupported initial limited save reroll budget.');
  // A conservative synchronous-work guard; variable attacks must have a
  // supported expression and a bounded maximum, including known modifiers.
  let work=0;
  for(const {weapon} of batches){
    const a=weapon.characteristics.attacks;
    const m=String(a??'').toUpperCase().match(/^(\d*)D([36])(?:\+(\d+))?$/);
    const max=Number.isInteger(a)?a:m?Number(m[1]||1)*Number(m[2])+Number(m[3]||0):NaN;
    if(!Number.isFinite(max)||max>40)return unknown('Weapon sequence exceeds supported calculation size.');
    work+=max*max;
  }
  if(work*initial*(magna.length?4:1)*(saveBudget==null?1:saveBudget+1)>30000)return unknown('Weapon sequence exceeds supported tablet calculation workload.');
  const key=(remaining,hit,wound,save)=>[remaining,Number(hit),Number(wound),save].join(':');
  let states=new Map([[key(initial,hitAvailable,woundAvailable,saveBudget??0),1]]);
  for(const {attacker,weapon,rerollLowestD3} of batches){
    const next=new Map();
    for(const [k,p] of states){
      const [remaining,hit,wound,save]=k.split(':').map(Number);
      if(!remaining){add(next,k,p);continue;}
      const source={...attacker,combatRules:{...attacker.combatRules,magnaImperatorBudget:{hit:!!hit,wound:!!wound}}};
      const projected={...target,cleaveSelectionModelCount:models,wounds:remaining,...(saveBudget!=null?{characteristics:{...(target.characteristics??target.profile?.characteristics),saveRerollCount:save}}:{})};
      const r=getUniformAllocationDistribution({attacker:source,weapon,target:projected,rerollLowestD3,
        woundsPerModel,modelCount:Math.ceil(remaining/woundsPerModel),trackLimitedRerolls:true});
      if(!r.available)return unknown(r.reason);
      for(const o of r.budgetOutcomes)add(next,key(o.remainingWounds,hit&&!o.hitSpent,wound&&!o.woundSpent,save-(o.saveSpent??0)),p*o.probability);
    }
    states=next;
  }
  const totals=new Map();let hitRerollUsedProbability=0,woundRerollUsedProbability=0,expectedSaveRerollsUsed=0;
  for(const [k,p] of states){
    const [remaining,hit,wound,save]=k.split(':').map(Number);
    add(totals,remaining,p);
    if(hitAvailable&&!hit)hitRerollUsedProbability+=p;
    if(woundAvailable&&!wound)woundRerollUsedProbability+=p;
    if(saveBudget!=null)expectedSaveRerollsUsed+=p*(saveBudget-save);
  }
  const outcomes=[...totals].sort(([a],[b])=>b-a).map(([remainingWounds,probability])=>({
    remainingWounds,remainingModels:Math.ceil(remainingWounds/woundsPerModel),damage:initial-remainingWounds,probability
  }));
  const totalProbability=outcomes.reduce((s,o)=>s+o.probability,0);
  if(!Number.isFinite(totalProbability)||Math.abs(totalProbability-1)>1e-6)return unknown('Invalid weapon sequence distribution.');
  return {available:true,model:'uniform-sequential-pools',outcomes,totalProbability,
    expectedDamage:outcomes.reduce((s,o)=>s+o.damage*o.probability,0),
    expectedModelsDestroyed:outcomes.reduce((s,o)=>s+(models-o.remainingModels)*o.probability,0),
    destructionProbability:totals.get(0)??0,hitRerollUsedProbability,woundRerollUsedProbability,expectedSaveRerollsUsed,
    assumption:'One ordered legal activation; shared Magna Imperator rerolls spent on first eligible original failure; uniform defenses and frozen target-selection context.'};
}
