import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  APP_THEME_STORAGE_KEY, DEFAULT_APP_THEME, normalizeAppTheme,
  readAppTheme, saveAppTheme, nextAppTheme,
  renderAppThemeToggle, applyAppThemeToShell
} from '../../src/ui/app-theme-preference.js';
import { renderPrototypeWorkspaceTools } from '../../src/ui/prototype-workspace.js';

const read=path=>fs.readFileSync(new URL('../../'+path,import.meta.url),'utf8');

test('Custodes is the default palette and Classic remains an explicit, persistent fallback',()=>{
  assert.equal(DEFAULT_APP_THEME,'custodes');
  assert.equal(readAppTheme(null),'custodes');
  assert.equal(normalizeAppTheme('corrupt-value'),'custodes');
  assert.equal(nextAppTheme('custodes'),'classic');
  assert.equal(nextAppTheme('classic'),'custodes');
  const storage=new Map();
  const store={
    getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value)
  };
  assert.equal(saveAppTheme('classic',store),'classic');
  assert.equal(storage.get(APP_THEME_STORAGE_KEY),'classic');
  assert.equal(readAppTheme(store),'classic');
  assert.equal(saveAppTheme('custodes',store),'custodes');
  assert.equal(readAppTheme(store),'custodes');
  const blocked={getItem(){throw Error('private mode')},setItem(){throw Error('blocked')}};
  assert.equal(readAppTheme(blocked),'custodes');
  assert.equal(saveAppTheme('classic',blocked),'classic');
});

test('theme control has readable label and correct accessibility state',()=>{
  const custodes=renderAppThemeToggle('custodes');
  assert.match(custodes,/type="button"/);
  assert.match(custodes,/aria-pressed="true"/);
  assert.match(custodes,/data-app-theme-toggle/);
  assert.match(custodes,/Switch to Classic color theme/);
  assert.match(custodes,/Theme: Custodes/);
  const classic=renderAppThemeToggle('classic');
  assert.match(classic,/aria-pressed="false"/);
  assert.match(classic,/Switch to Custodes color theme/);
  assert.match(classic,/Theme: Classic/);
});

test('switch updates only shell presentation and labels, without dispatching game actions',()=>{
  const button={
    attrs:{},textContent:'',
    setAttribute(k,v){this.attrs[k]=v;}
  };
  const shell={
    attrs:{},
    setAttribute(k,v){this.attrs[k]=v;}
  };
  const root={
    querySelector(s){return s==='.battle-shell'?shell:null;},
    querySelectorAll(s){return s==='[data-app-theme-toggle]'?[button]:[];}
  };
  assert.equal(applyAppThemeToShell(root,'classic'),'classic');
  assert.equal(shell.attrs['data-app-theme'],'classic');
  assert.equal(button.attrs['aria-pressed'],'false');
  assert.equal(button.textContent,'Theme: Classic');
  assert.equal(applyAppThemeToShell(root,'custodes'),'custodes');
  assert.equal(shell.attrs['data-app-theme'],'custodes');
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.equal(button.textContent,'Theme: Custodes');
});

test('landscape iPad HUD keeps the theme only under More tools',()=>{
  const html=renderPrototypeWorkspaceTools({appTheme:'custodes'});
  assert.equal((html.match(/data-battle-phase-button=/g)??[]).length,1);
  assert.match(html,/<details class="prototype-phase-menu">[\s\S]*data-app-theme-toggle/);
  assert.match(html,/More tools/);
  assert.match(html,/data-workspace-panel/);
  assert.equal((html.match(/data-app-theme-toggle/g)??[]).length,1);
  assert.match(renderPrototypeWorkspaceTools({appTheme:'classic'}),/Theme: Classic/);
});

