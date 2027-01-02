import { NECRONS_REFERENCE_DATA } from './necrons-reference-data.js';

export const NECRONS_POINTS_SOURCE = 'https://40k-rules.warhammer-community.com/en/necrons';
export const NECRONS_PACK_SOURCE = 'https://assets.warhammer-community.com/eng_09-12_warhammer_40000_faction_pack_necrons-pkiznjz5rf-w2rh5jkc5r.pdf';
const profileSource = 'https://wahapedia.ru/wh40k11ed/factions/necrons/datasheets.html';
const statNames = { M:'Move', T:'Toughness', SV:'Save', W:'Wounds', LD:'Leadership', OC:'Objective Control' };
// Games Workshop's Necrons faction pack, 9 December 2026, C'tan datasheets.
export const NECRON_CTAN_DEFENSES = Object.freeze(Object.fromEntries([
  'ctan-shard-of-the-deceiver','ctan-shard-of-the-nightbringer',
  'ctan-shard-of-the-void-dragon','transcendent-ctan'
].map(id=>['necrons:'+id,Object.freeze({
  'Invulnerable Save':'4+', 'Feel No Pain':'5+', damageReduction:1
})])));
const automatedAbilitySummaries = {
  'necrons:tesseract-vault': { 'Powers of the C’tan':'When selected to shoot in your Shooting phase, choose up to two different C’tan powers using the Shooting controls. At 1–8 wounds, choose only one. Choices lock after the first recorded attack and expire at the end of the phase.' },
  'necrons:ctan-shard-of-the-deceiver': { 'Grand Illusion':'After both armies deploy, redeploy up to three Necron units, including into Strategic Reserves above the normal limit. Record the selected units in deployment.' },
  'necrons:necron-warriors': { 'Their Number is Legion':'You may re-roll the D3 when this unit activates Reanimation Protocols. Record the final result in Command.' },
  'necrons:canoptek-reanimator': { 'Nanoscarab Reanimation Beam (Aura)':'Friendly Necrons within 3″ heal an additional D3 when their Reanimation Protocols activate. Confirm range and record the separate roll.' },
  'necrons:canoptek-spyders': { 'Canoptek Swarm':'In your Command phase, return one destroyed Scarab Swarm model per surviving Spyder model to one friendly Scarab Swarm within 6″. Confirm range and placement in Command.' },
  'necrons:imotekh-the-stormlord': { 'Lord of the Storm':'Once per battle at the end of your Command phase, roll a D6 for each enemy unit within 12″. Record each result and actual mortal wounds in Command.' },
  'necrons:geomancer': { 'Tectonic Reverberations':'In your Movement phase, select one visible enemy unit within 18″. Pin it until the start of your next Movement phase: −2″ Move and −2 to Charge rolls. Record in Movement.',
    'Obelisk Node Control':'While this model is within range of an objective marker you control, enemy units arriving from Reserves cannot be set up within 12″ of this model. Check the arrival confirmation in Movement.' },
  'necrons:transcendent-ctan': { 'Transdimensional Displacement':'When this unit Advances in your Movement phase, the move has no maximum distance and can pass through all models. It must finish more than 8″ horizontally from every enemy unit. Select the special Advance before dragging on the Movement map.' },
  'necrons:monolith': { 'Eternity Gate':'After battle round 1, in your Movement phase, an unmoved Necrons Infantry unit on the battlefield or in Strategic Reserves can ingress wholly within 6″ of this Monolith, unengaged. It cannot charge this turn. Choose the unit and tap its destination in Movement.' },
  'necrons:ophydian-destroyers': { 'Tunnelling Horrors':'At the end of your opponent’s turn, an unengaged Ophydian Destroyers unit can enter Strategic Reserves. It must make an Ingress move in your next Movement phase, even in your first turn. Record at End of turn, then place from the Movement reserve tray.' },
  'necrons:canoptek-macrocytes': { 'Nanoscarab Projector':'An equipped projector can add one reanimated wound to a friendly Necron unit within 3″ once per battle round. Confirm range in Command or the Orb controls.' },
  'necrons:catacomb-command-barge': { 'Resurrection Orb (Once per battle, per unit)':'At the end of any phase, one friendly Necron Infantry or Mounted unit within 6″ can heal D6 through Reanimation Protocols. Use the Orb controls in Rules.' },
  'necrons:overlord': { 'Resurrection Orb (Once per battle, per unit)':'If equipped, this unit can heal D6 through Reanimation Protocols at the end of any phase. Use the Orb controls in Rules.' },
  'necrons:overlord-with-translocation-shroud': { 'Resurrection Orb (Once per battle, per unit)':'This unit can heal D6 through Reanimation Protocols at the end of any phase. Use the Orb controls in Rules.' },
  'necrons:lokhust-lord': { 'Resurrection Orb (Once per battle, per unit)':'If equipped, this unit can heal D6 through Reanimation Protocols at the end of any phase. Use the Orb controls in Rules.' }
};

