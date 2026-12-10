// Official GW faction points v1.7, user-supplied portal PDFs printed 2026-12-09.
// Rows: Name | first-tier max ordinal (0 = all copies) | models:points,... | additional-tier models:points,...
// Base unit prices only; paid equipment is stored separately. No datasheet/legality certification.
export const DECEMBER_POINTS_DATE='2026-12-09';
const portal='https://40k-rules.warhammer-community.com/en/';
const key=s=>String(s).normalize('NFKD').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const ord=n=>n===1?'1st':n===2?'2nd':n===3?'3rd':n+'th';
const tables={
 'adeptus-custodes':`
Allarus Custodians|2|2:180,3:270|2:210,3:300
Aquilon Terminators with Solarite Power Gauntlets|2|3:270|3:300
Aquilon Terminators with Solarite Power Talons|2|3:260|3:290
Ares Gunship|1|1:580|1:610
Blade Champion|2|1:165|1:185
Caladius Annihilator Grav-Tank|2|1:250|1:280
Caladius Grav-Tank|2|1:230|1:260
Contemptor-Achillus Dreadnought|2|1:230|1:260
Contemptor-Galatus Dreadnought|2|1:230|1:260
Coronus Grav-Carrier|2|1:210|1:230
Custodian Guard Sodality|3|3:230|3:260
Custodian Wardens|2|2:190,3:285|2:220,3:315
Gyrfalcon Jetbike Sodality|2|2:250|2:280
Orion Assault Dropship|1|1:690|1:740
Pallas Grav-Attack|2|1:125|1:135
Sentinel Guard Sodality|3|3:230|3:260
Shield-Captain|1|1:180|1:200
Shield-Captain in Allarus Terminator Armour|1|1:175|1:195
Shield-Captain on Dawneagle Jetbike|1|1:205|1:225
Telemon Heavy Dreadnought|2|1:290|1:320
Trajann Valoris|0|1:280
Venatari with Kinetic Destroyers|2|3:230|3:255
Venatari with Verutum Lances|2|3:270|3:300
Vertus Praetors|2|2:220,3:330|2:240,3:350
Anathema Psykana Rhino|3|1:70|1:80
Knight-Centura|0|1:55
Prosecutor Squad|0|4:45,5:50,9:80,10:90
Vigilator Squad|0|4:50,5:55,9:90,10:100
Witchseeker Squad|0|4:55,5:60,9:100,10:110`,
 'space-marines':`
Aggressor Squad|0|3:95,6:190
Ancient|0|1:40
Ancient in Terminator Armour|0|1:95
Apothecary|0|1:45
Apothecary Biologis|0|1:60
Assault Intercessor Squad|0|5:80,10:160
Assault Intercessors with Jump Packs|2|5:90,10:180|5:100,10:190
Astraeus|1|1:550|1:650
Ballistus Dreadnought|2|1:150|1:170
Bladeguard Ancient|0|1:70
Bladeguard Veteran Squad|2|3:95,6:190|3:115,6:210
Brutalis Dreadnought|2|1:160|1:180
Captain|0|1:90
Captain in Gravis Armour|0|1:90
Captain in Phobos Armour|0|1:75
Captain in Terminator Armour|0|1:90
Captain on Bike|0|1:110
Captain with Jump Pack|0|1:90
Chaplain|0|1:60
Chaplain in Terminator Armour|0|1:75
Chaplain on Bike|2|1:85|1:95
Chaplain with Jump Pack|0|1:75
Company Heroes|1|4:135|4:155
Damned Legionnaires|1|10:165|10:180
Desolation Squad|2|5:140|5:150
Drop Pod|3|1:60|1:70
Eliminator Squad|2|3:85|3:95
Eradicator Squad with Heavy Bolters|2|3:100,6:215|3:130,6:245
Eradicator Squad with Melta Rifles|2|3:110,6:200|3:130,6:220
Firestrike Servo-turrets|0|1:80,2:160
Gladiator Lancer|2|1:160|1:180
Gladiator Reaper|2|1:165|1:185
Gladiator Valiant|2|1:165|1:185
Heavy Intercessor Squad|0|5:115,10:230
Hellblaster Squad|2|5:115,10:230|5:130,10:245
Impulsor|3|1:90|1:100
Inceptor Squad|2|3:130,6:260|3:150,6:280
Incursor Squad|2|5:95,10:170|5:105,10:180
Infernus Squad|2|5:95,10:190|5:105,10:200
Infiltrator Squad|0|5:85,10:150
Intercessor Squad|0|5:80,10:150
Invader ATVs|2|1:65,2:130|1:75,2:140
Invictor Tactical Warsuit|2|1:145|1:160
Judiciar|0|1:50
Land Raider|1|1:245|1:265
Land Raider Crusader|1|1:220|1:240
Land Raider Redeemer|1|1:260|1:280
Land Speeder|2|1:115|1:125
Librarian|0|1:75
Librarian in Phobos Armour|2|1:85|1:95
Librarian in Terminator Armour|0|1:80
Lieutenant|0|1:50
Lieutenant in Phobos Armour|0|1:40
Lieutenant with Combi-Weapon|0|1:85
Outrider Squad|0|3:90,6:180
Redemptor Dreadnought|2|1:180|1:200
Reiver Squad|0|5:85,10:165
Repulsor|2|1:200|1:220
Repulsor Executioner|2|1:270|1:290
Rhino|3|1:75|1:85
Scout Squad|0|5:65,10:120
Sternguard Veteran Squad|2|5:105,10:210|5:120,10:225
Storm Speeder Hailstrike|2|1:110|1:120
Storm Speeder Hammerstrike|2|1:140|1:155
Storm Speeder Thunderstrike|2|1:155|1:170
Techmarine|0|1:55
Terminator Assault Squad|2|5:170,10:360|5:210,10:400
Terminator Squad|2|5:190,10:400|5:230,10:440
Thunderhawk Gunship|1|1:850|1:950
Vanguard Veteran Squad with Jump Packs|2|5:100,10:210|5:120,10:230
Darnath Lysander|0|1:160
Tor Garadon|0|1:90
Caanok Var|0|1:110
Iron Father Feirros|0|1:105
Adrax Agatone|0|1:90
Vulkan He’stan|0|1:105
Aethon Shaan|0|1:105
Kayvaan Shrike|0|1:95
Captain Titus|0|1:115
Cato Sicarius|0|1:115
Chief Librarian Tigurius|0|1:115
Kaius Konorius|0|1:100
Marneus Calgar|0|1:200
Roboute Guilliman|0|1:430
Victrix Honour Guard|2|3:120,6:250|3:150,6:280
Wardens of Ultramar|0|6:135
Kor’sarro Khan|0|1:80
Suboden Khan|0|1:105`,
 'deathwatch':`
Corvus Blackstar|0|1:180
Deathwatch Terminator Squad|2|5:190,10:400|5:230,10:440
Deathwatch Veterans|0|5:115,10:220
Decimus Kill Team|0|5:110,10:210
Fortis Kill Team|2|10:210|10:225
Indomitor Kill Team|2|10:280|10:300
Spectrus Kill Team|2|10:185|10:195
Talonstrike Kill Team|2|10:280|10:300
Watch Captain Artemis|0|1:75
Watch Master|0|1:105`,
 'tyranids':`
Barbgaunts|0|5:50,10:100
Biovores|0|1:60,2:100,3:140
Broodlord|0|1:85
Carnifexes|0|1:90,2:180
Deathleaper|0|1:80
Exocrine|2|1:145|1:155
Gargoyles|0|10:75,20:150
Genestealers|2|5:80,10:150|5:90,10:160
Harpy|0|1:175
Harridan|1|1:610|1:660
Haruspex|2|1:125|1:135
Hierophant|1|1:810|1:910
Hive Crone|0|1:170
Hive Guard|2|3:80,6:160|3:90,6:170
Hive Tyrant|0|1:195
Hormagaunts|0|10:70,20:120
Hyperadapted Raveners|2|5:165|5:175
Lictor|0|1:60
Maleceptor|2|1:180|1:190
Mawloc|0|1:130
Mucolid Spores|0|1:30,2:60
Neurogaunts|0|11:45,22:90
Neurolictor|2|1:80|1:90
Neurotyrant|0|1:120
Norn Assimilator|1|1:250|1:290
Norn Emissary|1|1:250|1:280
Old One Eye|0|1:140
Parasite of Mortrex|0|1:65
Psychophage|0|1:110
Pyrovores|2|1:40,2:70,3:100|1:50,2:80,3:110
Raveners|2|5:125|5:135
Ripper Swarms|0|1:30,2:40,3:50
Screamer-Killer|2|1:125|1:135
Spore Mines|0|3:55,6:110
Sporocyst|0|1:145
Termagants|0|10:55,20:110
Tervigon|0|1:150
The Red Terror|0|1:120
The Swarmlord|0|1:210
Toxicrene|0|1:120
Trygon|0|1:135
Tyranid Prime with Lash Whip|0|1:75
Tyranid Warriors with Melee Bio-weapons|0|3:75,6:150
Tyranid Warriors with Ranged Bio-weapons|0|3:60,6:120
Tyrannocyte|3|1:80|1:90
Tyrannofex|2|1:170|1:180
Tyrant Guard|0|3:80,6:170
Venomthropes|0|3:85,6:140
Von Ryan’s Leapers|0|3:55,6:105
Winged Hive Tyrant|0|1:185
Winged Tyranid Prime|0|1:65
Zoanthropes|0|3:90,6:190`
};
const gear={
 'adeptus-custodes:shield-captain':[['Praesidium Shield',35]],
 'space-marines:deathwatch-terminator-squad':[['Thunder Hammer and Storm Shield',10],['Cyclone Missile Launcher and Storm Bolter and Power Fist',10],['Storm Bolter and Chainfist',5],['Plasma Cannon and Power Fist',10]],
 'space-marines:terminator-assault-squad':[['Thunder Hammer and Storm Shield',10]],
 'space-marines:terminator-squad':[['Chainfist',5],['Cyclone Missile Launcher and Storm Bolter',10]],
 'space-marines:impulsor':[['Orbital Comms Array',10],['Bellicatus Missile Array',5],['Ironhail Skytalon Array',5]],
 'space-marines:eliminator-squad':[['Las Fusil',5]],
 'space-marines:desolation-squad':[['Vengor Launcher',5]],
 'space-marines:repulsor-executioner':[['Heavy Laser Destroyer',10]],
 'space-marines:invader-atvs':[['Multi-melta',5]],
 'space-marines:redemptor-dreadnought':[['Macro Plasma Incinerator',10]],
 'space-marines:victrix-honour-guard':[['Chapter Ancient',15]],
 'tyranids:carnifexes':[['Heavy venom cannon',5]],
 'tyranids:hive-tyrant':[['Heavy venom cannon',10]],
 'tyranids:tyrannofex':[['Acid spray',10],['Rupture cannon',20]]
};
const records={};
for(const [source,table] of Object.entries(tables))for(const line of table.trim().split('\n')){
 const [name,threshold,base,additional]=line.split('|'),max=Number(threshold);
 const id=(source==='deathwatch'?'space-marines':source)+':'+key(name);
 const parse=(str,condition)=>str.split(',').map(pair=>{
   const [models,points]=pair.split(':').map(Number);
   if(!Number.isInteger(models)||models<=0||!Number.isInteger(points)||points<=0)throw new Error('Invalid v1.7 price: '+line);
   return Object.freeze({models,points,...(condition?{condition}:{})});
 });
 if(records[id])throw new Error('Duplicate v1.7 price: '+id);
 records[id]=Object.freeze({id,name,source,sourceUrl:portal+source,pointsOptions:Object.freeze([
   ...parse(base,max===0?null:max===1?'1st unit':'1st–'+ord(max)+' units'),
   ...(max?parse(additional,ord(max+1)+'+ units'):[])
 ]),paidWargear:Object.freeze((gear[id]??[]).map(([name,points])=>Object.freeze({name,points})))});
}
export const DECEMBER_FACTION_POINTS=Object.freeze(records);
export function decemberPriceFor(candidate){
 const row=DECEMBER_FACTION_POINTS[candidate?.id]??DECEMBER_FACTION_POINTS[String(candidate?.id??'').split(':')[0]+':'+key(candidate?.name)];
 if(!row||candidate?.legends||candidate?.legendaryProxy)return candidate;
 const options=row.pointsOptions;
 const initial=options.find(o=>o.models===candidate.defaultModelCount&&(!o.condition||o.condition.startsWith('1st')))??options[0];
 return Object.freeze({...candidate,defaultModelCount:initial.models,defaultPoints:initial.points,pointsOptions:options,
  paidWargear:row.paidWargear,pointsSourceName:'Games Workshop Faction Points v1.7 (9 December 2026)',
  pointsSourceUrl:row.sourceUrl,officialMfmSourceUrl:row.sourceUrl,pointsReviewedAt:DECEMBER_POINTS_DATE,
  officialPointsCrossCheck:'verified-december-v1.7-base-and-listed-paid-equipment'});
}
export function addDecemberPriceOnlyCandidates(candidates){
 const existing=new Set(candidates.flatMap(c=>[c.id,String(c.id??'').split(':')[0]+':'+key(c.name)]));
 return Object.values(records).filter(row=>!existing.has(row.id)).map(row=>decemberPriceFor({
   id:row.id,name:row.name,faction:row.id.startsWith('space-marines:')?'Space Marines':row.id.startsWith('tyranids:')?'Tyranids':'Adeptus Custodes',
   ...(row.source==='deathwatch'?{factionTag:'Deathwatch'}:{}),
   verificationStatus:'name-and-points-reference-only',officialRulesCrossCheck:'pending',
   sourceName:'Official faction points only; datasheet review required',sourceUrl:row.sourceUrl
 }));
}
