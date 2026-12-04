# Assigned Agents: staged Sisters of Battle import (4 December 2026)
Scope: Custodes roster allies only; do not create a full Sororitas faction or grant Custodes faction abilities to Agents. This change stages four profiles and category accounting; it does not register them in the production catalog or claim live-play readiness.

Sources: [current faction rule](https://www.wahapedia.ru/wh40k11ed/factions/imperial-agents/), per-datasheet links in the catalog; [official faction pack publication](https://www.warhammer-community.com/en-gb/articles/8nrrdlgr/new40k-download-new-imperial-faction-packs-today/); [official MFM](https://mfm.warhammer-community.com/en/imperial-agents) direct current rows inaccessible during review. Independent prices are provisional until direct official verification. No Legends in initial scope.

## Integration gates
1. Register candidates for Custodes roster selection/import without changing their faction identity; normalize Warmind aliases and retain allied IDs through persistence.
2. Implement exclusive weapon slots, quantities, simulacrum, plasma modes, multi-melta surcharge and Priest support; verify hull/footprint sizes.
3. Apply category limits at the builder AND battle-assignment boundary; review all-model Imperium requirement and unresolved Warlord rules. Keep ordinary duplicate/Epic Hero restrictions.
4. Extend transport eligibility to faction keywords and capacity. Immolator splitting occurs at formations, preserving total points and requisitioned count, both five-model groups and equipment allocation; require one group embarked. Rhino excludes Terminator and Assassin models. Dedicated transports require passengers.
5. Audit Custodes faction/stratagem/Ka'tah and tactical advisor eligibility, sticky objective timing, Cherub free reroll, cover removal, Firing Deck, once-per-battle effects and damage forecasts. Keep complex effects manual until verified.
6. Run CI and iPad regression; only then expose units. No main/deployment changes in this stage.

## Expansion candidates (not imported)
Character: Callidus, Culexus, Eversor, Vindicare; Inquisitor, Coteaz, Draxus, Greyfax, Kroyle, Rogue Trader Entourage; verify other current characters and special restrictions.
Retinue: Imperial Navy Breachers, Vigilant, Exaction, Subductor, Inquisitorial Agents, Sanctifiers, Voidsmen-at-arms, Aquila Kill Team, Deathwatch Kill Team, Corvus Blackstar. Requisitioned: Grey Knights Terminator Squad (competes with Sisters). Dedicated transport: Inquisitorial Chimera. Confirm current datasheet identities, allied points and special exceptions (including Inquisitorial Agents linked to Inquisitors) before adding each. Deathwatch Legends profiles are excluded by default. Prioritize Assassins and inexpensive objective units before mixed-model Kill Teams.

## Batch A — draft roster integration
- Native faction inventory stays unchanged. Custodes roster-scoped lookup adds four Agents; other factions and standalone faction picker remain unchanged. Catalog entries are labelled roster preview.
- Independent 11e allied prices reconfirmed: Battle Sisters 110, Immolator 105 (115 for fourth+), Rhino 65 (75 for fourth+), Priest 40; twin multi-melta +15. Direct official MFM still unavailable: https://mfm.warhammer-community.com/en/imperial-agents. Source URLs on entries point to independently transcribed current datasheets.
- Import supports exact names and explicit aliases for compact and official-app text. Imported costs preserved; mismatches reported; no real Warmind allied export supplied yet. Battle-size header or exact standard points limit determines category caps; custom/unset size is review-required. Non-Imperium known keywords reject Assigned Agents, unknown keywords require review.
- Army Builder rejects additions exceeding assigned category caps; roster validator and text-import commit gate enforce same. Draft-stage gate in shared loadout readiness blocks all allied battle assignment until B–D complete. JSON imports retain normal draft-review path.
- Other army general copy-limit logic is unchanged. Actual Warlord restrictions, complete structured wargear, transport capacity/split and official source certification remain gates for later batches.
