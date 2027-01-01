const ctanSourceUrl='https://assets.warhammer-community.com/eng_09-12_warhammer_40000_faction_pack_necrons-pkiznjz5rf-w2rh5jkc5r.pdf';
// Equipment and replacement groups checked against current Necrons datasheets.
const sourceUrl='https://wahapedia.ru/wh40k11ed/factions/necrons/datasheets.html';
const fixed=(name,perModel=1)=>({name,profiles:[name],perModel});
const choices=(...names)=>names.map(name=>({name,profiles:[name]}));
const fixedOnly=(...names)=>({fixed:names.map(name=>fixed(name)),coverageSource:'local-datasheet-default-weapons',sourceUrl});

// Fixed equipment only where the reference lists no replacement options and every
// listed item maps uniquely to a profile. Multiple items are per model.
const additionalFixed = {
  "necrons:canoptek-doomstalker": [
    [
      "Doomsday blaster",
      1
    ],
    [
      "Twin gauss flayer",
      1
    ],
    [
      "Doomstalker limbs",
      1
    ]
  ],
  "necrons:convergence-of-dominion": [
    [
      "Transdimensional abductor",
      1
    ]
  ],
  "necrons:cryptothralls": [
    [
      "Scouring eye",
      1
    ],
    [
      "Scythed limbs",
      1
    ]
  ],
  "necrons:ctan-shard-of-the-deceiver": [
    [
      "Cosmic insanity",
      1
    ],
    [
      "Golden fists",
      1
    ]
  ],
  "necrons:ctan-shard-of-the-void-dragon": [
    [
      "Spear of the Void Dragon",
      1
    ],
    [
      "Voltaic storm",
      1
    ],
    [
      "Canoptek tail blades",
      1
    ]
  ],
  "necrons:doom-scythe": [
    [
      "Heavy death ray",
      1
    ],
    [
      "Twin tesla destructor",
      1
    ],
    [
      "Armoured bulk",
      1
    ]
  ],
  "necrons:flayed-ones": [
    [
      "Flayer claws",
      1
    ]
  ],
  "necrons:geomancer": [
    [
      "Tremorglaive",
      1
    ]
  ],
  "necrons:hexmark-destroyer": [
    [
      "Enmitic disintegrator pistols",
      1
    ],
    [
      "Close combat weapon",
      1
    ]
  ],
  "necrons:lokhust-destroyers": [
    [
      "Gauss cannon",
      1
    ],
    [
      "Close combat weapon",
      1
    ]
  ],
  "necrons:night-scythe": [
    [
      "Twin tesla destructor",
      1
    ],
    [
      "Armoured bulk",
      1
    ]
  ],
  "necrons:orikan-the-diviner": [
    [
      "Staff of Tomorrow",
      1
    ]
  ],
  "necrons:royal-warden": [
    [
      "Relic gauss blaster",
      1
    ],
    [
      "Close combat weapon",
      1
    ]
  ],
  "necrons:skorpekh-lord": [
    [
      "Enmitic annihilator",
      1
    ],
    [
      "Flensing claw",
      1
    ],
    [
      "Hyperphase harvester",
      1
    ]
  ],
  "necrons:tesseract-vault": [
    [
      "Tesla spheres",
      4
    ],
    [
      "Armoured bulk",
      1
    ]
  ],
  "necrons:transcendent-ctan": [
    [
      "Seismic assault",
      1
    ],
    [
      "Crackling tendrils",
      1
    ]
  ],
  "necrons:trazyn-the-infinite": [
    [
      "Empathic Obliterator",
      1
    ]
  ]
};
const fixedRecords=Object.fromEntries(Object.entries(additionalFixed).map(([id,items])=>[id,{
 fixed:items.map(([name,count])=>fixed(name,count)),
 coverageSource:'local-datasheet-default-weapons',sourceUrl
}]));

