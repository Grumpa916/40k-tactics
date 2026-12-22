# BSData dependency and provenance audit — 2026-12-01

Scope: issue #645; repository source at main e5be995e9b27a5c4d1d3614f74e1b346587b0bd6. Read-only review of current tracked code, build/test workflows, source metadata and upstream documentation. No production rules data, army lists or battle snapshots changed.

## Dependency findings

- `package.json` declares no npm dependencies. `scripts/build.mjs` copies checked-in HTML, source modules and icons to dist; it does not fetch or generate rules data. CI runs npm run verify; Pages runs npm run build. Neither requires the BSData/OpenHammer service.
- The checked-in `src/data/space-marines-datasheet-data.js` explicitly credits the OpenHammer API projection of BSData/wh40k-11e. This is a **provenance dependency**, not a live service dependency. No direct BSData or OpenHammer request was found in the inspected runtime/build paths or repository searches. Upstream downtime should not block existing locally available combat data; this is not a guarantee of full offline app hosting or cloud synchronization.
- OpenHammer documents periodic sync from both edition repositories. A future import must specify edition and pin the precise upstream commit/export date. No immutable upstream revision was found in the current Space Marine projection metadata.
- The official MFM listing checked December 1 still shows October 14, 2026; GW's update announcement schedules the next quarterly balance update for the week beginning December 7. Listing verification does not certify individual fields.

## Current source groups

| Group | Checked-in reference and overlays | Verification boundary |
|---|---|---|
| Adeptus Custodes | adeptus-custodes-army-catalog.js, adeptus-custodes-datasheet-details.js, faction/wargear/attachment/base-size modules; Custobuilder October reference, earlier GW faction pack/preview, MFM | revision 2026-10-23.1; partial official comparisons; current Codex fields not all independently certified |
| Space Marines | space-marines-datasheet-data.js (OpenHammer/BSData); Warhammer App export names/points; supplemental, reviewed combat, codex characteristics, wargear, attachment, enhancement, detachment, October errata and MFM modules | revision 2026-11-11.2; overlays and independent comparisons take precedence where explicitly reviewed; do not treat raw community projection as authoritative |
| Deathwatch Terminator ally | deathwatch-terminator-catalog.js and related rules; user-supplied Warmind current card, earlier official June pack | reviewed Nov 25; direct October Codex comparison pending |
| Tyranids | army-unit-catalog.js, tyranid-datasheet-details.js and wargear/attachment/field certification/detachment modules; 40k.app, earlier GW field checks, independent price reconciliation and Tactical40k secondary source | revision 2026-11-11.1; October faction pack content and official numeric MFM comparison incomplete |
| Missions and terrain | official-rules-source-index.js, mission catalogs and Event Companion geometry | distinguish official publication listing, prior user-reviewed geometry and user-transcribed or community-derived cards |

Detailed per-field source status remains in the existing faction audits and rules-data-revisions.js; this is a source-family inventory, not fresh field-by-field certification.

## Combat audit evidence

