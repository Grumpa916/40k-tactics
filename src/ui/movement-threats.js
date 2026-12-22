import { getBattleUnitMovement, getCombatFormationRootId } from '../rules/battle-unit-reference.js';
import { getCombatFormationWeaponOptions } from '../rules/saved-roster-combat-profile.js';
import { getCustodesChargeAdvisorContext } from '../rules/custodes-tactical-advisor.js';
import { getEmbarkedPassengers, getFiringDeckCapacity } from '../rules/firing-deck.js';
import { unitDisplayLabels } from './map-unit-labels.js';

const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const inches = n => Number.isFinite(n) ? n+'″' : '—';

function weaponReach(state, unit, transport) {
  return getCombatFormationWeaponOptions(state,unit,{type:'ranged'}).map(w=>{
    const source = state.units.find(u=>u.id===w.sourceUnitId);
    const move = getBattleUnitMovement(state,transport ?? source);
    const range = w.characteristics.range;
    const assault = w.characteristics.assault === true ||
      String(w.abilities).split(/[,;\n·]/).some(a=>a.trim().toLowerCase()==='assault');
    const normal = move == null ? null : move + range;
    const uncertain = w.quantityUncertain || w.quantityBasis==='unit-profile';
    return {name:w.name, range, normal, uncertain,
      advance:assault && normal!=null && !transport ? normal+6 : null,
      melta:w.characteristics.melta && normal!=null ? normal-range/2 : null};
  });
}

export function movementThreats(state,playerId) {
  const labels = unitDisplayLabels(state.units,state);
  return state.units.filter(u=>u.ownerId && u.ownerId!==playerId &&
    ['deployed','reserves'].includes(u.status) && getCombatFormationRootId(state,u)===u.id)
    .map(u=>{
      const row = {id:u.id,name:labels.get(u.id)??u.name, longest:null};
      if(u.status==='reserves') return {...row,reserve:true};
      const move = getBattleUnitMovement(state,u);
      const guns = weaponReach(state,u);
      const known = guns.filter(g=>!g.uncertain && g.normal!=null);
      const charge = getCustodesChargeAdvisorContext(state,{playerId:u.ownerId,unitId:u.id});
      const passengers = getEmbarkedPassengers(state,u).map(p=>({
        name:p.name, guns:weaponReach(state,p,u)
      }));
      return {...row,move,guns,charge,passengers,deck:getFiringDeckCapacity(state,u),
        longest:known.length ? Math.max(...known.map(g=>g.normal)) : null};
    }).sort((a,b)=>(b.longest??-1)-(a.longest??-1));
}

function detail(row) {
  if(row.reserve) return '<p>In reserve · check arrival position first.</p>';
  const {move,charge,guns,passengers,deck} = row;
  const lines = guns.map(g=>'<p>'+esc(g.name)+(g.uncertain?' · confirm loadout':'')+
    '<br>Range '+inches(g.range)+' · Move + fire '+inches(g.normal)+
    (g.advance!=null?' · Advance up to '+inches(g.advance):'')+
    (g.melta!=null?' · Melta after move '+inches(g.melta):'')+'</p>');
  const melee = move==null ? 'Movement unknown' : 'Move '+inches(move)+' · Charge reach '+inches(move+7)+
    ' typical / '+inches(move+12)+' max'+(charge.advanceChargePermission?' · Confirm Advance + charge up to '+inches(move+18):'')+
    (charge.rerollCharge?' · '+esc(charge.ruleName)+' re-roll':'');
  const cargo = passengers.flatMap(p=>p.guns.map(g=>'<p>'+esc(p.name)+' · '+esc(g.name)+' · confirm loadout'+
    (deck?' · Firing Deck '+deck+' stationary '+inches(g.range)+' / moved '+inches(g.normal):'')+
    (g.normal!=null?' · Rapid disembark + fire '+inches(g.normal+3):'')+
    (g.melta!=null?' · Rapid melta '+inches(g.melta+3):'')+'</p>'));
  return '<p>'+melee+'</p>'+(lines.join('')||'<p>No confirmed ranged profile.</p>')+cargo.join('');
}

export function renderThreatList(state,playerId,selectedId) {
  const rows = movementThreats(state,playerId);
  const top = rows.filter(row=>row.longest!=null).slice(0,5);
  const render = r=>'<details '+(selectedId===r.id?'open':'')+'><summary>'+esc(r.name)+' · '+
    (r.reserve?'Reserves':inches(r.longest))+'</summary>'+detail(r)+'</details>';
  const selected=rows.find(r=>r.id===selectedId);
  return (selected?render(selected):'')+'<strong>Top five · normal move + fire</strong>'+
    rows.filter(r=>r!==selected && top.includes(r)).map(render).join('')+
    '<strong>Other units</strong>'+rows.filter(r=>r!==selected && !top.includes(r)).map(render).join('')+
    '<p>Approximate inches from starting bases. Confirm path, sight, engagement, passenger eligibility and active abilities. Standard 2D6 charge and up to 6″ Advance assumed. Alternative profiles are separate options.</p>';
}
