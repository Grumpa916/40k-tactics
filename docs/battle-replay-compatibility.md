# Battle Replay compatibility plan

## What Game Review saves

A full five-round game can produce 57 maps. Deployment contributes one, the two players’ five main phases contribute 50, completed rounds contribute five and completion contributes one. A concession records the final board without completing a phase that never ended. The engine adds evidence to existing history events. It never asks players to save a phase manually.

The portable file still uses format `40k-tactics-battle-record` and schema version 1. The optional fields below are additive. Read events in saved order from `state.history`. Use the application’s checkpoint reader as the reference for compatibility tests.

| Event | Map evidence |
|---|---|
| `battle.round_started` for round 1 | Deployment map, including terrain when verified |
| `turn.phase_changed` leaving a main phase | End of `payload.previousPhase`. The new phase is the destination |
| `battle.round_ended` | End of a full round |
| `battle.completed` | Final recorded state, including an early finish |

For a phase, join each `payload.battlefieldSnapshot.markers` tuple (unit ID, name, recorded center) to `payload.reviewSnapshot.units` by ID. Check matching round, turn, active player and phase, unique IDs and complete membership. Preserve unknown positions. The center may differ from the individual model coordinates. Never plot reserves, embarked units or destroyed units as deployed. Use the stored player balances and objective control. Unrecorded scores may have been tracked outside the app.

Use the deployment geometry only when `layoutFromDeployment` is true. Otherwise use that checkpoint’s own layout, including null. Never substitute a current layout or live unit position. A missing phase capture in a legacy file supplies no map. A flagged capture failure should remain visible. Deduplicate by round, turn, player and departing phase, preferring valid evidence.

## Separate viewer proposal

1. Open a user-selected JSON file locally, validate its envelope and supported versions, and keep it in memory. Do not connect to live storage, dispatch commands or run uploaded content. Render labels as text.
2. Navigate by round, turn and phase with previous and next controls. Keep missing phases explicit. Show board, resources and off-board units from the selected checkpoint only.
3. Associate attacks, stratagems, casualties and recorded forecasts using event order and explicit turn, phase and unit IDs. Keep ambiguous events unassigned. Compare saved forecasts with recorded results only when linked. Show before and after maps without inventing intermediate movement or intent.
4. Test legacy files, current files, partial battles, duplicate and malformed evidence, changed terrain and unknown future versions. Compare the viewer with Game Review and confirm that opening or closing the viewer leaves saved battles unchanged.

## Device check

On iPad Safari, move a unit between two phase ends, then open Game Review. Compare its earlier and later positions. Reload the saved game, check both maps again and use Save/Share this map to save one SVG to Files. Check the full SVG and battle JSON separately. Verify that closing review preserves the current phase and unit state.
