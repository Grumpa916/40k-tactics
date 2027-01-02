import { renderCtanPowerControls } from './necron-ctan-power-controls.js';
import { escapeHtml, ownerLabel, actionLabel, unitButton, renderShootingHistoryRow } from './shooting-display-helpers.js';
import { renderShootingWeaponChoices } from './shooting-weapon-picker.js';
import { renderCombatHazardRerollControl } from './command-reroll-controls.js';
import { renderFiringDeckHazardControls } from './firing-deck-hazard-controls.js';
import { unitDisplayName } from './map-unit-labels.js';
import { shootingDamageForecast, shootingAdvisory } from './shooting-advisor-view.js';

// Classic compatibility view; the live screen retains all state and handlers.
export function renderClassicShooting({ state, model, phaseNotice, attackError, actionOnly, pendingUnitId, choiceUnitId, choiceUnit, shootChosen, actionPickerOpen, hasMissionAction, alternateDisabled, canChangeChoice, choiceLockedNotice, unavailableNotice, renderMissionActionChoices, selectedAttackerId, selectedWeaponId, selectedTargetId, weapons, targets, precisionOptions, precisionAllocationId, actualDamage, gameData, perspectivePlayerId }) {
  return `<link rel="stylesheet" href="${new URL('./styles/shooting-panel.css?v=phase-panel-width-dec18', import.meta.url).href}"><main class="shoot-screen">
      <header><div><div class="kicker">LIVE BATTLE</div><h1>Shooting Phase</h1><p>Round ${escapeHtml(model.round)} · Turn ${escapeHtml(model.turn)}</p></div>
      <strong>${model.canComplete ? "All Shooting choices recorded" : "Resolve the next eligible unit"}</strong></header>
      ${phaseNotice}
      ${attackError ? `<p class="shoot-error" role="alert">${escapeHtml(attackError)}</p>` : ""}
      <p class="note">Record shooting choices only. Secondary mission completion is decided manually at the scoring checkpoint. Available Primary and Secondary Mission Actions share one control; recording a Secondary Action does not score it.</p>

      <section>
        <div class="heading"><h2>Eligible units</h2><span>${model.candidates.length} remaining</span></div>
        <div class="candidates">${model.candidates.length ? model.candidates.map(unitButton).join("") : "<p>None</p>"}</div>
        ${actionOnly.length ? `<div class="heading"><h3>No ranged weapons · optional Mission Action</h3></div><p>These units do not need a Shooting choice to finish this phase. Select one only if recording an eligible mission Action.</p><div class="candidates">${actionOnly.map(unitButton).join("")}</div>` : ""}
        ${choiceUnitId ? `<div class="choice">
          <div><strong>${escapeHtml(choiceUnit?.name ?? choiceUnitId)}</strong><span>Choose this unit's Shooting-phase choice</span></div>
          <div class="choice-buttons">
            <button type="button" data-choice-shoot aria-pressed="${String(shootChosen && !actionPickerOpen)}" ${actionOnly.some(unit => unit.unitId === pendingUnitId) ? "disabled" : ""}>Shoot</button>
            ${hasMissionAction ? `<button type="button" data-choice-action-toggle aria-pressed="${String(actionPickerOpen)}" ${alternateDisabled}>Mission Action</button>` : ''}
            <button type="button" data-choice-not-shoot${canChangeChoice ? "" : " disabled"}>Do not shoot</button>
              ${choiceLockedNotice}
              ${unavailableNotice}
            <button type="button" data-choice-cancel>Cancel</button>
          </div>
          ${actionPickerOpen ? renderMissionActionChoices() : ""}
        </div>` : ""}
      </section>

      <div class="grid">
        <section><div class="heading"><h2>Ranged attack</h2><span>Only units that chose Shoot</span></div>
          <div class="controls">
            <div class="shoot-selected-shooter"><strong>${selectedAttackerId ? escapeHtml(model.activations.find((unit) => unit.unitId === selectedAttackerId)?.unit.name ?? selectedAttackerId) : "No shooter selected"}</strong><span>Selected shooter</span></div>
            ${selectedAttackerId ? renderCtanPowerControls(state,selectedAttackerId) : ''}
            ${renderShootingWeaponChoices(weapons, selectedWeaponId, { disabled:!selectedAttackerId })}
             ${selectedAttackerId ? renderCombatHazardRerollControl(state,selectedAttackerId)+renderFiringDeckHazardControls(state,selectedAttackerId) : ''}
            <label>Target<select data-target ${selectedAttackerId ? "" : "disabled"}><option value="" ${selectedTargetId ? "" : "selected"}>Select enemy target</option>${targets.map((target) => `<option value="${escapeHtml(target.unitId)}" ${target.unitId === selectedTargetId ? "selected" : ""}>${escapeHtml(target.name)} · ${escapeHtml(ownerLabel(target))}</option>`).join("")}</select></label>
            ${precisionOptions.length ? `<label>Precision allocation · optional<select data-shoot-precision><option value="">Normal allocation</option>${precisionOptions.map((option) => `<option value="${escapeHtml(option.unitId)}" ${option.unitId === precisionAllocationId ? "selected" : ""}>${escapeHtml(unitDisplayName(state,option.unitId))}</option>`).join("")}</select><small>Choose an attached Leader only if you allocated this Precision weapon’s wounds to that Character on the tabletop.</small></label>` : ""}
            <div class="damage-control">
              <span class="damage-control__label">Actual damage</span>
              <div class="damage-control__buttons">
                <button type="button" data-shoot-damage-minus aria-label="Decrease actual damage">−</button>
                <strong data-shoot-damage-value">${escapeHtml(actualDamage)}</strong>
                <button type="button" data-shoot-damage-plus aria-label="Increase actual damage">+</button>
              </div>
              <small>Expected damage is calculated automatically and retained in the attack result.</small>
            </div>
            <button type="button" data-attack ${selectedAttackerId ? "" : "disabled"}>Record Attack</button>
            ${attackError ? `<p class="shoot-error" role="alert">${escapeHtml(attackError)}</p>` : ""}
            ${selectedAttackerId && selectedWeaponId && selectedTargetId ? shootingDamageForecast(selectedAttackerId, selectedWeaponId, selectedTargetId, state, weapons) : ""}
            ${selectedAttackerId && selectedWeaponId && selectedTargetId ? shootingAdvisory(selectedAttackerId, selectedWeaponId, selectedTargetId, state, weapons, perspectivePlayerId) : ""}
          </div>
        </section>

        <section><div class="heading"><h2>Shooting history</h2><span>${model.activations.length} resolved</span></div>
          <ol class="history">${model.activations.length ? model.activations.map((item,index) => `<li><strong>${index+1}. ${escapeHtml(item.unit.name)}</strong><span>${escapeHtml(actionLabel(item))}</span></li>`).join("") : "<li>No units selected yet.</li>"}</ol>
        </section>

        <section><div class="heading"><h2>Attack results</h2><span>${model.attacks.length} recorded</span></div>
          <ol class="history">${model.attacks.length ? model.attacks.map((item) => renderShootingHistoryRow(item,state,gameData)).join("") : "<li>No attacks recorded yet.</li>"}</ol>
        </section>
      </div>
      <footer>${model.canComplete ? `<button class="complete" type="button" data-complete>End Shooting Phase</button>` : `<button class="complete" type="button" data-skip-shooting>Skip remaining &amp; end Shooting</button>`}</footer>
    </main>`;
}
