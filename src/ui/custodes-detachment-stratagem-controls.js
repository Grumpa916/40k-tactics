import { getPreternaturalRapidityOpportunities, getLightningWrathOpportunities, getGoldenLightOpportunities, getUnleashTheLionsOpportunities, getImpenetrableBastionOpportunities, getIncomingCustodesStratagemOpportunities } from '../rules/custodes-detachment-stratagem-opportunities.js';
import { getBattleUnitDatasheet, getCombatFormationMembers, getBattleRosterUnit } from '../rules/battle-unit-reference.js';
import { getRecordedStratagemUses, isGoldenLightActive } from '../rules/stratagem-use-state.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
const check=(name,label)=>`<label class="venatari-confirm"><input type="checkbox" name="${name}" required><span>${label}</span></label>`;

export function renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId}={}) {
  if (stratagemId==='impenetrable-bastion') {
    const entries=getImpenetrableBastionOpportunities(state,{playerId});
    if (!entries.length) return '<p>Record control of an objective and select an eligible Custodes unit at the end of your Movement phase.</p>';
    const available=entries.filter(entry=>entry.available);
    const units=[...new Map(entries.map(entry=>[entry.unitId,entry])).values()];
    const objectives=[...new Map(entries.map(entry=>[entry.objectiveId,entry])).values()];
    return `<details class="venatari-ability-controls"><summary>${available.length?'Secure an objective · 1 CP':'Review eligibility'}</summary>`+
      `<form data-custodes-detachment-stratagem-form data-detachment-stratagem-id="impenetrable-bastion" data-detachment-stratagem-player="${esc(playerId)}">`+
      `<label>Custodes unit<select name="unitId" required>${units.map(entry=>`<option value="${esc(entry.unitId)}" ${entry===units[0]?'selected ':''}${entry.available?'':'disabled'}>${esc(entry.unitName)}${entry.blockedReason?' · '+esc(entry.blockedReason):''}</option>`).join('')}</select></label>`+
      `<label>Objective to secure<select name="objectiveId" required>${objectives.map(entry=>`<option value="${esc(entry.objectiveId)}">${esc(entry.objectiveName)}</option>`).join('')}</select></label>`+
      check('timingConfirmed','This is the end of my Movement phase')+
      check('objectiveRangeConfirmed','This unit is within range of and controlling the selected objective on the tabletop')+
      check('unitLimitConfirmed','No other Stratagem targeted this unit this phase, including one resolved at the table')+
      '<small>The app records secured control and the CP spend. Confirm at each phase end whether the opponent has greater control; record any takeover on the map. VP remains player-confirmed.</small>'+
      `<button type="submit" ${available.length?'':'disabled'}>Spend 1 CP · secure objective</button></form></details>`;
  }
  if (stratagemId==='unleash-the-lions') {
    const entries=getUnleashTheLionsOpportunities(state,{playerId});
    if(!entries.length) return '<p>No deployed Allarus or Aquilon unit is eligible for this Command phase Stratagem.</p>';
    const available=entries.filter(entry=>entry.available);
    const chosen=available[0]??entries[0];
    const bodyguard=state.units.find(unit=>unit.id===chosen.unitId);
    const members=getCombatFormationMembers(state,bodyguard);
    const leaders=members.filter(member=>member.id!==chosen.unitId);
    const perModel=Number(getBattleUnitDatasheet(state,bodyguard)?.characteristics?.Wounds??6);
    const limits=[...Array(chosen.modelCount-leaders.length).fill(perModel),
      ...leaders.map(member=>Number(getBattleUnitDatasheet(state,member)?.characteristics?.Wounds??0))];
    const rosterUnit=getBattleRosterUnit(state,bodyguard);
    const vexilla=(rosterUnit?.equippedWargear??[]).find(item=>String(item.selectionName??item.name??item.sourceName??'').toLowerCase()==='vexilla');
    const hasSingleVexilla=vexilla&&vexilla.quantity===1&&chosen.modelCount-leaders.length>1;
    const leaderNote=leaders.length?' Enter Terminator models first, then '+leaders.map(member=>member.name).join(', ')+'.':'';
    return `<details class="venatari-ability-controls"><summary>${available.length?'Split terminators · 1 CP':'Review eligibility'}</summary>`+
      `<form data-custodes-detachment-stratagem-form data-detachment-stratagem-id="unleash-the-lions" data-detachment-stratagem-player="${esc(playerId)}">`+
      `<label>Terminator unit<select name="unitId" required>${entries.map(entry=>`<option value="${esc(entry.unitId)}" ${entry===chosen?'selected ':''}${entry.available?'':'disabled'}>${esc(entry.unitName)} · ${entry.modelCount} models${entry.blockedReason?' · '+esc(entry.blockedReason):''}</option>`).join('')}</select></label>`+
      `<label>Remaining wounds per model, comma separated<input name="woundsByModel" type="text" required placeholder="e.g. ${limits.join(', ')}" autocomplete="off"></label>`+
      (hasSingleVexilla?`<label>Which Terminator has the Vexilla?<select name="vexillaModelIndex" required>${Array.from({length:chosen.modelCount-leaders.length},(_,index)=>`<option value="${index+1}">Allarus model ${index+1}</option>`).join('')}</select></label>`:'')+
      `<small>Enter current wounds for each surviving model.${esc(leaderNote)} Mixed wargear needs model-level assignment and cannot be split automatically. After splitting, drag each marker to its tabletop position.</small>`+
      check('timingConfirmed','I am using this Stratagem in my Command phase on a battlefield unit')+
      check('unitLimitConfirmed','No other Stratagem targeted this unit this phase, including one resolved at the table')+
      `<button type="submit" ${available.length?'':'disabled'}>Spend 1 CP · split into individual units</button></form></details>`;
  }
  if (stratagemId==='lightning-wrath' && state.phase==='fight') {
    const active=getRecordedStratagemUses(state).filter(use=>use.stratagemId===stratagemId&&use.playerId===playerId&&
      use.round===state.battle?.round&&use.turn===state.turn&&use.phase==='fight' &&
      !(state.history??[]).some(event=>event.type==='fight.unit_activated'&&event.payload?.unitId===use.unitId&&event.payload?.round===use.round&&event.payload?.turn===use.turn));
    if (active.length) return active.map(use=>`<article class="rules-reminder-card is-active"><strong>Lightning Wrath · ${esc(state.units?.find(unit=>unit.id===use.unitId)?.name??use.unitId)}</strong><p>Recorded. This unit’s pile-in move can be up to D3+3 inches.</p><small>${esc(use.cpSpent)} CP spent.</small></article>`).join('');
  }
  if (stratagemId==='golden-light-of-the-moiraides' && state.phase==='movement') {
    const active=getRecordedStratagemUses(state).filter(use=>use.stratagemId===stratagemId&&use.playerId===playerId&&isGoldenLightActive(state,use,use.unitId));
    if (active.length) return active.map(use=>`<article class="rules-reminder-card is-active"><strong>Golden Light of the Moiraides · ${esc(state.units?.find(unit=>unit.id===use.unitId)?.name??use.unitId)}</strong><p>Recorded. Attacks targeting this unit are -1 to Hit and it cannot be targeted by Snap Shooting until the start of your next turn.</p><small>2 CP spent.</small></article>`).join('');
  }
  if (!['preternatural-rapidity','lightning-wrath','golden-light-of-the-moiraides'].includes(stratagemId)) return '';
  if (stratagemId==='preternatural-rapidity' && state.phase==='charge') {
    const active=getRecordedStratagemUses(state).filter(use=>use.stratagemId===stratagemId&&use.playerId===playerId&&
      use.round===state.battle?.round&&use.turn===state.turn&&use.phase==='movement');
    if (active.length) return active.map(use=>`<article class="rules-reminder-card is-active"><strong>Preternatural Rapidity · ${esc(state.units?.find(unit=>unit.id===use.unitId)?.name??use.unitId)}</strong><p>This unit’s Advance does not prevent it from declaring a Charge this turn. ${esc(use.cpSpent)} CP spent.</p></article>`).join('');
  }
  const entries=stratagemId==='preternatural-rapidity'
    ? getPreternaturalRapidityOpportunities(state,{playerId})
    : stratagemId==='lightning-wrath' ? getLightningWrathOpportunities(state,{playerId}) : getGoldenLightOpportunities(state,{playerId});
  if (!entries.length) return stratagemId==='preternatural-rapidity'
    ? '<p>Record an Advance for a Dread Host unit to see its Stratagem opportunity here.</p>'
    : stratagemId==='lightning-wrath' ? '<p>No Dread Host unit is currently eligible to make a pile-in move.</p>' : '<p>No eligible Dread Host unit is currently in Reserves. Choose Golden Light before the unit is placed on the battlefield.</p>';
  const available=entries.filter(entry=>entry.available);
  return `<details class="venatari-ability-controls"><summary>${available.length?'Review & record use':'Review eligibility'}</summary>`+
    `<form data-custodes-detachment-stratagem-form data-detachment-stratagem-id="${esc(stratagemId)}" data-detachment-stratagem-player="${esc(playerId)}">`+
    `<label>${stratagemId==='preternatural-rapidity'?'Advanced unit':stratagemId==='lightning-wrath'?'Unit selected to pile in':'Unit selected to ingress'}<select name="unitId" required>${entries.map(entry=>`<option value="${esc(entry.unitId)}" ${entry===available[0]?'selected ':''}${entry.available?'':'disabled'}>${esc(entry.unitName)}${entry.blockedReason?' · '+esc(entry.blockedReason):''}</option>`).join('')}</select></label>`+
    check('timingConfirmed',stratagemId==='preternatural-rapidity'?'This unit just Advanced; I am using the Stratagem in the Movement phase':stratagemId==='lightning-wrath'?'This unit is now selected to make a pile-in move':'I am using this as the unit is selected to make an ingress move')+
    check('unitLimitConfirmed','No other Stratagem targeted this unit this phase, including one resolved at the table')+
    `<small>${stratagemId==='preternatural-rapidity'?'The app records the CP spend and charge permission. Resolve the Advance and Charge at the table.':stratagemId==='lightning-wrath'?'Roll the D3 and resolve the pile-in at the table; the app records the Stratagem and CP spend.':'Use this before placing the unit. The app records the CP spend and applies -1 to Hit to incoming attack estimates until your next turn. Confirm Snap Shooting restrictions at the table.'}</small>`+
    `<button type="submit" ${available.length?'':'disabled'}>Spend ${entries[0].cpCost} CP · ${esc(entries[0].title)}</button></form></details>`;
}

