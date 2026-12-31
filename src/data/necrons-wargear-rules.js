// Limited reviewed loadouts. Other Necron profiles remain reference-only until
// replacement groups and quantities have been checked against their datasheets.
const sourceUrl='https://wahapedia.ru/wh40k11ed/factions/necrons/datasheets.html';
const ctanSourceUrl='https://assets.warhammer-community.com/eng_09-12_warhammer_40000_faction_pack_necrons-pkiznjz5rf-w2rh5jkc5r.pdf';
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

export const NECRONS_WARGEAR_RULES=Object.freeze({
 ...fixedRecords,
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
