import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { getRulesDataRevisionForFaction, formatRulesDataRevision } from '../../src/data/rules-data-revisions.js';
import { ADEPTUS_CUSTODES_DETACHMENTS, ADEPTUS_CUSTODES_KATAH } from '../../src/data/adeptus-custodes-faction-rules.js';
import { getAdeptusCustodesWargearRuleSet } from '../../src/data/adeptus-custodes-wargear-rules.js';
import { validateWargearLoadout } from '../../src/rules/wargear-loadout-validation.js';
import { detachmentOptions } from '../../src/ui/army-builder-options.js';
import { createGameState } from '../../src/state/game-state.js';
import { applyArmyRosterToBattle } from '../../src/engine/army-roster-transitions.js';
import { getFightWeaponOptions } from '../../src/application/fight-workflow.js';

const exportText = `Adeptus Custodes\nGuardians of the Throne (3 Detachment Points)\nOnslaught (3,000 Points)\n\nCHARACTERS\n\nBlade Champion (175 Points)\n  • 1x Vaultswords\n\nBATTLELINE\n\nCustodian Guard Sodality (240 Points)\n  • 3x Custodian Guard\n     ◦ 3x Guardian Spear\n\nOTHER DATASHEETS\n\nTelemon Heavy Dreadnought (280 Points)\n  • 1x Dual Caestus Fists\n  • 1x Spiculus Bolt Launcher\n  • 2x Twin Neutronium Cascade Projectors`;

test('Adeptus Custodes catalog has full current and Legends profile coverage', () => {
  const candidates = findArmyUnitCandidates({ faction: 'Adeptus Custodes' });
  assert.equal(candidates.length, 36);
  assert.equal(candidates.filter(unit => unit.legends).length, 7);
  for (const unit of candidates) {
    assert.ok(unit.datasheet?.characteristics?.Toughness != null, unit.name);
    assert.ok(unit.datasheet?.weapons?.length, unit.name);
    assert.ok(unit.datasheet?.abilities?.length, unit.name);
    assert.ok(unit.pointsOptions?.length, unit.name);
    assert.match(unit.verificationStatus, /^source-reviewed/);
    assert.ok(unit.rulesDataRevisionId, unit.name);
  }
  const guard=candidates.find(unit=>unit.name==='Custodian Guard Sodality');
  assert.equal(guard.datasheet.characteristics.Toughness,7);
  assert.equal(guard.datasheet.characteristics.Wounds,5);
  assert.equal(guard.defaultPoints,230);
  const telemon=candidates.find(unit=>unit.name==='Telemon Heavy Dreadnought');
  assert.equal(telemon.datasheet.characteristics.Toughness,11);
  assert.equal(telemon.datasheet.characteristics.Wounds,14);
  assert.equal(telemon.defaultPoints,290);
  const ares=candidates.find(unit=>unit.name==='Ares Gunship');
  assert.equal(ares.datasheet.weapons.find(w=>w.name==='Arachnus Magna-blaze Cannon')?.ap,-3);
  assert.equal(ares.datasheet.weapons.find(w=>w.name==='Arachnus Heavy Blaze Cannon')?.damage,'D3+3');
  const orion=candidates.find(unit=>unit.name==='Orion Assault Dropship');
  assert.equal(orion.defaultPoints,690);
  assert.equal(orion.datasheet.weapons.find(w=>w.name==='Spiculus Heavy Bolt Launcher')?.attacks,8);
  const prosecutors=candidates.find(unit=>unit.name==='Prosecutor Squad');
  assert.ok(prosecutors.pointsOptions.some(option=>option.models===4&&option.points===45));
});

