import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCombatAttackReference, fightWeaponRecordingKey } from '../../src/ui/combat-attack-reference.js';

const state = {
  phase: 'shooting', turn: 1, activePlayer: 'p1', battle: { round: 2 }, history: [],
  players: [{ id: 'p1' }, { id: 'p2' }], armyRosters: {},
  units: [
    { id: 'attacker', ownerId: 'p1', name: 'Shooter', status: 'deployed' },
    { id: 'defender', ownerId: 'p2', name: 'Defender', status: 'deployed',
      startingStrength: 5, currentStrength: 3, wounds: 4,
      profile: { characteristics: { toughness: 4, save: 3, wounds: 2 } } }
  ]
};

test('formation attack reminders persist before weapon selection and active Rendax respects target keywords',async()=>{
 const {custodesReminderState}=await import('../helpers/custodes-reminder-state.js');
 const {recordCustodesKatahUse}=await import('../../src/engine/custodes-katah-transitions.js');
 const s=custodesReminderState({phase:'fight',activePlayer:'p1'});
 s.battle.firstPlayerId='p1';
 s.armyRosters.p1.detachment="Emperor's Chosen";
 s.armyRosters.p1.detachments=["Emperor's Chosen"];
 s.units.find(u=>u.id==='marine').keywords=[' Vehicle '];
 const used=recordCustodesKatahUse(s,{playerId:'p1',unitId:'allarus',katahName:'Rendax'});
 const before=JSON.stringify(used);
 const weapons=['axe','other'].map(id=>({id,name:id,sourceUnitId:'allarus',characteristics:{attacks:2,skill:2,strength:8,ap:-2,damage:2}}));
 const render=(state,targetId,selectedWeaponId)=>renderCombatAttackReference(state,{phase:'fight',attackerId:'allarus',targetId,weapons,selectedWeaponId,selectableWeapons:true});
 for(const selected of [null,'axe','other']){
  assert.match(render(used,'marine',selected),/Rendax active/);
  assert.equal((render(used,'marine',selected).match(/Magna Imperator/g)||[]).length,1);
 }
 assert.match(render(used,null,null),/Choose a target to check Monster\/Vehicle eligibility/);
 const unknown=JSON.parse(before);
 unknown.units.find(u=>u.id==='marine').keywords=[];
 assert.match(render(unknown,'marine','axe'),/Confirm target keywords\. Lethal Hits is not assumed/);
 assert.equal(JSON.stringify(used),before);
 const infantry=JSON.parse(before);
 infantry.units.find(u=>u.id==='marine').keywords=['Infantry'];
 assert.doesNotMatch(render(infantry,'marine','axe'),/Rendax active/);
 assert.match(render(infantry,'marine','axe'),/Rendax · not applicable/);
 assert.doesNotMatch(render({...used,turn:used.turn+1},'marine','axe'),/Rendax active/);
});

test('Shooting reference shows range and live defender values without inventing FNP', () => {
  const html = renderCombatAttackReference(state, {
    phase: 'shooting', attackerId: 'attacker', targetId: 'defender',
    weapons: [{ id: 'rifle', name: 'Rifle', characteristics: {
      range: 24, attacks: 3, skill: 3, strength: 4, ap: -1, damage: 1
    } }], selectedWeaponId: 'rifle'
  });
  assert.match(html, /<dt>Range<\/dt><dd>24″<\/dd>/);
  assert.match(html, /<dt>BS<\/dt><dd>3\+<\/dd>/);
  assert.match(html, /<dt>Save<\/dt><dd>3\+<\/dd>/);
  assert.match(html, /<dt>Remaining<\/dt><dd>4<\/dd>/);
  assert.match(html, /<dt>Models<\/dt><dd>3<\/dd>/);
  assert.match(html, /<dt>FNP<\/dt><dd>—<\/dd>/);
  assert.match(html, /combat-attack-reference__weapon is-selected/);
  assert.equal(renderCombatAttackReference(state, { phase: 'shooting', attackerId: 'attacker' }), '');
});

