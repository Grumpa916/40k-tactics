// 11e Imperial Agents v1.3, independent datasheet cross-check 2026-12-04.
// Shared structured loadout rules; official current pack/MFM direct review pending.
const root='https://wahapedia.ru/wh40k11ed/factions/imperial-agents/';
const pick=(name,profiles=[name])=>({name,profiles});
const fixed=(name,count,profiles=[name])=>({...pick(name,profiles),count,perModel:0});
const optional=(name,profiles=[name])=>({...pick(name,profiles),perModel:1,maxTotal:1});
const slot=(id,choices,defaultChoice)=>({id,count:1,perModel:0,choices:choices.map(x=>typeof x==='string'?pick(x):x),...(defaultChoice?{defaultChoice}:{})});
const rule=(sourceSlug,body)=>Object.freeze({sourceName:'11e Imperial Agents v1.3 independent datasheet review',sourceUrl:root+sourceSlug,reviewedAt:'2026-12-04',officialRulesCrossCheck:'pending-direct-current-pack',...body});
const specials=['Artificer-crafted storm bolter','Meltagun','Ministorum flamer'];
export const IMPERIAL_AGENTS_WARGEAR_RULES=Object.freeze({
 'imperial-agents:sisters-of-battle-squad':rule('Sisters-of-Battle-Squad',{
  fixed:[fixed('Bolt pistol',10),fixed('Close combat weapon',10),fixed('Boltgun',7)],
  slots:[
   slot('sister-superior-ranged',['Boltgun','Bolt pistol','Combi-weapon','Condemnor boltgun','Inferno pistol','Ministorum hand flamer',pick('Plasma pistol',['Plasma pistol - standard','Plasma pistol - supercharge'])]),
   slot('battle-sister-special',['Boltgun',...specials]),
   slot('battle-sister-heavy-or-special',['Boltgun',...specials,'Heavy bolter','Ministorum heavy flamer','Multi-melta'])
  ],
  optional:[optional('Chainsword'),optional('Power weapon'),optional('Simulacrum Imperialis',[])],
  constraints:[{type:'max-combined',selections:['Chainsword','Power weapon'],max:1}],
  manualWargearNotes:['Ten models: one Superior and nine Sisters. All retain a bolt pistol and close combat weapon; seven Sisters retain their boltgun. The three replacement groups are independent. The Superior may take one additional melee weapon. The Simulacrum belongs to a Battle Sister retaining a boltgun; use one of the seven fixed-boltgun models. Record its bearer and model allocation when splitting or removing casualties. Leadership effect is not automated yet.']
 }),
 'imperial-agents:sisters-of-battle-immolator':rule('Sisters-of-Battle-Immolator',{
  fixed:[fixed('Heavy bolter',1),fixed('Armoured tracks',1)],
  slots:[slot('turret-weapon',['Immolation flamers','Twin heavy bolter','Twin multi-melta'],'Immolation flamers')],
  optional:[optional('Hunter-killer missile')],
  manualWargearNotes:['One turret choice. Twin multi-melta adds 15 points; the missile is optional and one-use. Track missile expenditure manually until the live combat audit.']
 }),
 'imperial-agents:imperial-rhino':rule('Imperial-Rhino-1',{
  fixed:[fixed('Storm bolter',1),fixed('Armoured tracks',1)],
  optional:[optional('Hunter-killer missile')],
  manualWargearNotes:['Optional hunter-killer missile is one-use. Transport and Firing Deck are separate integration tasks.']
 }),
 'imperial-agents:ministorum-priest':rule('Ministorum-Priest',{
  slots:[slot('priest-loadout',[pick('Zealot’s vindictor',['Zealot’s vindictor - ranged','Zealot’s vindictor - melee']),pick('Holy pistol and Power weapon',['Holy pistol','Power weapon'])],'Zealot’s vindictor')],
  manualWargearNotes:['Select the vindictor (ranged and melee profiles) or both the holy pistol and power weapon. The two vindictor profiles are different phases, not alternate firing modes.']
 })
});
export function getImperialAgentsWargearRuleSet(id){return IMPERIAL_AGENTS_WARGEAR_RULES[id]??null;}
export function getImperialAgentsWargearSelections(id){
 const r=getImperialAgentsWargearRuleSet(id);if(!r)return [];
 const rows=[...(r.fixed??[]),...(r.optional??[]),...(r.slots??[]).flatMap(s=>s.choices)];
 return [...new Map(rows.map(x=>[x.name,x])).values()];
}
