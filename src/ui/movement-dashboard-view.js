import { getArmyUnitReference } from './army-unit-summary.js';
import { renderRosterUnitEditor, rosterUnitEditorStylesheet } from './roster-unit-adjust.js';
import { liveUnitSymbolLabels } from './live-map-symbols.js';
import { unitDisplayLabels } from './map-unit-labels.js';
import { getUnitActivationPresentation } from '../rules/unit-activation-presentation.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';
import { partitionArmyUnitDisplayGroups, armyUnitMemberRole } from './army-unit-display-groups.js';

const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');

function characteristic(ref, ...keys) {
  const c = ref?.profile?.characteristics ?? {};
  for (const key of keys) {
    const value = c[key];
    if (value != null && value !== '') return value;
  }
  return '—';
}

function movementStatus(state, unit, action, refinement) {
  if (unit?.status === 'reserves') return 'RESERVES';
  if (unit?.status === 'destroyed') return 'DESTROYED';
  if (unit?.status === 'embarked') return 'EMBARKED';
  if (refinement?.movementType === 'advance') return 'ADVANCED';
  if (refinement?.movementType === 'fall_back') return 'FELL BACK';
  if (refinement?.movementType === 'special') return 'SPECIAL';
  if (action?.type === 'unit.stationary_recorded') return 'STATIONARY';
  if (action?.type === 'unit.advanced') return 'ADVANCED';
  if (action?.type === 'necrons.eternity_gate_recorded') return 'INGRESS';
  if (action) return 'MOVED';
  if (getUnitActivationPresentation(state, unit?.id) === 'resolved') return 'RESOLVED';
  return 'READY';
}

function ownerName(state, ownerId) {
  return state?.players?.find(player => player.id === ownerId)?.name ?? ownerId ?? '';
}

export function renderMovementRosterRail(state, {
  playerId,
  perspectivePlayerId = playerId,
  selectedUnitId = null,
  rosterView = 'mine',
  actionForUnit = () => null,
  refinementForUnit = () => null
} = {}) {
  const players = Array.isArray(state?.players) ? state.players : [];
  const myId = perspectivePlayerId ?? playerId ?? players[0]?.id ?? null;
  const opponentId = players.find(player => player.id !== myId)?.id ?? null;
  const ownerId = rosterView === 'opponent' ? opponentId : myId;
  const units = (state?.units ?? []).filter(unit => unit.ownerId === ownerId);
  const symbols = liveUnitSymbolLabels(state?.units ?? [], state);
  const labels = unitDisplayLabels(state?.units ?? [], state);
  const row = (unit, role = '') => {
    const activeArmy = unit.ownerId === playerId;
    const selectable = activeArmy && ['deployed','reserves','embarked'].includes(unit.status);
    const status = movementStatus(state, unit, actionForUnit(unit.id), refinementForUnit(unit.id));
    const selected = unit.status !== 'destroyed' && unit.id === selectedUnitId;
    const vitals = getLiveUnitVitals(state, unit);
    const wounds = (vitals.wounds ?? '—') + (Number.isFinite(vitals.startingWounds) ? '/' + vitals.startingWounds : '');
    const editor = renderRosterUnitEditor(state, unit, {enabled:state.phase === 'movement'});
    const toggle = editor ? ` data-roster-adjust-toggle="${esc(unit.id)}" aria-controls="roster-unit-editor-${esc(unit.id)}" aria-expanded="false"` : '';
    const action = selectable ? `data-move-roster-unit="${esc(unit.id)}"${toggle}` :
      editor ? toggle : `data-open-unit-details="${esc(unit.id)}"`;
    return `<div class="movement-roster__item"><div class="movement-roster__entry"><button type="button" class="movement-roster__row${selected ? ' is-selected' : ''}${unit.status === 'destroyed' ? ' is-destroyed' : ''}" ${action} aria-pressed="${selected}">
      <span class="movement-roster__token ${unit.ownerId === myId ? 'is-friendly' : 'is-opponent'}">${esc(symbols.get(unit.id) ?? 'U')}</span>
      <span class="movement-roster__identity">${role ? `<small class="movement-roster__role">${role}</small>` : ''}<strong>${esc(labels.get(unit.id) ?? unit.name ?? unit.id)}</strong><small class="movement-roster__vitals"><span>${esc(status)}${isUnitBattleShocked(unit) ? ' · BS' : ''}</span><b>W ${esc(wounds)}</b></small></span>
    </button>${selectable || editor ? `<button type="button" class="movement-roster__reference" data-open-unit-details="${esc(unit.id)}" aria-label="View ${esc(unit.name ?? unit.id)} details">ⓘ</button>` : ''}</div>
    ${editor}</div>`;
  };
  const {living,destroyed}=partitionArmyUnitDisplayGroups(state,units);
  const renderGroup=group=>group.attached
    ? `<section class="movement-roster__group" aria-label="${esc(group.name)}"><h3>Attached unit</h3>${group.members.map(unit => row(unit, armyUnitMemberRole(group, unit))).join('')}</section>`
    : row(group.root);
  const rows=living.map(renderGroup).join('')+
    (destroyed.length?'<h3 class="roster-destroyed-heading">Destroyed</h3>'+destroyed.map(renderGroup).join(''):'');
  return `${rosterUnitEditorStylesheet()}<section class="movement-roster" aria-label="Army units">
    <div class="movement-roster__tabs">
      <button type="button" data-movement-roster-view="mine" aria-pressed="${rosterView !== 'opponent'}">My Army</button>
      <button type="button" data-movement-roster-view="opponent" aria-pressed="${rosterView === 'opponent'}">Opponent</button>
    </div>
    <div class="movement-roster__list">${rows || '<p>No units to show.</p>'}</div>
  </section>`;
}

