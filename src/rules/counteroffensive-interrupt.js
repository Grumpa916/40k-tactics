import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getCommandPointBalance, recordCommandPointChange } from '../engine/command-points-ledger.js';
import { getCombatFormationMembers } from './battle-unit-reference.js';
import { isUnitBattleShocked } from './unit-status-summary.js';
import { getFightCandidates } from './fight-candidates.js';
import { getRecordedStratagemUses, getStratagemUseBlock, getPendingCounteroffensive } from './stratagem-use-state.js';
import { rulesContextKey } from './rules-phase-window.js';
const current=(state,p)=>p?.round===state.battle?.round && p?.turn===state.turn;
// Keep the same eligibility rules for both the command and the optional UI.
// Returning a reason makes an unavailable action diagnosable instead of invisible.
export function getCounteroffensiveAvailability(state) {
  const blocked=reason=>({offer:null,reason});
  if(state?.battle?.status!=='active'||state.phase!=='fight') return blocked('Counter-offensive is only available in the active Fight phase.');
  if(getPendingCounteroffensive(state))return blocked('Resolve the recorded Counter-offensive unit first.');
  const contextKey=rulesContextKey(state);
  const history=state.history??[];
  const i=history.findLastIndex(event=>event.type==='fight.unit_activated'&&current(state,event.payload));
  if(i<0) return blocked('Record an enemy Fight and finish its unit first.');
  const activation=history[i].payload;
  if((activation.actionType??'fight')!=='fight') return blocked('The last unit did not fight.');
  // Only the non-active player may react immediately after an active-player
  // unit has resolved its attacks; the viewing army does not affect legality.
  const active=state.activePlayer??state.battle.activePlayerId;
  const enemyOwner=state.units?.find(unit=>unit.id===activation.unitId)?.ownerId;
  if(!active||enemyOwner!==active||activation.playerId!==enemyOwner)return blocked('Counter-offensive follows a finished fight by the active player, not the defending army.');
  const playerId=state.players?.find(player=>player.id!==enemyOwner)?.id;
  if(!playerId)return blocked('No reacting army is recorded.');
  if(getRecordedStratagemUses(state).some(use=>use.playerId===playerId && use.stratagemId==='counteroffensive' && use.contextKey===contextKey))return blocked('The reacting army has already used Counter-offensive this phase.');
  const finish=history.findLastIndex(event=>event.type==='combat.activation_finished'&&current(state,event.payload)&&event.payload.phase==='fight'&&event.payload.unitId===activation.unitId);
  if(finish<i) return blocked('Finish the active player’s fighting unit before recording Counter-offensive.');
  const triggerKey=contextKey+':counteroffensive:'+activation.unitId;
  if(history.some(event=>event.type==='fight.counteroffensive_declined'&&event.payload?.triggerKey===triggerKey)) return blocked('Counter-offensive was dismissed for this activation.');
  if(getCommandPointBalance(state,playerId)<2)return blocked('The reacting army needs 2 CP.');
  const candidates=getFightCandidates(state);
  const eligible=new Set([...candidates.fightsFirst,...candidates.normal]);
  const units=(state.units??[]).filter(unit=>unit.ownerId===playerId&&eligible.has(unit.id)&&
    !getCombatFormationMembers(state,unit).some(isUnitBattleShocked)&&
    !getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'counteroffensive'}));
  if(!units.length)return blocked('No eligible, unactivated reacting unit is established by recorded charges or fights. Check deployment, engagement history, Battle-shock and earlier Stratagem use.');
  return {offer:{playerId,enemyUnitId:activation.unitId,triggerKey,units,cpCost:2},reason:null};
}
export function getCounteroffensiveOffer(state) {
  return getCounteroffensiveAvailability(state).offer;
}
export function recordCounteroffensiveUse(state,{triggerKey,unitId,eligibleConfirmed=false}={}) {
  const offer=getCounteroffensiveOffer(state);
  if(!offer||offer.triggerKey!==triggerKey) throw new Error('Counteroffensive is not available after this enemy activation.');
  if(!offer.units.some(unit=>unit.id===unitId)) throw new Error('Choose an eligible friendly unit that has not fought or received a Stratagem.');
  if(eligibleConfirmed!==true) throw new Error('Confirm the enemy has finished its attacks and the selected unit is eligible to fight.');
  const next=recordCommandPointChange(state,{playerId:offer.playerId,amount:-2,reason:'spend',note:'Counteroffensive'});
  return appendHistoryEntry(next,createEvent('fight.counteroffensive_used',{
    playerId:offer.playerId,unitId,enemyUnitId:offer.enemyUnitId,stratagemId:'counteroffensive',ruleName:'Counteroffensive',
    cpSpent:2,triggerKey,contextKey:rulesContextKey(state),round:state.battle.round,turn:state.turn,phase:state.phase
  }));
}
export function declineCounteroffensive(state,{triggerKey}={}) {
  const offer=getCounteroffensiveOffer(state);
  if(!offer||offer.triggerKey!==triggerKey) throw new Error('Counteroffensive is not available after this enemy activation.');
  return appendHistoryEntry(state,createEvent('fight.counteroffensive_declined',{playerId:offer.playerId,triggerKey,round:state.battle.round,turn:state.turn,phase:state.phase}));
}
