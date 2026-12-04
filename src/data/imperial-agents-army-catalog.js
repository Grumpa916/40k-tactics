import { getImperialAgentsDatasheetDetails } from './imperial-agents-datasheet-details.js';
import { getImperialAgentsAttachmentMetadata } from './imperial-agents-leader-bodyguard-compatibility.js';
import { getRulesDataRevisionForFaction } from './rules-data-revisions.js';

const RULES_REVISION = getRulesDataRevisionForFaction('Imperial Agents');

const units = Object.freeze([
  ['Callidus Assassin', 'callidus-assassin'],
  ['Culexus Assassin', 'culexus-assassin'],
  ['Eversor Assassin', 'eversor-assassin'],
  ['Inquisitor Coteaz', 'inquisitor-coteaz'],
  ['Inquisitor Draxus', 'inquisitor-draxus', ['Lord Inquisitor Kyria Draxus', 'Kyria Draxus']],
  ['Inquisitor Greyfax', 'inquisitor-greyfax'],
  ['Inquisitor Kroyle', 'inquisitor-kroyle'],
  ['Vindicare Assassin', 'vindicare-assassin'],
  ['Watch Captain Artemis', 'watch-captain-artemis'],
  ['Inquisitor', 'inquisitor'],
  ['Ministorum Priest', 'ministorum-priest'],
  ['Navigator', 'navigator'],
  ['Rogue Trader Entourage', 'rogue-trader-entourage'],
  ['Watch Master', 'watch-master'],
  ['Aquila Kill Team', 'aquila-kill-team'],
  ['Deathwatch Kill Team', 'deathwatch-kill-team'],
  ['Imperial Navy Breachers', 'imperial-navy-breachers'],
  ['Vigilant Squad', 'vigilant-squad'],
  ['Imperial Rhino', 'imperial-rhino'],
  ['Inquisitorial Chimera', 'inquisitorial-chimera'],
  ['Sisters of Battle Immolator', 'sisters-of-battle-immolator'],
  ['Corvus Blackstar', 'corvus-blackstar'],
  ['Exaction Squad', 'exaction-squad'],
  ['Grey Knights Terminator Squad', 'grey-knights-terminator-squad'],
  ['Inquisitorial Agents', 'inquisitorial-agents'],
  ['Sanctifiers', 'sanctifiers'],
  ['Sisters of Battle Squad', 'sisters-of-battle-squad'],
  ['Subductor Squad', 'subductor-squad'],
  ['Voidsmen-at-Arms', 'voidsmen-at-arms', ['Voidsmen-at-arms', 'Voidsmen at Arms']]
]);

const legends = Object.freeze([
  ['Daemonhost', 'daemonhost', 40],
  ['Damned Legionnaires', 'damned-legionnaires', 90],
  ['Deathwatch Terminator Squad', 'deathwatch-terminator-squad', 210],
  ['Fortis Kill Team', 'fortis-kill-team', 100],
  ['Indomitor Kill Team', 'indomitor-kill-team', 120],
  ['Inquisitor Eisenhorn', 'inquisitor-eisenhorn', 65],
  ['Inquisitor in Terminator Armour', 'inquisitor-in-terminator-armour', 70],
  ['Inquisitor Karamazov', 'inquisitor-karamazov', 140],
  ['Inquisitor Ostromandeus', 'inquisitor-ostromandeus', 65],
  ['Janus Draik', 'janus-draik', 40],
  ['Jokaero Weaponsmith', 'jokaero-weaponsmith', 30],
  ['Kill Team Cassius', 'kill-team-cassius', 220],
  ['Neyam Shai Murad', 'neyam-shai-murad', 40],
  ['Proteus Kill Team', 'proteus-kill-team', 160],
  ['Spectrus Kill Team', 'spectrus-kill-team', 90],
  ['UR-025', 'ur-025', 55],
  ['Veteran Bike Squad', 'veteran-bike-squad', 70],
  ['Inquisitorial Henchmen', 'inquisitorial-henchmen', 40]
]);

const reviewed = units.map(([name, slug, importAliases]) => {
  const datasheetId = 'imperial-agents:' + slug;
  const details = getImperialAgentsDatasheetDetails(datasheetId);
  if (!details) throw new Error('Missing Imperial Agents datasheet details for ' + datasheetId);
  const attachmentMetadata = getImperialAgentsAttachmentMetadata(datasheetId);
  const { defaultModelCount, defaultPoints, pointsOptions, dataSource, ...datasheetProfile } = details;
  return Object.freeze({
    id: datasheetId,
    name,
    faction: 'Imperial Agents',
    ...(details.characteristics ? {} : {}),
    defaultModelCount,
    defaultPoints,
    pointsOptions,
    ...(importAliases ? { importAliases: Object.freeze(importAliases) } : {}),
    sourceName: dataSource.sourceName,
    sourceUrl: dataSource.sourceUrl,
    reviewedAt: dataSource.reviewedAt,
    pointsSourceName: RULES_REVISION?.points
      ? RULES_REVISION.points.name + ' (' + RULES_REVISION.points.revisionLabel + ')'
      : dataSource.pointsSourceName,
    pointsSourceUrl: RULES_REVISION?.points?.sourceUrl ?? dataSource.pointsSourceUrl,
    rulesDataRevisionId: RULES_REVISION?.revisionId ?? null,
    officialRulesCrossCheck: dataSource.officialRulesCrossCheck,
    verificationStatus: dataSource.status,
    datasheet: Object.freeze({ ...datasheetProfile, ...(attachmentMetadata ?? {}) })
  });
});

const legendsEntries = legends.map(([name, slug, points]) => Object.freeze({
  id: 'imperial-agents:' + slug,
  name,
  faction: 'Imperial Agents',
  legends: true,
  defaultModelCount: 1,
  defaultPoints: points,
  pointsOptions: Object.freeze([Object.freeze({ models: 1, points, condition: 'Legends reference price; datasheet review pending' })]),
  sourceName: '11th-edition Imperial Agents Legends name index (Tactical 40k / Wahapedia, 26 Nov 2026)',
  sourceUrl: 'https://tactical40k.com/codex/imperial-agents',
  reviewedAt: '2026-12-04',
  pointsSourceName: 'Legends reference price from the 26 Nov 2026 Imperial Agents index; official MFM row not directly retrieved',
  pointsSourceUrl: 'https://www.warhammer-community.com/en-gb/downloads/warhammer-40000/',
  rulesDataRevisionId: RULES_REVISION?.revisionId ?? null,
  officialRulesCrossCheck: 'pending',
  verificationStatus: 'legends-name-only-unverified'
}));

export const IMPERIAL_AGENTS_ARMY_CATALOG = Object.freeze([...reviewed, ...legendsEntries]);
