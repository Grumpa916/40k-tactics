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
  if(batches.some(b=>b.attacker?.combatRules?.effects?.includes('magna-imperator')&&
      (b.attacker.combatRules.magnaImperatorBudget?.hit!==false||b.attacker.combatRules.magnaImperatorBudget?.wound!==false)))
    return unknown('Available shared Magna Imperator rerolls require a joint allocation budget.');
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
  if(work*initial>30000)return unknown('Weapon sequence exceeds supported tablet calculation workload.');
  let states=new Map([[initial,1]]);
  for(const {attacker,weapon} of batches){
    const next=new Map();
    for(const [remaining,p] of states){
      if(!remaining){add(next,0,p);continue;}
      const r=getUniformAllocationDistribution({attacker,weapon,target:{...target,wounds:remaining},
        woundsPerModel,modelCount:Math.ceil(remaining/woundsPerModel)});
      if(!r.available)return unknown(r.reason);
      for(const o of r.outcomes)add(next,o.remainingWounds,p*o.probability);
    }
    states=next;
  }
  const outcomes=[...states].sort(([a],[b])=>b-a).map(([remainingWounds,probability])=>({
    remainingWounds,remainingModels:Math.ceil(remainingWounds/woundsPerModel),damage:initial-remainingWounds,probability
  }));
  const totalProbability=outcomes.reduce((s,o)=>s+o.probability,0);
  if(!Number.isFinite(totalProbability)||Math.abs(totalProbability-1)>1e-6)return unknown('Invalid weapon sequence distribution.');
  return {available:true,model:'uniform-sequential-pools',outcomes,totalProbability,
    expectedDamage:outcomes.reduce((s,o)=>s+o.damage*o.probability,0),
    expectedModelsDestroyed:outcomes.reduce((s,o)=>s+(models-o.remainingModels)*o.probability,0),
    destructionProbability:states.get(0)??0,
    assumption:'One ordered legal activation; no shared unspent limited rerolls; uniform defenses and frozen target-selection context.'};
}
