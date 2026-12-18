import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFullGameVerificationState } from '../../src/application/full-game-verification-preset.js';
import { getCombatFormationRoot } from '../../src/rules/battle-unit-reference.js';
import { getCombatFormationWeaponOptions } from '../../src/rules/saved-roster-combat-profile.js';
import { renderCombatMapPanel } from '../../src/ui/combat-workspace.js';

const LIVE_TEST_POSITIONS = Object.freeze({
  trajann: { x: 13, y: 7 },
  'allarus-1': { x: 15, y: 7 }
});

function battleUnit(state, rosterUnitId) {
  return state.units.find(unit => unit.metadata?.rosterUnitId === rosterUnitId);
}

function activeVerificationState() {
  const state = createFullGameVerificationState();
  return {
    ...state,
    phase: 'shooting',
    activePlayer: 'p1',
    battle: { ...state.battle, status: 'active', round: 1, activePlayerId: 'p1' },
    units: state.units.map(unit => ({
      ...unit,
      status: 'deployed',
      position: LIVE_TEST_POSITIONS[unit.metadata?.rosterUnitId] ?? unit.position
    }))
  };
}

test('verification Allarus formation includes Trajann Eagle’s Scream ranged profile', () => {
  const state = activeVerificationState();
  const trajann = battleUnit(state, 'trajann');
  const allarus = battleUnit(state, 'allarus-1');
  assert.ok(trajann);
  assert.ok(allarus);
  assert.equal(getCombatFormationRoot(state, trajann)?.id, allarus.id);

  const ranged = getCombatFormationWeaponOptions(state, trajann, { type: 'ranged' });
  const eagle = ranged.find(weapon => weapon.sourceUnitId === trajann.id && weapon.profileName === "Eagle's Scream");
  assert.ok(eagle, 'attached formation should expose Trajann’s ranged weapon');
  assert.equal(eagle.characteristics.range, 24);
  assert.equal(eagle.characteristics.attacks, 2);
  assert.equal(eagle.characteristics.strength, 6);
  assert.equal(eagle.characteristics.ap, -2);
  assert.equal(eagle.characteristics.damage, 2);
});

test('Shooting map gives the attached formation one combined selectable bodyguard marker', () => {
  const state = activeVerificationState();
  const trajann = battleUnit(state, 'trajann');
  const allarus = battleUnit(state, 'allarus-1');
  const html = renderCombatMapPanel({
    state,
    phase: 'shooting',
    perspectivePlayerId: 'p1',
    selectedUnitId: null
  });

  assert.match(html, new RegExp('data-map-unit-id="'+allarus.id+'"'));
  assert.match(html, new RegExp('data-map-formation-members="'+trajann.id+'"'));
  assert.doesNotMatch(html, new RegExp('data-map-unit-id="'+trajann.id+'"'));
  assert.doesNotMatch(html, /data-map-member-id=/);
});

test('Charge map uses the same combined formation marker as Shooting', () => {
  const state = activeVerificationState();
  const trajann = battleUnit(state, 'trajann');
  const html = renderCombatMapPanel({
    state: { ...state, phase: 'charge' },
    phase: 'charge',
    perspectivePlayerId: 'p1',
    selectedUnitId: null
  });

  assert.match(html, new RegExp('data-map-formation-members="'+trajann.id+'"'));
  assert.doesNotMatch(html, new RegExp('data-map-unit-id="'+trajann.id+'"'));
});

test('iPad Shooting layout keeps attack and Action controls ahead of Tactical Advisor and reminders', () => {
  const css = readFileSync(new URL('../../src/ui/styles/shooting-panel.css', import.meta.url), 'utf8');
  assert.match(css, /shoot-tabletop__control-scroll\s*>\s*\*\s*\{\s*order:10;/);
  assert.match(css, /shoot-tabletop__attack-controls,[\s\S]*shoot-tabletop__action-choice,[\s\S]*shoot-tabletop__action-picker\s*\{\s*order:0;/);
  assert.match(css, /shoot-tabletop__advisor\s*\{\s*order:1;/);
  assert.match(css, /shoot-tabletop__unit-header\s*\{\s*flex:none;/);
  assert.match(css, />\s*\.shoot-tabletop__unit-header\s*\{\s*flex:none; max-height:none; overflow:visible;/);
  assert.match(css, /shoot-tabletop__defensive-controls\s*\{\s*order:11;/);
  assert.match(css, /shoot-tabletop__unit-picker\s*\{\s*order:4;/);
  assert.match(css, /\.shoot-target-picker\s*\{\s*order:0;/);
  assert.ok(css.includes('.shoot-tabletop__attack-controls .shoot-weapon-picker { order:3; }'));
  assert.match(css, /shoot-tabletop__attack-reference\s*\{\s*order:2;/);
  assert.match(css, /label:has\(\[data-shoot-precision\]\)\s*\{\s*order:3;/);
});
