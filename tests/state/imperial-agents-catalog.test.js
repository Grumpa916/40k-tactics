import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { getRulesDataRevisionForFaction } from '../../src/data/rules-data-revisions.js';
import { IMPERIAL_AGENTS_DETACHMENTS } from '../../src/data/imperial-agents-faction-rules.js';
import { getImperialAgentsWargearRuleSet } from '../../src/data/imperial-agents-wargear-rules.js';
import { auditCatalogCombatProfiles } from '../../src/rules/catalog-combat-audit.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { validateArmyRoster } from '../../src/rules/army-roster-validation.js';
import { detachmentOptions } from '../../src/ui/army-builder-options.js';
import { createGameState } from '../../src/state/game-state.js';
import { applyArmyRosterToBattle } from '../../src/engine/army-roster-transitions.js';
import { getFightWeaponOptions } from '../../src/application/fight-workflow.js';
import { renderArmyBuilder } from '../../src/ui/army-builder-view.js';

const current = () => findArmyUnitCandidates({ faction: 'Imperial Agents' }).filter(unit => !unit.legends);
const legends = () => findArmyUnitCandidates({ faction: 'Imperial Agents' }).filter(unit => unit.legends);

test('Imperial Agents catalog loads every current datasheet and keeps Legends name-only', () => {
  const units = current();
  assert.equal(units.length, 29);
  assert.equal(legends().length, 18);
  for (const unit of units) {
    assert.equal(unit.faction, 'Imperial Agents');
    assert.ok(unit.datasheet?.characteristics?.Toughness != null, unit.name);
    assert.ok(unit.datasheet?.weapons?.length, unit.name);
    assert.ok(unit.datasheet?.abilities?.length, unit.name);
    assert.ok(unit.pointsOptions?.length, unit.name);
    assert.equal(unit.verificationStatus, 'source-reviewed', unit.name);
    assert.equal(unit.officialRulesCrossCheck, 'pending', unit.name);
    assert.ok(unit.rulesDataRevisionId, unit.name);
  }
  for (const unit of legends()) {
    assert.equal(unit.verificationStatus, 'legends-name-only-unverified', unit.name);
    assert.equal(unit.datasheet, undefined, unit.name);
    assert.equal(unit.legends, true);
  }
  const draxus = units.find(unit => unit.name === 'Inquisitor Draxus');
  assert.equal(draxus.defaultPoints, 75);
  assert.equal(draxus.datasheet.characteristics.Toughness, 3);
  assert.equal(draxus.datasheet.characteristics.Wounds, 4);
  const breachers = units.find(unit => unit.name === 'Imperial Navy Breachers');
  assert.equal(breachers.defaultPoints, 90);
  assert.equal(breachers.defaultModelCount, 10);
  assert.ok(breachers.datasheet.keywords.includes('Battleline'));
  const killTeam = units.find(unit => unit.name === 'Deathwatch Kill Team');
  assert.equal(killTeam.defaultPoints, 115);
  assert.ok(killTeam.pointsOptions.some(option => option.models === 10 && option.points === 220));
});

test('every current Imperial Agents profile passes the combat audit and has points', () => {
  const units = current();
  const report = auditCatalogCombatProfiles(units);
  assert.deepEqual(report.repairRequired, []);
  for (const unit of units) {
    assert.ok(unit.pointsOptions.every(option => Number.isInteger(option.models) && option.models > 0 && Number.isInteger(option.points) && option.points > 0), unit.name);
    for (const weapon of unit.datasheet.weapons) {
      assert.ok(weapon.name, unit.name);
      assert.ok(weapon.range, unit.name + ' ' + weapon.name);
      assert.ok(weapon.attacks != null && weapon.attacks !== '', unit.name + ' ' + weapon.name);
      assert.ok(weapon.strength != null && weapon.strength !== '', unit.name + ' ' + weapon.name);
      assert.ok(weapon.ap != null && weapon.ap !== '', unit.name + ' ' + weapon.name);
      assert.ok(weapon.damage != null && weapon.damage !== '', unit.name + ' ' + weapon.name);
    }
  }
  assert.equal(IMPERIAL_AGENTS_DETACHMENTS.length, 5);
  assert.equal(IMPERIAL_AGENTS_DETACHMENTS.reduce((sum, item) => sum + item.enhancements.length, 0), 20);
  assert.equal(IMPERIAL_AGENTS_DETACHMENTS.reduce((sum, item) => sum + item.stratagems.length, 0), 30);
  const revision = getRulesDataRevisionForFaction('Imperial Agents');
  assert.equal(revision.edition, '11th');
  assert.equal(revision.points.officialOctoberPriceRowsCertified, 0);
  const html = detachmentOptions('Imperial Agents', 'Imperialis Fleet');
  assert.match(html, /Imperialis Fleet · Reconnaissance · 2 DP/);
  assert.match(html, /Veiled Blade Elimination Force · Disruption · 1 DP/);
});

