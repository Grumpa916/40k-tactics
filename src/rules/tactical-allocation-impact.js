import {inspectModelAllocation} from './attack-damage-forecast.js';
import {getDamageOutcomeDistribution} from './damage-outcome-distribution.js';
import {getLiveUnitVitals} from './live-unit-vitals.js';
import {getCombatFormationMembers} from './battle-unit-reference.js';
import {isGoldenLightActive} from './stratagem-use-state.js';

// Use one allocation contract in rankings and return-attack estimates.
// Precision is conditional; the normal bodyguard-first scenario is used for
// offense, not assumed visible. Mixed shield bounds are not exact outcomes.
export function getTacticalAllocationImpact(state,unit,args,{distribution=null}={}){
  const defensiveTarget=(state.history??[]).some(event=>event.type==='custodes.detachment_stratagem_used'&&isGoldenLightActive(state,event,unit.id))
    ?{...args.target,combatRules:{...args.target.combatRules,goldenLightOfMoirades:true}}:args.target;
  const input={...args,target:defensiveTarget};
  const raw=distribution??getDamageOutcomeDistribution(input);
  const allocation=inspectModelAllocation(state,unit,input);
  const members=getCombatFormationMembers(state,unit);
  const wounds=members.map(m=>getLiveUnitVitals(state,m).wounds);
  const targetWounds=wounds.every(Number.isFinite)?wounds.reduce((a,b)=>a+b,0):null;
  const base={rawDistribution:raw,rawExpectedDamage:raw.expectedDamage,targetWounds,allocation};
  if(allocation.available&&allocation.model==='uniform-no-spillover'){
    return {...base,model:allocation.model,expectedDamage:allocation.expectedDamage,
      destructionProbability:allocation.destructionProbability,
      survivalProbability:1-allocation.destructionProbability,distribution:{...raw,...allocation}};
  }
  if(allocation.available&&allocation.model==='attached-ordered-saves'){
    const normal=allocation.normal;
    return {...base,model:'attached-bodyguard-first',expectedDamage:normal.expectedDamage,
      destructionProbability:normal.destructionProbability,survivalProbability:1-normal.destructionProbability,
      distribution:{...raw,...normal}};
  }
  if(allocation.available&&allocation.model==='mixed-shield-bounds'){
    return {...base,model:allocation.model,expectedDamage:allocation.expectedDamageRange.min,
      destructionProbability:allocation.destructionProbabilityRange.min,
      survivalProbability:1-allocation.destructionProbabilityRange.min,distribution:null};
  }
  // Retain the raw diagnostic but never assign a precise kill estimate or
  // combat ranking credit when the required allocation is unknown.
  return {...base,model:'allocation-unknown',expectedDamage:null,destructionProbability:null,
    survivalProbability:null,distribution:null,reason:allocation.reason};
}
