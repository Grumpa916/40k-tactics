import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getCommandPointBalance, recordCommandPointChange } from './command-points-ledger.js';
import { getCombatFormationMembers, getCombatFormationRoot } from '../rules/battle-unit-reference.js';
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';
import { getStratagemUseBlock } from '../rules/stratagem-use-state.js';
import { getEmergencyDisembarkBlock, getEmergencyPassengerMembers, getCombatDisembarkBlock } from '../rules/emergency-disembark.js';
import { firingDeckHazardsResolved } from '../rules/firing-deck.js';
import { isCombatActivationFinished } from '../rules/combat-activation-state.js';
import { rulesContextKey } from '../rules/rules-phase-window.js';

export const COMMAND_REROLL_TYPES = Object.freeze(['advance','charge','damage','hazard','hit','save','wound','attacks','shooting-attack']);
const PHASES = ['command','movement','shooting','charge','fight'];

// Ordinary weapon Hazardous rolls happen after all attacks but before Finish unit.
// Firing Deck weapons are equipped by the transport and use the same window.
export function hasCombatHazardRerollWindow(state,unitId) {
  if(!['shooting','fight'].includes(state.phase)||isCombatActivationFinished(state,unitId)||firingDeckHazardsResolved(state,unitId)) return false;
  return (state.history??[]).some(event=>event.type==='combat.attack_resolved'&&event.payload?.attackerId===unitId&&
    event.payload.phase===state.phase&&event.payload.round===state.battle?.round&&event.payload.turn===state.turn&&
    event.payload.hazardousWeapon===true);
}

export function getCommandRerollBlock(state,{unitId,rollType,snapShooting=false,hazardContext=null}={}) {
  if(state?.battle?.status!=='active'||!PHASES.includes(state.phase)) return 'No active rules phase.';
  const unit=state.units?.find(u=>u.id===unitId);
  const emergency=rollType==='hazard'&&hazardContext==='emergency-disembark';
  const combat=rollType==='hazard'&&hazardContext==='combat-disembark';
  const passengerHazard=emergency||combat;
  if(passengerHazard) { const reason=emergency?getEmergencyDisembarkBlock(state,unitId):getCombatDisembarkBlock(state,unitId); if(reason)return reason; }
  if(!unit||(!passengerHazard&&unit.status!=='deployed')||!state.players?.some(p=>p.id===unit.ownerId)) return 'Choose a deployed unit.';
  if((passengerHazard?getEmergencyPassengerMembers(state,unit):getCombatFormationMembers(state,unit)).some(isUnitBattleShocked)) return 'This unit is Battle-shocked.';
  const blocked=getStratagemUseBlock(state,{playerId:unit.ownerId,unitId,stratagemId:'command-reroll'});
  if(blocked) return blocked;
  if(getCommandPointBalance(state,unit.ownerId)<1) return 'Not enough CP.';
  if(rollType!=null&&!COMMAND_REROLL_TYPES.includes(rollType)) return 'This roll is not eligible.';
  // A one-tap shooting record deliberately does not claim which attack die
  // was re-rolled. Only the active, open shooting formation may use it.
  if(rollType==='shooting-attack') {
    if(state.phase!=='shooting'||snapShooting||hazardContext||unit.ownerId!==(state.activePlayer??state.battle.activePlayerId))
      return 'An unspecified attack re-roll is only available in the attacking army’s Shooting phase.';
    const rootId=getCombatFormationRoot(state,unit)?.id??unitId;
    if(isCombatActivationFinished(state,rootId,'shooting')||!(state.history??[]).some(event=>
      event.type==='shooting.unit_activated'&&event.payload?.unitId===rootId&&
      event.payload.round===state.battle.round&&event.payload.turn===state.turn&&
      (event.payload.actionType??'shoot')==='shoot')) return 'Select an active shooting formation.';
  }
  if(rollType==='hit'&&snapShooting) return 'Hit re-rolls are not allowed during snap shooting.';
  if(rollType==='advance'&&(state.phase!=='movement'||unit.ownerId!==(state.activePlayer??state.battle.activePlayerId))) return 'Advance rolls occur in your Movement phase.';
  if(rollType==='charge'&&state.phase!=='charge') return 'Charge rolls occur in the Charge phase.';
  if(['hit','wound','save','damage','attacks'].includes(rollType) &&
    !['shooting','fight'].includes(state.phase) &&
    !(state.phase==='movement' && rollType==='save' && snapShooting && unit.ownerId===(state.activePlayer??state.battle.activePlayerId)))
    return 'Combat dice can only be re-rolled during Shooting or Fight, or a confirmed Overwatch defender save in Movement.';
  if(rollType==='hazard'&&!passengerHazard&&!['movement','shooting','fight'].includes(state.phase))
    return 'No supported Hazardous roll window in this phase.';
  if(rollType==='hazard'&&hazardContext==='desperate-escape') {
    if(state.phase!=='movement'||unit.ownerId!==(state.activePlayer??state.battle.activePlayerId)) return 'Desperate Escape occurs in your Movement phase.';
    if((state.history??[]).some(e=>['unit.normal_move_resolved','unit.fell_back','unit.advanced','unit.stationary_recorded'].includes(e.type)&&e.payload?.unitId===unitId&&e.payload?.turn===state.turn)) return 'Record the Desperate Escape hazard re-roll before moving the unit.';
  }
  if(rollType==='hazard'&&state.phase==='movement'&&!passengerHazard&&hazardContext!=='desperate-escape') return 'Choose a supported Movement hazard window.';
  if(!passengerHazard&&rollType==='hazard'&&['shooting','fight'].includes(state.phase)&&!hasCombatHazardRerollWindow(state,unitId)) return 'Record a Hazardous weapon attack before resolving Hazardous rolls and finishing the unit.';
  return null;
}