test('fixed and choice wargear rules cover the reviewed Imperial Agents loadouts', () => {
  assert.ok(getImperialAgentsWargearRuleSet('imperial-agents:callidus-assassin'));
  assert.ok(getImperialAgentsWargearRuleSet('imperial-agents:inquisitor'));
  assert.ok(getImperialAgentsWargearRuleSet('imperial-agents:corvus-blackstar'));
  assert.equal(getImperialAgentsWargearRuleSet('imperial-agents:deathwatch-kill-team'), null);
  const vindicare = current().find(unit => unit.name === 'Vindicare Assassin');
  assert.equal(vindicare.datasheet.weapons.find(weapon => weapon.name === 'Exitus rifle').range, '48"');
});

function line(name, models, points, gear) {
  const rows = [models + 'x ' + name + ' (' + points + ' Points)'];
  for (const [item, qty] of gear) rows.push('  • ' + qty + 'x ' + item);
  return rows.join('\n');
}

test('an Official App Imperial Agents list imports, validates at 2000, and reaches Fight', () => {
  const byName = new Map(current().map(unit => [unit.name, unit]));
  const picks = [
    ['Watch Master', 1, [['Vigil spear', 1]]],
    ['Rogue Trader Entourage', 4, [['Household pistol', 1], ['Monomolecular cane-rapier', 1], ['Dartmask', 1], ['Death Cult power blade', 1], ['Voltaic pistol', 1], ['Laspistol', 1], ['Close combat weapon', 2]]],
    ['Navigator', 1, [['Laspistol', 1], ['Force-orb cane', 1]]],
    ['Inquisitor', 1, [['Bolt pistol', 1], ['Inquisitorial melee weapon', 1]]],
    ['Callidus Assassin', 1, [['Neural shredder', 1], ['Phase sword and poison blades', 1]]],
    ['Eversor Assassin', 1, [['Executioner pistol', 1], ['Power sword and neuro gauntlet', 1]]],
    ['Culexus Assassin', 1, [['Animus speculum', 1], ['Life-draining touch', 1]]],
    ['Vindicare Assassin', 1, [['Exitus pistol', 1], ['Exitus rifle', 1], ['Vindicare combat knife', 1]]],
    ['Deathwatch Kill Team', 10, [['Boltgun', 10], ['Power weapon', 10]]],
    ['Imperial Navy Breachers', 10, [['Navis shotgun', 8], ['Navis las-volley', 1], ['Navis heavy shotgun', 1], ['Close combat weapon', 10]]],
    ['Aquila Kill Team', 5, [['Bolt Pistol', 1], ['Power Weapon', 1]]],
    ['Grey Knights Terminator Squad', 5, [['Storm bolter', 5], ['Nemesis force weapon', 5]]],
    ['Sisters of Battle Squad', 10, [['Bolt pistol', 10], ['Boltgun', 10], ['Close combat weapon', 10]]],
    ['Sisters of Battle Immolator', 1, [['Heavy bolter', 1], ['Immolation flamers', 1], ['Armoured tracks', 1]]],
    ['Imperial Rhino', 1, [['Storm bolter', 1], ['Armoured tracks', 1]]],
    ['Corvus Blackstar', 1, [['Armoured Hull', 1], ['Twin Assault Cannon', 1], ['Blackstar Rocket Launcher', 2]]],
    ['Voidsmen-at-Arms', 6, [['Artificer shotgun', 1], ['Voidsman rotor cannon', 1], ['Lasgun', 4], ['Laspistol', 6], ['Close combat weapon', 6], ['Vicious bite', 1]]],
    ['Inquisitorial Agents', 6, [['Agent firearm', 6], ['Agent melee weapon', 6]]],
    ['Subductor Squad', 11, [['Arbites shotpistol', 10], ['Shock maul', 10], ['Mechanical bite', 1]]],
    ['Exaction Squad', 11, [['Arbites combat shotgun', 9], ['Arbites shotpistol', 10], ['Close combat weapon', 10], ['Mechanical bite', 1]]]
  ];
  let total = 0;
  const blocks = picks.map(([name, models, gear]) => {
    const catalog = byName.get(name);
    const option = catalog.pointsOptions.find(item => item.models === models && !/4th\+/.test(item.condition ?? ''));
    assert.ok(option, name);
    total += option.points;
    return line(name, models, option.points, gear);
  });
  assert.ok(total <= 2000, 'sample list is ' + total);
  assert.ok(total >= 1900, 'sample list is only ' + total);
  const text = [
    'Imperial Agents',
    'Imperialis Fleet (2 Detachment Points)',
    'Strike Force (' + total + ' Points)',
    '',
    'CHARACTERS',
    '',
    blocks.join('\n\n')
  ].join('\n');
  const result = importWarhammerAppRoster({ text, faction: 'Imperial Agents', name: 'Ordos sample', pointsLimit: 2000, id: 'agents-sample' });
  assert.equal(result.unrecognized.length, 0, result.unrecognized.join(' | '));
  assert.equal(result.roster.units.length, picks.length);
  assert.deepEqual(result.roster.detachments, ['Imperialis Fleet']);
  assert.equal(result.roster.rulesDataRevision.faction, 'Imperial Agents');
  for (const unit of result.roster.units) {
    assert.equal(unit.unmatchedWargear?.length ?? 0, 0, unit.name + ' ' + JSON.stringify(unit.unmatchedWargear));
    if (getImperialAgentsWargearRuleSet(unit.datasheetId)) {
      assert.equal(unit.loadoutValidation.status, 'rules-reviewed-valid', unit.name + ' ' + (unit.loadoutValidation.errors ?? []).join(' '));
    }
  }
  const validation = validateArmyRoster(result.roster);
  assert.equal(validation.status, 'valid', validation.issues.join(' | '));
  assert.equal(validation.summary.totalPoints, total);
  const initial = createGameState({ phase: 'setup', battle: { id: 'agents-fight', status: 'setup', round: 0 }, players: [{ id: 'p1' }, { id: 'p2' }] });
  const state = applyArmyRosterToBattle(initial, { playerId: 'p2', roster: result.roster });
  const vindicare = state.units.find(unit => unit.ownerId === 'p2' && unit.name === 'Vindicare Assassin');
  assert.ok(vindicare);
  assert.deepEqual(getFightWeaponOptions(state, { attackerId: vindicare.id }).map(weapon => weapon.name), ['Vindicare combat knife']);
  const shell = renderArmyBuilder({ page: 'new', records: [], busy: false });
  assert.match(shell, /Imperial Agents/);
});