export function readCustodesDetachmentStratagemForm(form) {
  const checked=name=>form.querySelector(`[name="${name}"]`)?.checked===true;
  return {playerId:form.getAttribute('data-detachment-stratagem-player'),stratagemId:form.getAttribute('data-detachment-stratagem-id'),
    unitId:form.querySelector('[name="unitId"]')?.value,timingConfirmed:checked('timingConfirmed'),unitLimitConfirmed:checked('unitLimitConfirmed'),
    ...(['vigil-unending','honoured-interred'].includes(form.getAttribute('data-detachment-stratagem-id'))?{
      enemyUnitId:form.getAttribute('data-detachment-enemy-unit'),targetConfirmed:checked('targetConfirmed')}:{}),
    ...(form.getAttribute('data-detachment-stratagem-id')==='impenetrable-bastion'?{
      objectiveId:form.querySelector('[name="objectiveId"]')?.value,objectiveRangeConfirmed:checked('objectiveRangeConfirmed')}:{}),
    ...(form.getAttribute('data-detachment-stratagem-id')==='unleash-the-lions'?{
      woundsByModel:String(form.querySelector('[name="woundsByModel"]')?.value??'').split(',').map(value=>Number(value.trim())),
      vexillaModelIndex:form.querySelector('[name="vexillaModelIndex"]') ? Number(form.querySelector('[name="vexillaModelIndex"]').value) : null}: {})};
}