// Physical dice remain authoritative. The caller must confirm the just-made roll,
// that it has not already been re-rolled, and that no other restriction applies.
export function recordCommandReroll(state,{unitId,rollType,timingConfirmed=false,notRerolledConfirmed=false,legalRollConfirmed=false,snapShooting=false,hazardWindowConfirmed=false,hazardContext=null}={}) {
  const blocked=getCommandRerollBlock(state,{unitId,rollType,snapShooting,hazardContext});
  if(blocked) throw new Error(blocked);
  if(!COMMAND_REROLL_TYPES.includes(rollType)) throw new Error('Choose an eligible roll.');
  if(!timingConfirmed||!notRerolledConfirmed||!legalRollConfirmed) throw new Error('Confirm timing, eligibility and that the die has not already been re-rolled.');
  if(hazardContext!=='emergency-disembark'&&rollType==='hazard'&&['shooting','fight'].includes(state.phase)&&hazardWindowConfirmed!==true) throw new Error('Confirm all attacks are resolved before re-rolling a Hazardous roll.');
  const unit=state.units.find(u=>u.id===unitId);
  const playerId=unit.ownerId;
  const next=recordCommandPointChange(state,{playerId,amount:-1,reason:'spend',note:'Command Re-roll'});
  return appendHistoryEntry(next,createEvent('core.command_reroll_used',{
    playerId,unitId,formationId:getCombatFormationRoot(state,unit)?.id??unitId,
    stratagemId:'command-reroll',ruleName:'Command Re-roll',rollType,
    cpSpent:1,...(hazardContext?{hazardContext}:{}),contextKey:rulesContextKey(state),round:state.battle.round,turn:state.turn,phase:state.phase,
    timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true,snapShooting:Boolean(snapShooting),...(rollType==='hazard'&&hazardWindowConfirmed?{hazardWindowConfirmed:true}:{})
  }));
}

// Undo only an immediately preceding use, before any subsequent recorded action.
// Remove its spend/use pair together so the shared phase lock is restored.
export function undoCommandReroll(state,{unitId}={}) {
  const history=state.history??[];
  const use=history.at(-1), spend=history.at(-2);
  const p=use?.payload;
  if(use?.type!=='core.command_reroll_used'||p?.unitId!==unitId||p.contextKey!==rulesContextKey(state)||
      spend?.type!=='command_points.changed'||spend.payload?.playerId!==p.playerId||
      spend.payload.amount!==-1||spend.payload.note!=='Command Re-roll'||
      getCommandPointBalance(state,p.playerId)!==spend.payload.balanceAfter)
    throw new Error('Only the immediately preceding Command Re-roll can be undone.');
  const restored=recordCommandPointChange(state,{playerId:p.playerId,amount:1,reason:'adjustment',note:'Undo Command Re-roll'});
  return {...restored,history:history.slice(0,-2)};
}
