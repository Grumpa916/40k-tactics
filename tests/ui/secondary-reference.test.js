import test from 'node:test';
import assert from 'node:assert/strict';
import { renderLiveTacticalPanel } from '../../src/ui/live-tactical-panel.js';
import { SECONDARY_MISSION_CATALOG } from '../../src/data/secondary-mission-catalog.js';

function render(slug,mode='tactical',status='active',phase='shooting') {
  const definition = SECONDARY_MISSION_CATALOG.find(d=>d.id==='secondary-'+slug);
  const state = {battle:{round:1},phase,activePlayer:'a',players:[{id:'b',name:'Opponent'}],
    scoring:{secondaryMissionModeByPlayer:{a:'tactical',b:mode},
      secondaryMissions:[{playerId:'b',definition,definitionId:definition?.id,instanceId:'test',status}]}};
  const copy = structuredClone(state);
  const html = renderLiveTacticalPanel(state,{playerId:'b'});
  assert.deepEqual(state,copy);
  assert.doesNotMatch(html,/data-select-for-secondary|achievable|<button/i);
  return html;
}
test('owner and mode determine the scoring reference across phases',()=>{
  for(const phase of ['movement','shooting','charge','fight']){
    assert.match(render('assassination','fixed','active',phase),/Opponent · fixed.*3 \/ 1 VP.*either player/);
  }
  assert.match(render('assassination'),/5 VP/);
  assert.match(render('no-prisoners'),/max 5/);
  assert.match(render('defend-stronghold'),/opponent.*Round 2\+/);
  assert.match(render('beacon'),/Choose a Beacon/);
  assert.match(render('a-tempting-target'),/designate an objective/);
  for(const slug of ['cleanse','plunder']) assert.match(render(slug),/own Shooting phase/);
  assert.match(render('centre-ground'),/3 \/ 5 VP/);
  for(const status of ['scored','discarded']) assert.doesNotMatch(render('cleanse','tactical',status),/Cleanse/);
  assert.match(render('cleanse',null),/Check mode/);
});

test('Plunder progress is scoped to this card, player and turn',()=>{
  const state={battle:{round:2},turn:4,activePlayer:'b',scoring:{secondaryMissionMode:'tactical',
    secondaryMissions:[{instanceId:'p',definitionId:'secondary-plunder',playerId:'b',status:'active'}]},
    history:[{type:'shooting.unit_activated',payload:{playerId:'b',round:2,turn:4,missionInstanceId:'p',
      missionDefinitionId:'secondary-plunder',actionCompletedImmediately:true}}]};
  assert.match(renderLiveTacticalPanel(state,{playerId:'b'}),/1 completed/);
  state.turn++;
  assert.doesNotMatch(renderLiveTacticalPanel(state,{playerId:'b'}),/1 completed/);
});

test('collapsed cards expose scoring checkpoints and keep their disclosure identity across turns',()=>{
  const definition=SECONDARY_MISSION_CATALOG.find(d=>d.id==='secondary-cleanse');
  const state={battle:{round:2},turn:3,activePlayer:'a',scoring:{secondaryMissionMode:'tactical',
    secondaryMissions:[{instanceId:'cleanse-1',definitionId:definition.id,definition,playerId:'b',status:'active'}]}};
  const first=renderLiveTacticalPanel(state,{playerId:'b'});
  assert.match(first,/<summary>Cleanse <b>2 \/ 5 VP<\/b><small[^>]*>End of your turn<\/small><\/summary>/);
  assert.match(first,/data-view-key="secondary-reference:b:cleanse-1"/);
  state.activePlayer='b';state.turn++;
  assert.match(renderLiveTacticalPanel(state,{playerId:'b'}),/data-view-key="secondary-reference:b:cleanse-1"/);
});

