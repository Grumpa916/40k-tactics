// Display labels only: unit IDs, names and gameplay state remain unchanged.
const SHORT_NAMES = {
  'norn emissary': 'Norn Em',
  'norn assimilator': 'Norn As',
  'winged hive tyrant': 'Wing Tyr',
  'winged tyranid prime': 'Wing Prime',
  'tyranid warriors with ranged bio-weapons': 'War R',
  'tyranid warriors with melee bio-weapons': 'War M',
  'screamer-killer': 'Scream K',
  'hive tyrant': 'Hive Tyrant',
  'tyrannofex': 'Tfex',
  'hormagaunts': 'Horm',
  'termagants': 'Term',
  'carnifexes': 'Carns',
  'trajann valoris': 'Trajann',
  'blade champion': 'B. Champ',
  'shield-captain': 'S. Capt',
  'sentinel guard sodality': 'Sent',
  'custodian guard': 'Cust G',
  'custodian guard sodality': 'Cust G',
  'custodian wardens': 'Wardens',
  'aquilon terminators with solarite power talons': 'Aquil T',
  'aquilon terminators with solarite power gauntlets': 'Aquil G',
  'prosecutor squad': 'Pros',
};

// Longer phrases first so a variant is not swallowed by a shorter token.
const DESIGNATOR_TOKENS = [
  ['venatari with verutum lances', 'VnL'],
  ['venatari with kinetic destroyers', 'VnD'],
  ['venatari with lances', 'VnL'],
  ['venerable contemptor', 'VCD'],
  ['contemptor galatus', 'CGD'],
  ['contemptor achillus', 'CAD'],
  ['galatus', 'CGD'],
  ['achillus', 'CAD'],
  ['telemon', 'TEL'],
  ['ballistus', 'BAD'],
  ['brutalis', 'BRD'],
  ['redemptor', 'RED']
];

// Tags are the upgrade names already stored by the Custodes roster, not new rules.
const UPGRADE_TAGS = [
  ['memento moritoi', 'Memento Moritoi', 'MM'],
  ['augury uplink', 'Augury Uplink', 'AU']
];

