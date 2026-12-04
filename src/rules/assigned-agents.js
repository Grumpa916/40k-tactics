import { IMPERIAL_AGENTS_SISTERS_CATALOG } from '../data/imperial-agents-sisters-catalog.js';
export const ASSIGNED_AGENTS_LIMITS=Object.freeze({
  Incursion:Object.freeze({retinue:1,character:1,requisitioned:1}),
  'Strike Force':Object.freeze({retinue:2,character:2,requisitioned:1}),
  Onslaught:Object.freeze({retinue:3,character:3,requisitioned:2})
});
const normalize=value=>String(value??'').trim().toLowerCase();
const byId=new Map(IMPERIAL_AGENTS_SISTERS_CATALOG.map(row=>[row.id,row]));
// Roster-stage accounting only. Split units are battle instances, never extra
// roster entries. A separate formation validator must require passengers.
export function assessAssignedAgents(roster,{battleSize}={}){
  const issues=[],warnings=[],counts={retinue:0,character:0,requisitioned:0,'dedicated-transport':0};
  const units=Array.isArray(roster?.units)?roster.units:[];
  const allies=units.filter(u=>String(u?.datasheetId??'').startsWith('imperial-agents:')||
    ['imperial agents','agents of the imperium'].includes(normalize(u?.alliedFaction)));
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
  if(size)for(const [category,limit] of Object.entries(ASSIGNED_AGENTS_LIMITS[size])){
    if(counts[category]>limit)issues.push('Assigned Agents '+category+' limit exceeded ('+counts[category]+'/'+limit+').');
  }
  if(counts['dedicated-transport'])warnings.push('Confirm an eligible embarked unit in every Dedicated Transport during battle formation.');
  return {counts,issues,warnings};
}
