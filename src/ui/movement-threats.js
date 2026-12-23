import { getBattleUnitMovement, getCombatFormationRootId, getBattleUnitDatasheet, getBattleRosterUnit } from '../rules/battle-unit-reference.js';
import { getCombatFormationWeaponOptions, getProbabilisticUnitProfile } from '../rules/saved-roster-combat-profile.js';
import { getCustodesChargeAdvisorContext } from '../rules/custodes-tactical-advisor.js';
import { getEmbarkedPassengers, getFiringDeckCapacity } from '../rules/firing-deck.js';
import { getActiveSpaceMarineUnitDoctrines, getSpaceMarineDoctrineRemaining } from '../rules/space-marine-doctrines.js';
import { getExpectedDamage } from '../rules/expected-damage.js';
import { unitDisplayLabels } from './map-unit-labels.js';

const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const inches = n => Number.isFinite(n) ? n+'″' : '—';
const ability = (state,u,name) => getBattleUnitDatasheet(state,u)?.abilities?.find(a=>(a.name??a)===name);
const amount = n => Number.isFinite(n) ? n.toFixed(1) : '—';

// Hypothetical range bands must not borrow the current map distance or move a marker.
function estimate(attacker,target,weapon,close,reroll) {
  const args = {attacker:{...attacker,models:[],position:{x:0,y:0}},
    target:{...target,models:[],position:{x:close?0:weapon.characteristics.range,y:0}},weapon};
  const mean = getExpectedDamage(args).expectedDamage;
  if (!reroll || weapon.characteristics.damage!=='D3+2') return mean;
  // Replace only the lowest D3 face with a fresh roll. Reuse the same mitigation.
  const low = getExpectedDamage({...args,weapon:{...weapon,
    characteristics:{...weapon.characteristics,damage:3}}}).expectedDamage;
  return mean+(mean-low)/3;
}

function compare(state,guns,target,deckUnit=null) {
  if (!target) return null;
  const vehicle = target.keywords.some(k=>/^(vehicle|monster)$/i.test(k));
  const groups = new Map();
  let incomplete=false, rerolled=false, shared=false, longest=0;
  for (const g of guns) {
    const w=g.weapon;
    if (/Hunter: Monster\/Vehicle only/i.test(w.abilities) && !vehicle) continue;
    if (deckUnit && /one[ -]shot/i.test(w.abilities)) continue;
    if (g.uncertain || g.normal==null) { incomplete=true; continue; }
    longest=Math.max(longest,g.normal);
    const source=deckUnit??state.units.find(u=>u.id===w.sourceUnitId);
    const attacker=getProbabilisticUnitProfile(state,source);
    // A shared activation budget must never be awarded once per weapon.
    if (guns.length>1 && attacker.combatRules.effects.includes('magna-imperator')) {
      shared=true;
      attacker.combatRules={...attacker.combatRules,magnaImperatorBudget:{hit:false,wound:false}};
    }
    const reroll=!deckUnit && getBattleRosterUnit(state,source)?.datasheetId==='space-marines:eradicator-squad-with-melta-rifles'
      && /re-roll their Damage rolls/i.test(ability(state,source,'Total Obliteration')?.description??'');
    const key=w.sourceUnitId+':'+w.profileName.toLowerCase().replace(/^➤\s*/,'')
      .replace(/(?:\s+[-–—]\s+|\s*\()(hunter|frag|krak|icarus|standard|supercharge|witchfire|focused witchfire|neuroparasite|neuroblast|neurolance|infernus|purgatus|damnatus)\)?$/,'');
    try {
      const base=estimate(attacker,target,w,false,reroll);
      const close=w.characteristics.melta||w.characteristics.rapidFire?estimate(attacker,target,w,true,reroll):base;
      if (!Number.isFinite(base+close)) throw new Error('Invalid profile');
      rerolled ||= reroll && w.characteristics.damage==='D3+2';
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push({base,close,reach:g.normal,name:w.profileName,quantity:w.activeQuantity});
    } catch { incomplete=true; }
  }
  if (!groups.size) return null;
  const choices=[...groups.values()];
  if (!choices.some(modes=>modes.some(p=>p.reach===longest))) return null;
  const best=(field,far=false)=>choices.map(modes=>modes.filter(p=>!far||p.reach===longest)
    .sort((a,b)=>b[field]-a[field])[0]).filter(Boolean);
  const sum=(field,far=false)=>best(field,far).reduce((n,p)=>n+p[field],0);
  const modes=best('base');
  if (deckUnit && modes.reduce((n,p)=>n+p.quantity,0)>getFiringDeckCapacity(state,deckUnit)) return null;
  return {far:sum('base',true),all:sum('base'),close:sum('close'),incomplete,rerolled,shared,
    modes:modes.map(p=>p.name),longest};
}

