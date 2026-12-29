// Reference snapshot. Prices and attachment roles from the official December MFM v1.7 portal.
// Numeric profiles and ability names cross-referenced to the 11e Necrons datasheet index;
// full loadout legality and ability automation remain unverified.
export const NECRONS_REFERENCE_DATA = [
  {
    "name": "Annihilation Barge",
    "id": "necrons:annihilation-barge",
    "pointsOptions": [
      {
        "models": 1,
        "points": 100
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Annihilation Barge",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "8"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "9"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "3"
        ]
      },
      "weapons": [
        {
          "name": "Gauss cannon",
          "range": "24\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "2",
          "abilities": "lethal hits"
        },
        {
          "name": "Tesla cannon",
          "range": "24\"",
          "attacks": "4",
          "skill": "3+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": "sustained hits 2"
        },
        {
          "name": "Twin tesla destructor",
          "range": "36\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "8",
          "ap": "0",
          "damage": "2",
          "abilities": "sustained hits 2, twin-linked"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Fly",
        "Frame",
        "Annihilation Barge"
      ],
      "abilities": [
        {
          "name": "Malevolent Arcing",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Doomstalker",
    "id": "necrons:canoptek-doomstalker",
    "pointsOptions": [
      {
        "models": 1,
        "points": 125
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Doomstalker",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "8"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "12"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "4"
        ]
      },
      "weapons": [
        {
          "name": "Doomsday blaster",
          "range": "48\"",
          "attacks": "D6+1",
          "skill": "4+",
          "strength": "14",
          "ap": "-3",
          "damage": "3",
          "abilities": "blast, heavy"
        },
        {
          "name": "Twin gauss flayer",
          "range": "24\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": "lethal hits, rapid fire 1, twin-linked"
        },
        {
          "name": "Doomstalker limbs",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Walker",
        "Canoptek",
        "Doomstalker"
      ],
      "abilities": [
        {
          "name": "Sentinel Construct",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Macrocytes",
    "id": "necrons:canoptek-macrocytes",
    "pointsOptions": [
      {
        "models": 5,
        "points": 70
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Macrocytes",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "3"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "1"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Atomiser beam",
          "range": "12\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Gauss scalpel",
          "range": "18\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "-1",
          "damage": "1",
          "abilities": "lethal hits"
        },
        {
          "name": "Tesla caster",
          "range": "18\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": "assault, sustained hits 1"
        },
        {
          "name": "Claws",
          "range": "Melee",
          "attacks": "2",
          "skill": "4+",
          "strength": "4",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Beasts",
        "Fly",
        "Canoptek",
        "Macrocytes"
      ],
      "abilities": [
        {
          "name": "Harassment Swarm (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Accelerator Mandible",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Nanoscarab Projector",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Reanimator",
    "id": "necrons:canoptek-reanimator",
    "pointsOptions": [
      {
        "models": 1,
        "points": 75
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Reanimator",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "6"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "3"
        ]
      },
      "weapons": [
        {
          "name": "Atomiser beam",
          "range": "12\"",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Reanimator’s claws",
          "range": "Melee",
          "attacks": "4",
          "skill": "4+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Walker",
        "Canoptek",
        "Reanimator"
      ],
      "abilities": [
        {
          "name": "Nanoscarab Reanimation Beam (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Scarab Swarms",
    "id": "necrons:canoptek-scarab-swarms",
    "pointsOptions": [
      {
        "models": 3,
        "points": 40
      },
      {
        "models": 6,
        "points": 80
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Scarab Swarms",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "2"
        ],
        "SV": [
          "6+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "0"
        ]
      },
      "weapons": [
        {
          "name": "Feeder mandibles",
          "range": "Melee",
          "attacks": "6",
          "skill": "5+",
          "strength": "2",
          "ap": "0",
          "damage": "1",
          "abilities": "lethal hits"
        }
      ],
      "keywords": [
        "Swarm",
        "Fly",
        "Canoptek",
        "Scarab Swarms"
      ],
      "abilities": [
        {
          "name": "Self-destruction",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Chittering swarm",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Spyders",
    "id": "necrons:canoptek-spyders",
    "pointsOptions": [
      {
        "models": 1,
        "points": 60
      },
      {
        "models": 2,
        "points": 100
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Spyders",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "7"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Particle beamer",
          "range": "18\"",
          "attacks": "D6",
          "skill": "3+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": "blast, devastating wounds"
        },
        {
          "name": "Automaton claws",
          "range": "Melee",
          "attacks": "5",
          "skill": "4+",
          "strength": "8",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Fly",
        "Canoptek",
        "Spyders"
      ],
      "abilities": [
        {
          "name": "Canoptek Swarm",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Fabricator Claw Array (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Gloom Prism (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Tomb Crawlers",
    "id": "necrons:canoptek-tomb-crawlers",
    "pointsOptions": [
      {
        "models": 2,
        "points": 60
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Tomb Crawlers",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "3"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Transdimensional isolator",
          "range": "12\"",
          "attacks": "2",
          "skill": "4+",
          "strength": "4",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Twin gauss reaper",
          "range": "12\"",
          "attacks": "2",
          "skill": "4+",
          "strength": "4",
          "ap": "-1",
          "damage": "1",
          "abilities": "lethal hits, twin-linked"
        },
        {
          "name": "Claws",
          "range": "Melee",
          "attacks": "4",
          "skill": "4+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Beasts",
        "Canoptek",
        "Tomb Crawlers"
      ],
      "abilities": [
        {
          "name": "Weapon Sentinels",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Canoptek Wraiths",
    "id": "necrons:canoptek-wraiths",
    "pointsOptions": [
      {
        "models": 3,
        "points": 95,
        "condition": "1st unit unit"
      },
      {
        "models": 6,
        "points": 220,
        "condition": "1st unit unit"
      },
      {
        "models": 3,
        "points": 115,
        "condition": "2nd+ units unit"
      },
      {
        "models": 6,
        "points": 240,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Canoptek Wraiths",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "6"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Particle caster",
          "range": "12\"",
          "attacks": "3",
          "skill": "4+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": "devastating wounds, pistol"
        },
        {
          "name": "Transdimensional beamer",
          "range": "12\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "-2",
          "damage": "3",
          "abilities": ""
        },
        {
          "name": "Vicious claws",
          "range": "Melee",
          "attacks": "4",
          "skill": "4+",
          "strength": "6",
          "ap": "-1",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Whip coils",
          "range": "Melee",
          "attacks": "8",
          "skill": "4+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Beasts",
        "Fly",
        "Canoptek",
        "Wraiths"
      ],
      "abilities": [
        {
          "name": "Wraith Form",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Catacomb Command Barge",
    "id": "necrons:catacomb-command-barge",
    "pointsOptions": [
      {
        "models": 1,
        "points": 120
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Catacomb Command Barge",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "8"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "9"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "3"
        ]
      },
      "weapons": [
        {
          "name": "Gauss cannon",
          "range": "24\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "2",
          "abilities": "lethal hits"
        },
        {
          "name": "Staff of light",
          "range": "18\"",
          "attacks": "3",
          "skill": "2+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Tesla cannon",
          "range": "24\"",
          "attacks": "4",
          "skill": "3+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": "sustained hits 2"
        },
        {
          "name": "Overlord’s blade",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "8",
          "ap": "-3",
          "damage": "2",
          "abilities": "devastating wounds"
        },
        {
          "name": "Staff of light",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Character",
        "Noble",
        "Fly",
        "Frame",
        "Catacomb Command Barge"
      ],
      "abilities": [
        {
          "name": "Carrier Wave (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Advanced Quantum Shielding",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Resurrection Orb (Once per battle, per unit)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Chronomancer",
    "id": "necrons:chronomancer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 60,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 70,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {
      "role": "support",
      "targets": [
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Chronomancer",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Chronomancer’s stave",
          "range": "18\"",
          "attacks": "D6",
          "skill": "4+",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": "blast"
        },
        {
          "name": "Chronomancer’s stave",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Cryptek",
        "Chronomancer"
      ],
      "abilities": [
        {
          "name": "Timesplinter Mantle",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Chronometron",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Convergence Of Dominion",
    "id": "necrons:convergence-of-dominion",
    "pointsOptions": [
      {
        "models": 1,
        "points": 60
      },
      {
        "models": 2,
        "points": 120
      },
      {
        "models": 3,
        "points": 180
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Convergence Of Dominion",
      "chars": {
        "M": [
          "-"
        ],
        "T": [
          "9"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "7"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "0"
        ]
      },
      "weapons": [
        {
          "name": "Transdimensional abductor",
          "range": "18\"",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "-2",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Fortification",
        "Frame",
        "Vehicle",
        "Convergence Of Dominion"
      ],
      "abilities": [
        {
          "name": "Reanimation Nodes (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Ancient Cover",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Fortification",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Cryptothralls",
    "id": "necrons:cryptothralls",
    "pointsOptions": [
      {
        "models": 2,
        "points": 60
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Cryptothralls",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "3"
        ],
        "LD": [
          "8+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Scouring eye",
          "range": "6\"",
          "attacks": "2",
          "skill": "4+",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Scythed limbs",
          "range": "Melee",
          "attacks": "4",
          "skill": "4+",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Cryptothralls"
      ],
      "abilities": [
        {
          "name": "Bound Creation",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Systematic Vigour",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "C’tan Shard of the Deceiver",
    "id": "necrons:ctan-shard-of-the-deceiver",
    "pointsOptions": [
      {
        "models": 1,
        "points": 330
      }
    ],
    "attachment": {},
    "profile": {
      "name": "C’tan Shard of the Deceiver",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "11"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "16"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "4"
        ]
      },
      "weapons": [
        {
          "name": "Cosmic insanity",
          "range": "18\"",
          "attacks": "6",
          "skill": "2+",
          "strength": "6",
          "ap": "-2",
          "damage": "2",
          "abilities": "anti-character 4+, devastating wounds, precision"
        },
        {
          "name": "Golden fists",
          "range": "Melee",
          "attacks": "8",
          "skill": "2+",
          "strength": "10",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Monster",
        "Character",
        "Epic Hero",
        "Fly",
        "C’Tan Shard Of The Deceiver"
      ],
      "abilities": [
        {
          "name": "Grand Illusion",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Necrodermis",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "C’tan Shard of the Nightbringer",
    "id": "necrons:ctan-shard-of-the-nightbringer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 360
      }
    ],
    "attachment": {},
    "profile": {
      "name": "C’tan Shard of the Nightbringer",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "11"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "16"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "4"
        ]
      },
      "weapons": [
        {
          "name": "Gaze of death",
          "range": "18\"",
          "attacks": "D3",
          "skill": "2+",
          "strength": "12",
          "ap": "-3",
          "damage": "D6+3",
          "abilities": ""
        },
        {
          "name": "Scythe of the Nightbringer – strike",
          "range": "Melee",
          "attacks": "6",
          "skill": "2+",
          "strength": "14",
          "ap": "-4",
          "damage": "D6+2",
          "abilities": "devastating wounds"
        },
        {
          "name": "Scythe of the Nightbringer – sweep",
          "range": "Melee",
          "attacks": "14",
          "skill": "2+",
          "strength": "8",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Monster",
        "Character",
        "Epic Hero",
        "Fly",
        "C’Tan Shard Of The Nightbringer"
      ],
      "abilities": [
        {
          "name": "Drain Life",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Necrodermis",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "C’tan Shard of the Void Dragon",
    "id": "necrons:ctan-shard-of-the-void-dragon",
    "pointsOptions": [
      {
        "models": 1,
        "points": 345
      }
    ],
    "attachment": {},
    "profile": {
      "name": "C’tan Shard of the Void Dragon",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "11"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "16"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "4"
        ]
      },
      "weapons": [
        {
          "name": "Spear of the Void Dragon",
          "range": "12\"",
          "attacks": "D3",
          "skill": "2+",
          "strength": "8",
          "ap": "-3",
          "damage": "D6+2",
          "abilities": "anti-vehicle 2+"
        },
        {
          "name": "Voltaic storm",
          "range": "18\"",
          "attacks": "D6+3",
          "skill": "2+",
          "strength": "7",
          "ap": "-1",
          "damage": "2",
          "abilities": "blast, sustained hits 2"
        },
        {
          "name": "Spear of the Void Dragon – strike",
          "range": "Melee",
          "attacks": "5",
          "skill": "2+",
          "strength": "12",
          "ap": "-4",
          "damage": "D6+2",
          "abilities": "anti-vehicle 2+"
        },
        {
          "name": "Spear of the Void Dragon – sweep",
          "range": "Melee",
          "attacks": "10",
          "skill": "2+",
          "strength": "8",
          "ap": "-1",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Canoptek tail blades",
          "range": "Melee",
          "attacks": "6",
          "skill": "2+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "extra attacks"
        }
      ],
      "keywords": [
        "Monster",
        "Character",
        "Epic Hero",
        "Fly",
        "C’Tan Shard Of The Void Dragon"
      ],
      "abilities": [
        {
          "name": "Matter Absorption",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Necrodermis",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Deathmarks",
    "id": "necrons:deathmarks",
    "pointsOptions": [
      {
        "models": 5,
        "points": 60,
        "condition": "1st–2nd units"
      },
      {
        "models": 10,
        "points": 120,
        "condition": "1st–2nd units"
      },
      {
        "models": 5,
        "points": 70,
        "condition": "3rd+ units unit"
      },
      {
        "models": 10,
        "points": 130,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Deathmarks",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "1"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Synaptic disintegrator",
          "range": "36\"",
          "attacks": "1",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "2",
          "abilities": "heavy, precision"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "2",
          "skill": "3+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Deathmarks"
      ],
      "abilities": [
        {
          "name": "Hyperspace Hunters",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Doom Scythe",
    "id": "necrons:doom-scythe",
    "pointsOptions": [
      {
        "models": 1,
        "points": 200
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Doom Scythe",
      "chars": {
        "M": [
          "-"
        ],
        "T": [
          "9"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "12"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "-"
        ]
      },
      "weapons": [
        {
          "name": "Heavy death ray",
          "range": "36\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "16",
          "ap": "-4",
          "damage": "D6+1",
          "abilities": "sustained hits d3"
        },
        {
          "name": "Twin tesla destructor",
          "range": "36\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "8",
          "ap": "0",
          "damage": "2",
          "abilities": "sustained hits 2, twin-linked"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Aircraft",
        "Fly",
        "Doom Scythe"
      ],
      "abilities": [
        {
          "name": "Atavistic Instigation",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Doomsday Ark",
    "id": "necrons:doomsday-ark",
    "pointsOptions": [
      {
        "models": 1,
        "points": 200,
        "condition": "1st–2nd units"
      },
      {
        "models": 1,
        "points": 230,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Doomsday Ark",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "9"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "14"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "5"
        ]
      },
      "weapons": [
        {
          "name": "Doomsday cannon",
          "range": "72\"",
          "attacks": "D6+1",
          "skill": "3+",
          "strength": "18",
          "ap": "-4",
          "damage": "4",
          "abilities": "blast, heavy"
        },
        {
          "name": "Gauss flayer array",
          "range": "24\"",
          "attacks": "5",
          "skill": "3+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": "lethal hits, rapid fire 5"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Fly",
        "Frame",
        "Doomsday Ark"
      ],
      "abilities": [
        {
          "name": "Overwhelming Obliteration",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Flayed Ones",
    "id": "necrons:flayed-ones",
    "pointsOptions": [
      {
        "models": 5,
        "points": 55
      },
      {
        "models": 10,
        "points": 100
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Flayed Ones",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "1"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Flayer claws",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "4",
          "ap": "-1",
          "damage": "1",
          "abilities": "sustained hits 1, twin-linked"
        }
      ],
      "keywords": [
        "Infantry",
        "Flayed Ones"
      ],
      "abilities": [
        {
          "name": "Flesh Hunger",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Geomancer",
    "id": "necrons:geomancer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 65
      }
    ],
    "attachment": {
      "role": "support",
      "targets": [
        "canoptek-macrocytes",
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Geomancer",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Tremorglaive – reverberating beam",
          "range": "18\"",
          "attacks": "2",
          "skill": "4+",
          "strength": "8",
          "ap": "-2",
          "damage": "2",
          "abilities": "melta 2"
        },
        {
          "name": "Tremorglaive – shock wave pulse",
          "range": "18\"",
          "attacks": "D6+2",
          "skill": "-",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": "ignores cover, torrent"
        },
        {
          "name": "Tremorglaive",
          "range": "Melee",
          "attacks": "2",
          "skill": "4+",
          "strength": "8",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Cryptek",
        "Geomancer"
      ],
      "abilities": [
        {
          "name": "Tectonic Reverberations",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Obelisk Node Control",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Ghost Ark",
    "id": "necrons:ghost-ark",
    "pointsOptions": [
      {
        "models": 1,
        "points": 100
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Ghost Ark",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "9"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "14"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "3"
        ]
      },
      "weapons": [
        {
          "name": "Gauss flayer array",
          "range": "24\"",
          "attacks": "5",
          "skill": "3+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": "lethal hits, rapid fire 5"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Fly",
        "Frame",
        "Transport",
        "Dedicated Transport",
        "Ghost Ark"
      ],
      "abilities": [
        {
          "name": "Repair Barge",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Hexmark Destroyer",
    "id": "necrons:hexmark-destroyer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 65
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Hexmark Destroyer",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "5"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Enmitic disintegrator pistols",
          "range": "18\"",
          "attacks": "6",
          "skill": "2+",
          "strength": "6",
          "ap": "-2",
          "damage": "1",
          "abilities": "pistol, Ignores Cover"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Destroyer Cult",
        "Hexmark Destroyer"
      ],
      "abilities": [
        {
          "name": "Inescapable Death",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Multi-threat Eliminator",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Illuminor Szeras",
    "id": "necrons:illuminor-szeras",
    "pointsOptions": [
      {
        "models": 1,
        "points": 175
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Illuminor Szeras",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "8"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "9"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "3"
        ]
      },
      "weapons": [
        {
          "name": "Eldritch lance",
          "range": "36\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "9",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        },
        {
          "name": "Eldritch lance",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "9",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        },
        {
          "name": "Impaling legs",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "extra attacks"
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Epic Hero",
        "Cryptek",
        "Illuminor Szeras"
      ],
      "abilities": [
        {
          "name": "Illuminor",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Mechanical Augmentation (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Atomic Energy Manipulator",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Immortals",
    "id": "necrons:immortals",
    "pointsOptions": [
      {
        "models": 5,
        "points": 65
      },
      {
        "models": 10,
        "points": 120
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Immortals",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "1"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Gauss blaster",
          "range": "24\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": "lethal hits"
        },
        {
          "name": "Tesla carbine",
          "range": "24\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": "assault, sustained hits 2"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "2",
          "skill": "3+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Battleline",
        "Immortals"
      ],
      "abilities": [
        {
          "name": "Implacable Eradication",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Imotekh The Stormlord",
    "id": "necrons:imotekh-the-stormlord",
    "pointsOptions": [
      {
        "models": 1,
        "points": 100
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "immortals",
        "lychguard",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Imotekh The Stormlord",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Gauntlet of Fire",
          "range": "12\"",
          "attacks": "D6",
          "skill": "-",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": "ignores cover, torrent"
        },
        {
          "name": "Staff of the Destroyer",
          "range": "18\"",
          "attacks": "3",
          "skill": "2+",
          "strength": "6",
          "ap": "-3",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Staff of the Destroyer",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "6",
          "ap": "-3",
          "damage": "2",
          "abilities": "devastating wounds"
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Epic Hero",
        "Noble",
        "Imotekh The Stormlord"
      ],
      "abilities": [
        {
          "name": "Tactical Leader (Once per battle round, per army)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Lord of the Storm",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Lokhust Destroyers",
    "id": "necrons:lokhust-destroyers",
    "pointsOptions": [
      {
        "models": 1,
        "points": 40,
        "condition": "1st–2nd units"
      },
      {
        "models": 2,
        "points": 55,
        "condition": "1st–2nd units"
      },
      {
        "models": 3,
        "points": 80,
        "condition": "1st–2nd units"
      },
      {
        "models": 6,
        "points": 190,
        "condition": "1st–2nd units"
      },
      {
        "models": 1,
        "points": 70,
        "condition": "3rd+ units unit"
      },
      {
        "models": 2,
        "points": 85,
        "condition": "3rd+ units unit"
      },
      {
        "models": 3,
        "points": 110,
        "condition": "3rd+ units unit"
      },
      {
        "models": 6,
        "points": 220,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Lokhust Destroyers",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "6"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "3"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Gauss cannon",
          "range": "24\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "2",
          "abilities": "lethal hits"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "2",
          "skill": "3+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Mounted",
        "Fly",
        "Destroyer Cult",
        "Lokhust Destroyers"
      ],
      "abilities": [
        {
          "name": "Hard-wired for Destruction",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Lokhust Heavy Destroyers",
    "id": "necrons:lokhust-heavy-destroyers",
    "pointsOptions": [
      {
        "models": 1,
        "points": 50,
        "condition": "1st–2nd units"
      },
      {
        "models": 2,
        "points": 100,
        "condition": "1st–2nd units"
      },
      {
        "models": 3,
        "points": 165,
        "condition": "1st–2nd units"
      },
      {
        "models": 1,
        "points": 60,
        "condition": "3rd+ units unit"
      },
      {
        "models": 2,
        "points": 110,
        "condition": "3rd+ units unit"
      },
      {
        "models": 3,
        "points": 175,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Lokhust Heavy Destroyers",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "6"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Enmitic exterminator",
          "range": "36\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "heavy, rapid fire 6, sustained hits 1"
        },
        {
          "name": "Gauss destructor",
          "range": "48\"",
          "attacks": "1",
          "skill": "3+",
          "strength": "14",
          "ap": "-4",
          "damage": "6",
          "abilities": "heavy, lethal hits"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "2",
          "skill": "3+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Mounted",
        "Fly",
        "Destroyer Cult",
        "Lokhust Heavy Destroyers"
      ],
      "abilities": [
        {
          "name": "Optimised for Slaughter",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Lokhust Lord",
    "id": "necrons:lokhust-lord",
    "pointsOptions": [
      {
        "models": 1,
        "points": 80
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "lokhust-destroyers",
        "lokhust-heavy-destroyers"
      ]
    },
    "profile": {
      "name": "Lokhust Lord",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "6"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Staff of light",
          "range": "18\"",
          "attacks": "3",
          "skill": "2+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Lord’s blade",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "8",
          "ap": "-3",
          "damage": "2",
          "abilities": "devastating wounds"
        },
        {
          "name": "Staff of light",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Mounted",
        "Character",
        "Fly",
        "Destroyer Cult",
        "Lokhust Lord"
      ],
      "abilities": [
        {
          "name": "Destroyer Cult",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Driven by Hatred",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Nanoscarab Amulet",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Resurrection Orb (Once per battle, per unit)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Lychguard",
    "id": "necrons:lychguard",
    "pointsOptions": [
      {
        "models": 5,
        "points": 80
      },
      {
        "models": 10,
        "points": 160
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Lychguard",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "2"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Hyperphase sword",
          "range": "Melee",
          "attacks": "3",
          "skill": "3+",
          "strength": "6",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Warscythe",
          "range": "Melee",
          "attacks": "2",
          "skill": "3+",
          "strength": "8",
          "ap": "-3",
          "damage": "2",
          "abilities": "devastating wounds"
        }
      ],
      "keywords": [
        "Infantry",
        "Lychguard"
      ],
      "abilities": [
        {
          "name": "Guardian Protocols",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Dispersion Shield",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Monolith",
    "id": "necrons:monolith",
    "pointsOptions": [
      {
        "models": 1,
        "points": 420,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 440,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Monolith",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "13"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "22"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "8"
        ]
      },
      "weapons": [
        {
          "name": "Death ray",
          "range": "24\"",
          "attacks": "1",
          "skill": "3+",
          "strength": "12",
          "ap": "-4",
          "damage": "D6+1",
          "abilities": "sustained hits d3"
        },
        {
          "name": "Gauss flux arc",
          "range": "24\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "lethal hits, rapid fire 3"
        },
        {
          "name": "Particle whip",
          "range": "24\"",
          "attacks": "3D6",
          "skill": "3+",
          "strength": "8",
          "ap": "-1",
          "damage": "2",
          "abilities": "blast, devastating wounds"
        },
        {
          "name": "Portal of exile",
          "range": "Melee",
          "attacks": "6",
          "skill": "2+",
          "strength": "8",
          "ap": "-2",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Titanic",
        "Fly",
        "Frame",
        "Towering",
        "Monolith"
      ],
      "abilities": [
        {
          "name": "Eternity Gate",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Necron Warriors",
    "id": "necrons:necron-warriors",
    "pointsOptions": [
      {
        "models": 10,
        "points": 80
      },
      {
        "models": 20,
        "points": 180
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Necron Warriors",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "1"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Gauss flayer",
          "range": "24\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": "lethal hits, rapid fire 1"
        },
        {
          "name": "Gauss reaper",
          "range": "12\"",
          "attacks": "2",
          "skill": "4+",
          "strength": "4",
          "ap": "-1",
          "damage": "1",
          "abilities": "lethal hits"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Battleline",
        "Necron Warriors"
      ],
      "abilities": [
        {
          "name": "Their Number is Legion",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Nekrosor Ammentar",
    "id": "necrons:nekrosor-ammentar",
    "pointsOptions": [
      {
        "models": 1,
        "points": 195
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Nekrosor Ammentar",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "8"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "9"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "3"
        ]
      },
      "weapons": [
        {
          "name": "Enmitic disintegrators",
          "range": "18\"",
          "attacks": "4",
          "skill": "2+",
          "strength": "6",
          "ap": "-2",
          "damage": "1",
          "abilities": "ignores cover, pistol, sustained hits 2"
        },
        {
          "name": "Blade tail and whip coils",
          "range": "Melee",
          "attacks": "6",
          "skill": "2+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "extra attacks"
        },
        {
          "name": "Unmaker Gauntlet",
          "range": "Melee",
          "attacks": "6",
          "skill": "2+",
          "strength": "10",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Epic Hero",
        "Destroyer Cult",
        "Nekrosor Ammentar"
      ],
      "abilities": [
        {
          "name": "Protective Disciples",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Infectious Murder-madness (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Prophet of Destruction",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Nullstone Field Generator (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Night Scythe",
    "id": "necrons:night-scythe",
    "pointsOptions": [
      {
        "models": 1,
        "points": 125
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Night Scythe",
      "chars": {
        "M": [
          "14\""
        ],
        "T": [
          "9"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "12"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "0"
        ]
      },
      "weapons": [
        {
          "name": "Twin tesla destructor",
          "range": "36\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "8",
          "ap": "0",
          "damage": "2",
          "abilities": "sustained hits 2, twin-linked"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "3",
          "skill": "4+",
          "strength": "6",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Fly",
        "Transport",
        "Night Scythe"
      ],
      "abilities": [
        {
          "name": "Invasion Beams",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Quantum Invader",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Obelisk",
    "id": "necrons:obelisk",
    "pointsOptions": [
      {
        "models": 1,
        "points": 280,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 310,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Obelisk",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "13"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "24"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "8"
        ]
      },
      "weapons": [
        {
          "name": "Tesla sphere",
          "range": "24\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "7",
          "ap": "0",
          "damage": "1",
          "abilities": "anti-fly 4+, sustained hits 2"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "6",
          "skill": "4+",
          "strength": "8",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Titanic",
        "Fly",
        "Frame",
        "Towering",
        "Obelisk"
      ],
      "abilities": [
        {
          "name": "Gravitic Pulse",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Ophydian Destroyers",
    "id": "necrons:ophydian-destroyers",
    "pointsOptions": [
      {
        "models": 3,
        "points": 80,
        "condition": "1st–2nd units"
      },
      {
        "models": 6,
        "points": 150,
        "condition": "1st–2nd units"
      },
      {
        "models": 3,
        "points": 90,
        "condition": "3rd+ units unit"
      },
      {
        "models": 6,
        "points": 160,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Ophydian Destroyers",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "3"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Ophydian hyperphase weapons",
          "range": "Melee",
          "attacks": "5",
          "skill": "3+",
          "strength": "4",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Destroyer Cult",
        "Ophydian Destroyers"
      ],
      "abilities": [
        {
          "name": "Tunnelling Horrors",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Plasmacyte",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Orikan The Diviner",
    "id": "necrons:orikan-the-diviner",
    "pointsOptions": [
      {
        "models": 1,
        "points": 90
      }
    ],
    "attachment": {
      "role": "support",
      "targets": [
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Orikan The Diviner",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Staff of Tomorrow",
          "range": "Melee",
          "attacks": "2",
          "skill": "3+",
          "strength": "4",
          "ap": "-3",
          "damage": "D3",
          "abilities": "devastating wounds"
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Epic Hero",
        "Cryptek",
        "Chronomancer",
        "Orikan The Diviner"
      ],
      "abilities": [
        {
          "name": "Master Chronomancer",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "The Stars Are Right",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Overlord",
    "id": "necrons:overlord",
    "pointsOptions": [
      {
        "models": 1,
        "points": 90
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "immortals",
        "lychguard",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Overlord",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Staff of light",
          "range": "18\"",
          "attacks": "3",
          "skill": "2+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Tachyon arrow",
          "range": "72\"",
          "attacks": "1",
          "skill": "2+",
          "strength": "16",
          "ap": "-5",
          "damage": "D6+2",
          "abilities": "one shot"
        },
        {
          "name": "Overlord’s blade",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "8",
          "ap": "-3",
          "damage": "2",
          "abilities": "devastating wounds"
        },
        {
          "name": "Staff of light",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Voidscythe",
          "range": "Melee",
          "attacks": "3",
          "skill": "3+",
          "strength": "12",
          "ap": "-3",
          "damage": "3",
          "abilities": "devastating wounds"
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Noble",
        "Overlord"
      ],
      "abilities": [
        {
          "name": "One Shot",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Tactical Leader (Once per battle round, per army)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Implacable Resilience",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Resurrection Orb (Once per battle, per unit)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Overlord with translocation shroud",
    "id": "necrons:overlord-with-translocation-shroud",
    "pointsOptions": [
      {
        "models": 1,
        "points": 90
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "immortals",
        "lychguard",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Overlord with translocation shroud",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Overlord's blade",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "8",
          "ap": "-3",
          "damage": "2",
          "abilities": "devastating wounds"
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Noble",
        "Overlord",
        "Overlord With Translocation Shroud"
      ],
      "abilities": [
        {
          "name": "Tactical Leader (Once per battle round, per army)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Translocation Shroud",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Resurrection Orb (Once per battle, per unit)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Plasmancer",
    "id": "necrons:plasmancer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 60
      }
    ],
    "attachment": {
      "role": "support",
      "targets": [
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Plasmancer",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Plasmic lance",
          "range": "18\"",
          "attacks": "3",
          "skill": "4+",
          "strength": "7",
          "ap": "-3",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Plasmic lance",
          "range": "Melee",
          "attacks": "2",
          "skill": "4+",
          "strength": "7",
          "ap": "-3",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Cryptek",
        "Plasmancer"
      ],
      "abilities": [
        {
          "name": "Harbinger of Destruction",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Living Lightning",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Psychomancer",
    "id": "necrons:psychomancer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 65
      }
    ],
    "attachment": {
      "role": "support",
      "targets": [
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Psychomancer",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Abyssal lance",
          "range": "18\"",
          "attacks": "1",
          "skill": "4+",
          "strength": "6",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        },
        {
          "name": "Abyssal lance",
          "range": "Melee",
          "attacks": "1",
          "skill": "4+",
          "strength": "6",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Cryptek",
        "Psychomancer"
      ],
      "abilities": [
        {
          "name": "Nightmare Shroud (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Harbinger of Despair",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Royal Warden",
    "id": "necrons:royal-warden",
    "pointsOptions": [
      {
        "models": 1,
        "points": 50
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Royal Warden",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Relic gauss blaster",
          "range": "24\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "5",
          "ap": "-1",
          "damage": "2",
          "abilities": "lethal hits, rapid fire 2"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Royal Warden"
      ],
      "abilities": [
        {
          "name": "Adaptive Strategy",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Engrammatic Logic",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Seraptek Heavy Construct",
    "id": "necrons:seraptek-heavy-construct",
    "pointsOptions": [
      {
        "models": 1,
        "points": 540,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 570,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Seraptek Heavy Construct",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "12"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "24"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "10"
        ]
      },
      "weapons": [
        {
          "name": "Singularity generator",
          "range": "36\"",
          "attacks": "2D6",
          "skill": "3+",
          "strength": "10",
          "ap": "-3",
          "damage": "4",
          "abilities": "blast, devastating wounds"
        },
        {
          "name": "Synaptic obliterator",
          "range": "48\"",
          "attacks": "8",
          "skill": "3+",
          "strength": "5",
          "ap": "-1",
          "damage": "2",
          "abilities": "sustained hits 2"
        },
        {
          "name": "Transdimensional projector",
          "range": "48\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "24",
          "ap": "-4",
          "damage": "D6+4",
          "abilities": ""
        },
        {
          "name": "Titanic forelimbs – strike",
          "range": "Melee",
          "attacks": "6",
          "skill": "3+",
          "strength": "14",
          "ap": "-3",
          "damage": "5",
          "abilities": ""
        },
        {
          "name": "Titanic forelimbs – sweep",
          "range": "Melee",
          "attacks": "12",
          "skill": "3+",
          "strength": "8",
          "ap": "-1",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Frame",
        "Walker",
        "Titanic",
        "Towering",
        "Seraptek Heavy Construct"
      ],
      "abilities": [
        {
          "name": "Terrifying Monstrosity",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Skorpekh Destroyers",
    "id": "necrons:skorpekh-destroyers",
    "pointsOptions": [
      {
        "models": 3,
        "points": 85,
        "condition": "1st–2nd units"
      },
      {
        "models": 6,
        "points": 170,
        "condition": "1st–2nd units"
      },
      {
        "models": 3,
        "points": 95,
        "condition": "3rd+ units unit"
      },
      {
        "models": 6,
        "points": 180,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Skorpekh Destroyers",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "6"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "3"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Skorpekh hyperphase weapons",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "7",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Destroyer Cult",
        "Skorpekh Destroyers"
      ],
      "abilities": [
        {
          "name": "Whirling Onslaught",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Plasmacyte",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Skorpekh Lord",
    "id": "necrons:skorpekh-lord",
    "pointsOptions": [
      {
        "models": 1,
        "points": 95,
        "condition": "1st–2nd units"
      },
      {
        "models": 1,
        "points": 105,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "skorpekh-destroyers"
      ]
    },
    "profile": {
      "name": "Skorpekh Lord",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "7"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "7"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Enmitic annihilator",
          "range": "18\"",
          "attacks": "2",
          "skill": "2+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "rapid fire 2"
        },
        {
          "name": "Flensing claw",
          "range": "Melee",
          "attacks": "8",
          "skill": "2+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Hyperphase harvester",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "10",
          "ap": "-3",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Destroyer Cult",
        "Skorpekh Lord"
      ],
      "abilities": [
        {
          "name": "United In Destruction",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Crimson Harvest",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Technomancer",
    "id": "necrons:technomancer",
    "pointsOptions": [
      {
        "models": 1,
        "points": 80,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 90,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {
      "role": "support",
      "targets": [
        "canoptek-wraiths",
        "immortals",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Technomancer",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "4"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "4"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Staff of light",
          "range": "18\"",
          "attacks": "3",
          "skill": "4+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Staff of light",
          "range": "Melee",
          "attacks": "2",
          "skill": "4+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Cryptek",
        "Fly",
        "Technomancer"
      ],
      "abilities": [
        {
          "name": "Rites of Reanimation",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Technomancer",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Tesseract Vault",
    "id": "necrons:tesseract-vault",
    "pointsOptions": [
      {
        "models": 1,
        "points": 465,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 505,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Tesseract Vault",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "12"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "24"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "8"
        ]
      },
      "weapons": [
        {
          "name": "Tesla spheres",
          "range": "24\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "7",
          "ap": "0",
          "damage": "1",
          "abilities": "sustained hits 2"
        },
        {
          "name": "Antimatter Meteor",
          "range": "24\"",
          "attacks": "D6+3",
          "skill": "3+",
          "strength": "10",
          "ap": "-3",
          "damage": "3",
          "abilities": "blast, devastating wounds, indirect fire, c'tan power"
        },
        {
          "name": "Cosmic Fire",
          "range": "18\"",
          "attacks": "3D6",
          "skill": "-",
          "strength": "6",
          "ap": "-2",
          "damage": "1",
          "abilities": "ignores cover, devastating wounds, torrent, c'tan power"
        },
        {
          "name": "Time’s Arrow",
          "range": "24\"",
          "attacks": "1",
          "skill": "2+",
          "strength": "3",
          "ap": "-2",
          "damage": "6",
          "abilities": "anti-character 4+, devastating wounds, precision, c'tan power"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "6",
          "skill": "4+",
          "strength": "8",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Titanic",
        "Fly",
        "Frame",
        "Towering",
        "Tesseract Vault"
      ],
      "abilities": [
        {
          "name": "Powers of the C’tan",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "The Silent King",
    "id": "necrons:the-silent-king",
    "pointsOptions": [
      {
        "models": 3,
        "points": 420
      }
    ],
    "attachment": {},
    "profile": {
      "name": "The Silent King",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "10"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "16"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "6"
        ],
        "8\"": [
          "8\""
        ],
        "10": [
          "10"
        ],
        "2+": [
          "2+"
        ],
        "5": [
          "5"
        ],
        "6+": [
          "6+"
        ],
        "1": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Annihilator beam",
          "range": "24\"",
          "attacks": "1",
          "skill": "2+",
          "strength": "14",
          "ap": "-4",
          "damage": "6",
          "abilities": ""
        },
        {
          "name": "Sceptre of Eternal Glory",
          "range": "24\"",
          "attacks": "2",
          "skill": "2+",
          "strength": "10",
          "ap": "-3",
          "damage": "3",
          "abilities": "devastating wounds"
        },
        {
          "name": "Staff of Stars",
          "range": "24\"",
          "attacks": "12",
          "skill": "2+",
          "strength": "6",
          "ap": "-1",
          "damage": "1",
          "abilities": "indirect fire"
        },
        {
          "name": "Armoured bulk",
          "range": "Melee",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        },
        {
          "name": "Weapons of the Final Triarch",
          "range": "Melee",
          "attacks": "12",
          "skill": "2+",
          "strength": "8",
          "ap": "-3",
          "damage": "2",
          "abilities": "lethal hits"
        }
      ],
      "keywords": [
        "Vehicle",
        "Epic Hero",
        "Triarchszarekh Model: Character",
        "The Silent King"
      ],
      "abilities": [
        {
          "name": "Phaeron of the Stars (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Phaeron of the Blades (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Relentless March (Aura)",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Triarch Abilities",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "The Silent King",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "1 Szarekh – EPIC HERO2 Triarchal MenhirsSzarekh is equipped with",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Tomb Blades",
    "id": "necrons:tomb-blades",
    "pointsOptions": [
      {
        "models": 3,
        "points": 70,
        "condition": "1st–2nd units"
      },
      {
        "models": 6,
        "points": 140,
        "condition": "1st–2nd units"
      },
      {
        "models": 3,
        "points": 80,
        "condition": "3rd+ units unit"
      },
      {
        "models": 6,
        "points": 150,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Tomb Blades",
      "chars": {
        "M": [
          "12\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "4+"
        ],
        "W": [
          "2"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "2"
        ]
      },
      "weapons": [
        {
          "name": "Particle beamer",
          "range": "18\"",
          "attacks": "D6",
          "skill": "3+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": "blast, devastating wounds"
        },
        {
          "name": "Twin gauss blaster",
          "range": "24\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": "lethal hits, twin-linked"
        },
        {
          "name": "Twin tesla carbine",
          "range": "24\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": "assault, sustained hits 2, twin-linked"
        },
        {
          "name": "Close combat weapon",
          "range": "Melee",
          "attacks": "1",
          "skill": "4+",
          "strength": "4",
          "ap": "0",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Mounted",
        "Fly",
        "Tomb Blades"
      ],
      "abilities": [
        {
          "name": "Evasion Engrams",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Nebuloscope",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Shadowloom",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Shieldvanes",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Transcendent C’tan",
    "id": "necrons:transcendent-ctan",
    "pointsOptions": [
      {
        "models": 1,
        "points": 340,
        "condition": "1st unit unit"
      },
      {
        "models": 1,
        "points": 360,
        "condition": "2nd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Transcendent C’tan",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "11"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "16"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "4"
        ]
      },
      "weapons": [
        {
          "name": "Seismic assault",
          "range": "12\"",
          "attacks": "6",
          "skill": "2+",
          "strength": "8",
          "ap": "-2",
          "damage": "2",
          "abilities": "assault, sustained hits 1"
        },
        {
          "name": "Crackling tendrils",
          "range": "Melee",
          "attacks": "8",
          "skill": "2+",
          "strength": "10",
          "ap": "-3",
          "damage": "D6",
          "abilities": "sustained hits 1"
        }
      ],
      "keywords": [
        "Monster",
        "Character",
        "Fly",
        "Transcendent C’Tan"
      ],
      "abilities": [
        {
          "name": "Transdimensional Displacement",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Necrodermis",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Trazyn The Infinite",
    "id": "necrons:trazyn-the-infinite",
    "pointsOptions": [
      {
        "models": 1,
        "points": 60
      }
    ],
    "attachment": {
      "role": "leader",
      "targets": [
        "immortals",
        "lychguard",
        "necron-warriors"
      ]
    },
    "profile": {
      "name": "Trazyn The Infinite",
      "chars": {
        "M": [
          "5\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "2+"
        ],
        "W": [
          "6"
        ],
        "LD": [
          "6+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Empathic Obliterator",
          "range": "Melee",
          "attacks": "4",
          "skill": "2+",
          "strength": "7",
          "ap": "0",
          "damage": "D3",
          "abilities": "sustained hits d3"
        }
      ],
      "keywords": [
        "Infantry",
        "Character",
        "Epic Hero",
        "Noble",
        "Trazyn The Infinite"
      ],
      "abilities": [
        {
          "name": "Ancient Collector",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        },
        {
          "name": "Surrogate Hosts",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Triarch Praetorians",
    "id": "necrons:triarch-praetorians",
    "pointsOptions": [
      {
        "models": 5,
        "points": 80
      },
      {
        "models": 10,
        "points": 160
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Triarch Praetorians",
      "chars": {
        "M": [
          "10\""
        ],
        "T": [
          "5"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "2"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "1"
        ]
      },
      "weapons": [
        {
          "name": "Particle caster",
          "range": "12\"",
          "attacks": "3",
          "skill": "3+",
          "strength": "5",
          "ap": "0",
          "damage": "1",
          "abilities": "devastating wounds, pistol"
        },
        {
          "name": "Rod of covenant",
          "range": "12\"",
          "attacks": "1",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Rod of covenant",
          "range": "Melee",
          "attacks": "3",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "2",
          "abilities": ""
        },
        {
          "name": "Voidblade",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "5",
          "ap": "-2",
          "damage": "1",
          "abilities": ""
        }
      ],
      "keywords": [
        "Infantry",
        "Fly",
        "Triarch",
        "Praetorians"
      ],
      "abilities": [
        {
          "name": "Relentless Combatants",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  },
  {
    "name": "Triarch Stalker",
    "id": "necrons:triarch-stalker",
    "pointsOptions": [
      {
        "models": 1,
        "points": 110,
        "condition": "1st–2nd units"
      },
      {
        "models": 1,
        "points": 120,
        "condition": "3rd+ units unit"
      }
    ],
    "attachment": {},
    "profile": {
      "name": "Triarch Stalker",
      "chars": {
        "M": [
          "8\""
        ],
        "T": [
          "8"
        ],
        "SV": [
          "3+"
        ],
        "W": [
          "12"
        ],
        "LD": [
          "7+"
        ],
        "OC": [
          "4"
        ]
      },
      "weapons": [
        {
          "name": "Heat ray – dispersed",
          "range": "12\"",
          "attacks": "2D6",
          "skill": "-",
          "strength": "5",
          "ap": "-1",
          "damage": "1",
          "abilities": "ignores cover, torrent"
        },
        {
          "name": "Heat ray – focused",
          "range": "18\"",
          "attacks": "2",
          "skill": "3+",
          "strength": "9",
          "ap": "-4",
          "damage": "D6",
          "abilities": "melta 4"
        },
        {
          "name": "Particle shredder",
          "range": "18\"",
          "attacks": "D6+6",
          "skill": "2+",
          "strength": "7",
          "ap": "0",
          "damage": "1",
          "abilities": "blast, devastating wounds"
        },
        {
          "name": "Heavy gauss cannon array",
          "range": "24\"",
          "attacks": "6",
          "skill": "3+",
          "strength": "8",
          "ap": "-2",
          "damage": "2",
          "abilities": "lethal hits"
        },
        {
          "name": "Stalker’s forelimbs",
          "range": "Melee",
          "attacks": "4",
          "skill": "3+",
          "strength": "7",
          "ap": "-1",
          "damage": "3",
          "abilities": ""
        }
      ],
      "keywords": [
        "Vehicle",
        "Walker",
        "Triarch",
        "Frame",
        "Stalker"
      ],
      "abilities": [
        {
          "name": "Targeting Relay",
          "description": "Consult the current Necrons datasheet for this ability. Automatic resolution is not implemented."
        }
      ]
    },
    "mixedCharacteristics": false
  }
];
