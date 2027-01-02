import { saboteurOwners } from './psychological-saboteur.js';
import { matchesLionsModelHistory } from './unleash-the-lions-lineage.js';
import { getRecordedHyperAdaptation } from './tyranid-decision-reminders.js';
import { ADEPTUS_CUSTODES_DATASHEET_DETAILS } from '../data/adeptus-custodes-datasheet-details.js';
import { getTyranidDatasheetDetails } from '../data/tyranid-datasheet-details.js';
import { getUnitUpgradeNames } from './custodes-unit-upgrades.js';
import { getSpaceMarineEnhancementDefinitions } from './space-marines-enhancements.js';
import { getActiveSpaceMarineUnitDoctrines } from './space-marine-doctrines.js';
import { getRosterDetachmentNames } from './roster-detachment-selection.js';
import { getBattleRosterUnit, getBattleUnitDatasheet, getCombatFormationMembers, getCombatFormationRoot } from './battle-unit-reference.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getActiveGuardiansEffects } from './stratagem-use-state.js';
import { rulesContextKey } from './rules-phase-window.js';
import { isAdeptusCustodesKeywordUnit } from './custodes-keyword-eligibility.js';
import { distanceBetween } from './tactical-context-utils.js';
import { getCustodesMoritoiContext } from './custodes-moritoi-context.js';
import { getPendingAttachedEffects } from './pending-attached-effects.js';
import { getLiveUnitPosition } from './spatial-context.js';
import { getThreeDetachmentCombatFlags } from './custodes-three-detachment-context.js';

// Only these reviewed descriptions are modeled. An older saved datasheet with a
// different rule bearing the same name must not silently receive today's effect.
const rules = [
  ['aegis-of-the-emperor','shield-captain','Aegis of the Emperor'],
  ['slayer-of-tyrants','allarus-custodians','Slayer of Tyrants'],
  ['dread-foe','aquilon-terminators-with-solarite-power-gauntlets','Dread Foe'],
  ['reap-a-terrible-tally','aquilon-terminators-with-solarite-power-talons','Reap a Terrible Tally'],
  ['quicksilver-execution','vertus-praetors','Quicksilver Execution'],
  ['death-blow','gyrfalcon-jetbike-sodality','Death Blow'],
  ['destructor-optics','caladius-grav-tank','Destructor Optics'],
  ['living-fortress','custodian-wardens','Living Fortress'],
  ['golden-laurels','valerian','Golden Laurels'],
  ['sentinel-shield','sentinel-guard-sodality','Praesidium Shield'],
  ['impenetrable-defence','custodian-guard-sodality','Impenetrable Defence'],
  ['stand-vigil','sentinel-guard-sodality','Stand Vigil'],
  ['unyielding-ancient','contemptor-galatus-dreadnought','Unyielding Ancient'],
  ['guardian-eternal','telemon-heavy-dreadnought','Guardian Eternal'],
  ['swift-onslaught','blade-champion','Swift Onslaught']
].map(([id, datasheetId, name]) => ({ id, name,
  description: ADEPTUS_CUSTODES_DATASHEET_DETAILS[`adeptus-custodes:${datasheetId}`]?.abilities.find(ability => ability.name === name)?.description
}));
const normalized = value => String(value ?? '').trim().toLowerCase();
const reviewedAlphaLeader = getTyranidDatasheetDetails('tyranids:old-one-eye')?.abilities
  .find(ability => ability.name === 'Alpha Leader')?.description;
const reviewedViciousInsight = getTyranidDatasheetDetails('tyranids:broodlord')?.abilities
  .find(ability => ability.name === 'Vicious Insight')?.description;

function hasActiveAlphaLeader(state,root,members) {
  const bodyguard = getBattleRosterUnit(state,root);
  if (!reviewedAlphaLeader || root?.status !== 'deployed' ||
      bodyguard?.datasheetId !== 'tyranids:carnifexes' ||
      !(getLiveUnitVitals(state,root).models > 0)) return false;
  return members.some(leader => {
    if (leader.id === root.id || leader.status !== 'deployed') return false;
    const roster = getBattleRosterUnit(state,leader);
    if (roster?.datasheetId !== 'tyranids:old-one-eye' ||
        roster?.attachedToBodyguardId !== bodyguard.id ||
        !(getLiveUnitVitals(state,leader).wounds > 0)) return false;
    return (getBattleUnitDatasheet(state,leader)?.abilities ?? []).some(ability =>
      normalized(ability.name) === 'alpha leader' &&
      normalized(ability.description) === normalized(reviewedAlphaLeader));
  });
}

