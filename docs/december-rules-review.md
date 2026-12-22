# December 21 review of issue 863

Reviewed against the December 9 portal prints (Core Rules 1.7, Update Log 1.7 and the four faction points files). Keep older battle records intact.

| Check | Evidence and disposition |
|---|---|
| Catalog unit prices | Compared the model counts and listed point sequences of 29 Custodes, 88 Marines, 10 Deathwatch and 52 Tyranid rows in mfm-points-december-v17.js. 172 matched a text extraction directly. Checked Aquilon Gauntlets, Orion, Vigilators, Ballistus, Infernus, Hive Guard and Winged Hive Tyrant separately for wrapped headings, repeated rows and page breaks. No mismatches found. This check covers the represented rows only. |
| Copy tiers, upgrades, attachment | Run tests/state/december-v17-faction-points.test.js. Sample checks only. Verify each remaining paid loadout against its faction sheet before claiming full coverage. |
| Determined Acquisition | Update Log p1. One acquisition award for one or more qualifying objectives. Check tests/rules/tactical-determined-acquisition-strategy.test.js and tests/data/primary-mission-catalog.test.js. |
| Shooting | Update Log p2, sections 17.03 and 24.18. shooting-engagement-rules.js checks Blast and combat-profile.js preserves cover against Ignores Cover for Stealth targets. |
| Emergency Disembark | Core 18.05 resolves conflicting proximity wording in the update log. Corrected the emergency panel. Verify the physical placement first, including fallback engagement, then record casualties. Combat Disembark is separate. |
| Consolidation | Update Log pp1–2, 12.08. fight-maneuvers.js records the declaration. Verify continuing engagement and immediate sequencing of remaining enemies at the table. Never infer individual base contacts from a unit marker. |

Remaining source review includes split units, terrain and movement exceptions (09.07.02, 13.09, 17.01), all detachment and paid equipment combinations, Tyranid conditional windows, CP exceptions and Event Companion placement geometry. Keep issue 863 open. On iPad check a destroyed transport with passengers, an engaged fallback placement and a fully lost passenger unit. Confirm no additional CP or VP change.
