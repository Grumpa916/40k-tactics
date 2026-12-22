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
