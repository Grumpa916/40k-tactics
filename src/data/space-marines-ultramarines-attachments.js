/**
 * Limited 11e Space Marine attachment eligibility checked against GW 2026
 * Faction Pack and the current Ultramarines datasheet reference.
 *
 * Distinguishes Cato's conditional Support status, Kaius and Wardens' Support roles,
 * and the reviewed Gravis Captain/Apothecary Biologis attachment pair.
 * Other leaders remain unverified: no blanket Captain wildcard.
 */
const review=Object.freeze({
 status:'source-reviewed', reviewedAt:'2026-11-03',
 rulesVersion:'11th, October 2026 datasheet cross-check (current GW Codex direct comparison pending)',
 sources:Object.freeze([
   'https://assets.warhammer-community.com/eng_08-06_warhammer40000_faction_pack_space-marines-nd2ezs5yzn-wxe2nf2ckk.pdf',
   'https://www.wahapedia.ru/wh40k11ed/factions/space-marines/datasheets.html'
 ])
});
const id=name=>'space-marines:'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
const calgarBodyguards=[
 'Aggressor Squad','Assault Intercessor Squad','Bladeguard Veteran Squad',
 'Company Heroes','Eradicator Squad with Heavy Bolters','Eradicator Squad with Melta Rifles',
 'Heavy Intercessor Squad','Infernus Squad','Intercessor Squad',
 'Sternguard Veteran Squad','Terminator Assault Squad','Terminator Squad','Vanguard Veteran Squad',
 'Victrix Honour Guard'
];
const gravisBodyguards=[
 'Aggressor Squad','Eradicator Squad with Heavy Bolters',
 'Eradicator Squad with Melta Rifles','Heavy Intercessor Squad','Indomitor Kill Team'
];
const wardenBodyguards=[
 'Assault Intercessor Squad','Bladeguard Veteran Squad','Intercessor Squad',
 'Sternguard Veteran Squad','Vanguard Veteran Squad with Jump Packs'
];
const leader=(allowed,support=false,conditionalSupportIds=[])=>Object.freeze({isLeader:true,support,
 ...(conditionalSupportIds.length ? {conditionalSupportIds:Object.freeze(conditionalSupportIds.map(id))} : {}),
 allowedBodyguardDatasheetIds:Object.freeze(allowed.map(id)),
 compatibilityReview:review});
const bodyguard=maxAttachedLeaders=>Object.freeze({
 canReceiveLeader:true,maxAttachedLeaders,compatibilityReview:review
});
const record={
 'Marneus Calgar':Object.freeze({leader:leader(calgarBodyguards)}),
 'Captain in Gravis Armour':Object.freeze({leader:leader(gravisBodyguards)}),
 'Apothecary Biologis':Object.freeze({leader:leader(gravisBodyguards,true)}),
 'Cato Sicarius':Object.freeze({leader:leader(['Victrix Honour Guard'],false,['Marneus Calgar'])}),
 'Kaius Konorius':Object.freeze({leader:leader([
   'Assault Intercessor Squad','Bladeguard Veteran Squad','Sternguard Veteran Squad',
   'Victrix Honour Guard','Vanguard Veteran Squad'
 ],true)}),
 'Wardens of Ultramar':Object.freeze({leader:leader(wardenBodyguards,true)}),
 'Victrix Honour Guard':Object.freeze({bodyguard:bodyguard(2)})
};
for(const name of new Set([...calgarBodyguards,...gravisBodyguards,...wardenBodyguards])){
 if(name==='Victrix Honour Guard')continue;
 record[name]=Object.freeze({bodyguard:bodyguard(wardenBodyguards.includes(name)||gravisBodyguards.includes(name)||name==='Vanguard Veteran Squad'?2:1)});
}
export const SPACE_MARINES_ULTRAMARINES_ATTACHMENTS=Object.freeze(record);
const metadataById=new Map(Object.entries(record).map(([name,meta])=>[id(name),meta]));
export function getReviewedUltramarinesAttachmentMetadata(datasheetId){
 return metadataById.get(datasheetId)??null;
}
export function addReviewedUltramarinesAttachmentMetadata(name,datasheet){
 const meta=record[name];
 if(!datasheet||!meta)return datasheet;
 return Object.freeze({...datasheet,...meta});
}
