import { getEmergencyCasualtyDetails } from '../rules/emergency-disembark-casualties.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getPendingEmergencyDisembarks, getEmergencyDisembarkBlock, getEmergencyPassengerMembers, getCombatDisembarkBlock } from '../rules/emergency-disembark.js';
import { getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getCommandRerollBlock } from '../engine/command-reroll-transitions.js';
import { tappedMapPosition } from './map-reserve-tray.js';
import { areUnitsEngaged } from '../rules/fight-engagement-state.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field = (name, label, attrs = '') => '<label style="display:grid;gap:4px">' + label + '<input style="min-height:40px" type="number" data-emergency-field="' + name + '" ' + attrs + '></label>';

function renderMemberFields(state,unit,combat=false,simple=false) {
  const {models,wounds} = getLiveUnitVitals(state,unit);
  const casualty = getEmergencyCasualtyDetails(state,unit);
  const casualtyMarkup = (casualty.models.length || casualty.selections.length)
    ? '<details><summary>Casualties and surviving wargear (if models were lost)</summary>' +
      (casualty.models.length ? '<p>Select the tracked models that were lost (not required if all died).</p>' +
    casualty.models.map((model,i)=>'<label style="display:block;min-height:40px"><input type="checkbox" data-emergency-removed-model="' + esc(model.id) + '"> Model ' + (i+1) + ' (' + esc(model.id) + ')</label>').join('') : '') +
      (casualty.selections.length ? '<p>Uniform equipment is deducted with lost models. Enter losses for mixed equipment only.</p>' +
    casualty.selections.map(item=>item.quantity % models === 0 ? '' : '<label style="display:grid;gap:4px">' + esc(item.name) + ' lost (of ' + item.quantity + ')<input type="number" min="0" max="' + item.quantity + '" value="0" step="1" data-emergency-lost-selection="' + esc(item.key) + '" data-before="' + item.quantity + '" style="min-height:40px"></label>').join('') : '') + '</details>' : '';

  const accounting = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px">' +
        field('actualHazardDamage','Actual hazard wounds lost','min="0" max="' + wounds + '" step="1"') +
        field('remainingModels','Surviving models','min="0" max="' + models + '" step="1"') +
        field('remainingWounds','Surviving wounds','min="0" max="' + wounds + '" step="1"') + '</div>';
  const gear=JSON.stringify(casualty.selections.map(({key,quantity})=>({key,quantity})));
  return '<div data-emergency-gear="'+esc(gear)+'" data-before-models="'+models+'">' +
    (simple ? '<details><summary>Adjust hazard results</summary>'+accounting+'</details>' : accounting) + casualtyMarkup + '</div>';
}

export function renderEmergencyDisembarkPanel(state) {
  const pending = getPendingEmergencyDisembarks(state);
  if (!pending.length) return '';
  return '<section data-emergency-disembark-panel aria-label="Emergency Disembark" style="position:relative;padding:12px;border:2px solid #b98939;border-radius:8px;max-height:42vh;overflow:auto;background:var(--panel-bg,#25282e);color:#f5f5f5">' +
    '<h2 style="margin:0">Emergency Disembark required (' + pending.length + ')</h2>' +
    '<p>Resolve passengers immediately after their transport is destroyed, before continuing the battle. Use physical dice and confirm legal tabletop placement.</p>' +
    pending.map(unit=>renderHazardPassenger(state,unit,false)).join('') + '</section>';
}

