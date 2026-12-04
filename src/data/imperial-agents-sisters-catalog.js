// 11e Assigned Agents data available for draft Custodes roster building only.
 // Independent current faction-pack v1.3 transcription, reviewed 2026-12-04.
 // Direct current official MFM numeric cross-check pending.
const root='https://www.wahapedia.ru/wh40k11ed/factions/imperial-agents/';
const weapon=(name,range,attacks,skill,strength,ap,damage,abilities='')=>({name,range,attacks,skill,strength,ap,damage,abilities});
const melee=(name,a,ws,s,ap,d)=>weapon(name,'Melee',a,ws,s,ap,d);
const ability=(name,description)=>({name,description});
const sistersId='imperial-agents:sisters-of-battle-squad';
const attachmentReview=Object.freeze({status:'source-reviewed',reviewedAt:'2026-12-04',
  officialRulesCrossCheck:'pending-direct-current-pack',
  rulesVersion:'11e Imperial Agents faction pack v1.3 independent transcription; Leader/Support 24.22/24.34',
  sources:[root+'Ministorum-Priest',root+'Sisters-of-Battle-Squad']});
const sistersBodyguard=Object.freeze({bodyguard:{canReceiveLeader:true,maxAttachedLeaders:2,compatibilityReview:attachmentReview}});
const priestSupport=Object.freeze({leader:{isLeader:true,support:true,allowedBodyguardDatasheetIds:[sistersId],compatibilityReview:attachmentReview}});
function entry(slug,name,category,models,points,characteristics,keywords,weapons,abilities,defaultEquipment,extra={}){
  const {sourceSlug=slug,baseSize,attachmentMetadata,...metadata}=extra;
  return Object.freeze({id:'imperial-agents:'+slug,name,faction:'Imperial Agents',
    allyCategory:category,defaultModelCount:models,defaultPoints:points,
    pointsOptions:[{models,points}],...(baseSize?{baseSize}:{}),
    sourceName:'11e Imperial Agents faction pack v1.3 (independent transcription)',
    pointsSourceName:'Assigned Agents price, independently reviewed 4 December 2026; official MFM confirmation pending',
    pointsSourceUrl:root+sourceSlug,
    sourceUrl:root+sourceSlug,reviewedAt:'2026-12-04',
    officialRulesCrossCheck:'pending-direct-current-pack',officialPointsCrossCheck:'pending-direct-current-mfm-read',
    verificationStatus:'source-reviewed-staged',...metadata,
    datasheet:{name,characteristics,keywords:['Imperium','Agents of the Imperium',...keywords],weapons,abilities,defaultEquipment,...(attachmentMetadata??{})}
  });
}
const tracks=melee('Armoured tracks','3','4+','6','0','1');
const missile=weapon('Hunter-killer missile','48"','1','2+','14','-3','D6','One Shot');
export const IMPERIAL_AGENTS_SISTERS_CATALOG=Object.freeze([
  entry('sisters-of-battle-squad','Sisters of Battle Squad','requisitioned',10,110,
    {Move:'6"',Toughness:'3',Save:'3+',Wounds:'1',Leadership:'7+','Objective Control':'2','Invulnerable save':'6+'},
    ['Infantry','Grenades','Ordo Hereticus','Requisitioned','Sisters of Battle Squad'],[
      weapon('Artificer-crafted storm bolter','24"','2','3+','4','0','2','Rapid Fire 2'),
      weapon('Bolt pistol','12"','1','3+','4','0','1','Pistol'),
      weapon('Boltgun','24"','1','3+','4','0','1','Rapid Fire 1'),
      weapon('Combi-weapon','24"','1','4+','4','0','1','Anti-Infantry 4+, Devastating Wounds, Rapid Fire 1'),
      weapon('Condemnor boltgun','24"','1','3+','4','0','1','Anti-Psyker 2+, Devastating Wounds, Precision, Rapid Fire 1'),
      weapon('Heavy bolter','36"','3','4+','5','-1','2','Heavy, Sustained Hits 1'),
      weapon('Inferno pistol','6"','1','3+','8','-4','D3','Melta 2, Pistol'),
      weapon('Meltagun','12"','1','3+','9','-4','D6','Melta 2'),
      weapon('Ministorum flamer','12"','D6','N/A','5','0','1','Ignores Cover, Torrent'),
      weapon('Ministorum hand flamer','12"','D6','N/A','4','0','1','Ignores Cover, Pistol, Torrent'),
      weapon('Ministorum heavy flamer','12"','D6','N/A','6','-1','1','Ignores Cover, Torrent'),
      weapon('Multi-melta','18"','2','4+','9','-4','D6','Heavy, Melta 2'),
      weapon('Plasma pistol - standard','12"','1','3+','7','-2','1','Pistol'),
      weapon('Plasma pistol - supercharge','12"','1','3+','8','-3','2','Pistol, Hazardous'),
      melee('Chainsword','3','4+','3','-1','1'),melee('Close combat weapon','1','4+','3','-1','1'),melee('Power weapon','2','4+','4','-2','1')
    ],[
      ability('Defenders of the Faith','At the end of own Command phase, retain control of a controlled objective in range until enemy control exceeds yours at a phase end.'),
      ability('Incensor Cherub','Once per battle, free Command Re-roll for this unit, including if another unit already used it this phase.'),
      ability('Simulacrum Imperialis','Bearer improves unit Leadership by 1.')
    ],['Bolt pistol','Boltgun','Close combat weapon'],{sourceSlug:'Sisters-of-Battle-Squad',importAliases:['Battle Sisters Squad'],attachmentMetadata:sistersBodyguard,baseSize:{shape:'circle',diameterMm:32},
      loadoutReview:{superiorRanged:['Boltgun','Bolt pistol','Combi-weapon','Condemnor boltgun','Inferno pistol','Ministorum hand flamer','Plasma pistol'],superiorAdditionalMelee:['Chainsword','Power weapon'],special:['Artificer-crafted storm bolter','Meltagun','Ministorum flamer'],heavyOrSpecial:['Artificer-crafted storm bolter','Heavy bolter','Meltagun','Ministorum flamer','Ministorum heavy flamer','Multi-melta'],simulacrumRequiresBoltgun:true,composition:{superior:1,sisters:9}}}),
  entry('sisters-of-battle-immolator','Sisters of Battle Immolator','dedicated-transport',1,105,
    {Move:'12"',Toughness:'10',Save:'3+',Wounds:'11',Leadership:'7+','Objective Control':'2','Invulnerable save':'6+'},
    ['Vehicle','Smoke','Transport','Frame','Dedicated Transport','Ordo Hereticus'],[
      weapon('Heavy bolter','36"','3','3+','5','-1','2','Sustained Hits 1'),missile,
      weapon('Immolation flamers','18"','2D6','N/A','6','-1','1','Ignores Cover, Torrent'),
      weapon('Twin heavy bolter','36"','3','3+','5','-1','2','Sustained Hits 2, Twin-linked'),
      weapon('Twin multi-melta','18"','2','3+','9','-4','D6','Melta 2, Twin-linked'),tracks
    ],[ability('Deadly Demise D3','Resolve on destruction.'),ability('Purge and Cleanse','After shooting, one enemy unit hit loses Benefit of Cover for the phase.')],
    ['Heavy bolter','Immolation flamers','Armoured tracks'],{sourceSlug:'Sisters-of-Battle-Immolator',importAliases:['Immolator'],pointsOptions:[{models:1,points:105,condition:'1st–3rd units'},{models:1,points:115,condition:'4th+ units'}],transport:{capacity:6,requiredKeywords:['Ordo Hereticus','Infantry'],splitDatasheetId:'imperial-agents:sisters-of-battle-squad',splitRequiresEmbarkation:true},loadoutReview:{replace:'Immolation flamers',choices:['Twin heavy bolter','Twin multi-melta'],optional:['Hunter-killer missile'],pointsByChoice:{'Twin multi-melta':15}}}),
  entry('imperial-rhino','Imperial Rhino','dedicated-transport',1,65,
    {Move:'12"',Toughness:'9',Save:'3+',Wounds:'10',Leadership:'6+','Objective Control':'2'},
    ['Vehicle','Smoke','Transport','Frame','Dedicated Transport'],[
      missile,weapon('Storm bolter','24"','2','3+','5','-1','1','Rapid Fire 2'),tracks
    ],[ability('Deadly Demise D3','Resolve on destruction.'),ability('Firing Deck 2','Use eligible embarked weapons.'),ability('Self Repair','Recover one lost wound at start of own Command phase.')],
    ['Storm bolter','Armoured tracks'],{sourceSlug:'Imperial-Rhino-1',pointsOptions:[{models:1,points:65,condition:'1st–3rd units'},{models:1,points:75,condition:'4th+ units'}],transport:{capacity:12,requiredKeywords:['Agents of the Imperium','Infantry'],excludedKeywords:['Terminator','Officio Assassinorum']},loadoutReview:{optional:['Hunter-killer missile']}}),
  entry('ministorum-priest','Ministorum Priest','character',1,40,
    {Move:'6"',Toughness:'3',Save:'6+',Wounds:'3',Leadership:'7+','Objective Control':'1','Invulnerable save':'4+'},
    ['Infantry','Character','Ordo Hereticus'],[
      weapon('Holy pistol','12"','3','4+','4','0','1','Pistol'),
      weapon("Zealot’s vindictor - ranged",'12"','D6','N/A','5','0','1','Ignores Cover, Torrent'),
      melee('Power weapon','3','4+','4','-2','1'),
      melee("Zealot’s vindictor - melee",'3','4+','5','-1','2')
    ],[ability('Support','May support an eligible bodyguard.'),ability('Holy Hatred','Led unit melee weapons gain Sustained Hits 1.'),ability('Zealot','Once per battle in Fight, add 3 to bearer melee Strength and Attacks for the phase.')],
    ["Zealot’s vindictor"],{sourceSlug:'Ministorum-Priest',attachmentMetadata:priestSupport,baseSize:{shape:'circle',diameterMm:32},supportReview:['imperial-agents:sisters-of-battle-squad'],loadoutReview:{replace:"Zealot’s vindictor",replacement:['Holy pistol','Power weapon']}})
]);
