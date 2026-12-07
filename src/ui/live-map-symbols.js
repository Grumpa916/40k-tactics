import { liveMapUnitLabels } from './map-unit-labels.js';

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

export function liveUnitSymbolLabels(units = [], state = null) {
  return liveMapUnitLabels(units,state);
}

function replaceUnitMarkerText(html, unitId, symbol) {
  const token = `data-map-unit-id="${escapeHtml(unitId)}"`;
  const marker = html.indexOf(token);
  if (marker < 0) return html;
  const contentStart = html.indexOf('>', marker);
  if (contentStart < 0) return html;
  const close = html.indexOf('</div>', contentStart + 1);
  if (close < 0) return html;
  // Preserve activation, OC and any later marker child badges.
  const child = html.indexOf('<', contentStart + 1);
  const contentEnd = child >= 0 && child < close ? child : close;
  return html.slice(0, contentStart + 1) + escapeHtml(symbol) + html.slice(contentEnd);
}

const OBJECTIVE_MARKER_LABELS = new Map([
  ['My Home', 'mH'], ['MY HOME', 'mH'],
  ['Opp Home', 'oH'], ['OPP HOME', 'oH'],
  ['My Exp', 'mE'], ['MY EXP', 'mE'],
  ['Opp Exp', 'oE'], ['OPP EXP', 'oE'],
  ['Center 1', 'C1'], ['C1', 'C1'],
  ['Center 2', 'C2'], ['C2', 'C2']
]);

function formatObjectiveMarkerLabels(html) {
  return html.replace(/(<button\b[^>]*class="[^"]*\bbattlefield-map__objective\b[^"]*"[^>]*>)([^<]*)(<\/button>)/g,
    (_match, opening, rawLabel, closing) => {
      const label = OBJECTIVE_MARKER_LABELS.get(String(rawLabel ?? '').trim());
      return opening + (label == null ? rawLabel : escapeHtml(label)) + closing;
    });
}

export function applyApprovedLiveMapSymbols(mapHtml, state, { preserveObjectiveLabels = false, numberedMarkers = false } = {}) {
  let html = String(mapHtml ?? '');
  const labels = liveUnitSymbolLabels(Array.isArray(state?.units) ? state.units : [], state);
  let number = 0;
  for (const [unitId, symbol] of labels) {
    // Number only the markers currently rendered in the live battlefield.
    // Keep the underlying unit ID, title and drag target unchanged.
    const isRendered = html.includes(`data-map-unit-id="${escapeHtml(unitId)}"`);
    if (numberedMarkers && !isRendered) continue;
    const token = 'data-map-unit-id="' + escapeHtml(unitId) + '"';
    const start = html.indexOf(token);
    const end = start < 0 ? -1 : html.indexOf('>', start);
    const tag = start >= 0 && end >= 0 ? html.slice(start, end) : '';
    const composite = tag.match(/data-map-formation-symbol="([^"]+)"/)?.[1];
    html = replaceUnitMarkerText(html, unitId, numberedMarkers ? String(++number) : (composite || symbol));
  }
  return preserveObjectiveLabels ? html : formatObjectiveMarkerLabels(html);
}