test('current Custodes rules track Codex, December points, six katahs and complete 13-detachment rules',()=>{
  const revision=getRulesDataRevisionForFaction('Adeptus Custodes');
  assert.equal(revision.factionRules.publicationType,'Codex');
  assert.equal(revision.points.revision,'2026-12-09');
  assert.match(formatRulesDataRevision(revision),/Codex: Adeptus Custodes/);
  assert.equal(ADEPTUS_CUSTODES_KATAH.length,6);
  assert.deepEqual(new Set(ADEPTUS_CUSTODES_KATAH.map(item=>item.name)),new Set(['Conservai','Calistus','Salvus','Dacatarai','Kaptaris','Rendax']));
  assert.equal(ADEPTUS_CUSTODES_DETACHMENTS.length,13);
  assert.equal(ADEPTUS_CUSTODES_DETACHMENTS.reduce((sum,item)=>sum+item.enhancements.length,0),29);
  assert.equal(ADEPTUS_CUSTODES_DETACHMENTS.reduce((sum,item)=>sum+item.stratagems.length,0),41);
  assert.equal(ADEPTUS_CUSTODES_DETACHMENTS.filter(item=>item.uniqueTag==='Shield Host').length,6);
  const guardians=ADEPTUS_CUSTODES_DETACHMENTS.find(item=>item.name==='Guardians of the Throne');
  assert.equal(guardians.detachmentPoints,3);
  assert.equal(guardians.forceDisposition,'Priority Assets and Purge the Foe');
  assert.equal(guardians.stratagems.length,6);
  const solar=ADEPTUS_CUSTODES_DETACHMENTS.find(item=>item.name==='Solar Watch');
  assert.equal(solar.uniqueShieldHost,true);
  assert.equal(solar.forceDisposition,'Reconnaissance');
  const html=detachmentOptions('Adeptus Custodes','Guardians of the Throne');
  assert.match(html,/Guardians of the Throne · Priority Assets and Purge the Foe · 3 DP/);
  assert.match(html,/Solar Watch · Reconnaissance · 1 DP · Unique Shield Host/);
});

test('Adeptus Custodes import resolves current selected combat profiles and revision stamp', () => {
  const result = importWarhammerAppRoster({ text: exportText, faction: 'Adeptus Custodes', name: 'Custodes test', pointsLimit: 3000, id: 'custodes' });
  assert.equal(result.roster.units.length, 3);
  assert.equal(result.roster.units[1].modelCount, 3);
  assert.equal(result.roster.units[0].points, 175);
  assert.equal(result.unrecognized.length,0);
  assert.equal(result.roster.rulesDataRevision?.faction,'Adeptus Custodes');
  assert.deepEqual(result.roster.detachments,['Guardians of the Throne']);
  for(const unit of result.roster.units) assert.equal(unit.unmatchedWargear?.length??0,0,unit.name);
  const blade=result.roster.units.find(unit=>unit.name==='Blade Champion');
  assert.deepEqual(new Set(blade.equippedWeapons.map(item=>item.name)),new Set(['Vaultswords – Behemor','Vaultswords – Hurricanis','Vaultswords – Victus']));
  const guard=result.roster.units.find(unit=>unit.name==='Custodian Guard Sodality');
  assert.equal(guard.loadoutValidation.status,'rules-reviewed-valid');
  assert.equal(guard.equippedWeapons.find(item=>item.name==='Guardian Spear (ranged)')?.quantity,3);
  const telemon=result.roster.units.find(unit=>unit.name==='Telemon Heavy Dreadnought');
  assert.equal(telemon.loadoutValidation.status,'rules-reviewed-valid');
  assert.equal(telemon.equippedWeapons.find(item=>item.name==='Twin Neutronium Cascade Projectors')?.quantity,2);
});

test('reviewed Custodes loadout rules and attachments are exposed to shared systems',()=>{
  assert.ok(getAdeptusCustodesWargearRuleSet('adeptus-custodes:shield-captain'));
  const candidates=findArmyUnitCandidates({faction:'Adeptus Custodes'});
  const trajann=candidates.find(unit=>unit.name==='Trajann Valoris');
  assert.ok(trajann.datasheet.leader.allowedBodyguardDatasheetIds.includes('adeptus-custodes:custodian-guard-sodality'));
  const allarusCaptain=candidates.find(unit=>unit.name==='Shield-Captain in Allarus Terminator Armour');
  assert.ok(allarusCaptain.datasheet.leader.allowedBodyguardDatasheetIds.includes('adeptus-custodes:aquilon-terminators-with-solarite-power-gauntlets'));
  const prosecutors=candidates.find(unit=>unit.name==='Prosecutor Squad');
  assert.equal(prosecutors.datasheet.bodyguard.maxAttachedLeaders,2);
});