// Vicious Insight is active only while a living, reviewed Broodlord is
// explicitly attached to surviving Genestealers. Reject stale saved rules.
function hasActiveViciousInsight(state, root, members) {
  const bodyguard = getBattleRosterUnit(state, root);
  if (!reviewedViciousInsight || root?.status !== 'deployed' ||
      bodyguard?.datasheetId !== 'tyranids:genestealers' ||
      !(getLiveUnitVitals(state, root).models > 0)) return false;
  return members.some(leader => {
    if (leader.id === root.id || leader.status !== 'deployed') return false;
    const roster = getBattleRosterUnit(state, leader);
    if (roster?.datasheetId !== 'tyranids:broodlord' ||
        roster?.attachedToBodyguardId !== bodyguard.id ||
        !(getLiveUnitVitals(state, leader).wounds > 0)) return false;
    return (getBattleUnitDatasheet(state, leader)?.abilities ?? []).some(ability =>
      normalized(ability.name) === 'vicious insight' &&
      normalized(ability.description) === normalized(reviewedViciousInsight));
  });
}

// Self-Synapse can be confirmed from a living member of this formation.
// External 6-inch coverage is deliberately not inferred from unit-center pins.
function hasOwnSynapseModel(state, root, members) {
  const bodyguardRoster = getBattleRosterUnit(state, root);
  return members.some(member => {
    if (member.status !== 'deployed' || !(getLiveUnitVitals(state, member).wounds > 0))
      return false;
    const saved = getBattleRosterUnit(state, member);
    if (!String(saved?.datasheetId ?? '').startsWith('tyranids:')) return false;
    if (member.id !== root?.id &&
        (!bodyguardRoster?.id || saved?.attachedToBodyguardId !== bodyguardRoster.id))
      return false;
    const keywords = getBattleUnitDatasheet(state,member)?.keywords ?? [];
    return keywords.some(keyword => normalized(keyword) === 'synapse') ||
      getUnitUpgradeNames(saved).includes('Trygon Prime');
  });
}

function matches(datasheet, rule) {
  return rule.description && (datasheet?.abilities ?? []).some(ability =>
    normalized(ability.name) === normalized(rule.name) && normalized(ability.description) === normalized(rule.description));
}

// Use the same approximate, unit-level six-inch objective convention as
// tactical-objective-swing. Missing map data must not grant a combat bonus.
function objectiveRangeEstimate(state, unit) {
  const root = getCombatFormationRoot(state, unit) ?? unit;
  if (root?.status !== 'deployed') return null;
  const position = getLiveUnitPosition(state, root);
  if (!Number.isFinite(position?.x) || !Number.isFinite(position?.y)) return null;
  const objectives = (state?.objectives ?? []).filter(objective =>
    Number.isFinite(objective?.position?.x) && Number.isFinite(objective?.position?.y));
  if (!objectives.length) return null;
  return objectives.some(({position: marker}) =>
    Math.hypot(position.x - marker.x, position.y - marker.y) <= 6
  ) ? 'estimated-within' : 'estimated-outside';
}

function modelPoint(unit) {
  const models = (unit?.models ?? []).map(model => model?.position).filter(point =>
    Number.isFinite(point?.x) && Number.isFinite(point?.y));
  if (models.length) {
    return {
      x: models.reduce((sum, point) => sum + point.x, 0) / models.length,
      y: models.reduce((sum, point) => sum + point.y, 0) / models.length
    };
  }
  return Number.isFinite(unit?.position?.x) && Number.isFinite(unit?.position?.y) ? unit.position : null;
}

export function captainGeneralDistance(state, unit) {
  const bearsAura = candidate => (getBattleUnitDatasheet(state, candidate)?.abilities ?? [])
    .some(ability => ability.name === 'Captain-General (Aura)');
  if (bearsAura(unit)) return 0;
  const commander = (state?.units ?? []).find(candidate =>
    candidate.ownerId === unit?.ownerId && candidate.status === 'deployed' && bearsAura(candidate));
  if (!commander) return null;
  return distanceBetween(modelPoint(unit), modelPoint(commander));
}

// Only reviewed unit-wide abilities already modeled by this engine are
// eligible for deferral. Bearer-only abilities, external auras, stratagems
// and phase-scoped resources are deliberately not copied.
const conferredDatasheetIds=new Set(['aegis-of-the-emperor','slayer-of-tyrants','dread-foe',
  'reap-a-terrible-tally','quicksilver-execution','death-blow','living-fortress',
  'golden-laurels','sentinel-shield','swift-onslaught']);
