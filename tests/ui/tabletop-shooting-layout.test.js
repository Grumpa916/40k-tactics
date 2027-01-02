import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { createShootingScreen } from '../../src/ui/shooting-screen.js';
import { createPrototypeWorkspace } from '../../src/ui/prototype-workspace.js';
import { getAttackDamageForecast } from '../../src/rules/attack-damage-forecast.js';
import { getShootingTargetComparison } from '../../src/rules/tactical-shooting-comparison.js';
import { getTargetThreatImpact } from '../../src/rules/tactical-threat-impact.js';

function testState() {
  return createGameState({
    phase: 'shooting',
    turn: 1,
    activePlayer: 'p1',
    players: [{ id: 'p1', name: 'Tyranids' }, { id: 'p2', name: 'Space Marines' }],
    battle: { id: 'b', status: 'active', round: 2, firstPlayerId: 'p1', activePlayerId: 'p1' },
    units: [
      {
        id: 'exo', name: 'Exocrine', ownerId: 'p1', status: 'deployed', wounds: 14,
        position: { x: 20, y: 8 },
        profile: { weaponIds: ['bio'], characteristics: { ballisticSkill: 3, toughness: 10, save: 3 } }
      },
      {
        id: 'marine', name: 'Intercessor Squad', ownerId: 'p2', status: 'deployed', wounds: 10,
        position: { x: 25, y: 27 },
        profile: { characteristics: { toughness: 4, save: 3 } }
      }
    ]
  });
}

function parseAttrs(text) {
  const attrs = new Map();
  for (const match of text.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs.set(match[1], match[2] ?? '');
  return attrs;
}

function fakeDom() {
  let html = '', renderCount = 0;
  let nodes = [];
  const rebuild = (value) => {
    html = value;
    nodes = [...value.matchAll(/<(button|select|div|details|summary)([^>]*)>/g)].map((match) => {
      const attrs = parseAttrs(match[2]);
      return {
        attrs,
        events: {},
        style: {},
        scrollTop: 0,
        offsetTop: attrs.get('class')?.includes('shoot-tabletop__advisor') ? 240 : 0,
        disabled: attrs.has('disabled'),
        value: attrs.get('value') ?? '',
        getAttribute(name) { return this.attrs.get(name) ?? null; },
        setAttribute(name, value) { this.attrs.set(name, String(value)); },
        addEventListener(name, fn) { this.events[name] = fn; },
        classList: { add() {}, remove() {} }
      };
    });
  };
  const attrName = (selector) => selector.match(/^\[([^\]]+)\]$/)?.[1] ?? null;
  const findNode = (selector, value = null) => {
    if (selector.startsWith('.')) return nodes.find((candidate) => candidate.attrs.get('class')?.split(/\s+/).includes(selector.slice(1)));
    const attr = attrName(selector);
    return nodes.find((candidate) => candidate.attrs.has(attr) && (value == null || candidate.attrs.get(attr) === value));
  };
  return {
    get innerHTML() { return html; },
    set innerHTML(value) { renderCount++; rebuild(value); },
    get renderCount() { return renderCount; },
    replaceChildren() { rebuild(''); },
    querySelector(selector) {
      if (selector.startsWith('.')) return findNode(selector) ?? null;
      const attr = attrName(selector);
      return attr ? nodes.find((node) => node.attrs.has(attr)) ?? null : null;
    },
    querySelectorAll(selector) {
      const attr = attrName(selector);
      return attr ? nodes.filter((node) => node.attrs.has(attr)) : [];
    },
    node(selector, value = null) {
      const node = findNode(selector, value);
      assert.ok(node, `Missing ${selector}${value == null ? '' : '=' + value}`);
      return node;
    },
    click(selector, value = null) {
      const node = findNode(selector, value);
      assert.ok(node, `Missing ${selector}${value == null ? '' : '=' + value}`);
      assert.equal(typeof node.events.click, 'function', `No click handler for ${selector}`);
      node.events.click({ target: node, preventDefault() {} });
    },
    change(selector, value) {
      const node = findNode(selector);
      assert.ok(node, `Missing ${selector}`);
      assert.equal(typeof node.events.change, 'function', `No change handler for ${selector}`);
      node.value = value;
      node.events.change({ target: node, preventDefault() {} });
    }
  };
}

const gameData = {
  weapons: [{
    id: 'bio', name: 'Bio-plasmic cannon', type: 'ranged',
    characteristics: { range: 36, attacks: 6, strength: 9, ap: -3, damage: 3 }
  }]
};

