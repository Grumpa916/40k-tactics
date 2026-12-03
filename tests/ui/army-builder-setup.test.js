import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderArmyBuilder, renderCatalogResults } from '../../src/ui/army-builder-view.js';
import { renderRosterRows } from '../../src/ui/army-roster-rows.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';

const tyranids = { schemaVersion: 1, id: 'r', name: 'Swarm', faction: 'Tyranids', pointsLimit: 2000, units: [] };

function editor(current, extra = {}) {
  return renderArmyBuilder({
    page: 'editor', current, records: [], players: [{ id: 'p1', name: 'You' }],
    busy: false, unitSearch: '', category: '', sort: 'name', fits: false,
    canApply: true, onApplyRoster() {}, ...extra
  });
}

test('catalog search, category, and sort render for factions other than Space Marines', () => {
  const html = editor(tyranids);
  assert.match(html, /data-unit-search/);
  assert.match(html, /data-catalog-category/);
  assert.match(html, /data-catalog-sort/);
  assert.match(html, /data-catalog-include-legends/);
  assert.match(html, /Search by unit name/);
  assert.doesNotMatch(html, /<h2>Army Lists<\/h2>/);
});

test('catalog model counts use the singular for one model', () => {
  const html = renderCatalogResults({ current: { faction: 'Adeptus Custodes', units: [], pointsLimit: 2000 }, sort: 'name' });
  assert.match(html, /1 model/);
  assert.doesNotMatch(html, /\b1 models\b/);
});

test('blocked battle assignment does not also claim list checks passed', () => {
  const html = editor({
    id: 'r1', name: 'Loadout gate test', faction: 'Tyranids',
    detachment: 'Vanguard Onslaught', detachments: ['Vanguard Onslaught'], pointsLimit: 2000,
    units: [{
      id: 'gants', name: 'Termagants', datasheetId: 'tyranids:termagants', modelCount: 10, points: 120,
      loadoutValidation: { status: 'manual-selection-required' }
    }]
  });
  assert.match(html, /Battle assignment blocked/);
  assert.match(html, /Loadouts need attention/);
  assert.doesNotMatch(html, /List checks passed/);
  assert.match(html, /data-view-unit-detail="gants"/);
  assert.match(html, /class="ab-validation ab-validation--warn"/);
});

test('invalid loadout rows and library cards stay distinct from pending wargear review', () => {
  const units = [
    { id: 'tank', name: 'Caladius Grav-Tank', modelCount: 1, points: 230, loadoutValidation: { status: 'rules-invalid', errors: ['Loadout does not match.'] } },
    { id: 'guard', name: 'Custodian Guard', modelCount: 4, points: 180, loadoutValidation: { status: 'manual-selection-required' } }
  ];
  const rows = renderRosterRows(units, 'tank', 'Adeptus Custodes');
  assert.match(rows, /class="ab-roster-row is-selected is-loadout-invalid"/);
  assert.match(rows, /is-loadout-pending/);
  assert.match(rows, /data-remove-unit="tank"/);
  assert.match(rows, /aria-label="Remove Caladius Grav-Tank"/);
  const library = renderArmyBuilder({
    page: 'library', records: [{ id: 'r', name: 'Host', roster: { id: 'r', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000, units } }],
    players: [], busy: false
  });
  assert.match(library, /ab-loadout-flag--invalid/);
  assert.match(library, /1 invalid loadout/);
  assert.match(library, /ab-loadout-flag--pending/);
  assert.match(library, /1 loadout pending wargear review/);
  assert.doesNotMatch(library, /1 loadout need attention/);
});

test('import report shows unit names instead of internal ids and the import name is faction-neutral', async () => {
  const text = await readFile(new URL('../fixtures/custodes-compact.txt', import.meta.url), 'utf8');
  const { roster } = importWarhammerAppRoster({ text, faction: 'Adeptus Custodes', name: 'Custodes', pointsLimit: 2000, id: 'custodes-app' });
  const html = editor(roster);
  const report = html.match(/<aside class="ab-import-preview">[\s\S]*?<\/aside>/)?.[0] ?? '';
  assert.match(roster.importReport.entries.map(entry => entry.detail).join('\n'), /custodes-app-unit-/);
  assert.doesNotMatch(report, /custodes-app-unit-/);
  assert.match(report, /References stored content on /);
  assert.match(report, /Prosecutor Squad/);
  assert.match(html, /<details class="ab-status-banner">/);
  const importPage = renderArmyBuilder({ page: 'import', records: [], players: [], busy: false });
  assert.match(importPage, /placeholder="Army list name"/);
  assert.doesNotMatch(importPage, /My Tyranid army/);
});

test('unit detail stays beside the catalog and save sits with the points total', () => {
  const current = {
    ...tyranids,
    units: [{ id: 'u', name: 'Hive Tyrant', modelCount: 1, points: 195, datasheet: { characteristics: {}, weapons: [], abilities: [], keywords: [] } }]
  };
  const html = editor(current, { openUnitDetailId: 'u', unitDraft: current.units[0] });
  assert.match(html, /class="ab-workspace has-detail"/);
  const rosterAt = html.indexOf('<section class="ab-roster">');
  const detailAt = html.indexOf('<section class="ab-detail-pane">');
  const catalogAt = html.indexOf('<section class="ab-browser">');
  assert.ok(rosterAt >= 0 && detailAt > rosterAt && catalogAt > detailAt);
  assert.match(html, /aria-label="Army builder sections">[\s\S]*?>Roster<\/button>[\s\S]*?>Unit detail<\/button>[\s\S]*?>Add units<\/button>/);
  const closed = editor(current);
  assert.ok(closed.indexOf('<section class="ab-roster">') < closed.indexOf('<section class="ab-browser">'));
  assert.doesNotMatch(closed, /ab-detail-pane/);
  assert.match(html, /Add units/);
  assert.match(html, /class="ab-primary ab-heading-save" data-save-unit="u"/);
  assert.match(html, /data-portrait-pane="roster"/);
  assert.match(html, /data-portrait-pane="catalog"/);
  assert.match(html, /data-portrait-pane="detail"/);
  assert.match(html, /class="ab-row-remove"/);
});
