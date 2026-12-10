// Deathwatch Terminator ally data. Wargear and points reviewed 4 December 2026
// against the Wahapedia 11e Space Marines datasheet (1st–2nd unit 190/400,
// 3rd+ unit 230/440). GW's June Faction Pack confirms the datasheet identity.
const sourceUrl = 'https://warmind.online/d/deathwatch/codex-terminator-squad';
const officialPack = 'https://assets.warhammer-community.com/eng_08-06_warhammer40000_faction_pack_deathwatch-z0ebavrfze-muhcibnets.pdf';
const weapon = (name, range, attacks, skill, strength, ap, damage, abilities = '') =>
  Object.freeze({ name, range, attacks, skill, strength, ap, damage, abilities });
const ability = (name, description) => Object.freeze({ name, description });

export const DEATHWATCH_TERMINATOR_CATALOG = Object.freeze([
  Object.freeze({
    id: 'space-marines:deathwatch-terminator-squad',
    name: 'Deathwatch Terminator Squad',
    officialDatasheetName: 'Deathwatch Terminator Squad',
    importAliases: Object.freeze(['Deathwatch Terminators']),
    faction: 'Space Marines',
    defaultModelCount: 5,
    defaultPoints: 190,
    pointsOptions: Object.freeze([
      {models:5, points:190, condition:'1st–2nd units'},
      {models:10, points:400, condition:'1st–2nd units'},
      {models:5, points:230, condition:'3rd+ units'},
      {models:10, points:440, condition:'3rd+ units'}
    ]),
    sourceName: 'Wahapedia 11e Space Marines Deathwatch Terminator Squad, reviewed 4 December 2026; GW June pack for rules identity; GW v1.7 price review 9 December 2026',
    sourceUrl: 'https://wahapedia.ru/wh40k11ed/factions/space-marines/Deathwatch-Terminator-Squad',
    officialSourceUrl: officialPack,
    reviewedAt: '2026-12-04',
    verificationStatus: 'current-datasheet-cross-check',
    officialRulesCrossCheck: 'pending-direct-october-codex',
    datasheet: Object.freeze({
      name: 'Deathwatch Terminator Squad',
      characteristics: Object.freeze({
        Move:'5"', Toughness:'6', Save:'2+', Wounds:'3',
        Leadership:'6+', 'Objective Control':'1', 'Invulnerable save':'4+'
      }),
      weapons: Object.freeze([
        weapon('Assault Cannon','24"','6','3+','6','-2','1','Sustained Hits 1'),
        weapon('Cyclone Missile Launcher - Frag','36"','8','3+','4','-1','1','Blast 2'),
        weapon('Cyclone Missile Launcher - Krak','36"','2','3+','10','-2','D3+3'),
        weapon('Heavy Flamer','12"','3','N/A','5','-1','1','Blast 2, Torrent'),
        weapon('Plasma Cannon - Standard','36"','3','3+','9','-2','2','Blast 1'),
        weapon('Plasma Cannon - Supercharge','36"','3','3+','10','-3','3','Blast 1, Hazardous'),
        weapon('Storm Bolter','24"','2','3+','5','-1','1','Rapid Fire 2'),
        weapon('Chainfist - Standard','Melee','2','4+','8','-2','2'),
        weapon('Chainfist - Hunter','Melee','3','3+','12','-2','3','Hunter: Monster/Vehicle'),
        weapon('Power Fist','Melee','3','3+','8','-2','2'),
        weapon('Power Weapon','Melee','5','3+','5','-2','1'),
        weapon('Thunder Hammer','Melee','3','3+','8','-2','3','Devastating Wounds'),
        weapon('Twin Lightning Claws','Melee','6','3+','5','-2','1','Twin-linked')
      ]),
      abilities: Object.freeze([
        ability('Deep Strike','This unit has Deep Strike.'),
        ability('Terminatus Assault','Re-roll Charge rolls; enemies in Engagement Range after the Charge take a Battle-shock test, with a conditional -1.'),
        ability('Teleport Homer','One token placed before battle. Once, Rapid Ingress costs 1 CP less if arrival is within 3 inches of token and more than 8 inches from enemies; token is removed if enemy ends a move within 1 inch.'),
        ability('Storm Shield','An equipped model has Wounds 4 instead of 3.')
      ]),
      wargearOptions: Object.freeze([
        'Every model is equipped with a Storm Bolter and a Power Fist. Any number may replace that pair with Storm Bolter and Power Weapon, Storm Bolter and Chainfist, Twin Lightning Claws, or Thunder Hammer and Storm Shield.',
        'Up to 3 models in the unit may replace the Storm Bolter only, keeping the Power Fist, with an Assault Cannon, Heavy Flamer, Plasma Cannon, or Cyclone Missile Launcher and Storm Bolter. A heavy weapon paired with Chainfist or Power Weapon is not legal.',
        'Cyclone Missile Launcher costs +10 points per model. Thunder Hammer and Storm Shield costs +10 points per model. Chainfist costs +5 and Plasma Cannon +10 per model. The 3rd and later copies are 230 points for 5 models and 440 for 10.'
      ]),
      keywords: Object.freeze(['Infantry','Imperium','Terminator','Kill Team','Deathwatch Terminator Squad','Adeptus Astartes','Deathwatch']),
      sourceName: 'Warmind current 11e card, user screenshots 25 Nov 2026',
      sourceUrl, officialRulesCrossCheck:'pending-direct-october-codex'
    })
  })
]);
