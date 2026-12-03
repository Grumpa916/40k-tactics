import { COMMAND_TYPES } from '../commands/game-commands.js';
import { consolidateOffer, heroicInterventionOffer, pileInOffer } from '../rules/fight-maneuvers.js';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function notes(items) {
  return items.length ? '<ul>' + items.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul>' : '<p>No stored distance modifier. Confirm the current-rules distance on the table.</p>';
}

export function renderFightManeuvers(state, unitId) {
  const pile = pileInOffer(state, unitId);
  const consolidate = consolidateOffer(state, unitId);
  if (!pile && !consolidate) return '';
  const pileCard = pile ? '<section data-fight-pile-in><strong>Pile In</strong>' + notes(pile.pileIn) +
    (pile.recorded ? '<p>Pile In recorded. The map was not moved.</p>' : '<button type="button" data-fight-pile-in="' + esc(unitId) + '">Record Pile In</button>') + '</section>' : '';
  const consolidateCard = consolidate ? '<section data-fight-consolidate><strong>Consolidate</strong>' + notes(consolidate.consolidate) +
    (consolidate.recorded ? '<p>Consolidate recorded. The map was not moved.</p>' : '<button type="button" data-fight-consolidate="' + esc(unitId) + '">Record Consolidate</button>') + '</section>' : '';
  return pileCard + consolidateCard;
}

export function renderHeroicIntervention(state,{endConfirmed=false}={}) {
 const offer=heroicInterventionOffer(state,{endConfirmed});
 if(!offer)return '';
 return '<section data-heroic-intervention data-heroic-key="'+esc(offer.triggerKey)+'"><strong>Heroic Intervention · End of Charge</strong>'+
 '<p>Choose the mode before rolling. Leap to Defend costs 1 CP and targets only enemies that charged. Into the Fray costs 2 CP, targets enemies within 6 inches, and caps the modified charge roll at 6.</p>'+
 '<label>Friendly unit<select data-heroic-unit>'+offer.units.map(unit=>'<option value="'+esc(unit.id)+'">'+esc(unit.name??unit.id)+'</option>').join('')+'</select></label>'+
 '<label>Mode<select data-heroic-mode>'+(offer.canLeap?'<option value="leap-to-defend">Leap to Defend · 1 CP</option>':'')+(offer.canIntoFray?'<option value="into-the-fray">Into the Fray · 2 CP</option>':'')+'</select></label>'+
 '<label>Nearest enemy distance (inches)<input type="number" min="0" max="12" step="any" data-heroic-nearest></label>'+
 '<label>Modified charge roll<input type="number" min="0" step="1" data-heroic-roll></label>'+
 '<p>Select actual charge targets and their measured pre-move distances. On a failed charge, targets may be empty.</p>'+
 offer.enemies.map(enemy=>'<label><input type="checkbox" data-heroic-target="'+esc(enemy.id)+'"> '+esc(enemy.name)+(enemy.charged?' · charged':'')+' <input type="number" min="0" max="12" step="any" aria-label="Measured distance to '+esc(enemy.name)+'" data-heroic-distance="'+esc(enemy.id)+'"></label>').join('')+
 '<label>Outcome<select data-heroic-outcome><option value="successful">Successful</option><option value="failed">Failed</option></select></label>'+
 '<label><input type="checkbox" data-heroic-eligible> Eligibility, distances, end-of-Charge timing and legal move confirmed on the tabletop</label>'+
 '<label><input type="checkbox" data-heroic-mode-confirmed> Mode selected before rolling the charge</label>'+
 '<button type="button" data-heroic-record>Record Heroic Intervention and spend CP</button></section>';
}
export function fightManeuverCommand(event) {
  const pile = event.target?.closest?.('[data-fight-pile-in]');
  if (pile) return { type: COMMAND_TYPES.RECORD_PILE_IN, payload: { unitId: pile.getAttribute('data-fight-pile-in') } };
  const consolidate = event.target?.closest?.('[data-fight-consolidate]');
  if (consolidate) return { type: COMMAND_TYPES.RECORD_CONSOLIDATE, payload: { unitId: consolidate.getAttribute('data-fight-consolidate') } };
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
    modeConfirmedBeforeRoll:root?.querySelector('[data-heroic-mode-confirmed]')?.checked===true,
    nearestEnemyDistance:read('[data-heroic-nearest]'),modifiedChargeRoll:read('[data-heroic-roll]'),
    succeeded:root?.querySelector('[data-heroic-outcome]')?.value==='successful',targetIds,measuredDistances
  } };
}
