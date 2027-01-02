# Necron weapon selection fixes

The January 1, 2027 audit compared all 143 profiles in the 52-unit Necron catalog with the current datasheet reference. The stored stats matched. Runtime checks found the following three selection gaps, addressed by this change.

| Unit | Corrected behavior |
| --- | --- |
| Tesseract Vault | After choosing Shoot, tap up to two C’tan power buttons. At 1–8 wounds the limit is one. Taps save immediately. Choices can change before the first recorded attack, then lock for the phase. Only chosen powers appear as weapons. |
| Geomancer | Tremorglaive reverberating beam and shock wave pulse use the same physical-weapon allocation. Recording one mode blocks the other for that phase. |
| Triarch Stalker | Heat ray dispersed and focused profiles use the same physical-weapon allocation. Recording one mode blocks the other for that phase. |

The Vault keeps its four Tesla spheres and melee weapon. Zero powers is allowed. Choices persist through save/reload and expire outside the owning player’s current Shooting phase. Ordinary weapons can be recorded without selecting powers, which commits an empty selection when the first attack is recorded. Combined-damage recording also locks the selection. Old exports listing every power as permanent equipment cannot bypass the phase choice. Legacy linked weapon IDs use the Vault’s saved datasheet and current grant.

Same-mode split damage recording remains available. The alternate-mode rules retain source-unit, turn, phase and round boundaries and do not combine independent weapons.

Official weapon references include the [December Necrons faction pack](https://assets.warhammer-community.com/eng_09-12_warhammer_40000_faction_pack_necrons-pkiznjz5rf-w2rh5jkc5r.pdf), Geomancer p17. The Vault power choice and Stalker modes were cross-checked against the [current Vault reference](https://wahapedia.ru/wh40k11ed/factions/necrons/Tesseract-Vault) and [current Stalker reference](https://wahapedia.ru/wh40k11ed/factions/necrons/Triarch-Stalker). No stored weapon stats were changed.

Automated tests cover both Shooting layouts, button dispatch, grants and quantities, all three powers, wound thresholds, empty selections, duplicates and excess choices, wrong player/phase/unit, save/reload, legacy equipment, attack locking, and both alternate-mode locks.

Pending iPad Safari verification

1. Choose a Tesseract Vault to Shoot. Select two powers and confirm both appear alongside the Tesla spheres. Deselecting before an attack removes a power.
2. Record the first attack. Confirm the power buttons lock. Reload and confirm the same powers remain selected.
3. In a later Shooting phase with the Vault at 8 wounds, confirm only one power can be selected.
4. Record one Geomancer ranged profile. Confirm its other mode is unavailable for that phase.
5. Repeat with the Triarch Stalker’s Heat ray. Confirm independent weapons and same-mode split damage remain usable.

The integrity manifest updates only the Necron catalog blob hash for the reviewed Powers of the C’tan reminder text. Weapon profiles, prices and source-certification flags are unchanged.