test('tabletop Shooting mode renders the preferred map-plus-controls workspace without replacing classic mode', () => {
  clearCommandHandlers();
  registerCoreCommandHandlers();
  const tabletopSession = createGameSession(testState());
  const root = fakeDom();
  const tabletop = createShootingScreen(root, {
    session: tabletopSession,
    perspectivePlayerId: 'p1',
    gameData
  });
  try {
    assert.match(root.innerHTML, /shoot-screen--tabletop/);
    assert.match(root.innerHTML, /data-tabletop-map-phase="shooting"/);
    assert.match(root.innerHTML, /TACTICAL ADVISOR/);
    assert.doesNotMatch(root.innerHTML, /Battlefield · Shooting|Tabletop measurements and eligibility take priority/);

    root.click('[data-map-unit-id]', 'exo');
    const panel = root.innerHTML.split('<section class="shoot-tabletop__control-panel">')[1];
    assert.ok(panel.indexOf('class="combat-workspace__unit-identity"') < panel.indexOf('class="shoot-tabletop__control-scroll"'),
      'selected unit stays above the Shooting scroll area');
    assert.match(panel, /<small>Selected unit<\/small><strong>Exocrine<\/strong>/);
    const header = panel.split('<div class="shoot-tabletop__control-scroll">')[0];
    assert.match(header, /<strong>Exocrine<\/strong>[\s\S]*?class="phase-selected-vitals"[\s\S]*?W 14[\s\S]*?models[\s\S]*?Battle-shock: Off/);
    assert.equal((panel.match(/class="phase-selected-vitals"/g) ?? []).length, 1);
    assert.match(root.innerHTML, /data-choice-shoot/);
    root.click('[data-choice-shoot]');
    assert.match(root.innerHTML, /Bio-plasmic cannon/);
    const targetMarker = root.node('[data-map-unit-id]', 'marine');
    assert.equal(targetMarker.getAttribute('data-shoot-target-marker'), 'true');
    assert.equal(targetMarker.style.touchAction, 'none', 'iPad markers accept drag gestures while remaining tappable');
    root.click('[data-map-unit-id]', 'marine');
    assert.equal(root.querySelector('.shoot-tabletop__control-scroll').scrollTop, 0,
      'target selection keeps the shooter and weapon controls visible');
    assert.match(root.innerHTML, /Intercessor Squad/);
    const selectedMarker = root.node('[data-map-unit-id]', 'marine');
    assert.equal(selectedMarker.getAttribute('aria-pressed'), 'true');
    assert.equal(selectedMarker.style.outline, '3px solid #ffd36a');
    assert.match(root.innerHTML, /Advisor assumptions &amp; detail/);
    assert.doesNotMatch(root.innerHTML, /shoot-advisory__details" open/);
    const footer = root.innerHTML.split('<footer class="shoot-tabletop__footer">')[1].split('</footer>')[0];
    assert.match(footer, /data-shoot-damage-plus/);
    assert.match(footer, /data-attack/);
    assert.match(footer, /data-finish-unit/);
    assert.match(root.innerHTML, /Primary impact/);
    assert.match(root.innerHTML, /Secondary impact/);
    assert.match(root.innerHTML, /recent threat/);
  } finally {
    tabletop.destroy();
  }

  const classicRoot = fakeDom();
  const classicSession = createGameSession(testState());
  const classic = createShootingScreen(classicRoot, {
    session: classicSession,
    perspectivePlayerId: 'p1',
    gameData,
    layoutMode: 'classic'
  });
  try {
    assert.doesNotMatch(classicRoot.innerHTML, /shoot-screen--tabletop/);
    assert.match(classicRoot.innerHTML, /Eligible units/);
  } finally {
    classic.destroy();
  }
});

test('Configured but inactive Secondary Action is absent while enemy map taps still cycle targets', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const state = testState();
  state.units.push({ ...state.units[1], id: 'marine2', name: 'Second squad', position: { x: 30, y: 25 } });
  const session = createGameSession(state), root = fakeDom();
  const screen = createShootingScreen(root, {
    session,
    perspectivePlayerId: 'p1',
    gameData,
    missionActions: [{ id: 'cleanse', name: 'Cleanse', missionKind: 'secondary', definitionId: 'secondary-cleanse' }]
  });
  try {
    root.click('[data-map-unit-id]', 'exo');
    assert.equal(root.querySelector('[data-choice-action-toggle]'), null,
      'Inactive cards do not create a Shooting-phase Action choice');
    assert.doesNotMatch(root.innerHTML, /Cleanse/);
    root.click('[data-choice-shoot]');
    assert.ok(root.querySelector('[data-shoot-target-picker]'));
    assert.equal(root.node('[data-map-unit-id]', 'marine').getAttribute('data-shoot-target-marker'), 'true');
    assert.equal(root.node('[data-map-unit-id]', 'marine2').getAttribute('data-shoot-target-marker'), 'true');
    root.click('[data-map-unit-id]', 'marine');
    assert.match(root.innerHTML, /data-shoot-target-choice="marine" aria-pressed="true"/);
    root.click('[data-map-unit-id]', 'marine2');
    assert.match(root.innerHTML, /data-shoot-target-choice="marine2" aria-pressed="true"/);
    assert.match(root.innerHTML, /Advisor assumptions &amp; detail/);
    assert.equal(session.getState().history.filter(e => e.type === 'shooting.unit_activated').length, 1);
  } finally { screen.destroy(); }
});

