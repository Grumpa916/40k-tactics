# Tyranid priority data and forecast audit — 2026-12-03

## Evidence

- [Warmind Tyranids points](https://warmind.online/factions/tyranids), labeled updated November 19, 2026: compared all 57 default-size/base entries (including 5 Legends) with the existing November 8 benchmark; no base-price discrepancy. This is a repeat comparison of a newer snapshot of the same secondary provider, not independent official verification.
- Current 11e v1.3 secondary datasheets: [Exocrine](https://www.wahapedia.ru/wh40k11ed/factions/tyranids/Exocrine), [Tyrannofex](https://www.wahapedia.ru/wh40k11ed/factions/tyranids/Tyrannofex), [Norn Emissary](https://www.wahapedia.ru/wh40k11ed/factions/tyranids/Norn-Emissary), [Norn Assimilator](https://www.wahapedia.ru/wh40k11ed/factions/tyranids/Norn-Assimilator), [Harridan](https://www.wahapedia.ru/wh40k11ed/factions/tyranids/Harridan), [Hierophant](https://www.wahapedia.ru/wh40k11ed/factions/tyranids/Hierophant). Reviewed selected statlines, weapon anchors, damaged-model Hit penalty thresholds, and copy-order pricing; Tyrannofex gun premiums corroborate existing costs. No changes to catalog prices or statlines.
- [Official October faction pack](https://assets.warhammer-community.com/eng_14-10_wh40k_faction_pack_tyranids-an12izciwp-np2hnkcsje.pdf) and [live MFM](https://mfm.warhammer-community.com/en/tyranids) could not be retrieved. Indexed MFM is stale v1.0. Current primary-source certification remains incomplete.

## Engine correction

The existing saved-roster combat profile did not populate the structured wound brackets consumed by both probability engines. For six reviewed single-model Tyranid entries only, use a matching saved datasheet Damaged ability to supply the -1 Hit roll modifier at the correct remaining-wounds threshold. Explicit structured brackets take precedence. Do not infer missing rules or apply the penalty to a mixed-model formation using aggregate wounds.

| Unit | Damaged threshold | Base / later-copy base points |
|---|---:|---|
| Exocrine | 5 | 135 / 145 (third+) |
| Tyrannofex | 5 | 170 / 180 (third+), gun premiums separate |
| Norn Emissary | 5 | 250 / 270 (second+) |
| Norn Assimilator | 5 | 250 / 270 (second+) |
| Harridan | 10 | 610 / 660 (second+) |
| Hierophant | 10 | 810 / 910 (second+) |

Regression coverage: compare exact reviewed tiers and statlines; weapon anchors; both forecast means and Hit probability above and below threshold; restoration via wound correction and reload; Torrent unchanged; unknown or multi-model data not inferred; explicit bracket priority.

Scope is Hit modifiers, not Hierophant's separate damaged OC reduction, all other damaged datasheets, or new conditional enhancement/stratagem implementations. No saved roster schema, prices, profile values, UI or revision ID changed. Remaining work: current official source access, remaining field-level checks, detachment/upgrade timing and attachment comparison, Hyperadapted Raveners model-specific casualties and alternate weapon-mode accounting. No complete Tyranid certification claimed.
