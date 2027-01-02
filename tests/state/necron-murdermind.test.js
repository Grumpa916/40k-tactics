import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { MURDERMIND_BODYGUARDS, setNecronEnhancement, validateNecronEnhancements } from '../../src/rules/necron-murdermind.js';
import { getUnitUpgradeCost } from '../../src/rules/custodes-unit-upgrades.js';
import { attachLeaderToBodyguard, getEligibleBodyguards } from '../../src/state/leader-bodyguard-attachments.js';
import { validateArmyRoster } from '../../src/rules/army-roster-validation.js';
import { renderUnitUpgradeEditor } from '../../src/ui/army-unit-upgrade-editor.js';
import { renderCompactLeaderAttach } from '../../src/ui/army-builder-attachments.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { getBattleUnitMovement, getCombatFormationMembers } from '../../src/rules/battle-unit-reference.js';
import { getProbabilisticUnitProfile } from '../../src/rules/saved-roster-combat-profile.js';
const unit=(name,id)=>{
  const c=findArmyUnitCandidates({faction:'Necrons',query:name}).find(c=>c.name===name);
  return {...structuredClone(c),id,datasheetId:c.id,modelCount:c.defaultModelCount,points:c.defaultPoints};
};
function roster(bodyguard='Skorpekh Destroyers',lord='Skorpekh Lord') {
  return {id:'n',name:'Necrons',faction:'Necrons',detachments:['Cursed Legion'],pointsLimit:2000,
    units:[unit(bodyguard,'b'),unit(lord,'l'),unit('Chronomancer','c')]};
}
const equip=r=>setNecronEnhancement(r,'c','Murdermind');
test('Murdermind is selectable, adds 15 points once, and survives reload',()=>{
  const r=roster();
  assert.match(renderUnitUpgradeEditor(r.units[2],r),/Murdermind · \+15 pts/);
  const n=JSON.parse(JSON.stringify(equip(r)));
  assert.equal(n.units[2].points,75);
  assert.equal(getUnitUpgradeCost(n.units[2]),15);
  assert.equal(equip(n).units[2].points,75);
  assert.equal(setNecronEnhancement(n,'c','').units[2].points,60);
  assert.equal(r.units[2].unitUpgrades,undefined);
});
test('Murdermind supports all four Destroyer types while ordinary options remain available',()=>{
  const r=roster();
  r.units=[r.units[2],...MURDERMIND_BODYGUARDS.map((id,i)=>unit(findArmyUnitCandidates({faction:'Necrons'}).find(c=>c.id===id).name,'b'+i)),unit('Necron Warriors','w'),unit('Immortals','i'),unit('Lychguard','x')];
  assert.deepEqual(getEligibleBodyguards(r,'c').map(u=>u.id),['w','i']);
  assert.deepEqual(getEligibleBodyguards(equip(r),'c').map(u=>u.id),['b0','b1','b2','b3','w','i']);
  const wrongDetachment={...equip(r),detachments:['Annihilation Legion']};
  assert.deepEqual(getEligibleBodyguards(wrongDetachment,'c').map(u=>u.id),['w','i']);
});
for(const [bodyguard,lord] of [['Skorpekh Destroyers','Skorpekh Lord'],['Lokhust Heavy Destroyers','Lokhust Lord']]) {
  test(bodyguard+' can combine Lord and Murdermind Chronomancer in either order',()=>{
    for(const order of [['l','c'],['c','l']]) {
      let r=equip(roster(bodyguard,lord));
      // Older saves have the original one-character capacity.
      r.units[0].datasheet.bodyguard.maxAttachedLeaders=1;
      for(const id of order)r=attachLeaderToBodyguard(r,id,'b');
      assert.equal(r.units[0].attachedLeaderIds.length,2);
      assert.equal(r.units[1].attachedToBodyguardId,'b');
      assert.equal(r.units[2].attachedToBodyguardId,'b');
      assert.ok(!validateArmyRoster(r).issues.some(x=>/attachment|pairing|capacity/i.test(x)));
      const state={phase:'movement',armyRosters:{p1:r},units:r.units.map(u=>({id:u.id,ownerId:'p1',name:u.name,status:'deployed',metadata:{rosterUnitId:u.id}}))};
      assert.equal(getCombatFormationMembers(state,state.units[0]).length,3);
    }
  });
}
test('second Leader or second Support is rejected and removal cannot orphan a Destroyer attachment',()=>{
  let r=equip(roster());
  r=attachLeaderToBodyguard(r,'l','b');
  r.units.push(unit('Skorpekh Lord','l2'));
  assert.throws(()=>attachLeaderToBodyguard(r,'l2','b'),/not verified/);
  assert.match(renderCompactLeaderAttach(r.units[2],r),/value="b"/);
  const supportFirst=attachLeaderToBodyguard(equip(roster()),'c','b');
  supportFirst.units.push({...unit('Plasmancer','s2'),unitUpgrades:['Murdermind']});
  assert.throws(()=>attachLeaderToBodyguard(supportFirst,'s2','b'),/not verified/);
  r=attachLeaderToBodyguard(r,'c','b');
  const other={...unit('Plasmancer','c2'),unitUpgrades:['Murdermind']};
  r.units.push(other);
  assert.throws(()=>attachLeaderToBodyguard(r,'c2','b'),/not verified/);
  r.units.pop();
  assert.throws(()=>setNecronEnhancement(r,'c',''),/detach/i);
  assert.ok(validateNecronEnhancements({...r,detachments:[]}).some(x=>/Cursed Legion/.test(x)));
});
test('Murdermind requires Cursed Legion, a non-Epic Cryptek, and a unique army assignment',()=>{
  assert.throws(()=>equip({...roster(),detachments:[]}),/Cursed Legion/);
  assert.throws(()=>setNecronEnhancement(roster(),'l','Murdermind'),/Cryptek/);
  const r=equip(roster());
  r.units.push(unit('Technomancer','t'));
  assert.throws(()=>setNecronEnhancement(r,'t','Murdermind'),/once per army/);
  r.units.push(unit('Orikan The Diviner','o'));
  assert.throws(()=>setNecronEnhancement(r,'o','Murdermind'),/non-Epic/);
});
test('imported Murdermind keeps inclusive points and enables attachment',()=>{
  const r=importWarhammerAppRoster({faction:'Necrons',name:'Imported Necrons',createdAt:'2027-01-02T04:00:00Z',id:'import',text:'Necrons\nDetachment: Cursed Legion\nCHARACTERS\nChronomancer (75 Points)\n• Enhancement: Murdermind\nOTHER DATASHEETS\nSkorpekh Destroyers (85 Points)'}).roster;
  assert.ok(r);
  const c=r.units.find(u=>u.name==='Chronomancer');
  assert.equal(getUnitUpgradeCost(c),15);
  assert.equal(c.points,75);
  assert.equal(c.basePoints,60);
  assert.ok(getEligibleBodyguards(r,c.id).some(u=>u.name==='Skorpekh Destroyers'));
});
test('Murdermind adds movement and Destroyer Cult to its bearer without modifying the Bodyguard',()=>{
  const r=equip(roster());
  const state={phase:'movement',armyRosters:{p1:r},units:r.units.map(u=>({id:u.id,ownerId:'p1',name:u.name,status:'deployed',metadata:{rosterUnitId:u.id},modelCount:u.modelCount}))};
  assert.equal(getBattleUnitMovement(state,state.units[2]),8);
  assert.equal(getBattleUnitMovement(state,state.units[0]),8);
  assert.ok(getProbabilisticUnitProfile(state,state.units[2]).keywords.includes('Destroyer Cult'));
  state.armyRosters.p1=setNecronEnhancement(r,'c','');
  assert.equal(getBattleUnitMovement(state,state.units[2]),5);
  assert.ok(!getProbabilisticUnitProfile(state,state.units[2]).keywords.includes('Destroyer Cult'));
});

test('an imported Bodyguard, Leader and Support retain all three formation members',()=>{
  const {roster:r}=importWarhammerAppRoster({faction:'Necrons',name:'Combined',id:'combined',text:`Necrons
Detachment: Cursed Legion
Attached unit 1
Skorpekh Destroyers (85 Points)
• Attached as: Bodyguard
Skorpekh Lord (95 Points)
• Attached as: Leader
Chronomancer (75 Points)
• Attached as: Support
• Enhancement: Murdermind`});
  const b=r.units.find(u=>u.name==='Skorpekh Destroyers');
  assert.equal(b.attachedLeaderIds.length,2);
  assert.ok(r.units.filter(u=>u.id!==b.id).every(u=>u.attachedToBodyguardId===b.id));
  assert.ok(!validateArmyRoster(r).issues.some(x=>/attachment|pairing|capacity/i.test(x)));
});
