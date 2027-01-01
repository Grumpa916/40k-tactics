import { TERRAIN_PLACEMENT_MAP_STYLES } from "./terrain-placement-map-styles.js";
import { layoutTerrainCallouts, TERRAIN_CALLOUT_WIDTH } from "./terrain-callout-layout.js";
import {
  TERRAIN_PLACEMENT_REVIEW_STATE,
  getEventCompanionTerrainPlacementReviewStatus
} from "../data/event-companion-placement-review-status.js";
import { renderBattlefieldMap } from "./battlefield-map.js";
import {
  buildCandidateTerrainPlacementOverlay,
  buildCompleteTerrainPlacementOverlay
} from "./terrain-placement-guide-model.js";
import {
  EVENT_COMPANION_DISPLAY_WIDTH,
  EVENT_COMPANION_DISPLAY_HEIGHT,
  orientEventCompanionPoint,
  orientEventCompanionLine,
  orientEventCompanionEdge,
  eventCompanionDisplayPercent
} from "./event-companion-display-orientation.js";

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function displayCalloutText(edge, value) {
  const orientedEdge = orientEventCompanionEdge(edge);
  if (orientedEdge === "left") return "← " + value;
  if (orientedEdge === "right") return value + " →";
  if (orientedEdge === "top") return "↑ " + value;
  if (orientedEdge === "bottom") return "↓ " + value;
  return String(value ?? "");
}

function orientExistingPercentOverlay(board) {
  const overlay = board.querySelector(".battlefield-map__terrain-measurements");
  if (!overlay) return;

  const rotatePercent = (x, y) => [Number(y), 100 - Number(x)];
  overlay.querySelectorAll("line").forEach((line) => {
    const start = rotatePercent(line.getAttribute("x1"), line.getAttribute("y1"));
    const end = rotatePercent(line.getAttribute("x2"), line.getAttribute("y2"));
    line.setAttribute("x1", start[0]);
    line.setAttribute("y1", start[1]);
    line.setAttribute("x2", end[0]);
    line.setAttribute("y2", end[1]);
  });
  overlay.querySelectorAll("circle").forEach((circle) => {
    const point = rotatePercent(circle.getAttribute("cx"), circle.getAttribute("cy"));
    circle.setAttribute("cx", point[0]);
    circle.setAttribute("cy", point[1]);
  });
  overlay.querySelectorAll("text").forEach((text) => {
    const point = rotatePercent(text.getAttribute("x"), text.getAttribute("y"));
    text.setAttribute("x", point[0]);
    text.setAttribute("y", point[1]);
  });
}

function orientRenderedMap(layout, mount) {
  const board = mount.querySelector(".battlefield-map__board");
  const geometry = board?.querySelector(".battlefield-map__geometry");
  if (!board || !geometry) return;

  board.classList.add("battlefield-map__board--event-companion-blue-bottom");
  board.dataset.eventCompanionOrientation = "blue-bottom";
  geometry.setAttribute("viewBox", "0 0 44 60");

  geometry.querySelectorAll(".battlefield-map__terrain[data-terrain]").forEach((polygon) => {
    const source = layout.terrainGeometry?.[polygon.dataset.terrain];
    const points = (source?.points ?? [])
      .map((point) => orientEventCompanionPoint(point))
      .filter(Boolean)
      .map((point) => point.x + "," + (EVENT_COMPANION_DISPLAY_HEIGHT - point.y))
      .join(" ");
    if (points) polygon.setAttribute("points", points);
  });

  geometry.querySelectorAll(".battlefield-map__zone[data-zone]").forEach((polygon) => {
    const source = layout.deploymentZones?.[polygon.dataset.zone];
    const points = (source?.points ?? [])
      .map((point) => orientEventCompanionPoint(point))
      .filter(Boolean)
      .map((point) => point.x + "," + (EVENT_COMPANION_DISPLAY_HEIGHT - point.y))
      .join(" ");
    if (points) polygon.setAttribute("points", points);
  });

  mount.querySelectorAll(".battlefield-map__objective--layout[data-layout-objective]").forEach((objective) => {
    const source = layout.objectivePositions?.[objective.dataset.layoutObjective];
    const percent = eventCompanionDisplayPercent(source);
    if (!percent) return;
    objective.style.left = percent.left + "%";
    objective.style.top = percent.top + "%";
  });

  orientExistingPercentOverlay(board);
}

