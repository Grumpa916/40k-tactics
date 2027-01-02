import test from 'node:test';
import assert from 'node:assert/strict';
import {heroicTargetPriorities} from '../../src/ui/heroic-quick-controls.js';
test('Heroic target sorting applies 6/12 inch advisory envelopes, charge status and unknown range',()=>{
 const state={units:[{id:'a',position:{x:0,y:0}},{id:'b',position:{x:5,y:0}},{id:'c',position:{x:10,y:0}},{id:'d',position:{x:20,y:0}},{id:'e'}]};
 const offer={enemies:[{id:'d',charged:true},{id:'c',charged:true},{id:'b',charged:false},{id:'e',charged:true}]};
 const fray=heroicTargetPriorities(state,offer,{unitId:'a',mode:'into-the-fray'});
 assert.deepEqual(fray.nearby.map(t=>t.id),['b']);
 assert.deepEqual(fray.other.map(t=>t.id),['c','d','e']);
 const leap=heroicTargetPriorities(state,offer,{unitId:'a',mode:'leap-to-defend',targetIds:['d']});
 assert.deepEqual(leap.nearby.map(t=>t.id),['c','b']);
 assert.deepEqual(leap.selectedOutside.map(t=>t.id),['d']);
 assert.deepEqual(leap.other.map(t=>t.id),['e']);
 assert.equal(leap.other[0].distance,null);
});