export function renderCombatDisembarkPanel(state,unit) {
  if(!unit||getCombatDisembarkBlock(state,unit.id)) return '';
  return renderHazardPassenger(state,unit,true);
}
function renderHazardPassenger(state,unit,combat) {
      const transport = state.units.find(item => item.id === unit.transportId);
      const blocked = combat?getCombatDisembarkBlock(state,unit.id):getEmergencyDisembarkBlock(state, unit.id);
      const heading = esc(unit.name ?? unit.id) + ' · ' + esc(transport?.name ?? unit.transportId);
      if (blocked) return '<article><strong>' + heading + '</strong><p role="alert">' + esc(blocked) + (combat?' Resolve legal Tactical, Rapid or special placement instead.':' Do not bypass with ordinary placement. Undo the destruction if it was entered in error.') + '</p></article>';
      const members = getEmergencyPassengerMembers(state,unit);
      const models = members.reduce((sum,member)=>sum+getLiveUnitVitals(state,member).models,0);
      const wounds = members.reduce((sum,member)=>sum+getLiveUnitVitals(state,member).wounds,0);
      const vitals = getLiveUnitVitals(state,unit);
      const keywords = getBattleUnitDatasheet(state,unit)?.keywords ?? unit.keywords;
      const perModel = vitals.models && vitals.startingModels && vitals.startingWounds
        ? vitals.startingWounds / vitals.startingModels : null;
      const simple = members.length===1 && !combat && !vitals.stormShields &&
        Number.isInteger(perModel) && perModel>0 && Number.isInteger(wounds) &&
        Math.ceil(wounds/perModel)===models && Array.isArray(keywords) && keywords.length>0;
      const multiplier = Array.isArray(keywords) && keywords.some(k=>['VEHICLE','MONSTER'].includes(String(k).toUpperCase())) ? 3 : 1;
      const rerollBlock = getCommandRerollBlock(state,{unitId:unit.id,rollType:'hazard',hazardContext:combat?'combat-disembark':'emergency-disembark'});
      return '<details ' + (combat?'':'open ') + 'data-emergency-mode="'+(combat?'combat':'emergency')+'" data-emergency-passenger="' + esc(unit.id) + '"' +
        (simple ? ' data-emergency-auto data-before-wounds="'+wounds+'" data-per-model="'+perModel+'" data-multiplier="'+multiplier+'"' : '') + '><summary style="min-height:40px"><strong>' + (combat?'Combat Disembark · ':'') + heading + '</strong> · ' + models + ' models / ' + wounds + ' wounds</summary>' +
        (combat?'<label style="display:block;min-height:40px"><input type="checkbox" data-emergency-check="tacticalPlacementImpossible"> Tactical setup is impossible; transport has not moved or remained stationary.</label>':'') +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px">' +
        field('failedRolls','Failed hazard dice (1–2)','min="0" max="' + models + '" step="1" value="0"') +
        (rerollBlock ? '' : '<label style="min-height:44px"><input type="checkbox" data-emergency-check="rerollPerformed"> Command Re-roll used (1 CP)</label>') +
        '</div><p>Enter the final failed dice count after any re-roll.</p>' +
        '<div><button type="button" data-emergency-pick style="min-height:44px">Place formation on map</button> <span data-emergency-position-status role="status">No position selected</span>' +
        '<input type="hidden" data-emergency-field="x"><input type="hidden" data-emergency-field="y"></div>' +
        '<div data-emergency-engaged-ids="'+esc(JSON.stringify((state.units??[]).filter(enemy=>enemy.ownerId!==unit.ownerId && enemy.status==='deployed' && areUnitsEngaged(state,unit.transportId,enemy.id)).map(enemy=>enemy.id)))+'">' +
        '<label style="display:block;min-height:44px"><input type="checkbox" data-emergency-engaged-confirmed> Engaged placement confirmed legal</label></div>' + (members.length>1
          ? '<p>Enter one shared hazard roll. Attached formation · '+models+' models. One map position applies to the formation. Confirm casualty allocation below.</p>' +
            members.map(member=>'<section data-emergency-member="'+esc(member.id)+'"><h3>'+esc(member.name??member.id)+'</h3>'+renderMemberFields(state,member,combat)+'</section>').join('')
          : renderMemberFields(state,unit,combat,simple)) + (combat?'<p>Resolve hazards before placement. Place survivors wholly within 6 inches; engagement is allowed only with enemies the transport is engaged with. Confirm the legal setup physically.</p>':'<p>Place each surviving model wholly within 6 inches of the destroyed transport, within 3 inches if possible. If unengaged placement is impossible, engaged placement is permitted under the same distance rules. Models that still cannot be placed are destroyed. Select a map position if any survive.</p>') +
        '<label style="display:block;min-height:44px"><input type="checkbox" data-emergency-check="timingConfirmed"> I confirm the timing, dice results and legal placement or destruction</label>' +
        '<button style="min-height:48px;background:#c4e99b;color:#17212b;border:2px solid #e3ffc0;font-weight:800;padding:10px 18px" type="button" data-emergency-resolve>Record '+(combat?'Combat':'Emergency')+' Disembark</button><p role="alert" data-emergency-error></p></details>';
}


function readNumber(root,name,optional=false) {
  const raw=root.querySelector('[data-emergency-field="'+name+'"]')?.value;
  if(raw==null||String(raw).trim()==='') {
    if(optional)return null;
    throw new Error('Enter '+name+' before recording.');
  }
  const value=Number(raw);
  if(!Number.isFinite(value)) throw new Error('Invalid '+name+'.');
  return value;
}

