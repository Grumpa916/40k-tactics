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

test('Active landscape Shooting gives the reference panel full width and preserves touch controls', () => {
  const css = readFileSync(new URL('../../src/ui/styles/shooting-panel.css',import.meta.url),'utf8');
  const source = readFileSync(new URL('../../src/ui/shooting-screen.js',import.meta.url),'utf8');
  const rail = css.slice(css.indexOf('/* Landscape recording:'));
  assert.ok(source.includes("state.phase === 'shooting' && activeActivation ? ' is-recording-attack' : ''"));
  assert.ok(source.includes('shooting-panel.css?v=full-width-combat-dec03'));
  assert.match(rail,/grid-template-columns:minmax\(0,1fr\) clamp\(460px,56%,720px\) !important/);
  const fullWidth = css.slice(css.indexOf('/* iPad landscape: keep the entire reference panel readable.'));
  assert.match(fullWidth,/grid-template-columns:minmax\(0,1fr\);\s*grid-template-rows:auto minmax\(0,1fr\) auto/);
  assert.match(fullWidth,/display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(fullWidth,/padding:6px calc\(var\(--live-phase-action-width,184px\) \+ 16px\)/);
  assert.match(rail,/grid-template-columns:56px minmax\(48px,1fr\) 56px/);
  assert.match(rail,/\.shoot-tabletop__record \{ order:1; \}/);
  assert.match(rail,/\.shoot-tabletop__finish \{ order:2; \}/);
  assert.match(rail,/--live-phase-action-width:184px !important/);
  assert.match(rail,/\.shoot-tabletop__control-scroll \{\s*padding-bottom:12px;/);
  assert.match(rail,/data-controls-collapsed=true\][^{]+\{\s*grid-template-columns:minmax\(0,1fr\) !important/);
  assert.match(rail,/data-controls-collapsed=true\][^{]+\.shoot-tabletop__control-panel \{\s*display:none/);
});

test('Shooting keeps Close Panel above phase progression in the reserved navigation area', () => {
  const css = readFileSync(new URL('../../src/ui/styles/shooting-panel.css',import.meta.url),'utf8');
  const compact = css.slice(css.indexOf('/* Stack Shooting navigation'));
  assert.match(compact,/--live-phase-action-width:184px !important/);
  assert.match(compact,/\[data-workspace-panel\] \{\s*right:calc\(10px \+ env\(safe-area-inset-right,0px\)\);\s*bottom:calc\(72px \+ env\(safe-area-inset-bottom,0px\)\);\s*width:var\(--live-phase-action-width\);\s*height:44px/);
  assert.match(compact,/data-phase-progression-host\] \{\s*left:auto;\s*right:calc\(10px \+ env\(safe-area-inset-right,0px\)\);\s*bottom:calc\(10px \+ env\(safe-area-inset-bottom,0px\)\)/);
  assert.match(compact,/\.shoot-tabletop__footer \{\s*padding-bottom:126px/);
  assert.match(compact,/\.shoot-tabletop__control-scroll \{\s*padding-bottom:12px/);
  assert.doesNotMatch(compact,/right:calc\(20px \+ var\(--live-panel-toggle-width/);
  assert.match(compact,/not\(\[data-controls-collapsed=true\]\)/);
});
