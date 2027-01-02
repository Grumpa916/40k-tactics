import { COMMAND_TYPES } from '../commands/game-commands.js';
import { consolidateOffer, heroicInterventionOffer, pileInOffer } from '../rules/fight-maneuvers.js';

import { unitDisplayLabels } from './map-unit-labels.js';
import { liveUnitSymbolLabels } from './live-map-symbols.js';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function renderFightManeuvers(state, unitId, { only = null } = {}) {
  const pile = pileInOffer(state, unitId);
  const consolidate = consolidateOffer(state, unitId);
  if (!pile && !consolidate) return '';
  // Both maneuvers are resolved on the tabletop. Show relevant stored rule
  // allowances only, without separate input or inferred history.
  const pileCard = pile?.pileIn.length
    ? '<p class="fight-pile-in-note"><small><strong>Pile In:</strong> '+pile.pileIn.map(esc).join(' · ')+'</small></p>'
    : '';
  const consolidateCard = consolidate?.consolidate.length
    ? '<p class="fight-consolidate-note"><small><strong>Consolidate:</strong> '+consolidate.consolidate.map(esc).join(' · ')+'</small></p>'
    : '';
  return only === 'pile-in' ? pileCard : only === 'consolidate' ? consolidateCard : pileCard + consolidateCard;
}

export function renderHeroicIntervention(state,{endConfirmed=false}={}) {
 const offer=heroicInterventionOffer(state,{endConfirmed});
 if(!offer)return '';
 const names=unitDisplayLabels(state.units ?? [],state);
 const symbols=liveUnitSymbolLabels(state.units ?? [],state);
 const label=unit=>[symbols.get(unit.id),names.get(unit.id)??unit.name??unit.id].filter(Boolean).join(' · ');
 const field=(title,control)=>'<label class="heroic-field"><span>'+title+'</span>'+control+'</label>';
 const check=(attr,caption)=>'<label class="heroic-check"><input type="checkbox" '+attr+'><span>'+caption+'</span></label>';
 const targets=offer.enemies.map(enemy=>'<div class="heroic-target" data-heroic-target-row data-charged="'+String(enemy.charged)+'">'+
   check('data-heroic-target="'+esc(enemy.id)+'"',esc(label(enemy))+(enemy.charged?' · charge recorded':''))+
   field('Distance to target (inches)','<input type="number" inputmode="decimal" min="0" max="12" step="any" aria-label="Measured distance to '+esc(label(enemy))+'" data-heroic-distance="'+esc(enemy.id)+'">')+'</div>').join('');
 return '<section class="heroic-intervention-form" data-heroic-intervention data-heroic-key="'+esc(offer.triggerKey)+'"><strong>Heroic Intervention · End of Charge</strong>'+
 '<p>Choose the mode before rolling. Select your intervening unit below; the map selection is separate.</p>'+
 field('1. Friendly unit','<select data-heroic-unit>'+offer.units.map(unit=>`<option value="${esc(unit.id)}" data-leap-cost="${unit.leapCost}" data-fray-cost="${unit.frayCost}">${esc(label(unit))}</option>`).join('')+'</select>')+
 field('2. Mode','<select data-heroic-mode data-cp="'+offer.cp+'"></select>')+
 '<p data-heroic-mode-help>'+ (offer.canLeap?'Confirm each selected enemy charged this phase.':'Only targets measured within 6 inches qualify; modified roll is capped at 6.') +'</p>'+
 field('3. Nearest enemy distance (inches)','<input type="number" inputmode="decimal" min="0" max="12" step="any" data-heroic-nearest>')+
 '<small>Measure from the friendly unit to the closest enemy, even if it is not the charge target.</small>'+
 '<strong>4. Charge target and distance</strong><small>Check the actual target and enter its measured pre-move distance. A failed charge can have no targets.</small>'+
 '<div class="heroic-target-list">'+targets+'</div>'+
 field('5. Modified charge roll','<input type="number" inputmode="numeric" min="0" step="1" data-heroic-roll>')+'<small>2D6 plus applicable charge-roll modifiers, before applying Into the Fray’s cap of 6.</small>'+
 field('6. Outcome','<select data-heroic-outcome><option value="successful">Successful</option><option value="failed">Failed</option></select>')+
 check('data-heroic-eligible','Eligibility, distances, timing and legal move confirmed on the tabletop, including that Leap targets charged this phase')+
 check('data-heroic-mode-confirmed','Mode selected before rolling the charge')+
 '<button type="button" data-heroic-record>Record Heroic Intervention and spend CP</button></section>';
}

