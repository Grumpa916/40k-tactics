import { renderQuickHeroic, quickHeroicCommand } from './heroic-quick-controls.js';
import { heroicInterventionOffer } from '../rules/fight-maneuvers.js';
import { renderCommandRerollControl, commandRerollControlCommand, bindCommandRerollControls } from './command-reroll-controls.js';
import { renderPhaseSelectedVitals } from './phase-selected-vitals.js';
import { createLiveMapView } from './live-map-view.js';
import { getChargeViewModel, recordChargeOutcomeForSession, recordChargeDeclinedForSession, finishChargePhase } from '../application/charge-workflow.js';
import { renderCombatWorkspace, bindCombatMap, escapeHtml as esc } from './combat-workspace.js';
import { captureViewContinuity } from './view-continuity.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getChargeOpportunity, getChargeTargetPriorities } from '../rules/tactical-charge-opportunity.js';
import { getCombatFormationMembers } from '../rules/battle-unit-reference.js';
import { isOpponentTurnFor } from '../rules/tactical-opponent-turn.js';
import { bindHeroicInterventionControls, fightManeuverCommand, renderHeroicIntervention } from './fight-maneuver-controls.js';
import { renderOverwatchInterrupt, overwatchInterruptCommand } from './overwatch-interrupt-controls.js';

function modelsFor(unit) {
  return Array.isArray(unit.models) && unit.models.length
    ? unit.models
    : unit.position ? [{ id: unit.id, position: unit.position }] : [];
}

function clampFormationDelta(formation, dx, dy) {
  const positions = formation
    .flatMap(modelsFor)
    .map(model => model?.position)
    .filter(position => Number.isFinite(position?.x) && Number.isFinite(position?.y));
  if (!positions.length) return { dx, dy };
  const minX = Math.min(...positions.map(position => position.x));
  const maxX = Math.max(...positions.map(position => position.x));
  const minY = Math.min(...positions.map(position => position.y));
  const maxY = Math.max(...positions.map(position => position.y));
  return {
    dx: Math.max(-minX, Math.min(60 - maxX, dx)),
    dy: Math.max(-minY, Math.min(44 - maxY, dy))
  };
}

function percent(value) {
  return Number.isFinite(value) ? Math.round(value * 100) + '%' : '—';
}

function chargePrioritySummary(advice) {
  const chance = Number.isFinite(advice?.successProbability)
    ? `${advice.measuredDistance}″ · ${percent(advice.successProbability)} success`
    : Number.isFinite(advice?.mapSuccessProbability)
      ? `Map ≈ ${advice.mapDistance}″ · ~${percent(advice.mapSuccessProbability)} success`
      : 'Measure on table for exact charge chance';
  const fight = advice?.projectedFight?.available
    ? `${advice.projectedFight.expectedDamage.toFixed(1)} expected Fight damage`
    : 'Fight damage unavailable';
  const counter = advice?.projectedCounterFight?.available
    ? ` · counter ≈ ${advice.projectedCounterFight.expectedDamage.toFixed(1)}`
    : '';
  const strategic = advice?.strategicContext?.label ?? 'unknown';
  const flip = advice?.strategicContext?.objectiveSwing?.potentialFlip ? ' · objective swing possible' : '';
  return { chance, fight: fight + counter, strategic: `Strategic value: ${strategic}${flip}` };
}

