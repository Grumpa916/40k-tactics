import {getBattleUnitDatasheet} from './battle-unit-reference.js';
import {getRosterDetachmentNames,isAdeptusCustodesFaction} from './roster-detachment-selection.js';
import {getLiveUnitVitals} from './live-unit-vitals.js';

// Moritoi Ancients is a passive wound-state rule, independent of Ka'tah,
// upgrades or phase. Do not use the generic <= half Battle-shock test.
// Never use current wounds as a substitute for unknown starting wounds.
export function getCustodesMoritoiContext(state,{playerId,unitId}={}) {
  const unit=(state?.units??[]).find(u=>u.id===unitId);
  const roster=state?.armyRosters?.[playerId];
  const sheet=unit?getBattleUnitDatasheet(state,unit):null;
  const dread=sheet && ((sheet.keywords??[]).some(k=>String(k).trim().toLowerCase()==='dreadnought') ||
    /dreadnought/i.test(String(sheet.name??'')));
  const active=Boolean(unit && unit.ownerId===playerId && unit.status==='deployed' &&
    roster && isAdeptusCustodesFaction(roster.faction) &&
    getRosterDetachmentNames(roster).includes('Might of the Moritoi') && dread);
  if(!active)return Object.freeze({active:false,belowStartingStrength:null,belowHalfStrength:null,
    objectiveControlBonus:0,hitReroll:'none',woundReroll:'none'});
  const vitals=getLiveUnitVitals(state,unit);
  const starting=[unit.startingWounds,unit.maxWounds,vitals.startingWounds].find(v=>Number.isFinite(v)&&v>0);
  const current=unit.wounds;
  const known=Number.isFinite(starting)&&Number.isFinite(current)&&current>=0&&current<=starting;
  const belowStarting=known?current<starting:null;
  const belowHalf=known?current*2<starting:null;
  return Object.freeze({
    active:true,belowStartingStrength:belowStarting,belowHalfStrength:belowHalf,
    objectiveControlBonus:belowStarting===false?2:0,
    hitReroll:belowStarting===true?'ones':'none',
    woundReroll:belowHalf===true?'ones':'none',
    reason:belowStarting===false
      ? 'Moritoi Ancients grants this Dreadnought +2 OC while it remains at starting strength.'
      : belowHalf===true
        ? 'Moritoi Ancients lets this below-half-strength Dreadnought re-roll Hit rolls of 1 and Wound rolls of 1.'
        : belowStarting===true
          ? 'Moritoi Ancients lets this damaged Dreadnought re-roll Hit rolls of 1.'
          : 'Moritoi Ancients is selected, but current strength is not tracked precisely enough to apply a strength-state bonus.'
  });
}