function weaponReach(state, unit, transport, canAdvance) {
  return getCombatFormationWeaponOptions(state,unit,{type:'ranged'}).map(w=>{
    const source = state.units.find(u=>u.id===w.sourceUnitId);
    const move = getBattleUnitMovement(state,transport ?? source);
    const range = w.characteristics.range;
    const assault = w.characteristics.assault === true || /\bassault\b/i.test(w.abilities);
    const normal = move == null ? null : move + range;
    const uncertain = w.quantityUncertain || w.quantityBasis==='unit-profile';
    return {weapon:w,name:w.name,range,normal,uncertain,doctrine:!assault && canAdvance,
      advance:(assault||canAdvance) && normal!=null && !transport ? normal+6 : null,
      melta:w.characteristics.melta && normal!=null ? normal-range/2 : null};
  });
}

export function movementThreats(state,playerId,targetId) {
  const labels = unitDisplayLabels(state.units,state);
  const friendly=state.units.find(u=>u.id===targetId && u.ownerId===playerId && u.status==='deployed');
  return state.units.filter(u=>u.ownerId && u.ownerId!==playerId &&
    ['deployed','reserves'].includes(u.status) && getCombatFormationRootId(state,u)===u.id)
    .map(u=>{
      const row = {id:u.id,name:labels.get(u.id)??u.name,longest:null};
      if(u.status==='reserves') return {...row,reserve:true};
      const next={...state,turn:Number(state.turn??0)+1,phase:'shooting',activePlayer:u.ownerId,
        battle:{...state.battle,activePlayerId:u.ownerId,
          round:(state.battle?.round??1)+Number(state.battle?.firstPlayerId===u.ownerId)},shootingCoverOverrides:undefined,shootingCoverDefault:false};
      const target=friendly && getProbabilisticUnitProfile(next,friendly,{incomingAttackerId:u.id});
      const available=next.armyRosters?.[u.ownerId]?.faction?.toLowerCase()==='space marines'
        ? getSpaceMarineDoctrineRemaining(next,u.ownerId).filter(d=>d.available).map(d=>d.id):[];
      const move = getBattleUnitMovement(next,u);
      const guns = weaponReach(next,u,null,available.includes('devastator'));
      const known = guns.filter(g=>!g.uncertain && g.normal!=null &&
        !(target && /Hunter: Monster\/Vehicle only/i.test(g.weapon.abilities) &&
          !target.keywords.some(k=>/^(vehicle|monster)$/i.test(k))));
      const charge = getCustodesChargeAdvisorContext(next,{playerId:u.ownerId,unitId:u.id});
      const deck=getFiringDeckCapacity(next,u);
      const passengers = getEmbarkedPassengers(next,u).filter(p=>getCombatFormationRootId(next,p)===p.id).map(p=>{
        const weapons=weaponReach(next,p,u,false);
        return {name:p.name,guns:weapons,damage:compare(next,weapons,target),
          deckDamage:deck?compare(next,weapons,target,u):null};
      });
      return {...row,move,guns,charge,passengers,deck,damage:compare(next,guns,target),
        shock:!!ability(next,u,'Rapid Disembarkation'),
        assaultCharge:getActiveSpaceMarineUnitDoctrines(next,u).includes('assault'),
        conditionalCharge:available.includes('assault'),
        longest:known.length ? Math.max(...known.map(g=>g.normal)) : null};
    }).sort((a,b)=>(b.longest??-1)-(a.longest??-1));
}

function damageLine(d,label) {
  if(!d) return '';
  return '<p><strong>'+label+(d.incomplete?' · partial':'')+'</strong><br>Longest '+amount(d.far)+
    ' · All guns '+amount(d.all)+(d.close!==d.all?' · Half range '+amount(d.close):'')+
    '<br>'+esc(d.modes.join(', '))+(d.shared?' · Shared re-rolls excluded':'')+(d.rerolled?' · Re-roll damage of 3 before bonuses':'')+'</p>';
}