test('selecting shooter and target previews the attack until Shoot is explicitly chosen', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const state = testState();
  state.units[0].profile.weaponIds.push('sidearm');
  const sidearm = { ...gameData.weapons[0], id: 'sidearm', name: 'Sidearm' };
  const session = createGameSession(state), root = fakeDom();
  const screen = createShootingScreen(root, {
    session, perspectivePlayerId: 'p1', gameData: { weapons: [...gameData.weapons, sidearm] },
    missionActions: [{ id:'primary-demo', name:'Primary Action', missionKind:'primary' }]
  });
  try {
    assert.match(root.innerHTML, /phase-army-roster__section-heading">Ready</);
    assert.equal(root.node('[data-map-unit-id]', 'exo').getAttribute('data-phase-map-select'), 'true');
    root.click('[data-select-phase-unit]', 'exo');
    assert.ok(root.node('[data-open-unit-details]', 'exo'));
    root.click('[data-shoot-weapon-choice]', 'sidearm');
    root.click('[data-map-unit-id]', 'marine');
    assert.match(root.innerHTML, /data-shoot-target-choice="marine" aria-pressed="true"/);
    assert.equal(root.node('[data-map-unit-id]', 'marine').getAttribute('aria-pressed'), 'true');
    assert.match(root.innerHTML, /Advisor assumptions &amp; detail/);
    assert.ok(root.node('[data-choice-action-toggle]'));
    assert.equal(root.querySelector('[data-attack]'), null);
    assert.equal(session.getState(), state);
    root.click('[data-choice-shoot]');
    assert.match(root.innerHTML, /data-shoot-target-choice="marine" aria-pressed="true"/);
    assert.match(root.innerHTML, /data-shoot-weapon-choice="sidearm" aria-pressed="true"/);
    assert.match(root.innerHTML, /phase-army-roster__section-heading">Acting</);
    assert.ok(root.node('[data-attack]'));
    assert.equal(root.querySelector('[data-review-end-shooting]'), null);
    assert.equal(session.getState().history.filter(e => e.type === 'shooting.unit_activated').length, 1);
    root.click('[data-finish-unit]');
    assert.match(root.innerHTML, /phase-army-roster__section-heading">Finished</);
    assert.ok(root.node('[data-open-unit-details]', 'exo'));
  } finally { screen.destroy(); }
});

test('live Shooting can clear and reselect targets, then switch weapons without recording attacks', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const state = testState();
  state.units.push({ ...state.units[1], id:'marine2', name:'Second squad', position:{x:27,y:25} });
  state.units[0].profile.weaponIds.push('sidearm');
  const sidearm = { ...gameData.weapons[0], id:'sidearm', name:'Backup sidearm' };
  const session = createGameSession(state), root = fakeDom();
  const screen = createShootingScreen(root, {
    session, perspectivePlayerId:'p1', gameData:{weapons:[...gameData.weapons,sidearm]}
  });
  try {
    root.click('[data-map-unit-id]','exo');
    root.click('[data-choice-shoot]');
    root.click('[data-shoot-weapon-choice]','bio');
    root.click('[data-shoot-target-choice]','marine');
    assert.match(root.innerHTML,/data-shoot-target-choice="marine" aria-pressed="true"/);
    root.click('[data-shoot-target-clear]');
    assert.match(root.innerHTML,/data-shoot-target-choice="marine" aria-pressed="false"/);
    root.click('[data-shoot-target-choice]','marine2');
    root.click('[data-shoot-weapon-choice]','sidearm');
    assert.match(root.innerHTML,/data-shoot-weapon-choice="sidearm" aria-pressed="true"/);
    assert.match(root.innerHTML,/data-shoot-target-choice="marine2" aria-pressed="true"/);
    root.click('[data-shoot-target-choice]','marine');
    assert.match(root.innerHTML,/data-shoot-target-choice="marine" aria-pressed="true"/);
    assert.match(root.innerHTML,/data-attack(?! disabled)/);
    assert.equal(session.getState().history.filter(e => e.type === 'combat.attack_resolved').length,0);
    assert.equal(session.getState().history.filter(e => e.type === 'shooting.unit_activated').length,1);
  } finally { screen.destroy(); }
});

test('Shooting map and Units drawer selections keep phase panel closed until explicitly opened', () => {
  const attrs = new Map();
  const listeners = new Map();
  const shell = { setAttribute: (name, value) => attrs.set(name, value) };
  const root = {
    querySelector(selector) {
      if (selector === '.battle-shell') return shell;
      if (selector === '.shoot-screen--tabletop, .combat-workspace') return {};
       if (selector === '#live-units') return {id:'live-units'};
      return null;
    },
    querySelectorAll: () => [],
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: (name) => listeners.delete(name)
  };
  const workspace = createPrototypeWorkspace(root, { session: { getState: testState } });
  const target = attr => ({ closest: selector => selector.includes(`[${attr}]`) ? {} : null });
  try {
    workspace.refresh();
    assert.equal(attrs.get('data-controls-collapsed'), 'true');
    listeners.get('click')({ target: target('data-select-phase-unit') });
    assert.equal(attrs.get('data-controls-collapsed'), 'true');
    listeners.get('keydown')({ target: target('data-phase-map-select'), key: 'Enter' });
    assert.equal(attrs.get('data-controls-collapsed'), 'true');
    listeners.get('click')({ target: target('data-workspace-panel') });
    assert.equal(attrs.get('data-controls-collapsed'), 'false');
    listeners.get('click')({ target: target('data-workspace-panel') });
    assert.equal(attrs.get('data-controls-collapsed'), 'true');
  } finally { workspace.destroy(); }
});

test('browsing Shooting during Command leaves the phase read-only', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const state = testState(); state.phase = 'command';
  const session = createGameSession(state), root = fakeDom();
  const screen = createShootingScreen(root, { session, perspectivePlayerId: 'p1', gameData });
  try {
    assert.match(root.innerHTML, /game is still in command/);
    root.click('[data-map-unit-id]', 'exo');
    assert.equal(root.querySelector('[data-choice-action-toggle]'), null);
    assert.equal(root.querySelector('[data-choice-shoot]'), null);
    assert.equal(root.querySelector('[data-review-end-shooting]'), null);
    assert.equal(session.getState(), state);
    root.click('[data-map-unit-id]', 'marine');
    assert.equal(session.getState(), state);
  } finally { screen.destroy(); }
});

test('Shooting rail selects an attached formation from either member and retains individual details', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const initial = testState();
  initial.units[1].metadata = { rosterUnitId: 'squad' };
  initial.units.push({
    id: 'captain', name: 'Captain', ownerId: 'p2', status: 'deployed', wounds: 5,
    position: { x: 26, y: 27 }, metadata: { rosterUnitId: 'leader' }
  });
  initial.armyRosters = { p2: { units: [
    { id: 'squad', attachedLeaderIds: ['leader'] },
    { id: 'leader', attachedToBodyguardId: 'squad' }
  ] } };
  const session = createGameSession(initial), root = fakeDom();
  const screen = createShootingScreen(root, { session, perspectivePlayerId: 'p1', gameData });
  try {
    root.click('[data-select-phase-unit]', 'exo');
    root.click('[data-select-phase-unit]', 'captain');
    assert.match(root.innerHTML, /data-shoot-target-choice="marine" aria-pressed="true"/);
    assert.equal(root.node('[data-select-phase-unit]', 'captain').getAttribute('aria-pressed'), 'true');
    assert.equal(root.node('[data-select-phase-unit]', 'marine').getAttribute('aria-pressed'), 'true');
    assert.equal(root.node('[data-map-unit-id]', 'marine').getAttribute('aria-pressed'), 'true');
    assert.ok(root.node('[data-open-unit-details]', 'captain'));
    assert.ok(root.node('[data-open-unit-details]', 'marine'));
    assert.equal(session.getState(), initial);

    root.click('[data-choice-shoot]');
    root.click('[data-shoot-damage-plus]');
    root.click('[data-attack]');
    const attack = session.getState().history.find(event => event.type === 'combat.attack_resolved');
    assert.equal(attack?.payload.targetId, 'marine');
    assert.equal(session.getState().units.find(unit => unit.id === 'captain').wounds, 5);
  } finally { screen.destroy(); }
});

