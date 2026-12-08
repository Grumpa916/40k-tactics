import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShootingReferenceOverlay } from '../../src/ui/shooting-reference-overlay.js';

// Minimal DOM harness: move the very same scroll node between its original
// panel and the modal host, and simulate browser modal/cancel/focus behavior.
function fixture({ failOpen = false } = {}) {
  let focused = null;
  function node(name) {
    return {
      name, events: {}, attrs: {}, children: [], parent: null, scrollTop: 0,
      addEventListener(type, handler) { this.events[type] = handler; },
      setAttribute(key, value) { this.attrs[key] = value; },
      focus() { focused = this; },
      appendChild(child) {
        if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child),1);
        this.children.push(child); child.parent = this;
      },
      insertBefore(child, sibling) {
        if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child),1);
        const index = this.children.indexOf(sibling);
        assert.ok(index >= 0);
        this.children.splice(index,0,child); child.parent = this;
      }
    };
  }
  const panel=node('panel'), scroll=node('scroll'), footer=node('footer'), host=node('host');
  const dialog=node('dialog'), launch=node('launch'), close=node('close');
  panel.appendChild(scroll); panel.appendChild(footer);
  dialog.open=false;
  dialog.showModal=function() { if(failOpen) throw Error('modal unavailable'); this.open=true; };
  dialog.close=function(){this.open=false;};
  const nodes={
    '.shoot-tabletop__control-panel':panel,
    '.shoot-tabletop__control-scroll':scroll,
    '.shoot-tabletop__footer':footer,
    '[data-shoot-reference-dialog]':dialog,
    '[data-shoot-reference-expand]':launch,
    '[data-shoot-reference-close]':close,
    '[data-shoot-reference-host]':host
  };
  return { panel,scroll,footer,host,dialog,launch,close, nodes, focused:()=>focused };
}

test('expanded reference moves the original controls, retains their values and returns to the same scroll position', () => {
  const f=fixture(), overlay=createShootingReferenceOverlay({querySelector:s=>f.nodes[s]});
  const control={name:'selected-weapon', value:'iliastus', checked:true,parent:null};
  f.scroll.appendChild(control);
  f.scroll.scrollTop=120;
  f.panel.scrollTop=240;
  overlay.bind();
  f.launch.events.click();
  assert.equal(f.dialog.open,true);
  assert.equal(f.launch.attrs['aria-expanded'],'true');
  assert.equal(f.scroll.parent,f.host);
  assert.equal(f.scroll.children[0],control);
  assert.equal(f.focused(),f.close);
  f.scroll.scrollTop=350;
  f.panel.scrollTop=0;
  f.close.events.click();
  assert.equal(f.dialog.open,false);
  assert.equal(f.scroll.parent,f.panel);
  assert.deepEqual(f.panel.children,[f.scroll,f.footer]);
  assert.equal(f.scroll.children[0],control);
  assert.equal(control.value,'iliastus');
  assert.equal(control.checked,true);
  assert.equal(f.scroll.scrollTop,120);
  assert.equal(f.panel.scrollTop,240);
  assert.equal(f.launch.attrs['aria-expanded'],'false');
  assert.equal(f.focused(),f.launch);
});

test('reference remains expanded after a battle render and Escape restores the original panel', () => {
  let f=fixture();
  const overlay=createShootingReferenceOverlay({querySelector:s=>f.nodes[s]});
  f.scroll.scrollTop=75; overlay.bind(); f.launch.events.click();
  f.scroll.scrollTop=410;
  const oldDialog=f.dialog;
  overlay.beforeRender();
  assert.equal(oldDialog.open,false);
  f=fixture(); overlay.bind();
  assert.equal(f.dialog.open,true);
  assert.equal(f.scroll.parent,f.host);
  assert.equal(f.scroll.scrollTop,410);
  let prevented=false;
  f.dialog.events.cancel({preventDefault(){prevented=true;}});
  assert.equal(prevented,true);
  assert.equal(f.dialog.open,false);
  assert.equal(f.scroll.parent,f.panel);
  assert.equal(f.scroll.scrollTop,75);
});

test('modal failure falls back to normal controls, and leaving Shooting closes the expanded view', () => {
  let f=fixture({failOpen:true});
  const overlay=createShootingReferenceOverlay({querySelector:s=>f.nodes[s]});
  f.scroll.scrollTop=42; overlay.bind(); f.launch.events.click();
  assert.equal(f.dialog.open,false);
  assert.equal(f.scroll.parent,f.panel);
  assert.equal(f.scroll.scrollTop,42);
  f=fixture(); overlay.bind(); f.launch.events.click();
  const old=f.dialog; overlay.beforeRender();
  f=fixture(); overlay.bind({enabled:false});
  assert.equal(old.open,false);
  assert.equal(f.dialog.open,false);
  assert.equal(f.launch.hidden,true);
  assert.equal(f.scroll.parent,f.panel);
  overlay.destroy();
});

test('Shooting wires the overlay around its existing render lifecycle with an accessible modal and no duplicate controls', () => {
  const source=readFileSync(new URL('../../src/ui/shooting-screen.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../../src/ui/styles/shooting-panel.css',import.meta.url),'utf8');
  assert.ok(source.includes('referenceOverlay.beforeRender()'));
  assert.ok(source.includes('referenceOverlay.bind({ enabled:'));
  assert.ok(source.includes('referenceOverlay.destroy()'));
  assert.ok(source.includes('aria-haspopup="dialog"'));
  assert.ok(source.includes('aria-labelledby="shoot-reference-heading"'));
  assert.ok(source.includes('<div class="shoot-reference-dialog__host" data-shoot-reference-host></div>'));
  assert.equal((source.match(/class="shoot-tabletop__control-scroll"/g)??[]).length,1);
  assert.ok(css.includes('.shoot-reference-dialog:not([open]) { display:none; }'));
  assert.match(css,/\.shoot-reference-dialog\[open\] \{[\s\S]*?grid-template-rows:auto minmax\(0,1fr\)/);
  assert.match(css,/\.shoot-reference-dialog__header > button \{[\s\S]*?min-height:44px/);
});
