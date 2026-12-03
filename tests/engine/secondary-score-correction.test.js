import test from 'node:test';
import assert from 'node:assert/strict';
import { correctSecondaryMissionScore, getCorrectableSecondaryAwards, clearAlreadyRecordedSecondary } from '../../src/engine/secondary-score-correction.js';
import { getVictoryPointScore } from '../../src/engine/victory-points-ledger.js';
import { clearCommandHandlers, executeCommand } from '../../src/engine/command-engine.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { secondaryCorrectionCommand } from '../../src/ui/secondary-score-correction-control.js';
import { renderScoreAdjustOverlay } from '../../src/ui/battle-shell-scoreboard.js';

const card=(status='discarded')=>({instanceId:'p1:cleanse:1',playerId:'p1',definitionId:'secondary-cleanse',
  definition:{id:'secondary-cleanse',name:'Cleanse',category:'secondary',missionMode:'tactical'},
  status,drawnRound:1,drawnTurn:1,scoringHistory:[],scoredRound:null,scoredTurn:null});
const state=()=>({battle:{status:'active',round:3},turn:5,phase:'command',
  players:[{id:'p1',name:'You'}],victoryPoints:{p1:10},history:[],
  scoring:{secondaryMissionModeByPlayer:{p1:'tactical'},secondaryMissions:[card()]}});
test('discarded card can receive a historical secondary award with mission and round attribution',()=>{
  const corrected=correctSecondaryMissionScore(state(),{playerId:'p1',instanceId:'p1:cleanse:1',amount:5,round:1});
  assert.equal(getVictoryPointScore(corrected,'p1'),15);
  assert.equal(corrected.scoring.secondaryMissions[0].status,'scored');
  const award=corrected.history.find(event=>event.type==='victory_points.awarded');
  assert.equal(award.payload.category,'secondary');
  assert.equal(award.payload.round,1);
  assert.equal(award.payload.missionDefinitionId,'secondary-cleanse');
  assert.equal(getCorrectableSecondaryAwards(corrected,'p1').length,1);
});
test('historical award can be corrected without double-counting and retains an audit reversal',()=>{
  const scored=correctSecondaryMissionScore(state(),{playerId:'p1',instanceId:'p1:cleanse:1',amount:5,round:2});
  const index=scored.history.findIndex(event=>event.type==='victory_points.awarded');
  const corrected=correctSecondaryMissionScore(scored,{playerId:'p1',instanceId:'p1:cleanse:1',amount:3,round:1,awardEventIndex:index});
  assert.equal(getVictoryPointScore(corrected,'p1'),13);
  assert.equal(getCorrectableSecondaryAwards(corrected,'p1').length,1);
  assert.equal(getCorrectableSecondaryAwards(corrected,'p1')[0].round,1);
  assert.ok(corrected.history.some(event=>event.type==='victory_points.award_undone'));
  assert.match(renderScoreAdjustOverlay(corrected,corrected.players,'p1',false,'','secondary'),/Correct a secondary card/);
  const vpPanel=renderScoreAdjustOverlay(corrected,corrected.players,'p1',false,'','vp');
  assert.match(vpPanel,/Correct a secondary card/);
  assert.match(vpPanel,/Recent changes/);
  assert.match(vpPanel,/Cleanse · round 1 · 3 VP/);
});
test('cannot backdate before the card was drawn or beyond the played rounds',()=>{
  assert.throws(()=>correctSecondaryMissionScore(state(),{playerId:'p1',instanceId:'p1:cleanse:1',amount:5,round:4}),/played battle round/);
});

test('already-recorded Tactical VP clears the card without changing the scoreboard or awarding VP twice',()=>{
  const before=state(); before.scoring.secondaryMissions=[card('active')];
  const options={playerId:'p1',instanceId:'p1:cleanse:1',amount:5,round:1,alreadyRecorded:true};
  const after=correctSecondaryMissionScore(before,options);
  assert.equal(getVictoryPointScore(after,'p1'),10);
  assert.equal(after.scoring.secondaryMissions[0].status,'scored');
  assert.equal(after.scoring.secondaryMissions[0].scoredRound,1);
  assert.equal(after.history.at(-1).payload.previouslyRecordedAmount,5);
  assert.equal(after.history.filter(event=>event.type==='victory_points.awarded').length,0);
  assert.throws(()=>correctSecondaryMissionScore(after,options),/active Tactical/);
  assert.throws(()=>correctSecondaryMissionScore(before,{...options,amount:0}),/positive VP/);
  const fixed=state(); fixed.scoring.secondaryMissions=[card('active')]; fixed.scoring.secondaryMissionModeByPlayer.p1='fixed';
  assert.throws(()=>correctSecondaryMissionScore(fixed,options),/active Tactical/);
  assert.match(renderScoreAdjustOverlay(before,before.players,'p1',false,'','vp'),/Clear · VP already recorded/);
});

