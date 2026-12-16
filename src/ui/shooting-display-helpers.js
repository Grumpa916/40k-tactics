import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';
import { unitDisplayLabels } from './map-unit-labels.js';

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

export function ownerLabel(unit) {
  return unit?.side === "self" ? "You" : unit?.side === "opponent" ? "Opponent" : unit?.ownerName ?? "Unknown";
}

export function actionLabel(activation) {
  if (activation.actionType === "not_shoot") return "Did not shoot";
  if (activation.actionType === "unlogged") return "Result not logged";
  if (activation.actionType === "mission_action") return `Action: ${activation.missionName ?? activation.actionId ?? "Mission Action"}`;
  if (activation.actionType === "special_action") return `Special Action: ${activation.actionId ?? "Special Action"}`;
  return "Shoot";
}

export function unitButton(unit) {
  return `<button class="shoot-unit shoot-unit--${unit.side ?? "unknown"}" type="button" data-shoot-unit="${escapeHtml(unit.unitId)}">
    <strong>${escapeHtml(unit.name)}</strong><span>${escapeHtml(ownerLabel(unit))}</span><small>Tap to choose Shooting option</small>
  </button>`;
}

/* Keep identification visible in the map toolbar when the Units drawer is
 * closed and the shooting details panel is scrolled. This does not select or move
 * anything; the label is derived from the current live phase selection. */
export function renderShootingMapIdentity(state, shooterId, targetId = null) {
  const units = state?.units ?? [];
  const shooter = units.find(unit => unit.id === shooterId);
  const target = units.find(unit => unit.id === targetId);
  if (!shooter && !target) return '';
  const displayLabels = unitDisplayLabels(units,state);
  const item = (caption, unit) => {
    const displayName = displayLabels.get(unit.id) ?? unit.name ?? unit.id;
    return '<span class="combat-map-toolbar-identity__item" title="' +
      escapeHtml(caption + ': ' + displayName) + '"><small>' +
      escapeHtml(caption) + '</small><strong>' + escapeHtml(displayName) + '</strong></span>';
  };
  return '<div class="combat-map-toolbar-identity" data-shoot-map-identity aria-live="polite" aria-label="Selected unit and target">' +
    (shooter ? item(target ? 'Shooter' : 'Selected unit', shooter) : '') +
    (target ? item('Target', target) : '') + '</div>';
}

export function tabletopUnitSummary(state, unitId) {
  const unit = (Array.isArray(state?.units) ? state.units : []).find((item) => item?.id === unitId);
  if (!unit) return { unit: null, wounds: "—", models: "—", status: "" };
  const vitals = getLiveUnitVitals(state, unit);
  const wounds = vitals.wounds ?? '—';
  const models = vitals.models ?? '—';
  const status = isUnitBattleShocked(unit) ? 'Battle-shocked' : '';
  return { unit, wounds, models: String(models), status };
}

export function renderShootingHistoryRow(item, state, gameData) {
  const attacker = state.units.find((unit) => unit?.id === item.attackerId);
  const target = state.units.find((unit) => unit?.id === item.targetId);
  const allocation = item.allocationTargetId
    ? state.units.find((unit) => unit?.id === item.allocationTargetId)
    : null;
  const weapon = gameData?.weapons?.find((entry) => entry?.id === item.weaponId);
  // Event-time weapon names preserve the exact equipped profile even when a
  // saved-roster weapon ID is not present in the shared weapon catalog.
  const weaponLabel = item.weaponName || weapon?.name || item.weaponId || "Weapon";
  // An incomplete saved combat profile has no forecast; it is not a
  // modeled 0.0-damage attack. Preserve 0.0 only when genuinely computed.
  const expectedDamage = Number.isFinite(item.expectedDamage)
    ? item.expectedDamage.toFixed(1) + ' expected'
    : 'estimate unavailable';
  const result = item.targetStatusAfter === "destroyed"
    ? "Destroyed"
    : item.targetWoundsAfter == null ? `${item.actualDamage ?? item.totalDamage ?? 0} actual · ${expectedDamage}` : `${item.actualDamage ?? item.totalDamage ?? 0} actual · ${expectedDamage} · ${item.targetWoundsAfter} wounds`;
  const labels = unitDisplayLabels(state.units ?? [],state);
  const attackerLabel = labels.get(item.attackerId) ?? attacker?.name ?? item.attackerId;
  const baseTargetLabel = labels.get(item.targetId) ?? target?.name ?? item.targetId;
  const targetLabel = allocation
    ? `${baseTargetLabel} (${labels.get(item.allocationTargetId) ?? allocation.name ?? item.allocationTargetName ?? item.allocationTargetId})`
    : baseTargetLabel;
  return `<li><strong>${escapeHtml(attackerLabel)} → ${escapeHtml(targetLabel)}</strong><span>${escapeHtml(weaponLabel)} · ${escapeHtml(result)}</span></li>`;
}