test('ending tabletop Shooting asks for review and records skipped results as unlogged', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const session = createGameSession(testState()), root = fakeDom();
  const screen = createShootingScreen(root, { session, perspectivePlayerId:'p1', gameData });
  try {
    assert.equal(root.innerHTML.split('<footer class="shoot-tabletop__footer">')[1].split('</footer>')[0].match(/data-workspace-panel-close/g)?.length, 1);
    root.click('[data-review-end-shooting]');
    assert.equal(session.getState().phase, 'shooting');
    assert.equal(root.innerHTML.split('<footer class="shoot-tabletop__footer">')[1].split('</footer>')[0].match(/data-workspace-panel-close/g)?.length, 1);
    assert.match(root.innerHTML, /1 remaining unit as result not logged/);
    root.click('[data-cancel-end-shooting]');
    assert.equal(root.querySelector('[data-confirm-end-shooting]'), null);
    root.click('[data-review-end-shooting]');
    root.click('[data-confirm-end-shooting]');
    assert.equal(session.getState().phase, 'charge');
    const activation = session.getState().history.find(event => event.type === 'shooting.unit_activated');
    assert.equal(activation.payload.actionType, 'unlogged');
    assert.equal(getTargetThreatImpact(session.getState(), { playerId:'p2', targetUnitId:'exo' }).activations, 0);
  } finally { screen.destroy(); }
});

test('opponent shooter can be chosen by name and resolve damage without Advisor ownership errors', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const initial=testState();
  initial.activePlayer='p2'; initial.battle.activePlayerId='p2';
  initial.units[1].profile.weaponIds=['bio'];
  const session=createGameSession(initial), root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
  try {
    root.click('[data-select-phase-unit]','marine');
    const panel = root.innerHTML.split('<section class="shoot-tabletop__control-panel">')[1];
    const header = panel.split('<div class="shoot-tabletop__control-scroll">')[0];
    assert.match(header, /<strong>Intercessor Squad<\/strong>[\s\S]*?class="phase-selected-vitals"[\s\S]*?W 10[\s\S]*?models[\s\S]*?Battle-shock: Off/);
    assert.equal((panel.match(/class="phase-selected-vitals"/g) ?? []).length, 1);
    root.click('[data-choice-shoot]');
    assert.match(root.innerHTML,/data-attack/);
    root.click('[data-shoot-target-choice]','exo'); root.click('[data-shoot-damage-plus]'); root.click('[data-attack]');
    assert.equal(session.getState().units.find(u=>u.id==='exo').wounds,13);
    assert.equal(session.getState().history.filter(e=>e.type==='combat.attack_resolved').length,1);
    root.click('[data-finish-unit]');
    assert.ok(session.getState().history.some(e=>e.type==='combat.activation_finished'&&e.payload.unitId==='marine'));
    root.click('[data-map-unit-id]','marine');
    assert.equal(root.querySelector('[data-attack]'),null);
  } finally { screen.destroy(); }
});

test('classic Shooting opens the linked Primary mission picker instead of the legacy action selector', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const state = testState();
  state.battlefieldMap = { missionSetup: { myDisposition: 'Disruption', opponentDisposition: 'Take and Hold' } };
  const session = createGameSession(state), root = fakeDom();
  const screen = createShootingScreen(root, {
    session,
    perspectivePlayerId: 'p1',
    gameData,
    layoutMode: 'classic'
  });
  try {
    root.click('[data-shoot-unit]');
    assert.ok(root.querySelector('[data-choice-action-toggle]'));
    assert.equal(root.querySelector('[data-choice-action]'), null,
      'linked Primary Action controls stay collapsed until explicitly opened');
    root.click('[data-choice-action-toggle]');
    assert.match(root.innerHTML, /mission-action-picker/);
    assert.ok(root.querySelector('[data-choice-action]'));
    assert.match(root.innerHTML, /Death Trap/);
    root.change('[data-choice-action]', 'primary:p1:primary-death-trap');
    assert.ok(root.querySelector('[data-action-terrain]'));
    assert.match(root.innerHTML, /data-action-rules-confirmed/);
    assert.match(root.innerHTML, /Action requirements met/);
  } finally { screen.destroy(); }
});


test('Shooting map identifies selected unit and target without opening the Units drawer',()=>{
  clearCommandHandlers(); registerCoreCommandHandlers();
  const session=createGameSession(testState()), root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
  try {
    assert.doesNotMatch(root.innerHTML,/data-shoot-map-identity/);
    root.click('[data-map-unit-id]','exo');
    assert.match(root.innerHTML,/<div class="combat-map-toolbar-identity" data-shoot-map-identity[^>]*>[\s\S]*?<small>Selected unit<\/small><strong>Exocrine<\/strong>/);
    root.click('[data-map-unit-id]','marine');
    assert.match(root.innerHTML,/<small>Target<\/small><strong>Intercessor Squad<\/strong>/);
    assert.match(root.innerHTML,/<small>Shooter<\/small><strong>Exocrine<\/strong>/);
    root.click('[data-choice-not-shoot]');
    assert.doesNotMatch(root.innerHTML,/data-shoot-map-identity/);
  } finally {screen.destroy();}
});
test('selected-unit name uses normal toolbar flow without covering the map',()=>{
  const css=readFileSync(new URL('../../src/ui/styles/live-map-key.css',import.meta.url),'utf8');
  const rule=css.match(/\.combat-map-toolbar-identity\s*\{([^}]+)\}/)?.[1]??'';
  assert.match(rule,/display:flex/);
  assert.match(rule,/flex:1 1 220px/);
  assert.doesNotMatch(rule,/position:absolute|position:fixed/);
  assert.match(css,/\.combat-map-toolbar-identity__item strong\s*\{[^}]*text-overflow:ellipsis/);
  assert.match(css,/flex-wrap:wrap !important/);
});