test('Fight reference uses WS and does not show a ranged distance', () => {
  const html = renderCombatAttackReference(state, {
    phase: 'fight', attackerId: 'attacker', targetId: 'defender',
    weapons: [{ id: 'blade', name: 'Blade', characteristics: {
      attacks: 4, skill: 2, strength: 5, ap: -2, damage: 2
    } }], selectedWeaponId: 'blade'
  });
  assert.match(html, /<dt>WS<\/dt><dd>2\+<\/dd>/);
  assert.doesNotMatch(html, /<dt>Range<\/dt>/);
});


test('Shooting reference aligns selected weapon with target and retains all other profiles', () => {
  const weapons = ['First', 'Second', 'Third'].map(name => ({id:name, name, characteristics:{range:24,attacks:1}}));
  for (const selectedWeaponId of ['Second','Third']) {
    const html = renderCombatAttackReference(state, {phase:'shooting', attackerId:'attacker', targetId:'defender', weapons, selectedWeaponId});
    const cards = [...html.matchAll(/combat-attack-reference__weapon(?: is-selected)?">\s*<strong>([^<]+)<\/strong>/g)].map(match=>match[1]);
    assert.deepEqual(cards, [selectedWeaponId+' · Selected', ...weapons.filter(w=>w.id!==selectedWeaponId).map(w=>w.name)]);
    assert.match(html, /Target · Defender/);
  }
  assert.deepEqual(weapons.map(w=>w.id), ['First','Second','Third']);
  for(const selectedWeaponId of ['Second','Third']){
    const fight=renderCombatAttackReference(state,{phase:'fight',attackerId:'attacker',targetId:'defender',weapons,selectedWeaponId,selectableWeapons:true});
    assert.match(fight,/combat-attack-reference__columns--fight/);
    assert.match(fight,/class="fight-reference__target-heading">Target · Defender/);
    assert.match(fight,/class="fight-reference__target">[\s\S]*combat-attack-reference__member/);
    const choices=[...fight.matchAll(/data-fight-weapon-choice="([^"]+)" aria-pressed="(true|false)"/g)].map(m=>[m[1],m[2]]);
    assert.deepEqual(choices,[[selectedWeaponId,'true'],...weapons.filter(w=>w.id!==selectedWeaponId).map(w=>[w.id,'false'])]);
  }
});

test('selectable Shooting reference works before targeting, with one stable card per weapon',()=>{
 const weapons=['First','Second'].map(id=>({id,name:id,characteristics:{range:24,attacks:2}}));
 const html=renderCombatAttackReference(state,{phase:'shooting',attackerId:'attacker',weapons,selectedWeaponId:'Second',selectableWeapons:true});
 assert.match(html,/Target · Choose a unit/);
 assert.equal((html.match(/data-shoot-weapon-choice=/g)??[]).length,2);
 assert.match(html,/data-shoot-weapon-choice="Second" aria-pressed="true"/);
 assert.ok(html.indexOf('data-shoot-weapon-choice="First"')<html.indexOf('data-shoot-weapon-choice="Second"'));
 assert.match(html,/combat-attack-reference__stat-value">24″/);
});


test('grouped weapon cards never combine distinct attached sources or Firing Deck',async()=>{
 const {groupWeaponCards}=await import('../../src/ui/weapon-mode-card-groups.js');
 const mode=(source,id)=>({id,name:'Plasma Cannon - Standard',profileName:'Plasma Cannon - Standard',sourceUnitId:source,type:'ranged',modeGroupKey:'plasma cannon',modeGroupProfile:'plasma cannon - standard',activeQuantity:2,weaponModeQuantity:2});
 const weapons=[mode('a','a1'),mode('b','b1'),{...mode('a','deck'),firingDeck:true},{id:'unknown',name:'Plasma Cannon - Standard'}];
 const groups=groupWeaponCards(weapons,'b1');
 assert.equal(groups.length,4);
 assert.equal(groups[0].selected,null);assert.equal(groups[1].selected.id,'b1');
 assert.equal(groups[2].kind,'weapon');assert.equal(groups[3].kind,'weapon');
 assert.equal(weapons[0].id,'a1');
});

test('attack reference displays Magna Imperator for the selected eligible attack, never for Sisters',async()=>{
  const {custodesReminderState}=await import('../helpers/custodes-reminder-state.js');
  for(const phase of ['shooting','fight']){
    const state=custodesReminderState({phase,activePlayer:'p1'});
    state.armyRosters.p1.detachment="Emperor's Chosen";
    state.armyRosters.p1.detachments=["Emperor's Chosen"];
    const weapons=[{id:'w',name:'Weapon',characteristics:{attacks:1,skill:2,strength:5,ap:-1,damage:1}}];
    const render=id=>renderCombatAttackReference(state,{phase,attackerId:id,targetId:'marine',weapons,selectedWeaponId:'w',selectableWeapons:true});
    const before=JSON.stringify(state);
    const html=render('galatus');
    assert.match(html,/Magna Imperator/);
    assert.equal((html.match(/Magna Imperator/g)||[]).length,1);
    assert.match(html,/shared across weapons/);
    const infantry=render('sentinel');
    assert.match(infantry,/Magna Imperator/);
    assert.match(infantry,/Captain-General/);
    assert.doesNotMatch(infantry,/Re-roll limit|Never re-roll a die twice/);
    assert.doesNotMatch(render('prosecutors'),/Magna Imperator/);
    assert.equal(JSON.stringify(state),before);
  }
});

test('restored three-detachment roster shows Magna in both phases even with a typographic apostrophe',async()=>{
 const {custodesReminderState}=await import('../helpers/custodes-reminder-state.js');
 for(const phase of ['shooting','fight']){
  for(const spelling of ["Emperor's Chosen","Emperor’s Chosen"]){
   const initial=custodesReminderState({phase,activePlayer:'p1'});
   initial.armyRosters.p1.detachment='Lions of the Emperor';
   initial.armyRosters.p1.detachments=['Lions of the Emperor','Might of the Moritoi',spelling];
   const state=JSON.parse(JSON.stringify(initial));
   const weapons=['a','b'].map(id=>({id,name:id,sourceUnitId:'galatus',characteristics:{attacks:2,skill:2,strength:5,ap:0,damage:1}}));
   for(const selectedWeaponId of ['a','b']){
    const html=renderCombatAttackReference(state,{phase,attackerId:'galatus',targetId:'marine',weapons,selectedWeaponId,selectableWeapons:true});
    assert.equal((html.match(/Magna Imperator/g)||[]).length,1);
    assert.match(html,/shared across weapons/);
   }
  }
 }
});

test('recorded Rendax shows a conditional melee benefit only in the current phase, not against known Infantry',async()=>{
 const {custodesReminderState}=await import('../helpers/custodes-reminder-state.js');
 const {recordCustodesKatahUse}=await import('../../src/engine/custodes-katah-transitions.js');
 const s=custodesReminderState({phase:'fight',activePlayer:'p1'});
 s.battle.firstPlayerId='p1';
 s.units.find(u=>u.id==='marine').keywords=['Infantry'];
 s.units.push({id:'tank',name:'Tank',ownerId:'p2',status:'deployed',keywords:['Vehicle'],position:{x:21,y:20},wounds:10,profile:{characteristics:{toughness:10,save:3}}});
 const weapons=[{id:'axe',name:'Axe',sourceUnitId:'allarus',characteristics:{attacks:4,skill:2,strength:10,ap:-2,damage:3}}];
 const render=(state,targetId)=>renderCombatAttackReference(state,{phase:'fight',attackerId:'allarus',targetId,weapons,selectedWeaponId:'axe',selectableWeapons:true});
 assert.doesNotMatch(render(s,'tank'),/Rendax active/);
 const used=recordCustodesKatahUse(s,{playerId:'p1',unitId:'allarus',katahName:'Rendax'});
 const restored=JSON.parse(JSON.stringify(used));
 assert.match(render(restored,'tank'),/Rendax active/);
 assert.doesNotMatch(render(restored,'marine'),/Rendax active/);
 assert.doesNotMatch(render({...restored,turn:restored.turn+1},'tank'),/Rendax active/);
});

test('Fight and Shooting indicators retain quantity-profile identity without marking unrelated profiles',()=>{
 const active={...state,phase:'fight'};
 const weapons=[
  {id:'a:mode-qty:2',name:'Blade - strike',sourceUnitId:'attacker',type:'melee',modeGroupKey:'blade',modeGroupProfile:'strike',activeQuantity:2,weaponModeQuantity:2,characteristics:{attacks:4}},
  {id:'b:mode-qty:2',name:'Blade - sweep',sourceUnitId:'attacker',type:'melee',modeGroupKey:'blade',modeGroupProfile:'sweep',activeQuantity:2,weaponModeQuantity:2,characteristics:{attacks:6}},
  {id:'c',name:'Claws',sourceUnitId:'attacker',type:'melee',characteristics:{attacks:2}}
 ];
 const recordedWeaponIds=new Set([fightWeaponRecordingKey('a:mode-qty:1')]);
 const opts={attackerId:'attacker',targetId:'defender',weapons,selectedWeaponId:'b:mode-qty:2',selectableWeapons:true,recordedWeaponIds};
 const fight=renderCombatAttackReference(active,{phase:'fight',...opts});
 assert.match(fight,/data-fight-weapon-choice="a:mode-qty:2" aria-pressed="false" class="is-recorded"/);
 assert.doesNotMatch(fight,/data-fight-weapon-choice="b:mode-qty:2" aria-pressed="true" class="is-recorded"/);
 assert.doesNotMatch(fight,/data-fight-weapon-choice="c" aria-pressed="false" class="is-recorded"/);
 const shoot=renderCombatAttackReference(state,{phase:'shooting',...opts});
 assert.match(shoot,/data-shoot-weapon-choice="a:mode-qty:2" aria-pressed="false" class="is-recorded"/);
 assert.doesNotMatch(shoot,/data-shoot-weapon-choice="b:mode-qty:2" aria-pressed="true" class="is-recorded"/);
 assert.doesNotMatch(shoot,/data-shoot-weapon-choice="c" aria-pressed="false" class="is-recorded"/);
 assert.match(shoot,/✓ Recorded/);
});

test('global weapon labels are next to stats without explanatory paragraphs, in either phase and for either army',()=>{
 const warblade={id:'blade',name:'Warblade',type:'melee',abilities:'Cleave 1, Sustained Hits 1 vs non-Monster/Vehicle',characteristics:{attacks:8,skill:2,strength:10,ap:-2,damage:3,cleave:1,conditionalAbilities:[{label:'Sustained Hits 1 vs non-Monster/Vehicle'}]}};
 const gun={id:'gun',name:'Gun',type:'ranged',abilities:'Blast 2, Torrent, Twin-linked, Anti-Monster 4+',characteristics:{range:24,attacks:4,strength:8,ap:-2,damage:2,blast:2,torrent:true,twinLinked:true,anti:[{keyword:'monster',threshold:4}]}};
 for(const [phase,w] of [['fight',warblade],['shooting',gun]])for(const [a,t] of [['attacker','defender'],['defender','attacker']])for(const selectableWeapons of [true,false]){
  const opts={phase,attackerId:a,targetId:t,weapons:[w],selectedWeaponId:w.id,selectableWeapons};
  const before=JSON.stringify({state,w});
  const html=renderCombatAttackReference({...state,phase},opts);
  assert.equal((html.match(/class="weapon-ability-labels"/g)??[]).length,1);
  assert.ok(html.indexOf('weapon-ability-labels')>html.indexOf(selectableWeapons?'combat-attack-reference__stat-value':'<dt>A</dt>'));
  assert.match(html,phase==='fight'?/Cleave 1 · Sustained Hits 1 vs non-Monster\/Vehicle/:/Blast 2 · Torrent · Twin-linked · Anti-Monster 4\+/);
  assert.doesNotMatch(html,/All attacks from each weapon must target|Critical Hits generate|Re-roll Wound rolls/);
  assert.equal(JSON.stringify({state,w}),before);
 }
 const split=renderCombatAttackReference({...state,phase:'fight'},{phase:'fight',attackerId:'attacker',targetId:'defender',weapons:[{...warblade,cleaveSingleTarget:false}],selectedWeaponId:'blade',selectableWeapons:true});
 assert.match(split,/Cleave 1 \(split: off\)/);
});
test('alternate profile preview shows its own labels only',()=>{
 const base={sourceUnitId:'attacker',type:'ranged',modeGroupKey:'plasma',activeQuantity:1,weaponModeQuantity:1,characteristics:{range:24,attacks:2}};
 const weapons=[{...base,id:'standard',name:'Plasma (standard)',modeGroupProfile:'standard',abilities:'Rapid Fire 1'},{...base,id:'charged',name:'Plasma (supercharge)',modeGroupProfile:'supercharge',abilities:'Hazardous, Devastating Wounds'}];
 const render=selectedWeaponId=>renderCombatAttackReference(state,{phase:'shooting',attackerId:'attacker',targetId:'defender',weapons,selectedWeaponId,selectableWeapons:true});
 assert.match(render('standard'),/Rapid Fire 1/);assert.doesNotMatch(render('standard'),/Hazardous/);
 assert.match(render('charged'),/Hazardous · Devastating Wounds/);assert.doesNotMatch(render('charged'),/Rapid Fire 1/);
});

test('Fight and Shooting target reference displays Telemon Augury FNP 5+ from combat profile, without changing game state',async()=>{
  const {ARMY_UNIT_CATALOG}=await import('../../src/data/army-unit-catalog.js');
  const telemon=ARMY_UNIT_CATALOG.find(item=>item.id==='adeptus-custodes:telemon-heavy-dreadnought');
  assert.ok(telemon?.datasheet);
  const referenceState=structuredClone(state);
  referenceState.phase='fight';
  referenceState.battle.status='active';
  referenceState.armyRosters.p2={
    faction:'Adeptus Custodes',detachments:['Might of the Moritoi'],
    units:[{id:'telemon-roster',name:telemon.name,datasheetId:telemon.id,
      datasheet:telemon.datasheet,modelCount:1,
      unitUpgrades:[{name:'Augury Uplink'}]}]
  };
  referenceState.units[1]={id:'defender',ownerId:'p2',name:'Telemon Heavy Dreadnought',
    status:'deployed',metadata:{rosterUnitId:'telemon-roster',modelCount:1},
    startingStrength:1,currentStrength:1,startingWounds:14,wounds:14};
  const weapon=[{id:'blade',name:'Blade',type:'melee',characteristics:{
    attacks:3,skill:3,strength:10,ap:-2,damage:3
  }}];
  const reference=phase=>renderCombatAttackReference({...referenceState,phase},{
    phase,attackerId:'attacker',targetId:'defender',weapons:weapon,
    selectedWeaponId:'blade',selectableWeapons:true});
  const before=JSON.stringify(referenceState);
  for(const phase of ['shooting','fight']){
    assert.match(reference(phase),/<dt>FNP<\/dt><dd>5\+<\/dd>/);
  }
  assert.equal(JSON.stringify(referenceState),before,'read-only FNP display cannot mutate battle');
  referenceState.armyRosters.p2.units[0].unitUpgrades=[];
  assert.match(reference('fight'),/<dt>FNP<\/dt><dd>—<\/dd>/,
    'FNP must not be inferred from an unequipped upgrade');
  referenceState.armyRosters.p2.units[0].unitUpgrades=[{name:'Augury Uplink'}];
  referenceState.units[1].characteristics={damagePrevention:4};
  assert.match(reference('fight'),/<dt>FNP<\/dt><dd>4\+<\/dd>/,
    'a stronger confirmed 4+ FNP takes priority over Augury 5+');
});
