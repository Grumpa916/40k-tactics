import test from 'node:test';
import assert from 'node:assert/strict';
import {IMPERIAL_AGENTS_SISTERS_CATALOG as agents} from '../../src/data/imperial-agents-sisters-catalog.js';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
import {getEligibleBodyguards,attachLeaderToBodyguard,detachLeaderFromBodyguard} from '../../src/state/leader-bodyguard-attachments.js';
import {validateArmyRoster} from '../../src/rules/army-roster-validation.js';
import {renderAttachmentControls} from '../../src/ui/army-builder-attachments.js';
const all=[...agents,...ARMY_UNIT_CATALOG];
function u(slug,id=slug){const c=all.find(x=>x.id===slug);assert.ok(c,slug);return {id,name:c.name,datasheetId:c.id,datasheet:structuredClone(c.datasheet),modelCount:c.defaultModelCount,points:c.defaultPoints}}
const p=(id='p')=>u('imperial-agents:ministorum-priest',id);
const s=(id='s')=>u('imperial-agents:sisters-of-battle-squad',id);
const r=(...units)=>({name:'Test roster',faction:'Adeptus Custodes',pointsLimit:2000,units});
const ids=(roster,id)=>getEligibleBodyguards(roster,id).map(x=>x.id);
test('Priest Support can attach to Sisters only; never to Prosecutors, Allarus or transports',()=>{
 const roster=r(p(),s(),u('adeptus-custodes:prosecutor-squad','pro'),u('adeptus-custodes:allarus-custodians','allarus'),u('imperial-agents:sisters-of-battle-immolator','imm'));
 assert.deepEqual(ids(roster,'p'),['s']);
 for(const id of ['pro','allarus','imm'])assert.throws(()=>attachLeaderToBodyguard(roster,'p',id),/not verified/);
 assert.match(renderAttachmentControls(roster.units[0],roster,false),/Attach Support/);
});
test('attach, round-trip and detach reuse reciprocal links; a second Priest is rejected',()=>{
 const roster=r(p(),p('p2'),s());const attached=attachLeaderToBodyguard(roster,'p','s');
 assert.equal(attached.units[0].attachedToBodyguardId,'s');
 assert.deepEqual(attached.units[2].attachedLeaderIds,['p']);
 const saved=JSON.parse(JSON.stringify(attached));
 assert.deepEqual(ids(saved,'p2'),[]);
 assert.throws(()=>attachLeaderToBodyguard(saved,'p2','s'),/not verified/);
 assert.ok(!validateArmyRoster(saved).issues.some(x=>/saved Leader-to-Bodyguard/.test(x)));
 const forged=structuredClone(saved);forged.units[1].attachedToBodyguardId='s';forged.units[2].attachedLeaderIds.push('p2');
 assert.ok(validateArmyRoster(forged).issues.some(x=>/saved Leader-to-Bodyguard/.test(x)));
 const detached=detachLeaderFromBodyguard(saved,'p');assert.deepEqual(ids(detached,'p2'),['s']);
});
test('Custodes Aleya and Knight-Centura pair remains legal; duplicate Support does not',()=>{
 const roster=r(u('adeptus-custodes:aleya','a'),u('adeptus-custodes:knight-centura','k'),u('adeptus-custodes:knight-centura','k2'),u('adeptus-custodes:prosecutor-squad','b'));
 let next=attachLeaderToBodyguard(roster,'k','b');assert.deepEqual(ids(next,'k2'),[]);assert.deepEqual(ids(next,'a'),['b']);
 next=attachLeaderToBodyguard(next,'a','b');assert.deepEqual(next.units[3].attachedLeaderIds,['k','a']);
});
test('shared core capacity is not inferred from support flag alone',()=>{
 const body=s();body.datasheet.bodyguard.maxAttachedLeaders=1;
 const first=p();const second=p('leader');second.datasheet.leader.support=false;
 const attached=attachLeaderToBodyguard(r(first,second,body),'p','s');assert.deepEqual(ids(attached,'leader'),[]);
});
