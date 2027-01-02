import { getBattleRosterUnit } from './battle-unit-reference.js';
import { getUnitUpgradeNames } from './custodes-unit-upgrades.js';
import { getCommandPointBalance, recordCommandPointChange } from '../engine/command-points-ledger.js';
import { rulesContextKey } from './rules-phase-window.js';
import { isUnitBattleShocked } from './unit-status-summary.js';
import { getFightEngagementState } from './fight-engagement-state.js';
import { isEmergencyDisembarkChargeRestricted } from './emergency-disembark.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getBattleUnitDatasheet, getCombatFormationMembers, getCombatFormationRoot, getCombatFormationRootId } from './battle-unit-reference.js';
import { getActiveCustodesDetachmentStratagemUse, getStratagemUseBlock } from './stratagem-use-state.js';

// Stored allowances only. The repo has no core Pile In or Consolidate distance,
// so the tabletop confirmation does not invent one. The old 3″/5″ Overrun
// sentence was the 10th-edition movement the fight recheck called out.
const ALLOWANCES = [
  { test: /unstoppable destroyer/i, pileIn: 'Pile in up to 4″.', consolidate: 'Consolidate up to 4″.' },
  { test: /adrenalised onslaught/i, pileIn: 'Pile in 3″ further.', consolidate: 'Consolidate 3″ further.' },
  { test: /lightning wrath/i, pileIn: 'Pile in up to D3+3″.' },
  { test: /dacatarai/i, pileIn: 'Subtract 2″ from the pile-in move.', consolidate: 'Subtract 2″ from the consolidation move.' },
  { test: /tactical focus/i, consolidate: 'Consolidate up to D3+3″.' },
  { test: /overrun/i, consolidate: 'Consolidate 3″ farther while ending in Engagement Range, or make a Normal move up to 6″ if the unit is in Synapse range and not engaged.' },
  { test: /emperor'?s domain/i, consolidate: 'The objective consolidation mode is allowed regardless of Before Moving restrictions.' }
];

function textsFor(state, unit) {
  const members = getCombatFormationMembers(state, unit);
  const blobs = [];
  for (const member of members.length ? members : [unit]) {
    const sheet = getBattleUnitDatasheet(state, member);
    for (const ability of sheet?.abilities ?? []) blobs.push(ability.name + ' ' + (ability.description ?? ''));
    const roster = state?.armyRosters?.[member.ownerId]?.units?.find(item => item.id === member.metadata?.rosterUnitId) ?? member;
    for (const upgrade of roster?.unitUpgrades ?? []) blobs.push(typeof upgrade === 'string' ? upgrade : upgrade?.name ?? '');
    const wrath = getActiveCustodesDetachmentStratagemUse(state, { unitId: member.id, stratagemId: 'lightning-wrath' });
    if (wrath) blobs.push('Lightning Wrath');
  }
  for (const event of state?.history ?? []) {
    if (event.payload?.round !== state.battle?.round || event.payload?.turn !== state.turn) continue;
    blobs.push(event.payload?.ruleName ?? '', event.payload?.stratagemId ?? '', event.payload?.katahName ?? '');
  }
  return blobs.filter(Boolean);
}

export function fightManeuverNotes(state, unit) {
  const pileIn = [];
  const consolidate = [];
  const seen = new Set();
  for (const text of textsFor(state, unit)) {
    for (const allowance of ALLOWANCES) {
      if (!allowance.test.test(text)) continue;
      for (const [key, list] of [['pileIn', pileIn], ['consolidate', consolidate]]) {
        const note = allowance[key];
        if (note && !seen.has(note)) { seen.add(note); list.push(note); }
      }
    }
  }
  return { pileIn, consolidate };
}

function recorded(state, type, unitId) {
  return (state.history ?? []).some(event => event.type === type && event.payload?.unitId === unitId &&
    event.payload?.round === state.battle?.round && event.payload?.turn === state.turn);
}

export function pileInOffer(state, unitId) {
  if (state?.phase !== 'fight' || !unitId) return null;
  const unit = state.units?.find(item => item.id === unitId && item.status === 'deployed');
  if (!unit) return null;
  return { unitId, recorded: recorded(state, 'fight.pile_in_recorded', unitId), ...fightManeuverNotes(state, unit) };
}

export function consolidateOffer(state, unitId) {
  if (state?.phase !== 'fight' || !unitId) return null;
  const fought = (state.history ?? []).some(event => event.type === 'fight.unit_activated' &&
    event.payload?.unitId === unitId && (event.payload?.actionType ?? 'fight') === 'fight' &&
    event.payload?.turn === state.turn);
  if (!fought) return null;
  const unit = state.units?.find(item => item.id === unitId);
  if (!unit) return null;
  return { unitId, recorded: recorded(state, 'fight.consolidate_recorded', unitId), ...fightManeuverNotes(state, unit) };
}

function maneuverEvent(state, type, unitId) {
  const unit = state.units?.find(item => item.id === unitId && item.status === 'deployed');
  if (!unit || state.phase !== 'fight') throw new Error('Record this fight maneuver for a deployed unit during the Fight phase.');
  if (recorded(state, type, unitId)) throw new Error('This fight maneuver is already recorded for this unit this turn.');
  const notes = fightManeuverNotes(state, unit);
  return appendHistoryEntry(state, createEvent(type, {
    unitId, playerId: unit.ownerId, round: state.battle.round, turn: state.turn, phase: state.phase,
    pileInNotes: notes.pileIn, consolidateNotes: notes.consolidate, recordedCpChange: 0
  }));
}

export function recordPileIn(state, { unitId } = {}) {
  return maneuverEvent(state, 'fight.pile_in_recorded', unitId);
}

export function recordConsolidate(state, { unitId } = {}) {
  const offer = consolidateOffer(state, unitId);
  if (!offer) throw new Error('Consolidate is recorded after the unit has been selected to fight.');
  return maneuverEvent(state, 'fight.consolidate_recorded', unitId);
}

export const COUNTEROFFENSIVE_RULE = Object.freeze({name:'Counteroffensive',cpCost:2});

const current=(state,event)=>event.payload?.round===state.battle?.round&&event.payload?.turn===state.turn;
export function heroicInterventionOffer(state,{endConfirmed=false}={}) {
 if(!endConfirmed||state.phase!=='charge'||state.battle?.status!=='active')return null;
 const active=state.activePlayer??state.battle.activePlayerId;
 const playerId=state.players?.find(player=>player.id!==active)?.id;
 if(!playerId)return null;
 const cp=getCommandPointBalance(state,playerId);

 const enemies=(state.units??[]).filter(unit=>unit.ownerId===active&&unit.status==='deployed'&&getCombatFormationRoot(state,unit)?.id===unit.id);
 if(!enemies.length)return null;
 const charged=new Set((state.history??[]).filter(event=>current(state,event)&&event.type==='charge.outcome_recorded'&&
   event.payload.playerId===active&&event.payload.outcome==='successful').map(event=>getCombatFormationRootId(state,event.payload.unitId)));
 const engaged=new Set(getFightEngagementState(state).engagedUnitIds.map(id=>getCombatFormationRootId(state,id)));
 const units=(state.units??[]).filter(unit=>{
   if(unit.ownerId!==playerId||unit.status!=='deployed'||getCombatFormationRoot(state,unit)?.id!==unit.id||engaged.has(unit.id))return false;
   const members=getCombatFormationMembers(state,unit);
   if(members.some(member=>isUnitBattleShocked(member)||isEmergencyDisembarkChargeRestricted(state,member.id)||
     (state.history??[]).some(event=>current(state,event)&&event.payload?.unitId===member.id&&event.payload?.chargeRestricted===true)))return false;
   const keys=members.flatMap(member=>getBattleUnitDatasheet(state,member)?.keywords??member.keywords??[]).map(k=>String(k).toUpperCase());
   if(keys.includes('VEHICLE')&&!keys.includes('CHARACTER')&&!keys.includes('WALKER'))return false;
   const discount=members.some(member=>getUnitUpgradeNames(getBattleRosterUnit(state,member)).includes('Celeritous Sentries'));
   return cp>=(discount?0:1) && !getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'heroic-intervention',ignoreOtherUses:discount});
 });
 if(!units.length)return null;
 const options=units.map(unit=>{
   const discount=getCombatFormationMembers(state,unit).some(member=>getUnitUpgradeNames(getBattleRosterUnit(state,member)).includes('Celeritous Sentries'));
   return {...unit,heroicDiscount:discount,leapCost:discount?0:1,frayCost:discount?1:2};
 });
 return {triggerKey:'heroic:'+rulesContextKey(state),playerId,units:options,enemies:enemies.map(unit=>({id:unit.id,name:unit.name??unit.id,charged:charged.has(unit.id)})),canLeap:options.some(u=>cp>=u.leapCost),canIntoFray:options.some(u=>cp>=u.frayCost),cp};
}

