import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { renderArmyBuilder } from '../../src/ui/army-builder-view.js';
import { renderShellHeader } from '../../src/ui/battle-shell-phase-header.js';
import { renderUnitDetails } from '../../src/ui/army-unit-details.js';
import { renderWargearEditor } from '../../src/ui/army-wargear-editor.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { assessRosterLoadoutReadiness } from '../../src/rules/roster-loadout-readiness.js';
import { createWargearChoiceState } from '../../src/rules/army-wargear-choices.js';

const css = fs.readFileSync(new URL('../../src/ui/styles/army-builder.css', import.meta.url), 'utf8');

function editor(current, extra = {}) {
  return renderArmyBuilder({
    page: 'editor', current, records: [], players: [{ id: 'p1', name: 'You' }],
    busy: false, unitSearch: '', category: '', sort: 'name', fits: false,
    canApply: true, onApplyRoster() {}, ...extra
  });
}

test('the editor bounds the independent pane scroll regions and keeps a compact chrome', () => {
  assert.match(css, /\.ab-editor-chrome/);
  assert.match(css, /height:100dvh/);
  assert.match(css, /max-height:none/);
  assert.match(css, /max-height:calc\(100dvh - var\(--ab-pane-offset\)\)/);
  assert.match(css, /\.army-builder\.is-editor \.ab-roster \{[^}]*overflow-x:hidden;[^}]*overflow-y:auto;/);
  assert.match(css, /\.army-builder\.is-editor \.ab-roster :is\(button, strong, small, summary, label\) \{[^}]*white-space:normal;/);
  const html = editor({ id: 'r', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000, units: [] });
  assert.match(html, /<fieldset[^>]*><div class="ab-editor-layout"><div class="ab-editor-chrome"/);
  assert.match(html, /class="ab-workspace"/);
});

test('an open unit collapses Add units to a rail and can expand it again', () => {
  const current = {
    id: 'r', name: 'Host', faction: 'Adeptus Custodes', pointsLimit: 2000,
    units: [{ id: 'u', name: 'Custodian Guard', modelCount: 4, points: 180, datasheet: { characteristics: {}, weapons: [], abilities: [], keywords: [] } }]
  };
  const closed = editor(current, { openUnitDetailId: 'u', unitDraft: current.units[0] });
  assert.match(closed, /class="ab-workspace has-detail is-catalog-collapsed"/);
  assert.match(closed, /class="ab-catalog-rail"/);
  assert.match(closed, /data-toggle-catalog/);
  assert.match(closed, /aria-expanded="false"/);
  const open = editor(current, { openUnitDetailId: 'u', unitDraft: current.units[0], catalogExpanded: true });
  assert.match(open, /is-catalog-open/);
  assert.match(open, /aria-expanded="true"/);
  assert.match(css, /grid-template-columns:minmax\(280px,1fr\) minmax\(380px,1\.7fr\) 56px/);
  assert.match(css, /writing-mode:vertical-rl/);
});

test('portrait tabs stay sticky and badge the roster after a catalog add', () => {
  const current = { id: 'r', name: 'Host', faction: 'Tyranids', pointsLimit: 2000, units: [{ id: 'u', name: 'Termagants', modelCount: 10 }] };
  const html = editor(current, { rosterBadge: true, portraitPane: 'catalog' });
  assert.match(html, /data-roster-badge>1</);
  assert.match(html, /data-portrait-pane="roster"/);
  assert.match(css, /position:sticky/);
  assert.match(css, /@keyframes ab-roster-pulse/);
});

test('weapon and detachment choices use a 44px hit target and Close replaces Unit browser', () => {
  assert.match(css, /\.ab-weapon-choice input\[type="radio"\][\s\S]*min-height:44px/);
  assert.match(css, /\.ab-detachment-select input[\s\S]*min-height:44px/);
  const html = renderUnitDetails({
    id: 'u', name: 'Hive Tyrant', modelCount: 1, datasheet: { characteristics: {}, weapons: [], abilities: [], keywords: [] }
  }, { editable: true, dirty: true });
  assert.match(html, /data-close-unit-detail>Close</);
  assert.match(html, /data-unit-dirty/);
  assert.doesNotMatch(html, /Unit browser/);
});

test('library copy no longer says other app formats are unsupported', () => {
  const html = renderArmyBuilder({ page: 'library', records: [], players: [], busy: false });
  assert.doesNotMatch(html, /Other app formats are not supported yet/);
  assert.match(html, /Import from other app/);
});

test('every blocking loadout is a jump link, including lists longer than six', () => {
  const units = Array.from({ length: 8 }, (_, index) => ({
    id: 'unit-' + index,
    name: 'Termagants ' + index,
    datasheetId: 'tyranids:termagants',
    modelCount: 10,
    points: 60,
    loadoutValidation: { status: 'manual-selection-required' }
  }));
  const html = editor({ id: 'r', name: 'Swarm', faction: 'Tyranids', pointsLimit: 2000, units });
  for (let index = 0; index < 8; index += 1) {
    assert.match(html, new RegExp('class="ab-validation-jump" data-view-unit-detail="unit-' + index + '"'));
  }
  assert.doesNotMatch(html, /additional unit/);
  assert.match(html, /8 units/);
});

