import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { createArmyRosterPanel } from '../../src/ui/army-roster-panel.js';
import { renderArmyBuilder } from '../../src/ui/army-builder-view.js';
import { renderWargearEditor } from '../../src/ui/army-wargear-editor.js';

function matchesPart(node, part) {
  const buttonAttr = part.match(/^button\[([^\]]+)\]$/);
  if (buttonAttr) return node.tagName === 'BUTTON' && Object.hasOwn(node.attrs, buttonAttr[1]);
  const attr = part.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
  if (attr) {
    if (!Object.hasOwn(node.attrs, attr[1])) return false;
    return attr[2] == null || node.attrs[attr[1]] === attr[2];
  }
  if (part === 'summary') return node.tagName === 'SUMMARY';
  if (part === 'input') return node.tagName === 'INPUT';
  if (part === 'select') return node.tagName === 'SELECT';
  if (part === 'textarea') return node.tagName === 'TEXTAREA';
  if (part === 'option') return node.tagName === 'OPTION';
  if (part === 'label') return node.tagName === 'LABEL';
  if (part === 'button' || part === 'a') return node.tagName === part.toUpperCase();
  return false;
}

function control(tag, attrs = {}, parent = null) {
  const node = {
    tagName: tag.toUpperCase(),
    attrs,
    parent,
    value: attrs.value ?? '',
    disabled: false,
    checked: false,
    matches(selector) {
      return selector.split(',').some(part => matchesPart(node, part.trim()));
    },
    closest(selector) {
      for (let current = node; current; current = current.parent) {
        if (current.matches(selector)) return current;
      }
      return null;
    },
    getAttribute(name) { return Object.hasOwn(node.attrs, name) ? node.attrs[name] : null; }
  };
  return node;
}

function createContainer() {
  const listeners = new Map();
  let html = '';
  let renders = 0;
  const queries = new Map();
  const root = {
    get innerHTML() { return html; },
    set innerHTML(value) { renders += 1; html = String(value); },
    renderCount: () => renders,
    listeners,
    results: { innerHTML: '' },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener() {},
    contains(node) { return Boolean(node); },
    replaceChildren() { html = ''; },
    querySelector(selector) {
      if (queries.has(selector)) return queries.get(selector);
      if (selector === '[data-catalog-results]') return root.results;
      return null;
    },
    querySelectorAll() { return []; },
    setQuery(selector, node) { queries.set(selector, node); },
    emit(type, event) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    }
  };
  return root;
}

function catalogUnit(name, id, extra = {}) {
  const candidate = findArmyUnitCandidates({ faction: 'Adeptus Custodes' }).find(unit => unit.name === name);
  return {
    id, name: candidate.name, modelCount: candidate.defaultModelCount ?? 1,
    points: candidate.defaultPoints, pointsOptions: structuredClone(candidate.pointsOptions ?? []),
    datasheet: structuredClone(candidate.datasheet), datasheetId: candidate.id, notes: '',
    equippedWargear: [], equippedWeapons: [], ...extra
  };
}

function storeFor(roster) {
  let saved = structuredClone(roster);
  return {
    saved: () => saved,
    async list() { return [{ id: saved.id, name: saved.name }]; },
    async load() { return { roster: structuredClone(saved) }; },
    async save({ roster: next }) { saved = structuredClone(next); },
    async remove() {}
  };
}