// Charge history is incomplete during live play. It can suggest a charged
// enemy, but the player confirms actual eligibility on the table.
export function heroicInterventionAvailability(state) {
 if(state?.phase!=='charge'||state.battle?.status!=='active')return {offer:null,reason:null};
 const active=state.activePlayer??state.battle.activePlayerId;
 const defender=state.players?.find(player=>player.id!==active)?.id;
 if(!defender)return {offer:null,reason:'No defending player is set.'};
 const cp=getCommandPointBalance(state,defender);

 const offer=heroicInterventionOffer(state,{endConfirmed:true});
 return {offer,reason:offer?null:cp<1?'Leap to Defend requires 1 CP unless Celeritous Sentries reduces the cost. Into the Fray requires 2 CP before discounts.':'No eligible intervening unit is currently identified. Check deployment, engagement, Battle-shock and stratagem use.'};
}

export function recordHeroicIntervention(state,{triggerKey,unitId,mode,eligibleConfirmed=false,endConfirmed=false,modeConfirmedBeforeRoll=false,nearestEnemyDistance,modifiedChargeRoll,succeeded,targetIds=[],measuredDistances={},tabletopConfirmedResult=false,chargedTargetsConfirmed=false}={}) {
 const offer=heroicInterventionOffer(state,{endConfirmed});
 if(!offer||offer.triggerKey!==triggerKey)throw new Error('Heroic Intervention is available at the end of the opponent’s Charge phase only.');
 if(eligibleConfirmed!==true||modeConfirmedBeforeRoll!==true)throw new Error('Confirm eligibility and mode selection before rolling on the tabletop.');
 const selectedUnit=offer.units.find(unit=>unit.id===unitId);
 if(!selectedUnit)throw new Error('Choose an eligible unengaged friendly formation.');
 if(!['leap-to-defend','into-the-fray'].includes(mode)||(mode==='leap-to-defend'&&offer.cp<selectedUnit.leapCost)||(mode==='into-the-fray'&&offer.cp<selectedUnit.frayCost))throw new Error('Choose an available Heroic Intervention mode and confirm enough CP.');
 if(typeof tabletopConfirmedResult!=='boolean')throw new TypeError('Tabletop confirmation must be boolean.');
 if(typeof succeeded!=='boolean')throw new Error('Record the physical charge outcome.');
 if(!Array.isArray(targetIds)||new Set(targetIds).size!==targetIds.length||succeeded&&!targetIds.length)throw new Error('Record unique charge targets; a successful charge requires a target.');
 if(tabletopConfirmedResult&&(nearestEnemyDistance!=null||modifiedChargeRoll!=null||Object.keys(measuredDistances??{}).length))throw new Error('Use detailed recording for measured distances and rolls.');
 if(!tabletopConfirmedResult){
   if(!Number.isFinite(nearestEnemyDistance)||nearestEnemyDistance<=2||nearestEnemyDistance>12)throw new Error('Confirm the unengaged unit is within 12 inches of an enemy.');
   if(!Number.isInteger(modifiedChargeRoll)||modifiedChargeRoll<0)throw new Error('Enter the modified physical charge roll and outcome.');
   if(Object.keys(measuredDistances??{}).length!==targetIds.length)throw new Error('Record one measured distance for each charge target.');
 }
 const maximumDistance=tabletopConfirmedResult?null:mode==='into-the-fray'?Math.min(6,modifiedChargeRoll):modifiedChargeRoll;
 for(const id of targetIds){
   const target=offer.enemies.find(unit=>unit.id===id),distance=measuredDistances[id];
   if(!target)throw new Error('Choose a deployed enemy charge target.');
   if(mode==='leap-to-defend'&&!target.charged&&chargedTargetsConfirmed!==true)
     throw new Error('Confirm on the tabletop that each Leap to Defend target charged this phase.');
   if(!tabletopConfirmedResult&&(!Number.isFinite(distance)||distance<=2||distance>Math.min(12,maximumDistance,mode==='into-the-fray'?6:12)))throw new Error('A charge target exceeds the legal maximum distance.');
 }
 const cpSpent=mode==='into-the-fray'?selectedUnit.frayCost:selectedUnit.leapCost;
 const next=cpSpent?recordCommandPointChange(state,{playerId:offer.playerId,amount:-cpSpent,reason:'spend',note:'Heroic Intervention · '+mode}):state;
 const payload={unitId,playerId:offer.playerId,stratagemId:'heroic-intervention',ruleName:'Heroic Intervention',mode,
   triggerKey,cpSpent,celeritousSentries:selectedUnit.heroicDiscount,contextKey:rulesContextKey(state),round:state.battle.round,turn:state.turn,phase:state.phase,
   eligibleConfirmed:true,endConfirmed:true,modeConfirmedBeforeRoll:true,
   ...(mode==='leap-to-defend'?{chargedTargetsConfirmed:chargedTargetsConfirmed===true||targetIds.every(id=>offer.enemies.some(e=>e.id===id&&e.charged))}:{}),
   ...(tabletopConfirmedResult?{recordingMode:'tabletop-confirmed',nearestEnemyDistance:null,modifiedChargeRoll:null,maximumDistance:null}:{nearestEnemyDistance,modifiedChargeRoll,maximumDistance}),
   outcome:succeeded?'successful':'failed',targetIds:[...targetIds],measuredDistances:{...measuredDistances}};
 const used=appendHistoryEntry(next,createEvent('fight.heroic_intervention_recorded',payload));
 // A completed charge is the same fight-eligibility and Fights First event as a normal charge.
 return appendHistoryEntry(used,createEvent('charge.outcome_recorded',{...payload,source:'heroic-intervention'}));
}
