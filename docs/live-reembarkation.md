# Live embarkation and re-embarkation

Movement now offers an **Embark / Re-embark** section for a selected deployed unit when its army has a deployed transport. Record a Normal Move, Advance or Fall Back, confirm every surviving model ended that move within 3 inches of the carrier on the tabletop, and select the carrier. The map remains a unit-level aid; it does not certify individual base or hull distances.

The command requires an active battle and the passenger's own Movement phase. A unit set up on the battlefield that turn, including a reserve arrival or any disembarkation mode, cannot embark. Each unavailable choice explains its timing, passenger-keyword or remaining-capacity restriction. Drop Pods cannot accept passengers after deployment.

The surviving Bodyguard, attached Leaders and Support members board together. Capacity uses surviving models, current occupants and the existing datasheet-specific space multipliers. Boarding removes their live map positions, records a `unit.embarked` event for each member, and updates transport membership. Existing passenger rules then govern shooting and later disembarkation. Save/resume retains the state, and session Undo restores the complete boarding action. Undo boarding before undoing the passenger's preceding movement.

## Scope and sources

The change reuses the app's reviewed Anathema Psykana Rhino and Space Marine transport profiles. A carrier with an unverified capacity or passenger profile remains unavailable with an explanation. Additional transport profiles and special out-of-phase embarkation abilities are separate data/rules work.

Timing was checked against the official [11th-edition Core Rules](https://assets.warhammer-community.com/eng_01-06_warhammer40k_new40k_core_rules-was6fbu1ix-hfewhmxyiy.pdf), page 64, sections 18.02 and 18.04. The local reviewed Space Marine `Deployment Complete` ability supplies the Drop Pod exception. Carrier movement or engagement alone does not add an embarkation prohibition in section 18.02.

## Automated verification

`tests/engine/live-embarkation.test.js` covers the full disembark → later re-embark → later disembark sequence, save/resume, shooting exclusion, movement timing, reserve arrivals, all disembark modes, range confirmation, friendly/deployed carriers, Drop Pods, capacity after casualties, attached formations, a surviving Character after Bodyguard destruction, session Undo, and both Movement UI layouts.

## iPad Safari check

1. Start with Witchseekers embarked in an Anathema Psykana Rhino. Disembark and record their move. Open **Embark / Re-embark** and check the same-turn explanation.
2. In a later own Movement phase, move the Witchseekers to the Rhino. Open the section, confirm the tabletop 3-inch requirement and tap **Embark in** the Rhino. Check that their marker disappears and the passenger controls become available.
3. Reload the game and check they remain embarked. Check same-phase disembarkation is unavailable. In a later Movement phase, disembark them normally.
4. Repeat boarding, then use global Undo. Check their position and deployed status return. Try a full transport and verify the capacity explanation.

Physical iPad verification remains pending.
