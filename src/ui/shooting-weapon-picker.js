import { getWeaponAbilityLabels, renderWeaponAbilityLabels } from './weapon-ability-labels.js';
// Shared Shooting weapon tiles for tabletop and classic layouts.
// Only effects present on the equipped/saved weapon profile are displayed;
// conditional keywords remain explicitly conditional.
function escapeHtml(value) {
  return String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
}

// Keep the existing export for callers; labels are now shared with Fight.
export function getShootingWeaponEffects(weapon) {
  return getWeaponAbilityLabels(weapon).map(label=>({label}));
}

export function renderShootingWeaponChoices(weapons, selectedWeaponId, {disabled = false, showChoices = true, showEffects = true} = {}) {
  const options = Array.isArray(weapons) ? weapons : [];
  const selected = options.find(item => item.id === selectedWeaponId);
  const deck=options.filter(weapon=>weapon.firingDeck);
  return `<div class="shoot-weapon-picker" role="group" aria-label="Ranged weapon">
    ${showChoices ? '<strong>Ranged weapon</strong>' : ''}
    ${deck.length ? '<p role="note" data-firing-deck-guide>Firing Deck: choose a specific surviving embarked model and its one ranged weapon. Confirm the models and weapons selected before attacking at the tabletop. The transport uses the weapon; the passenger stays embarked.</p>' : ''}
    ${showChoices ? `<div class="shoot-weapon-picker__choices">${options.map(weapon =>
      `<button type="button" data-shoot-weapon-choice="${escapeHtml(weapon.id)}" aria-pressed="${String(weapon.id === selectedWeaponId)}" ${disabled ? 'disabled' : ''}>${escapeHtml(weapon.name)}</button>`
    ).join('')}</div>` : ''}
    ${showChoices && !options.length ? '<small>No confirmed ranged weapon profiles available for this unit.</small>' : ''}
    ${selected?.firingDeck ? `<label><input type="checkbox" data-firing-deck-selection-confirmed> Confirm model ${selected.firingDeckModelNumber} of ${escapeHtml(selected.firingDeckPassengerName)} carries this selected weapon. ${selected.firingDeckRemaining} of ${selected.firingDeckCapacity} firing slots remain.</label>` : ''}
    ${selected?.firingDeck && selected?.hazardousBearerId ? `<p data-firing-deck-hazardous>Resolve Hazardous on ${escapeHtml(selected.sourceUnitName)}, the transport, after all attacks.</p>` : ''}
    ${selected && showEffects ? `<div class="shoot-weapon-picker__effects" role="note" aria-label="Selected weapon special effects">
      <strong>Selected weapon · ${escapeHtml(selected.name)}</strong>
      ${renderWeaponAbilityLabels(selected)}
    </div>` : ''}
  </div>`;
}
