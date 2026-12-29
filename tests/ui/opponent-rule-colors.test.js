import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { setUnitBattleNote } from '../../src/engine/rules-reminder-transitions.js';
import { renderRulesReminderDialog, renderTargetDefenseReminders, renderUnitRulesReminders } from '../../src/ui/rules-reminder-panel.js';

test('opponent rule cards and notes are identified from the viewing player', () => {
  let state=custodesReminderState();
  state=setUnitBattleNote(state,{playerId:'p2',unitId:'marine',note:'Enemy reminder'});
  state=setUnitBattleNote(state,{playerId:'p1',unitId:'wardens',note:'Friendly reminder'});
  const dialog=renderRulesReminderDialog(state,{playerId:'p1',unitId:'marine'});
  assert.match(dialog,/rules-reminder-card is-opponent[^>]*><header><strong>Opponent Combat Doctrine/);
  assert.match(dialog,/rules-unit-note-editor is-opponent/);
  assert.match(dialog,/data-note-owner-label>Opponent/);
  const enemy=renderTargetDefenseReminders(state,{targetUnitId:'marine',viewingPlayerId:'p1'});
  assert.match(enemy,/rules-target-defense is-opponent/);
  assert.match(enemy,/rules-personal-note is-opponent/);
  assert.match(enemy,/Opponent unit notes/);
  const own=renderTargetDefenseReminders(state,{targetUnitId:'wardens',viewingPlayerId:'p1'});
  assert.doesNotMatch(own,/rules-target-defense is-opponent|rules-personal-note is-opponent/);
  assert.match(renderUnitRulesReminders(state,{perspectivePlayerId:'p1',selectedUnitId:'marine'}),/rules-personal-note is-opponent/);
});