function normalizeLabel(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function unitNickname(unit, state = null) {
  const rosterUnit=state?.armyRosters?.[unit?.ownerId]?.units?.find(item=>item.id===unit?.metadata?.rosterUnitId);
  return String(unit?.metadata?.nickname ?? unit?.nickname ?? rosterUnit?.nickname ?? '').trim().replace(/\s+/g,' ').slice(0,40);
}

export function preferredMapUnitDesignator(unit, state = null, limit = 8) {
  const nickname=unitNickname(unit,state);
  if(nickname) return Array.from(nickname).slice(0,limit).join('').trimEnd();
  const datasheetId = unit?.metadata?.datasheetId ?? unit?.datasheetId;
  const sources = [
    normalizeLabel(String(datasheetId ?? '').split(':').at(-1)),
    normalizeLabel(unit?.name)
  ].filter(Boolean);
  for (const [token, designator] of DESIGNATOR_TOKENS) {
    if (sources.some(source => source === token || source.includes(token))) return designator;
  }
  return null;
}

export function mapUnitUpgradeNames(unit, state = null) {
  const rosterUnits = state?.armyRosters?.[unit?.ownerId]?.units;
  const rosterUnit = rosterUnits?.find(item => item?.id === unit?.metadata?.rosterUnitId);
  const source = rosterUnit?.unitUpgrades ?? unit?.unitUpgrades ?? [];
  const names = source.map(item => typeof item === 'string' ? item : item?.name ?? item?.id).filter(Boolean);
  const known = [];
  for (const name of names) {
    const key = normalizeLabel(name);
    const match = UPGRADE_TAGS.find(([token]) => key === token);
    if (match && !known.includes(match[1])) known.push(match[1]);
  }
  return known;
}

export function mapUnitUpgradeTag(unit, state = null) {
  return mapUnitUpgradeNames(unit, state).map(name => UPGRADE_TAGS.find(([, label]) => label === name)[2]).join('/');
}

export function shortMapUnitName(unit, state = null) {
  const preferred = preferredMapUnitDesignator(unit, state, 12);
  const upgrade = state ? mapUnitUpgradeTag(unit, state) : '';
  if (preferred) return unitNickname(unit,state) ? nicknameMarker(unit,state,12) : upgrade ? preferred + '/' + upgrade : preferred;
  const name = String(unit?.name || unit?.id || 'Unit').trim().replace(/\s+/g, ' ');
  const known = SHORT_NAMES[name.toLowerCase()];
  if (known) return known;
  if (name.length <= 15) return name;
  // Generic roster words use map space without helping identify the unit.
  const words = name.split(' ').filter(word => !/^(?:a|an|in|of|the|with|squad|armour|armor)$/i.test(word));
  if (words.length === 1) return words[0].length <= 15 ? words[0] : words[0].slice(0, 14) + '…';
  const first = words[0] ?? name;
  const second = words[1] ?? '';
  if (!second) return first.slice(0, 15);
  if (first.length >= 14) return first.slice(0, 14) + '…';
  const available = 15 - first.length - 1;
  return first + ' ' + (second.length <= available ? second : second.slice(0, available - 1) + '.');
}

function compactSymbol(label) {
  const text = String(label ?? '').trim();
  const match = text.match(/^(.*?)(?:\s+(\d+))?$/);
  const base = (match?.[1] ?? text).replace(/[^A-Za-z0-9\s]/g, ' ').trim();
  const suffix = match?.[2] ?? '';
  const words = base.split(/\s+/).filter(Boolean);
  let symbol = '';
  if (words.length <= 1) symbol = (words[0] ?? 'U').slice(0, 3).toUpperCase();
  else symbol = words.slice(0, 3).map((word) => word[0]).join('').toUpperCase();
  if (suffix) symbol = (symbol.length > 2 ? symbol.slice(0, 2) : symbol) + suffix;
  return symbol || 'U';
}


// Use one roster-based suffix across surfaces. Reserve natural symbols first,
// so duplicate numbering cannot shadow another unit's existing label.
function nicknameMarker(unit,state,limit,suffix=''){
  const upgrade=state?mapUnitUpgradeTag(unit,state):'';
  const tail=(upgrade?'/'+upgrade:'')+suffix;
  return Array.from(unitNickname(unit,state)).slice(0,Math.max(0,limit-tail.length)).join('').trimEnd()+tail;
}
function identityAssignments(units,state){
  const groups=new Map(), assigned=new Map(), occupied=new Set();
  const owned=(unit,label)=>JSON.stringify([unit.ownerId??null,label.toLowerCase()]);
  const baseFor=unit=>unitNickname(unit,state)?nicknameMarker(unit,state,8):
    preferredMapUnitDesignator(unit,state)?shortMapUnitName(unit,state):compactSymbol(shortMapUnitName(unit,state));
  for(const unit of units){
    if(!unit?.id)continue;
    const base=baseFor(unit),key=owned(unit,base);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({unit,base});
    occupied.add(key);
  }
  for(const group of groups.values()){
    let next=1;
    for(const {unit,base} of group){
      const nickname=unitNickname(unit,state);
      const short=shortMapUnitName(unit,state);
      let ordinal='',live=base;
      if(group.length>1){
        do {
          ordinal=String(next++);
          live=nickname?nicknameMarker(unit,state,8,ordinal):
            preferredMapUnitDesignator(unit,state)?short+ordinal:compactSymbol(short+' '+ordinal);
        }while(occupied.has(owned(unit,live)));
        occupied.add(owned(unit,live));
      }
      const deployment=nickname?nicknameMarker(unit,state,12,ordinal?' '+ordinal:''):short+(ordinal?' '+ordinal:'');
      assigned.set(unit.id,{deployment,live,ordinal});
    }
  }
  return assigned;
}
export function mapUnitLabels(units=[],state=null){
  return new Map([...identityAssignments(units,state)].map(([id,label])=>[id,label.deployment]));
}
export function liveMapUnitLabels(units=[],state=null){
  return new Map([...identityAssignments(units,state)].map(([id,label])=>[id,label.live]));
}
export function unitDisplayLabels(units=[],state=null){
  const assignments=identityAssignments(units,state), labels=new Map();
  for(const unit of units){
    if(!unit?.id)continue;
    const name=String(unit.name||unit.id||'Unit').trim().replace(/\s+/g,' ');
    const nickname=unitNickname(unit,state);
    const upgrades=state?mapUnitUpgradeNames(unit,state):[];
    const ordinal=assignments.get(unit.id)?.ordinal;
    const identity=nickname?nickname+' · '+name:name;
    labels.set(unit.id,identity+(upgrades.length?' · '+upgrades.join(', '):'')+(ordinal?' '+ordinal:''));
  }
  return labels;
}
export function unitDisplayName(state,unitOrId){
  const id=typeof unitOrId==='object'?unitOrId?.id:unitOrId;
  const unit=typeof unitOrId==='object'?unitOrId:state?.units?.find(u=>u?.id===id);
  return unitDisplayLabels(state?.units??[],state).get(id)??unit?.name??id??'Unknown unit';
}
