// Deathwatch Terminator Squad, 11th edition, reviewed 4 December 2026.
// Wahapedia Space Marines datasheet (cross-check, not a GW PDF capture):
// https://wahapedia.ru/wh40k11ed/factions/space-marines/Deathwatch-Terminator-Squad
// Every model starts with a Power Fist and a Storm Bolter.
// Any model may replace that pair with Storm Bolter + Chainfist, Storm Bolter +
// Power Weapon, Thunder Hammer + Storm Shield, or Twin Lightning Claws.
// Up to 3 models in the unit (not 3 per 5) may replace the Storm Bolter only,
// keeping the Power Fist, with an Assault Cannon, Heavy Flamer, Plasma Cannon,
// or Cyclone Missile Launcher and Storm Bolter.
// Points on that page: 190/400 for the 1st–2nd unit, 230/440 for the 3rd+,
// +10 per Cyclone Missile Launcher, +10 per Storm Shield; +5 per Chainfist; +10 per Plasma Cannon.
const sourceUrl = 'https://wahapedia.ru/wh40k11ed/factions/space-marines/Deathwatch-Terminator-Squad';
const choice = (name, profiles) => Object.freeze({ name, profiles: Object.freeze(profiles) });
const chainfist = ['Chainfist - Standard', 'Chainfist - Hunter'];
const plasma = ['Plasma Cannon - Standard', 'Plasma Cannon - Supercharge'];
const cyclone = ['Cyclone Missile Launcher - Frag', 'Cyclone Missile Launcher - Krak', 'Storm Bolter'];
const regular = [
  choice('Storm Bolter and Power Fist', ['Storm Bolter', 'Power Fist']),
  choice('Storm Bolter and Power Weapon', ['Storm Bolter', 'Power Weapon']),
  choice('Storm Bolter and Chainfist', ['Storm Bolter', ...chainfist]),
  choice('Twin Lightning Claws', ['Twin Lightning Claws']),
  choice('Thunder Hammer and Storm Shield', ['Thunder Hammer'])
];
const heavyChoices = [
  choice('Assault Cannon and Power Fist', ['Assault Cannon', 'Power Fist']),
  choice('Heavy Flamer and Power Fist', ['Heavy Flamer', 'Power Fist']),
  choice('Plasma Cannon and Power Fist', [...plasma, 'Power Fist']),
  choice('Cyclone Missile Launcher and Storm Bolter and Power Fist', [...cyclone, 'Power Fist'])
];
const heavyNames = heavyChoices.map(item => item.name);
export const DEATHWATCH_TERMINATOR_WARGEAR_RULES = Object.freeze({
  'space-marines:deathwatch-terminator-squad': Object.freeze({
    reviewedAt: '2026-12-04',
    sourceName: 'Wahapedia 11e Space Marines Deathwatch Terminator Squad, reviewed 4 December 2026',
    sourceUrl,
    slots: Object.freeze([Object.freeze({
      id: 'model-loadout',
      perModel: 1,
      defaultChoice: 'Storm Bolter and Power Fist',
      choices: Object.freeze([...regular, ...heavyChoices])
    })]),
    constraints: Object.freeze([Object.freeze({
      type: 'max-combined',
      selections: Object.freeze(heavyNames),
      max: 3
    })]),
    manualWargearNotes: Object.freeze([
      'Every model is equipped with a Storm Bolter and a Power Fist. Up to 3 models in the unit, not 3 per 5, may replace the Storm Bolter with an Assault Cannon, Heavy Flamer, Plasma Cannon, or Cyclone Missile Launcher and Storm Bolter. The Power Fist stays.',
      'A heavy weapon cannot be paired with a Chainfist, Power Weapon, Thunder Hammer, or Twin Lightning Claws. Those options replace both the Storm Bolter and the Power Fist.',
      'Thunder Hammer and Storm Shield gives that model +1 Wound. Cyclone Missile Launcher is +10 points. Thunder Hammer and Storm Shield is +10 points. Chainfist is +5 and Plasma Cannon is +10. The 3rd unit of this datasheet is 230 points for 5 models or 440 for 10.'
    ])
  })
});
export const getDeathwatchTerminatorWargearRuleSet = id => DEATHWATCH_TERMINATOR_WARGEAR_RULES[id] ?? null;
export const getDeathwatchTerminatorWargearSelections = id => {
  const rules = getDeathwatchTerminatorWargearRuleSet(id);
  return rules?.slots.flatMap(slot => slot.choices) ?? [];
};
