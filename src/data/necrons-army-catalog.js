import { NECRONS_REFERENCE_DATA } from './necrons-reference-data.js';

export const NECRONS_POINTS_SOURCE = 'https://40k-rules.warhammer-community.com/en/necrons';
export const NECRONS_PACK_SOURCE = 'https://assets.warhammer-community.com/eng_09-12_warhammer_40000_faction_pack_necrons-pkiznjz5rf-w2rh5jkc5r.pdf';
const profileSource = 'https://wahapedia.ru/wh40k11ed/factions/necrons/datasheets.html';
const statNames = { M:'Move', T:'Toughness', SV:'Save', W:'Wounds', LD:'Leadership', OC:'Objective Control' };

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
  const characteristics=Object.fromEntries(Object.entries(profile.chars)
    .filter(([key])=>statNames[key]).map(([key,values])=>[statNames[key],new Set(values).size===1?values[0]:null]));
  const first=record.pointsOptions[0];
  return Object.freeze({
    id:record.id,name:record.name,faction:'Necrons',
    defaultModelCount:first.models,defaultPoints:first.points,pointsOptions:record.pointsOptions,
    sourceName:'Necrons 11e datasheet reference',sourceUrl:profileSource,
    pointsSourceName:'Games Workshop MFM v1.7, 9 December 2026',pointsSourceUrl:NECRONS_POINTS_SOURCE,
    officialPointsCrossCheck:'verified-december-v1.7-base-and-listed-paid-equipment',officialRulesCrossCheck:'pending',
    verificationStatus:'reference-profiles-loadout-review-pending',
    datasheet:{ characteristics, keywords:profile.keywords,
      weapons:profile.weapons.map(w=>({...w,...Object.fromEntries(['attacks','strength','ap','damage'].map(k=>[k,/^-?\d+$/.test(w[k])?Number(w[k]):w[k]]))})),
      abilities:profile.abilities,
      mixedCharacteristics:record.mixedCharacteristics,
      referenceOnly:true, ...attachmentMetadata(record) }
  });
}));