test('both tabletop Shooting turns pin identity, round and vitals and keep reference below weapon choices', () => {
  for (const activePlayer of ['p1', 'p2']) {
    clearCommandHandlers(); registerCoreCommandHandlers();
    const initial = testState();
    initial.activePlayer = activePlayer;
    initial.battle.activePlayerId = activePlayer;
    initial.units[1].profile.weaponIds = ['bio'];
    const shooter = activePlayer === 'p1' ? 'exo' : 'marine';
    const target = activePlayer === 'p1' ? 'marine' : 'exo';
    const session = createGameSession(initial), root = fakeDom();
    const screen = createShootingScreen(root, {session, perspectivePlayerId:'p1', gameData});
    try {
      root.click('[data-select-phase-unit]', shooter);
      root.click('[data-choice-shoot]');
      root.click('[data-shoot-target-choice]', target);
      const html = root.innerHTML;
      const panel = html.split('<section class="shoot-tabletop__control-panel">')[1];
      const scroll = panel.indexOf('class="shoot-tabletop__control-scroll"');
      const header = panel.slice(0,scroll);
      assert.ok(scroll>0);
      assert.match(header, /class="shoot-tabletop__unit-header"/);
      assert.match(header, /Shooting · Round 2/);
      assert.match(header, /Battle-shock: Off/);
      assert.match(header, new RegExp('data-view-key="phase-selected-vitals-'+shooter+'"'));
      assert.ok(header.indexOf('combat-workspace__unit-identity') < header.indexOf('shoot-tabletop__phase-heading'));
      assert.ok(header.indexOf('shoot-tabletop__phase-heading') < header.indexOf('shoot-tabletop__unit-status'));
      const positions = ['data-change-shooter','class="shoot-target-picker','class="shoot-tabletop__attack-reference','class="shoot-weapon-picker','class="shoot-tabletop__advisor"','class="shoot-tabletop__defensive-controls','class="shoot-tabletop__history"'].map(marker=>panel.indexOf(marker));
      assert.ok(positions.every((index,i)=>index>=0 && (i===0 || index>positions[i-1])), 'target, selectable reference, effects, forecast, defenses and history order');
      const toolbar=html.match(/<nav class="live-map__tools"[^>]*>([\s\S]*?)<\/nav>/)?.[1]??'';
      assert.match(toolbar,/data-shoot-map-identity/);
      assert.match(toolbar,/data-live-map-zoom/);
      assert.doesNotMatch(html.slice(html.indexOf('data-live-map-viewport>')),/data-shoot-map-identity/);
      assert.equal((html.match(/data-shoot-map-identity/g)??[]).length,1);
      assert.doesNotMatch(panel,/class="shoot-weapon-picker__choices"/);
      assert.match(panel,/data-shoot-weapon-choice=/);
      assert.match(panel, /data-shoot-damage-plus/);
      assert.match(panel, /data-finish-unit/);
      assert.equal(session.getState().history.filter(e=>e.type==='combat.attack_resolved').length,0);
    } finally {screen.destroy();}
  }
});

test('active Cleanse uses shared Mission Action and resolves the unit without scoring', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const state = testState();
  state.scoring = {...state.scoring, secondaryMissionModeByPlayer:{p1:'tactical'}, secondaryMissions:[
    {instanceId:'cleanse-1',playerId:'p1',definitionId:'secondary-cleanse',status:'active',
      drawnRound:2,drawnTurn:1,definition:{id:'secondary-cleanse',name:'Cleanse',category:'secondary',missionMode:'tactical',scoringWindows:[]}}
  ]};
  const session=createGameSession(state),root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
  try {
    root.click('[data-map-unit-id]','exo');
    assert.ok(root.querySelector('[data-choice-action-toggle]'));
    root.click('[data-choice-shoot]');
    assert.equal(root.node('[data-choice-shoot]').getAttribute('aria-pressed'),'true');
    assert.equal(root.node('[data-choice-not-shoot]').disabled,false);
    assert.equal(root.node('[data-choice-action-toggle]').disabled,false);
    root.click('[data-choice-action-toggle]');
    assert.ok(root.node('[data-manual-secondary-action]','secondary-cleanse'));
    root.click('[data-manual-secondary-action]','secondary-cleanse');
    const next=session.getState();
    const events=next.history.filter(e=>e.type==='shooting.unit_activated');
    assert.equal(events.length,1);
    assert.equal(events[0].payload.actionType,'mission_action');
    assert.equal(events[0].payload.missionName,'Cleanse');
    assert.equal(events[0].payload.manualSecondaryAction,true);
    assert.equal(events[0].payload.missionInstanceId,undefined);
    assert.deepEqual(next.victoryPoints,state.victoryPoints);
    assert.equal(next.scoring.secondaryMissions[0].status,'active');
    assert.equal(next.history.some(e=>e.type==='combat.attack_resolved'),false);
  } finally {screen.destroy();}
});

test('compact Shooting shows damage only for a valid attack and records zero damage without ending the unit', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const initial = testState();
  initial.units[0].profile.weaponIds.push('sidearm');
  const session = createGameSession(initial), root = fakeDom();
  const screen = createShootingScreen(root, {
    session, perspectivePlayerId:'p1',
    gameData:{weapons:[...gameData.weapons,{...gameData.weapons[0],id:'sidearm',name:'Sidearm'}]}
  });
  try {
    root.click('[data-map-unit-id]','exo');
    root.click('[data-choice-shoot]');
    assert.equal(root.querySelector('[data-shoot-damage-plus]'),null);
    assert.equal(root.node('[data-attack]').disabled,true);
    root.click('[data-shoot-target-choice]','marine');
    assert.ok(root.node('[data-shoot-damage-plus]'));
    assert.equal(root.node('[data-attack]').disabled,false);
    assert.match(root.innerHTML,/Record combined damage/);
    root.click('[data-shoot-weapon-choice]','bio');
    assert.ok(root.node('[data-shoot-damage-plus]'));
    assert.equal(root.node('[data-attack]').disabled,false);
    const footer = root.innerHTML.split('<footer class="shoot-tabletop__footer">')[1].split('</footer>')[0];
    assert.doesNotMatch(footer,/data-phase-end-disabled/);
    assert.match(footer,/data-finish-unit/);
    assert.match(footer,/data-workspace-panel-close/);
    assert.equal(root.querySelector('[data-phase-end-disabled]'),null);
    root.click('[data-shoot-target-clear]');
    assert.equal(root.querySelector('[data-shoot-damage-plus]'),null);
    assert.equal(root.node('[data-attack]').disabled,true);
    root.click('[data-shoot-target-choice]','marine');
    root.click('[data-attack]');
    assert.equal(session.getState().units.find(u=>u.id==='marine').wounds,10);
    assert.equal(session.getState().history.filter(e=>e.type==='combat.attack_resolved').length,1);
    assert.equal(session.getState().history.some(e=>e.type==='combat.activation_finished'),false);
    assert.equal(session.getState().phase,'shooting');
    root.click('[data-finish-unit]');
    assert.equal(root.querySelector('[data-phase-end-disabled]'),null);
    assert.ok(root.node('[data-complete]'));
    assert.equal(root.innerHTML.split('<footer class="shoot-tabletop__footer">')[1].split('</footer>')[0].match(/data-workspace-panel-close/g)?.length, 1);
  } finally { screen.destroy(); }
});

