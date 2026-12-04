import { IMPERIAL_AGENTS_ENHANCEMENTS } from './imperial-agents-enhancements.js';

export const IMPERIAL_AGENTS_RULE_SOURCES = Object.freeze({
  officialDownloads: 'https://www.warhammer-community.com/en-gb/downloads/warhammer-40000/',
  factionPackIndex: 'https://tactical40k.com/codex/imperial-agents',
  datasheets: 'https://wahapedia.ru/wh40k11ed/factions/imperial-agents/datasheets.html',
  app: 'https://www.40k.app/factions/imperial-agents'
});

const E = item => Object.freeze({
  name: item.name, points: item.points, description: item.description, eligibility: item.bearer
});
const S = (name, cpCost, timing, description) => Object.freeze({
  name, ...(cpCost == null ? {} : { cpCost }), timing, description
});
const forDetachment = name => IMPERIAL_AGENTS_ENHANCEMENTS.filter(item => item.detachment === name).map(E);

export const IMPERIAL_AGENTS_ARMY_RULES = Object.freeze([
  Object.freeze({
    name: 'Assigned Agents',
    description: 'If your Army Faction is AGENTS OF THE IMPERIUM, select one Imperial Agents detachment. If your Army Faction is not AGENTS OF THE IMPERIUM but every model has the IMPERIUM keyword, you may include Agents of the Imperium units up to the battle-size caps: Incursion 1 Retinue, 1 Character and 1 Requisitioned unit; Strike Force 2, 2 and 1; Onslaught 3, 3 and 2. Dedicated Transports must start the battle with a unit embarked.'
  }),
  Object.freeze({
    name: 'Kill Team',
    description: 'When a unit with this ability contains models of different Toughness, use the majority Toughness, or the highest if there is a tie. Terminator, Outrider, Biker and jump-pack models each take two transport spaces. For terrain, the unit is treated as Infantry.'
  })
]);

