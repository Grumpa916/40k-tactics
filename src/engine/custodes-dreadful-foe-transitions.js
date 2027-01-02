import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getCombatFormationRoot } from '../rules/battle-unit-reference.js';
import { hasThreeDetachment } from '../rules/custodes-three-detachment-context.js';

export function recordDreadfulFoe(state,{playerId,targetId=null}={}) {
  if (state.battle?.status!=='active' || state.phase!=='command' ||
    (state.activePlayer??state.battle.activePlayerId)!==playerId || !hasThreeDetachment(state,playerId,'Auric Champions'))
    throw new Error('Choose a dreadful foe in your Command phase with Auric Champions.');
  const target=state.units?.find(unit=>unit.id===targetId);
  if (targetId && (!target || target.ownerId===playerId || target.status!=='deployed' || getCombatFormationRoot(state,target)?.id!==target.id))
    throw new Error('Choose a deployed enemy formation.');
  const previous=(state.history??[]).findLast(event=>event.type==='custodes.dreadful_foe_selected' &&
    event.payload?.playerId===playerId && event.payload?.turn===state.turn);
  if(previous) throw new Error('The dreadful foe has already been recorded for this Command phase.');
  return appendHistoryEntry(state,createEvent('custodes.dreadful_foe_selected',{
    playerId,targetId,round:state.battle.round,turn:state.turn,phase:state.phase
  }));
}
