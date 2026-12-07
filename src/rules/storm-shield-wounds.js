// Reviewed 11e Terminator equipment: a shield adds one wound to its bearer.
// Use the battle's structured selection, not prose, weapon-profile counts,
// or the latest roster outside this battle. No retroactive damage migration.
const supported=new Set(['space-marines:terminator-assault-squad','space-marines:deathwatch-terminator-squad']);
export const STORM_SHIELD_SELECTION='thunder hammer and storm shield';
const norm=value=>String(value??'').trim().toLowerCase();
export function getStormShieldWounds(roster,unit,{startingModels,models,perModel}){
  if(!supported.has(roster?.datasheetId)||perModel!==3||!Number.isInteger(startingModels)||startingModels<1||
    ['source-invalid','rules-invalid','manual-selection-required','unverified'].includes(roster.loadoutValidation?.status))return null;
  const equipped=roster.equippedWargear;
  if(!Array.isArray(equipped))return null;
  const shield=equipped.filter(item=>norm(item.name??item.selectionName)===STORM_SHIELD_SELECTION);
  if(shield.length!==1||!Number.isInteger(shield[0].quantity)||shield[0].quantity<1||shield[0].quantity>startingModels)return null;
  const count=shield[0].quantity,startingWounds=startingModels*perModel+count;
  const mixed=count!==startingModels;
  let active=null;
  if(models===0)active=0;
  else if(!mixed&&Number.isInteger(models)&&models>=0&&models<=startingModels)active=models;
  else if(Number.isInteger(models)&&models>=0&&models<=startingModels){
    const tracked=unit.liveWargear?.activeSelections?.[STORM_SHIELD_SELECTION];
    if(Number.isInteger(tracked)&&tracked>=Math.max(0,models-(startingModels-count))&&tracked<=Math.min(count,models)&&unit.liveWargear?.modelsRemaining===models)active=tracked;
    else if(models===startingModels)active=count;
  }
  return {startingWounds,mixed,activeShields:active,woundCap:active===null?null:models*perModel+active};
}
