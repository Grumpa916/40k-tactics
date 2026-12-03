import { COMMAND_TYPES } from "../commands/game-commands.js";
import { BATTLE_SIZE_RULES } from "../engine/battle-setup-transitions.js";
import { importArmyRoster } from "../state/army-roster-import.js";
import { importWarhammerAppRoster, inferWarhammerAppFaction } from "../state/warhammer-app-roster-import.js";
import { isUserEnteredUnit } from "../rules/imported-roster-report.js";
import { ARMY_UNIT_CATALOG } from "../data/army-unit-catalog.js";
import { assessRosterLoadoutReadiness } from "../rules/roster-loadout-readiness.js";
import { hydrateReviewedFixedCustodesRoster } from "../rules/custodes-fixed-wargear.js";
import { hydrateLegacyCustodesUpgrades } from "../rules/custodes-unit-upgrades.js";
import { getRosterDetachmentNames } from "../rules/roster-detachment-selection.js";

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === "x" ? r : (r & 3 | 8)).toString(16);
  });
}

const IMPORT_FACTIONS = [...new Set(ARMY_UNIT_CATALOG.map(unit => unit.faction).filter(Boolean))].sort();

function normalizeFactionText(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function detectFaction(text) {
  const lines = String(text ?? "").split(/\r?\n/).filter(line => line.trim()).slice(0, 12);
  const ranked = new Map();
  for (const rawLine of lines) {
    const line = normalizeFactionText(rawLine);
    for (const faction of IMPORT_FACTIONS) {
      const normalized = normalizeFactionText(faction);
      const score = line === normalized ? 3 : line.startsWith(normalized + " ") ? 2 : line.includes(" " + normalized + " ") ? 1 : 0;
      if (score > (ranked.get(faction) ?? 0)) ranked.set(faction, score);
    }
  }
  const matches = [...ranked].filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]);
  return matches.length && (matches.length === 1 || matches[0][1] > matches[1][1]) ? matches[0][0] : null;
}

function rosterValue(record) {
  return record?.roster && typeof record.roster === "object" ? record.roster : record;
}

function rosterFaction(record) {
  return rosterValue(record)?.faction ?? null;
}

function resolvedRoster(record) {
  const roster = rosterValue(record);
  if (!roster || typeof roster !== "object") return null;
  return hydrateReviewedFixedCustodesRoster(hydrateLegacyCustodesUpgrades(roster));
}

/**
 * Prefer the detachments list. Fall back to the single detachment field, and
 * only then to detachmentName. Do not join those sources together.
 */
export function rosterDetachmentLabel(record) {
  const roster = rosterValue(record);
  const names = getRosterDetachmentNames(roster);
  if (names.length) return names.join(" + ");
  const named = String(roster?.detachmentName ?? "").trim();
  return named || null;
}

function rosterNeedsLoadouts(record) {
  const roster = resolvedRoster(record);
  if (!roster || !Array.isArray(roster.units)) return false;
  return !assessRosterLoadoutReadiness(roster).battleReady;
}

function blockingUnits(roster) {
  const resolved = resolvedRoster(roster);
  if (!resolved) return [];
  return assessRosterLoadoutReadiness(resolved).units.filter((unit) => unit.blocking);
}

function formatPoints(value) {
  return Number(value).toLocaleString("en-US");
}

function pointsPresentation(roster, battleSize) {
  const units = Array.isArray(roster?.units) ? roster.units : [];
  const used = units.reduce((sum, unit) => sum + (Number.isFinite(Number(unit.points)) ? Number(unit.points) : 0), 0);
  const unset = units.filter((unit) => unit.points == null).length;
  const limit = BATTLE_SIZE_RULES[battleSize]?.pointsLimit ?? null;
  const note = unset ? unset + " unit(s) still need points checked." : "";
  if (!units.length) return { text: "Not set", flag: "", className: "", note };
  if (limit == null) return { text: formatPoints(used) + " / —", flag: "", className: "", note };
  if (used > limit) return { text: formatPoints(used) + " / " + formatPoints(limit), flag: "Over limit", className: " is-over", note };
  if (used < limit) return { text: formatPoints(used) + " / " + formatPoints(limit), flag: "Under limit", className: " is-under", note };
  return { text: formatPoints(used) + " / " + formatPoints(limit), flag: "At limit", className: " is-met", note };
}

function sideLabel(player, index, count) {
  if (count === 2 && index === 0) return "Your Army";
  if (count === 2 && index === 1) return "Opponent Army";
  return player?.name || player?.id || "A side";
}

