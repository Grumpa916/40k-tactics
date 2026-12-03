import { escapeHtml } from "./army-builder-html.js";
import { isUserEnteredUnit, withResolvedUnitContent } from "../rules/imported-roster-report.js";

function gearLabel(unit) {
  const rows = [];
  for (const item of unit.equippedWargear ?? []) {
    const qty = Number(item.quantity) || 1;
    rows.push((qty > 1 ? qty + "× " : "") + item.name);
  }
  for (const item of unit.unmatchedWargear ?? []) {
    const qty = Number(item.quantity) || 1;
    rows.push((qty > 1 ? qty + "× " : "") + item.sourceName);
  }
  const upgrades = (unit.unitUpgrades ?? []).map(item => item?.name ?? item).filter(Boolean);
  for (const name of upgrades) {
    if (!rows.some(row => row.toLowerCase().includes(String(name).toLowerCase()))) rows.push("Enhancement: " + name);
  }
  if (unit.importedEnhancement && !rows.some(row => row.toLowerCase().includes(String(unit.importedEnhancement).toLowerCase()))) {
    rows.push("Enhancement: " + unit.importedEnhancement);
  }
  return rows.join(", ");
}

function relationLabel(unit, units) {
  if (unit.attachedToBodyguardId) {
    const body = units.find(item => item.id === unit.attachedToBodyguardId);
    return body ? "leads " + (body.instanceLabel || body.name) : "attached leader";
  }
  const leaders = (unit.attachedLeaderIds ?? []).map(id => units.find(item => item.id === id)).filter(Boolean);
  if (leaders.length) return "led by " + leaders.map(item => item.instanceLabel || item.name).join(", ");
  return "";
}

export function formatWarhammerImportPreview(parsed) {
  const views = (parsed.roster?.units ?? []).map(unit => withResolvedUnitContent(unit, parsed.roster.units));
  const manual = views.filter(isUserEnteredUnit).length;
  const stated = parsed.declaredPoints == null ? "not stated" : parsed.declaredPoints + " stated";
  const detachments = parsed.roster?.detachments?.length
    ? parsed.roster.detachments.join(", ")
    : (parsed.roster?.detachment || "");
  const format = parsed.format === "compact" ? "Compact text" : parsed.format === "app-json" ? "40K Tactics JSON" : "Official App text";
  const items = views.map(unit => {
    const gear = gearLabel(unit);
    const relation = relationLabel(unit, views);
    return "<li>" + escapeHtml(unit.modelCount) + " × " + escapeHtml(unit.instanceLabel || unit.name) +
      " · " + escapeHtml(unit.points ?? "costs unknown") + " pts" +
      (gear ? " · " + escapeHtml(gear) : "") +
      (relation ? " · " + escapeHtml(relation) : "") +
      (unit.isWarlord ? " · Warlord" : "") +
      (isUserEnteredUnit(unit) ? " · User-entered" : "") +
      "</li>";
  }).join("");
  const skipped = parsed.skippedLines ?? [];
  const unrecognized = parsed.unrecognized ?? [];
  const block = parsed.commitBlocked && parsed.commitBlockReason && !(parsed.warnings ?? []).includes(parsed.commitBlockReason)
    ? '<p role="alert">' + escapeHtml(parsed.commitBlockReason) + "</p>" : "";
  return "<strong>" + escapeHtml(format) + " · " + views.length + " unit(s) · " + manual + " user-entered · " +
    escapeHtml(parsed.totalPoints) + " parsed / " + escapeHtml(stated) + "</strong>" +
    (detachments ? "<p>Detachments: " + escapeHtml(detachments) + "</p>" : "") +
    "<ul>" + items + "</ul>" +
    (parsed.warnings ?? []).map(warning => '<p role="alert">' + escapeHtml(warning) + "</p>").join("") +
    block +
    (unrecognized.length ? "<p>Unrecognized unit lines kept as user-entered units:</p><ul>" + unrecognized.map(line => "<li>" + escapeHtml(line) + "</li>").join("") + "</ul>" : "") +
    (skipped.length ? "<p>Skipped lines:</p><ul>" + skipped.map(line => "<li>" + escapeHtml(line) + "</li>").join("") + "</ul>" : "");
}