test('multi-piece Custodes loadouts accept exact legal bundles and reject invented combinations',()=>{
  const candidates=findArmyUnitCandidates({faction:'Adeptus Custodes'});
  const make=(name,equippedWargear)=>{
    const catalog=candidates.find(unit=>unit.name===name);
    return {...catalog,id:`test-${name}`,modelCount:catalog.defaultModelCount,datasheetId:catalog.id,datasheet:catalog.datasheet,equippedWargear};
  };
  const telemonValid=validateWargearLoadout(make('Telemon Heavy Dreadnought',[
    {name:'Spiculus Bolt Launcher',quantity:1},{name:'Dual Caestus Fists',quantity:1},{name:'Twin Neutronium Cascade Projectors',quantity:2}
  ]));
  assert.equal(telemonValid.status,'rules-reviewed-valid');
  const telemonInvalid=validateWargearLoadout(make('Telemon Heavy Dreadnought',[
    {name:'Spiculus Bolt Launcher',quantity:1},{name:'Dual Caestus Fists',quantity:1},{name:'Arachnus Storm Cannon',quantity:1},{name:'Twin Neutronium Cascade Projectors',quantity:2}
  ]));
  assert.equal(telemonInvalid.status,'rules-invalid');

  const achillusValid=validateWargearLoadout(make('Contemptor-Achillus Dreadnought',[
    {name:'Dreadspear',quantity:1},{name:'Adrathic Combi-destructor',quantity:2}
  ]));
  assert.equal(achillusValid.status,'rules-reviewed-valid');
  const achillusInvalid=validateWargearLoadout(make('Contemptor-Achillus Dreadnought',[
    {name:'Dreadspear',quantity:1},{name:'Adrathic Combi-destructor',quantity:1},{name:'Lastrum Storm Bolter',quantity:1}
  ]));
  assert.equal(achillusInvalid.status,'rules-invalid');

  const captainValid=validateWargearLoadout(make('Shield-Captain',[
    {name:'Pyrithite Spear',quantity:1},{name:'Praesidium Shield',quantity:1}
  ]));
  assert.equal(captainValid.status,'rules-reviewed-valid');
  const captainInvalid=validateWargearLoadout(make('Shield-Captain',[
    {name:'Guardian Spear',quantity:1},{name:'Praesidium Shield',quantity:1}
  ]));
  assert.equal(captainInvalid.status,'rules-invalid');
});

test('imported Shield-Captain exposes only its equipped melee weapon in Fight', () => {
  for (const [selection, shield, expected] of [
    ['Guardian Spear', false, 'Guardian Spear'],
    ['Castellan Axe', false, 'Castellan Axe'],
    ['Pyrithite Spear', true, 'Pyrithite Spear'],
    ['Eternity-pattern Paragon Blade', true, 'Eternity-pattern Paragon Blade']
  ]) {
    const text = `Adeptus Custodes\nCHARACTERS\nShield-Captain (205 Points)\n  • 1x ${selection}${shield ? '\n  • 1x Praesidium Shield' : ''}`;
    const roster = importWarhammerAppRoster({ text, faction:'Adeptus Custodes', id:'custodes-fight', name:'Custodes fight' }).roster;
    assert.equal(roster.units[0].loadoutValidation.status, 'rules-reviewed-valid');
    const initial = createGameState({ phase:'setup', battle:{id:'fight-test',status:'setup',round:0}, players:[{id:'p1'},{id:'p2'}] });
    const state = applyArmyRosterToBattle(initial, { playerId:'p2', roster });
    const captain = state.units.find(unit => unit.ownerId === 'p2');
    assert.deepEqual(getFightWeaponOptions(state, { attackerId:captain.id }).map(weapon => weapon.name), [expected]);
  }
});

test('combined Shield-Captain spear and shield line resolves to its melee profile', () => {
  const text = 'Adeptus Custodes\nCHARACTERS\nShield-Captain (205 Points)\n  • 1x Pyrithite Spear and 1 Praesidium Shield';
  const { roster } = importWarhammerAppRoster({ text, faction:'Adeptus Custodes', id:'combined-captain', name:'Combined captain' });
  const selected = roster.units[0];
  assert.equal(selected.loadoutValidation.status, 'rules-reviewed-valid');
  assert.deepEqual(selected.equippedWargear.map(item => item.name), ['Pyrithite Spear', 'Praesidium Shield']);
  const initial = createGameState({ phase:'setup', battle:{id:'fight-test',status:'setup',round:0}, players:[{id:'p1'},{id:'p2'}] });
  const state = applyArmyRosterToBattle(initial, { playerId:'p2', roster });
  const captain = state.units.find(unit => unit.ownerId === 'p2');
  assert.deepEqual(getFightWeaponOptions(state, { attackerId:captain.id }).map(weapon => weapon.name), ['Pyrithite Spear']);
});
