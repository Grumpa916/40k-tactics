import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { unitChoiceLabel } from '../../src/ui/army-unit-choice-label.js';
import { renderAttachmentControls, renderCompactLeaderAttach } from '../../src/ui/army-builder-attachments.js';
import { renderRosterRows } from '../../src/ui/army-roster-rows.js';
import { createArmyRosterPanel } from '../../src/ui/army-roster-panel.js';
import { renderDeployBeginView } from '../../src/ui/deploy-begin-view.js';

function catalogUnit(id, name, extra = {}) {
  const candidate = ARMY_UNIT_CATALOG.find(unit => unit.name === name);
  return {
    id, name: candidate.name, datasheetId: candidate.id,
    datasheet: structuredClone(candidate.datasheet),
    modelCount: extra.modelCount ?? candidate.defaultModelCount ?? 1,
    points: extra.points ?? candidate.defaultPoints,
    pointsOptions: candidate.pointsOptions ?? [],
    notes: '',
    ...extra
  };
}

test('duplicate bodyguards are distinguished with and without nicknames', () => {
  const trajann = catalogUnit('trajann', 'Trajann Valoris');
  const first = catalogUnit('allarus-a', 'Allarus Custodians', { modelCount: 3, points: 165 });
  const second = catalogUnit('allarus-b', 'Allarus Custodians', { modelCount: 2, points: 110 });
  const units = [trajann, first, second];
  assert.equal(unitChoiceLabel(first, units), 'Allarus Custodians #1 · 3 models · 165 pts');
  assert.equal(unitChoiceLabel(second, units), 'Allarus Custodians #2 · 2 models · 110 pts');
  assert.equal(unitChoiceLabel(trajann, units), 'Trajann Valoris');
  const detail = renderAttachmentControls(trajann, { units }, false);
  const row = renderCompactLeaderAttach(trajann, { units });
  for (const html of [detail, row]) {
    assert.match(html, /Allarus Custodians #1 · 3 models · 165 pts/);
    assert.match(html, /Allarus Custodians #2 · 2 models · 110 pts/);
    assert.equal((html.match(/<option value="allarus-/g) ?? []).length, 2);
  }
  const rows = renderRosterRows(units, '', 'Adeptus Custodes');
  assert.match(rows, /Allarus Custodians #1 · 3 models · 165 pts/);
  assert.match(rows, /Allarus Custodians #2 · 2 models · 110 pts/);

  first.nickname = 'Anvil';
  second.nickname = 'Rearguard';
  const namedDetail = renderAttachmentControls(trajann, { units }, false);
  const namedRow = renderCompactLeaderAttach(trajann, { units });
  for (const html of [namedDetail, namedRow]) {
    assert.match(html, /Anvil · Allarus Custodians/);
    assert.match(html, /Rearguard · Allarus Custodians/);
    assert.doesNotMatch(html, /Allarus Custodians #1/);
  }
  assert.match(renderRosterRows(units, '', 'Adeptus Custodes'), /Anvil · Allarus Custodians/);
});

test('attaching Trajann selects the bodyguard that was labeled, including after reload', async () => {
  const trajann = catalogUnit('trajann', 'Trajann Valoris');
  const first = catalogUnit('allarus-a', 'Allarus Custodians', { modelCount: 3, points: 165 });
  const second = catalogUnit('allarus-b', 'Allarus Custodians', { modelCount: 2, points: 110, nickname: 'Rearguard' });
  let saved = {
    schemaVersion: 1, id: 'custodes', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000,
    detachments: ["Lions of the Emperor"], units: [trajann, first, second]
  };
  const store = {
    async list() { return [{ id: saved.id, name: saved.name }]; },
    async load() { return { roster: structuredClone(saved) }; },
    async save({ roster }) { saved = structuredClone(roster); },
    async remove() {}
  };
  const listeners = new Map();
  const root = {
    innerHTML: '',
    contains() { return true; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener() {},
    replaceChildren() {},
    querySelector(selector) {
      if (selector === '[data-bodyguard-choice="trajann"]') return { value: 'allarus-b' };
      return null;
    },
    querySelectorAll() { return []; },
    emit(type, event) { for (const fn of listeners.get(type) ?? []) fn(event); }
  };
  const click = (attrs) => root.emit('click', { target: {
    disabled: false,
    matches: (selector) => selector.split(',').some(part => part.trim() === '[' + Object.keys(attrs)[0] + ']'),
    getAttribute: (name) => attrs[name] ?? null,
    closest(selector) { return this.matches(selector) ? this : null; }
  }});
  const panel = createArmyRosterPanel(root, { store, players: [], canApply: false });
  await new Promise(resolve => setImmediate(resolve));
  await click({ 'data-roster-load': 'custodes' });
  await new Promise(resolve => setImmediate(resolve));
  await click({ 'data-view-unit-detail': 'trajann' });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(root.innerHTML, /Allarus Custodians #1 · 3 models · 165 pts/);
  assert.match(root.innerHTML, /Rearguard · Allarus Custodians/);
  await click({ 'data-attach-leader': 'trajann' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.units.find(unit => unit.id === 'trajann').attachedToBodyguardId, 'allarus-b');
  panel.destroy();
  const reloaded = await store.load();
  assert.equal(reloaded.roster.units.find(unit => unit.id === 'trajann').attachedToBodyguardId, 'allarus-b');
  assert.equal(reloaded.roster.units.find(unit => unit.id === 'allarus-b').attachedLeaderIds[0], 'trajann');
});

test('transport pickers distinguish duplicate carriers', () => {
  const state = {
    players: [{ id: 'p1', name: 'You' }],
    units: [
      { id: 'marine', ownerId: 'p1', name: 'Intercessor Squad', status: 'deployed', modelCount: 5 },
      { id: 'imp-a', ownerId: 'p1', name: 'Impulsor', status: 'deployed', datasheetId: 'space-marines:impulsor', modelCount: 1, points: 70 },
      { id: 'imp-b', ownerId: 'p1', name: 'Impulsor', status: 'deployed', datasheetId: 'space-marines:impulsor', modelCount: 1, points: 80, nickname: 'Spare' }
    ],
    preparation: { formations: {} },
    battle: { status: 'deployment' }
  };
  assert.equal(unitChoiceLabel(state.units[1], state.units), 'Impulsor #1 · 1 model · 70 pts');
  assert.equal(unitChoiceLabel(state.units[2], state.units), 'Spare · Impulsor');
  const html = renderDeployBeginView(state, { transportsOpen: true });
  if (html.includes('data-deploy-transport')) {
    assert.match(html, /Impulsor #1 · 1 model · 70 pts/);
    assert.match(html, /Spare · Impulsor/);
  }
});