test('Shoot remains revisable in both layouts; changing to Do not shoot records only one choice',()=>{
  for(const layoutMode of ['tabletop','classic']){
    clearCommandHandlers();registerCoreCommandHandlers();
    const session=createGameSession(testState()),root=fakeDom();
    const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData,layoutMode});
    try{
      if(layoutMode==='tabletop')root.click('[data-map-unit-id]','exo');
      else root.click('[data-shoot-unit]','exo');
      root.click('[data-choice-shoot]');
      assert.equal(root.node('[data-choice-shoot]').getAttribute('aria-pressed'),'true');
      root.click('[data-choice-shoot]'); // no duplicate activation
      assert.equal(root.node('[data-choice-not-shoot]').disabled,false);
      root.click('[data-choice-not-shoot]');
      const events=session.getState().history.filter(e=>e.type==='shooting.unit_activated');
      assert.equal(events.length,1);
      assert.equal(events[0].payload.actionType,'not_shoot');
      assert.equal(root.querySelector('[data-choice-not-shoot]'),null);
    }finally{screen.destroy();}
  }
});

test('recording a zero-damage attack locks alternative Shooting choices',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const session=createGameSession(testState()),root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData,
    missionActions:[{id:'primary-demo',name:'Primary Action',missionKind:'primary'}]});
  try{
    root.click('[data-map-unit-id]','exo');
    root.click('[data-choice-shoot]');
    root.click('[data-shoot-target-choice]','marine');
    root.click('[data-attack]');
    assert.equal(session.getState().history.filter(e=>e.type==='combat.attack_resolved').length,1);
    assert.equal(root.node('[data-choice-not-shoot]').disabled,true);
    assert.equal(root.node('[data-choice-action-toggle]').disabled,true);
    assert.equal(root.node('[data-choice-shoot]').getAttribute('aria-pressed'),'true');
  }finally{screen.destroy();}
});

test('tabletop Shooting records total damage without choosing a weapon and retains shooter for split fire',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();
 const initial=testState();
 initial.units[0].profile.weaponIds.push('sidearm');
 initial.units.push({...initial.units[1],id:'marine2',name:'Second Intercessor Squad'});
 const session=createGameSession(initial),root=fakeDom(),screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData:{weapons:[...gameData.weapons,{...gameData.weapons[0],id:'sidearm',name:'Sidearm'}]}});
 try{
  root.click('[data-map-unit-id]','exo');root.click('[data-choice-shoot]');
  root.click('[data-shoot-target-choice]','marine');root.click('[data-shoot-damage-plus]');root.click('[data-shoot-damage-plus]');
  root.click('[data-attack]');
  assert.equal(session.getState().units.find(u=>u.id==='marine').wounds,8);
  assert.equal(root.node('[data-attack]').disabled,true);
  root.click('[data-shoot-target-choice]','marine2');
  root.click('[data-shoot-weapon-choice]','bio');
  root.click('[data-shoot-damage-plus]');root.click('[data-shoot-record-total]');
  assert.equal(session.getState().units.find(u=>u.id==='marine2').wounds,9);
  const attacks=session.getState().history.filter(e=>e.type==='combat.attack_resolved').map(e=>e.payload);
  assert.deepEqual(attacks.map(p=>[p.attackerId,p.targetId,p.actualDamage,p.recordingMode,p.expectedDamage]),[['exo','marine',2,'combined',null],['exo','marine2',1,'combined',null]]);
  assert.equal(session.getState().history.filter(e=>e.type==='shooting.unit_activated').length,1);
  assert.ok(root.node('[data-finish-unit]'));
 }finally{screen.destroy();}
});


test('live Shooting reference exposes target totals and in-place corrections while preserving weapon selection',()=>{
 clearCommandHandlers(); registerCoreCommandHandlers();
 const state=testState();
 state.units[1]={...state.units[1],startingStrength:5,currentStrength:5,startingWounds:10,wounds:10,profile:{characteristics:{toughness:4,save:3,wounds:2}}};
 const session=createGameSession(state),root=fakeDom();
 const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
 try {
   root.click('[data-map-unit-id]','exo');root.click('[data-choice-shoot]');
   root.click('[data-shoot-weapon-choice]','bio');root.click('[data-shoot-target-choice]','marine');
   assert.match(root.innerHTML,/Wounds left<\/small><strong>10 \/ 10/);
   assert.match(root.innerHTML,/Models left<\/small><strong>5 \/ 5/);
   assert.match(root.innerHTML,/Correct target status/);
   assert.match(root.innerHTML,/data-confirm-target-vitals/);
   const draft=root.innerHTML.split('data-target-correction-draft')[1].split('data-view-key="target-live-adjustments-')[0];
   assert.match(draft,/data-target-vitals-step="-1"/);
   assert.match(draft,/data-cancel-target-vitals/);
   assert.match(draft,/<div class="shoot-target-correction__actions"><button[^>]*data-confirm-target-vitals[^>]*>Confirm correction<\/button><button[^>]*data-cancel-target-vitals[^>]*>Cancel correction<\/button><\/div>/);
   assert.equal((draft.match(/data-cancel-target-vitals/g) ?? []).length,1);
   const css=readFileSync(new URL('../../src/ui/styles/shooting-panel.css',import.meta.url),'utf8');
   assert.match(css,/\.shoot-target-correction__actions\s*\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
   assert.match(css,/\.shoot-target-correction__actions button\s*\{[^}]*min-height:44px/);
   assert.match(css,/\[data-confirm-target-vitals\]\s*\{[^}]*grid-column:1; grid-row:1/);
   assert.match(css,/\[data-cancel-target-vitals\]\s*\{[^}]*grid-column:2; grid-row:1/);
   assert.match(root.innerHTML,/shooting-panel\.css\?v=phase-panel-width-dec18/);
   assert.doesNotMatch(draft,/data-adjust-unit-wounds|data-record-casualty|data-toggle-live-battle-shock/);
   assert.match(root.innerHTML,/Live adjustments · apply immediately/);
   session.dispatch({type:'unit.confirm_vitals',payload:{unitId:'marine',models:4,wounds:7}});
   assert.match(root.innerHTML,/Wounds left<\/small><strong>7 \/ 10/);
   assert.match(root.innerHTML,/Models left<\/small><strong>4 \/ 5/);
   assert.match(root.innerHTML,/data-shoot-weapon-choice="bio" aria-pressed="true"/);
   assert.match(root.innerHTML,/data-shoot-target-choice="marine" aria-pressed="true"/);
 } finally {screen.destroy();}
});


test('Shooting activation and attack each redraw once after synchronous session notification',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();
 const root=fakeDom(),session=createGameSession(testState());
 const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
 try {
   root.click('[data-map-unit-id]','exo');
   let before=root.renderCount;
   root.click('[data-choice-shoot]');
   assert.equal(root.renderCount-before,1);
   root.click('[data-map-unit-id]','marine');
   root.click('[data-shoot-damage-plus]');
   before=root.renderCount;
   root.click('[data-attack]');
   assert.equal(root.renderCount-before,1);
   assert.equal(session.getState().history.filter(event=>event.type==='combat.attack_resolved').length,1);
 } finally {screen.destroy();}
});