export function createChargeTabletopScreen(container, { session, perspectivePlayerId = null, unitSelection = null }) {
  const mapView = createLiveMapView();
  let selectedUnitId = unitSelection?.get(session.getState()) ?? null;
  let targetIds = new Set();
  let distances = new Map();
  let error = '';
  let selectionNotice = '';
  let heroicEndOpen=false,heroicDetailed=false;
  let heroicSelection={unitId:null,mode:null,targetIds:[]};
  const resetHeroic=()=>{heroicDetailed=false;heroicSelection={unitId:null,mode:null,targetIds:[]};};
  let livePointerDrag = null;
  const clearSelection = () => { selectedUnitId = null; targetIds = new Set(); distances = new Map(); selectionNotice = ''; };
  const completeMeasurements = () => targetIds.size > 0 && [...targetIds].every(id => Number.isFinite(distances.get(id)));

  function render() {
    const restoreView = captureViewContinuity(container);
    const state = session.getState();
    const activePlayerId = state.activePlayer ?? state.battle?.activePlayerId;
    const defending = isOpponentTurnFor(state, perspectivePlayerId ?? state.players?.[0]?.id);
    // An optional reaction at the end of Charge, never a forced stop on the normal phase transition.
    const availableHeroic=heroicInterventionOffer(state,{endConfirmed:true});
    const heroicOffer=heroicEndOpen?availableHeroic:null;
    if(heroicEndOpen&&!heroicOffer){heroicEndOpen=false;resetHeroic();}
    const reactingArmy=availableHeroic?(state.players??[]).find(player=>player.id===availableHeroic.playerId)?.name??availableHeroic.playerId:null;
    const model = getChargeViewModel(state, { perspectivePlayerId: perspectivePlayerId ?? state.activePlayer });
    if (!model.candidates.some(item => item.unit.unitId === selectedUnitId)) clearSelection();
    const candidate = model.candidates.find(item => item.unit.unitId === selectedUnitId);
    const valid = new Set((candidate?.targets ?? []).map(item => item.targetUnitId));
    for (const id of targetIds) if (!valid.has(id)) { targetIds.delete(id); distances.delete(id); }
    const targets = candidate?.targets ?? [];
    const nearbyTargets = targets.filter(item => item.rangeStatus !== 'outside-map-envelope');
    const priorities = candidate && !defending ? getChargeTargetPriorities(state, {
      playerId:activePlayerId,
      attackerId:candidate.unit.unitId,
      targets:nearbyTargets,
      measuredDistances:distances,
      limit:3
    }) : [];
    const selectableIds = heroicOffer?[...heroicOffer.units.map(u=>u.id),...heroicOffer.enemies.map(u=>u.id)]:[...model.candidates.map(item => item.unit.unitId), ...valid];
    const rosterSections = [{ label:'Eligible chargers', unitIds:new Set(model.candidates.map(item => item.unit.unitId)) }];
    const topControls = `${!candidate && !heroicEndOpen ? '<h1>Select a charging unit</h1>' : ''}
      ${state.phase !== 'charge' ? '<p class="combat-workspace__error" role="status">Viewing Charge. Return to the current game phase and advance to Charge to record an outcome.</p>' : ''}
      ${error ? `<p class="combat-workspace__error" role="alert">${esc(error)}</p>` : ''}
      ${selectionNotice && !heroicEndOpen ? `<small data-charge-selection-notice role="status">${esc(selectionNotice)}</small>` : ''}
      ${!candidate && !heroicEndOpen ? '<small>Choose a charger on the map or open Units.</small>' : ''}
      ${heroicEndOpen ? `<small>Reacting army · ${esc(reactingArmy)}</small><button class="phase-end__primary" type="button" data-heroic-decline ${model.canComplete ? '' : 'disabled'}>No Heroic Intervention · Fight →</button>` : availableHeroic && model.canComplete ? `<button type="button" data-heroic-open>Heroic Intervention · End of Charge · ${esc(reactingArmy)}</button>` : ''}`.trim();
    const resultControls = candidate && state.phase === 'charge' ? `<div class="combat-workspace__charge-results" role="group" aria-label="Record charge result">
        <button type="button" data-charge-success ${completeMeasurements() ? '' : 'disabled'}>Charge successful</button>
        <button type="button" data-charge-failed ${completeMeasurements() ? '' : 'disabled'}>Charge failed</button>
        <button type="button" data-charge-decline>Do not charge</button>
      </div>` : '';
    const advisor = candidate ? `${defending ? `<aside class="combat-workspace__card combat-workspace__advisor" data-incoming-charge-advisor aria-label="Incoming charge threats">
        <h2>Incoming charge · Defensive review</h2>
        <p>Review the enemy charger and your threatened units. Confirm the declared targets and measured distance on the tabletop; map positions do not establish charge legality.</p>
        ${targets.slice(0, 4).map(target => {
          let advice = null;
          try {
            advice = getChargeOpportunity(state, {
              playerId: activePlayerId, attackerId: candidate.unit.unitId,
              targetUnitId: target.targetUnitId, mapDistance: target.targetDistance,
              measuredDistance: distances.get(target.targetUnitId) ?? null
            });
          } catch {}
          const chance = advice?.successProbability ?? advice?.mapSuccessProbability;
          const damage = advice?.projectedFight?.available ? advice.projectedFight.expectedDamage : null;
          return `<p><strong>${esc(target.target?.name ?? target.name)}</strong> · ${Number.isFinite(chance) ? esc(percent(chance)) + ' estimated charge chance' : 'confirm measured distance'}
            ${Number.isFinite(damage) ? ` · about ${esc(damage.toFixed(1))} incoming Fight damage` : ''}
            <small>${Number.isFinite(distances.get(target.targetUnitId)) ? 'Tabletop distance entered' : 'Approximate map only'}</small></p>`;
        }).join('') || '<p>No nearby target established by the map. Check the tabletop for legal charge threats.</p>'}
        <small>Estimates are optional references, not permission, range or damage rulings. Check defensive abilities when the target is declared.</small>
      </aside>` : `<aside class="combat-workspace__card combat-workspace__advisor" aria-label="Charge Tactical Advisor priorities"><h2>Charge Priorities · Top ${priorities.length} of ${nearbyTargets.length} nearby</h2>
        ${priorities.length ? priorities.map(({ rank, target, advice }) => {
          const summary = chargePrioritySummary(advice);
          return `<section class="combat-workspace__card">
            <button type="button" data-charge-priority-target="${esc(target.targetUnitId)}"><strong>#${rank} ${esc(target.name)}</strong></button>
            <small>${esc(summary.chance)}</small>
            <p>${esc(summary.fight)}</p>
            <p><strong>${esc(summary.strategic)}</strong></p>
            <p>${esc(advice.recommendation)}</p>
          </section>`;
        }).join('') : '<p>No nearby map targets. Select an enemy above only after confirming the charge on the tabletop.</p>'}
      </aside>`}` : '';
    const leadControls = `${candidate && state.phase === 'charge' ? renderPhaseSelectedVitals(state,selectedUnitId) : ''}
      ${candidate ? `      <h2>Record Charge</h2>
      ${completeMeasurements() && state.phase==='charge' ? renderCommandRerollControl(state,{unitId:selectedUnitId,rollTypes:['charge']}) : ''}
      ${resultControls}
        ${targets.map(item => {
          const measured = distances.get(item.targetUnitId);
          let exactChance = null;
          if (Number.isFinite(measured)) {
            try {
              exactChance = getChargeOpportunity(state, {
                playerId:activePlayerId,
                attackerId:candidate.unit.unitId,
                targetUnitId:item.targetUnitId,
                measuredDistance:measured,
                mapDistance:item.targetDistance
              }).successProbability;
            } catch {}
          }
          return `<section class="combat-workspace__card">
          <button type="button" data-charge-target-toggle="${esc(item.targetUnitId)}" aria-pressed="${targetIds.has(item.targetUnitId)}">${targetIds.has(item.targetUnitId) ? '✓ ' : '+ '}${esc(item.target.name)}</button>
          <small>${Number.isFinite(item.targetDistance) ? `Map ≈ ${esc(item.targetDistance)}″ · ` : "Map distance unknown · "}${esc(item.rangeStatus === 'outside-map-envelope' ? 'outside approximate range · confirm on tabletop' : item.rangeStatus === 'borderline' ? 'borderline · measure on table' : item.confidence + ' confidence')}</small>
          ${targetIds.has(item.targetUnitId) ? `<div class="combat-workspace__presets">${Array.from({ length:11 }, (_, i) => i + 2).map(n => `<button type="button" data-charge-distance="${esc(item.targetUnitId)}" data-charge-distance-value="${n}" aria-label="${esc(item.target.name)} measured distance ${n} inches" aria-pressed="${distances.get(item.targetUnitId) === n}">${n}″</button>`).join('')}</div><small>Measured: ${Number.isFinite(measured) ? measured + '″ · ' + percent(exactChance) + ' success' : 'choose distance for exact 2D6 chance'}</small>` : ''}
        </section>`;
        }).join('')}` : ''}
`;
    const controls = `${advisor}
      <details><summary>Charge history · ${model.outcomes.length}</summary><ol>${model.outcomes.map(item => `<li>${esc(item.unit.name)} · ${esc(item.outcome)} · ${item.targets.map(t => esc(t.name) + (Number.isFinite(item.measuredDistances?.[t.unitId])?' ('+esc(item.measuredDistances[t.unitId])+'″)':' (tabletop confirmed)')).join(', ')}</li>`).join('')}</ol></details>`;
    container.innerHTML = renderCombatWorkspace({
      state, mapView, phase:'charge', perspectivePlayerId:perspectivePlayerId ?? state.activePlayer,
      interactivePlayerId:state.phase === 'charge' ? heroicOffer?.playerId??activePlayerId : null,
      selectedUnitId:heroicEndOpen?heroicSelection.unitId:selectedUnitId, selectableIds, targetIds:heroicEndOpen?heroicSelection.targetIds:[...targetIds], rosterSections, controls, topControls,
      leadControls:heroicEndOpen?'<button type="button" data-heroic-cancel>Return to Charge</button>'+(heroicDetailed?'<button type="button" data-heroic-quick-back>Quick result instead</button>'+renderHeroicIntervention(state,{endConfirmed:true}):renderQuickHeroic(state,heroicOffer,heroicSelection)):leadControls,
      adaptiveContext:{ targetId:[...targetIds][0] ?? null, measuredDistance:distances.get([...targetIds][0]) ?? null },
      footer:`${renderOverwatchInterrupt(state,{selectedUnitId})}${heroicEndOpen?'':`<button class="phase-end__primary" type="button" data-charge-complete ${model.canComplete ? '' : 'disabled'}>End Charge · Fight →</button>`}`
    });

    restoreView();
    bindCommandRerollControls(container,session,message=>{error=message;render();});
    mapView.bind(container, undefined, undefined, session);
    const chooseUnit = id => {
      if (id === selectedUnitId) {
        if (selectionNotice) { selectionNotice = ''; render(); }
        return;
      }
      selectedUnitId = id; unitSelection?.select(state, id); targetIds = new Set(); distances = new Map(); error = ''; selectionNotice = ''; render();
    };
    const toggleTarget = id => {
      if (targetIds.has(id)) { targetIds.delete(id); distances.delete(id); } else targetIds.add(id);
      error = ''; selectionNotice = ''; render();
    };
    const selectPriorityTarget = id => {
      if (!valid.has(id)) return;
      targetIds.add(id);
      error = ''; selectionNotice = '';
      render();
    };
    bindCombatMap(container, { state, selectedUnitId:heroicEndOpen?heroicSelection.unitId:selectedUnitId, targetIds:heroicEndOpen?heroicSelection.targetIds:[...targetIds], selectableIds, onSelect:id => {
      if(heroicEndOpen){
        if(heroicDetailed)return;
        if(heroicOffer?.units.some(u=>u.id===id)){changeHeroicUnit(id);return;}
        if(heroicSelection.unitId&&heroicSelection.mode&&heroicOffer?.enemies.some(u=>u.id===id&&(heroicSelection.mode!=='leap-to-defend'||u.charged))){toggleHeroicTarget(id);return;}
        return;
      }
      if (valid.has(id)) toggleTarget(id);
      else if (model.candidates.some(item => item.unit.unitId === id)) chooseUnit(id);
      else {
        const completed = model.outcomes.find(item => item.unit.unitId === id);
        if (completed) {
          error = '';
          selectionNotice = completed.unit.name + ' already has a recorded charge outcome this phase.' +
            (candidate ? ' ' + candidate.unit.name + ' remains selected.' : ' Select an available charger.');
        } else {
          selectionNotice = '';
          error = 'Select an available charger, then one of its recommended enemy targets. Map range remains approximate.';
        }
        render();
      }
    } });
    container.querySelectorAll('[data-charge-priority-target]').forEach(button => button.addEventListener('click', () => selectPriorityTarget(button.getAttribute('data-charge-priority-target'))));
    container.querySelectorAll('[data-charge-target-toggle]').forEach(button => button.addEventListener('click', () => toggleTarget(button.getAttribute('data-charge-target-toggle'))));
    container.querySelectorAll('[data-charge-distance-value]').forEach(button => button.addEventListener('click', () => {
      distances.set(button.getAttribute('data-charge-distance'), Number(button.getAttribute('data-charge-distance-value')));
      error = ''; selectionNotice = ''; render();
    }));
    const record = succeeded => {
      if (!selectedUnitId || !completeMeasurements()) return;
      const payload = { unitId:selectedUnitId, succeeded, targetIds:[...targetIds], measuredDistances:Object.fromEntries(distances) };
      try {
        recordChargeOutcomeForSession(session, payload);
        clearSelection(); error = '';
      } catch (cause) { error = cause?.message ?? String(cause); }
      render();
    };
    container.querySelector('[data-charge-success]')?.addEventListener('click', () => record(true));
    container.querySelector('[data-charge-failed]')?.addEventListener('click', () => record(false));
    container.querySelector('[data-charge-decline]')?.addEventListener('click', () => {
      if (!selectedUnitId) return;
      try { recordChargeDeclinedForSession(session, { unitId:selectedUnitId }); clearSelection(); error = ''; }
      catch (cause) { error = cause?.message ?? String(cause); }
      render();
    });
    if(heroicDetailed)bindHeroicInterventionControls(container);
    const changeHeroicUnit=id=>{heroicSelection={unitId:id,mode:null,targetIds:[]};error='';render();};
    const changeHeroicMode=mode=>{heroicSelection={...heroicSelection,mode,targetIds:[]};error='';render();};
    const toggleHeroicTarget=id=>{heroicSelection={...heroicSelection,targetIds:heroicSelection.targetIds.includes(id)?heroicSelection.targetIds.filter(t=>t!==id):[...heroicSelection.targetIds,id]};error='';render();};
    for(const [attr,handler] of [['data-heroic-quick-unit',changeHeroicUnit],['data-heroic-quick-mode',changeHeroicMode],['data-heroic-quick-target',toggleHeroicTarget]])container.querySelectorAll('['+attr+']').forEach(button=>button.addEventListener('click',()=>handler(button.getAttribute(attr))));
    const quickResult=succeeded=>{try{session.dispatch(quickHeroicCommand(session.getState(),heroicSelection,succeeded));heroicEndOpen=false;resetHeroic();error='';}catch(cause){error=cause?.message??String(cause);}render();};
    container.querySelector('[data-heroic-quick-success]')?.addEventListener('click',()=>quickResult(true));
    container.querySelector('[data-heroic-quick-fail]')?.addEventListener('click',()=>quickResult(false));
    container.querySelector('[data-heroic-detailed]')?.addEventListener('click',()=>{heroicDetailed=true;render();});
    container.querySelector('[data-heroic-quick-back]')?.addEventListener('click',()=>{heroicDetailed=false;render();});
    container.querySelector('[data-heroic-record]')?.addEventListener('click', event => {
      const command = fightManeuverCommand(event);
      if (!command) return;
      try { session.dispatch(command); heroicEndOpen=false; resetHeroic(); error = ''; }
      catch (cause) { error = cause?.message ?? String(cause); }
      render();
    });
    container.querySelector('[data-heroic-cancel]')?.addEventListener('click',()=>{heroicEndOpen=false;resetHeroic();render();});
    const overwatch = event => {
      const command = overwatchInterruptCommand(event);
      if (!command) return;
      try { session.dispatch(command); error = ''; }
      catch (cause) { error = cause?.message ?? String(cause); }
      render();
    };
    container.querySelector('[data-overwatch-use]')?.addEventListener('click', overwatch);
    container.querySelector('[data-overwatch-decline]')?.addEventListener('click', overwatch);
    // Decline is the same phase transition as the former footer action, not
    // a cancel and not a recorded stratagem. No CP is spent.
    container.querySelector('[data-heroic-decline]')?.addEventListener('click', () => {
      if(!heroicEndOpen || !getChargeViewModel(session.getState(),{perspectivePlayerId:perspectivePlayerId??session.getState().activePlayer}).canComplete)return;
      try { finishChargePhase(session); } catch (cause) { error = cause?.message ?? String(cause); render(); }
    });
    container.querySelector('[data-heroic-open]')?.addEventListener('click', () => {
      const current=session.getState();
      if(heroicEndOpen || !heroicInterventionOffer(current,{endConfirmed:true}) ||
        !getChargeViewModel(current,{perspectivePlayerId:perspectivePlayerId??current.activePlayer}).canComplete)return;
      resetHeroic();selectionNotice='';error='';heroicEndOpen=true;render();
      const scroll=container.querySelector('.combat-workspace__scroll');
      if(scroll)scroll.scrollTop=0;
    });
    container.querySelector('[data-charge-complete]')?.addEventListener('click', () => {
      try { finishChargePhase(session); } catch (cause) { error = cause?.message ?? String(cause); render(); }
    });
    return model;
  }

  function dragDeltaForPointer(drag, event) {
    const rect = drag.board.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height) return null;
    const pointerX = Math.max(0, Math.min(60, (event.clientX - rect.left) / rect.width * 60));
    const pointerY = Math.max(0, Math.min(44, (1 - (event.clientY - rect.top) / rect.height) * 44));
    const state = session.getState();
    const unit = state.units.find(item => item.id === drag.unitId);
    if (!unit) return null;
    const formation = getCombatFormationMembers(state, unit);
    const delta = clampFormationDelta(formation, pointerX - drag.markerX, pointerY - drag.markerY);
    return { ...delta, formation };
  }

  function handleLivePointerDown(event) {
    const marker = event.target?.closest?.('[data-map-unit-id]');
    if (!marker || !marker.closest?.('[data-map-mode="live"]')) return;
    const state = session.getState();
    const activePlayerId = state.activePlayer ?? state.battle?.activePlayerId;
    const unitId = marker.getAttribute('data-map-unit-id');
    const unit = state.units.find(item => item.id === unitId);
    if (state.phase !== 'charge' || state.battle?.status !== 'active') return;
    if (!unit || unit.ownerId !== (heroicEndOpen?heroicInterventionOffer(state,{endConfirmed:true})?.playerId:activePlayerId) || unit.status !== 'deployed') return;
    const board = marker.closest('[data-battlefield-map-board]');
    if (!board) return;
    livePointerDrag = {
      unitId,
      pointerId:event.pointerId,
      startX:event.clientX,
      startY:event.clientY,
      board,
      marker,
      markerX:parseFloat(marker.style.left) / 100 * 60,
      markerY:44 - parseFloat(marker.style.top) / 100 * 44,
      left:marker.style.left,
      top:marker.style.top,
      moved:false
    };
    marker.classList?.add?.('is-dragging');
    try { marker.setPointerCapture?.(event.pointerId); } catch {}
  }

  function handleLivePointerMove(event) {
    const drag = livePointerDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 8) drag.moved = true;
    if (!drag.moved) return;
    const dragged = dragDeltaForPointer(drag, event);
    if (!dragged) return;
    const x = drag.markerX + dragged.dx;
    const y = drag.markerY + dragged.dy;
    event.preventDefault?.();
    drag.marker.style.left = x / 60 * 100 + '%';
    drag.marker.style.top = (44 - y) / 44 * 100 + '%';
  }

  function handleLivePointerUp(event) {
    const drag = livePointerDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    livePointerDrag = null;
    drag.marker.classList?.remove?.('is-dragging');
    if (!drag.moved) return;
    const dragged = dragDeltaForPointer(drag, event);
    if (!dragged) return;
    try {
      const commands = dragged.formation.map(member => ({
        type:COMMAND_TYPES.ADJUST_LIVE_MAP_POSITION,
        payload:{
          unitId:member.id,
          playerId:member.ownerId,
          moves:modelsFor(member).map(model => ({
            modelId:model.id,
            position:{
              x:Math.round((model.position.x + dragged.dx) * 10) / 10,
              y:Math.round((model.position.y + dragged.dy) * 10) / 10
            }
          }))
        }
      }));
      session.dispatchBatch(commands);
      error = '';
    } catch (cause) {
      error = cause?.message ?? String(cause);
      render();
    }
  }

  function handleLivePointerCancel(event) {
    const drag = livePointerDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    livePointerDrag = null;
    drag.marker.classList?.remove?.('is-dragging');
    drag.marker.style.left = drag.left;
    drag.marker.style.top = drag.top;
  }

  container.addEventListener?.('pointerdown', handleLivePointerDown);
  container.addEventListener?.('pointermove', handleLivePointerMove);
  container.addEventListener?.('pointerup', handleLivePointerUp);
  container.addEventListener?.('pointercancel', handleLivePointerCancel);
  const unsubscribe = session.subscribe(render);
  render();
  return {
    getState:session.getState,
    render,
    destroy:() => {
      unsubscribe();
      container.removeEventListener?.('pointerdown', handleLivePointerDown);
      container.removeEventListener?.('pointermove', handleLivePointerMove);
      container.removeEventListener?.('pointerup', handleLivePointerUp);
      container.removeEventListener?.('pointercancel', handleLivePointerCancel);
      container.replaceChildren();
    }
  };
}
