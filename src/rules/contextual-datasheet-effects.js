import { distanceBetween, unitPosition } from './tactical-context-utils.js';
import { saboteurModifiers } from './psychological-saboteur.js';
import { strongestReroll } from './attack-roll-probabilities.js';

function addAttacks(value, bonus) {
  if(Number.isInteger(value)) return value+bonus;
  const match=String(value??'').match(/^(\d*D[36])(?:\+(\d+))?$/i);
  return match?match[1]+'+'+(Number(match[2]??0)+bonus):value;
}

// Pure calculation: every effect comes from the reviewed profile adapter and
// recorded context. No resource is spent and no live unit is modified.
export function applyRecordedCombatEffects({ attacker, target, profile }) {
  // Saved datasheets can express AP as a string (e.g. "-1"). Normalize it
  // before applying +/-1 modifiers: "-1" + 1 concatenates to "-11",
  // incorrectly increasing incoming damage for defensive AP worsening.
  const ap = Number(profile.ap ?? 0);
  if (!Number.isFinite(ap)) throw new TypeError('Attack profile AP must be numeric.');
  const result = { ...profile, ap, woundModifier: profile.woundModifier ?? 0, damageReduction: profile.damageReduction ?? 0 }, appliedRules = [];
  const own = new Set(attacker?.combatRules?.effects ?? []);
  const enemy = new Set(target?.combatRules?.effects ?? []);
  const keywords = (target?.keywords ?? []).map(value => String(value).toLowerCase());
  const nonMonsterVehicle = keywords.length > 0 && !keywords.includes('monster') && !keywords.includes('vehicle');
  const melee = profile.weaponType === 'melee';
  const charged = attacker?.combatRules?.chargedThisTurn === true;
  const modifierChanges = [];
  const trackedFields = ['attacks','hitTarget','strength','ap','damage','toughness','save',
    'invulnerableSave','hitModifier','woundModifier','saveModifier','damageReduction','ignoreHitModifiers'];
  const apply = (condition, label, update) => {
    if (!condition) return;
    const before = Object.fromEntries(trackedFields.map(key=>[key,result[key]]));
    update();
    appliedRules.push(label);
    for (const field of trackedFields) if (before[field] !== result[field])
      modifierChanges.push(Object.freeze({ field, before:before[field]??null, after:result[field]??null, source:label }));
  };
  const woundBonus = () => { result.woundModifier -= 1; };
  apply(attacker?.combatRules?.auricChampionCharacter &&
    target?.combatRules?.dreadfulFoeFor?.includes(attacker?.ownerId),
    'Assemblage of Might: +1 to Wound against the selected dreadful foe', woundBonus);
  apply(attacker?.combatRules?.honouredCompanionsObjective,
    'Companion’s Watch: re-roll Wound rolls of 1 (estimated objective range; confirm at table)', () => {
      result.woundReroll=strongestReroll(result.woundReroll,'ones');
    });
  apply(melee && !profile.extraAttacks && attacker?.combatRules?.avengeTheFallen,
    'Avenge the Fallen: +2 melee Attacks for non-Character models', () => {
      result.attacks=addAttacks(result.attacks,2*(result.weaponCount??1));
    });
  apply(!melee && attacker?.combatRules?.notAShellWasted && !profile.extraAttacks,
    'Not a Shell Wasted: +1 ranged Attack per weapon', () => {
      result.attacks=addAttacks(result.attacks,result.weaponCount??1);
    });
  const separation=distanceBetween(unitPosition(attacker),unitPosition(target));
  apply(!melee && attacker?.combatRules?.tipOfTheTalon &&
    Number.isFinite(separation) && separation<=9,
    'Tip of the Talon: +1 Strength (estimated 9 inch range; confirm at table)', () => {result.strength+=1;});

  const improveAp = () => { result.ap -= 1; };
  const worsenAp = () => { result.ap = Math.min(0, result.ap + 1); };
  const sustained = value => { result.sustainedHits = Math.max(result.sustainedHits ?? 0, value); };

  const nearObjective = attacker?.combatRules?.objectiveRangeEstimate === 'estimated-within' ||
    target?.combatRules?.objectiveRangeEstimate === 'estimated-within';
  apply(own.has('impenetrable-defence') && nonMonsterVehicle && nearObjective,
    'Impenetrable Defence: Sustained Hits 1 (estimated objective range; confirm at table)', () => sustained(1));
  apply(own.has('stand-vigil') && nonMonsterVehicle && nearObjective,
    'Stand Vigil: Lethal Hits (estimated objective range; confirm at table)', () => { result.lethalHits = true; });

  const aura = saboteurModifiers(attacker?.combatRules, target?.combatRules, {
    torrent: profile.torrent, salvus: profile.weaponType === 'ranged' && own.has('katah-salvus')
  });
  apply(aura.improveWound, 'Psychological Saboteur: +1 to Wound against Battle-shocked target', woundBonus);
  apply(aura.penalizeHit, 'Psychological Saboteur: -1 to Hit for Battle-shocked attacker', () => {
    result.hitModifier = (result.hitModifier ?? 0) + 1;
  });
  apply(melee && own.has('tyranid-synapse-melee-strength'),
    'Synapse: +1 Strength to melee attacks (living Synapse model in formation)', () => {
      result.strength += 1;
    });
  apply(own.has('moritoi-hit-ones'), 'Moritoi Ancients: re-roll Hit rolls of 1', () => {
    result.hitReroll=strongestReroll(result.hitReroll,'ones');
  });
  apply(own.has('moritoi-wound-ones'), 'Moritoi Ancients: re-roll Wound rolls of 1', () => {
    result.woundReroll=strongestReroll(result.woundReroll,'ones');
  });
  apply(melee && own.has('katah-rendax') && (keywords.includes('monster') || keywords.includes('vehicle')),
    'Rendax: Lethal Hits against Monster/Vehicle', () => {result.lethalHits=true;});
  apply(melee && own.has('katah-dacatarai') && nonMonsterVehicle,
    'Dacatarai: re-roll melee Hit rolls of 1 against non-Monster/Vehicle', () => {
      result.hitReroll=strongestReroll(result.hitReroll,'ones');
    });
  // The bonus modifies only the reviewed bearer's fixed-A melee weapon.
  // Formation display names are normalized by buildAttackProfile.
  apply(melee && own.has('moment-shackle-attacks') &&
    String(profile.weaponName??'').replace(/[’‘]/g,"'").trim().toLowerCase()==="watcher's axe" &&
    Number.isInteger(profile.attacks),
    "Moment Shackle: +3 Watcher's Axe attacks", () => {result.attacks+=3;});
  apply(profile.weaponType==='ranged' && own.has('strike-from-skies'),
    'Strike from the Skies: re-roll Hit rolls after ingress this turn', () => {
      result.hitReroll=strongestReroll(result.hitReroll,'failed');
    });
  apply(profile.lance && charged, 'Lance: +1 to Wound after recorded charge', woundBonus);
  // 11e Space Marine effects: only deterministic, currently active bonuses.
  // Doctrine selections, per-game activations, proximity and allocated-model
  // protective saves must be captured separately, never assumed.
  apply(own.has('marine-ironclad-champions'),
    'Ironclad Champions: Dreadnought re-rolls Hit rolls of 1', () => {
      result.hitReroll = strongestReroll(result.hitReroll,'ones');
    });
  apply(melee && own.has('marine-champion-of-the-first-company'),
    'Champion of the First Company: melee Lethal Hits', () => {result.lethalHits=true;});
  apply(profile.weaponType==='ranged' && own.has('marine-honour-of-vigilance'),
    'Honour of Vigilance: ranged Lethal Hits', () => {result.lethalHits=true;});
  apply(melee && own.has('marine-furious-assault') && nonMonsterVehicle,
    'Furious Assault: Sustained Hits 1 versus non-Monster/Vehicle', () => sustained(1));
  apply(melee && own.has('marine-laurels-of-triumph'),
    'Laurels of Triumph: bearer melee +1 Strength and AP', () => {
      result.strength+=1;improveAp();
    });
  apply(profile.weaponType==='ranged' && !profile.psychic && own.has('marine-master-forged-firearms'),
    'Master-forged Firearms: bearer non-Psychic ranged weapon +1 A/S/AP/D', () => {
      const addFlat=(value,bonus=1)=>{
        if(Number.isInteger(value))return value+bonus;
        const plain=String(value??'').trim();
        if(/^\d+$/.test(plain))return Number(plain)+bonus;
        const dice=plain.match(/^(\d*)D([36])(?:\+(\d+))?$/i);
        return dice?`${dice[1]??''}D${dice[2]}+${Number(dice[3]??0)+bonus}`:value;
      };
      result.attacks=addFlat(result.attacks,Number.isInteger(profile.weaponCount)&&profile.weaponCount>0?profile.weaponCount:1);
      result.strength+=1;improveAp();
      result.damage=addFlat(result.damage);
    });

  // 11th-edition Vertus Quicksilver Execution is a repeatable, charge-triggered
  // melee bonus. It is not the 10th-edition once-per-battle move-over attack.
  // The reviewed datasheet match in recorded-combat-rules prevents an old
  // saved datasheet bearing the same name from gaining the new effect.
  // Reviewed Tyranid enhancements: only intrinsic, unconditional attack bonuses.
  // The app does not silently trigger once-per-battle, target-selected or
  // proximity-dependent effects without explicit battle-state evidence.
  apply(own.has('tyranid-hyper-adaptation-swarming-instincts') &&
    (keywords.includes('infantry') || keywords.includes('swarm')),
    'Swarming Instincts: Sustained Hits 1 versus Infantry or Swarm', () => sustained(1));
  apply(own.has('tyranid-hyper-adaptation-hyper-aggression') &&
    (keywords.includes('monster') || keywords.includes('vehicle')),
    'Hyper-aggression: Lethal Hits versus Monster or Vehicle', () => {result.lethalHits=true;});
  // Precision on critical hits is not ordinary weapon-wide Precision.
  // Leave allocation to the confirmed tabletop result rather than treating all
  // wounds as eligible for Precision.
  apply(own.has('tyranid-hyper-adaptation-hive-predators') && keywords.includes('character'),
    'Hive Predators: Precision only on Critical Hits (resolve allocation at table)', () => {});
  apply(own.has('tyranid-alpha-leader'),
    'Alpha Leader: re-roll Hit rolls while Old One Eye leads Carnifexes', () => {
      result.hitReroll = strongestReroll(result.hitReroll, 'failed');
    });
  apply(own.has('tyranid-vicious-insight'),
    'Vicious Insight: attached Broodlord grants Devastating Wounds to its unit', () => {
      result.devastatingWounds = true;
    });
  apply(own.has('tyranid-surprise-assault'),
    'Subterranean Assault: re-roll Hit rolls of 1', () => {
      result.hitReroll = strongestReroll(result.hitReroll,'ones');
    });
  apply(own.has('tyranid-mindhunger') && keywords.includes('character'),
    'Mindhunger: Lictor/Neurolictor re-roll Hit rolls of 1 versus Character', () => {
      result.hitReroll = strongestReroll(result.hitReroll,'ones');
    });
  apply(melee && own.has('tyranid-elevated-might'),
    'Elevated Might: re-roll melee Wound rolls; improve AP by 1', () => {
      improveAp();
      result.woundReroll = strongestReroll(result.woundReroll, 'failed');
    });
  apply(melee && own.has('tyranid-ocular-adaptation'),
    'Ocular Adaptation: +1 to melee Hit rolls', () => {
      result.hitModifier = (result.hitModifier ?? 0) - 1;
    });
  apply(melee && own.has('tyranid-parasitic-biomorphology'),
    'Parasitic Biomorphology: +1 Strength to unit melee weapons', () => {
      result.strength += 1;
    });
  apply(melee && own.has('tyranid-monstrous-nemesis') &&
      (keywords.includes('monster') || keywords.includes('vehicle')),
    'Monstrous Nemesis: +1 to Wound against Monster/Vehicle', woundBonus);
  apply(own.has('tyranid-power-of-the-hive-mind') && profile.psychic,
    'Power of the Hive Mind: +1 Strength and AP for bearer psychic weapon', () => {
      result.strength += 1;
      improveAp();
    });
  apply(profile.weaponType === 'ranged' && own.has('tyranid-destabilising-predation'),
    'Destabilising Predation: ranged attacks gain Anti-Character 2+', () => {
      result.anti = [...(result.anti ?? []), { keyword:'character', threshold:2 }];
    });

  apply(melee && own.has('quicksilver-execution') && charged,
    'Quicksilver Execution: Sustained Hits 1 after charging', () => sustained(1));
  apply(melee && own.has('death-blow') && charged, 'Death Blow: improve AP by 1', improveAp);
  apply(melee && own.has('slayer-of-tyrants') && Number.isFinite(attacker?.combatRules?.unitToughness) &&
    profile.toughness > attacker.combatRules.unitToughness, 'Slayer of Tyrants: +1 to Wound', woundBonus);
  apply(melee && own.has('dread-foe') && nonMonsterVehicle, 'Dread Foe: improve AP by 1', improveAp);
  apply(profile.weaponType === 'ranged' && own.has('destructor-optics') && nonMonsterVehicle,
    'Destructor Optics: improve AP by 1', improveAp);
  apply(own.has('reap-a-terrible-tally') && keywords.includes('infantry'), 'Reap a Terrible Tally: re-roll Hit and Wound rolls of 1', () => {
    result.hitReroll = strongestReroll(result.hitReroll, 'ones');
    result.woundReroll = strongestReroll(result.woundReroll, 'ones');
  });
  for (const conditional of profile.conditionalAbilities ?? []) {
    const matches = conditional.condition === 'psyker' ? keywords.includes('psyker') :
      conditional.condition === 'monster-vehicle' ? keywords.includes('monster') || keywords.includes('vehicle') :
      conditional.condition === 'non-monster-vehicle' && nonMonsterVehicle;
    apply(matches, conditional.label, () => {
      if (conditional.sustainedHits) sustained(conditional.sustainedHits);
      if (conditional.lethalHits) result.lethalHits = true;
      if (conditional.devastatingWounds) result.devastatingWounds = true;
    });
  }
  apply(profile.weaponType==='ranged' && target?.combatRules?.gildedGuardiansObjective &&
    result.strength>result.toughness,
    'Gilded Guardians: -1 to Wound against higher Strength (estimated objective range; confirm at table)',
    () => {result.woundModifier+=1;});
  apply(enemy.has('living-fortress'), 'Living Fortress: worsen incoming AP by 1', worsenAp);
  apply(target?.combatRules?.auramiteAttackers?.includes(attacker?.combatRules?.formationRootId??attacker?.id), 'In Auramite Clad: worsen AP by 1 against the recorded attacker', worsenAp);
  apply(target?.combatRules?.vigilAttackers?.includes(attacker?.combatRules?.formationRootId??attacker?.id), 'Vigil Unending: reduce Damage by 1 against the recorded attacker', () => {result.damageReduction+=1;});
  apply(melee && target?.combatRules?.kaptaris, 'Kaptaris: -1 to incoming melee Hit rolls', () => {result.hitModifier=(result.hitModifier??0)+1;});
  apply(target?.combatRules?.goldenLightOfMoirades && !profile.torrent, 'Golden Light of the Moiraides: -1 to incoming Hit rolls', () => {result.hitModifier=(result.hitModifier??0)+1;});
  apply(target?.combatRules?.temporaryInvulnerableSave===3, 'Moment Shackle: allocated model has a 3+ invulnerable save', () => {result.invulnerableSave=Math.min(result.invulnerableSave??7,3);});
  apply(enemy.has('marine-artificer-sarcophagus'),
    'Artificer Sarcophagus: reduce Damage allocated to Dreadnought by 1', () => {
      result.damageReduction+=1;
    });
  apply(enemy.has('tyranid-synaptic-control'),
    'Synaptic Control: reduce Damage allocated to bearer by 1', () => { result.damageReduction += 1; });
  apply(enemy.has('golden-laurels'), 'Golden Laurels: worsen incoming AP by 1', worsenAp);
  for (const [id, label] of [['sentinel-shield','Praesidium Shield'],['unyielding-ancient','Unyielding Ancient']]) {
    apply(enemy.has(id) && result.strength > result.toughness, `${label}: -1 to Wound against higher Strength`, () => { result.woundModifier += 1; });
  }
  apply(enemy.has('captain-shield'), 'Equipped Praesidium Shield: reduce Damage by 1', () => { result.damageReduction += 1; });
  apply(enemy.has('guardian-eternal') && profile.weaponType === 'ranged', 'Guardian Eternal: reduce ranged Damage by 1', () => { result.damageReduction += 1; });
  apply(own.has('marine-primarch-xiii-aura'), 'Primarch of the XIII: re-roll Hit and Wound rolls of 1 within 6″', () => {
    result.hitReroll = strongestReroll(result.hitReroll, 'ones');
    result.woundReroll = strongestReroll(result.woundReroll, 'ones');
  });
  apply(own.has('captain-general-aura'), 'Captain-General: re-roll Hit and Wound rolls of 1 within 6″', () => {
    result.hitReroll = strongestReroll(result.hitReroll, 'ones');
    result.woundReroll = strongestReroll(result.woundReroll, 'ones');
  });
  apply(own.has('magna-imperator'), 'Magna Imperator: re-roll one Hit roll and one Wound roll when selected to attack', () => {
    result.singleHitReroll = attacker?.combatRules?.magnaImperatorBudget?.hit !== false;
    result.singleWoundReroll = attacker?.combatRules?.magnaImperatorBudget?.wound !== false;
  });
  // 11e Core Rules 13.08: Benefit of Cover worsens BS, not armour saves.
  // It is a characteristic modifier, separate from the capped hit-roll modifier.
  apply(profile.weaponType==='ranged' && profile.cover && !profile.torrent && !profile.psychic && !own.has('katah-salvus'),
    'Benefit of Cover: worsen Ballistic Skill by 1', () => {result.hitTarget=Math.min(6,result.hitTarget+1);});
  // Salvus applies after other contextual modifiers, including target defenses.
  // Wound-bracket hit modifiers are handled separately by both damage calculators.
  apply(profile.weaponType==='ranged' && own.has('katah-salvus'),
    'Salvus: ignore BS, Hit and Wound roll modifiers', () => {
      result.hitModifier=0;
      result.woundModifier=0;
      result.ignoreHitModifiers=true;
    });
  const fnp = [result.damagePrevention, target?.combatRules?.feelNoPain].filter(value => Number.isInteger(value) && value >= 2 && value <= 6);
  result.damagePrevention = fnp.length ? Math.min(...fnp) : 0;
  if (result.damagePrevention) appliedRules.push(`Feel No Pain ${result.damagePrevention}+: wound prevention`);
  const mortalFnp = [result.damagePrevention, enemy.has('aegis-of-the-emperor') ? 5 : 0]
    .filter(value => Number.isInteger(value) && value >= 2 && value <= 6);
  result.mortalDamagePrevention = mortalFnp.length ? Math.min(...mortalFnp) : 0;
  if (enemy.has('aegis-of-the-emperor') && result.devastatingWounds && result.mortalDamagePrevention !== result.damagePrevention) {
    appliedRules.push('Aegis of the Emperor: Feel No Pain 5+ against Devastating Wounds');
  }
  return { ...result, appliedRules, modifierChanges:Object.freeze(modifierChanges) };
}