test('narrow Army Builder keeps one phase label, a wrapping banner, and no centered gap', () => {
  const header = renderShellHeader({ battle: { status: 'setup' } }, {
    viewedPhase: 'setup', layoutMode: 'tabletop', missionReviewOpen: false, appTheme: 'custodes', statusSummary: '', tabletopExperiment: false
  });
  assert.doesNotMatch(header, /class="battle-shell__phases"/);
  const live = renderShellHeader({ battle: { status: 'active' } }, {
    viewedPhase: 'command', layoutMode: 'classic', missionReviewOpen: false, appTheme: 'custodes', statusSummary: '', tabletopExperiment: false
  });
  const setupButton = live.match(/data-battle-phase-button="setup"[\s\S]*?<\/button>/)?.[0] ?? '';
  assert.equal((setupButton.match(/Account &amp; Saves|Account & Saves/g) ?? []).length, 1);
  assert.doesNotMatch(setupButton, /<span>/);
  assert.match(live, /data-battle-phase-button="command"/);
  assert.match(live, /data-battle-phase-button="movement"/);
  assert.match(css, /\.battle-phase \{ flex:0 0 auto; \}/);
  assert.match(css, /\.ab-validation > summary[\s\S]*overflow-wrap:anywhere/);
  assert.match(css, /\.army-builder\.is-editor \{\s*margin:0;/);
  const theme = fs.readFileSync(new URL('../../src/ui/styles/custodes-theme.css', import.meta.url), 'utf8');
  assert.match(theme, /\.ab-validation--error > summary \{[^}]*color:#ffe9e9/);
});

test('official fixtures keep reviewed controls and only list real unresolved choices', async () => {
  const custodesText = await readFile(new URL('../fixtures/custodes-official-app.txt', import.meta.url), 'utf8');
  const marineText = await readFile(new URL('../fixtures/space-marines-official-app.txt', import.meta.url), 'utf8');
  const custodes = importWarhammerAppRoster({ text: custodesText, faction: 'Adeptus Custodes', name: 'Custodes', pointsLimit: 2000, id: 'custodes' }).roster;
  const marines = importWarhammerAppRoster({ text: marineText, faction: 'Space Marines', name: 'Jared', pointsLimit: 2000, id: 'jared' }).roster;
  const custodesReady = assessRosterLoadoutReadiness(custodes);
  const marineReady = assessRosterLoadoutReadiness(marines);
  assert.equal(custodesReady.totals.blocking, 0);
  assert.equal(custodesReady.battleReady, true);
  const tank = custodes.units.find(unit => unit.name === 'Caladius Grav-Tank');
  assert.equal(tank.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(tank.equippedWargear.some(item => item.name === 'Twin Lastrum Bolt Cannon'), true);
  const marineHtml = editor(marines);
  for (const unit of marineReady.units.filter(unit => unit.blocking)) {
    assert.match(marineHtml, new RegExp('data-view-unit-detail="' + unit.unitId + '"'));
    const source = marines.units.find(item => item.id === unit.unitId);
    const editorHtml = renderWargearEditor({ ...source, builderWargearState: createWargearChoiceState(source) });
    assert.match(editorHtml, /data-wargear-(choice|baseline|step|special|combination|toggle)/);
    assert.doesNotMatch(editorHtml, /wargear review pending/);
  }
  const unresolved = marineReady.units.filter(unit => unit.blocking);
  assert.deepEqual(unresolved.map(unit => unit.name), ['Land Speeder']);
  assert.match(unresolved[0].reason, /Heavy bolter is not an 11th-edition option/);
  assert.match(unresolved[0].reason, /Onslaught Gatling Cannon or Pyrecannon/);
});

test('setup host and fieldset give the roster and catalog a definite remaining height',()=>{
 const rule=selector=>css.split(selector+' {').at(-1)?.split('}')[0]??'';
 const scope='.battle-shell:has([data-setup-workspace-panel="army-builder"]:not([hidden])) ';
 const host=rule(scope+'[data-army-roster-panel]');
 assert.match(host,/display:flex/);assert.match(host,/min-height:0/);assert.match(host,/overflow-y:auto/);
 const editorSizing=css.match(/\.army-builder\.is-editor \{\s*margin:0;[^}]*\}/)?.[0]??'';
 assert.match(editorSizing,/align-self:stretch/);assert.match(editorSizing,/flex:1 1 0px/);
 const fieldset=rule(scope+'.army-builder.is-editor > fieldset');
 assert.match(fieldset,/position:relative/);assert.match(fieldset,/min-height:0/);assert.match(fieldset,/flex:1 1 0px/);
 const layout=rule(scope+'.ab-editor-layout');
 assert.match(layout,/position:absolute/);assert.match(layout,/inset:0/);
 assert.match(layout,/grid-template-rows:fit-content\(55%\) minmax\(0,1fr\)/);
 const panes=rule(scope+'.army-builder.is-editor .ab-detail-pane');
 assert.match(panes,/height:100%/);assert.match(panes,/overflow:auto/);assert.match(panes,/touch-action:pan-y/);
 assert.match(rule(scope+'.ab-editor-chrome'),/overflow-y:auto/);
 const html=editor({id:'r',name:'Host',faction:'Space Marines',pointsLimit:2000,units:[]},{busy:true});
 assert.match(html,/<fieldset disabled><div class="ab-editor-layout">/);
});
