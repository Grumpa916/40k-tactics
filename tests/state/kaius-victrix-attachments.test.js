import test from 'node:test';
import assert from 'node:assert/strict';
import {findArmyUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {getAttachmentRole,getEligibleBodyguards,attachLeaderToBodyguard,detachLeaderFromBodyguard} from '../../src/state/leader-bodyguard-attachments.js';
import {validateArmyRoster} from '../../src/rules/army-roster-validation.js';
import {renderAttachmentControls,renderCompactLeaderAttach} from '../../src/ui/army-builder-attachments.js';

function make(name,id) {
  const candidate=findArmyUnitCandidates({faction:'Space Marines'}).find(unit=>unit.name===name);
  assert.ok(candidate,name);
  return {...candidate,id,datasheetId:candidate.id,modelCount:candidate.defaultModelCount,points:candidate.defaultPoints};
}
function fixture(names) {
  return {name:'Ultramarines',faction:'Space Marines',pointsLimit:2000,units:names.map(([name,id])=>make(name,id))};
}
const calgar=['Marneus Calgar','calgar'], kaius=['Kaius Konorius','kaius'];
const cato=['Cato Sicarius','cato'], victrix=['Victrix Honour Guard','victrix'];
const bladeguard=['Bladeguard Veteran Squad','bladeguard'];
const hasPairIssue=roster=>validateArmyRoster(roster).issues.some(issue=>/pairing|capacity|chained/.test(issue));

test('Calgar and Kaius can attach to Victrix in either selection order',()=>{
 const roster=fixture([calgar,kaius,victrix,cato]);
 assert.equal(getAttachmentRole(roster.units[1],roster.units),'support');
 for (const [first,second] of [['calgar','kaius'],['kaius','calgar']]) {
   const once=attachLeaderToBodyguard(roster,first,'victrix');
   assert.ok(getEligibleBodyguards(once,second).some(unit=>unit.id==='victrix'));
   const twice=attachLeaderToBodyguard(once,second,'victrix');
   assert.deepEqual(twice.units.find(unit=>unit.id==='victrix').attachedLeaderIds,[first,second]);
   assert.equal(hasPairIssue(JSON.parse(JSON.stringify(twice))),false);
   assert.equal(getEligibleBodyguards(twice,'cato').some(unit=>unit.id==='victrix'),false);
   assert.equal(hasPairIssue(detachLeaderFromBodyguard(twice,first)),false);
 }
});

test('Kaius cannot share a bodyguard with another Support; Cato changes role with Calgar in the army',()=>{
 const roster=fixture([calgar,kaius,cato,victrix,bladeguard]);
 assert.equal(getAttachmentRole(roster.units[2],roster.units),'support');
 const once=attachLeaderToBodyguard(roster,'kaius','victrix');
 assert.equal(getEligibleBodyguards(once,'cato').some(unit=>unit.id==='victrix'),false);
 assert.throws(()=>attachLeaderToBodyguard(once,'cato','victrix'),/not verified as legal/);
 assert.equal(getEligibleBodyguards(roster,'kaius').some(unit=>unit.id==='bladeguard'),true);
 const withoutCalgar=fixture([kaius,cato,victrix]);
 assert.equal(getAttachmentRole(withoutCalgar.units[1],withoutCalgar.units),'leader');
 const both=attachLeaderToBodyguard(attachLeaderToBodyguard(withoutCalgar,'cato','victrix'),'kaius','victrix');
 assert.equal(hasPairIssue(both),false);
 const forged={...roster,units:roster.units.map(unit=>unit.id==='kaius'||unit.id==='cato'?
   {...unit,attachedToBodyguardId:'victrix'}:unit.id==='victrix'?{...unit,attachedLeaderIds:['kaius','cato']}:unit)};
 assert.equal(hasPairIssue(forged),true);
});

test('older saved Kaius snapshots get attachment controls without rewriting the saved data',()=>{
 const roster=fixture([calgar,kaius,victrix]);
 const old=roster.units[1];
 old.datasheet={...old.datasheet};
 delete old.datasheet.leader;
 const before=JSON.stringify(roster);
 assert.ok(getEligibleBodyguards(roster,'kaius').some(unit=>unit.id==='victrix'));
 assert.match(renderAttachmentControls(old,roster,false),/Attach Support/);
 assert.match(renderCompactLeaderAttach(old,roster),/data-attach-leader="kaius"/);
 const both=attachLeaderToBodyguard(attachLeaderToBodyguard(roster,'calgar','victrix'),'kaius','victrix');
 assert.equal(hasPairIssue(both),false);
 assert.equal(JSON.stringify(roster),before);
});