test('theme stylesheet is loaded last, scoped to selection, and does not change map geometry or unit allegiance colors',()=>{
  const html=read('battle.html');
  const css=read('src/ui/styles/custodes-theme.css');
  const shell=read('src/ui/battle-shell.js');
  const start=html.indexOf('movement-dashboard.css');
  const end=html.indexOf('custodes-theme.css');
  assert.ok(start>=0 && end>start,'Custodes CSS follows existing tabletop styles');
  assert.match(css,/\.battle-shell\[data-app-theme="custodes"\]/);
  assert.match(css,/--custodes-gold/);
  assert.match(css,/--custodes-ivory/);
  assert.match(css,/--custodes-red/);
  assert.match(css,/\.combat-workspace__advisor/);
  assert.match(css,/\.prototype-phase-chips button\[aria-pressed="true"\]/);
  assert.doesNotMatch(css,/\.battlefield-map__board\s*\{/,'real terrain board geometry remains unchanged');
  assert.doesNotMatch(css,/\.battlefield-map__unit\.friendly\s*\{/,'friendly base color is retained');
  assert.doesNotMatch(css,/\.battlefield-map__unit\.opponent\s*\{/,'opponent base color is retained');
  assert.match(shell,/appTheme = saveAppTheme\(nextAppTheme\(appTheme\)\)/);
  assert.match(shell,/applyAppThemeToShell\(container, appTheme\)/);
  assert.match(shell,/Do not rerender the battle/);
  assert.match(css,/button:disabled/);
  assert.match(css,/:focus-visible/);
});

test('Custodes active scoreboard matches selected map tools and overrides late live workspace styling',()=>{
  const css=read('src/ui/styles/custodes-theme.css');
  const html=read('battle.html');
  assert.match(css,/--custodes-selected-bg:#f2d99c;/);
  assert.match(css,/--custodes-selected-border:#eec374;/);
  assert.match(css,/\.battle-shell\.is-tabletop-experiment\[data-app-theme="custodes"\] \.battle-shell__player-summary\.is-active \{\s*background:var\(--custodes-selected-bg\);\s*border-color:var\(--custodes-selected-border\);/);
  assert.match(css,/\.live-map__tools :is\(button,summary\)\[aria-pressed="true"\] \{\s*background:var\(--custodes-selected-bg\);\s*border-color:var\(--custodes-selected-border\);/);
  assert.match(css,/\.battle-shell\.is-tabletop-experiment\[data-app-theme="custodes"\] \.battle-shell__player-summary\.is-active :is\(\.battle-shell__summary-value,\.battle-shell__summary-time\) \{\s*background:#f5e9cb;/);
  assert.ok(html.includes('custodes-theme.css?v=fight-advisor-contrast-fnp-dec19'));
  assert.match(css,/\.weapon-ability-labels/);
  assert.match(css,/\.shoot-tabletop__selected-target \[data-shoot-full-attack-request\]/);
});


test('Custodes selected Shooting and Fight weapons share gold, dark stats and legible ability labels',()=>{
  const css=read('src/ui/styles/custodes-theme.css');
  const start=css.indexOf('/* Fight and Shooting share Custodes selected weapon colors:');
  assert.ok(start>0,'new selected-card appearance rule exists');
  const scoped=css.slice(start);
  assert.match(scoped,/\[data-app-theme="custodes"\]/);
  assert.match(scoped,/:is\(\.shoot-screen--tabletop,\.combat-workspace\[data-combat-phase="fight"\]\)/);
  assert.match(scoped,/\.combat-attack-reference__weapon\.is-selected \{\s*background:#e6c486 !important;\s*border-color:#ffe1a0 !important;\s*color:#2c2018 !important;/);
  assert.match(scoped,/\.combat-attack-reference__weapon\.is-selected \.weapon-ability-labels \{\s*color:#2b2017 !important;\s*font-size:13px;\s*font-weight:750;/);
  assert.match(scoped,/\.combat-attack-reference__weapon\.is-selected > strong,/);
  assert.match(scoped,/\.combat-attack-reference__weapon\.is-selected :is\(dt,dd,\.combat-attack-reference__stat-label,\.combat-attack-reference__stat-value\) \{\s*color:#2c2018 !important;/);
  assert.doesNotMatch(scoped,/\[data-app-theme="classic"\]|\.battlefield-map__unit|\.shoot-advisory__grid/);
  const original=read('src/ui/styles/combat-attack-reference.css');
  assert.match(original,/\.weapon-ability-labels \{[^}]*color:#d5eab6;/);
});

test('Fight record action matches Shooting crimson without altering disabled or secondary actions',()=>{
  const css=read('src/ui/styles/custodes-theme.css');
  const suffix=css.slice(css.indexOf('/* The Fight attack-record action uses the same Custodes crimson'));
  assert.match(suffix,/\.combat-workspace\[data-combat-phase="fight"\] \.fight-quick-attack > button\[data-fight-attack\]:not\(:disabled\)/);
  assert.match(suffix,/background:linear-gradient\(180deg,#8a3035,#5b1721\) !important;/);
  assert.match(suffix,/color:#fff2d8 !important;/);
  assert.match(suffix,/border-color:#ddb06d !important;/);
  assert.doesNotMatch(suffix,/\[data-fight-attack\]:disabled|\[data-fight-skip\]|\[data-workspace-panel-close\]/);
});


test('Fight top strip and sticky footer use warm Custodes palette without changing map surfaces',()=>{
  const css=read('src/ui/styles/custodes-theme.css');
  const part=css.slice(css.indexOf("/* Fight's header strip and sticky footer"));
  assert.match(part,/\.combat-workspace\[data-combat-phase="fight"\] \.combat-workspace__top-controls \{\s*background:#2b2421 !important;\s*border-bottom-color:#94764c !important;/);
  assert.match(part,/\.combat-workspace\[data-combat-phase="fight"\] \.combat-workspace__panel > footer \{\s*background:#201a1b !important;\s*border-top-color:#a38353 !important;/);
  assert.doesNotMatch(part,/\.combat-workspace__map|\.battlefield-map__unit/);
});

test('Custodes Fight advisor disclosure and model-aware damage tiles remain readable on ivory',()=>{
  const css=read('src/ui/styles/custodes-theme.css');
  const start=css.indexOf('/* Fight detail disclosure and model-aware allocation metrics');
  assert.ok(start>0);
  const end=css.indexOf('/* Fight and Shooting share Custodes selected weapon colors:',start);
  const part=css.slice(start,end);
  assert.match(part,/\[data-app-theme="custodes"\]/);
  assert.match(part,/\.combat-workspace\[data-combat-phase="fight"\] \.combat-workspace__advisor \.fight-advisory__more > summary \{\s*color:#261d1a !important;\s*opacity:1 !important;/);
  assert.match(part,/\.combat-workspace__advisor \[data-allocation-outlook\] \.shoot-advisory__grid \{\s*display:grid;/);
  assert.match(part,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(part,/\.shoot-advisory__grid > div \{\s*display:flex;\s*flex-direction:column;/);
  assert.match(part,/\.shoot-advisory__grid > div > :is\(strong,span\) \{\s*display:block;\s*color:#261d1a !important;/);
  assert.doesNotMatch(part,/\.combat-workspace__map|\.battlefield-map__unit|\[data-app-theme="classic"\]/);
  const advisor=read('src/ui/fight-advisor.js');
  assert.match(advisor,/<details class="fight-advisory__more" data-view-key="fight-advisor-details">/);
  const alloc=read('src/ui/advisor-allocation-outlook.js');
  assert.match(alloc,/data-allocation-outlook/);
  assert.match(alloc,/class="shoot-advisory__grid"/);
});
