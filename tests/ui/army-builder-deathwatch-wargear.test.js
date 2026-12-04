import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { createArmyRosterPanel } from '../../src/ui/army-roster-panel.js';

function control(tag, attrs = {}) {
  const node = {
    tagName: tag.toUpperCase(),
    attrs,
    value: attrs.value ?? '',
    checked: attrs.checked === true,
    disabled: false,
    matches(selector) {
      return selector.split(',').some(part => {
        const trimmed = part.trim();
        const attr = trimmed.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
        if (!attr) return false;
        if (!Object.hasOwn(node.attrs, attr[1])) return false;
        return attr[2] == null || String(node.attrs[attr[1]]) === attr[2];
      });
    },
    closest(selector) { return node.matches(selector) ? node : null; },
    getAttribute(name) { return Object.hasOwn(node.attrs, name) ? String(node.attrs[name]) : null; }
  };
  return node;
}

function createContainer() {
  const listeners = new Map();
  let html = '';
  const root = {
    get innerHTML() { return html; },
    set innerHTML(value) { html = String(value); },
    contains() { return true; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener() {},
    replaceChildren() { html = ''; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    emit(type, event) { for (const fn of listeners.get(type) ?? []) fn(event); }
  };
  return root;
}

function memoryStore(roster) {
  let saved = structuredClone(roster);
  return {
    saved: () => saved,
    async list() { return [{ id: saved.id, name: saved.name }]; },
    async load() { return { roster: structuredClone(saved) }; },
    async save({ roster: next }) { saved = structuredClone(next); },
    async remove() {}
  };
}

test('Space Marines fixture: Deathwatch Terminator weapon taps update a legal loadout', async () => {
  const text = await readFile(new URL('../fixtures/space-marines-official-app.txt', import.meta.url), 'utf8');
  const imported = importWarhammerAppRoster({
    text, faction: 'Space Marines', name: "Jared's list", pointsLimit: 2000, id: 'sm'
  });
  const terminators = imported.roster.units.filter(unit => unit.datasheetId === 'space-marines:deathwatch-terminator-squad');
  assert.equal(terminators.length, 2);
  assert.equal(terminators[0].loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(terminators[0].equippedWargear.find(item => item.name === 'Storm Bolter and Power Fist')?.quantity, 5);
  const store = memoryStore(imported.roster);
  const root = createContainer();
  const panel = createArmyRosterPanel(root, { store, players: [], canApply: false });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-roster-load': 'sm' }) });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-view-unit-detail': terminators[0].id }) });
  await new Promise(resolve => setImmediate(resolve));
  const adds = [...root.innerHTML.matchAll(/<button type="button" data-wargear-step="1"[^>]*>/g)].map(match => match[0]);
  assert.ok(adds.length >= 5);
  assert.ok(adds.some(button => !button.includes('disabled')), 'weapon steppers must accept a tap');
  root.emit('click', { preventDefault() {}, target: control('button', {
    'data-wargear-step': '1',
    'data-wargear-slot': 'model-loadout',
    'data-wargear-name': 'Thunder Hammer and Storm Shield'
  }) });
  assert.match(root.innerHTML, /aria-label="Thunder Hammer and Storm Shield quantity">1</);
  root.emit('click', { target: control('button', { 'data-save-unit': terminators[0].id }) });
  await new Promise(resolve => setImmediate(resolve));
  const saved = store.saved().units.find(unit => unit.id === terminators[0].id);
  assert.equal(saved.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(saved.equippedWargear.find(item => item.name === 'Storm Bolter and Power Fist')?.quantity, 4);
  assert.equal(saved.equippedWargear.find(item => item.name === 'Thunder Hammer and Storm Shield')?.quantity, 1);

  const eradicator = imported.roster.units.find(unit => unit.name.startsWith('Eradicator'));
  root.emit('click', { target: control('button', { 'data-view-unit-detail': eradicator.id }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(root.innerHTML, /data-wargear-special="rifle"[^>]*data-wargear-name="Multi-melta"[^>]*checked/);
  root.emit('change', { target: control('input', {
    'data-wargear-special': 'rifle', 'data-wargear-name': 'Multi-melta', checked: false
  }) });
  assert.match(root.innerHTML, /data-wargear-name="Multi-melta"/);
  assert.doesNotMatch(root.innerHTML, /data-wargear-name="Multi-melta"[^>]*checked/);

  const impulsor = imported.roster.units.find(unit => unit.name === 'Impulsor');
  root.emit('click', { target: control('button', { 'data-view-unit-detail': impulsor.id }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(root.innerHTML, /data-wargear-choice="impulsor-side-guns:0"/);
  assert.match(root.innerHTML, /data-wargear-toggle="Shield Dome"/);
  root.emit('change', { target: control('input', {
    'data-wargear-choice': 'impulsor-side-guns:0', value: 'Fragstorm Grenade Launchers'
  }) });
  assert.match(root.innerHTML, /value="Fragstorm Grenade Launchers"[^>]*checked/);
  root.emit('change', { target: control('input', { 'data-wargear-toggle': 'Shield Dome', checked: true }) });
  assert.match(root.innerHTML, /data-wargear-toggle="Shield Dome"[^>]*checked/);
  panel.destroy();
});
