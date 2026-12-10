import test from 'node:test';
import assert from 'node:assert/strict';
import { createDialogLifecycle } from '../../src/ui/dialog-lifecycle.js';
import { mountLiveSessionTools } from '../../src/ui/live-session-tools.js';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { activateFightUnit, resolveFightAttack } from '../../src/application/fight-workflow.js';
import { createRecoveryRecord } from '../../src/application/local-battle-recovery.js';

// A narrow DOM fixture: exercises focus, events and replacement, not browser layout.
function fixture() {
  const document = { activeElement: null, events: {}, visibilityState: 'visible',
    addEventListener(name, fn) { this.events[name] = fn; }, removeEventListener(name) { delete this.events[name]; } };
  function element(attrs = {}) {
    let children = [], html = '';
    const node = { attrs, events: {}, hidden: false, isConnected: true, scrollTop: 0,
      getAttribute: name => attrs[name] ?? null, setAttribute: (name, value) => { attrs[name] = String(value); },
      addEventListener: (name, fn) => { node.events[name] = fn; }, removeEventListener: name => { delete node.events[name]; },
      focus() { document.activeElement = node; },
      contains: target => children.includes(target),
      append: child => children.push(child), remove() { node.isConnected = false; },
      closest: selector => matches(node, selector) ? node : null,
      querySelector: selector => children.find(child => matches(child, selector)) ?? null,
      querySelectorAll: selector => children.filter(child => matches(child, selector)),
      get children() { return children; },
      get innerHTML() { return html; },
      set innerHTML(value) {
        children.forEach(child => { child.isConnected = false; }); html = value;
        children = [...value.matchAll(/<(?:section|button)([^>]*)>/g)].map(match => element(Object.fromEntries(
          [...match[1].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(attr => [attr[1], attr[2] ?? '']))));
      }
    };
    return node;
  }
  function matches(node, selector) {
    const match = selector.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
    return Boolean(match && Object.hasOwn(node.attrs, match[1]) && (match[2] === undefined || node.attrs[match[1]] === match[2]));
  }
  document.createElement = () => element();
  document.body = element(); document.activeElement = document.body;
  const overlay = element(), summary = element(), holder = element(), root = element();
  root.ownerDocument = document;
  root.querySelector = selector => selector === '.prototype-phase-menu > summary' ? summary
    : selector === '.prototype-phase-menu > div' ? holder : holder.querySelector(selector);
  const key = (key, shiftKey = false) => { const event = { key, shiftKey, prevented: false, preventDefault() { this.prevented = true; } }; overlay.events.keydown(event); return event; };
  return { document, overlay, root, summary, holder, element, key };
}
const markup = '<section role="dialog"><button data-dialog-key="save">Save</button><button data-dialog-key="close">Close</button></section>';

test('dialog refresh keeps its scroll and focused action; removed action gets a safe fallback', () => {
  const f = fixture(); f.overlay.hidden = true;
  const dialog = createDialogLifecycle({ ...f });
  dialog.render(markup);
  f.overlay.querySelector('[role="dialog"]').scrollTop = 180;
  f.overlay.querySelectorAll('[data-dialog-key]')[1].focus();
  dialog.render(markup);
  assert.equal(f.document.activeElement.getAttribute('data-dialog-key'), 'close');
  assert.equal(f.overlay.querySelector('[role="dialog"]').scrollTop, 180);
  dialog.render('<section role="dialog"><button data-dialog-key="save">Save</button></section>');
  assert.equal(f.document.activeElement.getAttribute('data-dialog-key'), 'save');
  dialog.destroy();
});

test('dialog traps Tab, respects mandatory resume choice, and restores a connected opener', () => {
  const f = fixture(); f.overlay.hidden = true;
  const opener = f.element(); let dismissed = 0;
  const dialog = createDialogLifecycle({ ...f, onDismiss: () => { dismissed++; dialog.close(); }, getReturnFocus: () => f.summary });
  opener.focus(); dialog.render(markup, { canDismiss: false });
  assert.equal(f.key('Tab', true).prevented, true);
  assert.equal(f.document.activeElement.getAttribute('data-dialog-key'), 'close');
  assert.equal(f.key('Tab').prevented, true);
  assert.equal(f.document.activeElement.getAttribute('data-dialog-key'), 'save');
  f.key('Escape'); assert.equal(dismissed, 0);
  dialog.render(markup); f.key('Escape');
  assert.equal(dismissed, 1); assert.equal(f.document.activeElement, opener);
  opener.focus(); dialog.render(markup); opener.isConnected = false; dialog.close();
  assert.equal(f.document.activeElement, f.summary);
  dialog.destroy(); assert.equal(f.overlay.events.keydown, undefined);
});

function session() {
  return createGameSession(createGameState({ players: [{ id: 'p1' }], phase: 'shooting' }), {
    commandExecutor: state => ({ ...state, turn: state.turn + 1 })
  });
}

test('incompatible recovery requires an explicit choice before allowing gameplay and device saves', async () => {
  const f = fixture(), s = session(), writes = [];
  const tools = mountLiveSessionTools({ root: f.root, session: s, document: f.document, window: null,
    store: { load: async () => ({ latest: { incompatible: true } }), save: async record => writes.push(record) } });
  await tools.recovery.ready;
  const overlay = f.document.body.children[0];
  assert.equal(overlay.hidden, false);
  assert.equal(overlay.querySelector('[data-live-close]'), null);
  overlay.events.keydown({ key: 'Escape', preventDefault() {} });
  assert.equal(overlay.hidden, false);
  tools.setCloudStatus('Cloud unavailable'); tools.refresh();
  assert.equal(overlay.hidden, false);
  assert.match(overlay.innerHTML,/Automatic device saving is paused/);
  assert.equal(writes.length,0);
  overlay.events.click({ target: overlay.querySelector('[data-live-new]') });
  assert.equal(overlay.hidden,true);
  s.dispatch({ type: 'advance' }); await tools.recovery.flush();
  assert.equal(tools.recovery.getStatus().mode,'saved');
  assert.equal(writes.at(-1).state.turn,1);
  tools.destroy();
});

test('resume dialog requires a choice and restores the saved battle before enabling writes', async () => {
  const f = fixture(), s = session(), writes = [];
  const saved = createRecoveryRecord({ ...s.getState(), turn: 4 });
  const tools = mountLiveSessionTools({ root: f.root, session: s, document: f.document, window: null,
    store: { load: async () => ({ latest: saved }), save: async record => writes.push(record) } });
  await tools.recovery.ready;
  const overlay = f.document.body.children[0];
  overlay.events.keydown({ key: 'Escape', preventDefault() {} });
  assert.equal(overlay.hidden, false); assert.equal(writes.length, 0);
  overlay.events.click({ target: overlay.querySelector('[data-live-resume]') });
  await tools.recovery.flush();
  assert.equal(overlay.hidden, true); assert.equal(s.getState().turn, 4);
  assert.equal(writes.at(-1).state.turn, 4);
  tools.destroy();
});

test('incompatible recovery export downloads the rejected records without modifying storage or enabling writes', async () => {
  const f = fixture(), s = session(), writes = [], downloads = [];
  const latest = {...createRecoveryRecord(s.getState(),1000), schemaVersion: 99};
  const previous = {...latest, state:{...latest.state, phase:'bogus'}};
  const original = structuredClone({latest, previous});
  const tools = mountLiveSessionTools({root:f.root, session:s, document:f.document, window:null,
    downloadDiagnostics:json => downloads.push(JSON.parse(json)),
    store:{load:async()=>({latest,previous}),save:async r=>writes.push(r)}});
  await tools.recovery.ready;
  const overlay = f.document.body.children[0];
  const button = overlay.querySelector('[data-live-export-recovery]');
  assert.ok(button);
  overlay.events.click({target:button});
  assert.equal(downloads.length,1);
  assert.deepEqual(downloads[0].records.latest.record,latest);
  assert.deepEqual(downloads[0].records.previous.record,previous);
  assert.match(downloads[0].records.latest.reasons.join('; '),/schemaVersion/);
  assert.match(downloads[0].records.previous.reasons.join('; '),/state.phase/);
  assert.equal(tools.recovery.getStatus().mode,'incompatible');
  s.dispatch({type:'advance'}); await tools.recovery.flush();
  assert.deepEqual(writes,[]);
  assert.deepEqual({latest,previous},original);
  tools.destroy();
});

test('completed battle is offered for review or explicit new session; pagehide saves a snapshot not an event', async () => {
  const f=fixture(), s=session(), writes=[], events={};
  const completed=createRecoveryRecord({...s.getState(),phase:'complete',turn:7,battle:{...s.getState().battle,status:'complete',round:4}},1000);
  const win={addEventListener:(key,fn)=>{events[key]=fn},removeEventListener:(key)=>{delete events[key]}};
  const tools=mountLiveSessionTools({root:f.root,session:s,document:f.document,window:win,store:{load:async()=>({latest:completed}),save:async r=>writes.push(r)}});
  await tools.recovery.ready;
  const overlay=f.document.body.children[0];
  assert.match(overlay.innerHTML,/Open completed battle/);
  assert.equal(writes.length,0);
  overlay.events.click({target:overlay.querySelector('[data-live-new]')});
  s.dispatch({type:'advance'});
  events.pagehide({type:'pagehide'});
  await tools.recovery.flush();
  assert.ok(writes.length);
  assert.ok(writes.every(r=>r.schemaVersion===1 && r.state?.phase==='shooting'));
  tools.destroy();
});

test('Game Tools dropdown can undo a recorded Fight attack without an inline Fight receipt', async () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const f=fixture();
  const unit=(id,ownerId,x)=>({id,name:id,ownerId,status:'deployed',wounds:10,maxWounds:10,position:{x,y:10},profile:{characteristics:{weaponSkill:3,toughness:4,save:3}}});
  const s=createGameSession(createGameState({phase:'fight',turn:1,activePlayer:'p1',
    battle:{id:'undo-fight',status:'active',round:1,firstPlayerId:'p1',activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],units:[unit('fighter','p1',10),unit('target','p2',11)]}));
  const tools=mountLiveSessionTools({root:f.root,session:s,document:f.document,window:null,
    store:{load:async()=>({}),save:async()=>{}}});
  try {
    await tools.recovery.ready;
    const menu=()=>f.holder.querySelector('[data-live-session-tools]');
    assert.ok(menu());
    assert.ok(menu().querySelector('[data-live-undo]'));
    assert.match(menu().innerHTML,/data-live-undo[^>]* disabled>Undo last action/);
    activateFightUnit(s,{unitId:'fighter',actionType:'fight',tabletopConfirmed:true});
    const before=s.getState();
    const weapon={id:'blade',name:'Blade',type:'melee',characteristics:{attacks:4,weaponSkill:3,strength:5,ap:-1,damage:2}};
    resolveFightAttack(s,{attackerId:'fighter',targetId:'target',weapon,actualDamage:3});
    assert.equal(s.getState().units.find(u=>u.id==='target').wounds,7);
    assert.match(menu().innerHTML,/Undo attack/);
    const undo=menu().querySelector('[data-live-undo]');
    assert.ok(undo);
    f.root.events.click({target:undo});
    assert.equal(s.getState().units.find(u=>u.id==='target').wounds,10);
    assert.deepEqual(s.getState().history,before.history);
    assert.ok(menu().querySelector('[data-live-undo]'));
    assert.match(menu().innerHTML,/data-live-undo[^>]* disabled>Undo last action/);
  } finally { tools.destroy(); }
});