test('taps on fields, disclosures and selects do not rebuild the Army Builder', async () => {
  const roster = {
    schemaVersion: 1, id: 'r', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000,
    detachment: "Lions of the Emperor", detachments: ["Lions of the Emperor"],
    units: [catalogUnit('Telemon Heavy Dreadnought', 'telemon', {
      loadoutValidation: { status: 'rules-invalid', errors: ['Choose a legal arm loadout.'] }
    })]
  };
  const store = storeFor(roster);
  const root = createContainer();
  const panel = createArmyRosterPanel(root, { store, players: [{ id: 'p1', name: 'You' }], canApply: false });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-roster-load': 'r' }) });
  await new Promise(resolve => setImmediate(resolve));
  const section = control('section', { 'data-portrait-pane': 'detail' });
  const open = control('button', { 'data-view-unit-detail': 'telemon' });
  root.emit('click', { target: open });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(root.innerHTML, /data-unit-nickname="telemon"/);
  assert.match(root.innerHTML, /data-wargear-combination="0"/);
  assert.match(root.innerHTML, /<details class="ab-profile-reference">/);

  const before = root.renderCount();
  let prevented = false;
  const nickname = control('input', { 'data-unit-nickname': 'telemon' }, section);
  root.setQuery('[data-unit-nickname="telemon"]', nickname);
  root.emit('click', { target: nickname, preventDefault() { prevented = true; } });
  nickname.value = '  Left   flank  ';
  root.emit('input', { target: nickname });
  assert.equal(prevented, false);
  assert.equal(root.renderCount(), before);
  assert.equal(nickname.value, '  Left   flank  ');

  const summary = control('summary', {}, section);
  const select = control('select', { 'data-catalog-category': '' }, section);
  const sort = control('select', { 'data-catalog-sort': '' }, section);
  const radio = control('input', { 'data-wargear-combination': '0', 'data-wargear-combination-constraint': '0' }, section);
  const choice = control('input', { 'data-wargear-choice': 'ranged-weapon', value: 'Guardian Spear' }, section);
  for (const node of [summary, select, sort, radio, choice]) {
    root.emit('click', { target: node, preventDefault() { prevented = true; } });
  }
  assert.equal(prevented, false);
  assert.equal(root.renderCount(), before, 'native controls must not replace the pane');

  select.value = 'Character';
  root.emit('change', { target: select });
  assert.match(root.results.innerHTML, /Trajann Valoris/);
  assert.doesNotMatch(root.results.innerHTML, /Telemon Heavy Dreadnought/);
  assert.equal(root.renderCount(), before);
  sort.value = 'alpha';
  root.emit('change', { target: sort });
  assert.doesNotMatch(root.results.innerHTML, /data-catalog-role-group/);
  assert.equal(root.renderCount(), before);

  root.emit('change', { target: radio });
  assert.match(root.innerHTML, /data-wargear-combination="0"[^>]*checked|checked[^>]*data-wargear-combination="0"/);

  const save = control('button', { 'data-save-unit': 'telemon' });
  root.emit('click', { target: save });
  await new Promise(resolve => setImmediate(resolve));
  const savedTelemon = store.saved().units.find(unit => unit.id === 'telemon');
  assert.equal(savedTelemon.nickname, 'Left flank');
  assert.equal(savedTelemon.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(savedTelemon.equippedWargear.find(item => item.name === 'Dual Caestus Fists')?.quantity, 1);
  assert.equal(savedTelemon.equippedWargear.find(item => item.name === 'Twin Neutronium Cascade Projectors')?.quantity, 2);
  panel.destroy();
});

test('a detached Trajann can be reattached from the roster row and the unit detail', async () => {
  const trajann = catalogUnit('Trajann Valoris', 'trajann');
  const allarus = catalogUnit('Allarus Custodians', 'allarus');
  trajann.attachedToBodyguardId = allarus.id;
  allarus.attachedLeaderIds = [trajann.id];
  const roster = {
    schemaVersion: 1, id: 'r', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000,
    detachment: "Lions of the Emperor", detachments: ["Lions of the Emperor"],
    units: [trajann, allarus]
  };
  const store = storeFor(roster);
  const root = createContainer();
  const panel = createArmyRosterPanel(root, { store, players: [], canApply: false });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-roster-load': 'r' }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(root.innerHTML, /data-detach-leader="trajann"/);

  root.emit('click', { target: control('button', { 'data-detach-leader': 'trajann' }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(store.saved().units.find(unit => unit.id === 'trajann').attachedToBodyguardId, undefined);
  assert.match(root.innerHTML, /data-bodyguard-choice="trajann"/);
  assert.match(root.innerHTML, /value="allarus"/);
  assert.match(root.innerHTML, /data-attach-leader="trajann"/);

  const before = root.renderCount();
  const bodyguardSelect = control('select', { 'data-bodyguard-choice': 'trajann' }, control('section', { 'data-portrait-pane': 'roster' }));
  bodyguardSelect.value = 'allarus';
  root.setQuery('[data-bodyguard-choice="trajann"]', bodyguardSelect);
  root.emit('click', { target: bodyguardSelect, preventDefault() {} });
  assert.equal(root.renderCount(), before);
  assert.equal(bodyguardSelect.value, 'allarus');
  root.emit('click', { target: control('button', { 'data-attach-leader': 'trajann' }) });
  await new Promise(resolve => setImmediate(resolve));
  const saved = store.saved();
  assert.equal(saved.units.find(unit => unit.id === 'trajann').attachedToBodyguardId, 'allarus');
  assert.deepEqual(saved.units.find(unit => unit.id === 'allarus').attachedLeaderIds, ['trajann']);

  root.emit('click', { target: control('button', { 'data-detach-leader': 'trajann' }) });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-view-unit-detail': 'trajann' }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(root.innerHTML, /data-bodyguard-choice="trajann"/);
  assert.match(root.innerHTML, /Attach Leader/);
  bodyguardSelect.value = 'allarus';
  root.emit('click', { target: control('button', { 'data-attach-leader': 'trajann' }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(store.saved().units.find(unit => unit.id === 'trajann').attachedToBodyguardId, 'allarus');
  panel.destroy();
});

test('editing a unit keeps the detail pane, window scroll, and focus', async () => {
  const candidate = findArmyUnitCandidates({ faction: 'Tyranids' }).find(unit => unit.name === 'Carnifexes');
  const roster = {
    schemaVersion: 1, id: 'r', name: 'Swarm', faction: 'Tyranids', pointsLimit: 2000,
    detachment: 'Invasion Fleet', detachments: ['Invasion Fleet'],
    units: [{
      id: 'carnifex', name: candidate.name, modelCount: 1, points: candidate.defaultPoints,
      pointsOptions: structuredClone(candidate.pointsOptions ?? []),
      datasheet: structuredClone(candidate.datasheet), datasheetId: candidate.id, notes: ''
    }]
  };
  const store = storeFor(roster);
  const listeners = new Map();
  let html = '';
  let panes = [
    { className: 'ab-roster', scrollTop: 0, scrollLeft: 0 },
    { className: 'ab-detail-pane', scrollTop: 0, scrollLeft: 0 },
    { className: 'ab-browser', scrollTop: 0, scrollLeft: 12 }
  ];
  const focused = [];
  function sizeButton(count) {
    return {
      tagName: 'BUTTON',
      className: '',
      textContent: count + ' models',
      attributes: [{ name: 'data-unit-size', value: String(count) }, { name: 'type', value: 'button' }],
      disabled: false,
      focus(options) { focused.push({ count, options }); doc.activeElement = this; },
      matches(selector) { return selector.split(',').some(part => part.trim() === '[data-unit-size]' || part.trim() === 'button'); },
      closest(selector) { return this.matches(selector) ? this : null; },
      getAttribute(name) { return name === 'data-unit-size' ? String(count) : null; }
    };
  }
  const doc = {
    body: { tagName: 'BODY' },
    documentElement: { tagName: 'HTML' },
    activeElement: null,
    scrollingElement: { scrollTop: 90, scrollLeft: 3 },
    defaultView: {
      scrollX: 0,
      scrollY: 160,
      scrollTo(x, y) { this.scrollX = x; this.scrollY = y; },
      requestAnimationFrame(fn) { this._frame = fn; }
    }
  };
  const root = {
    ownerDocument: doc,
    get innerHTML() { return html; },
    set innerHTML(value) {
      html = String(value);
      panes = panes.map(pane => ({ ...pane, scrollTop: 0, scrollLeft: 0 }));
      doc.activeElement = doc.body;
    },
    contains(node) { return Boolean(node) && node !== doc.body && node !== doc.documentElement; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener() {},
    replaceChildren() { html = ''; },
    querySelector(selector) {
      if (selector === '.ab-detail-pane') return panes.find(pane => pane.className === 'ab-detail-pane') ?? null;
      return null;
    },
    querySelectorAll(selector) {
      if (selector.includes('ab-roster')) return panes;
      if (selector.startsWith('button')) return [sizeButton('1'), sizeButton('2')];
      return [];
    },
    emit(type, event) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    }
  };
  const panel = createArmyRosterPanel(root, { store, players: [], canApply: false });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-roster-load': 'r' }) });
  await new Promise(resolve => setImmediate(resolve));
  root.emit('click', { target: control('button', { 'data-view-unit-detail': 'carnifex' }) });
  await new Promise(resolve => setImmediate(resolve));
  const pane = (className) => panes.find(item => item.className === className);
  pane('ab-detail-pane').scrollTop = 420;
  pane('ab-roster').scrollTop = 55;
  pane('ab-roster').scrollLeft = 17;
  doc.scrollingElement.scrollTop = 90;
  doc.defaultView.scrollY = 160;
  const stepper = sizeButton('2');
  doc.activeElement = stepper;
  root.emit('click', { preventDefault() {}, target: stepper });
  assert.match(html, /aria-pressed="true"/);
  assert.equal(pane('ab-detail-pane').scrollTop, 420);
  assert.equal(pane('ab-roster').scrollTop, 55);
  assert.equal(pane('ab-roster').scrollLeft, 0);
  assert.equal(pane('ab-browser').scrollLeft, 12);
  assert.equal(doc.scrollingElement.scrollTop, 90);
  assert.equal(doc.defaultView.scrollY, 160);
  assert.equal(focused.at(-1)?.count, '2');
  assert.equal(focused.at(-1)?.options?.preventScroll, true);
  await new Promise(resolve => setImmediate(resolve));
  pane('ab-detail-pane').scrollTop = 0;
  doc.defaultView.scrollY = 0;
  doc.scrollingElement.scrollTop = 0;
  doc.defaultView._frame?.();
  assert.equal(pane('ab-detail-pane').scrollTop, 420);
  assert.equal(pane('ab-roster').scrollTop, 55);
  assert.equal(doc.scrollingElement.scrollTop, 90);
  assert.equal(doc.defaultView.scrollY, 160);
  panel.destroy();
});

test('Telemon loadout cards expose a 44px radio inside the selectable card', () => {
  const unit = catalogUnit('Telemon Heavy Dreadnought', 'telemon');
  const html = renderWargearEditor(unit);
  assert.match(html, /<label class="ab-telemon-combo/);
  assert.match(html, /data-wargear-combination="0"/);
  assert.match(html, /aria-label="Select Telemon arm loadout:/);
  const editor = renderArmyBuilder({
    page: 'editor', records: [], players: [], busy: false,
    current: {
      id: 'r', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000, units: [unit]
    },
    openUnitDetailId: 'telemon', unitDraft: unit
  });
  assert.match(editor, /<section class="ab-roster">[\s\S]*<section class="ab-detail-pane">[\s\S]*<section class="ab-browser">/);
});