Main verification run [46761900932](https://github.com/Grumpa916/40k-tactics/actions/runs/46761900932) scanned 270 catalog records and 671 weapon profiles. Raw flags: Custodes 0/36, Space Marines 91/177, Tyranids 3/57. Classifications: 89 Legends/proxy reference-only entries, 3 intentionally weaponless entries (Drop Pod, Mucolid Spores, Spore Mines), 2 model-specific allocation entries (Wardens of Ultramar, Hyperadapted Raveners). Zero repairRequired entries. Structural validation is not source certification; saved imported snapshots may still differ and require review.

## Failure modes and safeguards

| Failure mode | Impact / safeguard |
|---|---|
| Upstream API or repository inaccessible | Existing checked-in rules modules remain usable; suspend refresh rather than inventing values. |
| Edition, API schema, or upstream ID changes | Import into a staging snapshot; validate schema, edition, stable datasheet/weapon IDs and loadout compatibility. Reject unknown mappings. |
| Official FAQ, MFM, codex update | Compare changed fields with official documents; preserve reviewed overlays, rules source URLs, dates and revision identifiers. |
| Historical imported army/battle | Keep original snapshot and stable unit IDs; report discrepancies; require explicit review before any data replacement. Never update a running battle automatically. |
| Incomplete or nonuniform profiles | Fail closed for advice, show precise missing field; manual tabletop damage still recordable. Do not average mixed model statlines or fill reference-only Legends entries from guesswork. |

## Attribution and rights

OpenHammer's README identifies its MIT code license and credits BSData; it separately acknowledges Games Workshop ownership of Warhammer content. The BSData/wh40k-11e repository direct fetch was unavailable (404 during this review); the separate wh40k-11e-mfm repository advertises MIT, which is not proof of the license for the former dataset. The inspected project tree had no top-level LICENSE/NOTICE; repository metadata reports no declared license. Do not infer that code licensing grants permission to redistribute proprietary rules or art. Before a broader public data redistribution, review applicable licenses and GW rights, retain attribution and obtain appropriate permissions/advice as necessary. No legal conclusion is made.

## Recommended update workflow

Follow docs/army-data-update-procedure.md. Add an immutable source manifest per refresh (upstream commit/export date, edition, retrieval date, official publication/version, record IDs/field origins, override precedence, reviewer and checksum); store a diff of affected units rather than replacing the catalog wholesale. Gate new imports on structural audit, loadout/attachment regression tests, numerical combat equivalence, verified source evidence and explicit review. Archive prior snapshot revisions for historical saves. Run full CI and verify Pages before targeted device validation. No new external service, dependencies, or automatic refresh introduced by this audit.

Sources checked:
- https://github.com/EshanPrakash/openhammer-api
- https://github.com/BSData/wh40k-11e (direct page unavailable; upstream attribution confirmed by OpenHammer)
- https://github.com/BSData/wh40k-11e-mfm/blob/main/LICENSE
- https://www.warhammer-community.com/en-gb/downloads/warhammer-40000/
- https://www.warhammer-community.com/en-gb/articles/cumo9vbg/the-warhammer-40000-updates-update/

## December 21 follow-up to issue 645

Reviewed main 320be9e. The December 9 official faction price overlay supersedes the November price status above. See [December review](december-rules-review.md) for comparison scope. It does not replace weapon or ability provenance.

| Family | Local source and precedence | Refresh or outage risk |
|---|---|---|
| Marines | 70 named records in space-marines-datasheet-data.js credit the OpenHammer BSData projection. Reviewed supplemental profiles, codex characteristics, enhancements, attachment and wargear modules override individual fields. | No upstream SHA in the projection. Check renamed weapons, alternative modes, quantities and lost upgrades against saved rosters. |
| Deathwatch | Terminator catalog and loadout rules are separate. The price overlay also supplies nine additional Deathwatch names without combat data. | Confirm individual equipment and eligibility. Never copy generic Terminator profiles onto other units. |
| Custodes and Tyranids | Existing curated sources above, December price overlay and selected rule corrections. No direct BSData import found for either. | Revalidate conditional abilities and enhancements separately from costs. |
| Missions and terrain | User-checked secondary card catalog plus local Event Companion geometry. | Update independently of the faction snapshot. Preserve historical positions. |

Repeated a case-insensitive BSData/OpenHammer source scan across src and scripts. Only the projection and reviewed Marine combat module mention either. The only runtime fetch match was the Supabase client. Build uses local files. No new live dependency, automatic refresh or production data change. Upstream availability and redistribution permissions remain unverified. Retain attribution and require a provenance and license review before importing a fresh snapshot.

Reproduce with npm run audit:combat and node --test tests/data/catalog-provenance.test.js. 280 records and 671 weapons. 89 reference exceptions, 3 intentionally weaponless units and 2 manual allocation units. Ten missing datasheets are price-only entries (Damned Legionnaires, Corvus Blackstar, Deathwatch Veterans, Decimus, Fortis, Indomitor, Spectrus and Talonstrike Kill Teams, Watch Captain Artemis and Watch Master). Keep these findings visible. Deathwatch Terminator Squad has separate combat data.

Before refresh, pin the upstream revision, record field-level attribution, compare official rules and run the tests with the network unavailable. Reject missing named gear or unexpected structural gaps. Test a prior saved army and an in-progress battle through reload, compare the original selection and forecast, then separately verify a newly built army. Restore the prior bundled snapshot if validation fails. Do not recost existing battles.
