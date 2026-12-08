import {getMixedShieldAllocationBounds} from './damage-outcome-distribution.js';
import {STORM_SHIELD_SELECTION} from './storm-shield-wounds.js';
import {getLiveUnitVitals} from './live-unit-vitals.js';
import {getCombatFormationRootId,getCombatFormationMembers,hasInvalidWargear,getBattleRosterUnit} from './battle-unit-reference.js';
import {getProbabilisticUnitProfile,getDatasheetWeaponOptions} from './saved-roster-combat-profile.js';
import {getTacticalAllocationImpact} from './tactical-allocation-impact.js';
import { getExpectedDamage } from "./expected-damage.js";
import { getFightEngagementState } from "./fight-engagement-state.js";
import { isCombatActivationFinished } from "./combat-activation-state.js";

function hasFinishedFighting(state, unitId) {
  return isCombatActivationFinished(state, unitId, "fight") || (state.history ?? []).some(event =>
    event.type === "fight.unit_activated" && event.payload?.unitId === unitId &&
    event.payload?.actionType === "not_fight" && event.payload?.turn === state.turn &&
    event.payload?.round === state.battle?.round);
}

function unitById(state, unitId) {
  return (Array.isArray(state?.units) ? state.units : [])
    .find((unit) => unit?.id === unitId) ?? null;
}

