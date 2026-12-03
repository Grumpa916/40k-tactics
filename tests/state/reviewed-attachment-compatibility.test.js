import test from 'node:test';
import assert from 'node:assert/strict';
import {findArmyUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {getEligibleBodyguards,attachLeaderToBodyguard,detachLeaderFromBodyguard} from '../../src/state/leader-bodyguard-attachments.js';
import {validateArmyRoster} from '../../src/rules/army-roster-validation.js';
const unit=(faction,slug,id)=>{
 const c=findArmyUnitCandidates({faction}).find(u=>u.id===slug);
 assert.ok(c,slug);
 return {...c,id,datasheetId:c.id,modelCount:c.defaultModelCount,points:c.defaultPoints};
};
const fixture=(faction,slugs)=>({name:'Attachment test',faction,pointsLimit:2000,units:slugs.map((slug,i)=>unit(faction,slug,'u'+i))});
const pair=(r,l,b)=>({...r,units:r.units.map(u=>u.id===l?{...u,attachedToBodyguardId:b}:u.id===b?{...u,attachedLeaderIds:[...(u.attachedLeaderIds??[]),l]}:u)});
const issues=r=>validateArmyRoster(r).issues.join(' ');
test('reviewed Tyranid attachment pairs survive serialization and wrong reciprocal links are rejected',()=>{
 const r=fixture('Tyranids',['tyranids:neurotyrant','tyranids:zoanthropes','tyranids:termagants']);
 assert.deepEqual(getEligibleBodyguards(r,'u0').map(u=>u.id),['u1']);
 const attached=attachLeaderToBodyguard(r,'u0','u1');
 assert.doesNotMatch(issues(JSON.parse(JSON.stringify(attached))),/pairing|chained/);
 assert.match(issues(pair(r,'u0','u2')),/not verified as legal/);
 assert.throws(()=>attachLeaderToBodyguard(r,'u0','u2'),/not verified as legal/);
 assert.equal(detachLeaderFromBodyguard(attached,'u0').units[0].attachedToBodyguardId,undefined);
});
test('single leader limits, one-sided occupancy and attachment chains cannot bypass the picker',()=>{
 const r=fixture('Tyranids',['tyranids:hive-tyrant','tyranids:the-swarmlord','tyranids:tyrant-guard']);
 const one=attachLeaderToBodyguard(r,'u0','u2');
 assert.deepEqual(getEligibleBodyguards(one,'u1'),[]);
 assert.match(issues(pair(one,'u1','u2')),/capacity/);
 const stale={...r,units:r.units.map(u=>u.id==='u0'?{...u,attachedToBodyguardId:'u2'}:u)};
 assert.deepEqual(getEligibleBodyguards(stale,'u1'),[]);
 const chain=pair(pair(r,'u0','u1'),'u1','u2');
 assert.match(issues(chain),/chained/);
 const self={...r,units:r.units.map(u=>u.id==='u0'?{...u,attachedToBodyguardId:'u0',attachedLeaderIds:['u0']}:u)};
 assert.match(issues(self),/self/);
});
test('reviewed Marine Leader/Support pairing and Custodes Trajann pairing remain available',()=>{
 const m=fixture('Space Marines',['space-marines:captain-in-gravis-armour','space-marines:apothecary-biologis','space-marines:eradicator-squad-with-melta-rifles']);
 const both=attachLeaderToBodyguard(attachLeaderToBodyguard(m,'u0','u2'),'u1','u2');
 assert.doesNotMatch(issues(both),/pairing|capacity/);
 const c=fixture('Adeptus Custodes',['adeptus-custodes:trajann-valoris','adeptus-custodes:allarus-custodians']);
 assert.ok(getEligibleBodyguards(c,'u0').some(u=>u.id==='u1'));
 assert.doesNotMatch(issues(attachLeaderToBodyguard(c,'u0','u1')),/pairing|capacity/);
});
test('unreviewed older attachment metadata remains a warning, not automatic approval or repair',()=>{
 const r={name:'Legacy',faction:'Tyranids',pointsLimit:2000,units:[
  {id:'l',name:'Old leader',datasheetId:'tyranids:neurotyrant',points:120,attachedToBodyguardId:'b'},
  {id:'b',name:'Old guard',datasheetId:'tyranids:zoanthropes',points:90,attachedLeaderIds:['l']}
 ]};
 const before=JSON.stringify(r),v=validateArmyRoster(r);
 assert.match(v.warnings.join(' '),/attachment compatibility requires source review/);
 assert.equal(JSON.stringify(r),before);
});
