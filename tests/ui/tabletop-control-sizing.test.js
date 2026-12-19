import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('tabletop toolbar keeps compact tools and shooting damage controls are large iPad-safe touch targets', () => {
  const workspace = readFileSync(new URL('../../src/ui/prototype-workspace.js', import.meta.url), 'utf8');
  const shooting = readFileSync(new URL('../../src/ui/styles/shooting-panel.css', import.meta.url), 'utf8');
  const combat = readFileSync(new URL('../../src/ui/styles/combat-workspace.css', import.meta.url), 'utf8');

  assert.doesNotMatch(workspace, /data-workspace-focus/);
  assert.match(workspace, /prototype-phase-menu/);
  assert.match(shooting, /\.shoot-tabletop__damage \.damage-control__buttons \{[^}]*grid-template-columns:56px minmax\(48px,1fr\) 56px/);
  assert.match(shooting, /\.shoot-tabletop__damage \.damage-control__buttons button \{[^}]*min-width:56px; min-height:56px/);
  assert.match(shooting, /\.shoot-tabletop__footer \{[^}]*touch-action:manipulation/);
  assert.match(shooting, /\.shoot-tabletop__footer \* \{[^}]*touch-action:manipulation/);
  assert.match(combat, /\.combat-workspace__damage \{[^}]*touch-action:manipulation/);
  assert.match(combat, /\.combat-workspace__damage \* \{[^}]*touch-action:manipulation/);
});

