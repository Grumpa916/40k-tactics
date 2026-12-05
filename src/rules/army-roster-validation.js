import { getEligibleBodyguards } from '../state/leader-bodyguard-attachments.js';
import { withResolvedUnitContent } from './imported-roster-report.js';
import { findRosterUnitCandidates } from "../data/army-unit-catalog.js";
import { summarizeRosterPoints } from "../state/army-roster-points-summary.js";
import { validateRosterUnitUpgrades } from "./custodes-unit-upgrades.js";
import { assessRosterDetachmentSelection, getRosterDetachmentNames } from "./roster-detachment-selection.js";
import { isUserEnteredUnit } from "./imported-roster-report.js";

import { assessAssignedAgents, isAssignedAgentUnit } from './assigned-agents.js';

const text = (value) => String(value ?? "").trim().toLowerCase();
const keywords = (unit) => (unit?.datasheet?.keywords ?? []).map(text);
const hasKeyword = (unit, value) => keywords(unit).includes(text(value));

export function validateArmyRoster(roster = {}) {
  const issues = [], warnings = [], units = Array.isArray(roster.units) ? roster.units : [];
  const candidates = new Map(findRosterUnitCandidates({ faction: roster.faction }).map((unit) => [unit.id, unit]));
  const ids = new Set(units.map((unit) => unit?.id).filter(Boolean));
  if (!text(roster.name)) issues.push("Army list needs a name.");
  if (!text(roster.faction)) issues.push("Choose a faction before using this list.");
  const detachmentNames=getRosterDetachmentNames(roster);
  if (!detachmentNames.length) warnings.push("Choose at least one detachment before battle preparation.");
  else {
    const detachmentAssessment=assessRosterDetachmentSelection(roster.faction,detachmentNames);
    issues.push(...detachmentAssessment.issues);
    if(!detachmentAssessment.tracked) warnings.push("Detachment DP costs for this faction are not loaded, so the 3 DP budget cannot be verified automatically.");
  }
  if (!Number.isFinite(roster.pointsLimit) || roster.pointsLimit <= 0) warnings.push("Set a points limit to validate the army budget.");
  issues.push(...validateRosterUnitUpgrades(roster));
  const assigned=assessAssignedAgents(roster);
  issues.push(...assigned.issues); warnings.push(...assigned.warnings);
  const summary = summarizeRosterPoints(roster);
  if (summary.overLimit) issues.push(`Army is ${Math.abs(summary.remainingPoints)} points over its ${roster.pointsLimit}-point limit.`);
  if (summary.unitsWithoutPoints) warnings.push(`${summary.unitsWithoutPoints} unit${summary.unitsWithoutPoints === 1 ? " has" : "s have"} no resolved points cost.`);
  // Imported and older saved rosters can bypass the interactive attachment picker.
  // Require both sides of each saved link to agree; never repair them implicitly.
  const byId = new Map(units.filter(unit => unit?.id).map(unit => [unit.id, unit]));
  for (const unit of units) {
    if (unit?.attachedToBodyguardId) {
      const bodyguard = byId.get(unit.attachedToBodyguardId);
      if (bodyguard && !(bodyguard.attachedLeaderIds ?? []).includes(unit.id)) {
        issues.push(`${unit.name}: attached Bodyguard does not reference this Leader.`);
      }
    }
    const leaders = unit?.attachedLeaderIds ?? [];
    if (new Set(leaders).size !== leaders.length) {
      issues.push(`${unit.name}: the same Leader is attached more than once.`);
    }
    for (const leaderId of leaders) {
      const leader = byId.get(leaderId);
      if (leader && leader.attachedToBodyguardId !== unit.id) {
        issues.push(`${unit.name}: attached Leader ${leader.name} does not reference this Bodyguard.`);
      }
    }
  }
  // Imported reciprocal links must also be legal, not merely internally
  // consistent. Validate each by removing only that link in a temporary view.
  // Unknown saved metadata is review-required; do not infer compatibility.
  for (const unit of units) {
    const parentId=unit?.attachedToBodyguardId;
    if(!parentId) continue;
    const bodyguard=byId.get(parentId);
    if(!bodyguard) continue;
    if(parentId===unit.id || bodyguard.attachedToBodyguardId ||
        (unit.attachedLeaderIds??[]).length || units.some(other=>other.attachedToBodyguardId===unit.id)) {
      issues.push(unit.name+': chained, cyclic or self Leader attachment is not legal.');
      continue;
    }
    const l=withResolvedUnitContent(unit,units);
    const b=withResolvedUnitContent(bodyguard,units);
    const reviewed=meta=>['accepted','cross-checked','source-reviewed'].includes(meta?.compatibilityReview?.status);
    if(!reviewed(l.datasheet?.leader)||!reviewed(b.datasheet?.bodyguard)){
      // A reviewed leader's explicit allow-list can reject a known wrong ID
      // even if the target has no bodyguard metadata.
      if(reviewed(l.datasheet?.leader)&&b.datasheetId&&
          !l.datasheet.leader.allowedBodyguardDatasheetIds?.includes(b.datasheetId))
        issues.push(unit.name+': saved Leader-to-Bodyguard pairing is not verified as legal.');
      else warnings.push(unit.name+': saved attachment compatibility requires source review.');
      continue;
    }
    const temporary={...roster,units:units.map(u=>u.id===unit.id?
      {...l,attachedToBodyguardId:null}:u.id===parentId?
      {...b,attachedLeaderIds:(b.attachedLeaderIds??[]).filter(id=>id!==unit.id)}:u)};
    if(!getEligibleBodyguards(temporary,unit.id).some(u=>u.id===parentId))
      issues.push(unit.name+': saved Leader-to-Bodyguard pairing or capacity is not verified as legal.');
  }
  const counts = new Map();
  for (const unit of units) {
    if (isUserEnteredUnit(unit)) continue;
    const key = unit?.datasheetId || `manual:${text(unit?.name)}`;
    counts.set(key, [...(counts.get(key) ?? []), unit]);
    if (unit?.attachedToBodyguardId && !ids.has(unit.attachedToBodyguardId)) issues.push(`${unit.name}: attached Bodyguard is missing.`);
    for (const leaderId of unit?.attachedLeaderIds ?? []) if (!ids.has(leaderId)) issues.push(`${unit.name}: attached Leader is missing.`);
  }
  for (const [key, entries] of counts) {
    const unit = entries[0], roleSource = candidates.get(key) ?? unit;
    const max = isAssignedAgentUnit(unit) && hasKeyword(roleSource, "Dedicated Transport")
      ? (roster.battleSize==='Incursion'||(!roster.battleSize&&roster.pointsLimit===1000)?4:6)
      : hasKeyword(roleSource, "Battleline") ? 6 : hasKeyword(roleSource, "Epic Hero") ? 1 : 3;
    if (entries.length > max) issues.push(`${unit.name}: ${entries.length} copies selected; this list allows at most ${max}.`);
  }
  return { status: issues.length ? "invalid" : warnings.length ? "review" : "valid", issues, warnings, summary };
}