export const IMPERIAL_AGENTS_DETACHMENTS = Object.freeze([
  Object.freeze({
    name: 'Ordo Xenos Alien Hunters', detachmentPoints: 2, forceDisposition: 'Purge the Foe',
    ruleName: 'Deathwatch Mission Tactics',
    rule: 'At the start of your Command phase, select one Mission Tactic that has not been selected yet this battle. Until your next Command phase it applies to all Deathwatch units from your army. Furor Tactics: weapons have Sustained Hits 1. Malleus Tactics: weapons have Lethal Hits. Purgatus Tactics: a Critical Wound has Precision.',
    enhancements: Object.freeze(forDetachment('Ordo Xenos Alien Hunters')),
    stratagems: Object.freeze([
      S('Armour of Contempt', 1, 'Opponent’s Shooting phase or the Fight phase', 'Until the attacking unit has finished, worsen the Armour Penetration of attacks targeting one Deathwatch unit by 1.'),
      S('Adaptive Tactics', null, 'Your Command phase', 'One Deathwatch unit uses Furor, Malleus or Purgatus instead of the army Mission Tactic, even if that tactic was already selected this battle. CP cost was not printed on the retrieved secondary page.'),
      S('Rapid Tactical Relocation', null, 'End of your opponent’s Fight phase', 'Remove one Inquisitor or Deathwatch Infantry unit that is not engaged. Set it up in your next Reinforcements step more than 8" from all enemy models. CP cost was not printed on the retrieved secondary page.'),
      S('Dragonfire Rounds', null, 'Your Shooting phase', 'Until the end of the phase, ranged weapons of one Deathwatch Infantry unit that has not shot have Assault and Ignores Cover. Cannot combine with Kraken or Hellfire Rounds this phase. CP cost was not printed on the retrieved secondary page.'),
      S('Hellfire Rounds', null, 'Your Shooting phase', 'Until the end of the phase, ranged weapons without Devastating Wounds on one Deathwatch Infantry unit that has not shot have Anti-Infantry 2+ and Anti-Monster 5+. Cannot combine with Kraken or Dragonfire Rounds this phase. CP cost was not printed on the retrieved secondary page.'),
      S('Kraken Rounds', null, 'Your Shooting phase', 'Until the end of the phase, improve the Armour Penetration of ranged weapons on one Deathwatch Infantry unit that has not shot by 1 and their Range by 6". Cannot combine with Dragonfire or Hellfire Rounds this phase. CP cost was not printed on the retrieved secondary page.')
    ])
  }),
  Object.freeze({
    name: 'Ordo Hereticus Purgation Force', detachmentPoints: 2, forceDisposition: 'Take and Hold',
    ruleName: 'Root out Heresy',
    rule: 'Ranged weapons equipped by Adeptus Arbites, Inquisitor, Inquisitorial Agents and Ordo Hereticus models have Ignores Cover. When such a model attacks a Chaos unit containing 5 or more models, the attack has Sustained Hits 1.',
    enhancements: Object.freeze(forDetachment('Ordo Hereticus Purgation Force')),
    stratagems: Object.freeze([
      S('Dispense Justice', null, 'Your Shooting phase or the Fight phase', 'Until the end of the phase, weapons of one Adeptus Arbites, Inquisitorial Agents or Ordo Hereticus unit that has not shot or fought have Lethal Hits. CP cost was not printed on the retrieved secondary page.'),
      S('Execution Order', null, 'Your Command phase', 'Select one enemy Character. Until your next Command phase, weapons of one eligible Infantry unit have Precision against that Character. CP cost was not printed on the retrieved secondary page.'),
      S('Line of Fire', null, 'Your Shooting phase', 'Until the end of the phase, one eligible unit that has not shot can target enemy units within Engagement Range of friendly units with non-Blast ranged weapons if the target is within 12". CP cost was not printed on the retrieved secondary page.'),
      S('Exact Punishment', 1, 'Your opponent’s Shooting phase', 'After an Agents of the Imperium unit is destroyed by an enemy unit’s attacks, one eligible unit that was within 6" can shoot that enemy unit as if it were your Shooting phase.'),
      S('Inviolate Jurisdiction', null, 'Opponent’s Shooting phase or the Fight phase', 'Until the end of the phase, models in one eligible Infantry unit within range of an objective marker have Feel No Pain 5+. CP cost was not printed on the retrieved secondary page.'),
      S('Stun Grenades', 1, 'Start of any phase except the Command phase', 'One eligible Grenades unit that is not engaged selects one enemy unit, excluding Monsters and Vehicles, within 8" and visible. That enemy takes a Battle-shock test and subtracts 1 from Hit rolls until the end of the phase.')
    ])
  }),
  Object.freeze({
    name: 'Ordo Malleus Daemon Hunters', detachmentPoints: 2, forceDisposition: 'Priority Assets',
    ruleName: 'Destroy the Daemonic',
    rule: 'Each time an Inquisitor, Inquisitorial Agents or Ordo Malleus model makes an attack, re-roll a Hit roll of 1. If the target is a Daemon unit, also re-roll a Wound roll of 1.',
    enhancements: Object.freeze(forDetachment('Ordo Malleus Daemon Hunters')),
    stratagems: Object.freeze([
      S('Ritual of Warding', null, 'Start of any Command phase', 'One eligible unit within range of an objective marker you control wards that objective. It remains under your control until your opponent controls it at the start or end of any turn. Enemy Daemon units cannot be set up within 6" of it. CP cost was not printed on the retrieved secondary page.'),
      S('Rites of Exorcism', null, 'Your Shooting phase or the Fight phase', 'One visible enemy Daemon unit within 12" of an eligible unit takes a Battle-shock test. If failed, Agents of the Imperium attacks against it have Devastating Wounds until the end of the phase. CP cost was not printed on the retrieved secondary page.'),
      S('Steel Heart', null, 'Your Movement phase', 'After a Grey Knights Terminator Squad Falls Back, it is eligible to shoot and declare a charge that turn. CP cost was not printed on the retrieved secondary page.'),
      S('Psybolt Ammunition', 1, 'Your Shooting phase', 'Until the end of the phase, ranged weapons of one Grey Knights Terminator Squad that has not shot have Lethal Hits and Psychic.'),
      S('Truesilver Armour', null, 'Opponent’s Shooting phase or the Fight phase', 'Until the attacking unit has finished, worsen the Armour Penetration of attacks targeting one Grey Knights Terminator Squad by 1. CP cost was not printed on the retrieved secondary page.'),
      S('Hexagrammic Wards', null, 'Opponent’s Shooting phase or the Fight phase', 'Until the end of the phase, Psychic weapons of the attacking unit have Hazardous when they targeted one Ordo Malleus unit. CP cost was not printed on the retrieved secondary page.')
    ])
  }),
  Object.freeze({
    name: 'Imperialis Fleet', detachmentPoints: 2, forceDisposition: 'Reconnaissance',
    ruleName: 'At all Costs',
    rule: 'At the start of your Command phase, choose one: Eliminate At All Costs, selecting one enemy unit so Agents of the Imperium attacks against it add 1 to the Hit roll until your next Command phase; or Acquire At All Costs, selecting one objective marker so Agents of the Imperium units within range improve Leadership and Objective Control by 1 and have a 5+ invulnerable save.',
    enhancements: Object.freeze(forDetachment('Imperialis Fleet')),
    stratagems: Object.freeze([
      S('Close-quarters Barrage', null, 'Your Shooting phase', 'Until the end of the phase, ranged attacks by one Voidfarers unit that target a unit within 12" improve Strength and Armour Penetration by 1. CP cost was not printed on the retrieved secondary page.'),
      S('Masters of the Void', null, 'Your Movement phase', 'Until the end of the phase, each Agents of the Imperium unit arriving from Strategic Reserves can be set up within your opponent’s deployment zone. CP cost was not printed on the retrieved secondary page.'),
      S('Selfless Bodyguard', null, 'Opponent’s Shooting phase or the Fight phase', 'Until the end of the phase, each Precision attack allocated to a Character in one attached unit is allocated to a Bodyguard model on a 2+ while a Bodyguard model remains. CP cost was not printed on the retrieved secondary page.'),
      S('Violent Acquisition', 2, 'Your Shooting phase or the Fight phase', 'Until the end of the phase, attacks by one Agents of the Imperium unit that target an enemy unit within range of an objective marker have Sustained Hits 1, Lance and Ignores Cover.'),
      S('Emperor’s Will', null, 'Your Movement phase', 'Until the end of the phase, one Agents of the Imperium unit is eligible to shoot in a turn in which it Advanced or Fell Back. CP cost was not printed on the retrieved secondary page.'),
      S('Displacer Field', null, 'Your opponent’s Shooting phase', 'Until the end of the phase, models in one Agents of the Imperium Character unit, excluding Officio Assassinorum, have a 4+ invulnerable save. After the attacks, if it is not engaged it can make a Normal move of up to 6" as if it had Fly. CP cost was not printed on the retrieved secondary page.')
    ])
  }),
  Object.freeze({
    name: 'Veiled Blade Elimination Force', detachmentPoints: 1, forceDisposition: 'Disruption',
    ruleName: 'Extremis Sanction',
    rule: 'Officio Assassinorum units can use Overkill, Soulless Horror and Shieldbreaker twice per battle instead of once, but not more than once in the same battle round. Each Officio Assassinorum unit must take its printed Extremis upgrade and its points increase by that upgrade. If that would exceed the battle’s points limit, the unit cannot be included.',
    enhancements: Object.freeze(forDetachment('Veiled Blade Elimination Force')),
    stratagems: Object.freeze([
      S('Prime Target', 1, 'Your Shooting phase or the Fight phase', 'Until the end of the phase, attacks by one Agents of the Imperium unit that has not shot or fought re-roll a Wound roll of 1 against a Character unit. An Officio Assassinorum model attacking the enemy Warlord can re-roll the Wound roll.'),
      S('Hyperstimms', null, 'Opponent’s Shooting phase or the Fight phase', 'Until the end of the phase, add 1 to the Toughness of one Agents of the Imperium Character unit. An Eversor Assassin also has Feel No Pain 4+. CP cost was not printed on the retrieved secondary page.'),
      S('Ensnaring Trap', null, 'End of your opponent’s Charge phase', 'One Agents of the Imperium Infantry unit within 6" of enemy units it could charge can declare a charge against one or more of those units. A Callidus Assassin that charges this way adds 1 to the Wound roll for its melee attacks until the end of the turn. CP cost was not printed on the retrieved secondary page.'),
      S('Will-sapping Salvo', null, 'Your Shooting phase', 'Until the end of the phase, ranged weapons of one Agents of the Imperium Infantry unit that has not shot have Sustained Hits 1. A Culexus Assassin changes the Damage of its ranged weapons to 3. CP cost was not printed on the retrieved secondary page.'),
      S('Orbital Oversight', null, 'Your opponent’s Shooting phase', 'Until the end of the phase, one Agents of the Imperium Infantry unit can only be targeted by a ranged attack if the attacking model is within 18", or within 6" if the unit has Lone Operative. CP cost was not printed on the retrieved secondary page.'),
      S('Blind Grenades', null, 'Your opponent’s Charge phase', 'Until the end of the phase, subtract 1 from Charge rolls for an enemy unit that declared a charge against one Agents of the Imperium Grenades or Vindicare Assassin unit that is not engaged. Subtract 2 instead if your unit is a Vindicare Assassin. CP cost was not printed on the retrieved secondary page.')
    ])
  })
].map(item => Object.freeze({
  ...item,
  forceDispositionOptions: Object.freeze([item.forceDisposition]),
  ruleReferenceStatus: 'secondary-cross-check-faction-pack-v1.3-pdf-not-retrieved',
  ruleSourceUrl: IMPERIAL_AGENTS_RULE_SOURCES.factionPackIndex
})));

export const IMPERIAL_AGENTS_RULES_DATA = Object.freeze({
  name: 'Games Workshop Imperial Agents Faction Pack',
  version: '1.3',
  publicationType: 'Faction Pack',
  legalFrom: '2026-10-14',
  sourceUrl: IMPERIAL_AGENTS_RULE_SOURCES.officialDownloads,
  detachments: IMPERIAL_AGENTS_DETACHMENTS,
  armyRules: IMPERIAL_AGENTS_ARMY_RULES,
  directOctoberPackRetrieved: false
});
