import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { createArmyRosterPanel } from '../../src/ui/army-roster-panel.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { getEligibleBodyguards } from '../../src/state/leader-bodyguard-attachments.js';

function matchesPart(node, part) {
  const buttonAttr = part.match(/^button\[([^\]]+)\]$/);
  if (buttonAttr) return node.tagName === 'BUTTON' && Object.hasOwn(node.attrs, buttonAttr[1]);
  const attr = part.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
  if (!attr) return part === node.tagName.toLowerCase();
  if (!Object.hasOwn(node.attrs, attr[1])) return false;
  return attr[2] == null || String(node.attrs[attr[1]]) === attr[2];
}
function control(tag, attrs = {}, parent = null) {
  const node = {
    tagName: tag.toUpperCase(),
    attrs,
    parent,
    value: attrs.value ?? '',
    disabled: false,
    matches(selector) { return selector.split(',').some(part => matchesPart(node, part.trim())); },
    closest(selector) {
      for (let current = node; current; current = current.parent) {
        if (current.matches(selector)) return current;
      }
      return null;
    },
    getAttribute(name) { return Object.hasOwn(node.attrs, name) ? String(node.attrs[name]) : null; }
  };
  return node;
}

function createContainer() {
  const listeners = new Map();
  const fields = new Map();
  let html = '';
  let renders = 0;
  const section = control('section', { 'data-portrait-pane': 'detail' });
  const root = {
    get innerHTML() { return html; },
    set innerHTML(value) { renders += 1; html = String(value); },
    renderCount: () => renders,
    contains() { return true; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener() {},
    replaceChildren() { html = ''; },
    querySelector(selector) {
      const nickname = selector.match(/^\[data-unit-nickname="([^"]+)"\]$/);
      if (nickname) return fields.get(nickname[1]) ?? null;
      const choice = selector.match(/^\[data-bodyguard-choice="([^"]+)"\]$/);
      if (choice && root.bodyguards.has(choice[1])) return { value: root.bodyguards.get(choice[1]) };
      return null;
    },
    querySelectorAll() { return []; },
    bodyguards: new Map(),
    field(id) {
      let input = fields.get(id);
      if (!input) {
        input = control('input', { 'data-unit-nickname': id, type: 'text' }, section);
        fields.set(id, input);
      }
      return input;
    },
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

function detailIds(html) {
  return [...new Set([...html.matchAll(/data-view-unit-detail="([^"]+)"/g)].map(match => match[1]))];
}
function nicknameInHtml(html, nickname) {
  return html.includes(nickname + ' · ') || html.includes(nickname + ' ·');
}

async function settle() { await new Promise(resolve => setImmediate(resolve)); }

async function openBuilder(roster) {
  const store = memoryStore(roster);
  const root = createContainer();
  const panel = createArmyRosterPanel(root, { store, players: [], canApply: false });
  await settle();
  if (roster.id) {
    root.emit('click', { target: control('button', { 'data-roster-load': roster.id }) });
    await settle();
  }
  return { store, root, panel };
}

async function typeNickname(root, unitId, nickname) {
  const input = root.field(unitId);
  input.value = '';
  const before = root.renderCount();
  root.emit('click', { pointerType: 'touch', preventDefault() {}, target: input });
  root.emit('pointerup', { pointerType: 'touch', target: input });
  assert.equal(root.renderCount(), before, unitId + ' nickname tap rebuilt the editor');
  for (const character of nickname) {
    input.value += character;
    root.emit('input', { target: input, inputType: 'insertText', data: character });
    assert.equal(root.renderCount(), before, unitId + ' nickname input rebuilt the editor');
  }
  assert.equal(input.value, nickname);
  const shown = root.innerHTML.match(new RegExp('data-unit-nickname="' + unitId + '"[^>]*value="([^"]*)"'));
  assert.ok(shown, unitId + ' has no nickname field');
  return input;
}

async function saveUnit(root, unitId) {
  root.emit('click', { pointerType: 'touch', target: control('button', { 'data-save-unit': unitId }) });
  await settle();
}

test('every catalog datasheet accepts a nickname by tap and keeps it after reload', async () => {
  const byFaction = new Map();
  for (const candidate of ARMY_UNIT_CATALOG) {
    if (!byFaction.has(candidate.faction)) byFaction.set(candidate.faction, []);
    byFaction.get(candidate.faction).push(candidate);
  }
  assert.ok(byFaction.has('Adeptus Custodes'));
  assert.ok(byFaction.has('Tyranids'));
  assert.ok(byFaction.has('Space Marines'));
  assert.ok(byFaction.get('Space Marines').some(unit => unit.id === 'space-marines:deathwatch-terminator-squad'));
  const counts = {};
  const failures = [];
  for (const [faction, candidates] of byFaction) {
    counts[faction] = candidates.length;
    const roster = {
      schemaVersion: 1, id: 'roster-' + faction, name: faction + ' nicknames', faction,
      pointsLimit: 20000, units: [], detachments: []
    };
    const { store, root, panel } = await openBuilder(roster);
    let known = new Set(detailIds(root.innerHTML));
    for (const [index, candidate] of candidates.entries()) {
      const nickname = 'Nick' + index;
      try {
        root.emit('click', { target: control('button', { 'data-add-catalog-unit': candidate.id }) });
        await settle();
        const added = detailIds(root.innerHTML).filter(id => !known.has(id));
        known = new Set(detailIds(root.innerHTML));
        if (added.length !== 1) throw new Error('expected one new roster row, saw ' + added.join(','));
        const unitId = added[0];
        root.emit('click', { pointerType: 'touch', target: control('button', { 'data-view-unit-detail': unitId }) });
        await settle();
        await typeNickname(root, unitId, nickname);
        const sizes = [...root.innerHTML.matchAll(/data-unit-size="(\d+)"/g)].map(match => match[1]);
        if (sizes.length > 1) {
          root.emit('click', { preventDefault() {}, pointerType: 'touch', target: control('button', { 'data-unit-size': sizes.at(-1) }) });
          assert.match(root.innerHTML, new RegExp('data-unit-nickname="' + unitId + '"[^>]*value="' + nickname + '"'));
        }
        await saveUnit(root, unitId);
        if (!nicknameInHtml(root.innerHTML, nickname)) throw new Error('roster row did not show ' + nickname);
        const saved = store.saved().units.find(unit => unit.id === unitId);
        if (saved?.nickname !== nickname) throw new Error('saved nickname ' + saved?.nickname);
      } catch (error) {
        failures.push(faction + ' / ' + candidate.name + ': ' + error.message);
      }
    }
    panel.destroy();
    const reloaded = createContainer();
    const again = createArmyRosterPanel(reloaded, { store, players: [], canApply: false });
    await settle();
    reloaded.emit('click', { target: control('button', { 'data-roster-load': roster.id }) });
    await settle();
    for (let index = 0; index < candidates.length; index += 1) {
      if (!nicknameInHtml(reloaded.innerHTML, 'Nick' + index)) {
        failures.push(faction + ' / ' + candidates[index].name + ': nickname missing after reload');
      }
    }
    again.destroy();
  }
  assert.deepEqual(failures, [], failures.join('\n'));
  assert.deepEqual(counts, {
    'Adeptus Custodes': byFaction.get('Adeptus Custodes').length,
    'Imperial Agents': byFaction.get('Imperial Agents').length,
    Tyranids: byFaction.get('Tyranids').length,
    'Space Marines': byFaction.get('Space Marines').length
  });
});

test('attached characters, size-stepper units, and imported lists keep nicknames', async () => {
  const failures = [];
  const custodes = ARMY_UNIT_CATALOG.filter(unit => unit.faction === 'Adeptus Custodes');
  const trajann = custodes.find(unit => unit.id === 'adeptus-custodes:trajann-valoris');
  const allarus = custodes.find(unit => unit.id === 'adeptus-custodes:allarus-custodians');
  const roster = {
    schemaVersion: 1, id: 'attached', name: 'Attached nicknames', faction: 'Adeptus Custodes',
    pointsLimit: 3000, units: [trajann, allarus].map((candidate, index) => ({
      id: 'u' + index, name: candidate.name, modelCount: candidate.defaultModelCount ?? 1,
      points: candidate.defaultPoints, pointsOptions: candidate.pointsOptions ?? [],
      datasheet: structuredClone(candidate.datasheet), datasheetId: candidate.id, notes: ''
    })),
    detachments: ["Lions of the Emperor"]
  };
  const bodyguardId = getEligibleBodyguards(roster, 'u0').find(unit => unit.id === 'u1')?.id;
  assert.equal(bodyguardId, 'u1');
  const { store, root, panel } = await openBuilder(roster);
  root.bodyguards.set('u0', 'u1');
  root.emit('click', { target: control('button', { 'data-attach-leader': 'u0' }) });
  await settle();
  assert.equal(store.saved().units.find(unit => unit.id === 'u0').attachedToBodyguardId, 'u1');
  for (const [unitId, nickname] of [['u0', 'Captain-General'], ['u1', 'Anvil']]) {
    root.emit('click', { pointerType: 'touch', target: control('button', { 'data-view-unit-detail': unitId }) });
    await settle();
    await typeNickname(root, unitId, nickname);
    await saveUnit(root, unitId);
    if (store.saved().units.find(unit => unit.id === unitId)?.nickname !== nickname) {
      failures.push(unitId + ' lost ' + nickname + ' while attached');
    }
  }
  panel.destroy();

  async function nickImported(file, faction, name, id) {
    const text = await readFile(new URL('../fixtures/' + file, import.meta.url), 'utf8');
    const imported = importWarhammerAppRoster({ text, faction, name, pointsLimit: 2000, id });
    const { store, root, panel: importedPanel } = await openBuilder(imported.roster);
    const ids = [...new Set(imported.roster.units.map(unit => unit.id))];
    for (const unitId of ids) {
      const nickname = 'Imp' + unitId.slice(-4);
      try {
        root.emit('click', { pointerType: 'touch', target: control('button', { 'data-view-unit-detail': unitId }) });
        await settle();
        await typeNickname(root, unitId, nickname);
        const sizes = [...root.innerHTML.matchAll(/data-unit-size="(\d+)"/g)].map(match => match[1]);
        if (sizes.length > 1) {
          root.emit('click', { preventDefault() {}, pointerType: 'touch', target: control('button', { 'data-unit-size': sizes[0] }) });
        }
        await saveUnit(root, unitId);
        const saved = store.saved().units.find(unit => unit.id === unitId);
        if (saved?.nickname !== nickname) throw new Error('saved ' + saved?.nickname);
        if (!nicknameInHtml(root.innerHTML, nickname)) throw new Error('row missing ' + nickname);
      } catch (error) {
        failures.push(file + ' / ' + unitId + ': ' + error.message);
      }
    }
    importedPanel.destroy();
    const reloaded = await store.load();
    for (const unit of reloaded.roster.units) {
      if (!String(unit.nickname ?? '').startsWith('Imp')) failures.push(file + ' / ' + unit.name + ' nickname did not survive reload');
    }
  }
  await nickImported('custodes-official-app.txt', 'Adeptus Custodes', 'Custodes 12.6', 'custodes-app');
  await nickImported('custodes-compact.txt', 'Adeptus Custodes', 'Custodes compact', 'custodes-compact');
  await nickImported('space-marines-official-app.txt', 'Space Marines', "Jared's list", 'sm-app');
  assert.deepEqual(failures, [], failures.join('\n'));
});
