import { getEmergencyCasualtyDetails } from '../rules/emergency-disembark-casualties.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getPendingEmergencyDisembarks, getEmergencyDisembarkBlock, getEmergencyPassengerMembers, getCombatDisembarkBlock } from '../rules/emergency-disembark.js';
import { getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getCommandRerollBlock } from '../engine/command-reroll-transitions.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field = (name, label, attrs = '') => '<label style="display:grid;gap:4px">' + label + '<input style="min-height:40px" type="number" data-emergency-field="' + name + '" ' + attrs + '></label>';

function renderMemberFields(state,unit,combat=false,simple=false) {
  const {models,wounds} = getLiveUnitVitals(state,unit);
  const casualty = getEmergencyCasualtyDetails(state,unit);
  const casualtyMarkup = (casualty.models.length || casualty.selections.length)
    ? '<details><summary>Casualties and surviving wargear (if models were lost)</summary>' +
      (casualty.models.length ? '<p>Select the tracked models that were lost (not required if all died).</p>' +
    casualty.models.map((model,i)=>'<label style="display:block;min-height:40px"><input type="checkbox" data-emergency-removed-model="' + esc(model.id) + '"> Model ' + (i+1) + ' (' + esc(model.id) + ')</label>').join('') : '') +
      (casualty.selections.length ? '<p>For partial model losses, confirm the remaining quantity of every listed item.</p>' +
    casualty.selections.map(item=>'<label style="display:grid;gap:4px">' + esc(item.name) + ' (before: ' + item.quantity + ')<input type="number" min="0" max="' + item.quantity + '" step="1" data-emergency-surviving-selection="' + esc(item.key) + '" style="min-height:40px"></label>').join('') : '') + '</details>' : '';

  const accounting = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px">' +
        field('actualHazardDamage','Actual hazard wounds lost','min="0" max="' + wounds + '" step="1"') +
        field('remainingModels','Surviving models','min="0" max="' + models + '" step="1"') +
        field('remainingWounds','Surviving wounds','min="0" max="' + wounds + '" step="1"') + '</div>';
  const placement = '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">' +
        field('x','Map X (inches)','min="0" max="60" step="any"') +
        field('y','Map Y (inches)','min="0" max="44" step="any"') + '</div>';
  return placement + (simple ? '<details><summary>Adjust casualties or hazard results</summary>'+accounting+casualtyMarkup+'</details>' : accounting+casualtyMarkup) +'<details><summary>Engaged placement (only when legal)</summary>'+
    (state.units??[]).filter(enemy=>enemy.status==='deployed'&&enemy.ownerId!==unit.ownerId).map(enemy=>'<label><input type="checkbox" data-emergency-engaged-enemy="'+esc(enemy.id)+'"> '+esc(enemy.name??enemy.id)+'</label>').join('')+
    '<label><input type="checkbox" data-emergency-engaged-confirmed> '+(combat?'Confirm these enemies were engaged with the transport.':'Confirm unengaged setup was impossible and engaged setup is legal.')+'</label></details>';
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
        '<details><summary>Command Re-roll</summary>' + (rerollBlock ? '<p>Command Re-roll unavailable: ' + esc(rerollBlock) + '</p>' : field('rerollResult','Optional re-roll result (1 CP)','min="1" max="6" step="1"') +
          '<label><input type="checkbox" data-emergency-check="rerollConfirmed"> One failed die, not previously re-rolled</label>') + '</details>' +
        '</div>' + (members.length>1
          ? '<p>Enter one shared hazard roll above, then confirm the allocation for every attached member below.</p>' +
            members.map(member=>'<section data-emergency-member="'+esc(member.id)+'"><h3>'+esc(member.name??member.id)+'</h3>'+renderMemberFields(state,member,combat)+'</section>').join('')
          : renderMemberFields(state,unit,combat,simple)) + (combat?'<p>Resolve hazards before placement. Place survivors wholly within 6 inches; engagement is allowed only with enemies the transport is engaged with. Confirm the legal setup physically.</p>':'<p>Place each surviving model wholly within 6 inches of the destroyed transport and within 3 inches if possible. If unengaged placement is impossible, engaged placement is permitted under the same distance rules. Models that still cannot be placed are destroyed. Enter the approximate map position; leave coordinates blank if no models survive.</p>') +
        '<label style="display:block;min-height:44px"><input type="checkbox" data-emergency-check="timingConfirmed"> I confirm the timing, dice results and legal placement or destruction</label>' +
        '<button style="min-height:44px" type="button" data-emergency-resolve>Record '+(combat?'Combat':'Emergency')+' Disembark</button><p role="alert" data-emergency-error></p></details>';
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
function readMember(root) {
  const auto = root.hasAttribute?.('data-emergency-auto');
  let defaults = {};
  if (auto) {
    const failures=readNumber(root,'failedRolls');
    const reroll=readNumber(root,'rerollResult',true);
    const before=Number(root.getAttribute('data-before-wounds'));
    const perModel=Number(root.getAttribute('data-per-model'));
    const damage=Math.min(before,Math.max(0,failures-(reroll!==null && reroll>=3?1:0))*Number(root.getAttribute('data-multiplier')));
    const actual=readNumber(root,'actualHazardDamage',true)??damage;
    const wounds=readNumber(root,'remainingWounds',true)??(before-actual);
    defaults={actualHazardDamage:actual,remainingWounds:wounds,
      remainingModels:readNumber(root,'remainingModels',true)??Math.ceil(wounds/perModel)};
  }
  const remainingModels=defaults.remainingModels??readNumber(root,'remainingModels');
  const removedModelIds=Array.from(root.querySelectorAll?.('[data-emergency-removed-model]:checked')??[],input=>input.getAttribute('data-emergency-removed-model'));
  const entries=Array.from(root.querySelectorAll?.('[data-emergency-surviving-selection]')??[]);
  const survivingSelections=entries.some(input=>String(input.value??'').trim()!=='')
    ? Object.fromEntries(entries.map(input=>[input.getAttribute('data-emergency-surviving-selection'),String(input.value??'').trim()===''?null:Number(input.value)])):null;
  return {actualHazardDamage:defaults.actualHazardDamage??readNumber(root,'actualHazardDamage'),remainingModels,remainingWounds:defaults.remainingWounds??readNumber(root,'remainingWounds'),
    position:remainingModels?{x:readNumber(root,'x'),y:readNumber(root,'y')}:null,removedModelIds,survivingSelections,
    engagedEnemyIds:Array.from(root.querySelectorAll?.('[data-emergency-engaged-enemy]:checked')??[],input=>input.getAttribute('data-emergency-engaged-enemy')),
    engagedPlacementConfirmed:root.querySelector('[data-emergency-engaged-confirmed]')?.checked===true};
}
export function emergencyDisembarkControlCommand(root) {
  const check=name=>root.querySelector('[data-emergency-check="'+name+'"]')?.checked===true;
  const members=Array.from(root.querySelectorAll?.('[data-emergency-member]')??[]);
  const combat=root.getAttribute('data-emergency-mode')==='combat';
  return {type:combat?COMMAND_TYPES.RESOLVE_COMBAT_DISEMBARK:COMMAND_TYPES.RESOLVE_EMERGENCY_DISEMBARK,payload:{
    ...(combat?{tacticalPlacementImpossible:check('tacticalPlacementImpossible')}:{}),
    unitId:root.getAttribute('data-emergency-passenger'),failedRolls:readNumber(root,'failedRolls'),
    rerollResult:readNumber(root,'rerollResult',true),rerollConfirmed:check('rerollConfirmed'),
    timingConfirmed:check('timingConfirmed'),placementConfirmed:check('placementConfirmed')||check('timingConfirmed'),
    ...(members.length?{memberResults:members.map(member=>({unitId:member.getAttribute('data-emergency-member'),...readMember(member)}))}:readMember(root))
  }};
}
