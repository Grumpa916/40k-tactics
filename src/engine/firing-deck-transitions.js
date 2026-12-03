import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { UNIT_STATUS } from '../state/unit.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getPendingFiringDeckHazardous } from '../rules/firing-deck.js';
import { isCombatActivationFinished } from '../rules/combat-activation-state.js';

// Firing Deck equips the transport with selected weapons (24.14).
// The transport makes the Hazardous rolls (24.15), with damage under 06.03.
// Physical dice and actual wounds lost (after any prevention) remain authoritative.
export function resolveFiringDeckHazardous(state,{transportId,bearerId=transportId,failedRolls,mortalWounds,timingConfirmed=false}={}) {
  if(!transportId||bearerId!==transportId)throw new Error('Firing Deck Hazardous damage belongs to the transport, not a passenger.');
  if(state.battle?.status!=='active'||state.phase!=='shooting')throw new Error('Resolve Firing Deck Hazardous during an active Shooting phase.');
  const transport=state.units?.find(unit=>unit.id===transportId);
  if(!transport||transport.status!==UNIT_STATUS.DEPLOYED||transport.ownerId!==(state.activePlayer??state.battle.activePlayerId))
    throw new Error('Select the deployed transport that fired.');
  const pending=getPendingFiringDeckHazardous(state,transportId)[0];
  if(!pending||isCombatActivationFinished(state,transportId))throw new Error('No unresolved recorded Firing Deck Hazardous attack for this transport.');
  if(timingConfirmed!==true)throw new Error('Confirm all transport attacks and physical Hazardous rolls (including any re-roll) are complete.');
  if(!Number.isInteger(failedRolls)||failedRolls<0||failedRolls>pending.rollCount)throw new Error('Enter the final number of failed Hazardous dice.');
  const keywords=getBattleUnitDatasheet(state,transport)?.keywords??transport.keywords;
  if(!Array.isArray(keywords)||!keywords.some(keyword=>['VEHICLE','MONSTER'].includes(String(keyword).toUpperCase())))
    throw new Error('Confirm the transport’s Vehicle/Monster hazard profile before recording.');
  const generated=failedRolls*3;
  const previous=getLiveUnitVitals(state,transport).wounds;
  if(!Number.isFinite(previous)||previous<=0)throw new Error('Confirm the transport’s remaining wounds.');
  if(!Number.isInteger(mortalWounds)||mortalWounds<0||mortalWounds>Math.min(generated,previous))throw new Error('Actual Hazardous wounds lost must not exceed generated mortal wounds or remaining wounds.');
  const nextWounds=previous-mortalWounds;
  const nextStatus=nextWounds===0?UNIT_STATUS.DESTROYED:transport.status;
  const delta={unitId:transportId,woundsBefore:previous,woundsAfter:nextWounds,statusBefore:transport.status,statusAfter:nextStatus};
  return appendHistoryEntry({...state,units:state.units.map(unit=>unit.id===transportId?{...unit,wounds:nextWounds,status:nextStatus,...(nextWounds===0?{currentStrength:0}: {})}:unit)},
    createEvent('firing_deck.hazardous_resolved',{transportId,bearerId:transportId,playerId:transport.ownerId,
      rollCount:pending.rollCount,failedRolls,mortalWoundsGenerated:generated,mortalWounds,
      phase:state.phase,round:state.battle.round,turn:state.turn,stateDelta:{bearer:delta,target:delta}}));
}