test('target cover changes outgoing and incoming Shooting forecasts without changing battle state or entered damage',()=>{
  for (const perspectivePlayerId of ['p1','p2']) {
    clearCommandHandlers(); registerCoreCommandHandlers();
    const state=testState();
    state.units[1]={...state.units[1],startingStrength:1,currentStrength:1,startingWounds:10,wounds:10,
      profile:{characteristics:{toughness:4,save:3,wounds:10}}};
    state.units.push({...state.units[1],id:'marine2',name:'Second target',position:{x:24,y:26}});
    const session=createGameSession(state), root=fakeDom();
    const screen=createShootingScreen(root,{session,perspectivePlayerId,gameData});
    try {
      root.click('[data-map-unit-id]','exo');root.click('[data-choice-shoot]');
      root.click('[data-shoot-weapon-choice]','bio');root.click('[data-shoot-target-choice]','marine');
      assert.match(root.innerHTML,/Default: assumes in cover/);
      assert.equal(root.node('[data-shoot-cover]','true').getAttribute('aria-pressed'),'true');
      assert.match(root.innerHTML,/Benefit of Cover: worsen Ballistic Skill by 1/i);
      const damageLabel=perspectivePlayerId==='p1'?'expected wounds removed':'Expected wounds removed';
      const damagePattern=new RegExp('<strong>([0-9.]+)</strong> *<span>'+damageLabel+'</span>');
      const coveredDamage=Number(root.innerHTML.match(damagePattern)?.[1]);
      assert.ok(Number.isFinite(coveredDamage)&&coveredDamage>0);
      root.click('[data-shoot-damage-plus]');
      const before=session.getState();
      root.click('[data-shoot-cover]','false');
      assert.equal(session.getState(),before);
      assert.equal(root.node('[data-shoot-cover]','false').getAttribute('aria-pressed'),'true');
      assert.doesNotMatch(root.innerHTML,/Benefit of Cover: worsen Ballistic Skill by 1/i);
      const exposedDamage=Number(root.innerHTML.match(damagePattern)?.[1]);
      assert.ok(Number.isFinite(exposedDamage)&&coveredDamage<exposedDamage);
      assert.match(root.innerHTML,/data-shoot-damage-value>1</);
      root.click('[data-shoot-target-choice]','marine2');
      assert.match(root.innerHTML,/Default: assumes in cover/);
      assert.equal(root.node('[data-shoot-cover]','true').getAttribute('aria-pressed'),'true');
      root.click('[data-shoot-damage-plus]');
      root.click('[data-attack]');
      const defaultEvent=session.getState().history.find(e=>e.type==='combat.attack_resolved');
      assert.equal(defaultEvent.payload.targetCover,true);
      assert.equal(defaultEvent.payload.targetCoverAssumed,true);
      assert.ok(defaultEvent.payload.reviewSnapshot.context.appliedRules.some(rule=>rule.includes('Benefit of Cover')));
      root.click('[data-shoot-target-choice]','marine');
      assert.equal(root.node('[data-shoot-cover]','false').getAttribute('aria-pressed'),'true');
      root.click('[data-shoot-damage-plus]');
      root.click('[data-attack]');
      const event=session.getState().history.filter(e=>e.type==='combat.attack_resolved').at(-1);
      assert.ok(event);
      assert.equal(event.payload.targetCover,false);
      assert.equal(event.payload.targetCoverAssumed,undefined);
      assert.equal(event.payload.actualDamage,1);
      assert.equal(session.getState().units.find(u=>u.id==='marine').wounds,9);
      assert.equal(session.getState().units.find(u=>u.id==='marine').characteristics?.cover,undefined);
      assert.ok(!(event.payload.reviewSnapshot.context.appliedRules??[]).some(rule=>rule.includes('Benefit of Cover')));
    } finally {screen.destroy();}
  }
});


