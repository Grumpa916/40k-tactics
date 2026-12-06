import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { recordVictoryPointsAward, getVictoryPointScore } from './victory-points-ledger.js';
import { getSecondaryMissionHistory, getSecondaryMissionMode, SECONDARY_MISSION_STATUS, recordSecondaryMissionScored } from '../rules/secondary-mission-lifecycle.js';

function effectiveAward(state, index) {
  const event=state.history?.[index];
  if(event?.type!=='victory_points.awarded' || event.payload?.category!=='secondary') return null;
  if((state.history??[]).some(item=>['victory_points.award_undone','victory_points.adjustment_undone'].includes(item.type) &&
    (item.payload?.originalAwardEventIndex===index || (event.id && item.payload?.originalAwardEventId===event.id)))) return null;
  return event;
}

/** Correct a recorded card, or score a card that was accidentally discarded/returned.
 * Keep the original history and append an explicit reversal for a changed award.
 */
export function correctSecondaryMissionScore(state,{playerId,instanceId,amount,round,awardEventIndex=null,alreadyRecorded=false}={}) {
  const entry=getSecondaryMissionHistory(state,playerId).find(card=>card.instanceId===instanceId);
  if(!entry) throw new Error('Choose a secondary card from this player’s battle.');
  if(!Number.isInteger(round)||round<1||round>(state.battle?.round??0)) throw new Error('Choose a played battle round.');
  if(round<(entry.drawnRound??1)) throw new Error('The card had not been drawn in that round.');
  if(!Number.isInteger(amount)||amount<0||amount>15) throw new Error('Enter 0–15 VP for the card.');
  if (alreadyRecorded) {
    if (awardEventIndex != null || entry.status !== SECONDARY_MISSION_STATUS.ACTIVE ||
        (getSecondaryMissionMode(state, playerId) ?? entry.definition?.missionMode) !== 'tactical') {
      throw new Error('Choose an active Tactical card without an existing card award to clear already-recorded VP.');
    }
    if (amount <= 0) throw new Error('Enter the positive VP already included in the scoreboard.');
    if (amount > getVictoryPointScore(state, playerId)) throw new Error('Already-recorded VP cannot exceed the current total.');
    const cleared = recordSecondaryMissionScored(state, {
      instanceId, playerId, round, turn: state.turn,
      notes: amount + ' VP previously recorded in scoreboard; no additional award'
    });
    return appendHistoryEntry(cleared, createEvent('secondary_mission.score_corrected', {
      playerId, instanceId, round, amount: 0, alreadyRecorded: true, previouslyRecordedAmount: amount,
      previousAmount: 0, scoreBefore: getVictoryPointScore(state, playerId),
      scoreAfter: getVictoryPointScore(state, playerId)
    }));
  }
  const old=awardEventIndex==null?null:effectiveAward(state,awardEventIndex);
  if(awardEventIndex!=null && (!old || old.payload.playerId!==playerId ||
    old.payload.secondaryMissionBefore?.instanceId!==instanceId)) throw new Error('That card award is no longer available to correct.');
  if(!old && entry.status===SECONDARY_MISSION_STATUS.SCORED) throw new Error('Choose the existing award to correct this scored card.');
  const previous=old?.payload;
  const mode=getSecondaryMissionMode(state,playerId)??entry.definition?.missionMode??'tactical';
  // A round alone cannot identify which player turn/checkpoint a Fixed card
  // scored in. Preserve an existing award's exact checkpoint; do not guess a
  // different historical turn when the correction control supplies only round.
  if(mode==='fixed' && old && round!==previous.round)
    throw new Error('Correct this Fixed card in its original scoring round; a different round requires an explicit scoring checkpoint.');
  if(mode==='fixed' && !old && getCorrectableSecondaryAwards(state,playerId).some(a=>a.instanceId===instanceId&&a.round===round))
    throw new Error('Choose an existing Fixed card award to correct; this round already has a recorded award.');
  const awardTurn=old && round===previous.round?previous.turn:state.turn;
  const scoringTiming=old && round===previous.round?previous.scoringTiming??null:null;
  const scoringHistory=[...(entry.scoringHistory??[])];
  let removeIndex=-1;
  if(old){
    // The snapshot on the award identifies the original appended history
    // entry. Older/corrected saves may require matching its round and turn.
    const index=previous.secondaryMissionBefore?.scoringHistory?.length;
    const matches=item=>item?.round===previous.round&&item?.turn===previous.turn;
    const keyedIndex=scoringHistory.findIndex(item=>item.opportunityKey&&item.opportunityKey===previous.opportunityKey);
    removeIndex=keyedIndex>=0?keyedIndex:Number.isInteger(index)&&matches(scoringHistory[index])?index:scoringHistory.findIndex(matches);
    if(removeIndex>=0)scoringHistory.splice(removeIndex,1);
  }
  const lastRemaining=scoringHistory.reduce((last,item)=>!last||item.round>last.round||item.round===last.round&&item.turn>=last.turn?item:last,null);

  const before=getVictoryPointScore(state,playerId);
  if(old && before<previous.amount) throw new Error('Current VP is below the award being corrected.');
  let updated=state;
  if(old) {
    updated={...updated,victoryPoints:{...(updated.victoryPoints??{}),[playerId]:before-previous.amount}};
    updated=appendHistoryEntry(updated,createEvent('victory_points.award_undone',{
      playerId,amount:previous.amount,reason:'Secondary score correction',
      originalReason:previous.reason,originalAwardEventId:old.id??null,
      originalAwardEventIndex:awardEventIndex,missionDefinitionId:entry.definitionId,
      category:'secondary',opportunityKey:previous.opportunityKey??null,
      round:state.battle.round,turn:state.turn,scoreBefore:before,scoreAfter:before-previous.amount
    }));
  }
  const cards=updated.scoring?.secondaryMissions??[];
  // Preserve the card's original draw/discard record while replacing its scored outcome.
  const card={...entry,status:SECONDARY_MISSION_STATUS.ACTIVE,
    scoringHistory,
    scoredRound:lastRemaining?.round??null,scoredTurn:lastRemaining?.turn??null};
  updated={...updated,scoring:{...(updated.scoring??{}),
    secondaryMissions:cards.map(item=>item.instanceId===instanceId?card:item)}};
  if(amount===0) return appendHistoryEntry(updated,createEvent('secondary_mission.score_corrected',{
    playerId,instanceId,round,amount:0,previousAmount:previous?.amount??0,previousRound:previous?.round??null
  }));
  updated=recordVictoryPointsAward(updated,{
    playerId,amount,reason:entry.definition?.name??entry.definitionId,
    missionDefinitionId:entry.definitionId,category:'secondary',missionMode:mode,
    opportunityKey:old && round===previous.round && previous.opportunityKey ? previous.opportunityKey : [instanceId,round,'manual-correction',updated.history.length].join(':'),
    scoringTiming,round,turn:awardTurn
  });
  const awarded=updated.history.at(-1);
  updated={...updated,history:[...updated.history.slice(0,-1),{
    ...awarded,payload:{...awarded.payload,secondaryMissionBefore:card,scoreCorrection:true}
  }]};
  const correctedRecord={round,turn:awardTurn,notes:'Corrected '+awarded.payload.amount+' VP',opportunityKey:awarded.payload.opportunityKey};
  const correctedHistory=[...scoringHistory];
  correctedHistory.splice(removeIndex>=0?removeIndex:correctedHistory.length,0,correctedRecord);
  const lastScored=lastRemaining&&(lastRemaining.round>round||lastRemaining.round===round&&lastRemaining.turn>awardTurn)?lastRemaining:correctedRecord;
  const scored={...card,status:mode==='fixed'?SECONDARY_MISSION_STATUS.ACTIVE:SECONDARY_MISSION_STATUS.SCORED,
    scoredRound:lastScored.round,scoredTurn:lastScored.turn,
    scoringHistory:correctedHistory};
  updated={...updated,scoring:{...updated.scoring,
    secondaryMissions:updated.scoring.secondaryMissions.map(item=>item.instanceId===instanceId?scored:item)}};
  return appendHistoryEntry(updated,createEvent('secondary_mission.score_corrected',{
    playerId,instanceId,round,amount:awarded.payload.amount,
    previousAmount:previous?.amount??0,previousRound:previous?.round??null
  }));
}
// Dedicated command: no caller-supplied flag can switch this into an award.
export function clearAlreadyRecordedSecondary(state, payload = {}) {
  const result = correctSecondaryMissionScore(state, {...payload, alreadyRecorded:true});
  if (getVictoryPointScore(result,payload.playerId) !== getVictoryPointScore(state,payload.playerId)) {
    throw new Error('Card clearance must not change the VP total.');
  }
  return result;
}
export function getCorrectableSecondaryAwards(state,playerId) {
  return (state.history??[]).flatMap((event,index)=>{
    const active=effectiveAward(state,index),instanceId=active?.payload.secondaryMissionBefore?.instanceId;
    return active?.payload.playerId===playerId && instanceId?[{index,instanceId,amount:active.payload.amount,round:active.payload.round}]:[];
  });
}