function previewOverlayForPage(page, layout) {
  const review = getEventCompanionTerrainPlacementReviewStatus(page);
  if (review.state === TERRAIN_PLACEMENT_REVIEW_STATE.APPROVED) {
    return buildCompleteTerrainPlacementOverlay(layout);
  }
  if (review.state === TERRAIN_PLACEMENT_REVIEW_STATE.CANONICAL_APPROVED) {
    return buildCandidateTerrainPlacementOverlay(layout, { includeMirrors: true });
  }
  if (review.state === TERRAIN_PLACEMENT_REVIEW_STATE.CANDIDATE) {
    return buildCandidateTerrainPlacementOverlay(layout, { includeMirrors: false });
  }
  return { guides: [], lines: [], measurements: [], anchors: [], callouts: [] };
}

function addTerrainGuides(page, layout, mount) {
  const board = mount.querySelector(".battlefield-map__board");
  if (!board) return null;

  const overlay = previewOverlayForPage(page, layout);
  board.querySelector(".battlefield-map__terrain-measurements")?.remove();
  if (!overlay.lines.length) return overlay;

  const px = (x) => Number(x) / EVENT_COMPANION_DISPLAY_WIDTH * 100;
  const py = (y) => (EVENT_COMPANION_DISPLAY_HEIGHT - Number(y)) / EVENT_COMPANION_DISPLAY_HEIGHT * 100;
  const parts = [];

  overlay.lines.forEach((line, index) => {
    const guide = overlay.guides[index] ?? {};
    const oriented = orientEventCompanionLine(line);
    if (!oriented) return;
    parts.push(
      '<line class="battlefield-map__dimension-line" data-terrain="' + escapeXml(guide.terrain ?? "") + '" data-terrain-point="' + escapeXml((guide.terrain ?? "") + ':' + (guide.point ?? "")) + '" x1="' + px(oriented[0]) + '" y1="' + py(oriented[1]) + '" x2="' + px(oriented[2]) + '" y2="' + py(oriented[3]) + '"></line>'
    );
  });

  overlay.anchors.forEach((anchor) => {
    const oriented = orientEventCompanionPoint(anchor);
    if (!oriented) return;
    parts.push(
      '<circle class="battlefield-map__dimension-anchor" data-terrain="' + escapeXml(anchor.terrain ?? "") + '" data-placement-anchor="' + escapeXml((anchor.terrain ?? "") + ':' + (anchor.point ?? "")) + '" cx="' + px(oriented.x) + '" cy="' + py(oriented.y) + '" r=".7"></circle>'
    );
  });

  if (Number(page) < 9) {
    overlay.measurements.forEach((measurement) => {
      const oriented = orientEventCompanionPoint(measurement);
      if (!oriented) return;
      parts.push(
        '<text class="battlefield-map__dimension-text" data-terrain="' + escapeXml(measurement.terrain ?? "") + '" data-terrain-point="' + escapeXml((measurement.terrain ?? "") + ':' + (measurement.point ?? "")) + '" x="' + px(oriented.x) + '" y="' + py(oriented.y) + '" text-anchor="middle">' + escapeXml(measurement.value) + '</text>'
      );
    });
  } else {
    layoutTerrainCallouts(overlay.callouts, { avoidAll: [12, 14].includes(Number(page)) }).forEach((callout) => {
      const orientedCallout = orientEventCompanionPoint({ x: callout.x, y: callout.y });
      const orientedAnchor = orientEventCompanionPoint({ x: callout.anchorX, y: callout.anchorY });
      if (!orientedCallout || !orientedAnchor) return;

      const calloutLines = Array.isArray(callout.edges) && Array.isArray(callout.values)
        ? callout.edges.map((edge, index) => displayCalloutText(edge, callout.values[index])).filter(Boolean)
        : (Array.isArray(callout.lines) ? callout.lines.filter(Boolean) : []);
      if (!calloutLines.length) return;

      const x = callout.displayX;
      const y = callout.displayY;
      const anchorX = px(orientedAnchor.x);
      const anchorY = py(orientedAnchor.y);
      const boxWidth = TERRAIN_CALLOUT_WIDTH;
      const boxHeight = callout.boxHeight;
      const rowMarkup = calloutLines.map((text, index) => {
        const rowY = calloutLines.length === 1
          ? y + 0.7
          : y - 0.75 + index * 2.45;
        return '<text class="battlefield-map__dimension-text" x="' + x + '" y="' + rowY + '" text-anchor="middle">' + escapeXml(text) + '</text>';
      }).join("");

      parts.push(
        '<g class="terrain-point-callout" data-terrain="' + escapeXml(callout.terrain) + '" data-terrain-point="' + escapeXml(callout.terrain + ':' + callout.point) + '">' +
          '<line x1="' + anchorX + '" y1="' + anchorY + '" x2="' + x + '" y2="' + y + '" stroke="#b8c5cf" stroke-width=".7" stroke-dasharray="2 1.5" vector-effect="non-scaling-stroke"></line>' +
          '<rect x="' + (x - boxWidth / 2) + '" y="' + (y - boxHeight / 2) + '" width="' + boxWidth + '" height="' + boxHeight + '" rx="1.1" fill="#101820" fill-opacity=".94" stroke="#f6d783" stroke-width=".7" vector-effect="non-scaling-stroke"></rect>' +
          rowMarkup +
        '</g>'
      );
    });
  }

  board.insertAdjacentHTML(
    "beforeend",
    '<svg class="battlefield-map__terrain-measurements" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Event Companion terrain placement verification guides; no inferred values">' + parts.join("") + '</svg>'
  );
  return overlay;
}

