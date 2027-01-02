import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { recordDreadfulFoe } from '../../src/engine/custodes-dreadful-foe-transitions.js';
import { getDreadfulFoe } from '../../src/rules/custodes-three-detachment-context.js';
import { getProbabilisticUnitProfile } from '../../src/rules/saved-roster-combat-profile.js';
import { getContextualWeaponProfile } from '../../src/rules/contextual-weapon-abilities.js';
import { buildAttackProfile } from '../../src/rules/combat-profile.js';
import { getThreeCustodesStratagemOpportunities as opportunities } from '../../src/rules/three-custodes-stratagem-opportunities.js';
import { recordCustodesDetachmentStratagemUse } from '../../src/engine/custodes-detachment-stratagem-transitions.js';
import { isFallBackActionRestricted } from '../../src/rules/fall-back-permissions.js';
import { heroicInterventionOffer, recordHeroicIntervention } from '../../src/rules/fight-maneuvers.js';
import { renderDreadfulFoeControls } from '../../src/ui/custodes-dreadful-foe-controls.js';

function state(detachment,phase,activePlayer='p1') {
  const s=custodesReminderState({phase,activePlayer});
  s.armyRosters.p1.detachment=detachment;
  s.armyRosters.p1.detachments=[detachment];
  return s;
}
const unit=(s,id)=>s.units.find(u=>u.id===id);
const profile=(s,id)=>getProbabilisticUnitProfile(s,unit(s,id));
const ranged={id:'bolt',name:'Bolt',type:'ranged',characteristics:{range:24,attacks:3,skill:3,strength:8,ap:-2,damage:2}};
function context(s,a,t,w=ranged){
 const args={attacker:profile(s,a),target:profile(s,t),weapon:w};
 return getContextualWeaponProfile({...args,profile:buildAttackProfile(args)});
}
test('Assemblage records only an enemy in own Command and applies only to Character attacks until next turn cycle',()=>{
 const s=state('Auric Champions','command');
 assert.match(renderDreadfulFoeControls(s,'p1'),/marine/);
 assert.throws(()=>recordDreadfulFoe(s,{playerId:'p2',targetId:'sentinel'}));
 const n=recordDreadfulFoe(s,{playerId:'p1',targetId:'marine'});
 assert.equal(getDreadfulFoe(n,'p1').id,'marine');
 assert.throws(()=>recordDreadfulFoe(n,{playerId:'p1',targetId:'marine'}));
 n.phase='shooting';
 assert.ok(context(n,'trajann','marine').appliedRules.some(x=>x.includes('Assemblage of Might')));
 assert.ok(!context(n,'sentinel','marine').appliedRules.some(x=>x.includes('Assemblage of Might')));
 n.turn+=2;
 assert.equal(getDreadfulFoe(n,'p1'),null);
 assert.ok(!context(n,'trajann','marine').appliedRules.some(x=>x.includes('Assemblage of Might')));
});
test('Gilded Guardians only affects ranged attacks of higher strength near objectives',()=>{
 const s=state('Aquilan Shield','shooting','p2');
 s.objectives=[{id:'center',position:{x:20,y:20}}];
 assert.ok(context(s,'marine','sentinel').appliedRules.some(x=>x.includes('Gilded Guardians')));
 assert.ok(!context(s,'marine','sentinel',{...ranged,characteristics:{...ranged.characteristics,strength:6}}).appliedRules.some(x=>x.includes('Gilded Guardians')));
 assert.ok(!context(s,'marine','telemon').appliedRules.some(x=>x.includes('Gilded Guardians')));
 unit(s,'sentinel').position={x:50,y:20};
 assert.ok(!context(s,'marine','sentinel').appliedRules.some(x=>x.includes('Gilded Guardians')));
});
test('Manoeuvre and Fire spends CP and preserves shooting and charge permission later in the turn',()=>{
 const s=state('Aquilan Shield','movement');
 s.history.push({type:'unit.fell_back',payload:{unitId:'sentinel',round:1,turn:1,phase:'movement'}});
 assert.ok(isFallBackActionRestricted(s,'sentinel'));
 const n=recordCustodesDetachmentStratagemUse(s,{playerId:'p1',unitId:'sentinel',stratagemId:'manoeuvre-and-fire',timingConfirmed:true,unitLimitConfirmed:true});
 assert.equal(n.commandPoints.p1,2);
 n.phase='charge';
 assert.equal(isFallBackActionRestricted(n,'sentinel'),false);
 n.turn++;
 assert.equal(isFallBackActionRestricted(n,'sentinel'),false);
});
test('Honoured Companions offers Avenge only below strength and enforces CP and phase limits',()=>{
 const s=state('Honoured Companions','fight');
 const roster=s.armyRosters.p1.units.find(u=>u.id==='r-sentinel');
 roster.modelCount=3;
 unit(s,'sentinel').startingStrength=3;
 unit(s,'sentinel').currentStrength=2;
 const opts=opportunities(s,{playerId:'p1',unitId:'sentinel',stratagemId:'avenge-the-fallen'});
 assert.ok(opts[0]?.available);
 const n=recordCustodesDetachmentStratagemUse(s,{playerId:'p1',unitId:'sentinel',stratagemId:'avenge-the-fallen',timingConfirmed:true,unitLimitConfirmed:true});
 assert.equal(n.commandPoints.p1,2);
 const melee={...ranged,type:'melee'};
 assert.ok(context(n,'sentinel','marine',melee).appliedRules.some(x=>x.includes('Avenge the Fallen')));
 assert.ok(!opportunities(n,{playerId:'p1',unitId:'sentinel',stratagemId:'avenge-the-fallen'})[0].available);
 s.commandPoints.p1=0;
 assert.match(opportunities(s,{playerId:'p1',unitId:'sentinel',stratagemId:'avenge-the-fallen'})[0].blockedReason,/CP/);
});
test('Swift as the Eagle works without Guardians and requires an unengaged Sentinel and enemy move',()=>{
 const s=state('Honoured Companions','movement','p2');
 assert.equal(opportunities(s,{playerId:'p1',unitId:'sentinel',stratagemId:'swift-as-the-eagle'})[0].available,false);
 s.history.push({type:'unit.normal_move_resolved',payload:{unitId:'marine',round:1,turn:1}});
 assert.equal(opportunities(s,{playerId:'p1',unitId:'sentinel',stratagemId:'swift-as-the-eagle'})[0].available,true);
});
test('Celeritous Sentries can pay zero CP for Leap and still records the use',()=>{
 const s=state('Honoured Companions','charge','p2');
 s.armyRosters.p1.units.find(u=>u.id==='r-sentinel').unitUpgrades=['Celeritous Sentries'];
 s.commandPoints.p1=0;
 const offer=heroicInterventionOffer(s,{endConfirmed:true});
 assert.ok(offer?.units.some(u=>u.id==='sentinel'&&u.leapCost===0));
 const n=recordHeroicIntervention(s,{triggerKey:offer.triggerKey,unitId:'sentinel',mode:'leap-to-defend',eligibleConfirmed:true,endConfirmed:true,modeConfirmedBeforeRoll:true,tabletopConfirmedResult:true,succeeded:false,targetIds:[]});
 assert.equal(n.commandPoints.p1,0);
 assert.ok(n.history.some(e=>e.type==='fight.heroic_intervention_recorded'&&e.payload.celeritousSentries));
});
test('Gilded Champion records the attached Character and named ability only once per battle',()=>{
 const s=state('Auric Champions','fight');
 const opts=opportunities(s,{playerId:'p1',unitId:'wardens',stratagemId:'gilded-champion'});
 assert.ok(opts.some(o=>o.unitId==='trajann'&&o.available));
 const payload={playerId:'p1',unitId:'trajann',stratagemId:'gilded-champion',timingConfirmed:true,unitLimitConfirmed:true};
 assert.throws(()=>recordCustodesDetachmentStratagemUse(s,payload),/ability/);
 const n=recordCustodesDetachmentStratagemUse(s,{...payload,abilityName:'Moment Shackle'});
 assert.equal(n.commandPoints.p1,2);
 n.turn++;
 assert.ok(!opportunities(n,{playerId:'p1',unitId:'wardens',stratagemId:'gilded-champion'})[0].available);
});
test('Tip of the Talon applies only within the estimated range and expires at phase end',()=>{
 const s=state('Aquilan Shield','shooting');
 const n=recordCustodesDetachmentStratagemUse(s,{playerId:'p1',unitId:'sentinel',stratagemId:'tip-of-the-talon',timingConfirmed:true,unitLimitConfirmed:true});
 assert.ok(context(n,'sentinel','marine').appliedRules.some(x=>x.includes('Tip of the Talon')));
 unit(n,'marine').position={x:40,y:20};
 assert.ok(!context(n,'sentinel','marine').appliedRules.some(x=>x.includes('Tip of the Talon')));
 n.phase='charge';unit(n,'marine').position={x:22,y:20};
 assert.ok(!context(n,'sentinel','marine').appliedRules.some(x=>x.includes('Tip of the Talon')));
});
test('Not a Shell Wasted is formation-wide and consumes no CP',()=>{
 const s=state('Aquilan Shield','shooting');
 s.armyRosters.p1.units.find(u=>u.id==='r-trajann').unitUpgrades=['Not a Shell Wasted'];
 assert.ok(context(s,'wardens','marine').appliedRules.some(x=>x.includes('Not a Shell Wasted')));
 assert.ok(!context(s,'sentinel','marine').appliedRules.some(x=>x.includes('Not a Shell Wasted')));
 assert.equal(s.commandPoints.p1,3);
});