function detail(row) {
  if(row.reserve) return '<p>In reserve · check arrival position first.</p>';
  const {move,charge,guns,passengers,deck} = row;
  const lines = guns.map(g=>'<p>'+esc(g.name)+(/Hunter: Monster\/Vehicle only/i.test(g.weapon.abilities)?' · Vehicle or Monster only':'')+(g.uncertain?' · confirm loadout':'')+
    '<br>Range '+inches(g.range)+' · Move + fire '+inches(g.normal)+
    (g.advance!=null?' · Advance up to '+inches(g.advance)+(g.doctrine?' with Devastator Doctrine':''):'')+
    (g.melta!=null?' · Melta after move '+inches(g.melta):'')+'</p>');
  const melee = move==null ? 'Movement unknown' : 'Move '+inches(move)+' · Charge reach '+inches(move+7)+
    ' typical / '+inches(move+12)+' max'+
    (row.assaultCharge||row.conditionalCharge||charge.advanceChargePermission?' · Advance + charge up to '+inches(move+18)+
    (row.conditionalCharge&&!row.assaultCharge?' with Assault Doctrine':''):'')+
    (charge.rerollCharge?' · '+esc(charge.ruleName)+' re-roll':'');
  const cargo = passengers.map(p=>'<strong>'+esc(p.name)+'</strong>'+
    (p.guns.filter((g,i,guns)=>guns.findIndex(other=>other.range===g.range && other.melta===g.melta &&
      other.uncertain===g.uncertain && /one[ -]shot/i.test(other.weapon.abilities)===/one[ -]shot/i.test(g.weapon.abilities))===i)
      .map(g=>'<p>'+inches(g.range)+' weapons'+(g.uncertain?' · confirm loadout':'')+
      (deck&&!/one[ -]shot/i.test(g.weapon.abilities)?' · Firing Deck '+deck+' stationary '+inches(g.range)+' / moved '+inches(g.normal):'')+
      (g.normal!=null?' · Rapid disembark + fire '+inches(g.normal+3):'')+
      (g.melta!=null?' · Rapid melta '+inches(g.melta+3):'')+
      (row.shock&&g.normal!=null?' · Advance + shock disembark '+inches(g.normal+9)+
        (g.melta!=null?' / melta '+inches(g.melta+9):''):'')+'</p>').join('')||'<p>Confirm passenger weapons.</p>')+
    damageLine(p.deckDamage,'Deck only · confirm one gun per model')+damageLine(p.damage,'Disembarked instead')).join('');
  return '<p>'+melee+'</p>'+damageLine(row.damage,'Expected damage')+
    (guns.length&&!row.damage?'<p>Damage unavailable.</p>':'')+(lines.join('')||'<p>No confirmed ranged profile.</p>')+cargo;
}

export function renderThreatList(state,playerId,selectedId,targetId) {
  const rows = movementThreats(state,playerId,targetId);
  const target=state.units.find(u=>u.id===targetId&&u.ownerId===playerId&&u.status==='deployed');
  const top = rows.filter(row=>row.longest!=null).slice(0,5);
  const render = r=>'<details data-view-key="threat-'+esc(r.id)+'" '+(selectedId===r.id?'open':'')+'><summary>'+esc(r.name)+' · '+
    (r.reserve?'Reserves':inches(r.longest))+(r.damage?' · '+amount(r.damage.far)+' dmg'+(r.damage.incomplete?' (partial)':''):'')+'</summary>'+detail(r)+'</details>';
  const selected=rows.find(r=>r.id===selectedId);
  const other=rows.filter(r=>r!==selected&&!top.includes(r));
  return (target?'<strong>Against '+esc(target.name)+'</strong><p>Expected damage before allocation, exposed. Summary uses longest reach. Passenger attacks shown separately. All guns assumes no half-range bonuses.</p>':
    '<p>Select a deployed friendly unit to compare damage.</p>')+
    (selected?render(selected):'')+(top.some(r=>r!==selected)?'<strong>Top five · normal move + fire</strong>':'')+
    top.filter(r=>r!==selected).map(render).join('')+
    (other.length?'<strong>Other units</strong>':'')+other.map(render).join('')+
    '<p>Next-turn estimates only. Deck capacity is shared across passengers. Check sight, path, engagement, auras, loadouts and doctrine availability. Standard 2D6 charge and up to 6″ Advance. Best alternate profile per weapon. Missing estimates are unknown.</p>';
}