test('Landscape Shooting gets the wide analysis panel while Fight gets more map space', () => {
  const css = readFileSync(new URL('../../src/ui/styles/shooting-panel.css',import.meta.url),'utf8');
  const source = readFileSync(new URL('../../src/ui/shooting-screen.js',import.meta.url),'utf8');
  const roster = readFileSync(new URL('../../src/ui/styles/phase-army-roster.css',import.meta.url),'utf8');
  assert.ok(source.includes("state.phase === 'shooting' && activeActivation ? ' is-recording-attack' : ''"));
  const classicSource = readFileSync(new URL('../../src/ui/shooting-classic-view.js',import.meta.url),'utf8');
  assert.equal((source.match(/shooting-panel\.css\?v=phase-panel-width-dec18/g) ?? []).length, 1, 'live layout loads the refreshed stylesheet');
  assert.equal((classicSource.match(/shooting-panel\.css\?v=phase-panel-width-dec18/g) ?? []).length, 1, 'classic layout loads the same refreshed stylesheet');
  const rail = css.slice(css.indexOf('/* Landscape recording:'));
  const fightCss = readFileSync(new URL('../../src/ui/styles/fight-panel.css',import.meta.url),'utf8');
  const recordingWidth = /--live-controls-track:(clamp\([^;]+\));/;
  assert.equal(rail.match(recordingWidth)?.[1], 'clamp(410px,48vw,680px)');
  assert.equal(fightCss.match(recordingWidth)?.[1], 'clamp(340px,29vw,420px)');
  assert.notEqual(rail.match(recordingWidth)?.[1], fightCss.match(recordingWidth)?.[1], 'Fight must have a smaller right panel than Shooting');
  assert.match(rail,/not\(\[data-controls-collapsed=true\]\) \.shoot-screen--tabletop\.has-army-roster \{/);
  assert.doesNotMatch(rail,/\.has-army-roster\.is-recording-attack/);
  assert.match(fightCss,/\.combat-workspace\.has-left-rail\[data-combat-phase="fight"\] \{\s*--live-controls-track:clamp\(340px,29vw,420px\)/);
  assert.match(fightCss,/data-live-roster-open=true[^{]+\{\s*--live-controls-track:clamp\(320px,25vw,360px\)/);
  assert.match(fightCss,/\.combat-attack-reference__member dl \{\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(rail,/grid-template-columns:var\(--live-roster-track,0px\) minmax\(0,1fr\) var\(--live-controls-track\) !important/);
  assert.match(rail,/grid-template-areas:"roster map controls"/);
  assert.match(rail,/not\(\[data-battle-focus=true\]\):not\(\[data-controls-collapsed=true\]\) \.shoot-screen--tabletop\.has-army-roster \{\s*grid-template-columns:minmax\(0,1fr\) clamp\(410px,48vw,680px\) !important/);
  assert.match(rail,/data-live-roster-open=true[^{]+\{\s*--live-controls-track:clamp\(270px,32vw,400px\)/);
  assert.match(roster,/data-controls-collapsed=true[^{]+\{\s*--live-controls-track:0px/);
  assert.match(rail,/data-controls-collapsed=true\][^{]+\.shoot-tabletop__control-panel \{\s*display:none/);
  const fullWidth = css.slice(css.indexOf('/* Shooting — B'));
  assert.match(fullWidth,/\.shoot-tabletop__control-panel \{\s*display:flex; flex-direction:column;\s*min-height:0; overflow-y:auto; overflow-x:hidden/);
  assert.match(fullWidth,/\.shoot-tabletop__control-panel > \.shoot-tabletop__unit-header \{ flex:none; max-height:none; overflow:visible/);
  assert.match(fullWidth,/\.shoot-tabletop__control-panel > \.shoot-tabletop__control-scroll \{\s*flex:none; min-height:0; min-width:0; overflow:visible/);
  assert.match(fullWidth,/\.shoot-target-picker__choices \{\s*max-height:none; overflow:visible/);
  assert.match(source,/shooting-panel\.css\?v=phase-panel-width-dec18/);
  assert.match(fullWidth,/position:sticky; bottom:0; z-index:6/);
  assert.match(fullWidth,/display:grid; grid-template-columns:repeat\(6,minmax\(0,1fr\)\); align-items:stretch/);
  assert.match(fullWidth,/gap:4px; flex:none; min-height:0; min-width:0; max-height:none;\s*box-sizing:border-box; padding:6px 8px; overflow:visible/);
  assert.match(fullWidth,/footer > button \{\s*box-sizing:border-box; width:100% !important; min-height:44px/);
  assert.match(fullWidth,/footer > \[data-finish-unit\] \{\s*grid-column:3\/5; order:2/);
  assert.match(fullWidth,/footer > \[data-workspace-panel-close\] \{\s*display:block; grid-column:5\/7; order:2/);
  assert.match(fullWidth,/grid-template-columns:44px minmax\(25px,1fr\) 44px/);
  assert.match(fullWidth,/min-width:44px; min-height:44px; font-size:24px/);
  assert.match(fullWidth,/\.shoot-tabletop__record \{ grid-column:4\/7; order:1; \}/);
  assert.match(fullWidth,/\.combat-attack-reference__columns \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(fullWidth,/\.shoot-tabletop__control-scroll > \* \{\s*flex-shrink:0; min-width:0/);
  assert.match(fullWidth,/\.phase-selected-vitals > summary \{\s*box-sizing:border-box; min-height:44px/);
  assert.match(fullWidth,/\.shoot-tabletop__abilities \{\s*order:1;/);
  assert.match(fullWidth,/\.shoot-tabletop__control-scroll > \.shoot-tabletop__advisor \{\s*order:2;/);
  assert.doesNotMatch(fullWidth,/max-height:48dvh/);
});

test('Preview and active Shooting share one scroll surface and inline footer; phase gates stay intact', () => {
  const css = readFileSync(new URL('../../src/ui/styles/shooting-panel.css',import.meta.url),'utf8');
  const layout = css.slice(css.indexOf('/* Shooting — B:'), css.indexOf('/* Readable Shooting workspace — A:'));
  assert.match(layout,/\.shoot-screen--tabletop \.shoot-tabletop__control-panel \{\s*display:flex; flex-direction:column/);
  assert.match(layout,/\.shoot-screen--tabletop \.shoot-tabletop__footer \{\s*position:sticky/);
  assert.match(layout,/data-confirm-end-shooting\]\) \{\s*position:static; inset:auto/);
  assert.match(layout,/\.shoot-screen--tabletop:not\(\.is-recording-attack\) \.shoot-tabletop__footer > \[data-workspace-panel-close\] \{\s*grid-column:1\/4/);
  assert.match(layout,/\.shoot-screen--tabletop:not\(\.is-recording-attack\) \.shoot-tabletop__footer > :is\(\[data-complete\],\[data-review-end-shooting\]\) \{\s*grid-column:4\/7/);
  assert.doesNotMatch(layout,/padding-bottom:126px|position:fixed/);
  assert.match(css,/\.shoot-screen--tabletop \.shoot-tabletop__phase-heading \{\s*display:none/);
  assert.match(css,/not\(\[data-controls-collapsed=true\]\):has\(\.shoot-screen--tabletop \.shoot-tabletop__footer > \[data-workspace-panel-close\]\)/);
});

test('Active Fight gives attack profiles the reading area and uses compact touch-safe action rows', () => {
  const css = readFileSync(new URL('../../src/ui/styles/fight-panel.css',import.meta.url),'utf8');
  const source = readFileSync(new URL('../../src/ui/fight-tabletop-screen.js',import.meta.url),'utf8');
  assert.match(source,/fight-panel\.css\?v=[\w-]+/);
  assert.match(css,/display:flex; flex-direction:column; min-height:0; overflow-y:auto; overflow-x:hidden/);
  assert.match(css,/flex:1 0 auto; min-width:0; min-height:0; padding:6px 8px; overflow:visible/);
  assert.match(css,/position:sticky; bottom:0; z-index:6/);
  assert.match(css,/max-height:none; overflow:visible/);
  assert.doesNotMatch(css,/max-height:48dvh|padding:8px 6px 126px|grid-template-columns:minmax\(0,1fr\) 184px/);
  assert.match(css,/grid-template-columns:44px minmax\(28px,1fr\) 44px/);
  assert.match(css,/min-width:44px; min-height:44px/);
  assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/data-fight-confirm-end\],\[data-phase-end-disabled\]\) \{\s*position:static; inset:auto/);
  assert.ok(source.includes('class="fight-quick-target"'));
  assert.match(css,/grid-template-columns:minmax\(64px,1fr\) minmax\(0,1\.8fr\) minmax\(68px,1fr\)/);
  assert.ok(source.includes('class="fight-quick-attack"'));
  assert.ok(source.includes('class="fight-quick-navigation"'));
  assert.ok(source.includes('data-fight-attack'));
  assert.ok(source.includes('data-fight-finish-entry'));
  assert.ok(source.indexOf('data-workspace-panel-close') < source.lastIndexOf('${endFightControl}'));
  assert.ok(source.indexOf('${renderCombatAttackReference(state') < source.indexOf('${renderCustodesKatahPhasePanel(state'));
});

test('Inline Close uses the existing workspace collapse state and fixed toggle remains available when collapsed', () => {
  const workspace = readFileSync(new URL('../../src/ui/prototype-workspace.js',import.meta.url),'utf8');
  const shooting = readFileSync(new URL('../../src/ui/shooting-screen.js',import.meta.url),'utf8');
  assert.match(workspace,/\[data-workspace-panel-close\]'\)\) \{ collapsed = true; refresh\(\); return; \}/);
  assert.match(workspace,/\[data-workspace-panel\]'\)\) \{ collapsed = !collapsed; refresh\(\); \}/);
  assert.match(shooting,/data-finish-unit>Finish unit<\/button><button[^>]+data-workspace-panel-close[^>]*>Close panel<\/button>/);
  assert.doesNotMatch(shooting,/data-phase-end-disabled disabled/);
  for (const file of ['shooting-panel.css','fight-panel.css']) {
    const css = readFileSync(new URL('../../src/ui/styles/'+file,import.meta.url),'utf8');
    assert.match(css,/\[data-workspace-panel-close\] \{ display:none; \}/);
    assert.match(css,/not\(\[data-controls-collapsed=true\]\):has\([^)]*\) \.prototype-workspace-tools > \[data-workspace-panel\] \{\s*display:none;/);
    assert.match(css,file==='fight-panel.css'?/footer \.fight-quick-navigation > \[data-workspace-panel-close\] \{\s*display:block/:/footer > \[data-workspace-panel-close\] \{\s*display:block/);
  }
});