function attachmentMetadata(record) {
  const review = { status:'source-reviewed', officialRulesCrossCheck:'current-mfm-attachment-list',
    sources:[NECRONS_POINTS_SOURCE] };
  const role = record.attachment?.role;
  const targets = record.attachment?.targets ?? [];
  const canReceiveLeader = NECRONS_REFERENCE_DATA.some(r => r.attachment?.targets?.includes(record.id.split(':')[1]));
  const supportTarget = NECRONS_REFERENCE_DATA.some(r => r.attachment?.role === 'support' && r.attachment.targets.includes(record.id.split(':')[1]));
  return {
    ...(role ? { leader:{ isLeader:true, support:role==='support',
      allowedBodyguardDatasheetIds:targets.map(id=>'necrons:'+id), compatibilityReview:review } } : {}),
    ...(canReceiveLeader ? { bodyguard:{ canReceiveLeader:true, maxAttachedLeaders:supportTarget?2:1, compatibilityReview:review } } : {})
  };
}

export const NECRONS_ARMY_CATALOG = Object.freeze(NECRONS_REFERENCE_DATA.map(record => {
  const profile=record.profile;
  const characteristics={...Object.fromEntries(Object.entries(profile.chars)
    .filter(([key])=>statNames[key]).map(([key,values])=>[statNames[key],new Set(values).size===1?values[0]:null])),
    ...(NECRON_CTAN_DEFENSES[record.id]??{})};
  const first=record.pointsOptions[0];
  return Object.freeze({
    id:record.id,name:record.name,faction:'Necrons',
    defaultModelCount:first.models,defaultPoints:first.points,pointsOptions:record.pointsOptions,
    sourceName:'Necrons 11e datasheet reference',sourceUrl:profileSource,
    pointsSourceName:'Games Workshop MFM v1.7, 9 December 2026',pointsSourceUrl:NECRONS_POINTS_SOURCE,
    ...(NECRON_CTAN_DEFENSES[record.id]?{ctanProfileReview:{
      reviewedAt:'2026-12-31',officialSource:NECRONS_PACK_SOURCE,
      secondarySource:'https://www.40k.app/factions/necrons/units/'+record.id.split(':')[1],
      scope:'weapon profiles and core defenses'
    }}:{}),
    officialPointsCrossCheck:'verified-december-v1.7-base-and-listed-paid-equipment',officialRulesCrossCheck:'pending',
    verificationStatus:'reference-profiles-loadout-review-pending',
    datasheet:{ characteristics, keywords:profile.keywords,
      weapons:profile.weapons.map(w=>({...w,...Object.fromEntries(['attacks','strength','ap','damage'].map(k=>[k,/^-?\d+$/.test(w[k])?Number(w[k]):w[k]]))})),
      abilities:profile.abilities.map(ability=>({...ability,description:automatedAbilitySummaries[record.id]?.[ability.name]??ability.description})),
      mixedCharacteristics:record.mixedCharacteristics,
      referenceOnly:true, ...attachmentMetadata(record) }
  });
}));
