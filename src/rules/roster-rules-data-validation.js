import { findArmyUnitCandidates } from "../data/army-unit-catalog.js";
import { createRulesDataRevisionStamp, getRulesDataRevisionForFaction } from "../data/rules-data-revisions.js";
import { validateWargearLoadout } from "./wargear-loadout-validation.js";
import { hydrateReviewedFixedCustodesLoadout } from "./custodes-fixed-wargear.js";
import { getUnitUpgradeCost, validateRosterUnitUpgrades } from "./custodes-unit-upgrades.js";
import { resolveBuilderUnitCost } from "./army-builder-cost.js";
import { buildImportedRosterReport, isUserEnteredUnit } from "./imported-roster-report.js";

function clone(value) {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function sameValue(a, b) {
  return String(a ?? "") === String(b ?? "");
}

/**
 * Compare a saved unit's cost with reviewed model-count options, then check
 * the resolved copy-order/wargear condition where the catalog can determine it.
 * Never guess a price when the official option depends on unresolved wargear.
 */
export function assessSavedUnitCost(candidate, unit, roster) {
  const baseCost = Number.isFinite(unit?.basePoints)?unit.basePoints:
    Number.isFinite(unit?.points)?unit.points-getUnitUpgradeCost(unit):unit?.points;
  if (unit?.points == null || !Number.isFinite(Number(baseCost)) || Number(baseCost) < 0) {
    return { status: "missing", reason: "No valid saved points cost; confirm the unit's current MFM cost." };
  }
  const options = Array.isArray(candidate?.pointsOptions) ? candidate.pointsOptions : [];
  if (!options.length) {
    return { status: "unverified", reason: "This datasheet has no reviewed points options in the local catalog." };
  }
  // These equipment-dependent prices cannot be checked by looking for the
  // saved total among *base* prices alone. Validate full equipped cost first.
  if(candidate?.officialPointsCrossCheck==='verified-december-v1.7-base-and-listed-paid-equipment'||['space-marines:terminator-assault-squad','space-marines:terminator-squad',
      'space-marines:victrix-honour-guard'].includes(candidate?.id)){
    if(candidate?.paidWargear?.length && ((unit.unmatchedWargear??[]).length || ["unverified","source-invalid","rules-invalid","manual-selection-required"].includes(unit.loadoutValidation?.status) || !(unit.equippedWargear??[]).length))
      return {status:"unverified",reason:"Confirm structured equipment choices before checking paid wargear against v1.7."};
    const priced=resolveBuilderUnitCost({...unit,pointsOptions:options},roster,unit.equippedWargear??[]);
    if(priced.points==null)return {status:"unverified",reason:priced.reason};
    const expectedTotal=priced.points+getUnitUpgradeCost(unit);
    return Number(priced.points)===Number(baseCost)&&Number(unit.points)===expectedTotal
      ? {status:"matched",reason:priced.reason}
      : {status:"mismatch",reason:"Saved "+unit.points+" pts, expected "+expectedTotal+" pts for selected wargear/copy order and upgrades."};
  }
  if (!options.some((option) =>
    Number(option.models) === Number(unit.modelCount) && Number(option.points) === Number(baseCost))) {
    return { status: "mismatch", reason: unit.modelCount + " model(s) at " + baseCost +
      " pts does not match a current catalog points option." };
  }
  const priced = resolveBuilderUnitCost({ ...unit, pointsOptions: options }, roster,
    unit.equippedWargear ?? []);
  if (priced.points != null && Number(priced.points) !== Number(baseCost)) {
    return { status: "mismatch", reason: "Saved " + baseCost + " pts, but the reviewed " +
      "unit-copy/wargear pricing option is " + priced.points + " pts (" + priced.reason + ")." };
  }
  const differentPrices = new Set(options.filter(option =>
    Number(option.models) === Number(unit.modelCount)).map(option => Number(option.points)));
  if (priced.points == null && differentPrices.size > 1) {
    return { status: "unverified", reason: "Price depends on a copy-order or weapon option (" +
      priced.reason + "); confirm against the current MFM before marking it verified." };
  }
  return { status: "matched", reason: priced.reason ?? "Reviewed catalog price matches." };
}

function refreshLoadoutValidation(unit) {
  if (!Array.isArray(unit?.equippedWargear) || !unit.equippedWargear.length) return unit.loadoutValidation ?? null;
  const reviewed = validateWargearLoadout(unit);
  if (unit.loadoutValidation?.status === "source-invalid") {
    return { ...clone(unit.loadoutValidation), reviewedRuleValidation: reviewed };
  }
  return reviewed;
}

export function assessRosterRulesData(roster) {
  const current = getRulesDataRevisionForFaction(roster?.faction);
  if (!current) return { status: "untracked", current: null, saved: roster?.rulesDataRevision ?? null, reasons: [] };
  const saved = roster?.rulesDataRevision ?? null;
  if (!saved) {
    return {
      status: "review-required",
      current,
      saved: null,
      reasons: ["This saved roster predates rules-data revision tracking and must be revalidated once before battle use."]
    };
  }
  const reasons = [];
  const report=roster?.importReport?.summary;
  if(Number(report?.pointsMismatches)>0)
    reasons.push("Saved/imported points differ from the current catalog; review and revalidate before battle.");
  if(Number(report?.pointsUnverified)>0)
    reasons.push("One or more official points costs are unresolved; confirm equipment and revalidate.");
  if (!sameValue(saved.edition, current.edition)) reasons.push(`Edition changed from ${saved.edition ?? "unknown"} to ${current.edition}.`);
  if (!sameValue(saved.factionRules?.version, current.factionRules?.version)) {
    reasons.push(`Faction Pack changed from v${saved.factionRules?.version ?? "unknown"} to v${current.factionRules?.version}.`);
  }
  if (!sameValue(saved.points?.revision, current.points?.revision)) {
    reasons.push(`Munitorum Field Manual revision changed from ${saved.points?.revision ?? "unknown"} to ${current.points?.revision}.`);
  }
  if (!sameValue(saved.catalog?.revision, current.catalog?.revision)) {
    reasons.push(`Local reviewed catalog changed from ${saved.catalog?.revision ?? "unknown"} to ${current.catalog?.revision}.`);
  }
  if (!reasons.length && sameValue(saved.revisionId, current.revisionId)) {
    return { status: "current", current, saved, reasons: [] };
  }
  if (!reasons.length) reasons.push("Rules-data revision changed and this roster should be revalidated.");
  return { status: "review-required", current, saved, reasons };
}

function attachImportReport(roster, sourceRoster, updatedAt) {
  return {
    ...roster,
    importReport: buildImportedRosterReport(sourceRoster, {
      source: "refresh",
      assessCost: assessSavedUnitCost,
      generatedAt: updatedAt
    })
  };
}

export function revalidateRosterRulesData(roster, { updatedAt = roster?.updatedAt ?? null } = {}) {
  const current = getRulesDataRevisionForFaction(roster?.faction);
  if (!current) {
    return {
      status: "untracked",
      roster: attachImportReport(clone(roster), roster, updatedAt),
      issues: [],
      warnings: ["No tracked rules revision for this faction. User-entered units were not compared to a catalog."]
    };
  }
  const candidates = new Map(findArmyUnitCandidates({ faction: roster?.faction }).map((candidate) => [candidate.id, candidate]));
  const issues = [];
  const warnings = [];
  const refreshedUnits = [];

  for (const sourceUnit of roster?.units ?? []) {
    const unit = clone(sourceUnit);
    if (isUserEnteredUnit(unit) || !unit.datasheetId) {
      refreshedUnits.push(unit);
      continue;
    }
    const candidate = candidates.get(unit.datasheetId);
    if (!candidate) {
      issues.push(`${unit.name}: datasheet ${unit.datasheetId} is not present in the current ${roster.faction} catalog.`);
      refreshedUnits.push(unit);
      continue;
    }
    const priceAssessment = assessSavedUnitCost(candidate, unit, roster);
    if (priceAssessment.status === "missing" || priceAssessment.status === "mismatch") {
      issues.push(`${unit.name}: ${priceAssessment.reason}`);
    } else if (priceAssessment.status === "unverified") {
      // Do not certify a December-priced roster whose paid equipment cost is unresolved.
      const pending=candidate.officialPointsCrossCheck=== "verified-december-v1.7-base-and-listed-paid-equipment";
      (pending?issues:warnings).push(`${unit.name}: ${priceAssessment.reason}`);
    }

    // Missing datasheets or loadout-rule coverage are reported, not silently
    // certified. These warnings do not prevent an agreed manual tabletop game.
    if (!candidate.datasheet?.characteristics || !Array.isArray(candidate.datasheet?.weapons) ||
        candidate.datasheet.weapons.length === 0) {
      warnings.push(`${unit.name}: complete combat datasheet/weapon profiles are not available in the local catalog.`);
    }
    if (candidate.officialRulesCrossCheck === "pending" || candidate.officialRulesCrossCheck == null) {
      warnings.push(`${unit.name}: official rules/points cross-check is still pending.`);
    }

    const currentWeaponNames = new Set((candidate.datasheet?.weapons ?? []).map((weapon) => String(weapon?.name ?? "").toLowerCase()));
    for (const weapon of unit.equippedWeapons ?? []) {
      if (!currentWeaponNames.has(String(weapon?.name ?? "").toLowerCase())) {
        issues.push(`${unit.name}: equipped weapon profile “${weapon?.name ?? "unknown"}” is not present in the current datasheet.`);
      }
    }

    const refreshed = {
      ...unit,
      pointsOptions: candidate.pointsOptions ?? [],
      datasheet: candidate.datasheet ? clone(candidate.datasheet) : null,
      dataSource: {
        ...(unit.dataSource ?? {}),
        status: candidate.verificationStatus,
        sourceName: candidate.sourceName,
        sourceUrl: candidate.sourceUrl,
        reviewedAt: candidate.reviewedAt ?? null,
        pointsSourceName: candidate.pointsSourceName ?? null,
        pointsSourceUrl: candidate.pointsSourceUrl ?? null,
        rulesDataRevisionId: current.revisionId,
        officialRulesCrossCheck: candidate.officialRulesCrossCheck ?? "pending"
      }
    };
    const hydrated = hydrateReviewedFixedCustodesLoadout(refreshed);
    const loadoutValidation = refreshLoadoutValidation(hydrated);
    if (loadoutValidation) hydrated.loadoutValidation = loadoutValidation;
    if (loadoutValidation?.status === "rules-invalid") {
      issues.push(`${unit.name}: selected wargear no longer passes the current reviewed loadout rules.`);
    }
    if ((unit.unmatchedWargear ?? []).length || loadoutValidation?.status === "unverified") {
      issues.push(`${unit.name}: one or more wargear selections remain unverified against current combat profiles.`);
    }
    refreshedUnits.push(hydrated);
  }

  issues.push(...validateRosterUnitUpgrades({...roster,units:refreshedUnits}));
  if (issues.length) {
    return {
      status: "review-required",
      roster: attachImportReport(clone(roster), roster, updatedAt),
      issues,
      warnings,
      current: clone(current)
    };
  }

  return {
    status: "current",
    roster: attachImportReport({
      ...clone(roster),
      units: refreshedUnits,
      rulesDataRevision: createRulesDataRevisionStamp(roster.faction),
      updatedAt
    }, roster, updatedAt),
    issues: [],
    warnings,
    current: clone(current)
  };
}
