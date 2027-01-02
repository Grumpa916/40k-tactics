import { getBattleUnitDatasheet, getCombatFormationRoot, getCombatFormationMembers } from './battle-unit-reference.js';
import { getRosterDetachmentNames, isAdeptusCustodesFaction } from './roster-detachment-selection.js';
import { getLiveUnitPosition } from './spatial-context.js';

const has = (sheet, key) => (sheet?.keywords ?? []).some(value => String(value).toLowerCase() === key.toLowerCase());
export function hasThreeDetachment(state, playerId, name) {
  const roster = state.armyRosters?.[playerId];
  return Boolean(roster && isAdeptusCustodesFaction(roster.faction) && getRosterDetachmentNames(roster).includes(name));
}
export function isTrustedFormation(state, unit) {
  return getCombatFormationMembers(state, unit).some(member => member.status === 'deployed' && has(getBattleUnitDatasheet(state, member), 'Trusted Sentinel'));
}
export function getDreadfulFoe(state, playerId) {
  if (!hasThreeDetachment(state, playerId, 'Auric Champions')) return null;
  const event = (state.history ?? []).findLast(event => event.type === 'custodes.dreadful_foe_selected' && event.payload?.playerId === playerId);
  // Turns alternate between two players. The next Command phase for this
  // player begins two turns after selection, even if no new foe is chosen.
  if (!event || !Number.isInteger(event.payload?.turn) || state.turn >= event.payload.turn + 2) return null;
  const target = state.units?.find(unit => unit.id === event.payload.targetId);
  return target?.status === 'deployed' ? target : null;
}
export function getThreeDetachmentCombatFlags(state, unit, objectiveRangeEstimate) {
  const root = getCombatFormationRoot(state, unit) ?? unit;
  const sheet = getBattleUnitDatasheet(state, unit);
  const keys = sheet?.keywords ?? [];
  const character = keys.some(key => String(key).toLowerCase() === 'character');
  const aquilan = hasThreeDetachment(state, unit.ownerId, 'Aquilan Shield') &&
    has(sheet, 'Adeptus Custodes') && !has(sheet,'Monster') && !has(sheet,'Vehicle');
  const dreadfulFor = (state.players ?? []).filter(player =>
    getDreadfulFoe(state, player.id)?.id === root.id).map(player => player.id);
  const uses = (state.history ?? []).filter(event => event.type === 'custodes.detachment_stratagem_used' &&
    event.payload?.unitId === root.id && event.payload?.round === state.battle?.round &&
    event.payload?.turn === state.turn && (event.payload?.phase === state.phase || event.payload?.stratagemId==='manoeuvre-and-fire')).map(event => event.payload.stratagemId);
  return {
    ...(character && hasThreeDetachment(state, unit.ownerId, 'Auric Champions') ? {auricChampionCharacter:true} : {}),
    ...(dreadfulFor.length ? {dreadfulFoeFor:dreadfulFor} : {}),
    ...(aquilan && objectiveRangeEstimate === 'estimated-within' ? {gildedGuardiansObjective:true} : {}),
    ...(uses.includes('avenge-the-fallen') && !character ? {avengeTheFallen:true} : {}),
    ...(uses.includes('tip-of-the-talon') ? {tipOfTheTalon:true} : {}),
    ...(uses.includes('manoeuvre-and-fire') ? {manoeuvreAndFire:true} : {})
  };
}
