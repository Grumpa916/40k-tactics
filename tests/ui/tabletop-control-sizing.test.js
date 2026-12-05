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
  assert.ok(source.includes('shooting-panel.css?v=stacked-actions-dec04'));
  assert.match(rail,/grid-template-columns:minmax\(0,1fr\) clamp\(460px,56%,720px\) !important/);
  const fullWidth = css.slice(css.indexOf('/* Active combat: navigation lives in the panel'));
  assert.match(fullWidth,/grid-template-columns:minmax\(0,1fr\);\s*grid-template-rows:auto minmax\(0,1fr\) auto/);
  assert.match(fullWidth,/display:grid; grid-template-columns:minmax\(0,1fr\); align-content:start/);
  assert.match(fullWidth,/padding:8px; overflow-y:auto; overscroll-behavior:contain/);
  assert.doesNotMatch(fullWidth,/padding:[^;]*var\(--live-phase-action-width/);
  assert.match(fullWidth,/footer > button \{\s*box-sizing:border-box; width:100% !important; min-height:44px/);
  assert.match(fullWidth,/footer > \[data-phase-end-disabled\] \{\s*position:static; inset:auto/);
  assert.match(rail,/grid-template-columns:56px minmax\(48px,1fr\) 56px/);
  assert.match(rail,/\.shoot-tabletop__record \{ order:1; \}/);
  assert.match(rail,/\.shoot-tabletop__finish \{ order:2; \}/);
  assert.match(rail,/--live-phase-action-width:184px !important/);
  assert.match(rail,/\.shoot-tabletop__control-scroll \{\s*padding-bottom:12px;/);
  assert.match(rail,/data-controls-collapsed=true\][^{]+\{\s*grid-template-columns:minmax\(0,1fr\) !important/);
  assert.match(rail,/data-controls-collapsed=true\][^{]+\.shoot-tabletop__control-panel \{\s*display:none/);
});

test('Inactive Shooting retains fixed navigation and collapsed-panel behavior', () => {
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

test('Active Fight keeps damage, recording, finish, close and phase navigation in full-width rows', () => {
  const css = readFileSync(new URL('../../src/ui/styles/fight-panel.css',import.meta.url),'utf8');
  const source = readFileSync(new URL('../../src/ui/fight-tabletop-screen.js',import.meta.url),'utf8');
  const active = css.slice(css.indexOf('/* Active Fight uses the same full-width'));
  assert.ok(source.includes('fight-panel.css?v=stacked-actions-dec04'));
  assert.match(active,/grid-template-columns:minmax\(0,1fr\);\s*grid-template-rows:auto minmax\(0,1fr\) auto/);
  assert.match(active,/display:grid; grid-template-columns:minmax\(0,1fr\); align-content:start/);
  assert.match(active,/max-height:48dvh/);
  assert.match(active,/padding:8px; overflow-y:auto; overscroll-behavior:contain/);
  assert.doesNotMatch(active,/padding:[^;]*var\(--live-phase-action-width/);
  assert.match(active,/footer > button \{\s*box-sizing:border-box; width:100% !important; min-height:44px/);
  assert.match(active,/grid-template-columns:56px minmax\(48px,1fr\) 56px/);
  assert.match(active,/data-fight-confirm-end\],\[data-phase-end-disabled\]\) \{\s*position:static; inset:auto/);
  assert.ok(source.includes('data-fight-attack'));
  assert.ok(source.includes('data-fight-finish-entry'));
  assert.ok(source.indexOf('data-workspace-panel-close') < source.indexOf('\${endPrompt}\${endFightControl}'.replaceAll('\\','')));
});

test('Inline Close uses the existing workspace collapse state and fixed toggle remains available when collapsed', () => {
  const workspace = readFileSync(new URL('../../src/ui/prototype-workspace.js',import.meta.url),'utf8');
  const shooting = readFileSync(new URL('../../src/ui/shooting-screen.js',import.meta.url),'utf8');
  assert.match(workspace,/\[data-workspace-panel-close\]'\)\) \{ collapsed = true; refresh\(\); return; \}/);
  assert.match(workspace,/\[data-workspace-panel\]'\)\) \{ collapsed = !collapsed; refresh\(\); \}/);
  assert.match(shooting,/data-finish-unit>Finish unit<\/button><button[^>]+data-workspace-panel-close[^>]*>Close panel<\/button><button[^>]+data-phase-end-disabled/);
  for (const file of ['shooting-panel.css','fight-panel.css']) {
    const css = readFileSync(new URL('../../src/ui/styles/'+file,import.meta.url),'utf8');
    assert.match(css,/\[data-workspace-panel-close\] \{ display:none; \}/);
    assert.match(css,/not\(\[data-controls-collapsed=true\]\):has\([^)]*\) \.prototype-workspace-tools > \[data-workspace-panel\] \{\s*display:none;/);
    assert.match(css,/footer > \[data-workspace-panel-close\] \{\s*display:block/);
  }
});
