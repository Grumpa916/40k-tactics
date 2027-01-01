# Charge and Fight map workflows

Implemented from GitHub main `5d2a169` with the existing combat commands and Advisor calculations.

- Tabletop mode is the default for Charge and Fight; explicit classic mode remains available.
- Shared map/control presentation and stylesheet live in `combat-workspace.js` and `styles/combat-workspace.css`.
- Phase selection state, interactions and command errors live in their respective `*-tabletop-screen.js` modules. The battle shell is unchanged.
- Charge uses the active army even when the screen perspective is the other player. It supports multiple declared targets, one measured distance per target, success/failure, current-turn history, and exclusion of completed attempts and units that Fell Back.
- Fight supports preview before activation, enemy map selection, weapon selection, actual damage, repeated weapon/target entries, either army, and existing Fights First and engagement guards. Comparing targets records no activation. The first attack or explicit Begin Fight records one activation.
- Finish activation records a persistent `combat.activation_finished` event. Closed units cannot be selected for more attacks in the same phase/turn, including after reload. Multiple weapon/target entries remain available before finishing.
- Both End Fight controls open a confirmation listing remaining units. Confirmation records those units as not fighting, closes open activations, and proceeds to end-of-turn review. Cancel leaves game state unchanged.
- Live maps use compact markers and presentation-only zoom (100–300%) with scroll and Fit. Shooting also provides a full-name selector for pending and unfinished units; overlapping markers never have to be the only selection route.
- Shooting Advisor context follows the selected shooter owner, including during opponent turns.
- Advisor context resolves roster/catalog melee profiles for the existing survival-weighted retaliation calculation without changing live unit state. Retaliation is the strongest known option, not summed damage from every opponent. Missing profiles and tabletop exceptions still require player judgment.
- Map position is approximate; unit movement and legal Charge/Fight declarations remain table-side. Map taps in these screens select units/targets rather than moving them.
- Alternating player selection remains table-side as in the existing engine. This change does not implement the held advanced Advisor package.

Automated verification: 156 tests and static build passed. Six added interaction scenarios cover declaration measurements, opponent charges, target comparison, per-weapon recording, activation priority, rejection handling and immutable Advisor context.

Physical iPad acceptance remains with the testing chat: confirm map/controls fit, target taps, scrolling, measured-distance presets, multiple weapon entries, opponent Fight entry, and end-phase navigation.

## Optional Charge records

End Charge advances directly to Fight. Heroic Intervention is an optional
end-of-Charge action. Its controls show CP restrictions. Leap to Defend may
use a tabletop-confirmed enemy charge even if that charge was not recorded.
The player must still confirm the target charged in the relevant phase.

For a normal charge, record the charger, declared targets and outcome when
useful. Measured distances are optional. Complete measurements support the
saved probability snapshot and endgame review. Successful records also inform
Fights First and engagement suggestions. Unrecorded fights remain available
through tabletop confirmation. Review totals cover recorded actions only.