test('separate Clear button and registered command cannot award VP even if a stale helper omits the flag',()=>{
  const before=state(); before.victoryPoints.p1=53; before.scoring.secondaryMissions=[card('active')];
  const html=renderScoreAdjustOverlay(before,before.players,'p1',false,'','vp');
  const clear=html.match(/<button[^>]*data-clear-already-recorded-secondary[^>]*>/)?.[0];
  assert.ok(clear); assert.doesNotMatch(clear,/data-correct-secondary-score/);
  const fields={'[data-score-secondary-card]':'p1:cleanse:1|new','[data-score-secondary-amount]':'5','[data-score-secondary-round]':'1'};
  const legacy=secondaryCorrectionCommand({querySelector:selector=>({value:fields[selector]})},'p1');
  delete legacy.payload.alreadyRecorded;
  clearCommandHandlers(); registerCoreCommandHandlers();
  try {
    const next=executeCommand(before,{...legacy,type:'secondary_mission.clear_already_recorded'});
    assert.equal(getVictoryPointScore(next,'p1'),53);
    assert.equal(next.scoring.secondaryMissions[0].status,'scored');
    assert.equal(next.history.filter(event=>event.type==='victory_points.awarded').length,0);
    assert.throws(()=>executeCommand(next,{...legacy,type:'secondary_mission.clear_already_recorded'}),/active Tactical/);
    assert.equal(getVictoryPointScore(clearAlreadyRecordedSecondary(before,{...legacy.payload,alreadyRecorded:false}),'p1'),53);
  } finally { clearCommandHandlers(); }
});


test('saved battle retains effective historical secondary awards and already-recorded card clearance without duplicate VP',async()=>{
  const {createGameState}=await import('../../src/state/game-state.js');
  const {createGameSession}=await import('../../src/application/game-session.js');
  const {saveCurrentBattle,restoreSavedBattle}=await import('../../src/application/battle-persistence.js');
  const {getEndgameReview}=await import('../../src/rules/endgame-review.js');
  const before=createGameState(state());
  before.scoring.secondaryMissions.push({...card('active'),instanceId:'p1:cleanse:2',drawnRound:3,drawnTurn:5});
  const scored=correctSecondaryMissionScore(before,{playerId:'p1',instanceId:'p1:cleanse:1',amount:5,round:2});
  const awardIndex=scored.history.findIndex(event=>event.type==='victory_points.awarded');
  const corrected=correctSecondaryMissionScore(scored,{playerId:'p1',instanceId:'p1:cleanse:1',amount:3,round:1,awardEventIndex:awardIndex});
  const cleared=clearAlreadyRecordedSecondary(corrected,{playerId:'p1',instanceId:'p1:cleanse:2',amount:5,round:3});
  const original=createGameSession(cleared), resumed=createGameSession(createGameState());
  let saved;
  const store={save:async record=>{saved=JSON.parse(JSON.stringify({id:'test',name:record.name,game_state:record.state}));return saved;},load:async()=>saved};
  await saveCurrentBattle(store,original,{name:'Recovery regression'});
  await restoreSavedBattle(store,resumed,'test');
  const restored=resumed.getState();
  assert.equal(getVictoryPointScore(restored,'p1'),13);
  assert.equal(getCorrectableSecondaryAwards(restored,'p1').length,1);
  assert.equal(getCorrectableSecondaryAwards(restored,'p1')[0].amount,3);
  assert.equal(getCorrectableSecondaryAwards(restored,'p1')[0].round,1);
  assert.equal(restored.scoring.secondaryMissions[1].status,'scored');
  assert.throws(()=>clearAlreadyRecordedSecondary(restored,{playerId:'p1',instanceId:'p1:cleanse:2',amount:5,round:3}),/active Tactical/);
  const review=getEndgameReview(restored);
  assert.deepEqual(review,getEndgameReview(cleared));
  assert.equal(review.players[0].categories.secondary,3);
  assert.equal(review.players[0].unallocated,10);
  assert.equal(review.scores.length,1);
  assert.equal(review.scores[0].round,1);
  assert.equal(review.players[0].total,13);
});