export function renderMovementSelectedUnitCard(state, unit, { action = null, refinement = null, perspectivePlayerId = null } = {}) {
  if (!unit) return `<section class="movement-selected-unit"><h2>Selected Unit</h2><p>Select one of your units on the map or in the army list.</p></section>`;
  const ref = getArmyUnitReference(state, unit);
  const symbols = liveUnitSymbolLabels(state?.units ?? [], state);
  const labels = unitDisplayLabels(state?.units ?? [], state);
  const myId = perspectivePlayerId ?? state?.players?.[0]?.id ?? state?.activePlayer ?? unit.ownerId;
  const tokenSide = unit.ownerId === myId ? 'is-friendly' : 'is-opponent';
  const stats = [
    ['M', characteristic(ref,'movement','Move')],
    ['T', characteristic(ref,'toughness','Toughness')],
    ['SV', characteristic(ref,'save','Save')],
    ['W', characteristic(ref,'wounds','Wounds')],
    ['OC', characteristic(ref,'objectiveControl','Objective Control','oc')]
  ];
  const status = movementStatus(state, unit, action, refinement);
  const battleShocked = isUnitBattleShocked(unit);
  return `<section class="movement-selected-unit" data-movement-selected-unit>
    <div class="movement-selected-unit__heading">
      <span class="movement-selected-unit__token ${tokenSide}">${esc(symbols.get(unit.id) ?? 'U')}</span>
      <span><small>SELECTED UNIT</small><strong>${esc(labels.get(unit.id) ?? unit.name ?? unit.id)}</strong><em>${esc(ownerName(state, unit.ownerId))}</em></span>
      <b>${esc(status)}${battleShocked ? ' · BS' : ''}</b>
    </div>
    <div class="movement-selected-unit__stats">${stats.map(([key,value]) => `<span><small>${key}</small><strong>${esc(value)}</strong></span>`).join('')}</div>
    <button type="button" class="movement-selected-unit__battle-shock" data-movement-battle-shock="${esc(unit.id)}" aria-pressed="${battleShocked}" aria-label="${battleShocked ? 'Clear' : 'Mark'} Battle-shock for ${esc(unit.name ?? unit.id)}">Battle-shock: ${battleShocked ? 'On' : 'Off'}</button>
  </section>`;
}


