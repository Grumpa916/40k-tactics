import { renderLiveDefenseControls, bindLiveDefenseControls } from './live-defense-controls.js';
import { renderCommandRerollControl, renderCombatHazardRerollControl, commandRerollAttackTypes, bindCommandRerollControls } from './command-reroll-controls.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { renderPhaseSelectedVitals } from './phase-selected-vitals.js';
import { renderTargetDefenseReminders, renderContextualUnitPrompts } from './rules-reminder-panel.js';
import { renderCombatAttackReference, fightWeaponRecordingKey } from './combat-attack-reference.js';
import { createLiveMapView } from './live-map-view.js';
import { bindLiveMapPositionCorrection } from './live-map-position-correction.js';
import { captureViewContinuity } from './view-continuity.js';
import { finishCombatUnit } from '../application/combat-activation-workflow.js';
import { getPendingCounteroffensive } from '../rules/stratagem-use-state.js';
import { isCombatActivationFinished } from '../rules/combat-activation-state.js';
import { getPrecisionAllocationOptions } from '../rules/precision-allocation.js';
import { getBattleRosterUnit, getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { createFightReadContext, getFightViewModel, getFightAttackOptions, getFightWeaponOptions, activateFightUnit, resolveFightAttack, finishFightPhase } from '../application/fight-workflow.js';
import { createStateScopedComputationCache } from '../rules/state-scoped-computation-cache.js';
import { createShootingRenderCoordinator as createFightRenderCoordinator } from './shooting-render-coordinator.js';
import { createFightMapSurface, createFightMapMarkerController } from './fight-map-surface.js';
import { createFightAnalysisCache, createFightAnalysisRequests } from './fight-analysis-controller.js';
import { createFightDefenseReview } from './fight-defense-review.js';
import { renderCombatWorkspace, bindCombatMap, escapeHtml as esc } from './combat-workspace.js';
import { renderCustodesKatahPhasePanel, bindCustodesKatahActions } from './custodes-katah-panel.js';
import { liveUnitSymbolLabels } from './live-map-symbols.js';
import { renderFightManeuvers } from './fight-maneuver-controls.js';
import { renderCounteroffensiveInterrupt, counteroffensiveInterruptCommand } from './counteroffensive-interrupt-controls.js';

export function createFightTabletopScreen(container, { session, perspectivePlayerId = null, gameData = null, unitSelection = null }) {
  const mapView = createLiveMapView();
  const mapSurface=createFightMapSurface(container),markerController=createFightMapMarkerController();
  const readFor=createStateScopedComputationCache(state=>createFightReadContext(state),1);
  const modelFor=createStateScopedComputationCache(state=>getFightViewModel(state,{perspectivePlayerId,readContext:readFor(state,{})}),1);
  const optionsFor=createStateScopedComputationCache((state,{attackerId})=>getFightAttackOptions(state,{attackerId,perspectivePlayerId,includeCandidates:true,readContext:readFor(state,{})}));
  const weaponsFor=createStateScopedComputationCache((state,{attackerId})=>getFightWeaponOptions(state,{attackerId,gameData}));
  const analysisFor=createFightAnalysisCache(gameData),analysisRequest=createFightAnalysisRequests();
  const adaptiveRequest=createFightAnalysisRequests();
  const renderCoordinator=createFightRenderCoordinator(renderNow);
  let endReview = false;
  let attackerId = unitSelection?.get(session.getState()) ?? null, weaponId = null, targetId = null, precisionAllocationId = null;
  let inspectedId = attackerId, selectingTarget = false;
  let damage = 0, error = '', resetPanelScroll = false, cleaveSplit = false;
  const reset = () => { attackerId = weaponId = targetId = precisionAllocationId = null; damage = 0; selectingTarget = false; cleaveSplit = false; };

  function render(){return renderCoordinator.request();}
  function renderNow() {
    const restoreView = captureViewContinuity(container);
    const state = session.getState();
    const pending = getPendingCounteroffensive(state);
    // A saved interrupt resumes with its reacting formation selected, even
    // if the previous enemy activation was the last persisted map selection.
    if(pending&&attackerId!==pending.unitId){reset();attackerId=pending.unitId;inspectedId=attackerId;}
    if (inspectedId && !state.units.some(unit => unit.id === inspectedId && unit.status === 'deployed')) inspectedId = null;
    const displayNames = readFor(state,{}).displayNames;
    const displayName = unitId => displayNames.get(unitId) ?? state.units.find(unit => unit.id === unitId)?.name ?? unitId ?? 'Unknown unit';
    const symbols = liveUnitSymbolLabels(state.units ?? [], state);
    const fighterLabel = id => [symbols.get(id), displayName(id)].filter(Boolean).join(' · ');
    const model = modelFor(state,{});
    const viewingPlayerId = perspectivePlayerId ?? state.players?.[0]?.id ?? state.activePlayer;
    const options = optionsFor(state,{attackerId});
    // Invalid selection already returns the same attacker list and no targets.
    if (!options.attackers.some(unit => unit.unitId === attackerId)) reset();
    const weapons = weaponsFor(state,{attackerId}).map(w=>
      w.id===weaponId&&w.characteristics?.cleave&&cleaveSplit?{...w,cleaveSingleTarget:false}:w);
    if (!weapons.some(weapon => weapon.id === weaponId)) { weaponId = weapons.length === 1 ? weapons[0].id : null; cleaveSplit = false; }
    if (!options.targets.some(unit => unit.unitId === targetId)) { targetId = null; precisionAllocationId = null; }
    const selectedWeapon = weapons.find(weapon => weapon.id === weaponId) ?? null;
    // The cached phase model includes only actual attacks from this round/turn.
    // Use their immutable evidence, not local taps or a second usage counter.
    const fighterAttacks=model.attacks.filter(attack=>attack.attackerId===attackerId);
    const recordedWeaponIds=new Set(fighterAttacks.map(attack=>fightWeaponRecordingKey(attack.weaponId)).filter(Boolean));
    const combinedDamageRecorded=fighterAttacks.some(attack=>!attack.weaponId);
    const selectedWeaponRecorded=Boolean(selectedWeapon&&recordedWeaponIds.has(fightWeaponRecordingKey(selectedWeapon.id)));
    const precisionOptions = selectedWeapon?.characteristics?.precision === true && targetId
      ? getPrecisionAllocationOptions(state, targetId)
      : [];
    if (!precisionOptions.some(option => option.unitId === precisionAllocationId)) precisionAllocationId = null;
    const unit = state.units.find(unit => unit.id === attackerId);
    const selectedOption = options.attackers.find(item => item.unitId === attackerId) ?? null;
    const incomingAttackMode = Boolean(unit && unit.ownerId !== viewingPlayerId);
    const rosterUnit = unit ? getBattleRosterUnit(state, unit) : null;
    const loadout = rosterUnit?.loadoutValidation;
    const weaponNotice = unit && !weapons.length
      ? ['source-invalid', 'rules-invalid', 'manual-selection-required', 'unverified'].includes(loadout?.status)
        ? `No melee weapon is available because ${unit.name}'s saved wargear needs review. ${loadout.errors?.join(' ') || 'Review this unit’s equipment in the army roster.'}`
        : getBattleUnitDatasheet(state, unit)?.weapons?.length
          ? `No melee weapon profile is available for ${unit.name}'s saved equipment. Review this unit’s wargear in the army roster.`
          : `No combat datasheet was found for ${unit.name}. Review this unit in the army roster.`
      : '';
    const active = model.activations.some(item => item.unitId === attackerId && item.actionType !== 'not_fight');
    const available = [...model.candidates.fightsFirst, ...model.candidates.normal];
    const unfinished = options.attackers.filter(item => item.eligibilitySource === 'active');
    const fightsFirstIds = new Set(model.candidates.fightsFirst.map(item => item.unitId));
    const unfinishedIds = new Set(unfinished.map(item => item.unitId).filter(id => !fightsFirstIds.has(id)));
    const otherIds = new Set(model.candidates.normal.map(item => item.unitId)
      .filter(id => !fightsFirstIds.has(id) && !unfinishedIds.has(id)));
    const rosterSections = [
      { label:'Fights First', unitIds:fightsFirstIds },
      { label:'Unfinished activations', unitIds:unfinishedIds },
      { label:'Other eligible fighters', unitIds:otherIds }
    ];
    const analysisOptions={attackerId,targetId,weapon:selectedWeapon,incomingAttackMode,perspectivePlayerId,precisionAllocationId};
    const analysisOpen=analysisRequest.isRequested(state,analysisOptions)&&Boolean(attackerId&&targetId&&selectedWeapon);
    const adaptiveOptions={attackerId,targetId};
    const adaptiveOpen=adaptiveRequest.isRequested(state,adaptiveOptions)&&Boolean(attackerId);
    let advice = '';
    if (analysisOpen) {
      try { advice=analysisFor(state,analysisOptions); }
      catch { advice = '<p>Combat profile incomplete. Check unit details; record the physical result below.</p>'; }
    }
    const unitNameColor = unit ? (unit.ownerId === perspectivePlayerId ? '#79bbff' : '#ff8585') : '';
    const pendingBlock = Boolean(pending && pending.unitId !== attackerId);
    const defenseContext={phase:'fight',attackerId,targetId,viewingPlayerId};
    const defenseReview=createFightDefenseReview(state,{attackerId,weapon:selectedWeapon,phase:'fight'});
    const attackControls = `${unit ? `${targetId ? `<div class="combat-workspace__damage"><span>Actual damage</span><div><button type="button" data-fight-damage-minus aria-label="Decrease actual damage">−</button><strong data-fight-damage-value>${damage}</strong><button type="button" data-fight-damage-plus aria-label="Increase actual damage">+</button></div></div>` : ""}
        <button type="button" data-fight-attack ${attackerId && targetId && !pendingBlock ? '' : 'disabled'}>${weaponId ? (selectedWeaponRecorded ? "Record additional weapon damage →" : "Record weapon attack →") : "Record combined damage →"}</button>${weaponId && targetId && !pendingBlock && !precisionAllocationId ? '<button type="button" data-fight-record-total>Record combined damage</button>' : ""}${pendingBlock ? '<small>Resolve the Counteroffensive unit first.</small>' : !targetId ? '<small>Select a target.</small>' : !weaponId ? '<small>Record new damage only. Choose a weapon for forecasts or special weapon effects.</small>' : ''}` : ''}`;
    const fightsFirstPending = Boolean(unit && !selectedOption?.fightsFirst && model.candidates.fightsFirst.length);
    const topControls = `${unitNameColor ? `<style>.combat-workspace[data-combat-phase="fight"] .combat-workspace__panel h1{color:${unitNameColor}}</style>` : ''}<h1>${esc(unit ? fighterLabel(unit.id) : 'Select a fighter')}</h1>

      ${state.phase === 'fight' ? renderPhaseSelectedVitals(state,attackerId) : ''}${renderCounteroffensiveInterrupt(state,{attackerId})}${renderLiveDefenseControls(state,defenseContext)}`;
    const controls = `${state.phase !== 'fight' ? '<p class="combat-workspace__error" role="status">Viewing Fight. Return to the current game phase and advance to Fight before recording an activation.</p>' : ''}
      ${error ? `<p class="combat-workspace__error" role="alert">${esc(error)}</p>` : ''}
      
      ${!unit ? `<p>Choose a fighter on the map or open Units · ${fightsFirstIds.size} Fights First · ${unfinishedIds.size} unfinished.</p>` : ''}
      ${unit ? `        ${fightsFirstPending ? '<section class="combat-workspace__card" role="status"><strong>Fights First still pending</strong><p>Chargers and Fights First units are selected before other fights. Players alternate, and the non-active player chooses first when eligible. This is a tabletop reminder; confirmed results can be recorded out of order.</p></section>' : ''}
        ${selectedOption?.eligibilitySource === 'tabletop-confirmed' ? '<p><small>Tabletop-confirmed eligibility: this formation was not inferred as engaged by the saved app state. The physical table is authoritative.</small></p>' : ''}
        ${options.overrunAvailable ? '<section class="combat-workspace__card" role="status"><strong>Charged, no recorded engagement</strong><p>This formation charged this turn and has no remaining recorded engagement. Confirm the legal Pile In and the new target on the table. No universal distance is stored for that move.</p></section>' : ''}
        <div class="fight-quick-target"><button type="button" data-fight-map-target aria-pressed="${String(selectingTarget)}">${selectingTarget ? 'Map: choose target' : 'Map target'}</button>
        <label>Target<select data-fight-target><option value="">Choose target…</option>${options.targets.map(target => `<option value="${esc(target.unitId)}" ${target.unitId === targetId ? 'selected' : ''}>${esc(fighterLabel(target.unitId))}</option>`).join('')}</select></label>
        <button type="button" data-fight-change-fighter>Change fighter</button></div>
        ${weaponNotice ? `<p class="combat-workspace__error" role="status">${esc(weaponNotice)}</p>` : ''}
        ${selectedWeapon?.characteristics?.extraAttacks ? '<p><strong>Extra Attacks:</strong> record this weapon in addition to the model’s main melee weapon during the same activation.</p>' : ''}
        ${selectedWeapon?.characteristics?.cleave && targetId ? `<label><input type="checkbox" data-fight-cleave-split ${cleaveSplit?'checked':''}> Split this weapon’s attacks · no Cleave</label>` : ''}
        ${renderCombatAttackReference(state, { phase:'fight', attackerId, targetId, weapons, selectedWeaponId:weaponId, selectableWeapons:true, defenseReview, recordedWeaponIds, combinedDamageRecorded })}
        ${renderCustodesKatahPhasePanel(state, { phase: 'fight', unitId: attackerId, playerId: viewingPlayerId, selectedToFight: Boolean(selectedOption && !incomingAttackMode) })}
        ${renderFightManeuvers(state, attackerId)}
      ${renderTargetDefenseReminders(state, {targetUnitId:targetId,allocationTargetId:precisionAllocationId,attackerId,weapon:selectedWeapon,phase:'fight',viewingPlayerId,quickControls:true,entries:defenseReview.remainingEntries(precisionAllocationId??targetId)})}
        ${state.phase==='fight' && targetId && selectedWeapon ? renderCommandRerollControl(state,{unitId:attackerId,rollTypes:commandRerollAttackTypes(selectedWeapon).filter(t=>t!=='hazard'),label:'Fighter'}) + renderCommandRerollControl(state,{unitId:precisionAllocationId ?? targetId,rollTypes:['save'],label:'Defender'}) : ''}
        ${active ? renderCombatHazardRerollControl(state,attackerId) : ''}
        ${precisionOptions.length ? `<label>Precision allocation · optional<select data-fight-precision><option value="">Normal allocation</option>${precisionOptions.map(option => `<option value="${esc(option.unitId)}" ${option.unitId === precisionAllocationId ? 'selected' : ''}>${esc(displayName(option.unitId))}</option>`).join('')}</select><small>Choose an attached Leader only if you allocated this Precision weapon’s wounds to that Character on the tabletop.</small></label>` : ''}
        ${!options.targets.length ? '<p>No deployed enemy formations remain.</p>' : ''}
        ` : ''}
      <aside class="combat-workspace__card combat-workspace__advisor" aria-label="${incomingAttackMode ? 'Incoming damage estimate' : 'Fight Tactical Advisor'}"><h2>${incomingAttackMode ? 'Incoming attack' : 'Tactical Advisor'}</h2>
        ${attackerId&&targetId&&selectedWeapon
          ? '<button type="button" data-fight-full-analysis aria-expanded="'+analysisOpen+'">'+(analysisOpen?'Hide detailed analysis':'Calculate detailed Fight analysis')+'</button>'+
            (analysisOpen?(advice||'<p>Detailed estimate unavailable.</p>'):'<small>Optional · expected damage, retaliation, survival and rules. Combat recording does not require this calculation.</small>')
          : '<p>Select a fighter, melee weapon and target to calculate detailed analysis.</p>'}
      </aside>
      ${attackerId&&!incomingAttackMode?'<button type="button" data-fight-adaptive-analysis aria-expanded="'+adaptiveOpen+'">'+(adaptiveOpen?'Hide adaptive execution':'Review adaptive execution')+'</button>':''}
      <details data-view-key="fight-guidance"><summary>Fight timing &amp; guidance</summary><p><small>Record either army in any order; on the tabletop, alternate eligible fighters and resolve Fights First before normal fights. Confirm legal targets after Pile In. Estimates use recorded wounds, engagements and activations.</small></p></details>
      <details data-view-key="fight-history"><summary>Phase history · ${model.attacks.length} attacks</summary><ol>${model.attacks.map(attack => {
        const targetName = displayName(attack.targetId);
        const allocationName = attack.allocationTargetId ? displayName(attack.allocationTargetId) : attack.allocationTargetName;
        const target = allocationName && allocationName !== targetName ? `${targetName} (${allocationName})` : targetName;
        return `<li>${esc(displayName(attack.attackerId))} · ${esc(attack.weaponName ?? attack.weaponId ?? 'Melee attack')} → ${esc(target)} · ${esc(attack.actualDamage ?? attack.totalDamage)} damage</li>`;
      }).join('')}</ol><small>${model.activations.length} unit choices recorded</small></details>`;
    const endPrompt = endReview ? `<section class="combat-end-review phase-end__review" role="region" aria-label="End Fight confirmation"><strong>End Fight?</strong><p>Close all open activations.${available.length ? ' Record these remaining inferred combats as not fighting: ' + available.map(item => esc(item.name)).join(', ') + '.' : ''}</p><button class="phase-end__primary" type="button" data-fight-confirm-end>Confirm · End Fight</button><button class="phase-end__secondary" type="button" data-fight-cancel-end>Keep fighting</button></section>` : '';
    const finishUnitControl = active && unit ? '<button type="button" data-fight-finish-entry>Finish unit</button>' : '';
    const endFightControl = endReview ? '' : active && unit ? '<button class="phase-end__primary" type="button" data-phase-end-disabled disabled>End Fight · Review remaining →</button>' : `<button class="phase-end__review-button" type="button" data-fight-complete ${state.phase === 'fight' ? '' : 'disabled'}>End Fight · Review remaining →</button>`;
    const selectableIds = state.units.filter(unit => unit.status === 'deployed').map(unit => unit.id);
    const targetIds = targetId ? [targetId] : [];
    const fightStyles = new URL('./styles/fight-panel.css?v=target-row-dec15', import.meta.url).href;
    // Use the recording selection, never the inspected map unit, as identity.
    const identityItem = (caption, name) => `<span class="combat-map-toolbar-identity__item" title="${esc(caption + ': ' + name)}"><small>${caption}</small><strong>${esc(name)}</strong></span>`;
    const identity = `<div class="combat-map-toolbar-identity" data-fight-map-identity aria-live="polite" aria-label="Fight attacker and target">${identityItem('Attacker',attackerId ? fighterLabel(attackerId) : 'Choose fighter')}${identityItem('Target',targetId ? fighterLabel(targetId) + (precisionAllocationId ? ' · Precision: ' + displayName(precisionAllocationId) : '') : 'Choose target')}</div>`;
    const mapPerspective=perspectivePlayerId ?? state.activePlayer;
    const mapReused=mapSurface.render({state,inspectedId,perspectivePlayerId:mapPerspective,identity,renderScreen:mapMarkup=>
      `<link rel="stylesheet" href="${esc(fightStyles)}">` + renderCombatWorkspace({
      state, mapView, phase:'fight', perspectivePlayerId:perspectivePlayerId ?? state.activePlayer,
      selectedUnitId:attackerId, mapSelectedUnitId:inspectedId, selectableIds, targetIds, rosterSections, reminderUnitId:incomingAttackMode?targetId:attackerId, topControls, controls:'', leadControls:controls, showIdentity:false,
      adaptiveContext:{targetId},mapMarkup,mapExtra:identity,showAdaptiveExecution:adaptiveOpen,
      afterRuleReminders:endReview ? renderContextualUnitPrompts(state,{playerId:viewingPlayerId,window:'phase-end'}) : '',
      footer:`<div class="fight-quick-attack">${attackControls}</div><div class="fight-quick-navigation">${unit && !active ? '<button type="button" data-fight-skip>Do not fight</button>' : ''}${finishUnitControl}${unit ? '<button class="phase-end__secondary" type="button" data-workspace-panel-close aria-label="Hide phase panel">Close panel</button>' : ''}${endFightControl}</div>${endPrompt}`
    })});

    if (unit) container.querySelector('.combat-workspace')?.classList.add('is-recording-fight');
    if (targetId) container.querySelector('.combat-workspace')?.classList.add('has-attack-reference');
    restoreView();
    if(resetPanelScroll){
      const panel=container.querySelector('.combat-workspace__panel');
      if(panel)panel.scrollTop=0;
      const body=container.querySelector('.combat-workspace__scroll');
      if(body)body.scrollTop=0;
      resetPanelScroll=false;
    }
    bindCommandRerollControls(container,session,message=>{error=message;render();});
    bindLiveDefenseControls(container,session,defenseContext,message=>{error=message;render();});
    if(!mapReused)mapView.bind(container, undefined, undefined, session);
    bindCustodesKatahActions(container, session, message => { error = message; }, render);
    const choose = id => {
      if (!state.units.some(unit => unit.id === id && unit.status === 'deployed')) return;
      if(pending&&id!==pending.unitId){error='Resolve the Counteroffensive unit first.';render();return;}
      inspectedId = id;
      selectingTarget = false;
      if (!options.attackers.some(unit => unit.unitId === id)) {
        const skipped = model.activations.some(item => item.unitId === id && item.actionType === 'not_fight');
        reset(); unitSelection?.select(state, id);
        error = skipped || isCombatActivationFinished(state, id, 'fight') ? 'This unit has finished its Fight activation this turn.' : 'This unit is not available as a separate deployed Fight formation.'; render(); return;
      }
      if (id !== attackerId) { reset(); attackerId = id; resetPanelScroll=true; }
      unitSelection?.select(state, id);
      error = ''; render();
    };
    const chooseTarget = id => {
      resetPanelScroll=true;
      targetId = id; precisionAllocationId = null; damage = 0;
      // The selected map unit remains the fighter; targets have their own outline.
      inspectedId = attackerId;
      if (inspectedId) unitSelection?.select(state, inspectedId);
      error = ''; render();
    };
    bindCombatMap(container, { state, selectedUnitId:inspectedId, targetIds, selectableIds, markerController, onRosterSelect:choose, onSelect:id => {
      const panelClosed = container.closest?.('[data-battle-workspace]')?.getAttribute('data-right-collapsed') === 'true';
      if (!panelClosed && selectingTarget && attackerId && options.targets.some(unit => unit.unitId === id)) chooseTarget(id);
      else choose(id);
    } });
    container.querySelector('[data-fight-change-fighter]')?.addEventListener('click', () => {
      if(pending){error='Resolve the Counteroffensive unit first.';render();return;}
      reset(); inspectedId = null; resetPanelScroll=true; error = ''; render();
    });
    container.querySelector('[data-fight-map-target]')?.addEventListener('click', () => {
      selectingTarget = !selectingTarget; render();
    });
    container.querySelectorAll('[data-fight-weapon-choice]').forEach(button => button.addEventListener('click', () => {
      const choice = button.getAttribute('data-fight-weapon-choice');
      if (!weapons.some(weapon => weapon.id === choice)) return;
      if(weaponId!==choice)cleaveSplit=false; weaponId = choice; selectingTarget = true; precisionAllocationId = null; damage = 0; error = ''; render();
    }));
    container.querySelector('[data-fight-target]')?.addEventListener('change', event => chooseTarget(event.target.value || null));
    container.querySelector('[data-fight-cleave-split]')?.addEventListener('change',event=>{cleaveSplit=event.target.checked;render();});
    container.querySelector('[data-fight-precision]')?.addEventListener('change', event => { precisionAllocationId = event.target.value || null; damage = 0; error = ''; render(); });
    container.querySelector('[data-fight-full-analysis]')?.addEventListener('click',()=>{analysisRequest.toggle(state,analysisOptions);render();});
    container.querySelector('[data-fight-adaptive-analysis]')?.addEventListener('click',()=>{adaptiveRequest.toggle(state,adaptiveOptions);render();});
    const skip = () => renderCoordinator.batch(() => {
      if (!attackerId || active) return;
      try {
        activateFightUnit(session, { unitId:attackerId, actionType:'not_fight', tabletopConfirmed:true });
        reset();
        error = '';
      } catch (cause) { error = cause?.message ?? String(cause); }
      render();
    });
    container.querySelector('[data-fight-skip]')?.addEventListener('click', skip);
    container.querySelector('[data-fight-finish-entry]')?.addEventListener('click', () => renderCoordinator.batch(()=>{
      try {
        finishCombatUnit(session, attackerId);
        if (attackerId) {
          try {
            const note = advice ?? null;
            session.dispatch({ type: COMMAND_TYPES.RECORD_DECISION_SNAPSHOT, payload: {
              unitId: attackerId, actionType: "fight",
              targetId: targetId ?? null,
              weaponName: weapons.find(w => w.id === weaponId)?.name ?? null,
              advisorNote: note
            } });
          } catch {}
        }
        reset(); error = '';
      } catch (cause) { error = cause?.message ?? String(cause); }
      render();
    }));
    for (const [selector, delta] of [['[data-fight-damage-minus]', -1], ['[data-fight-damage-plus]', 1]]) {
      container.querySelector(selector)?.addEventListener('click', () => { damage = Math.max(0, damage + delta); const value = container.querySelector('[data-fight-damage-value]'); if (value) value.textContent = damage; });
    }
    container.querySelectorAll('[data-counteroffensive-use]').forEach(button=>button.addEventListener('click',()=>renderCoordinator.batch(()=>{
      try {
        const command=counteroffensiveInterruptCommand(session.getState(),button);
        session.dispatch(command);
        // If the player already chose this fighter and its defender/weapon,
        // classifying the activation must not discard the entered attack.
        if(attackerId!==command.payload.unitId){
          reset();attackerId=command.payload.unitId;selectingTarget=true;
        }
        inspectedId=attackerId;endReview=false;resetPanelScroll=true;
        unitSelection?.select(session.getState(),attackerId);
        error='';
      } catch(cause) {error=cause?.message??String(cause);}
      render();
    })));
    const recordDamage=(forceCombined=false)=>renderCoordinator.batch(()=>{
      const weapon = weapons.find(item => item.id === weaponId);
      const combined=forceCombined||!weaponId;
      if (!attackerId || !targetId || (!combined&&!weapon) || pendingBlock || (combined&&precisionAllocationId)) return;
      try {
        if (!active) activateFightUnit(session, { unitId:attackerId, actionType:'fight', tabletopConfirmed:true });
        resolveFightAttack(session, { attackerId, targetId, allocationTargetId: precisionAllocationId, weapon:combined?undefined:weapon, combinedResult:combined, actualDamage:damage });
        if(combined){weaponId=null;cleaveSplit=false;}
        targetId = null; precisionAllocationId = null; damage = 0; inspectedId = attackerId; unitSelection?.select(session.getState(),attackerId); error = '';
      } catch (cause) { error = cause?.message ?? String(cause); }
      render();
    });
    container.querySelector('[data-fight-attack]')?.addEventListener('click',()=>recordDamage());
    container.querySelector('[data-fight-record-total]')?.addEventListener('click',()=>recordDamage(true));
    container.querySelector('[data-fight-complete]')?.addEventListener('click', requestPhaseEnd);
    container.querySelector('[data-fight-cancel-end]')?.addEventListener('click', () => { endReview = false; render(); });
    container.querySelector('[data-fight-confirm-end]')?.addEventListener('click', () => {
      try { endReview = false; finishFightPhase(session, { confirmRemaining:true }); }
      catch (cause) { error = cause?.message ?? String(cause); render(); }
    });
    return model;
  }
  function requestPhaseEnd() {
    endReview = true; error = ''; render();
    container.querySelector('[data-fight-cancel-end]')?.focus?.();
  }
  const unbindMapCorrection = bindLiveMapPositionCorrection(container, session,
    { phase:"fight", onError:message => { error = message; render(); } });
  const unsubscribe = session.subscribe(render);
  render();
  return { getState:session.getState, render, requestPhaseEnd, destroy:() => { renderCoordinator.destroy(); unsubscribe(); unbindMapCorrection(); container.replaceChildren(); } };
}