test('cover override matches independent dice arithmetic, destruction chance and shooter isolation',()=>{
  const state=testState();
  state.units[1]={...state.units[1],startingStrength:1,currentStrength:1,startingWounds:10,wounds:10,
    profile:{characteristics:{toughness:4,save:3,wounds:10}}};
  state.units.push({...state.units[0],id:'exo2'});
  const weapon=gameData.weapons[0], key=JSON.stringify(['exo','marine']);
  const cover={...state,shootingCoverOverrides:new Map([[key,true]])};
  const check=(s,attackerId,w=weapon)=>getAttackDamageForecast(s,{attackerId,targetId:'marine',weapon:w,includeAllocation:true});
  // 6 attacks, BS 3+ exposed or 4+ in cover; S9/T4 wounds on 2+;
  // AP-3 against 3+ succeeds on 6+; 3 damage per failed save.
  const p0=(4/6)*(5/6)*(5/6), p1=(3/6)*(5/6)*(5/6);
  const kill=p=>15*p**4*(1-p)**2+6*p**5*(1-p)+p**6;
  const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,`${x} != ${y}`);
  const exposed=check(state,'exo'),covered=check(cover,'exo');
  near(exposed.expectedDamage,18*p0); near(covered.expectedDamage,18*p1);
  near(exposed.allocation.destructionProbability,kill(p0)); near(covered.allocation.destructionProbability,kill(p1));
  near(check(cover,'exo2').expectedDamage,exposed.expectedDamage);
  const defaults={...state,shootingCoverDefault:true,shootingCoverOverrides:new Map([[key,false]])};
  near(check(defaults,'exo').expectedDamage,exposed.expectedDamage);
  near(check(defaults,'exo2').expectedDamage,covered.expectedDamage);
  near(check(cover,'exo',{...weapon,characteristics:{...weapon.characteristics,ignoresCover:true}}).expectedDamage,exposed.expectedDamage);
  const ranking=getShootingTargetComparison(cover,{playerId:'p1',attackerId:'exo',weapon}).comparisons.find(c=>c.targetUnitId==='marine');
  near(ranking.expectedDamage,covered.allocation.expectedDamage);
  near(ranking.destructionProbability,kill(p1));
});


test('live Shooting exposes one immediate re-roll button per selected army and redraws its used state',()=>{
  for (const perspectivePlayerId of ['p1','p2']) {
    clearCommandHandlers(); registerCoreCommandHandlers();
    const state=testState(); state.commandPoints={p1:2,p2:2};
    const session=createGameSession(state),root=fakeDom();
    const screen=createShootingScreen(root,{session,perspectivePlayerId,gameData});
    try {
      root.click('[data-map-unit-id]','exo');root.click('[data-choice-shoot]');
      root.click('[data-shoot-weapon-choice]','bio');root.click('[data-shoot-target-choice]','marine');
      assert.equal(root.querySelectorAll('[data-command-reroll-use]').length,2);
      const correctionIndex=root.innerHTML.indexOf('Correct target status');
      assert.ok(correctionIndex>0);
      assert.ok(root.innerHTML.indexOf('data-shoot-cover="true"')<correctionIndex);
      assert.ok(root.innerHTML.indexOf('data-command-reroll-direct="shooting-attack"')<correctionIndex);
      assert.ok(root.innerHTML.indexOf('data-command-reroll-direct="save"')<correctionIndex);
      assert.doesNotMatch(root.innerHTML,/data-command-reroll-type|data-command-reroll-confirm/);
      const press=(type,unitId)=>{
        const button=root.node('[data-command-reroll-direct]',type);
        button.closest=selector=>selector==='[data-command-reroll-use]'?button:{getAttribute:()=>unitId};
        root.click('[data-command-reroll-direct]',type);
      };
      press('shooting-attack','exo');
      assert.equal(session.getState().commandPoints.p1,1);
      assert.equal(session.getState().commandPoints.p2,2);
      assert.equal(root.node('[data-command-reroll-direct]','shooting-attack').disabled,true);
      assert.equal(root.node('[data-command-reroll-direct]','save').disabled,false);
      press('save','marine');
      assert.equal(session.getState().commandPoints.p2,1);
      assert.equal(root.node('[data-command-reroll-direct]','save').disabled,true);
      assert.match(root.innerHTML,/data-shoot-weapon-choice="bio" aria-pressed="true"/);
      assert.match(root.innerHTML,/data-shoot-target-choice="marine" aria-pressed="true"/);
      assert.equal(session.getState().history.filter(event=>event.type==='combat.attack_resolved').length,0);
    } finally {screen.destroy();}
  }
});

test('ranged usage indicator and same-target confirmation',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const session=createGameSession(testState()),root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
  try {
    root.click('[data-map-unit-id]','exo');
    root.click('[data-choice-shoot]');
    root.click('[data-shoot-weapon-choice]','bio');
    root.click('[data-shoot-target-choice]','marine');
    root.click('[data-shoot-damage-plus]');
    root.click('[data-attack]');
    const attacks=()=>session.getState().history.filter(e=>e.type==='combat.attack_resolved');
    assert.equal(attacks().length,1);
    assert.match(root.innerHTML,/is-selected is-recorded/);
    assert.equal(root.node('[data-attack]').disabled,true);
    root.click('[data-attack]');
    assert.equal(attacks().length,1);
    root.click('[data-shoot-repeat-confirm]');
    assert.equal(root.node('[data-attack]').disabled,false);
    root.click('[data-attack]');
    assert.equal(attacks().length,2);
    assert.equal(root.node('[data-attack]').disabled,true);
  }finally{screen.destroy();}
});

test('blocked shooting identifies shooter and target and resumes after a confirmed pair correction',()=>{
  clearCommandHandlers(); registerCoreCommandHandlers();
  const initial=testState();
  initial.units[0].keywords=['Infantry'];
  initial.units[0].name='Friendly shooter';
  initial.units[1].keywords=['Infantry'];
  initial.units.push({id:'other',name:'Other target',ownerId:'p2',status:'deployed',wounds:5,
    position:{x:30,y:20},keywords:['Infantry']});
  initial.history.push({type:'charge.outcome_recorded',payload:{unitId:'marine',targetIds:['exo'],outcome:'successful',round:1,turn:1}});
  const session=createGameSession(initial),root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',gameData});
  try {
    root.click('[data-select-phase-unit]','exo');root.click('[data-choice-shoot]');
    root.click('[data-shoot-unavailable-choice]','other');
    assert.match(root.innerHTML,/Shooter · Friendly shooter/);
    assert.match(root.innerHTML,/Target · Other target/);
    assert.match(root.innerHTML,/data-other-unit-id=/);
    session.dispatch({type:'unit.clear_engagement',payload:{unitId:'exo',otherUnitId:'marine'}});
    assert.doesNotMatch(root.innerHTML,/<strong>Shot unavailable<\/strong>/);
    assert.match(root.innerHTML,/Change target · Other target/);
  } finally {screen.destroy();}
});
