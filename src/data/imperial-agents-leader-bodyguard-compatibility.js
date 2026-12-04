const REVIEWED_AT = '2026-12-04';
const SOURCE = 'https://wahapedia.ru/wh40k11ed/factions/imperial-agents/datasheets.html';

function review() {
  return Object.freeze({
    status: 'source-reviewed',
    officialRulesCrossCheck: 'pending',
    reviewedAt: REVIEWED_AT,
    rulesVersion: 'Warhammer 40,000 11th edition Imperial Agents Leader lists',
    sources: Object.freeze([SOURCE, 'https://www.40k.app/factions/imperial-agents'])
  });
}
function leader(allowedBodyguardDatasheetIds, { support = false } = {}) {
  return Object.freeze({
    leader: Object.freeze({
      isLeader: true,
      support,
      allowedBodyguardDatasheetIds: Object.freeze(allowedBodyguardDatasheetIds),
      compatibilityReview: review()
    })
  });
}
function bodyguard(maxAttachedLeaders = 1) {
  return Object.freeze({
    bodyguard: Object.freeze({
      canReceiveLeader: true,
      maxAttachedLeaders,
      compatibilityReview: review()
    })
  });
}

const id = slug => 'imperial-agents:' + slug;
const aquila = id('aquila-kill-team');
const deathwatch = id('deathwatch-kill-team');
const breachers = id('imperial-navy-breachers');
const vigilant = id('vigilant-squad');
const exaction = id('exaction-squad');
const agents = id('inquisitorial-agents');
const sanctifiers = id('sanctifiers');
const sisters = id('sisters-of-battle-squad');
const subductor = id('subductor-squad');
const greyKnights = id('grey-knights-terminator-squad');
const voidsmen = id('voidsmen-at-arms');
const battleline = [aquila, deathwatch, breachers, vigilant];
const priestSquads = [exaction, breachers, agents, sanctifiers, sisters, subductor, vigilant];

const leaders = {
  [id('inquisitor')]: leader([...new Set([...battleline, exaction, greyKnights, agents, sanctifiers, sisters, subductor])]),
  [id('inquisitor-coteaz')]: leader([...new Set([...battleline, breachers, agents, subductor, exaction, greyKnights, vigilant])]),
  [id('inquisitor-draxus')]: leader([...new Set([vigilant, exaction, ...battleline, agents, subductor, breachers, aquila, sanctifiers])]),
  [id('inquisitor-greyfax')]: leader([...new Set([sisters, subductor, ...battleline, sanctifiers, vigilant, exaction, breachers, agents])]),
  [id('watch-captain-artemis')]: leader([aquila, deathwatch]),
  [id('watch-master')]: leader([aquila, deathwatch]),
  [id('navigator')]: leader([breachers, voidsmen]),
  [id('rogue-trader-entourage')]: leader([breachers, voidsmen]),
  [id('ministorum-priest')]: leader(priestSquads, { support: true })
};

const bodyguards = {
  [aquila]: bodyguard(1),
  [deathwatch]: bodyguard(1),
  [greyKnights]: bodyguard(1),
  [voidsmen]: bodyguard(1),
  [breachers]: bodyguard(2),
  [vigilant]: bodyguard(2),
  [exaction]: bodyguard(2),
  [agents]: bodyguard(2),
  [sanctifiers]: bodyguard(2),
  [sisters]: bodyguard(2),
  [subductor]: bodyguard(2)
};

export function getImperialAgentsAttachmentMetadata(datasheetId) {
  return Object.freeze({ ...(leaders[datasheetId] ?? {}), ...(bodyguards[datasheetId] ?? {}) });
}