export function renderIncomingCustodesStratagemControls(state,{playerId,unitId,enemyUnitId}={}) {
  const entries=getIncomingCustodesStratagemOpportunities(state,{playerId,unitId});
  if(!entries.length||!state.units?.some(unit=>unit.id===enemyUnitId && unit.ownerId!==(playerId))) return '';
  return '<section class="incoming-custodes-stratagems" aria-label="Stratagems for targeted unit"><strong>Stratagems for '+esc(entries[0].unitName)+'</strong>'+entries.map(entry=>{
    const used=getRecordedStratagemUses(state).find(use=>use.stratagemId===entry.stratagemId&&
      use.unitId===entry.unitId&&use.round===state.battle?.round&&use.turn===state.turn&&use.phase==='shooting');
    const description=entry.stratagemId==='vigil-unending'
      ? 'Incoming attacks have -1 Damage until this attacker finishes shooting.'
      : 'Nearby friendly Custodes can re-roll Hit rolls of 1 until the end of the phase. This does not reduce incoming damage.';
    return '<article class="rules-reminder-card"><strong>'+esc(entry.title)+' · '+esc(entry.cpCost)+' CP</strong><p>'+esc(description)+'</p>'+
      (used?'<p role="status">Recorded · '+esc(used.cpSpent)+' CP spent</p>':
        '<form data-custodes-detachment-stratagem-form data-detachment-stratagem-id="'+esc(entry.stratagemId)+'" data-detachment-stratagem-player="'+esc(playerId)+'" data-detachment-enemy-unit="'+esc(enemyUnitId)+'">'+
        '<input type="hidden" name="unitId" value="'+esc(entry.unitId)+'">'+
        check('targetConfirmed','This enemy attacker selected '+esc(entry.unitName)+' as a target')+
        check('timingConfirmed','I am using this during the opponent’s Shooting phase, before resolving the attack')+
        check('unitLimitConfirmed','No other Stratagem targeted this unit this phase, including one resolved at the table')+
        '<button type="submit"'+(entry.available?'':' disabled')+'>Spend '+esc(entry.cpCost)+' CP · '+esc(entry.title)+'</button></form>')+
      (entry.blockedReason&&!used?'<small>'+esc(entry.blockedReason)+'</small>':'')+'</article>';
  }).join('')+'</section>';
}
