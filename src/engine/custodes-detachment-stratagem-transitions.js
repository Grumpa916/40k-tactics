import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getPreternaturalRapidityOpportunities, getLightningWrathOpportunities, getGoldenLightOpportunities, getUnleashTheLionsOpportunities, getImpenetrableBastionOpportunities, getIncomingCustodesStratagemOpportunities } from '../rules/custodes-detachment-stratagem-opportunities.js';
import { rulesContextKey } from '../rules/rules-phase-window.js';
import { recordCommandPointChange } from './command-points-ledger.js';
import { splitCustodesTerminators } from './unleash-the-lions-transitions.js';

export function recordCustodesDetachmentStratagemUse(state,{playerId,unitId,stratagemId,timingConfirmed=false,unitLimitConfirmed=false,targetConfirmed=false,enemyUnitId=null,objectiveId=null,objectiveRangeConfirmed=false,woundsByModel=null,vexillaModelIndex=null}={}) {
  const getOpportunities=stratagemId==='preternatural-rapidity' ? getPreternaturalRapidityOpportunities
    : stratagemId==='lightning-wrath' ? getLightningWrathOpportunities
      : stratagemId==='golden-light-of-the-moiraides' ? getGoldenLightOpportunities
        : stratagemId==='unleash-the-lions' ? getUnleashTheLionsOpportunities
          : stratagemId==='impenetrable-bastion' ? getImpenetrableBastionOpportunities
            : ['vigil-unending','honoured-interred'].includes(stratagemId) ? getIncomingCustodesStratagemOpportunities : null;
  if (!getOpportunities) throw new Error('This detachment Stratagem is not supported yet.');
  const entry=getOpportunities(state,{playerId,unitId}).find(item=>item.unitId===unitId &&
    (stratagemId!=='impenetrable-bastion' || item.objectiveId===objectiveId));
  if (!entry || !entry.available) throw new Error(entry?.blockedReason ?? 'This Stratagem is unavailable for this unit and timing.');
  if (timingConfirmed!==true || unitLimitConfirmed!==true) throw new Error('Confirm the Stratagem timing and that no other Stratagem targeted this unit this phase.');
  if (['vigil-unending','honoured-interred'].includes(stratagemId)) {
    const enemy=state.units?.find(unit=>unit.id===enemyUnitId);
    if(targetConfirmed!==true || !enemy || enemy.ownerId===(playerId) || enemy.ownerId!==(state.activePlayer??state.battle?.activePlayerId))
      throw new Error('Confirm the enemy attacker selected this unit as a target before recording the Stratagem.');
  }
  if (stratagemId==='impenetrable-bastion' && objectiveRangeConfirmed!==true)
    throw new Error('Confirm this unit is within range of and controlling the selected objective at the end of Movement.');
  const next=recordCommandPointChange(state,{playerId,amount:-entry.cpCost,reason:'spend',note:entry.title});
  const recorded=appendHistoryEntry(next,createEvent('custodes.detachment_stratagem_used',{
    playerId,unitId,stratagemId,detachmentName:['unleash-the-lions','vigil-unending'].includes(stratagemId)?'Lions of the Emperor':stratagemId==='honoured-interred'?'Might of the Moritoi':stratagemId==='impenetrable-bastion'?"Emperor's Chosen":'Dread Host',
    ruleName:entry.title,cpSpent:entry.cpCost,...(enemyUnitId && targetConfirmed?{enemyUnitId,targetConfirmed:true}:{}),...(objectiveId && stratagemId==='impenetrable-bastion'?{objectiveId,objectiveRangeConfirmed:true}:{}),
    timingConfirmed:true,unitLimitConfirmed:true,round:state.battle.round,turn:state.turn,phase:state.phase,
    contextKey:rulesContextKey(state)
  }));
  if (stratagemId==='impenetrable-bastion') return {
    ...recorded,
    objectives:recorded.objectives.map(objective=>objective.id===objectiveId ? {
      ...objective,securedByPlayerId:playerId,securedByUnitId:unitId,
      securedAt:{round:state.battle.round,turn:state.turn,phase:state.phase}
    }:objective)
  };
  return stratagemId==='unleash-the-lions'
    ? splitCustodesTerminators(recorded,{playerId,unitId,woundsByModel,vexillaModelIndex}) : recorded;
}