// A single anchor places the bodyguard and its attached leaders together.
// Capture the map tap before normal movement or selection handlers receive it.
export function handleEmergencyPlacementEvent(event,container) {
  const button=event.target?.closest?.('[data-emergency-pick]');
  const active=container.querySelector('[data-emergency-pick][data-picking]');
  if(button && container.contains(button)){
    event.preventDefault?.();event.stopImmediatePropagation?.();
    const wasActive=button===active;
    if(active){active.removeAttribute('data-picking');active.textContent='Place formation on map';}
    if(!wasActive){button.setAttribute('data-picking','true');button.textContent='Cancel map placement';
      button.parentElement.querySelector('[data-emergency-position-status]').textContent='Tap the battlefield';}
    return true;
  }
  const board=event.target?.closest?.('[data-battlefield-map-board]');
  if(!active||!board)return false;
  const position=tappedMapPosition(event,board);
  if(!position)return false;
  event.preventDefault?.();event.stopImmediatePropagation?.();
  const root=active.closest('[data-emergency-passenger]');
  for(const axis of ['x','y'])root.querySelector('[data-emergency-field="'+axis+'"]').value=String(position[axis]);
  root.querySelector('[data-emergency-position-status]').textContent='Map position selected';
  active.removeAttribute('data-picking');active.textContent='Change map position';
  return true;
}

function readMember(root) {
  const auto = root.hasAttribute?.('data-emergency-auto');
  let defaults = {};
  if (auto) {
    const failures=readNumber(root,'failedRolls');
    const before=Number(root.getAttribute('data-before-wounds'));
    const perModel=Number(root.getAttribute('data-per-model'));
    const damage=Math.min(before,failures*Number(root.getAttribute('data-multiplier')));
    const actual=readNumber(root,'actualHazardDamage',true)??damage;
    const wounds=readNumber(root,'remainingWounds',true)??(before-actual);
    defaults={actualHazardDamage:actual,remainingWounds:wounds,
      remainingModels:readNumber(root,'remainingModels',true)??Math.ceil(wounds/perModel)};
  }
  const remainingModels=defaults.remainingModels??readNumber(root,'remainingModels');
  const removedModelIds=Array.from(root.querySelectorAll?.('[data-emergency-removed-model]:checked')??[],input=>input.getAttribute('data-emergency-removed-model'));
  const gear=root.querySelector('[data-emergency-gear]');
  const items=JSON.parse(gear?.getAttribute('data-emergency-gear')??'[]');
  const beforeModels=Number(gear?.getAttribute('data-before-models'));
  const lost=beforeModels-remainingModels;
  const losses=new Map(Array.from(root.querySelectorAll?.('[data-emergency-lost-selection]')??[],input=>
    [input.getAttribute('data-emergency-lost-selection'),Number(input.value)]));
  const survivingSelections=lost>0&&remainingModels>0&&items.length
    ? Object.fromEntries(items.map(({key,quantity})=>[key,quantity-(quantity%beforeModels===0?quantity/beforeModels*lost:(losses.get(key)??0))])) : null;
  const formation=root.closest?.('[data-emergency-passenger]')??root;
  const engagedPlacementConfirmed=formation.querySelector('[data-emergency-engaged-confirmed]')?.checked===true;
  return {actualHazardDamage:defaults.actualHazardDamage??readNumber(root,'actualHazardDamage'),remainingModels,remainingWounds:defaults.remainingWounds??readNumber(root,'remainingWounds'),
    position:remainingModels?{x:readNumber(formation,'x'),y:readNumber(formation,'y')}:null,removedModelIds,survivingSelections,
    engagedEnemyIds:engagedPlacementConfirmed?JSON.parse(formation.querySelector('[data-emergency-engaged-ids]')?.getAttribute('data-emergency-engaged-ids')??'[]'):[],
    engagedPlacementConfirmed};
}
export function emergencyDisembarkControlCommand(root) {
  const check=name=>root.querySelector('[data-emergency-check="'+name+'"]')?.checked===true;
  const members=Array.from(root.querySelectorAll?.('[data-emergency-member]')??[]);
  const combat=root.getAttribute('data-emergency-mode')==='combat';
  return {type:combat?COMMAND_TYPES.RESOLVE_COMBAT_DISEMBARK:COMMAND_TYPES.RESOLVE_EMERGENCY_DISEMBARK,payload:{
    ...(combat?{tacticalPlacementImpossible:check('tacticalPlacementImpossible')}:{}),
    unitId:root.getAttribute('data-emergency-passenger'),failedRolls:readNumber(root,'failedRolls'),
    ...(root.hasAttribute ? {rerollPerformed:check('rerollPerformed'),rerollConfirmed:check('rerollPerformed')} :
      {rerollResult:readNumber(root,'rerollResult',true),rerollConfirmed:check('rerollConfirmed')}),
    timingConfirmed:check('timingConfirmed'),placementConfirmed:check('placementConfirmed')||check('timingConfirmed'),
    ...(members.length?{memberResults:members.map(member=>({unitId:member.getAttribute('data-emergency-member'),...readMember(member)}))}:readMember(root))
  }};
}
