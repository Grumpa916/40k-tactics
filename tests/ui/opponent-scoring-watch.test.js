import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderOpponentScoringWatch } from '../../src/ui/opponent-scoring-watch.js';
import { SECONDARY_MISSION_CATALOG } from '../../src/data/secondary-mission-catalog.js';

function battle(cards, { round = 2, phase = 'movement', activePlayer = 'you' } = {}) {
  const definitions = new Map(SECONDARY_MISSION_CATALOG.map(definition => [definition.id, definition]));
  return {
    phase, activePlayer, turn: round * 2,
    battle: { round },
    players: [{ id: 'you', name: 'You' }, { id: 'jared', name: 'Jared' }],
    units: [{ id: 'inceptors', ownerId: 'jared', name: 'Inceptor Squad', status: 'deployed' }],
    scoring: { secondaryMissionModeByPlayer: { jared: 'tactical' },
      secondaryMissions: cards.map((card, i) => ({
        playerId: 'jared', instanceId: String(i), status: card.status ?? 'active',
        definitionId: 'secondary-' + card.slug,
        definition: definitions.get('secondary-' + card.slug),
        cardState: card.cardState ?? {}
      }))
    }
  };
}

test('own Movement shows known opponent cards due at the end of this turn before unit controls', () => {
  const state = battle([
    { slug: 'beacon', cardState: { beaconUnitId: 'inceptors' } },
    { slug: 'display-of-might' },
    { slug: 'defend-stronghold' },
    { slug: 'secure-no-mans-land' },
    { slug: 'cleanse' },
    { slug: 'a-tempting-target', status: 'scored' }
  ]);
  const copy = structuredClone(state);
  const html = renderOpponentScoringWatch(state, { playerId: 'you' });
  assert.deepEqual(state, copy);
  assert.match(html, /Jared scoring watch · 3 due when your turn ends · Beacon · Display of Might · Defend Stronghold/);
  assert.doesNotMatch(html, /data-view-key="opponent-scoring-watch"\s+open/);
  const immediate = html.split('On their turn, if the card stays active')[0];
  assert.match(immediate, /Beacon.*Inceptor Squad/s);
  assert.match(immediate, /Display of Might.*A tie denies their end-of-your-turn 5 VP/s);
  assert.match(immediate, /Defend Stronghold.*extra 2 VP/s);
  assert.doesNotMatch(immediate, /Secure No Man’s Land|Cleanse|A Tempting Target/);
  assert.match(html, /Secure No Man&#039;s Land.*They need at least two/s);
  assert.match(html, /Cleanse.*different units in Shooting/s);
  assert.match(html, /New cards drawn on their next turn are unknown/);
  const source = readFileSync(new URL('../../src/ui/movement-screen.js', import.meta.url), 'utf8');
  assert.ok(source.indexOf('${selectedCard}${scoringWatch}${editor}') > 0);
});

test('opponent turn and non-Movement phases do not show the watch', () => {
  const cards = [{ slug: 'beacon' }];
  assert.equal(renderOpponentScoringWatch(battle(cards, { activePlayer: 'jared' }), { playerId: 'you' }), '');
  assert.equal(renderOpponentScoringWatch(battle(cards, { phase: 'shooting' }), { playerId: 'you' }), '');
});

test('a card without a recorded Beacon choice prompts confirmation and a missing hand does not imply safety', () => {
  const html = renderOpponentScoringWatch(battle([{ slug: 'beacon' }]), { playerId: 'you' });
  assert.match(html, /Which unit did the opponent designate as Beacon/);
  const empty = renderOpponentScoringWatch(battle([]), { playerId: 'you' });
  assert.match(empty, /No active cards recorded.*Check their physical hand/);
  assert.doesNotMatch(empty, /\sopen>/);
});

test('round-gated card and fixed per-destruction value are not treated as immediate five-point awards', () => {
  const first = renderOpponentScoringWatch(battle([{ slug: 'defend-stronghold' }], { round: 1 }), { playerId: 'you' });
  assert.match(first, /0 due when your turn ends/);
  assert.match(first, /Scoring starts in Round 2/);
  const state = battle([{ slug: 'bring-it-down' }]);
  state.scoring.secondaryMissionModeByPlayer.jared = 'fixed';
  const fixed = renderOpponentScoringWatch(state, { playerId: 'you' });
  assert.match(fixed, /4 VP per qualifying destruction/);
  assert.doesNotMatch(fixed, /up to 4 VP/);
});
