import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { validateWargearLoadout } from './wargear-loadout-validation.js';
import { hydrateReviewedFixedCustodesLoadout } from './custodes-fixed-wargear.js';
import { isUserEnteredUnit } from './imported-roster-report.js';

import { isAssignedAgentUnit } from './assigned-agents.js';

const INVALID_STATUSES = new Set(['source-invalid', 'rules-invalid', 'unverified']);

function issueText(unit, fallback) {
  const errors = unit?.loadoutValidation?.errors;
  return Array.isArray(errors) && errors.length ? errors.join(' ') : fallback;
}

function invalidAssessment(unit, { reviewedRules, fallback }) {
  return Object.freeze({
    unitId: unit?.id ?? null,
    name: unit?.name ?? 'Unit',
    status: 'invalid',
    blocking: true,
    reviewedRules,
    reason: issueText(unit, fallback)
  });
}

export function assessUnitLoadoutReadiness(unit) {
  // Explicit draft-stage gate, independent of saved/imported loadout status.
  // Remove only when the complete allied gameplay integration passes acceptance.
  if (isAssignedAgentUnit(unit)) return Object.freeze({
    unitId:unit?.id??null,name:unit?.name??'Unit',status:'needs-confirmation',
    blocking:true,reviewedRules:false,reason:'Imperial Agents integration is in roster-only preview; battle use is not enabled.'
  });
  if (isUserEnteredUnit(unit)) {
    return Object.freeze({
      unitId: unit?.id ?? null,
      name: unit?.name ?? 'Unit',
      status: 'user-entered',
      blocking: false,
      reviewedRules: false,
      reason: 'User-entered unit is excluded from catalog loadout checks.'
    });
  }
  unit = hydrateReviewedFixedCustodesLoadout(unit);
  const ruleSet = getTyranidWargearRuleSet(unit?.datasheetId);
  const recordedStatus = unit?.loadoutValidation?.status ?? null;

  if (!ruleSet) {
    if (INVALID_STATUSES.has(recordedStatus)) {
      return invalidAssessment(unit, {
        reviewedRules: false,
        fallback: 'Imported equipment is unresolved or invalid and must be corrected before battle use.'
      });
    }
    if (recordedStatus === 'manual-selection-required') {
      return Object.freeze({
        unitId: unit?.id ?? null,
        name: unit?.name ?? 'Unit',
        status: 'needs-confirmation',
        blocking: true,
        reviewedRules: false,
        reason: issueText(unit, 'Confirm this unit’s combat-relevant loadout before battle use.')
      });
    }
    return Object.freeze({
      unitId: unit?.id ?? null,
      name: unit?.name ?? 'Unit',
      status: 'not-assessed',
      blocking: false,
      reviewedRules: false,
      reason: 'Reviewed selectable loadout rules are not available for this datasheet yet.'
    });
  }

  // Preserve unresolved import/validation state. A legal matched subset must not
  // erase an unmatched or otherwise unresolved selection from the source roster.
  // Manual Army Builder save replaces this status after the user explicitly
  // resolves the loadout against the reviewed rule set.
  if (INVALID_STATUSES.has(recordedStatus)) {
    return invalidAssessment(unit, {
      reviewedRules: true,
      fallback: 'The saved loadout still contains unresolved or invalid equipment. Review and save the unit loadout before battle use.'
    });
  }

  // An existing roster with an unequivocal fixed-only Tyranid loadout can
  // derive that equipment from the catalog without asking the player to
  // reselect weapons. This is not allowed for ambiguous slots or optional gear.
  if (ruleSet.coverageSource === 'local-datasheet-default-weapons' &&
      !unit?.equippedWargear?.length &&
      !INVALID_STATUSES.has(recordedStatus)) {
    return Object.freeze({
      unitId: unit?.id ?? null, name: unit?.name ?? 'Unit',
      status: 'complete', blocking: false, reviewedRules: true,
      reason: 'Fixed equipment is determined by the existing datasheet; latest official rules cross-check remains pending.'
    });
  }

  // A source-reviewed, truly weaponless datasheet (e.g. current 11e Drop Pod)
  // must not require inventing a gun selection to enter battle.
  if (ruleSet.noEquipment && !unit?.equippedWargear?.length &&
      recordedStatus !== 'manual-selection-required') {
    return Object.freeze({unitId:unit?.id??null,name:unit?.name??'Unit',
      status:'complete',blocking:false,reviewedRules:true,
      reason:'Reviewed datasheet has no equipped weapons or selectable wargear.'});
  }
  if (recordedStatus === 'manual-selection-required' || !Array.isArray(unit?.equippedWargear) || !unit.equippedWargear.length) {
    return Object.freeze({
      unitId: unit?.id ?? null,
      name: unit?.name ?? 'Unit',
      status: 'needs-confirmation',
      blocking: true,
      reviewedRules: true,
      reason: issueText(unit, 'Choose and save this unit’s actual combat-relevant wargear before battle use.')
    });
  }

  const validation = validateWargearLoadout(unit);
  if (validation.status !== 'rules-reviewed-valid') {
    return Object.freeze({
      unitId: unit?.id ?? null,
      name: unit?.name ?? 'Unit',
      status: 'invalid',
      blocking: true,
      reviewedRules: true,
      reason: validation.errors?.join(' ') || 'The selected loadout does not match the reviewed datasheet rules.'
    });
  }

  return Object.freeze({
    unitId: unit?.id ?? null,
    name: unit?.name ?? 'Unit',
    status: 'complete',
    blocking: false,
    reviewedRules: true,
    reason: 'Combat-relevant loadout is complete and legal.'
  });
}

export function assessRosterLoadoutReadiness(roster) {
  const units = Object.freeze((roster?.units ?? []).map(assessUnitLoadoutReadiness));
  const totals = units.reduce((summary, unit) => {
    summary[unit.status] = (summary[unit.status] ?? 0) + 1;
    if (unit.blocking) summary.blocking += 1;
    if (unit.reviewedRules) summary.reviewed += 1;
    return summary;
  }, { complete: 0, 'needs-confirmation': 0, invalid: 0, 'not-assessed': 0, blocking: 0, reviewed: 0 });
  return Object.freeze({
    status: totals.blocking ? 'needs-attention' : 'ready',
    battleReady: totals.blocking === 0,
    units,
    totals: Object.freeze(totals)
  });
}

export function loadoutReadinessLabel(unit) {
  const assessment = assessUnitLoadoutReadiness(unit);
  if (assessment.status === 'complete') return 'Loadout ready';
  if (assessment.status === 'needs-confirmation') return 'Loadout needs confirmation';
  if (assessment.status === 'invalid') return 'Loadout invalid';
  if (assessment.status === 'user-entered') return 'User-entered';
  return 'Loadout rules coverage pending';
}
