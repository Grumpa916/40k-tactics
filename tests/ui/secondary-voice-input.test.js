import test from 'node:test';
import { renderCommandSecondaries } from '../../src/ui/command-secondary-view.js';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { drawSecondaryMission, getSecondaryMissionHistory, setSecondaryMissionMode } from '../../src/rules/secondary-mission-lifecycle.js';
import { previewSpokenSecondaryPair } from '../../src/ui/secondary-voice-input.js';

const catalog = ['Cleanse', 'Plunder', 'Assassination', 'A Tempting Target', 'Display of Might'].map(name => ({
  id: 'secondary-' + name.toLowerCase(), name, category: 'secondary',
  availableModes: ['tactical'], scoringWindows: [{
    timing: 'end-of-turn', timingLabel: 'End of your turn',
    modes: ['tactical'], tiers: [{vp: '5'}]
  }]
}));
function battle(activePlayer = 'p2') {
  const state = createGameState({
    phase: 'command', turn: 1, activePlayer,
    battle: {id:'voice-test',status:'active',round:1,activePlayerId:activePlayer,firstPlayerId:activePlayer},
    players: [{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],
    commandPoints: {p1:2,p2:2}
  });
  return setSecondaryMissionMode(state,{playerId:activePlayer,mode:'tactical'});
}

test('spoken opponent cards resolve to the active opponent and can enter the shared active-card list', () => {
  const state=battle();
  const before=JSON.stringify(state);
  const pair=previewSpokenSecondaryPair(state,'Opponent secondaries drawn were Cleanse and Assassinate',
    [...catalog,...catalog], 'p1');
  assert.equal(pair.playerId,'p2');
  assert.deepEqual(pair.definitions.map(item=>item.name),['Cleanse','Assassination']);
  assert.equal(JSON.stringify(state),before,'preview does not record cards');
  const first=drawSecondaryMission(state,{definition:pair.definitions[0],playerId:pair.playerId,round:1,turn:1});
  const next=drawSecondaryMission(first,{definition:pair.definitions[1],playerId:pair.playerId,round:1,turn:1});
  assert.deepEqual(getSecondaryMissionHistory(next,'p2').map(item=>item.definitionId),
    ['secondary-cleanse','secondary-assassination']);
});

test('dictation variants resolve to exact card names for review without recording them', () => {
  const state = battle();
  const before = JSON.stringify(state);
  const pair = previewSpokenSecondaryPair(state, 'Attempting Target and Display of Mike', catalog, 'p1');
  assert.deepEqual(pair.definitions.map(item => item.name), ['A Tempting Target', 'Display of Might']);
  assert.equal(JSON.stringify(state), before);
  const exact = previewSpokenSecondaryPair(state, 'A Tempting Target and Display of Might', catalog, 'p1');
  assert.deepEqual(exact.definitions.map(item => item.name), pair.definitions.map(item => item.name));
  assert.throws(() => previewSpokenSecondaryPair(state, 'A Tempting Tower and Display of Mic', catalog, 'p1'), /catalog/);
});

test('voice preview rejects a mismatched player, unknown card, duplicate, and full hand', () => {
  const state=battle();
  assert.throws(()=>previewSpokenSecondaryPair(state,'My secondaries are Cleanse and Plunder',catalog,'p1'),/active player/);
  assert.throws(()=>previewSpokenSecondaryPair(state,'Cleanse and Unknown',catalog,'p1'),/catalog/);
  assert.throws(()=>previewSpokenSecondaryPair(state,'Cleanse and Cleanse',catalog,'p1'),/different/);
  const one=drawSecondaryMission(state,{definition:catalog[0],playerId:'p2',round:1,turn:1});
  assert.throws(()=>previewSpokenSecondaryPair(one,'Cleanse and Plunder',catalog,'p1'),/already/);
});

test('text entry keeps native keyboard dictation and review without browser microphone capture', () => {
  const state = battle();
  const render = overrides => renderCommandSecondaries(state, {
    missionDefinitions: catalog, secondaryMissionCatalog: [], perspectivePlayerId:'p1',
    voiceTranscript:'Cleanse and Plunder', escapeHtml: value => String(value ?? ''),
    playerName: (_,id) => id, ...overrides
  }).secondaryMissionManager;
  const html = render({});
  assert.match(html, /<details class="command-voice-secondary" aria-label="Enter two Tactical secondary cards" data-view-key="command-speak-cards-p2-1-1">/);
  assert.match(html, /<summary[^>]*>Enter two cards by text/);
  for (const control of ['text','clear','review']) assert.ok(html.includes('data-voice-secondary-'+control));
  assert.doesNotMatch(html,/data-voice-secondary-start|Tap to speak|Listening|Microphone open/);
  assert.match(html,/iPad keyboard/);
  const draft = previewSpokenSecondaryPair(state,'Cleanse and Plunder',catalog,'p1');
  const review = render({voiceDraft:draft});
  assert.match(review, /data-voice-secondary-summary> · Review ready<\/span>/);
  assert.match(review, /data-voice-secondary-confirm/);
  assert.match(review, /data-voice-secondary-cancel/);
});