const gear=(name,profiles=[name],extra={})=>({name,profiles,...extra});
const one=(name,count=1,profiles=[name])=>gear(name,profiles,{count});
const each=(name,profiles=[name])=>gear(name,profiles,{perModel:1});
const slot=(id,count,...items)=>({id,count,choices:items.map(value=>typeof value==='string'?gear(value):value)});
const modelSlot=(id,...items)=>({...slot(id,0,...items),perModel:1});
const same=(...selections)=>({type:'same-baseline',selections});
const max=selection=>({type:'max',selection,max:1});
const only=(...items)=>({fixed:items.map(value=>typeof value==='string'?one(value):value)});
const reviewed={
 'necrons:annihilation-barge':{fixed:[one('Twin tesla destructor'),one('Armoured bulk')],slots:[slot('cannon',1,'Gauss cannon','Tesla cannon')]},
 'necrons:canoptek-macrocytes':{fixed:[each('Claws')],slots:[modelSlot('scalpel','Gauss scalpel','Tesla caster',gear('Atomiser beam and nanoscarab projector',['Atomiser beam']),gear('Accelerator mandible',[]))],constraints:[max('Atomiser beam and nanoscarab projector'),max('Accelerator mandible'),same('Gauss scalpel','Tesla caster')]},
 'necrons:canoptek-reanimator':only(one('Atomiser beam',2),'Reanimator’s claws'),
 'necrons:canoptek-spyders':{fixed:[each('Automaton claws')],optional:[gear('Particle beamer',['Particle beamer'],{perModel:2,quantityStep:2}),gear('Fabricator claw array',[],{perModel:1}),gear('Gloom prism',[],{perModel:1})],constraints:[{type:'multiple-of',selection:'Particle beamer',step:2}]},
 'necrons:canoptek-tomb-crawlers':{fixed:[each('Claws')],slots:[modelSlot('cannon','Twin gauss reaper','Transdimensional isolator')],constraints:[max('Transdimensional isolator')]},
 'necrons:canoptek-wraiths':{slots:[modelSlot('claws','Vicious claws','Whip coils')],optional:[gear('Particle caster'),gear('Transdimensional beamer')],constraints:[{type:'max-combined-per-models',selections:['Particle caster','Transdimensional beamer'],models:1,maxEach:1}]},
 'necrons:catacomb-command-barge':{slots:[slot('cannon',1,'Gauss cannon','Tesla cannon'),slot('melee',1,'Staff of light','Overlord’s blade')],optional:[gear('Resurrection orb',[],{maxTotal:1})]},
 'necrons:chronomancer':only('Chronomancer’s stave'),
 'necrons:doomsday-ark':only('Doomsday cannon',one('Gauss flayer array',2),'Armoured bulk'),
 'necrons:geomancer':only(one('Tremorglaive',1,['Tremorglaive – reverberating beam','Tremorglaive – shock wave pulse','Tremorglaive'])),
 'necrons:ghost-ark':only(one('Gauss flayer array',2),'Armoured bulk'),
 'necrons:illuminor-szeras':only('Eldritch lance','Impaling legs'),
 'necrons:imotekh-the-stormlord':only('Gauntlet of Fire','Staff of the Destroyer'),
 'necrons:lokhust-heavy-destroyers':{fixed:[each('Close combat weapon')],slots:[modelSlot('ranged-weapon','Gauss destructor','Enmitic exterminator')]},
 'necrons:lokhust-lord':{slots:[slot('weapon',1,'Staff of light','Lord’s blade')],optional:[gear('Nanoscarab amulet',[],{maxTotal:1}),gear('Resurrection orb',[],{maxTotal:1})],constraints:[{type:'mutually-exclusive',selections:['Nanoscarab amulet','Resurrection orb']}]},
 'necrons:lychguard':{slots:[modelSlot('melee','Warscythe',gear('Hyperphase sword and dispersion shield',['Hyperphase sword']))],constraints:[same('Warscythe','Hyperphase sword and dispersion shield')]},
 'necrons:monolith':{fixed:[one('Particle whip'),one('Portal of exile')],slots:[slot('arc',4,'Gauss flux arc','Death ray')],constraints:[same('Gauss flux arc','Death ray')]},
 'necrons:nekrosor-ammentar':only('Enmitic disintegrators','Blade tail and whip coils','Unmaker Gauntlet',one('Nullstone field generator',1,[])),
 'necrons:obelisk':only(one('Tesla sphere',4),'Armoured bulk'),
 'necrons:overlord':{slots:[slot('weapons',1,gear('Tachyon arrow and Overlord’s blade',['Tachyon arrow','Overlord’s blade']),'Staff of light','Voidscythe')],optional:[gear('Resurrection orb',[],{maxTotal:1})],constraints:[{type:'mutually-exclusive',selections:['Tachyon arrow and Overlord’s blade','Resurrection orb']}]},
 'necrons:overlord-with-translocation-shroud':only("Overlord's blade",one('Resurrection orb',1,[])),
 'necrons:plasmancer':only('Plasmic lance'),
 'necrons:psychomancer':only('Abyssal lance'),
 'necrons:seraptek-heavy-construct':{fixed:[one('Titanic forelimbs',1,['Titanic forelimbs – strike','Titanic forelimbs – sweep'])],slots:[slot('main-guns',2,'Singularity generator',gear('Synaptic obliterator and transdimensional projector',['Synaptic obliterator','Transdimensional projector']))],constraints:[same('Singularity generator','Synaptic obliterator and transdimensional projector')]},
 'necrons:technomancer':only('Staff of light'),
 'necrons:the-silent-king':{...only('Sceptre of Eternal Glory','Staff of Stars','Weapons of the Final Triarch',one('Annihilator beam',2),one('Armoured bulk',2)),manualWargearNotes:['Each Triarchal Menhir carries one annihilator beam. Confirm surviving Menhirs after casualties; the app does not allocate their equipment automatically.']},
 'necrons:tomb-blades':{fixed:[each('Close combat weapon')],slots:[modelSlot('ranged-weapon','Twin gauss blaster','Particle beamer','Twin tesla carbine')],optional:[gear('Shieldvanes',[],{perModel:1}),gear('Nebuloscope',[],{perModel:1}),gear('Shadowloom',[],{perModel:1})],constraints:[{type:'max-combined-per-models',selections:['Nebuloscope','Shadowloom'],models:1,maxEach:1}]},
 'necrons:triarch-praetorians':{slots:[modelSlot('weapons','Rod of covenant',gear('Particle caster and voidblade',['Particle caster','Voidblade']))],constraints:[same('Rod of covenant','Particle caster and voidblade')]},
 'necrons:triarch-stalker':{fixed:[one('Stalker’s forelimbs')],slots:[slot('main-gun',1,gear('Heat ray',['Heat ray – dispersed','Heat ray – focused']),'Particle shredder','Heavy gauss cannon array')]}
};
export const NECRONS_WARGEAR_RULES=Object.freeze({
 ...fixedRecords,
 ...Object.fromEntries(Object.entries(reviewed).map(([id,rule])=>[id,{sourceName:'Current Necrons datasheet equipment options',sourceUrl,reviewedAt:'2026-12-29',...rule}])),
 'necrons:ctan-shard-of-the-nightbringer':{
  fixed:[fixed('Gaze of death'),{name:'Scythe of the Nightbringer',perModel:1,
    profiles:['Scythe of the Nightbringer – strike','Scythe of the Nightbringer – sweep']}],
  coverageSource:'local-datasheet-default-weapons',sourceUrl:ctanSourceUrl,reviewedAt:'2026-12-31'
 },
 'necrons:ctan-shard-of-the-void-dragon':{
  fixed:[{name:'Spear of the Void Dragon',perModel:1,
    profiles:['Spear of the Void Dragon','Spear of the Void Dragon – strike','Spear of the Void Dragon – sweep']},
    fixed('Voltaic storm'),fixed('Canoptek tail blades')],
  coverageSource:'local-datasheet-default-weapons',sourceUrl:ctanSourceUrl,reviewedAt:'2026-12-31'
 },
 'necrons:necron-warriors':{
  fixed:[fixed('Close combat weapon')],
  slots:[{id:'ranged-weapon',perModel:1,choices:choices('Gauss flayer','Gauss reaper')}],sourceUrl
 },
 'necrons:immortals':{
  fixed:[fixed('Close combat weapon')],
  slots:[{id:'ranged-weapon',perModel:1,choices:choices('Gauss blaster','Tesla carbine')}],
  constraints:[{type:'same-baseline',selections:['Gauss blaster','Tesla carbine']}],sourceUrl
 },
 'necrons:deathmarks':fixedOnly('Synaptic disintegrator','Close combat weapon'),
 'necrons:skorpekh-destroyers':fixedOnly('Skorpekh hyperphase weapons'),
 'necrons:ophydian-destroyers':fixedOnly('Ophydian hyperphase weapons'),
 'necrons:canoptek-scarab-swarms':fixedOnly('Feeder mandibles')
});
export const getNecronsWargearRuleSet=id=>NECRONS_WARGEAR_RULES[id]??null;
