// Imperial Agents 11th-edition enhancements.
// Points and bearer lines cross-checked 4 Dec 2026 against Wahapedia's
// 11th-edition datasheet pages and https://tactical40k.com/codex/imperial-agents
// (index checked 26 Nov 2026 against Faction Pack v1.3, legal from 14 Oct 2026).
// Official October MFM numeric rows were not directly retrieved.
const SOURCE = 'https://tactical40k.com/codex/imperial-agents';
const slug = name => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function entry(detachment, name, points, bearer, description, extra = {}) {
  return Object.freeze({
    id: slug(name),
    name,
    points,
    detachment,
    bearer,
    description,
    sourceUrl: SOURCE,
    sourceCheckedAt: '2026-12-04',
    verificationStatus: 'current-secondary-reference-official-october-mfm-pending',
    ...extra
  });
}

export const IMPERIAL_AGENTS_ENHANCEMENTS = Object.freeze([
  entry('Ordo Xenos Alien Hunters', 'Amulet of Auto-Chastisement', 25, 'Watch Master',
    'At the start of your opponent’s Shooting phase, select one enemy Vehicle unit (excluding Titanic units) within 12" of and visible to the bearer. That unit must take a Leadership test. If passed, subtract 1 from Hit rolls for that unit until the end of the phase; if failed, that unit is not eligible to shoot this phase.'),
  entry('Ordo Xenos Alien Hunters', 'Beacon Angelis', 30, 'Watch Master',
    'Models in the bearer’s unit have Deep Strike. You can target the bearer’s unit with Rapid Ingress for 0CP.'),
  entry('Ordo Xenos Alien Hunters', 'Blackweave Shroud', 15, 'Agents of the Imperium Character',
    'The bearer has Feel No Pain 4+.'),
  entry('Ordo Xenos Alien Hunters', 'Universal Anathema', 10, 'Agents of the Imperium Character',
    'Melee weapons equipped by the bearer have Anti-Infantry 2+ and Anti-Monster 4+.'),
  entry('Ordo Hereticus Purgation Force', 'Ignis Judicium', 10, 'Inquisitor or Ministorum Priest',
    'The bearer’s ranged weapons have Devastating Wounds, Melta 1 and Precision.'),
  entry('Ordo Hereticus Purgation Force', 'Liber Heresius', 10, 'Inquisitor or Ministorum Priest',
    'After both players have deployed, select up to three Agents of the Imperium units and redeploy them. They can be set up in Strategic Reserves regardless of how many units are already in Strategic Reserves.'),
  entry('Ordo Hereticus Purgation Force', 'No Escape', 25, 'Inquisitor',
    'While an enemy unit is within 6" of the bearer, each time it is selected to Fall Back it must first take a Leadership test. If failed, that unit must Remain Stationary this phase instead.'),
  entry('Ordo Hereticus Purgation Force', 'Witch Hunter', 15, 'Inquisitor or Ministorum Priest',
    'While the bearer is leading a unit, you can re-roll Hit rolls for attacks made by that unit that target a Psyker unit.'),
  entry('Ordo Malleus Daemon Hunters', 'Daemon Slayer', 10, 'Inquisitor',
    'Add 1 to the Attacks characteristic of the bearer’s melee weapons, and those weapons have Anti-Daemon 3+.'),
  entry('Ordo Malleus Daemon Hunters', 'Formidable Resolve', 5, 'Inquisitor',
    'Improve the bearer’s Leadership and Wounds characteristics by 1. Once per battle, at the start of any phase, one friendly Battle-shocked unit within 12" of the bearer is no longer Battle-shocked.'),
  entry('Ordo Malleus Daemon Hunters', 'Gift of the Prescient', 20, 'Inquisitor',
    'Once per battle, if the bearer is on the battlefield, you can use Rapid Ingress for 0CP. You must target a Grey Knights Terminator Squad, which can be set up anywhere more than 6" from all enemy units.'),
  entry('Ordo Malleus Daemon Hunters', 'Grimoire of True Names', 10, 'Inquisitor',
    'While an enemy unit is within 9" of the bearer, worsen its Leadership by 1. While an enemy Daemon unit is within 9", subtract 1 from its Hit rolls and Wound rolls.'),
  entry('Imperialis Fleet', 'Clandestine Operation', 15, 'Agents of the Imperium Character',
    'At the start of the Declare Battle Formations step, up to three Agents of the Imperium Infantry units (excluding Grey Knights Terminator Squads) can gain Infiltrators.'),
  entry('Imperialis Fleet', 'Combat Landers', 10, 'Voidfarers Character',
    'At the start of the Declare Battle Formations step, up to three Voidfarers units can gain Deep Strike.'),
  entry('Imperialis Fleet', 'Digital Weapons', 10, 'Agents of the Imperium Character',
    'Each time the bearer is selected to fight, roll three D6: for each 4+, one enemy unit within Engagement Range suffers 1 mortal wound, allocated as if it had Precision.'),
  entry('Imperialis Fleet', 'Fleetmaster', 20, 'Voidfarers Character',
    'Once per battle round, you can target the bearer’s unit with Violent Acquisition, Masters of the Void or Close-quarters Barrage for 0CP.'),
  entry('Veiled Blade Elimination Force', 'Decoy Targets', 15, 'Callidus Assassin',
    'Twice per battle, in your Movement phase, destroy one other friendly Infantry model that is not within Engagement Range of an enemy, then set this model up again as close as possible to where that model was and not within Engagement Range. This cannot be used more than once in the same battle round. 40k.app lists the Callidus Assassin at 115 pts in this detachment (100 + 15).',
    { datasheetId: 'imperial-agents:callidus-assassin' }),
  entry('Veiled Blade Elimination Force', 'Esoteric Explosives', 10, 'Culexus Assassin',
    'Each time this model is targeted with the Explosives Stratagem, 1 mortal wound is inflicted for each D6 roll of 3+ instead of each 4+. The 10 point cost is the difference between the 85 point Agents of the Imperium cost and the 95 point Veiled Blade cost printed on 40k.app; a separate printed enhancement price line was not retrieved.',
    { datasheetId: 'imperial-agents:culexus-assassin', pointsDerived: true }),
  entry('Veiled Blade Elimination Force', 'Intraneural Biotech', 15, 'Eversor Assassin',
    'You can target this unit with Heroic Intervention regardless of any other uses of that Stratagem this phase. That use is -1 CP and does not prevent other uses this phase. Wahapedia prints this enhancement at 15 pts, matching the 115 point Veiled Blade cost against the 100 point Agents of the Imperium cost.',
    { datasheetId: 'imperial-agents:eversor-assassin' }),
  entry('Veiled Blade Elimination Force', 'Micromelta Rounds', 20, 'Vindicare Assassin',
    'This model’s exitus rifle has Anti-Monster 4+ and Anti-Vehicle 4+. The 20 point cost is the difference between the 110 point Agents of the Imperium cost and the 130 point Veiled Blade cost printed on 40k.app; a separate printed enhancement price line was not retrieved.',
    { datasheetId: 'imperial-agents:vindicare-assassin', pointsDerived: true })
]);

export const IMPERIAL_AGENTS_ENHANCEMENTS_BY_NAME = Object.freeze(Object.fromEntries(
  IMPERIAL_AGENTS_ENHANCEMENTS.map(item => [item.name, item])
));