const unitWideMarineNames=new Set(['Furious Assault','Champion of the First Company','Honour of Vigilance']);
const unitWideTyranidNames=new Set(['Ocular Adaptation','Parasitic Biomorphology','Destabilising Predation']);
const enhancementCode=(prefix,name)=>prefix+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

export function captureConferredEffectsOnDestruction(state,source){
  const members=getCombatFormationMembers(state,source).filter(m=>m.status==='deployed');
  if(source?.status!=='deployed'||members.length<2||!members.some(m=>m.id===source.id))return [];
  const sheet=getBattleUnitDatasheet(state,source),roster=getBattleRosterUnit(state,source);
  const codes=new Set(rules.filter(rule=>conferredDatasheetIds.has(rule.id)&&matches(sheet,rule)).map(rule=>rule.id));
  for(const def of getSpaceMarineEnhancementDefinitions(roster))
    if(unitWideMarineNames.has(def.name))codes.add(enhancementCode('marine-',def.name));
  for(const name of getUnitUpgradeNames(roster))
    if(unitWideTyranidNames.has(name))codes.add(enhancementCode('tyranid-',name));
  // Intersect with the recipient's pre-destruction effects, so no ability is
  // added that the current reviewed rules did not already confer.
  return members.filter(m=>m.id!==source.id).flatMap(member=>{
    const existing=new Set(getRecordedCombatRules(state,member).effects);
    const effects=[...codes].filter(code=>existing.has(code));
    return effects.length?[{sourceUnitId:source.id,sourceName:source.name??source.id,
      recipientUnitIds:[member.id],effects}]:[];
  });
}