function availableMeleeWeapons(unit) {
  const pools = [
    Array.isArray(unit?.weapons) ? unit.weapons : [],
    Array.isArray(unit?.meleeWeapons) ? unit.meleeWeapons : []
  ];

  const seen = new Set();
  return pools.flat().filter((weapon) => {
    if (!weapon || weapon.type !== "melee") return false;
    const key = weapon.id ?? JSON.stringify(weapon);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function targetWithHitModifier(target, hitModifier = 0) {
  const modifier = Number(hitModifier) || 0;
  if (!modifier) return target;
  const characteristics = target?.characteristics ?? target?.profile?.characteristics ?? {};
  const current = Number(characteristics?.hitModifier) || 0;
  return {
    ...target,
    characteristics: {
      ...characteristics,
      hitModifier: current + modifier
    }
  };
}

function expectedDamage(attacker, target, weapon, attackerRemainingWounds = attacker?.wounds, targetHitModifier = 0) {
  try {
    return getExpectedDamage({
      attacker,
      target: targetWithHitModifier(target, targetHitModifier),
      weapon,
      attackerRemainingWounds
    }).expectedDamage;
  } catch {
    return null;
  }
}

function engagedOpponents(state, playerId, attackerId) {
  const engagement = getFightEngagementState(state);
  const ids = new Set();

  const root=getCombatFormationRootId(state,attackerId);
  for (const relationship of engagement.relationships) {
    if (!relationship.unitIds.some(id=>getCombatFormationRootId(state,id)===root)) continue;

    for (const unitId of relationship.unitIds) {
      const relatedRoot=getCombatFormationRootId(state,unitId);
      if (relatedRoot === root) continue;
      const unit = unitById(state, relatedRoot);
      if (unit && unit.ownerId !== playerId && unit.status !== "destroyed") {
        ids.add(unit.id);
      }
    }
  }

  return [...ids];
}

/**
 * Evaluate the strongest known enemy retaliation against one Fight attacker.
 *
 * Retaliation is derived only from authoritative current engagement history and
 * known melee weapon profiles. It does not use map coordinates, invent future
 * charges, or assume hidden abilities/stratagems.
 *
 * targetHitModifier represents a modifier imposed on attacks targeting the
 * friendly unit (for example Kaptaris -1 to Hit). The normal ±1 roll-modifier
 * cap remains enforced by the damage engine.
 */
export function inspectBestFightRetaliation(
  state,
  {
    playerId,
    attackerId,
    retaliationOptions = [],
    remainingWoundsByUnit = {},
    remainingModelsByUnit = {},
    destroyedUnitIds = [],
    targetHitModifier = 0
  } = {}
) {
  if (!playerId) throw new TypeError("playerId is required.");
  if (!attackerId) throw new TypeError("attackerId is required.");

  const attacker = unitById(state, attackerId);
  if (!attacker || attacker.ownerId !== playerId || attacker.status === "destroyed") {
    return {best:null,incomplete:true};
  }

  const candidates = [];
  let incomplete=false;
  const friendly=getProbabilisticUnitProfile(state,attacker);
  function returnDamage(enemy,weapon,projectedState=state){
    try {
      const profile=getProbabilisticUnitProfile(projectedState,enemy);
      const input={attacker:profile,target:targetWithHitModifier(friendly,targetHitModifier),weapon};
      // An attached friendly target requires a formation-specific incoming
      // preview; do not leak a root-only kill probability into retaliation.
      const impact=getTacticalAllocationImpact(state,attacker,input);
      if(impact.model==='uniform-no-spillover')return {damage:impact.expectedDamage,model:impact.model};
      if(impact.model==='mixed-shield-bounds')return {damage:impact.allocation.expectedDamageRange.max,model:'mixed-shield-upper-bound'};
      if(impact.model==='attached-bodyguard-first'&&!targetHitModifier){
        return {damage:Math.max(impact.expectedDamage,impact.allocation.precision?.expectedDamage??0),model:'attached-conditional-upper-estimate'};
      }
      // Legacy profiles without reliable allocation: retain the raw attack
      // baseline only as a labeled return threat, never as a kill estimate.
      if(getCombatFormationMembers(state,attacker).length===1)return {damage:impact.rawExpectedDamage,model:'raw-return-baseline'};
      return null;
    }catch{return null;}
  }
  const destroyed = new Set(Array.isArray(destroyedUnitIds) ? destroyedUnitIds : []);
  // Keep engagement and activation history from the real state, but resolve
  // surviving members and their abilities from a single hypothetical view.
  // A destroyed bodyguard must not remove a living attached leader's return.
  const projectedUnits=state.units.map(unit=>{
    const remaining=remainingWoundsByUnit[unit.id],models=remainingModelsByUnit[unit.id];
    if(destroyed.has(unit.id))return {...unit,status:'destroyed',wounds:0,currentStrength:0,
      metadata:{...unit.metadata,currentModelCount:0}};
    if(remaining==null&&models==null)return unit;
    const v=getLiveUnitVitals(state,unit),lost=Number.isInteger(models)&&Number.isInteger(v.models)&&models<v.models;
    const projected={...unit,...(Number.isFinite(remaining)?{wounds:remaining}:{}),
      ...(Number.isInteger(models)?{currentStrength:models,metadata:{...unit.metadata,currentModelCount:models}}:{})};
    if(lost)delete projected.liveWargear;
    return projected;
  });
  const view={...state,units:projectedUnits};

  for (const option of Array.isArray(retaliationOptions) ? retaliationOptions : []) {
    const enemy = unitById(state, option?.unitId);
    const weapon = option?.weapon;

    if (!enemy || enemy.ownerId === playerId || enemy.status === "destroyed" || destroyed.has(enemy.id) || hasFinishedFighting(state, enemy.id)) continue;
    if (!weapon || weapon.type !== "melee") continue;

    const damage = Number.isFinite(option?.expectedDamage) && !targetHitModifier
      ? option.expectedDamage
      : expectedDamage(enemy, attacker, weapon, remainingWoundsByUnit[enemy.id] ?? enemy.wounds, targetHitModifier);

    if (!Number.isFinite(damage)) continue;

    candidates.push({
      unitId: enemy.id,
      weaponId: weapon.id ?? null,
      expectedDamage: damage,
      confidence: option?.confidence ?? "moderate",
      source: "explicit",
      targetHitModifier
    });
  }

  for (const enemyId of engagedOpponents(state,playerId,attackerId)) {
    const root=unitById(state,enemyId);
    if(!root||hasFinishedFighting(state,root.id))continue;
    for(const enemy of getCombatFormationMembers(state,root)){
      if(destroyed.has(enemy.id)||hasFinishedFighting(state,enemy.id))continue;
      const vitals=getLiveUnitVitals(state,enemy),models=remainingModelsByUnit[enemy.id]??vitals.models;
      const lost=Number.isInteger(models)&&Number.isInteger(vitals.models)&&models<vitals.models;
      if(lost&&models===0)continue;
      const projected=unitById(view,enemy.id);
      if(projected?.status==='destroyed')continue;
      if(hasInvalidWargear(state,enemy)){incomplete=true;continue;}
      const saved=getDatasheetWeaponOptions(view,projected,{type:'melee'});
      const weapons=saved.length?saved:availableMeleeWeapons(enemy);
      if(!weapons.length){incomplete=true;continue;}
      const knownPerModel=new Set(['fixed-per-model','explicit-per-model','quantity-matches-model-count','all-or-none-per-model','homogeneous-slot']);
      for(const weapon of weapons){
        if(weapon.quantityUncertain||(lost&&(!saved.length||!knownPerModel.has(weapon.quantityBasis)))){incomplete=true;continue;}
        const r=returnDamage(projected,weapon,view);
        if(!r||!Number.isFinite(r.damage)){incomplete=true;continue;}
        candidates.push({unitId:enemy.id,weaponId:weapon.id??null,expectedDamage:r.damage,
          damageModel:r.model,confidence:r.model==='raw-return-baseline'?'low':'moderate',source:'engagement',targetHitModifier});
      }
    }
  }

  candidates.sort((a, b) =>
    b.expectedDamage - a.expectedDamage ||
    String(a.unitId).localeCompare(String(b.unitId)) ||
    String(a.weaponId).localeCompare(String(b.weaponId))
  );

  return {best:candidates[0]??null,incomplete};
}

export function getBestFightRetaliation(state,options={}){
  return inspectBestFightRetaliation(state,options).best;
}


// Return damage depends on which surviving Terminator carries a weapon.
// Reviewed shield bearers always have Thunder Hammers. For ordinary models
// with several legal weapons, bound each surviving pool's quantity instead
// of inventing the particular casualties. The strongest one known pool is
// the existing retaliation contract, not the sum of an entire activation.
export function getMixedShieldReturnBounds(state,{playerId,attackerId,target,sourceProfile,weapon,targetProfile,targetHitModifier=0}={}){
  const unavailable=reason=>({available:false,reason});
  try{
    const friendlyUnit=unitById(state,attackerId),v=getLiveUnitVitals(state,target),shields=v.stormShields?.activeShields;
    if(!friendlyUnit||!Number.isInteger(shields)||!Number.isInteger(v.models)||shields<1||shields>=v.models||
      hasInvalidWargear(state,target)||getCombatFormationMembers(state,target).length!==1)
      return unavailable('Confirmed standalone mixed-shield survivors required.');
    const roster=getBattleRosterUnit(state,target);
    if(!['space-marines:deathwatch-terminator-squad','space-marines:terminator-assault-squad'].includes(roster?.datasheetId)||
      !Array.isArray(roster.equippedWeapons)||!roster.equippedWeapons.length)
      return unavailable('Confirmed reviewed Terminator weapon selections required.');
    const knownEngaged=engagedOpponents(state,playerId,attackerId);
    if(!knownEngaged.includes(target.id))return unavailable('Target engagement is unconfirmed.');
    const other=inspectBestFightRetaliation(state,{playerId,attackerId,destroyedUnitIds:[target.id],targetHitModifier});
    if(other.incomplete)return unavailable('Another engaged enemy return profile is incomplete.');
    const otherMax=other.best?.expectedDamage??0;
    const otherMin=other.best?.damageModel==='uniform-no-spillover'?otherMax:0;
    const ordinary=v.models-shields;
    const pools=getDatasheetWeaponOptions(state,target,{type:'melee'});
    if(!pools.length||pools.some(w=>w.quantityUncertain||w.characteristics?.extraAttacks||!Number.isInteger(w.activeQuantity)||w.activeQuantity<1)||
      pools.reduce((s,w)=>s+w.activeQuantity,0)!==v.models)
      return unavailable('Current melee weapon quantities are not confirmed one per surviving Terminator.');
    const hammer=w=>String(w.profileName??w.name).trim().toLowerCase()==='thunder hammer';
    if(pools.filter(hammer).reduce((s,w)=>s+w.activeQuantity,0)!==shields)
      return unavailable('Hammer quantities do not match confirmed Storm Shield bearers.');
    function scaled(w,n){
      const attacks=w.characteristics.attacks,q=w.activeQuantity;
      if(!n)return null;
      if(n===q)return w;
      if(Number.isInteger(Number(attacks))&&Number(attacks)%q===0)
        return {...w,activeQuantity:n,characteristics:{...w.characteristics,attacks:Number(attacks)/q*n}};
      const dice=String(attacks).match(/^(\d*)D([36])(?:\+(\d+))?$/i);
      if(dice){
        const count=Number(dice[1]||1),plus=Number(dice[3]||0);
        if(count%q===0&&plus%q===0)return {...w,activeQuantity:n,characteristics:{...w.characteristics,
          attacks:(count/q*n)+'D'+dice[2]+(plus?'+'+(plus/q*n):'')}};
      }
      throw new Error('Cannot scale the confirmed melee pool per surviving model.');
    }
    const friendly=targetWithHitModifier(getProbabilisticUnitProfile(state,friendlyUnit),targetHitModifier);
    const cache=new Map();let evaluations=0;
    const complete=hasFinishedFighting(state,target.id);
    function terminalValue({ordinaryCount,shieldCount,remainingWounds}){
      if(complete||!remainingWounds)return {min:otherMin,max:otherMax};
      const models=ordinaryCount+shieldCount,key=[ordinaryCount,shieldCount,remainingWounds].join(':');
      if(cache.has(key))return cache.get(key);
      if(++evaluations>120)throw new Error('Mixed-shield retaliation exceeds tablet calculation workload.');
      const projected={...target,wounds:remainingWounds,currentStrength:models,
        metadata:{...target.metadata,currentModelCount:models},
        liveWargear:{modelsRemaining:models,activeSelections:{[STORM_SHIELD_SELECTION]:shieldCount}}};
      const view={...state,units:state.units.map(u=>u.id===target.id?projected:u)};
      const profile=getProbabilisticUnitProfile(view,projected);
      let min=otherMin,max=otherMax;
      const calc=(w,n)=>{
        if(!n)return {min:0,max:0};
        const impact=getTacticalAllocationImpact(state,friendlyUnit,{attacker:profile,target:friendly,weapon:scaled(w,n)});
        if(impact.model==='uniform-no-spillover')return {min:impact.expectedDamage,max:impact.expectedDamage};
        if(impact.model==='mixed-shield-bounds')return impact.allocation.expectedDamageRange;
        if(impact.model==='attached-bodyguard-first'&&!targetHitModifier){
          const p=impact.allocation.precision?.expectedDamage??impact.expectedDamage;
          return {min:Math.min(p,impact.expectedDamage),max:Math.max(p,impact.expectedDamage)};
        }
        if(getCombatFormationMembers(state,friendlyUnit).length===1&&Number.isFinite(impact.rawExpectedDamage))
          return {min:0,max:impact.rawExpectedDamage};
        throw new Error('Incoming allocation is unconfirmed.');
      };
      for(const w of pools){
        const qty=w.activeQuantity;
        const lo=hammer(w)?shieldCount:Math.max(0,qty-(ordinary-ordinaryCount));
        const hi=hammer(w)?shieldCount:Math.min(qty,ordinaryCount);
        const low=calc(w,lo),high=hi===lo?low:calc(w,hi);
        min=Math.max(min,low.min);max=Math.max(max,high.max);
      }
      const result={min,max};cache.set(key,result);return result;
    }
    const bounds=getMixedShieldAllocationBounds({attacker:sourceProfile,target:targetProfile,weapon,
      shieldCount:shields,modelCount:v.models,terminalValue});
    if(!bounds.available)return bounds;
    return {available:true,retaliationRange:bounds.retaliationRange,destructionProbabilityRange:bounds.destructionProbabilityRange,
      reason:'Mixed-shield retaliation range: strongest known surviving weapon pool; uncertain ordinary-weapon casualties bounded, not guessed.'};
  }catch(error){return unavailable(error?.message??'Mixed-shield retaliation unavailable.');}
}
