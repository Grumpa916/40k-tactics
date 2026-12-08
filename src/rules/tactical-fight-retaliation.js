import {getLiveUnitVitals} from './live-unit-vitals.js';
import {getCombatFormationRootId,getCombatFormationMembers,hasInvalidWargear} from './battle-unit-reference.js';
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