function enableTerrainFocus(page, mount, overlay, initialFocus = {}) {
  if (Number(page) < 9 || !overlay?.lines?.length) return;
  const board = mount.querySelector(".battlefield-map__board");
  const mapRoot = mount.querySelector(".battlefield-map");
  if (!board || !mapRoot) return;

  const terrainShapes = [...board.querySelectorAll(".battlefield-map__terrain[data-terrain]")];
  const guideLines = [...board.querySelectorAll(".battlefield-map__dimension-line[data-terrain]")];
  const anchors = [...board.querySelectorAll(".battlefield-map__dimension-anchor[data-terrain]")];
  const labels = [...board.querySelectorAll(".battlefield-map__dimension-text[data-terrain]")];
  const callouts = [...board.querySelectorAll(".terrain-point-callout[data-terrain]")];
  if (!terrainShapes.length) return;

  const controls = document.createElement("div");
  controls.className = "terrain-focus-controls";
  controls.innerHTML = '<span data-terrain-focus-status>Tap a terrain footprint to show its source-defined placement measurements.</span><button type="button" data-terrain-show-all>Show all</button>';
  mapRoot.insertBefore(controls, board);

  const focusStatus = controls.querySelector("[data-terrain-focus-status]");
  const showAllButton = controls.querySelector("[data-terrain-show-all]");
  let focusedTerrain = terrainShapes.some((shape) => shape.dataset.terrain === initialFocus.focusedTerrain) ? initialFocus.focusedTerrain : null;
  // A/C were recently restored from the v1.4 source. Show their measurements
  // immediately so the restored guides are discoverable on the setup map.
  const showRestoredGuidesByDefault = [12, 14].includes(Number(page));
  let showAll = typeof initialFocus.showAll === "boolean"
    ? initialFocus.showAll
    : showRestoredGuidesByDefault && !focusedTerrain;

  function visibleFor(element) {
    return showAll || (focusedTerrain && element.dataset.terrain === focusedTerrain);
  }

  function measurementCountFor(terrain) {
    return guideLines.filter((element) => element.dataset.terrain === terrain).length;
  }

  function applyFocus() {
    [...guideLines, ...labels, ...callouts].forEach((element) => {
      element.style.display = visibleFor(element) ? "" : "none";
    });
    anchors.forEach((element) => {
      const active = visibleFor(element);
      element.style.display = "";
      element.style.opacity = active ? "1" : ".38";
    });
    terrainShapes.forEach((shape) => {
      shape.classList.toggle("is-measurement-focused", !showAll && focusedTerrain === shape.dataset.terrain);
    });

    if (showAll) {
      focusStatus.textContent = "Showing all source-defined terrain placement measurements.";
      showAllButton.textContent = "Hide all";
    } else if (focusedTerrain) {
      const count = measurementCountFor(focusedTerrain);
      focusStatus.textContent = count === 0
        ? "No printed placement measurement for " + focusedTerrain + ". Tap another terrain footprint."
        : "Showing " + count + " placement measurement" + (count === 1 ? "" : "s") + " for " + focusedTerrain + ". Tap another terrain footprint to switch.";
      showAllButton.textContent = "Show all";
    } else {
      focusStatus.textContent = "Tap a terrain footprint to show its source-defined placement measurements.";
      showAllButton.textContent = "Show all";
    }
  }

  function focusTerrain(name) {
    focusedTerrain = name;
    showAll = false;
    applyFocus();
  }

  terrainShapes.forEach((shape) => {
    const terrainName = shape.dataset.terrain;
    shape.setAttribute("role", "button");
    shape.setAttribute("tabindex", "0");
    shape.setAttribute("aria-label", "Show placement measurements for " + terrainName);
    shape.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      focusTerrain(terrainName);
    });
    shape.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      focusTerrain(terrainName);
    });
  });

  showAllButton.addEventListener("click", () => {
    if (showAll) {
      showAll = false;
      focusedTerrain = null;
    } else {
      showAll = true;
      focusedTerrain = null;
    }
    applyFocus();
  });

  applyFocus();
  return { getFocus: () => ({ focusedTerrain, showAll }) };
}