export function bindHeroicInterventionControls(container) {
 const root=container.querySelector('[data-heroic-intervention]');
 if(!root)return;
 const mode=root.querySelector('[data-heroic-mode]');
 const unit=root.querySelector('[data-heroic-unit]');
 const syncModes=()=>{
   const option=unit?.selectedOptions?.[0];
   const leap=Number(option?.dataset.leapCost??1),fray=Number(option?.dataset.frayCost??2),cp=Number(mode.dataset.cp);
   const previous=mode.value;
   mode.innerHTML='<option value="leap-to-defend" '+(cp<leap?'disabled':'')+'>Leap to Defend · '+leap+' CP</option>'+
     '<option value="into-the-fray" '+(cp<fray?'disabled':'')+'>Into the Fray · '+fray+' CP · 6″ restriction</option>';
   mode.value=previous==='into-the-fray'&&cp>=fray?'into-the-fray':'leap-to-defend';
 };
 const sync=()=>{
   const leap=mode.value==='leap-to-defend';
   root.querySelector('[data-heroic-mode-help]').textContent=leap?'Confirm each selected enemy charged this phase.':'Only targets measured within 6 inches qualify; modified roll is capped at 6.';
   root.querySelectorAll('[data-heroic-target-row]').forEach(row=>{
     const hidden=false;
     row.hidden=hidden;
     const target=row.querySelector('[data-heroic-target]');
     const distance=row.querySelector('[data-heroic-distance]');
     target.disabled=distance.disabled=hidden;
     if(hidden){target.checked=false;distance.value='';}
     distance.max=leap?'12':'6';
   });
 };
 unit?.addEventListener('change',()=>{syncModes();root.querySelector('[data-heroic-mode-confirmed]').checked=false;sync();});
 syncModes();
 mode.addEventListener('change',()=>{root.querySelector('[data-heroic-mode-confirmed]').checked=false;sync();});
 sync();
}
export function fightManeuverCommand(event) {
  const heroic = event.target?.closest?.('[data-heroic-record]');
  if (!heroic) return null;
  const root = heroic.closest('[data-heroic-intervention]');
  const read=selector=>{const raw=root?.querySelector(selector)?.value;return raw==null||String(raw).trim()===''?null:Number(raw);};
  const targetIds=Array.from(root?.querySelectorAll('[data-heroic-target]:checked')??[],input=>input.getAttribute('data-heroic-target'));
  const distanceInputs=Array.from(root?.querySelectorAll('[data-heroic-distance]')??[]);
  const measuredDistances=Object.fromEntries(targetIds.map(id=>{
    const raw=distanceInputs.find(input=>input.getAttribute('data-heroic-distance')===id)?.value;
    return [id,raw==null||String(raw).trim()===''?null:Number(raw)];
  }));
  return { type: COMMAND_TYPES.RECORD_HEROIC_INTERVENTION, payload: {
    triggerKey:root?.getAttribute('data-heroic-key'),unitId:root?.querySelector('[data-heroic-unit]')?.value,
    mode:root?.querySelector('[data-heroic-mode]')?.value,endConfirmed:true,
    eligibleConfirmed:root?.querySelector('[data-heroic-eligible]')?.checked===true,
    chargedTargetsConfirmed:root?.querySelector('[data-heroic-eligible]')?.checked===true,
    modeConfirmedBeforeRoll:root?.querySelector('[data-heroic-mode-confirmed]')?.checked===true,
    nearestEnemyDistance:read('[data-heroic-nearest]'),modifiedChargeRoll:read('[data-heroic-roll]'),
    succeeded:root?.querySelector('[data-heroic-outcome]')?.value==='successful',targetIds,measuredDistances
  } };
}
