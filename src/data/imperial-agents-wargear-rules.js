const REVIEWED_AT = '2026-12-04';
const SOURCE = 'https://wahapedia.ru/wh40k11ed/factions/imperial-agents/datasheets.html';
const selection = (name, profiles = [name]) => Object.freeze({ name, profiles: Object.freeze(profiles) });
const fixed = (name, { perModel = 0, count = 0, profiles = [name] } = {}) => Object.freeze({ ...selection(name, profiles), perModel, count });
const slot = (id, { count = 0, perModel = 0, choices = [], defaultChoice = null } = {}) => Object.freeze({
  id, count, perModel, ...(defaultChoice ? { defaultChoice } : {}),
  choices: Object.freeze(choices.map(choice => selection(choice.name, choice.profiles)))
});
const optional = (name, { perModel = 1, maxTotal, profiles = [name] } = {}) => Object.freeze({
  ...selection(name, profiles), perModel, ...(maxTotal != null ? { maxTotal } : {})
});
const rule = body => Object.freeze({
  reviewedAt: REVIEWED_AT,
  sourceName: '11th-edition Imperial Agents wargear cross-check; official Faction Pack PDF not directly retrieved',
  sourceUrl: SOURCE,
  ...body
});

export const IMPERIAL_AGENTS_WARGEAR_RULES = Object.freeze({
  "imperial-agents:callidus-assassin": rule({
    fixed: Object.freeze([
      fixed("Neural shredder", { count: 1, perModel: 0, profiles: ["Neural shredder"] }),
      fixed("Phase sword and poison blades", { count: 1, perModel: 0, profiles: ["Phase sword and poison blades"] }),
    ]),
  }),
  "imperial-agents:culexus-assassin": rule({
    fixed: Object.freeze([
      fixed("Animus speculum", { count: 1, perModel: 0, profiles: ["Animus speculum"] }),
      fixed("Life-draining touch", { count: 1, perModel: 0, profiles: ["Life-draining touch"] }),
    ]),
  }),
  "imperial-agents:eversor-assassin": rule({
    fixed: Object.freeze([
      fixed("Executioner pistol", { count: 1, perModel: 0, profiles: ["Executioner pistol"] }),
      fixed("Power sword and neuro gauntlet", { count: 1, perModel: 0, profiles: ["Power sword and neuro gauntlet"] }),
    ]),
  }),
  "imperial-agents:inquisitor-coteaz": rule({
    fixed: Object.freeze([
      fixed("Bolt pistol", { count: 1, perModel: 0, profiles: ["Bolt pistol"] }),
      fixed("Psychic Blast", { count: 1, perModel: 0, profiles: ["Psychic Blast"] }),
      fixed("Nemesis daemon hammer", { count: 1, perModel: 0, profiles: ["Nemesis daemon hammer"] }),
    ]),
  }),
  "imperial-agents:inquisitor-draxus": rule({
    fixed: Object.freeze([
      fixed("Dirgesinger", { count: 1, perModel: 0, profiles: ["Dirgesinger"] }),
      fixed("Psychic Tempest", { count: 1, perModel: 0, profiles: ["Psychic Tempest"] }),
      fixed("Power fist", { count: 1, perModel: 0, profiles: ["Power fist"] }),
    ]),
  }),
  "imperial-agents:inquisitor-greyfax": rule({
    fixed: Object.freeze([
      fixed("Castigation", { count: 1, perModel: 0, profiles: ["Castigation"] }),
      fixed("Condemnor stake", { count: 1, perModel: 0, profiles: ["Condemnor stake"] }),
      fixed("Master-crafted power sword", { count: 1, perModel: 0, profiles: ["Master-crafted power sword"] }),
    ]),
  }),
  "imperial-agents:vindicare-assassin": rule({
    fixed: Object.freeze([
      fixed("Exitus pistol", { count: 1, perModel: 0, profiles: ["Exitus pistol"] }),
      fixed("Exitus rifle", { count: 1, perModel: 0, profiles: ["Exitus rifle"] }),
      fixed("Vindicare combat knife", { count: 1, perModel: 0, profiles: ["Vindicare combat knife"] }),
    ]),
  }),
  "imperial-agents:watch-captain-artemis": rule({
    fixed: Object.freeze([
      fixed("Hellfire Extremis", { count: 1, perModel: 0, profiles: ["Hellfire Extremis"] }),
      fixed("Master-crafted power weapon", { count: 1, perModel: 0, profiles: ["Master-crafted power weapon"] }),
    ]),
  }),
  "imperial-agents:inquisitor-kroyle": rule({
    fixed: Object.freeze([
      fixed("Jindarii tox-cycler", { count: 1, perModel: 0, profiles: ["Jindarii tox-cycler"] }),
      fixed("Stubcarbine", { count: 1, perModel: 0, profiles: ["Stubcarbine"] }),
      fixed("Butcher blade", { count: 1, perModel: 0, profiles: ["Butcher blade"] }),
      fixed("Garralisk's claws and teeth", { count: 1, perModel: 0, profiles: ["Garralisk's claws and teeth"] }),
    ]),
  }),
  "imperial-agents:inquisitor": rule({
    optional: Object.freeze([
      optional("Bolt pistol", { perModel: 1, profiles: ["Bolt pistol"] }),
      optional("Combi-weapon", { perModel: 1, profiles: ["Combi-weapon"] }),
      optional("Psychic Shock Wave", { perModel: 1, profiles: ["Psychic Shock Wave"] }),
      optional("Inquisitorial melee weapon", { perModel: 1, profiles: ["Inquisitorial melee weapon"] }),
      optional("Force weapon", { perModel: 1, profiles: ["Force weapon"] }),
    ]),
    constraints: Object.freeze([{"type":"allowed-combinations","message":"Inquisitor wargear must match a printed pistol, combi-weapon, blessed wardings or psychic gifts combination.","combinations":[{"Bolt pistol":1,"Inquisitorial melee weapon":1},{"Combi-weapon":1,"Inquisitorial melee weapon":1},{"Bolt pistol":1,"Psychic Shock Wave":1,"Inquisitorial melee weapon":1},{"Combi-weapon":1,"Psychic Shock Wave":1,"Inquisitorial melee weapon":1},{"Bolt pistol":1,"Psychic Shock Wave":1,"Force weapon":1},{"Combi-weapon":1,"Psychic Shock Wave":1,"Force weapon":1}]}]),
    manualWargearNotes: Object.freeze(["Blessed wardings is the default non-weapon item. Replacing it with psychic gifts adds Psychic Shock Wave and the PSYKER keyword, and then the Inquisitorial melee weapon may be replaced with a force weapon."]),
  }),
  "imperial-agents:ministorum-priest": rule({
    optional: Object.freeze([
      optional("Zealot's vindictor", { perModel: 1, profiles: ["Zealot's vindictor (ranged)","Zealot's vindictor"] }),
      optional("Holy pistol", { perModel: 1, profiles: ["Holy pistol"] }),
      optional("Power weapon", { perModel: 1, profiles: ["Power weapon"] }),
    ]),
    constraints: Object.freeze([{"type":"allowed-combinations","message":"Ministorum Priest keeps the zealot’s vindictor or replaces it with a holy pistol and power weapon.","combinations":[{"Zealot's vindictor":1},{"Holy pistol":1,"Power weapon":1}]}]),
  }),
  "imperial-agents:navigator": rule({
    fixed: Object.freeze([
      fixed("Laspistol", { count: 1, perModel: 0, profiles: ["Laspistol"] }),
      fixed("Force-orb cane", { count: 1, perModel: 0, profiles: ["Force-orb cane"] }),
    ]),
  }),
  "imperial-agents:rogue-trader-entourage": rule({
    fixed: Object.freeze([
      fixed("Household pistol", { count: 1, perModel: 0, profiles: ["Household pistol"] }),
      fixed("Monomolecular cane-rapier", { count: 1, perModel: 0, profiles: ["Monomolecular cane-rapier"] }),
      fixed("Dartmask", { count: 1, perModel: 0, profiles: ["Dartmask"] }),
      fixed("Death Cult power blade", { count: 1, perModel: 0, profiles: ["Death Cult power blade"] }),
      fixed("Voltaic pistol", { count: 1, perModel: 0, profiles: ["Voltaic pistol"] }),
      fixed("Laspistol", { count: 1, perModel: 0, profiles: ["Laspistol"] }),
      fixed("Close combat weapon", { count: 2, perModel: 0, profiles: ["Close combat weapon"] }),
    ]),
  }),
  "imperial-agents:watch-master": rule({
    fixed: Object.freeze([
      fixed("Vigil spear", { count: 1, perModel: 0, profiles: ["Vigil spear (ranged)","Vigil spear"] }),
    ]),
  }),
  "imperial-agents:imperial-rhino": rule({
    fixed: Object.freeze([
      fixed("Storm bolter", { count: 1, perModel: 0, profiles: ["Storm bolter"] }),
      fixed("Armoured tracks", { count: 1, perModel: 0, profiles: ["Armoured tracks"] }),
    ]),
    optional: Object.freeze([
      optional("Hunter-killer missile", { perModel: 1, maxTotal: 1, profiles: ["Hunter-killer missile"] }),
    ]),
  }),
  "imperial-agents:inquisitorial-chimera": rule({
    fixed: Object.freeze([
      fixed("Lasgun array", { count: 1, perModel: 0, profiles: ["Lasgun array"] }),
      fixed("Armoured tracks", { count: 1, perModel: 0, profiles: ["Armoured tracks"] }),
    ]),
    slots: Object.freeze([
      slot("hull-weapon", { count: 1, perModel: 0, defaultChoice: "Heavy bolter", choices: [{"name":"Heavy bolter","profiles":["Heavy bolter"]},{"name":"Heavy flamer","profiles":["Heavy flamer"]}] }),
      slot("turret", { count: 1, perModel: 0, defaultChoice: "Multi-laser", choices: [{"name":"Multi-laser","profiles":["Multi-laser"]},{"name":"Heavy bolter","profiles":["Heavy bolter"]},{"name":"Heavy flamer","profiles":["Heavy flamer"]}] }),
    ]),
    optional: Object.freeze([
      optional("Heavy stubber", { perModel: 1, profiles: ["Heavy stubber"] }),
      optional("Storm bolter", { perModel: 1, profiles: ["Storm bolter"] }),
      optional("Hunter-killer missile", { perModel: 1, maxTotal: 1, profiles: ["Hunter-killer missile"] }),
    ]),
    constraints: Object.freeze([{"type":"max","selection":"Heavy bolter","max":1},{"type":"max","selection":"Heavy flamer","max":1},{"type":"mutually-exclusive","selections":["Heavy stubber","Storm bolter"]},{"type":"max","selection":"Heavy stubber","max":1},{"type":"max","selection":"Storm bolter","max":1}]),
    manualWargearNotes: Object.freeze(["The turret replacement of the multi-laser is printed with an asterisk beside heavy bolter and heavy flamer. This rule allows only one heavy bolter and one heavy flamer across hull and turret."]),
  }),
  "imperial-agents:sisters-of-battle-immolator": rule({
    fixed: Object.freeze([
      fixed("Heavy bolter", { count: 1, perModel: 0, profiles: ["Heavy bolter"] }),
      fixed("Armoured tracks", { count: 1, perModel: 0, profiles: ["Armoured tracks"] }),
    ]),
    slots: Object.freeze([
      slot("main-flamers", { count: 1, perModel: 0, defaultChoice: "Immolation flamers", choices: [{"name":"Immolation flamers","profiles":["Immolation flamers"]},{"name":"Twin heavy bolter","profiles":["Twin heavy bolter"]},{"name":"Twin multi-melta","profiles":["Twin multi-melta"]}] }),
    ]),
    optional: Object.freeze([
      optional("Hunter-killer missile", { perModel: 1, maxTotal: 1, profiles: ["Hunter-killer missile"] }),
    ]),
    manualWargearNotes: Object.freeze(["Wahapedia prints +15 points per twin multi-melta. The builder does not add that surcharge automatically; add it when that weapon is selected."]),
  }),
  "imperial-agents:grey-knights-terminator-squad": rule({
    fixed: Object.freeze([
      fixed("Nemesis force weapon", { count: 0, perModel: 1, profiles: ["Nemesis force weapon"] }),
    ]),
    slots: Object.freeze([
      slot("ranged", { count: 0, perModel: 1, defaultChoice: "Storm bolter", choices: [{"name":"Storm bolter","profiles":["Storm bolter"]},{"name":"Incinerator","profiles":["Incinerator"]},{"name":"Psilencer","profiles":["Psilencer"]},{"name":"Psycannon","profiles":["Psycannon"]}] }),
    ]),
    constraints: Object.freeze([{"type":"max-combined-per-models","selections":["Incinerator","Psilencer","Psycannon"],"models":5,"maxEach":1}]),
    manualWargearNotes: Object.freeze(["One storm bolter can be replaced by an Ancient’s banner, or one storm bolter by a narthecium, but not both on the same model. Those items have no weapon profile. 40k.app lists Psycannon at +5 points; add that surcharge when selected."]),
  }),
  "imperial-agents:sisters-of-battle-squad": rule({
    fixed: Object.freeze([
      fixed("Bolt pistol", { count: 0, perModel: 1, profiles: ["Bolt pistol"] }),
      fixed("Boltgun", { count: 0, perModel: 1, profiles: ["Boltgun"] }),
      fixed("Close combat weapon", { count: 0, perModel: 1, profiles: ["Close combat weapon"] }),
    ]),
    manualWargearNotes: Object.freeze(["Printed replacement options are listed on the datasheet. This structured rule accepts the published default composition."]),
  }),
  "imperial-agents:subductor-squad": rule({
    fixed: Object.freeze([
      fixed("Arbites shotpistol", { count: 10, perModel: 0, profiles: ["Arbites shotpistol"] }),
      fixed("Shock maul", { count: 10, perModel: 0, profiles: ["Shock maul"] }),
      fixed("Mechanical bite", { count: 1, perModel: 0, profiles: ["Mechanical bite"] }),
    ]),
    manualWargearNotes: Object.freeze(["Printed replacement options are listed on the datasheet. This structured rule accepts the published default composition."]),
  }),
  "imperial-agents:voidsmen-at-arms": rule({
    fixed: Object.freeze([
      fixed("Artificer shotgun", { count: 1, perModel: 0, profiles: ["Artificer shotgun"] }),
      fixed("Voidsman rotor cannon", { count: 1, perModel: 0, profiles: ["Voidsman rotor cannon"] }),
      fixed("Lasgun", { count: 4, perModel: 0, profiles: ["Lasgun"] }),
      fixed("Laspistol", { count: 6, perModel: 0, profiles: ["Laspistol"] }),
      fixed("Close combat weapon", { count: 6, perModel: 0, profiles: ["Close combat weapon"] }),
      fixed("Vicious bite", { count: 1, perModel: 0, profiles: ["Vicious bite"] }),
    ]),
  }),
  "imperial-agents:corvus-blackstar": rule({
    fixed: Object.freeze([
      fixed("Armoured Hull", { count: 1, perModel: 0, profiles: ["Armoured Hull"] }),
    ]),
    slots: Object.freeze([
      slot("cannon", { count: 1, perModel: 0, defaultChoice: "Twin Assault Cannon", choices: [{"name":"Twin Assault Cannon","profiles":["Twin Assault Cannon"]},{"name":"Twin Lascannon","profiles":["Twin Lascannon"]}] }),
      slot("rockets", { count: 2, perModel: 0, defaultChoice: "Blackstar Rocket Launcher", choices: [{"name":"Blackstar Rocket Launcher","profiles":["Blackstar Rocket Launcher"]},{"name":"Stormstrike Missile Launcher","profiles":["Stormstrike Missile Launcher"]}] }),
    ]),
    optional: Object.freeze([
      optional("Hurricane Bolter", { perModel: 1, maxTotal: 1, profiles: ["Hurricane Bolter"] }),
    ]),
    constraints: Object.freeze([{"type":"same-baseline","selections":["Blackstar Rocket Launcher","Stormstrike Missile Launcher"]}]),
    manualWargearNotes: Object.freeze(["The two rocket launchers are replaced together. Auspex Array is an ability, not a separate weapon profile."]),
  }),
});

export function getImperialAgentsWargearRuleSet(datasheetId) {
  return IMPERIAL_AGENTS_WARGEAR_RULES[datasheetId] ?? null;
}
export function getImperialAgentsWargearSelections(datasheetId) {
  const rules = getImperialAgentsWargearRuleSet(datasheetId);
  if (!rules) return [];
  const values = [
    ...(rules.fixed ?? []),
    ...(rules.optional ?? []),
    ...(rules.slots ?? []).flatMap(item => item.choices ?? [])
  ];
  const seen = new Set();
  return values.filter(item => {
    const key = item.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