export function enhanceTerrainPlacementMap(page, layout, mount, { allowCandidates = false, initialFocus = {} } = {}) {
  if (!allowCandidates && getEventCompanionTerrainPlacementReviewStatus(page).state !== TERRAIN_PLACEMENT_REVIEW_STATE.APPROVED) return null;
  orientRenderedMap(layout, mount);
  const overlay = addTerrainGuides(page, layout, mount);
  const focus = enableTerrainFocus(page, mount, overlay, initialFocus);
  return { ...overlay, getFocus: () => focus?.getFocus() ?? {} };
}

export function renderApprovedTerrainPlacementMap(state, layout) {
  if (!layout || getEventCompanionTerrainPlacementReviewStatus(layout.page).state !== TERRAIN_PLACEMENT_REVIEW_STATE.APPROVED) {
    return '<p class="terrain-reference-missing">Select both Force Dispositions and an approved Layout A, B, or C.</p>';
  }
  const needsMeasurements = Number(layout.page) === 12 || Number(layout.page) === 14;
  const note = needsMeasurements
    ? '<p role="status" class="terrain-reference-missing">Event Companion v1.4 terrain measurements are shown. '+
      'Verify placement against the official diagram. '+
      '<a href="https://assets.warhammer-community.com/eng_09-12_warhammer40k_event_companion-nhuujbdwr1-bkjc4crzf4.pdf#page='+Number(layout.page)+'" target="_blank" rel="noopener noreferrer">See official page '+Number(layout.page)+'</a>.</p>'
    : '';
  return note + '<style>' + TERRAIN_PLACEMENT_MAP_STYLES + '</style><div data-terrain-placement-map data-terrain-placement-page="' + Number(layout.page) + '">' +
    renderBattlefieldMap(state, { mode: "planning", showUnits: false, showMeasurements: false, showTerrainEdgeMeasurements: false,
      mapLabel: "Terrain placement reference · Event Companion page " + layout.page }) + '</div>';
}
