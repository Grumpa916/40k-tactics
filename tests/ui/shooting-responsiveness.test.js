import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindShootingFullAttack, shootingAdvisory, shootingTargetComparisonCards } from '../../src/ui/shooting-advisor-view.js';

const read = file => readFileSync(new URL('../../src/ui/'+file,import.meta.url),'utf8');

test('Shooting coordinator stays below 50 KiB and delegates classic markup and display helpers',()=>{
  const screen=read('shooting-screen.js');
  assert.ok(Buffer.byteLength(screen,'utf8')<=50*1024);
  assert.match(screen,/renderClassicShooting\(/);
  assert.match(screen,/from '\.\/shooting-display-helpers\.js'/);
  assert.equal((screen.match(/getShootingTargetReview\(state,/g)??[]).length,1);
  assert.doesNotMatch(screen,/getShootingTargetOptions\(state,/);
  assert.match(screen,/deferFullAttack:true/);
  assert.match(screen,/bindShootingFullAttack\(container,forecastState/);
});

test('live selected-target advice presents basic numbers before optional Full Attack calculation',()=>{
  const weapon={id:'gun',name:'Gun',type:'ranged'};
  const comparison={comparisons:[{targetUnitId:'enemy',expectedDamage:4.5,expectedDamageThreshold:5,
    probabilityAtLeastExpectedDamage:0.4,destructionProbability:0.2,impactClassification:'unknown',
    rangeStatus:'unknown',assumptions:[]}]};
  const state={units:[{id:'own',ownerId:'p1'},{id:'enemy',ownerId:'p2'}]};
  const html=shootingAdvisory('own','gun','enemy',state,[weapon],'p1',{comparison,deferFullAttack:true});
  assert.match(html,/4\.5/);
  assert.match(html,/data-shoot-full-attack-request/);
  assert.doesNotMatch(html,/data-model-aware-full-attack|data-full-attack>/);
});

test('Full Attack calculation runs only on request, with current selection, and does not mutate battle state',()=>{
  const weapon={id:'gun',name:'Gun',type:'ranged'};
  const state={phase:'shooting',history:[],units:[]};
  const item={targetUnitId:'enemy',targetDistance:7};
  let click, calls=0;
  const request={disabled:false,addEventListener:(name,fn)=>{assert.equal(name,'click');click=fn;}};
  const details={open:false};
  const host={innerHTML:'',querySelector:selector=>selector==='details'?details:null};
  const container={querySelector:selector=>selector==='[data-shoot-full-attack-request]'?request:selector==='[data-shoot-full-attack-host]'?host:null};
  const before=JSON.stringify(state);
  bindShootingFullAttack(container,state,{attackerId:'own',targetId:'enemy',weapon,comparison:{comparisons:[item]},
    render:(s,options,view)=>{calls++;assert.equal(view.compact,true);assert.equal(s,state);assert.equal(options.weapon,weapon);assert.equal(options.targetId,'enemy');assert.equal(options.shooting,item);assert.equal(options.mapDistance,7);return '<details>Combined forecast</details>';}});
  assert.equal(calls,0);
  click();
  assert.equal(calls,1);
  assert.match(host.innerHTML,/Combined forecast/);
  assert.equal(details.open,false,'details remain closed after calculation');
  assert.equal(JSON.stringify(state),before);
});

import { renderClassicShooting } from '../../src/ui/shooting-classic-view.js';

test('classic action-only selection disables Shoot and preserves the mission action',()=>{
 const unit={unitId:'action-only',name:'Action unit'};
 const html=renderClassicShooting({state:{units:[]},model:{round:1,turn:1,candidates:[],activations:[],attacks:[]},phaseNotice:'',attackError:'',actionOnly:[unit],pendingUnitId:unit.unitId,choiceUnitId:unit.unitId,choiceUnit:unit,shootChosen:false,actionPickerOpen:false,hasMissionAction:true,alternateDisabled:'',canChangeChoice:true,choiceLockedNotice:'',unavailableNotice:'',weapons:[],targets:[],precisionOptions:[],actualDamage:'0'});
 assert.match(html,/data-choice-shoot aria-pressed="false" disabled/);
 assert.match(html,/data-choice-action-toggle/);
});

test('P0-2C3 shows Blast-adjusted attacks and an explicit reason for missing damage estimates',()=>{
 const state={phase:'shooting',units:[{id:'fex',ownerId:'p2',name:'Carnifexes 2'},
   {id:'pros',ownerId:'p1',name:'Prosecutor Squad'}]};
 const weapon={id:'stranglethorn',name:'Stranglethorn cannon',type:'ranged',
   characteristics:{attacks:4,skill:3,strength:8,ap:-2,damage:2,blast:2}};
 const item={targetUnitId:'pros',targetName:'Prosecutor Squad',rank:1,
   recommendation:'Test target',expectedDamage:null,destructionProbability:null,
   allocationReason:'Confirmed remaining wounds and model counts are required.',
   damageDistribution:{contextualAbilities:{blastBonus:2}},assumptions:[],rangeStatus:'within',
   impactClassification:'unknown'};
 const before=JSON.stringify(state);
 const cards=shootingTargetComparisonCards('fex','stranglethorn','pros',state,[weapon],'p2',
   {comparisons:[item]});
 assert.match(cards,/Forecast unavailable: Confirmed remaining wounds and model counts are required/);
 const details=shootingAdvisory('fex','stranglethorn','pros',state,[weapon],'p2',
   {comparison:{comparisons:[item]},deferFullAttack:true});
 assert.match(details,/Blast attack pool: 4 base \+ 2 = 6 attacks/);
 assert.match(details,/Model-aware forecast unavailable: Confirmed remaining wounds and model counts are required/);
 assert.equal(JSON.stringify(state),before);
});

test('P0-2C3 escapes diagnostic messages in target comparison cards',()=>{
 const state={units:[{id:'fex',name:'Carnifex',ownerId:'p2'},{id:'pros',name:'Prosecutor Squad',ownerId:'p1'}]};
 const w={id:'gun',name:'Gun',type:'ranged',characteristics:{attacks:4}};
 const item={targetUnitId:'pros',targetName:'Prosecutor Squad',rank:1,expectedDamage:null,
   allocationReason:'<script>alert(1)</script>',recommendation:'Unavailable'};
 const html=shootingTargetComparisonCards('fex','gun','pros',state,[w],'p2',{comparisons:[item]});
 assert.match(html,/&lt;script&gt;/);
 assert.doesNotMatch(html,/<script>/);
});