export function armySelectionAdvanceBlockReason(state) {
  const players = Array.isArray(state?.players) ? state.players : [];
  if (players.length < 2) return "Both sides need an assigned roster before preparing the game.";
  const missing = players.filter((player) => !state.armyRosters?.[player.id]?.id);
  if (!missing.length) return "";
  const names = missing.map((player) => sideLabel(player, players.indexOf(player), players.length));
  const list = names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names.at(-1);
  return "Assign a roster to " + list + " before preparing the game.";
}

export function renderSignedOutArmySelection() {
  return '<section class="army-selection army-selection--signed-out" aria-label="Army selection">' +
    '<h2>Select Armies</h2>' +
    '<p class="army-selection__message" role="status">Sign in to select saved army lists for this battle.</p>' +
    '<button type="button" class="army-selection__primary" data-setup-workspace-tab="saves">Sign in</button>' +
    '</section>';
}

/**
 * Battle-specific roster assignment. The saved roster library remains editable
 * only in Army Builder; this screen applies a saved snapshot to one battle side.
 */
export function createArmySelectionPanel(container, { store, session, canApply = true } = {}) {
  if (!container || !session || typeof session.getState !== "function") {
    throw new TypeError("A container and battle session are required.");
  }
  let records = [];
  let message = "";
  let messageTone = "";
  let loadoutError = null;
  let busyPlayerId = null;
  let destroyed = false;
  const pendingRosterIds = {};

  function sidePhrase(playerId) {
    const players = session.getState()?.players ?? [];
    const index = players.findIndex((player) => player.id === playerId);
    if (players.length === 2 && index === 0) return "your army";
    if (players.length === 2 && index === 1) return "the opponent";
    return "this side";
  }

  function disabledAttr() {
    return !canApplyNow() || busyPlayerId ? " disabled" : "";
  }

  function canApplyNow() {
    const state = session.getState();
    return canApply && state.phase === "setup" && state.battle?.status === "setup";
  }

  function importControls(playerId) {
    const disabled = disabledAttr();
    return '<details class="army-selection-card__import-list"><summary>Import a list</summary>' +
      '<label class="army-selection-card__field">Faction<select data-army-selection-warmind-faction="' + escapeHtml(playerId) + '"' + disabled + '>' +
      '<option value="">Auto-detect</option>' +
      IMPORT_FACTIONS.map((faction) => '<option value="' + escapeHtml(faction) + '">' + escapeHtml(faction) + '</option>').join("") +
      '</select></label>' +
      '<label class="army-selection-card__field">Or type a faction<input data-army-selection-warmind-faction-text="' + escapeHtml(playerId) + '"' +
      disabled + ' maxlength="80" placeholder="Necrons, Orks, Aeldari…"></label>' +
      '<label class="army-selection-card__file"><span>Choose list file</span><input type="file" accept=".json,.txt,application/json,text/plain" data-army-selection-import="' +
      escapeHtml(playerId) + '"' + disabled + '></label>' +
      '<p class="army-selection-card__hint">Use a 40K Tactics JSON export, Warmind Official App English text, or WTC compact text. Choose a faction above only if it is not detected automatically.</p>' +
      '<details class="army-selection-card__warmind"><summary>Paste a Warmind list</summary>' +
      '<p>In Warmind, share the list as Official App English text, or paste WTC compact text. Switch a non-English export to English first.</p>' +
      '<label class="army-selection-card__field">Warmind list text<textarea rows="7" data-army-selection-warmind-text="' + escapeHtml(playerId) + '"' +
      disabled + ' placeholder="Paste the shared list text here"></textarea></label>' +
      '<button type="button" class="army-selection__primary" data-army-selection-warmind-import="' + escapeHtml(playerId) + '"' +
      disabled + '>Import and assign list</button></details></details>';
  }

  function render() {
    if (destroyed) return;
    const state = session.getState();
    const players = Array.isArray(state.players) ? state.players : [];
    const battleSize = state.battleSetup?.battleSize ?? "";
    const emptyLibrary = records.length === 0;
    const sides = players.map((player, index) => {
      const roster = state.armyRosters?.[player.id] ?? null;
      const label = sideLabel(player, index, players.length);
      const selectedId = Object.hasOwn(pendingRosterIds, player.id) ? pendingRosterIds[player.id] : (roster?.id ?? "");
      const points = roster ? pointsPresentation(roster, battleSize) : null;
      const affected = loadoutError?.playerId === player.id;
      return '<article class="army-selection-card' + (affected ? " is-blocked" : "") + '" data-army-selection-side="' + escapeHtml(player.id) + '">' +
        '<h3>' + escapeHtml(label) + '</h3>' +
        (roster ? '<p class="army-selection-card__name"><strong>' + escapeHtml(roster.name ?? "Unnamed roster") + '</strong></p>' +
          '<dl><div><dt>Faction</dt><dd>' + escapeHtml(rosterFaction(roster) ?? "Not set") + '</dd></div>' +
          '<div><dt>Detachment</dt><dd>' + escapeHtml(rosterDetachmentLabel(roster) ?? "Not set") + '</dd></div>' +
          '<div><dt>Units</dt><dd>' + escapeHtml(roster.units?.length ?? 0) + '</dd></div>' +
          '<div class="army-selection-card__points' + points.className + '"><dt>Points</dt><dd>' + points.text +
          (points.flag ? ' <span class="army-selection-card__points-flag">' + points.flag + '</span>' : '') + '</dd></div></dl>' +
          (points.note ? '<p class="army-selection-card__note">' + escapeHtml(points.note) + '</p>' : '') :
          '<p class="army-selection-card__empty">No army assigned yet.</p>') +
        (affected ? '<p class="army-selection-card__alert">This list is not battle-ready.</p>' : '') +
        (emptyLibrary ? '<button type="button" class="army-selection__primary" data-setup-workspace-tab="army-builder">Open Army Builder</button>' : '') +
        '<div class="army-selection-card__roster"><label>Saved roster<select data-army-selection-roster="' + escapeHtml(player.id) + '"' +
        disabledAttr() + '><option value="">Choose a saved roster…</option>' +
        records.map((record) => '<option value="' + escapeHtml(record.id) + '"' + (record.id === selectedId ? " selected" : "") + '>' +
          escapeHtml(record.name) + ' · ' + escapeHtml(rosterFaction(record) ?? "Faction not set") + ' · ' +
          escapeHtml(rosterDetachmentLabel(record) ?? "Detachment not set") +
          (rosterNeedsLoadouts(record) ? " — needs loadouts" : "") + '</option>').join("") +
        '</select></label>' +
        (roster ? '<button type="button" data-army-selection-clear="' + escapeHtml(player.id) + '"' + disabledAttr() + '>Clear</button>' : '') +
        '</div>' +
        importControls(player.id) +
        '</article>';
    }).join("");
    const sizeMarkup = '<section class="army-selection__battle-size"><label>Battle size<select data-battle-size' + (!canApplyNow() ? " disabled" : "") + '>' +
      '<option value="">Choose battle size…</option>' +
      '<option value="incursion"' + (battleSize === "incursion" ? " selected" : "") + '>Incursion · 1,000 points</option>' +
      '<option value="strike_force"' + (battleSize === "strike_force" ? " selected" : "") + '>Strike Force · 2,000 points</option>' +
      '</select></label></section>';
    const errorMarkup = loadoutError
      ? '<div class="army-selection__error" role="alert" data-army-selection-error><p><span class="army-selection__error-icon" aria-hidden="true">!</span> <strong>' +
        escapeHtml(loadoutError.rosterName) + '</strong> is not battle-ready. Resolve these units before assigning it.</p><ul>' +
        loadoutError.units.map((unit) => '<li><strong>' + escapeHtml(unit.name) + '</strong> — ' + escapeHtml(unit.reason) + '</li>').join("") +
        '</ul><button type="button" class="army-selection__primary" data-setup-workspace-tab="army-builder" data-army-builder-roster="' +
        escapeHtml(loadoutError.rosterId) + '">Fix in Army Builder</button></div>'
      : "";
    container.innerHTML = '<section class="army-selection" aria-label="Army selection">' +
      '<header class="army-selection__heading"><h2>Select Armies</h2>' +
      '<button type="button" data-army-selection-refresh' + (busyPlayerId ? " disabled" : "") + '>Refresh saved lists</button></header>' +
      sizeMarkup +
      '<p class="army-selection__message' + (messageTone === "error" ? " is-error" : "") + '" role="' + (messageTone === "error" ? "alert" : "status") + '">' + escapeHtml(message) + '</p>' +
      errorMarkup +
      '<div class="army-selection__sides">' + sides + '</div></section>';
    if (loadoutError) container.querySelector?.("[data-army-selection-error]")?.scrollIntoView?.({ block: "nearest" });
  }

  async function refresh() {
    try {
      if (!store || typeof store.list !== "function") throw new Error("Sign in to access saved army lists.");
      const listed = await store.list();
      records = await Promise.all((Array.isArray(listed) ? listed : []).map(async (record) => {
        if (record?.roster || !record?.id || typeof store.load !== "function") return record;
        try {
          const loaded = await store.load(record.id);
          return loaded?.roster ? { ...record, roster: loaded.roster } : record;
        } catch {
          return record;
        }
      }));
      message = records.length ? "" : "No saved lists found. Open Army Builder to create your first list.";
      messageTone = "";
    } catch (error) {
      message = error?.message ?? String(error);
      messageTone = "error";
    }
    render();
  }

  async function assignResolvedRoster(playerId, roster) {
    pendingRosterIds[playerId] = roster.id;
    const blockers = blockingUnits(roster);
    if (blockers.length) {
      loadoutError = {
        playerId,
        rosterId: roster.id,
        rosterName: roster.name || "This list",
        units: blockers.map((unit) => ({ name: unit.name || "Unit", reason: unit.reason }))
      };
      message = "";
      messageTone = "";
      return false;
    }
    session.dispatch({ type: COMMAND_TYPES.APPLY_ARMY_ROSTER_TO_BATTLE, payload: { roster, playerId } });
    if (loadoutError?.playerId === playerId) loadoutError = null;
    return true;
  }

  async function assignImportedRoster(playerId, buildRoster) {
    if (busyPlayerId) return;
    busyPlayerId = playerId;
    message = "Importing list…";
    messageTone = "";
    render();
    try {
      if (!store || typeof store.save !== "function") throw new Error("Sign in to save and use imported lists.");
      const { roster, detail = "" } = await buildRoster();
      if (!roster?.id || !Array.isArray(roster.units)) throw new Error("The imported list did not produce a usable roster.");
      await store.save({ roster });
      records = [{ id: roster.id, name: roster.name, roster }, ...records.filter((record) => record.id !== roster.id)];
      const assigned = await assignResolvedRoster(playerId, roster);
      if (assigned) message = detail || "Imported “" + roster.name + "”, saved it, and assigned it to " + sidePhrase(playerId) + ".";
    } catch (error) {
      message = error?.message ?? String(error);
      messageTone = "error";
    } finally {
      busyPlayerId = null;
      render();
    }
  }

  function importTextRoster(text, faction, name) {
    const selectedFaction = faction || inferWarhammerAppFaction(text) || detectFaction(text);
    if (!selectedFaction) throw new Error("Choose the list faction; it could not be detected from the shared text.");
    const timestamp = new Date().toISOString();
    const parsed = importWarhammerAppRoster({
      text, faction: selectedFaction, name: name || "Warmind — " + selectedFaction,
      id: newId(), createdAt: timestamp, updatedAt: timestamp
    });
    if (parsed.commitBlocked) throw new Error(parsed.commitBlockReason);
    const roster = parsed.roster;
    roster.notes = "Imported from Warmind's Official App text export. Original text is preserved below for review.\n\n" + text;
    for (const unit of roster.units) {
      if (unit.dataSource) unit.dataSource.rosterImport = "warmind-text";
    }
    const manual = roster.units.filter(isUserEnteredUnit).length;
    const warningCount = (parsed.warnings?.length ?? 0) + manual;
    const detail = warningCount
      ? "Imported " + roster.units.length + " units from Warmind (" + manual + " user-entered). Review the saved import report."
      : "Imported " + roster.units.length + " units from Warmind, saved the list, and assigned it.";
    return { roster, detail };
  }

  async function importRosterFile(file, playerId, faction = "") {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      message = "This file is over 5 MB. Choose a smaller roster export.";
      messageTone = "error";
      render();
      return;
    }
    const text = await file.text();
    const timestamp = new Date().toISOString();
    const isJson = /\.json$/i.test(file.name) || text.trimStart().startsWith("{");
    const name = file.name.replace(/\.(?:json|txt)$/i, "").replace(/[-_]+/g, " ").trim();
    await assignImportedRoster(playerId, async () => {
      if (isJson) {
        const roster = importArmyRoster(text, newId, timestamp);
        if (!String(roster.name ?? "").trim()) roster.name = name || "Imported list";
        return { roster };
      }
      return importTextRoster(text, faction, name ? "Warmind — " + name : "");
    });
  }

  async function applySavedRoster(playerId, rosterId) {
    if (busyPlayerId) return;
    busyPlayerId = playerId;
    message = "Loading roster…";
    messageTone = "";
    render();
    try {
      const result = await store.load(rosterId);
      if (!result?.roster) throw new Error("The selected saved roster could not be loaded.");
      const assigned = await assignResolvedRoster(playerId, result.roster);
      if (assigned) {
        message = "Roster assigned to " + sidePhrase(playerId) + ".";
        messageTone = "";
      }
    } catch (error) {
      message = error?.message ?? String(error);
      messageTone = "error";
    } finally {
      busyPlayerId = null;
      render();
    }
  }

  async function handleChange(event) {
    const fileInput = event.target?.closest?.("[data-army-selection-import]");
    if (fileInput && container.contains(fileInput)) {
      const file = fileInput.files?.[0];
      const playerId = fileInput.getAttribute("data-army-selection-import");
      if (!file || busyPlayerId) return;
      const typed = container.querySelector('[data-army-selection-warmind-faction-text="' + playerId + '"]')?.value?.trim() ?? "";
      const selected = container.querySelector('[data-army-selection-warmind-faction="' + playerId + '"]')?.value ?? "";
      await importRosterFile(file, playerId, typed || selected);
      fileInput.value = "";
      return;
    }
    const rosterSelect = event.target?.closest?.("[data-army-selection-roster]");
    if (rosterSelect && container.contains(rosterSelect)) {
      const playerId = rosterSelect.getAttribute("data-army-selection-roster");
      const rosterId = rosterSelect.value ?? "";
      pendingRosterIds[playerId] = rosterId;
      if (!rosterId) {
        message = "Choose a saved roster for this side first.";
        messageTone = "error";
        render();
        return;
      }
      await applySavedRoster(playerId, rosterId);
      return;
    }
    const select = event.target?.closest?.("[data-battle-size]");
    if (!select || !container.contains(select)) return;
    try {
      session.dispatch({ type: COMMAND_TYPES.SET_BATTLE_SIZE, payload: { battleSize: select.value || null } });
      message = select.value ? "Battle size saved for this battle." : "Choose the agreed battle size.";
      messageTone = "";
    } catch (error) {
      message = error?.message ?? String(error);
      messageTone = "error";
    }
    render();
  }

  async function handleClick(event) {
    const clearButton = event.target?.closest?.("[data-army-selection-clear]");
    const refreshButton = event.target?.closest?.("[data-army-selection-refresh]");
    const warmindButton = event.target?.closest?.("[data-army-selection-warmind-import]");
    if (!clearButton && !refreshButton && !warmindButton) return;
    if (!container.contains(clearButton ?? refreshButton ?? warmindButton)) return;
    if (warmindButton) {
      const playerId = warmindButton.getAttribute("data-army-selection-warmind-import");
      const text = container.querySelector('[data-army-selection-warmind-text="' + playerId + '"]')?.value ?? "";
      const typed = container.querySelector('[data-army-selection-warmind-faction-text="' + playerId + '"]')?.value?.trim() ?? "";
      const selected = container.querySelector('[data-army-selection-warmind-faction="' + playerId + '"]')?.value ?? "";
      const faction = typed || selected;
      if (!text.trim()) {
        message = "Paste the Warmind Official App text export first.";
        messageTone = "error";
        render();
        return;
      }
      await assignImportedRoster(playerId, () => importTextRoster(text, faction, ""));
      return;
    }
    if (refreshButton) {
      await refresh();
      return;
    }
    const playerId = clearButton.getAttribute("data-army-selection-clear");
    try {
      session.dispatch({ type: COMMAND_TYPES.CLEAR_ARMY_ROSTER_FROM_BATTLE, payload: { playerId } });
      delete pendingRosterIds[playerId];
      if (loadoutError?.playerId === playerId) loadoutError = null;
      message = "Roster cleared from this battle side.";
      messageTone = "";
    } catch (error) {
      message = error?.message ?? String(error);
      messageTone = "error";
    }
    render();
  }

  container.addEventListener?.("click", handleClick);
  container.addEventListener?.("change", handleChange);
  const unsubscribe = session.subscribe?.(render) ?? (() => {});
  void refresh();
  return {
    refresh,
    destroy() {
      destroyed = true;
      unsubscribe();
      container.removeEventListener?.("click", handleClick);
      container.removeEventListener?.("change", handleChange);
    }
  };
}
