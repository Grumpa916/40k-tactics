import { setNecronEnhancement } from '../rules/necron-murdermind.js';
import { importDetectedArmyList, detectArmyListFormat, inferWarhammerAppFaction } from "../state/warhammer-app-roster-import.js";
import { formatWarhammerImportPreview } from "./warhammer-import-preview.js";
import { isUserEnteredUnit } from "../rules/imported-roster-report.js";
import { renderArmyBuilder, renderCatalogResults } from "./army-builder-view.js";
import { renderUnitDetails } from "./army-unit-details.js";
import { detachmentOptions } from "./army-builder-options.js";
import { createArmyRoster, duplicateArmyRoster, remapRosterUnitIds, removeUnitFromRoster } from "../state/army-roster-library.js";
import { findArmyUnitCandidates } from "../data/army-unit-catalog.js";
import { createRulesDataRevisionStamp } from "../data/rules-data-revisions.js";
import { getTyranidWargearRuleSet } from "../data/tyranid-wargear-rules.js";
import { assessRosterRulesData, revalidateRosterRulesData } from "../rules/roster-rules-data-validation.js";
import { attachLeaderToBodyguard, detachLeaderFromBodyguard } from "../state/leader-bodyguard-attachments.js";
import { resolveInitialUnitPoints } from "../state/army-roster-unit-costs.js";
import { buildManualWargearLoadout } from "../rules/wargear-loadout-validation.js";
import { hydrateReviewedFixedCustodesLoadout, hydrateReviewedFixedCustodesRoster } from "../rules/custodes-fixed-wargear.js";
import { normalizeRosterDetachmentSelection, getRosterDetachmentNames, assessRosterDetachmentSelection } from "../rules/roster-detachment-selection.js";
import { setMoritoiUpgrade, validateRosterUnitUpgrades, hydrateLegacyCustodesUpgrades } from "../rules/custodes-unit-upgrades.js";
import { createArmyUnitEditorController } from "./army-unit-editor-controller.js";
import { setTyranidEnhancement } from '../rules/tyranid-enhancements.js';
import { setSpaceMarineEnhancement } from '../rules/space-marines-enhancements.js';

function inferFactionForText(text) {
  const faction = inferWarhammerAppFaction(text);
  if (!faction) throw new Error("Choose the list faction; it could not be detected from the pasted text.");
  return faction;
}
function importFaction(values) {
  const selected = String(values.faction ?? "").trim();
  const other = String(values.otherFaction ?? "").trim();
  if (selected === "__other__") {
    if (!other) throw new Error("Type the faction name for an unlisted army.");
    return other;
  }
  return selected;
}
function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === "x" ? r : (r & 3 | 8)).toString(16);
  });
}
function now() { return new Date().toISOString(); }
function unitWithNickname(unit, nickname) {
  const text = String(nickname ?? "").trim().replace(/\s+/g, " ").slice(0, 40).trim();
  const next = { ...unit };
  if (text) next.nickname = text;
  else delete next.nickname;
  return next;
}
function pendingManualWargearValidation(ruleSet) {
  if (!ruleSet) return null;
  return {
    status: "manual-selection-required",
    reviewedRules: true,
    source: "manual-army-builder",
    sourceName: ruleSet.sourceName,
    sourceUrl: ruleSet.sourceUrl,
    reviewedAt: ruleSet.reviewedAt,
    errors: ["Choose and save this unit's actual wargear before using combat advice."]
  };
}

