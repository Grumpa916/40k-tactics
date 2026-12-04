import { IMPERIAL_AGENTS_SISTERS_CATALOG } from '../data/imperial-agents-sisters-catalog.js';
export const ASSIGNED_AGENTS_LIMITS=Object.freeze({
  Incursion:Object.freeze({retinue:1,character:1,requisitioned:1}),
  'Strike Force':Object.freeze({retinue:2,character:2,requisitioned:1}),
  Onslaught:Object.freeze({retinue:3,character:3,requisitioned:2})
});
const normalize=value=>String(value??'').trim().toLowerCase();
const byId=new Map(IMPERIAL_AGENTS_SISTERS_CATALOG.map(row=>[row.id,row]));
export function isAssignedAgentUnit(unit){
  return String(unit?.datasheetId??'').startsWith('imperial-agents:') ||
    [unit?.alliedFaction,unit?.factionTag,unit?.dataSource?.factionTag].some(tag=>
      ['imperial agents','agents of the imperium','adepta sororitas','sisters of battle'].includes(normalize(tag)));
}
export function assignedAgentIdentity(candidate){
  return String(candidate?.id??'').startsWith('imperial-agents:') ?
    {alliedFaction:'Imperial Agents',factionTag:'Imperial Agents',allyCategory:candidate.allyCategory}: {};
}
export function assignedAgentsBattleSize(roster){
  if(roster?.battleSize) return roster.battleSize;
  return ({1000:'Incursion',2000:'Strike Force',3000:'Onslaught'})[roster?.pointsLimit]??null;
}
// Roster-stage accounting only. Split units are battle instances, never extra
// roster entries. A separate formation validator must require passengers.
export function assessAssignedAgents(roster,{battleSize=assignedAgentsBattleSize(roster)}={}){
  const issues=[],warnings=[],counts={retinue:0,character:0,requisitioned:0,'dedicated-transport':0};
  const units=Array.isArray(roster?.units)?roster.units:[];
  const allies=units.filter(isAssignedAgentUnit);
  if(!allies.length)return {counts,issues,warnings};
  if(normalize(roster?.faction)!=='adeptus custodes')
    issues.push('The staged Assigned Agents module supports Adeptus Custodes rosters only.');
  const size=Object.keys(ASSIGNED_AGENTS_LIMITS).find(k=>normalize(k)===normalize(battleSize));
  if(!size)warnings.push('Confirm battle size before Assigned Agents limits can be validated.');
  for(const unit of allies){
    const row=byId.get(unit.datasheetId);
    if(!row){issues.push('Unreviewed Imperial Agents datasheet: '+(unit.name??unit.datasheetId??'unknown'));continue;}
    counts[row.allyCategory]++;
    if(unit.modelCount!==row.defaultModelCount)issues.push(row.name+': roster requires '+row.defaultModelCount+' models.');
    if(unit.isWarlord||unit.warlord)warnings.push(row.name+': allied Warlord eligibility requires rules review.');
  }
  // Unknown/manual roster entries cannot establish the all-Imperium requirement.
  for(const unit of units.filter(u=>!isAssignedAgentUnit(u))){
    const owner=units.find(u=>u.id===unit.contentOwnerId);
    const keywords=unit.datasheet?.keywords??owner?.datasheet?.keywords;
    if(!Array.isArray(keywords)||!keywords.length) warnings.push((unit.name??'Unit')+': verify Imperium keyword for Assigned Agents.');
    else if(!keywords.some(k=>normalize(k)==='imperium')) issues.push((unit.name??'Unit')+': Assigned Agents require every model to have the Imperium keyword.');
  }
  if(size)for(const [category,limit] of Object.entries(ASSIGNED_AGENTS_LIMITS[size])){
    if(counts[category]>limit)issues.push('Assigned Agents '+category+' limit exceeded ('+counts[category]+'/'+limit+').');
  }
  if(counts['dedicated-transport'])warnings.push('Confirm an eligible embarked unit in every Dedicated Transport during battle formation.');
  return {counts,issues,warnings};
}

// The current independent price transcription has an extra 10 pts for the
// fourth and later transports and +15 pts for the Immolator's twin multi-melta.
// Wargear completeness remains separately gated until Batch B.
export function resolveAssignedAgentCost(unit,roster,selections=unit?.equippedWargear??[]){
  const row=byId.get(unit?.datasheetId);
  if(!row||unit.modelCount!==row.defaultModelCount)return {points:null,reason:'No reviewed allied price for this datasheet/model count.'};
  const peers=(roster?.units??[]).filter(u=>u.datasheetId===unit.datasheetId);
  const index=peers.findIndex(u=>u.id===unit.id);
  const ordinal=index<0?peers.length+1:index+1;
  let points=row.defaultPoints;
  if(row.allyCategory==='dedicated-transport'&&ordinal>=4)points+=10;
  if(row.id==='imperial-agents:sisters-of-battle-immolator'){
    const isMelta=name=>normalize(name).replace(/[-–—]/g,' ').replace(/\s+/g,' ')==='twin multi melta';
    if(selections===(unit.equippedWargear??selections)&&(unit.unmatchedWargear??[]).some(w=>isMelta(w.sourceName)))return {points:null,reason:'Resolve imported twin multi-melta before confirming price.'};
    const count=selections.filter(s=>isMelta(s.name)).reduce((sum,s)=>sum+Number(s.quantity??1),0);
    if(!Number.isInteger(count)||count<0||count>1)return {points:null,reason:'Immolator may equip at most one twin multi-melta.'};
    points+=15*count;
  }
  return {points,reason:'Assigned Agents independent price; official MFM verification pending.'};
}
