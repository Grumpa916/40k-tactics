import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getCommandPointBalance, recordCommandPointChange } from '../engine/command-points-ledger.js';
import { getCombatFormationMembers } from './battle-unit-reference.js';
import { isUnitBattleShocked } from './unit-status-summary.js';
import { getFightCandidates } from './fight-candidates.js';
import { getRecordedStratagemUses, getStratagemUseBlock, getPendingCounteroffensive } from './stratagem-use-state.js';
import { rulesContextKey } from './rules-phase-window.js';
const current=(state,p)=>p?.round===state.battle?.round && p?.turn===state.turn;
export function getCounteroffensiveOffer(state) {
  if(state?.battle?.status!=='active'||state.phase!=='fight') return null;
  if(getPendingCounteroffensive(state))return null;
  const contextKey=rulesContextKey(state);
  const history=state.history??[];
  const i=history.findLastIndex(event=>event.type==='fight.unit_activated'&&current(state,event.payload));
  if(i<0) return null;
  const activation=history[i].payload;
  if((activation.actionType??'fight')!=='fight') return null;
  // Core Rules 15.12 (p. 57): only the non-active player may react,
  // immediately after an enemy (active-player) unit has resolved its attacks.
  const active=state.activePlayer??state.battle.activePlayerId;
  const enemyOwner=state.units?.find(unit=>unit.id===activation.unitId)?.ownerId;
  if(!active||enemyOwner!==active||activation.playerId!==enemyOwner)return null;
  const playerId=state.players?.find(player=>player.id!==enemyOwner)?.id;
  if(!playerId||getRecordedStratagemUses(state).some(use=>use.playerId===playerId && use.stratagemId==='counteroffensive' && use.contextKey===contextKey))return null;
  const finish=history.findLastIndex(event=>event.type==='combat.activation_finished'&&current(state,event.payload)&&event.payload.phase==='fight'&&event.payload.unitId===activation.unitId);
  if(finish<i) return null;
  const triggerKey=contextKey+':counteroffensive:'+activation.unitId;
  if(history.some(event=>event.type==='fight.counteroffensive_declined'&&event.payload?.triggerKey===triggerKey)) return null;
  const candidates=getFightCandidates(state);
  const eligible=new Set([...candidates.fightsFirst,...candidates.normal]);
  const units=(state.units??[]).filter(unit=>unit.ownerId===playerId&&eligible.has(unit.id)&&
    !getCombatFormationMembers(state,unit).some(isUnitBattleShocked)&&
    !getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'counteroffensive'}));
  return units.length&&getCommandPointBalance(state,playerId)>=2?{playerId,enemyUnitId:activation.unitId,triggerKey,units,cpCost:2}:null;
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