test('Cleanse reference distinguishes completed, pending and failed recorded actions',()=>{
  const action=(unitId,objectiveId,overrides={})=>({type:'shooting.unit_activated',payload:{
    playerId:'b',round:2,turn:3,unitId,objectiveId,missionDefinitionId:'secondary-cleanse',
    missionInstanceId:'cleanse-1',...overrides}});
  const state={battle:{round:2},turn:3,activePlayer:'b',victoryPoints:{a:4,b:7},
    scoring:{secondaryMissionMode:'tactical',secondaryMissions:[{
      instanceId:'cleanse-1',definitionId:'secondary-cleanse',playerId:'b',status:'active'}]},
    history:[action('one','centre'),action('two','west'),action('three','east'),
      action('other','home',{playerId:'a'}),action('old','centre',{turn:2}),
      action('other-card','west',{missionInstanceId:'cleanse-2'}),
      {type:'mission_action.reviewed',payload:{actionKey:'2:3:one',outcome:'completed'}},
      {type:'mission_action.reviewed',payload:{actionKey:'2:3:three',outcome:'failed'}}]};
  const before=structuredClone(state);
  const html=renderLiveTacticalPanel(state,{playerId:'b'});
  assert.match(html,/This turn · 1 cleansed · 1 pending · 1 failed/);
  assert.deepEqual(state,before);
});

test('references show only recorded designations, active guards and current-turn scoring',()=>{
  const state={battle:{round:2},turn:3,activePlayer:'a',players:[{id:'b',name:'Custodes'}],
    units:[{id:'guard',ownerId:'b',name:'Prosecutors'}],objectives:[{id:'centre',name:'Central 1'}],
    scoring:{secondaryMissionMode:'tactical',secondaryMissions:[{
      instanceId:'target',definitionId:'secondary-a-tempting-target',playerId:'b',status:'active',
      cardState:{temptingTargetObjectiveId:'centre'}},{
      instanceId:'beacon',definitionId:'secondary-beacon',playerId:'b',status:'active',cardState:{beaconUnitId:'guard'}},{
      instanceId:'trust',definitionId:'secondary-burden-of-trust',playerId:'b',status:'active',cardState:{
        burdenTrustAssignments:[{unitId:'guard',objectiveId:'centre',expiresAtTurn:4}]}}]}};
  let html=renderLiveTacticalPanel(state,{playerId:'b'});
  assert.match(html,/Designated objective · Central 1/);
  assert.match(html,/Beacon unit · Prosecutors/);
  assert.match(html,/Recorded guard · Prosecutors · Central 1/);
  assert.doesNotMatch(html,/Choose a Beacon|Opponent must designate/);
  state.turn=4;
  assert.doesNotMatch(renderLiveTacticalPanel(state,{playerId:'b'}),/Recorded guard/);
  state.scoring={secondaryMissionMode:'fixed',secondaryMissions:[{instanceId:'fixed',
    definitionId:'secondary-assassination',playerId:'b',status:'active',scoredTurn:4,scoredRound:2}]};
  assert.match(renderLiveTacticalPanel(state,{playerId:'b'}),/Scored this turn/);
  state.turn=5;
  assert.doesNotMatch(renderLiveTacticalPanel(state,{playerId:'b'}),/Scored this turn/);
});

test('missing data requests confirmation and names are escaped in the read-only reference',()=>{
  assert.match(renderLiveTacticalPanel({},{playerId:'b'}),/No active secondaries/);
  const state={players:[{id:'b',name:'<script>owner</script>'}],scoring:{secondaryMissionMode:'tactical',secondaryMissions:[
    {instanceId:'<bad>',definitionId:'secondary-plunder',playerId:'b',status:'active',definition:{
      id:'secondary-plunder',name:'<img src=x>',rulesVerified:false,scoringWindows:[]}}]}};
  const html=renderLiveTacticalPanel(state,{playerId:'b'});
  assert.match(html,/&lt;img src=x&gt; · Check mode and physical card/);
  assert.doesNotMatch(html,/<script>|<img|<input|<select|<button/);
  state.scoring.secondaryMissions[0].definition={id:'secondary-plunder',name:'Plunder',rulesVerified:true,
    scoringWindows:[{timingLabel:'End of your turn',modes:['tactical']}]};
  assert.match(renderLiveTacticalPanel(state,{playerId:'b'}),/Plunder · Check mode and physical card/);
});