/** Small-screen-friendly CRUD UI for the reusable roster library. */
export function createArmyRosterPanel(container, { store, players = [], onApplyRoster = null, canApply = true } = {}) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("A browser container is required.");
  for (const method of ["save", "list", "load", "remove"]) {
    if (typeof store?.[method] !== "function") throw new TypeError("A roster store with save, list, load, and remove is required.");
  }
  let records = [];
  const rosterCache = new Map();
  let selectedId = "";
  let current = null;
  let message = "";
  let unitSearch = "";
  let openUnitDetailId = "";
  let busy = false;
  let destroyed = false;

  let page = "library";
  let openToken = 0;
  let category = "";
  let sort = "name";
  let fits = false;
  let includeLegends = false;
  let previewId = "";
  let portraitPane = "roster";
  let unitDirty = false;
  let detachmentDraft = null;
  let catalogExpanded = false;
  let rosterBadge = false;
  const unitEditor=createArmyUnitEditorController(container,{
    getUnit:()=>current?.units?.find(unit=>unit.id===openUnitDetailId),getRoster:()=>current,render:()=>render({scope:"detail"})
  });
  function paneKind(element) {
    const className = String(element?.className ?? "");
    if (className.includes("ab-detail-pane")) return "detail";
    if (className.includes("ab-browser")) return "catalog";
    if (className.includes("ab-roster")) return "roster";
    return "";
  }
  function focusKey(element) {
    if (!element?.tagName) return "";
    const parts = [element.tagName];
    for (const attr of element.attributes ?? []) {
      if (attr.name.startsWith("data-") || attr.name === "aria-label" || attr.name === "name" || attr.name === "type") {
        parts.push(attr.name + "=" + attr.value);
      }
    }
    if (parts.length === 1) parts.push("text=" + String(element.textContent ?? "").trim().slice(0, 80));
    return parts.join("\n");
  }
  function captureView() {
    const doc = container.ownerDocument;
    const view = { panes: [], windowX: 0, windowY: 0, docTop: 0, docLeft: 0, focus: null, selectionStart: null, selectionEnd: null };
    const win = doc?.defaultView;
    if (win) { view.windowX = win.scrollX || 0; view.windowY = win.scrollY || 0; }
    const scrolling = doc?.scrollingElement;
    if (scrolling) { view.docTop = scrolling.scrollTop || 0; view.docLeft = scrolling.scrollLeft || 0; }
    if (typeof container.querySelectorAll === "function") {
      for (const element of container.querySelectorAll(".ab-roster, .ab-browser, .ab-detail-pane")) {
        const kind = paneKind(element);
        if (kind) view.panes.push({ kind, scrollTop: element.scrollTop || 0, scrollLeft: kind === "roster" ? 0 : element.scrollLeft || 0 });
      }
    }
    const active = doc?.activeElement;
    if (active && active !== doc.body && active !== doc.documentElement && container.contains?.(active)) {
      view.focus = focusKey(active);
      if (Number.isInteger(active.selectionStart)) {
        view.selectionStart = active.selectionStart;
        view.selectionEnd = active.selectionEnd;
      }
    }
    return view;
  }
  function applyView(view) {
    if (!view) return;
    const doc = container.ownerDocument;
    const win = doc?.defaultView;
    if (win && (view.windowX || view.windowY)) win.scrollTo?.(view.windowX, view.windowY);
    const scrolling = doc?.scrollingElement;
    if (scrolling) {
      if (view.docTop) scrolling.scrollTop = view.docTop;
      if (view.docLeft) scrolling.scrollLeft = view.docLeft;
    }
    if (typeof container.querySelectorAll === "function") {
      const panes = [...container.querySelectorAll(".ab-roster, .ab-browser, .ab-detail-pane")];
      for (const saved of view.panes) {
        const element = panes.find(item => paneKind(item) === saved.kind);
        if (!element) continue;
        element.scrollTop = saved.scrollTop;
        element.scrollLeft = saved.kind === "roster" ? 0 : saved.scrollLeft;
      }
      if (view.focus) {
        const match = [...container.querySelectorAll("button, input, select, textarea, summary")].find(element => focusKey(element) === view.focus);
        if (match && doc?.activeElement !== match) {
          try { match.focus?.({ preventScroll: true }); }
          catch { match.focus?.(); }
          if (Number.isInteger(view.selectionStart) && typeof match.setSelectionRange === "function") {
            try { match.setSelectionRange(view.selectionStart, view.selectionEnd); } catch { /* Some number inputs reject a range. */ }
          }
        }
      }
    }
  }
  let restoreToken = 0;
  function detailsKey(element, index) {
    const summary = element.querySelector?.("summary");
    const text = String(summary?.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
    return index + ":" + text;
  }
  function captureOpenDetails(root = container) {
    if (typeof root?.querySelectorAll !== "function") return [];
    return [...root.querySelectorAll("details")].map((element, index) => ({
      key: detailsKey(element, index), open: Boolean(element.open)
    })).filter((item) => item.open);
  }
  function restoreOpenDetails(root, saved) {
    if (!saved?.length || typeof root?.querySelectorAll !== "function") return;
    const wanted = new Set(saved.map((item) => item.key));
    [...root.querySelectorAll("details")].forEach((element, index) => {
      if (wanted.has(detailsKey(element, index))) element.open = true;
    });
  }
  function builderState() {
    return {records, current, unitDraft:unitEditor.getDraft(current?.units?.find(unit=>unit.id===openUnitDetailId)), page, busy, message, unitSearch, category, sort, fits, includeLegends, previewId, openUnitDetailId, portraitPane, players, canApply, onApplyRoster, unitDirty, catalogExpanded, rosterBadge, detachmentDraft};
  }
  function scheduleViewRestore(view, token) {
    const win = container.ownerDocument?.defaultView;
    if (typeof queueMicrotask === "function") queueMicrotask(() => { if (token === restoreToken) view.after = captureView(); });
    if (typeof win?.requestAnimationFrame === "function") win.requestAnimationFrame(() => {
      if (destroyed || token !== restoreToken) return;
      applyView(view.after || view);
    });
  }
  function patchDetailPane(view, openDetails) {
    const host = container.querySelector?.(".ab-detail-pane");
    const draft = unitEditor.getDraft(current?.units?.find(unit => unit.id === openUnitDetailId));
    if (!host || !draft || !("innerHTML" in host)) return false;
    const paneDetails = captureOpenDetails(host);
    host.innerHTML = renderUnitDetails(draft, { current, busy, editable: true, dirty: unitDirty });
    restoreOpenDetails(host, paneDetails.length ? paneDetails : openDetails);
    applyView(view);
    scheduleViewRestore(view, restoreToken);
    return true;
  }
  function render(options = {}) {
    if (destroyed) return;
    if (options.scope === "detail") unitDirty = true;
    const view = captureView();
    const openDetails = captureOpenDetails();
    const token = ++restoreToken;
    if (options.scope === "detail" && patchDetailPane(view, openDetails)) return;
    container.innerHTML = renderArmyBuilder(builderState());
    restoreOpenDetails(container, openDetails);
    applyView(view);
    // Edits replace the focused control. Safari then scrolls the pane to the
    // top on the next frame. Re-apply whatever position the caller left after
    // this turn, including an intentional jump when a unit is first opened.
    scheduleViewRestore(view, token);
  }
  async function openRoster(id) {
    if (!id || destroyed) return;
    const token = ++openToken;
    try {
      selectedId = id;
      current = await loadRosterWithFixedWargear(id);
      if (token !== openToken || destroyed) return;
      page = "editor";
      detachmentDraft = null;
      openUnitDetailId = "";
      portraitPane = "roster";
      message = "Opened this list in Army Builder.";
    } catch (error) {
      if (token !== openToken || destroyed) return;
      message = error?.message ?? String(error);
    }
    render();
  }
  async function loadRosterWithFixedWargear(id) {
    const original=(await store.load(id)).roster;
    const hydrated=hydrateReviewedFixedCustodesRoster(hydrateLegacyCustodesUpgrades(original));
    // Persist one-time fixed equipment reconciliation. Preserve explicit
    // weapons, invalid source imports, and user-selected optional gear.
    if(hydrated!==original)await store.save({id:hydrated.id,roster:hydrated});
    return hydrated;
  }
  async function refresh() {
    const token = openToken;
    try {
      records = await store.list();
      if (token !== openToken || destroyed) return;
      if (current) rosterCache.set(current.id, current);
      records = await Promise.all(records.map(async record => {
        if (!rosterCache.has(record.id)) {
          try { rosterCache.set(record.id, hydrateReviewedFixedCustodesRoster(hydrateLegacyCustodesUpgrades((await store.load(record.id)).roster))); } catch { /* A card can still open and report its load error. */ }
        }
        return {...record, roster:rosterCache.get(record.id)};
      }));
      if (token !== openToken || destroyed) return;
      if (!records.some((r) => r.id === selectedId)) { selectedId = ""; current = null; }
    } catch (error) { if (token === openToken) message = error?.message ?? String(error); }
    if (token !== openToken || destroyed) return;
    render();
  }
  async function action(fn, success) {
    if (busy || destroyed) return;
    busy = true; message = "Working…"; render();
    try { await fn(); message = typeof success === "function" ? success() : success; }
    catch (error) { message = error?.message ?? String(error); }
    finally { busy = false; }
    await refresh();
  }
  function formValues(form) { return Object.fromEntries(new FormData(form).entries()); }
  async function handleSubmit(event) {
    const form = event.target?.closest?.("[data-roster-create], [data-roster-unit], [data-warhammer-import]");
    if (!form || !container.contains(form)) return;
    event.preventDefault();
    const values = formValues(form);
    if (form.matches("[data-roster-unit]") && !String(values.manualUnitName ?? "").trim()) {
      event.stopPropagation();
      message = "Choose a catalog unit above, or enter a manual unit name.";
      render();
      return;
    }
    if (form.matches("[data-warhammer-import]")) {
      let importedSummary="Army list imported and saved.";
      await action(async()=>{
        const format=detectArmyListFormat(values.rosterText);
        const faction=format==="app-json"?null:importFaction(values);
        const timestamp=now();
        const imported=importDetectedArmyList({text:values.rosterText,faction,name:values.rosterName,pointsLimit:values.pointsLimit===""?null:Number(values.pointsLimit),id:newId(),createdAt:timestamp,updatedAt:timestamp,createId:newId});
        if(imported.commitBlocked) throw new Error(imported.commitBlockReason);
        if(imported.unrecognized.length && values.acknowledgeUnmatched!=="yes") throw new Error("Review the user-entered units below, then confirm they should be saved with this list.");
        const hydrated=hydrateReviewedFixedCustodesRoster(imported.roster);
        await store.save({roster:hydrated}); selectedId=hydrated.id; current=await loadRosterWithFixedWargear(selectedId); page="editor";
        const manual=imported.roster.units.filter(isUserEnteredUnit).length;
        const report=imported.importReport?.summary;
        importedSummary=`${imported.roster.units.length} units imported${manual?`, ${manual} user-entered`:""}. ${report?`${report.deduped} shared-content reference(s). `:""}${imported.unrecognized.length?imported.unrecognized.length+" unmatched line(s) were kept as user-entered units.":"Import report saved with the list."}`;
      }, ()=>importedSummary); return;
    }
    if (form.matches("[data-roster-create]")) {
      await action(async () => {
        const timestamp = now();
        const initialDetachment=(values.detachment === "__custom__" ? values.customDetachment : values.detachment)?.trim() || null;
        const roster = createArmyRoster({
          id: newId(), name: values.rosterName, faction: values.faction || null,
          detachment: initialDetachment, detachments: initialDetachment?[initialDetachment]:[],
          pointsLimit: values.pointsLimit === "" ? null : Number(values.pointsLimit),
          units: [], rulesDataRevision: createRulesDataRevisionStamp(values.faction), createdAt: timestamp, updatedAt: timestamp
        });
        await store.save({ roster });
        selectedId = roster.id;
        current = await loadRosterWithFixedWargear(roster.id); page = "editor";
      }, "Roster created and saved.");
      return;
    }
    await action(async () => {
      if (!current) throw new Error("Open a roster before adding units.");
      const updatedAt = now();
      const updated = { ...current, units: [...current.units, {
        id: newId(), name: String(values.manualUnitName).trim(), modelCount: Math.max(1, Number(values.modelCount) || 1), points: null, notes: "", datasheet: null,
        datasheetId: null, dataSource: { status: "manual-entry" }
      }], updatedAt };
      await store.save({ id: updated.id, roster: updated });
      current = updated;
    }, "Unit added and roster saved.");
  }
  function confirmLeaveDirty() {
    if (!unitDirty && detachmentDraft === null) return true;
    const ask = container.ownerDocument?.defaultView?.confirm;
    if (typeof ask !== "function") return true;
    return ask(detachmentDraft !== null ? "Discard unsaved detachment changes?" : "This unit has unsaved changes. Leave without saving them?");
  }
  function nativeControlClick(event) {
    // The editor section itself carries data-portrait-pane for layout. A click
    // on a field, select, radio, or disclosure must not be treated as a tab
    // press: replacing the pane on pointerup closes pickers, drops focus, and
    // throws away <details open> before the browser can apply it.
    const node = event.target?.closest?.("summary, input, select, textarea, option, label");
    if (!node || !container.contains(node)) return false;
    return !event.target?.closest?.("button, a");
  }
  async function handleClick(event) {
    if (nativeControlClick(event)) return;
    if(!busy&&unitEditor.handleClick(event))return;
    const button = event.target?.closest?.("[data-builder-page], [data-preview-unit], [data-builder-browse], [data-toggle-catalog], [data-points-preset], [data-roster-import], [data-roster-export], [data-roster-load], [data-roster-rename], [data-roster-duplicate], [data-roster-delete], [data-roster-save], [data-remove-unit], [data-roster-apply], [data-add-catalog-unit], [data-save-points-limit], [data-save-unit], [data-view-unit-detail], [data-close-unit-detail], [data-attach-leader], [data-detach-leader], [data-save-detachment], [data-edit-detachments], [data-cancel-detachments], [data-revalidate-rules], [data-refresh-roster-data], button[data-portrait-pane]");
    if (!button || !container.contains(button) || busy) return;
    if (button.matches("[data-toggle-catalog]")) { catalogExpanded = !catalogExpanded; render(); return; }
    if (button.matches("[data-portrait-pane]")) {
      const nextPane = button.getAttribute("data-portrait-pane") || "roster";
      if (nextPane !== "detail" && openUnitDetailId && !confirmLeaveDirty()) return;
      portraitPane = nextPane;
      if (portraitPane === "roster") rosterBadge = false;
      render();
      return;
    }
    if (button.matches("[data-builder-page]")) { if (!confirmLeaveDirty()) return; detachmentDraft = null; page = button.getAttribute("data-builder-page"); unitDirty = false; render(); return; }
    if (button.matches("[data-preview-unit]")) { if (openUnitDetailId && !confirmLeaveDirty()) return; previewId = button.getAttribute("data-preview-unit"); openUnitDetailId = ""; unitDirty = false; catalogExpanded = false; portraitPane = "detail"; render(); return; }
    if (button.matches("[data-builder-browse]")) {
      if (openUnitDetailId) { catalogExpanded = true; portraitPane = "catalog"; render(); return; }
      previewId = ""; openUnitDetailId = ""; portraitPane = "catalog"; render(); return;
    }
    if (button.matches("[data-points-preset]")) { container.querySelector('[name="pointsLimit"]').value = button.getAttribute("data-points-preset"); return; }
    if (button.matches("[data-revalidate-rules], [data-refresh-roster-data]")) {
      await action(async () => {
        if (!current) throw new Error("Open a roster before refreshing it.");
        const result = revalidateRosterRulesData(current, { updatedAt: now() });
        if (result.status === "review-required") {
          const details = result.issues?.length ? result.issues.slice(0, 4).join(" ") : "This roster could not be revalidated automatically.";
          throw new Error(details);
        }
        await store.save({ id: result.roster.id, roster: result.roster });
        current = result.roster;
      }, "Roster refreshed. Catalog mismatches were written to the saved import report.");
      return;
    }
    if (button.matches("[data-roster-save]")) {
      const snapshot=structuredClone(current);
      await action(async()=>{ if(!snapshot) throw new Error("Open a list before saving."); snapshot.updatedAt=now(); await store.save({id:snapshot.id,roster:snapshot}); current=snapshot; },"Army list saved."); return;
    }
    if (button.matches("[data-roster-export]")) {
      const url = URL.createObjectURL(new Blob([JSON.stringify(current, null, 2)], {type:"application/json"}));
      const link = document.createElement("a"); link.href=url; link.download="army-list.json"; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); return;
    }
    if (button.matches("[data-roster-import]")) {
      const raw = container.querySelector("[data-import-json]")?.value;
      await action(async()=>{
        const format = detectArmyListFormat(raw);
        const timestamp = now();
        const faction = format === "app-json" || format === "json-invalid" || format === "json-other" ? null : inferFactionForText(raw);
        const imported = importDetectedArmyList({text: raw, faction, name: "Imported list", id: newId(), createdAt: timestamp, updatedAt: timestamp, createId: newId});
        if (imported.commitBlocked) throw new Error(imported.commitBlockReason);
        const roster = hydrateReviewedFixedCustodesRoster(imported.roster);
        await store.save({roster}); selectedId=roster.id; current=roster; page="editor";
      }, "Independent army list imported."); return;
    }
    if (button.matches("[data-add-catalog-unit]")) {
      const catalogId = button.getAttribute("data-add-catalog-unit") || container.querySelector("[data-catalog-unit]")?.value;
      const modelCount = button.getAttribute("data-add-catalog-unit") ? 1 : Math.max(1, Number(container.querySelector('[name="modelCount"]')?.value) || 1);
      await action(async () => {
        if (!current) throw new Error("Open a roster first.");
        const candidate = findArmyUnitCandidates({ faction: current.faction }).find((unit) => unit.id === catalogId);
        if (!candidate) throw new Error("Choose a unit from the catalog first.");
        const resolvedModelCount = modelCount > 1 ? modelCount : (candidate.defaultModelCount ?? modelCount);
        const ruleSet = getTyranidWargearRuleSet(candidate.id);
        const rosterUnit = {
          id: newId(), name: candidate.name, modelCount: resolvedModelCount,
          points: resolveInitialUnitPoints(candidate, resolvedModelCount), pointsOptions: candidate.pointsOptions ?? [], notes: "",
          datasheet: candidate.datasheet ?? null, datasheetId: candidate.id,
          dataSource: { status: candidate.verificationStatus, sourceName: candidate.sourceName, sourceUrl: candidate.sourceUrl,
            reviewedAt: candidate.reviewedAt ?? null, pointsSourceName: candidate.pointsSourceName ?? null,
            pointsSourceUrl: candidate.pointsSourceUrl ?? null, rulesDataRevisionId: candidate.rulesDataRevisionId ?? null,
            officialRulesCrossCheck: candidate.officialRulesCrossCheck ?? "pending" },
          ...(ruleSet ? { loadoutValidation: pendingManualWargearValidation(ruleSet) } : {})
        };
        const updated = { ...current, units: [...current.units, hydrateReviewedFixedCustodesLoadout(rosterUnit)], updatedAt: now() };
        await store.save({ id: updated.id, roster: updated }); current = updated; rosterBadge = true;
      }, "Catalog candidate added. Fixed loadouts are ready; selectable wargear still requires your confirmation.");
      return;
    }
    if (button.matches("[data-view-unit-detail]")) {
      const nextId = button.getAttribute("data-view-unit-detail") || "";
      if (openUnitDetailId && nextId !== openUnitDetailId && !confirmLeaveDirty()) return;
      openUnitDetailId = nextId;
      unitDirty = false;
      previewId = "";
      catalogExpanded = false;
      portraitPane = "detail";
      render();
      if (typeof container.querySelectorAll === "function") {
        const row = [...container.querySelectorAll("[data-view-unit-detail]")].find((element) => element.classList?.contains("ab-roster-row") && element.getAttribute("data-view-unit-detail") === openUnitDetailId);
        const detail = container.querySelector?.(".ab-detail-pane");
        if (detail) detail.scrollTop = 0;
        row?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
      return;
    }
    if (button.matches("[data-close-unit-detail]")) {
      if (!confirmLeaveDirty()) return;
      openUnitDetailId = "";
      unitDirty = false;
      catalogExpanded = false;
      portraitPane = "roster";
      render();
      return;
    }
    if (button.matches("[data-attach-leader]")) {
      const leaderId = button.getAttribute("data-attach-leader");
      const bodyguardId = container.querySelector('[data-bodyguard-choice="' + leaderId + '"]')?.value;
      await action(async () => {
        if (!current) throw new Error("Open a roster first.");
        if (!bodyguardId) throw new Error("Choose a verified eligible Bodyguard first.");
        const updated = attachLeaderToBodyguard(current, leaderId, bodyguardId, { updatedAt: now() });
        await store.save({ id: updated.id, roster: updated });
        current = updated;
      }, "Leader attached to Bodyguard and roster saved.");
      return;
    }
    if (button.matches("[data-detach-leader]")) {
      const leaderId = button.getAttribute("data-detach-leader");
      await action(async () => {
        if (!current) throw new Error("Open a roster first.");
        const updated = detachLeaderFromBodyguard(current, leaderId, { updatedAt: now() });
        await store.save({ id: updated.id, roster: updated });
        current = updated;
      }, "Leader detached from Bodyguard and roster saved.");
      return;
    }
    if (button.matches("[data-save-unit]")) {
      const unitId = button.getAttribute("data-save-unit");
      const typedNickname = container.querySelector(`[data-unit-nickname="${unitId}"]`)?.value;
      let prepared;
      try { prepared=unitEditor.prepareSave(current?.units?.find(unit=>unit.id===unitId)); }
      catch(error) {
        if (typedNickname == null || !current?.units?.some(unit => unit.id === unitId)) { message=error.message; render(); return; }
        await action(async()=>{
          const existing=current.units.find(unit=>unit.id===unitId);
          const nextUnit=unitWithNickname(existing, typedNickname);
          const updated={...current,units:current.units.map(unit=>unit.id===unitId?nextUnit:unit),updatedAt:now()};
          await store.save({id:updated.id,roster:updated}); current=updated; unitEditor.reset(unitId);
          throw new Error(error.message);
        });
        return;
      }
      await action(async()=>{
        if(!current||!prepared.unit)throw new Error("Open a unit first.");
        let nextUnit=prepared.unit;
        let blocked=null;
        if(prepared.selections){
          const loadout=buildManualWargearLoadout(nextUnit,prepared.selections);
          if(loadout.loadoutValidation.status!=="rules-reviewed-valid") blocked=loadout.loadoutValidation.errors.join(" ");
          else nextUnit={...nextUnit,...loadout};
        }
        if(blocked){
          const existing=current.units.find(unit=>unit.id===unitId);
          nextUnit=unitWithNickname({...existing, notes: prepared.unit.notes ?? existing.notes}, prepared.unit.nickname);
        }
        let updated={...current,units:current.units.map(unit=>unit.id===unitId?nextUnit:unit),updatedAt:now()};
        if(!blocked){
          try {
            if(nextUnit.datasheetId?.startsWith('adeptus-custodes:') &&
               (prepared.upgradeName||/dreadnought|galatus|achillus|telemon/i.test(nextUnit.datasheetId)||nextUnit.unitUpgrades?.length)){
              updated=setMoritoiUpgrade(updated,unitId,prepared.upgradeName);
            } else if(nextUnit.datasheetId?.startsWith('tyranids:')){
              updated=setTyranidEnhancement(updated,unitId,prepared.upgradeName,{
                basePoints:prepared.unit.points,
                subterraneanCharacter:nextUnit.subterraneanCharacter===true
              });
            } else if(nextUnit.datasheetId?.startsWith('necrons:')){
              updated=setNecronEnhancement(updated,unitId,prepared.upgradeName,{basePoints:prepared.unit.points});
            } else if(nextUnit.datasheetId?.startsWith('space-marines:')){
              updated=setSpaceMarineEnhancement(updated,unitId,prepared.upgradeName,{
                basePoints:prepared.unit.points
              });
            }
          } catch(error) {
            blocked=error.message;
            const existing=current.units.find(unit=>unit.id===unitId);
            const nicknamed=unitWithNickname({...existing, notes: prepared.unit.notes ?? existing.notes}, prepared.unit.nickname);
            updated={...current,units:current.units.map(unit=>unit.id===unitId?nicknamed:unit),updatedAt:now()};
          }
        }
        const errors=blocked ? [] : validateRosterUnitUpgrades(updated);
        if(errors.length){
          const existing=current.units.find(unit=>unit.id===unitId);
          const nicknamed=unitWithNickname({...existing, notes: prepared.unit.notes ?? existing.notes}, prepared.unit.nickname);
          updated={...current,units:current.units.map(unit=>unit.id===unitId?nicknamed:unit),updatedAt:now()};
          blocked=errors.join(" ");
        }
        await store.save({id:updated.id,roster:updated});current=updated;unitEditor.reset(unitId);
        if(!blocked) unitDirty = false;
        if(blocked)throw new Error(blocked);
      },"Unit size, points, wargear and upgrades saved.");return;
    }
    if (button.matches("[data-edit-detachments]")) {
      if (!current || !confirmLeaveDirty()) return;
      if (unitDirty) { unitEditor.reset(openUnitDetailId); unitDirty = false; openUnitDetailId = ""; portraitPane = "roster"; }
      detachmentDraft = getRosterDetachmentNames(current);
      message = "";
      render();
      return;
    }
    if (button.matches("[data-cancel-detachments]")) {
      detachmentDraft = null;
      message = "Detachment changes discarded.";
      render();
      return;
    }
    if (button.matches("[data-save-detachment]")) {
      if (detachmentDraft === null) return;
      const selected=[...detachmentDraft];
      await action(async () => {
        if (!current) throw new Error("Open a roster before changing its detachments.");
        const updated = {...normalizeRosterDetachmentSelection(current,selected), updatedAt: now()};
        const errors=validateRosterUnitUpgrades(updated);
        if(errors.length)throw new Error(errors.join(' '));
        await store.save({ id: updated.id, roster: updated });
        current = updated;
        detachmentDraft = null;
      }, "Detachments saved to roster.");
      return;
    }
    if (button.matches("[data-save-points-limit]")) {
      const pointsText = container.querySelector("[data-roster-points-limit]")?.value ?? "";
      await action(async () => {
        if (!current) throw new Error("Open a roster before changing its points limit.");
        const pointsLimit = pointsText.trim() === "" ? null : Number(pointsText);
        if (pointsLimit !== null && (!Number.isFinite(pointsLimit) || pointsLimit < 0)) {
          throw new Error("Enter a valid points limit, or leave it blank.");
        }
        const updated = { ...current, pointsLimit, updatedAt: now() };
        await store.save({ id: updated.id, roster: updated });
        current = updated;
      }, "Roster points limit saved.");
      return;
    }
    if (button.matches("[data-roster-apply]")) {
      const playerId = container.querySelector("[data-roster-player]")?.value;
      const rosterToApply = current;
      await action(async () => {
        if (!rosterToApply || !onApplyRoster) throw new Error("Open a roster before assigning it.");
        if (!playerId) throw new Error("Choose Your army or Opponent army before assigning this roster.");
        const rulesAssessment = assessRosterRulesData(rosterToApply);
        if (rulesAssessment.status === "review-required") {
          throw new Error("This roster's tracked rules data is out of date. Revalidate it before assigning it to a battle.");
        }
        await onApplyRoster(rosterToApply, playerId);
      }, "Roster assigned to the selected side. Its units are now available for deployment planning.");
      return;
    }
    if (button.matches("[data-roster-load]")) {
      const loadId = button.getAttribute("data-roster-load") || container.querySelector("[data-roster-select]")?.value || selectedId;
      await action(async () => {
        selectedId = loadId;
        if (!selectedId) throw new Error("Choose a saved roster first.");
        current = await loadRosterWithFixedWargear(selectedId); page = "editor"; openUnitDetailId = ""; portraitPane = "roster";
      }, "Roster loaded.");
      return;
    }
    if (button.matches("[data-roster-rename]")) {
      const name = container.querySelector("[data-roster-name]")?.value?.trim();
      await action(async()=> { if (!name) throw new Error("Enter a list name."); const updated={...current,name,updatedAt:now()}; await store.save({id:updated.id,roster:updated}); current=updated; }, "List name saved."); return;
    }
    if (button.matches("[data-roster-duplicate]")) {
      await action(async () => {
        if (!current) throw new Error("Open a roster first.");
        const name = current.name + " Copy";
        if (name == null) return;
        const timestamp = now();
        const copy = remapRosterUnitIds(
          duplicateArmyRoster(current, { id: newId(), name, createdAt: timestamp, updatedAt: timestamp }),
          { createId: () => newId() }
        );
        await store.save({ roster: copy }); selectedId = copy.id; current = copy;
      }, "Independent roster copy created.");
      return;
    }
    if (button.matches("[data-roster-delete]")) {
      const rosterId=button.getAttribute("data-roster-delete") || current?.id;
      const roster=rosterCache.get(rosterId) ?? (current?.id===rosterId?current:null);
      await action(async () => {
        if (!rosterId) throw new Error("Choose an army list first.");
        if (!window.confirm('Delete "' + (roster?.name ?? "this army list") + '"? This cannot be undone.')) return;
        await store.remove(rosterId); rosterCache.delete(rosterId);
        if(current?.id===rosterId){selectedId="";current=null;page="library";}
      }, "Army list deleted.");
      return;
    }
    if (button.matches("[data-remove-unit]")) {
      const unitId = button.getAttribute("data-remove-unit");
      const unit = current?.units?.find((item) => item.id === unitId);
      const label = unit?.nickname || unit?.instanceLabel || unit?.name || "this unit";
      if (typeof window !== "undefined" && typeof window.confirm === "function" && !window.confirm('Remove "' + label + '" from this list?')) return;
      await action(async () => {
        if (!current) throw new Error("Open a roster first.");
        const updated = removeUnitFromRoster(current, unitId, { updatedAt: now() });
        await store.save({ id: updated.id, roster: updated }); current = updated;
        if (openUnitDetailId === unitId) { openUnitDetailId = ""; portraitPane = "roster"; }
      }, "Unit removed and roster saved.");
    }
  }
  function updateCatalog() {
    const results=container.querySelector("[data-catalog-results]");
    if(results) results.innerHTML=renderCatalogResults({current, unitSearch, category, sort, fits, includeLegends, busy});
  }
  function updateWarhammerImportPreview() {
    const host=container.querySelector("[data-warhammer-import-preview]"); if(!host) return;
    const text=container.querySelector("[data-warhammer-import-text]")?.value??"";
    const selected=container.querySelector("[data-warhammer-faction]")?.value??"";
    const other=container.querySelector("[data-warhammer-other-faction]")?.value?.trim()??"";
    const faction=selected==="__other__"?other:selected;
    if(!text.trim()){host.textContent="Paste the export to preview detected units.";return;}
    const format=detectArmyListFormat(text);
    if(format!=="app-json" && format!=="json-invalid" && format!=="json-other" && !faction){host.textContent="Choose a faction, or type an unlisted faction, to preview the list.";return;}
    try {
      let n=0;
      const parsed=importDetectedArmyList({text,faction:faction||null,name:"Preview",pointsLimit:null,id:"preview",createdAt:null,createId:()=>"preview-"+(++n)});
      const summary=parsed.importReport?.summary;
      host.innerHTML=formatWarhammerImportPreview(parsed)+(summary?`<p>Import report: ${summary.matched} matched, ${summary.unmatched} user-entered, ${summary.deduped} shared-content reference(s), ${summary.unmatchedWargear} unmatched wargear, ${summary.pointsMismatches} points mismatch(es), ${summary.staleDatasheets} stale datasheet(s).</p>`:"");
    } catch(error) {host.textContent=error?.message??String(error);}
  }
  function handleInput(event) {
    if(event.target?.matches?.("[data-warhammer-import-text], [data-warhammer-other-faction], [data-warhammer-import] input[name='rosterName'], [data-warhammer-import] input[name='pointsLimit']")) updateWarhammerImportPreview();
    if(event.target?.matches?.("[data-unit-nickname], [data-unit-notes], [data-unit-models], [data-unit-points]")) {
      unitDirty = true;
      const host = container.querySelector?.(".ab-detail");
      if (host && !host.querySelector?.("[data-unit-dirty]") && container.ownerDocument?.createElement) {
        const note = container.ownerDocument.createElement("p");
        note.className = "ab-unsaved";
        note.setAttribute("data-unit-dirty", "");
        note.setAttribute("role", "status");
        note.textContent = "Unsaved changes. Save unit changes before leaving this unit.";
        host.querySelector("h3")?.insertAdjacentElement?.("afterend", note);
      }
    }
    if(event.target?.matches?.("[data-unit-search]")) { unitSearch=event.target.value; updateCatalog(); }
  }
  function handleChange(event) {
    if (event.target?.matches?.("[data-roster-detachment-checkbox]") && detachmentDraft !== null && !busy) {
      const {value, checked} = event.target;
      detachmentDraft = checked ? [...new Set([...detachmentDraft,value])] : detachmentDraft.filter(name=>name!==value);
      const assessment=assessRosterDetachmentSelection(current?.faction,detachmentDraft);
      const budget=container.querySelector("[data-detachment-budget]");
      const errors=container.querySelector("[data-detachment-errors]");
      if (budget) budget.textContent = `Detachments · ${assessment.used}/${assessment.budget} DP used`;
      if (errors) errors.textContent = assessment.issues.join(" ");
      return;
    }
    if(!busy&&unitEditor.handleChange(event))return;
    if(event.target?.matches?.("[data-warhammer-faction]")) { updateWarhammerImportPreview(); return; }
    if(event.target?.matches?.("[data-catalog-category]")) { category=event.target.value; updateCatalog(); return; }
    if(event.target?.matches?.("[data-catalog-sort]")) { sort=event.target.value; updateCatalog(); return; }
    if(event.target?.matches?.("[data-catalog-fits]")) { fits=event.target.checked; updateCatalog(); return; }
    if(event.target?.matches?.("[data-catalog-include-legends]")) { includeLegends=event.target.checked; updateCatalog(); return; }

    if (event.target?.matches?.("[data-roster-create-faction]")) {
      const select = container.querySelector("[data-roster-detachment-select]");
      if (select) select.innerHTML = detachmentOptions(event.target.value, null);
      return;
    }
    if (event.target?.matches?.("[data-roster-select]")) {
      selectedId = event.target.value || "";
      current = null; message = ""; render();
      return;
    }
    if (event.target?.matches?.("[data-catalog-unit]")) {
      const candidate = findArmyUnitCandidates({ faction: current?.faction })
        .find((unit) => unit.id === event.target.value);
      const modelCountInput = container.querySelector('[name="modelCount"]');
      if (candidate?.defaultModelCount && modelCountInput) modelCountInput.value = String(candidate.defaultModelCount);
    }
  }
  const leaveGuard = (event) => {
    if (!unitDirty && detachmentDraft === null) return;
    event.preventDefault();
    event.returnValue = "";
  };
  container.ownerDocument?.defaultView?.addEventListener?.("beforeunload", leaveGuard);
  container.addEventListener("submit", handleSubmit);
  container.addEventListener("input", handleInput);
  container.addEventListener("click", handleClick);
  container.addEventListener("change", handleChange);
  void refresh();
  return {
    refresh,
    openRoster,
    destroy() {
      destroyed = true;
      container.ownerDocument?.defaultView?.removeEventListener?.("beforeunload", leaveGuard);
      container.removeEventListener("submit", handleSubmit);
      container.removeEventListener("input", handleInput);
      container.removeEventListener("click", handleClick);
      container.removeEventListener("change", handleChange);
      container.replaceChildren();
    }
  };
}