test('Imperial Agents imports reuse omitted-default fill, split-line combining, and apostrophe matching', () => {
  const bare = importWarhammerAppRoster({
    text: 'Imperial Agents\nCHARACTERS\nCallidus Assassin (100 Points)',
    faction: 'Imperial Agents', id: 'bare-callidus', name: 'Bare Callidus'
  }).roster.units[0];
  assert.equal(bare.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(bare.loadoutValidation.source, 'reviewed-fixed-equipment-import');
  assert.ok(bare.equippedWeapons.some(weapon => weapon.name === 'Neural shredder'));
  assert.ok(bare.equippedWeapons.some(weapon => weapon.name === 'Phase sword and poison blades'));

  const split = importWarhammerAppRoster({
    text: 'Imperial Agents\nCHARACTERS\nEversor Assassin (100 Points)\n  • 1x Power sword\n  • 1x neuro gauntlet',
    faction: 'Imperial Agents', id: 'split-eversor', name: 'Split Eversor'
  }).roster.units[0];
  assert.equal(split.unmatchedWargear?.length ?? 0, 0);
  assert.equal(split.loadoutValidation.status, 'rules-reviewed-valid', (split.loadoutValidation.errors ?? []).join(' '));
  assert.ok(split.equippedWargear.some(item => item.name === 'Power sword and neuro gauntlet'));
  assert.ok(split.equippedWeapons.some(weapon => weapon.name === 'Executioner pistol'));

  const curly = importWarhammerAppRoster({
    text: 'Imperial Agents\nCHARACTERS\nMinistorum Priest (40 Points)\n  • 1x Zealot’s vindictor',
    faction: 'Imperial Agents', id: 'curly-priest', name: 'Curly Priest'
  }).roster.units[0];
  assert.equal(curly.unmatchedWargear?.length ?? 0, 0, JSON.stringify(curly.unmatchedWargear));
  assert.equal(curly.loadoutValidation.status, 'rules-reviewed-valid', (curly.loadoutValidation.errors ?? []).join(' '));
  assert.equal(curly.equippedWargear[0].name, "Zealot's vindictor");

  const knights = importWarhammerAppRoster({
    text: 'Imperial Agents\nOTHER DATASHEETS\nGrey Knights Terminator Squad (175 Points)\n  • 5x Nemesis force weapon',
    faction: 'Imperial Agents', id: 'gk-default', name: 'Grey Knights'
  }).roster.units[0];
  assert.equal(knights.loadoutValidation.status, 'rules-reviewed-valid', (knights.loadoutValidation.errors ?? []).join(' '));
  assert.equal(knights.equippedWargear.find(item => item.name === 'Storm bolter')?.quantity, 5);
});