export function getRecordedCombatRules(state, unit, {incomingAttackerId=null}={}) {
  const root = getCombatFormationRoot(state, unit);
  const members = getCombatFormationMembers(state, root).filter(member => member.status === 'deployed');
  const datasheets = members.map(member => getBattleUnitDatasheet(state, member));
  const effects = rules.filter(rule => datasheets.some(datasheet => matches(datasheet, rule))).map(rule => rule.id);
  // A living, explicitly attached Old One Eye confers full Hit re-rolls to
  // attacks from his Carnifex formation (ranged and melee). Do not promote
  // standalone Carnifexes, dead Leaders or older same-named saved rules.
  if (hasActiveAlphaLeader(state,root,members)) effects.push('tyranid-alpha-leader');
  if (hasActiveViciousInsight(state,root,members)) effects.push('tyranid-vicious-insight');
  // Unit-wide Tyranid Enhancements apply to the attached formation; effects
  // worded "bearer" stay on that single model. Do not infer unrecorded
  // once-per-battle activations or selected target conditions.
  const unitWideTyranid = unitWideTyranidNames;
  const moritoi=getCustodesMoritoiContext(state,{playerId:unit.ownerId,unitId:unit.id});
  if(moritoi.hitReroll==='ones')effects.push('moritoi-hit-ones');
  if(moritoi.woundReroll==='ones')effects.push('moritoi-wound-ones');
  const ownRosterUnit=getBattleRosterUnit(state, unit);
  const ownerRoster=state?.armyRosters?.[unit?.ownerId];
  const selectedDetachments=new Set(getRosterDetachmentNames(ownerRoster));
  const ownId=String(ownRosterUnit?.datasheetId??'').toLowerCase();
  if(ownId.startsWith('space-marines:')){
    for(const doctrine of getActiveSpaceMarineUnitDoctrines(state,unit))
      effects.push('marine-doctrine-'+doctrine);
    const ownKeywords=[...(ownRosterUnit?.datasheet?.keywords??[]),...(ownRosterUnit?.keywords??[])].map(normalized);
    if(selectedDetachments.has('Ironclad Champions') &&
      (ownId.includes('dreadnought')||ownKeywords.includes('dreadnought')))
      effects.push('marine-ironclad-champions');
    const toCode=name=>'marine-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    for(const def of getSpaceMarineEnhancementDefinitions(ownRosterUnit)){
      effects.push(toCode(def.name));
    }
    // Only explicit unit-wide permanent effects pass between attached members.
    // Bearer-only defences and weapon bonuses stay on the equipped model.
    const unitWideNames=unitWideMarineNames;
    for(const member of members)for(const def of getSpaceMarineEnhancementDefinitions(getBattleRosterUnit(state,member))){
      if(unitWideNames.has(def.name) && !effects.includes(toCode(def.name))) effects.push(toCode(def.name));
    }
  }
  if(ownId.startsWith('tyranids:')){
    if(hasOwnSynapseModel(state,root,members)) effects.push('tyranid-synapse-melee-strength');
    const adaptation=getRecordedHyperAdaptation(state,unit.ownerId);
    if(adaptation) effects.push('tyranid-hyper-adaptation-'+adaptation);
    if(selectedDetachments.has('Subterranean Assault'))
      effects.push('tyranid-surprise-assault');
    if(selectedDetachments.has('Ambush Predators') &&
      ['tyranids:lictor','tyranids:neurolictor'].includes(ownId))
      effects.push('tyranid-mindhunger');
  }
  const ownEnhancements = ownId.startsWith('tyranids:')?getUnitUpgradeNames(ownRosterUnit):[];
  for (const name of ownEnhancements) effects.push('tyranid-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));
  for (const member of members) {
    for (const name of getUnitUpgradeNames(getBattleRosterUnit(state, member))) {
      if (!unitWideTyranid.has(name)) continue;
      const code='tyranid-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      if (!effects.includes(code)) effects.push(code);
    }
  }
  // Guilliman's reviewed aura is an attack bonus for nearby friendly Astartes.
  // Require his actual deployed model and the reviewed ability text; do not
  // project a same-named older saved rule onto the current calculation.
  const ownDatasheet = getBattleUnitDatasheet(state, unit);
  const ownKeywords = (ownDatasheet?.keywords ?? []).map(normalized);
  if (ownKeywords.some(keyword => keyword === 'adeptus astartes' || keyword === 'faction: adeptus astartes')) {
    const primarch = (state?.units ?? []).find(candidate => {
      if (candidate.ownerId !== unit?.ownerId || candidate.status !== 'deployed' ||
          getBattleRosterUnit(state, candidate)?.datasheetId !== 'space-marines:roboute-guilliman') return false;
      return (getBattleUnitDatasheet(state, candidate)?.abilities ?? []).some(ability =>
        ability.name === 'Primarch of the XIII' &&
        ability.description === 'Aura: friendly Astartes units within 6 inches can re-roll hit rolls of 1 and wound rolls of 1.');
    });
    const primarchDistance = primarch ? distanceBetween(modelPoint(root ?? unit), modelPoint(primarch)) : null;
    if (primarchDistance != null && primarchDistance <= 6)
      effects.push('marine-primarch-xiii-aura');
  }
  const rosterUnit = getBattleRosterUnit(state, unit);
  const shield = ADEPTUS_CUSTODES_DATASHEET_DETAILS['adeptus-custodes:shield-captain'].abilities.find(ability => ability.name === 'Praesidium Shield');
  const validEquipment = !['source-invalid','rules-invalid','manual-selection-required','unverified'].includes(rosterUnit?.loadoutValidation?.status);
  if (validEquipment && matches(ownDatasheet, shield) &&
      rosterUnit?.equippedWargear?.some(item => normalized(item.name) === 'praesidium shield' && item.quantity > 0)) {
    effects.push('captain-shield');
  }
  const fnp = (ownDatasheet?.abilities ?? []).flatMap(ability => {
    const match = String(ability.name ?? '').match(/^Feel No Pain ([2-6])\+$/i);
    // Conditional FNP (mortal/psychic wounds, objective range, etc.) is not general protection.
    return match && /^This (?:model|unit) has Feel No Pain [2-6]\+\.$/i.test(ability.description ?? '') ? [Number(match[1])] : [];
  });
  const memberIds = new Set(members.map(member => member.id));
  const chargedThisTurn = (state?.history ?? []).some(event => event?.type === 'charge.outcome_recorded' &&
    event.payload?.outcome === 'successful' && memberIds.has(event.payload.unitId) &&
    event.payload.turn === state.turn && (event.payload.round == null || event.payload.round === state.battle?.round));
  const rootToughness = root?.characteristics?.toughness ?? root?.profile?.characteristics?.toughness ?? getBattleUnitDatasheet(state, root)?.characteristics?.Toughness;
  const auramiteAttackers=getActiveGuardiansEffects(state,unit.id).filter(use=>use.stratagemId==='in-auramite-clad').map(use=>use.enemyUnitId);
  const vigilAttackers=getActiveGuardiansEffects(state,unit.id).filter(use=>use.stratagemId==='vigil-unending').map(use=>use.enemyUnitId);
  // Only recorded expenditures for this formation, round, turn and phase
  // affect its forecasts. A re-ready event changes readiness, not an effect
  // whose current phase has not expired.
  const activeKatahs = new Set((state.history??[]).filter(event=>
    event.type==='custodes.katah_expended' &&
    event.payload?.unitId===root?.id && event.payload.playerId===unit.ownerId &&
    event.payload.phase===state.phase && event.payload.round===state.battle?.round &&
    event.payload.turn===state.turn).map(event=>event.payload.katahName));
  const kaptaris=state.phase==='fight' && activeKatahs.has('Kaptaris');
  if (state.phase==='fight') {
    if (activeKatahs.has('Rendax')) effects.push('katah-rendax');
    if (activeKatahs.has('Dacatarai')) effects.push('katah-dacatarai');
  }
  if (state.phase==='shooting' && activeKatahs.has('Salvus') &&
      (state.activePlayer??state.battle?.activePlayerId)===unit.ownerId) effects.push('katah-salvus');
  // Moment Shackle is bearer-only and phase-scoped, even within a formation.
  const strikeDefinition=ADEPTUS_CUSTODES_DATASHEET_DETAILS['adeptus-custodes:venatari-with-kinetic-destroyers']?.abilities.find(ability=>ability.name==='Strike from the Skies');
  if(state.phase==='shooting' && unit.status==='deployed' && strikeDefinition &&
     matches(ownDatasheet,strikeDefinition) && (state.history??[]).some(event=>
       event.type==='unit.arrived_from_reserves' && event.payload?.unitId===unit.id &&
       event.payload.round===state.battle?.round && event.payload.turn===state.turn))
    effects.push('strike-from-skies');
  const shackleDefinition=ADEPTUS_CUSTODES_DATASHEET_DETAILS['adeptus-custodes:trajann-valoris']?.abilities.find(ability=>ability.name==='Moment Shackle');
  const shackleUse=unit.status==='deployed' && shackleDefinition && matches(ownDatasheet,shackleDefinition)
    ? (state.history??[]).find((event,index)=>event.type==='rules.reminder_used' &&
        matchesLionsModelHistory(state,unit.id,event.payload?.unitId,index) && event.payload.playerId===unit.ownerId &&
        event.payload.ruleId==='moment-shackle' && event.payload.contextKey===rulesContextKey(state))
    : null;
  const shackleSave=shackleUse?.payload.choice==='save';
  if(state.phase==='fight' && shackleUse?.payload.choice==='attacks') effects.push('moment-shackle-attacks');
  if (['shooting', 'fight'].includes(state?.phase) && isAdeptusCustodesKeywordUnit(state, unit)) {
    if (selectedDetachments.has("Emperor's Chosen")) effects.push('magna-imperator');
    const keywords = (getBattleUnitDatasheet(state, unit)?.keywords ?? []).map(value => String(value).toLowerCase());
    const distance = captainGeneralDistance(state, unit);
    if (!keywords.includes('monster') && !keywords.includes('vehicle') && distance != null && distance <= 6) {
      effects.push('captain-general-aura');
    }
  }
  const pendingAttachedEffects=getPendingAttachedEffects(state,{incomingAttackerId,targetId:unit.id});
  for(const entry of pendingAttachedEffects)for(const effect of entry.effects)
    if(!effects.includes(effect))effects.push(effect);
  const coverage = saboteurOwners(state, members);
  const upgradeNames=members.flatMap(member=>getUnitUpgradeNames(getBattleRosterUnit(state,member)));
  if(upgradeNames.includes('Shroud of the Hidden Blade') && getUnitUpgradeNames(ownRosterUnit).includes('Shroud of the Hidden Blade'))
    effects.push('shroud-of-the-hidden-blade');
  const objectiveEstimate = objectiveRangeEstimate(state, unit);
  return { effects, objectiveRangeEstimate: objectiveEstimate,
    ...getThreeDetachmentCombatFlags(state, unit, objectiveEstimate),
    ...(upgradeNames.includes('Not a Shell Wasted')?{notAShellWasted:true}:{}),
    ...(coverage.length ? {saboteurOwners:coverage} : {}),
    ...(ownId.startsWith('tyranids:') ? {tyranidOwner:unit.ownerId} : {}),
    ...(pendingAttachedEffects.length?{pendingAttachedEffects}:{}), chargedThisTurn, formationRootId:root?.id??unit.id, auramiteAttackers,vigilAttackers,kaptaris,temporaryInvulnerableSave:shackleSave?3:null,
    unitToughness: Number.isFinite(Number(rootToughness)) && Number(rootToughness) > 0 ? Number(rootToughness) : null,
    feelNoPain: fnp.length ? Math.min(...fnp) : 0 };
}
