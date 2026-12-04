import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createArmySelectionPanel, armySelectionAdvanceBlockReason, renderSignedOutArmySelection, rosterDetachmentLabel } from "../../src/ui/army-selection-panel.js";
import { importWarhammerAppRoster } from "../../src/state/warhammer-app-roster-import.js";
import { clearArmyRosterFromBattle } from "../../src/engine/army-roster-transitions.js";
import { createGameState } from "../../src/state/game-state.js";

function fakeContainer() {
  const listeners = new Map();
  let html = "";
  const rosterValues = {};
  const scrolled = [];
  return {
    get innerHTML() { return html; },
    set innerHTML(value) { html = value; },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
    contains() { return true; },
    querySelector(selector) {
      const roster = selector.match(/data-army-selection-roster="([^"]+)"/);
      if (roster) return { value: rosterValues[roster[1]] ?? "" };
      if (selector === "[data-army-selection-error]") {
        return { scrollIntoView(options) { scrolled.push(options); } };
      }
      return null;
    },
    chooseRoster(playerId, value) { rosterValues[playerId] = value; },
    changeRoster(playerId) {
      const select = {
        value: rosterValues[playerId] ?? "",
        getAttribute(name) { return name === "data-army-selection-roster" ? playerId : null; }
      };
      const event = { target: { closest(selector) {
        return selector === "[data-army-selection-roster]" ? select : null;
      } } };
      for (const listener of listeners.get("change") ?? []) listener(event);
    },
    click(selector, playerId) {
      const button = { getAttribute(name) {
        if (selector === "[data-army-selection-clear]" && name === "data-army-selection-clear") return playerId;
        return null;
      } };
      const event = { target: { closest(value) { return value === selector ? button : null; } } };
      for (const listener of listeners.get("click") ?? []) listener(event);
    },
    scrolled
  };
}

function sessionFor(initial) {
  let state = initial;
  const dispatched = [];
  const listeners = new Set();
  return {
    dispatched,
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    dispatch(command) {
      dispatched.push(command);
      if (command.type === "battle.clear_army_roster") {
        const armyRosters = { ...state.armyRosters };
        delete armyRosters[command.payload.playerId];
        state = { ...state, armyRosters };
      } else if (command.type === "battle.apply_army_roster") {
        state = { ...state, armyRosters: { ...state.armyRosters, [command.payload.playerId]: command.payload.roster } };
      }
      for (const listener of listeners) listener();
      return state;
    }
  };
}

const readyRoster = {
  id: "tyranids-2000", name: "Tyranid Test List", faction: "Tyranids",
  detachment: "Invasion Fleet", detachments: ["Invasion Fleet", "Crusher Stampede"],
  detachmentName: "Hive Fleet", pointsLimit: 2000,
  units: [{ id: "hive-tyrant", name: "Hive Tyrant", points: 195 }]
};

test("army selection applies the chosen side, dedupes detachments, and shows used / limit", async () => {
  let state = {
    phase: "setup",
    battle: { status: "setup" },
    battleSetup: { battleSize: "strike_force" },
    players: [{ id: "p1", name: "You" }, { id: "p2", name: "Opponent" }],
    armyRosters: { p2: { id: "opponent-roster", name: "Opponent List", faction: "Orks", detachment: "War Horde", detachmentName: "Waaagh Tribe", units: [{ id: "boyz", name: "Boyz", points: 160 }] } }
  };
  const session = sessionFor(state);
  const live = {
    getState: () => session.getState(),
    subscribe: session.subscribe,
    dispatch(command) {
      session.dispatch(command);
      state = session.getState();
    }
  };
  const store = {
    async list() {
      return [{ id: readyRoster.id, name: readyRoster.name, schema_version: 1, updated_at: "2026-10-24T00:00:00Z" }];
    },
    async load(id) { return id === readyRoster.id ? { id, roster: readyRoster } : null; }
  };
  const root = fakeContainer();
  const panel = createArmySelectionPanel(root, { store, session: live });
  await panel.refresh();

  assert.match(root.innerHTML, /<h2>Select Armies<\/h2>/);
  assert.doesNotMatch(root.innerHTML, /<style>/);
  assert.doesNotMatch(root.innerHTML, /Select Armies for This Battle/);
  assert.match(root.innerHTML, /Your Army/);
  assert.match(root.innerHTML, /Opponent Army/);
  assert.match(root.innerHTML, /Opponent List/);
  assert.match(root.innerHTML, /160 \/ 2,000/);
  assert.match(root.innerHTML, /is-under/);
  assert.match(root.innerHTML, /Under limit/);
  assert.match(root.innerHTML, /Tyranids/);
  assert.match(root.innerHTML, /Invasion Fleet \+ Crusher Stampede/);
  assert.doesNotMatch(root.innerHTML, /Hive Fleet/);
  assert.doesNotMatch(root.innerHTML, /Waaagh Tribe/);
  assert.doesNotMatch(root.innerHTML, /Tyranid Test List · Faction not set · Detachment not set/);
  assert.equal(root.innerHTML.match(/Import a list/g).length, 2);
  assert.match(root.innerHTML, /data-army-selection-import="p1"/);
  assert.match(root.innerHTML, /data-army-selection-import="p2"/);
  assert.match(root.innerHTML, /data-army-selection-clear="p2"/);
  assert.doesNotMatch(root.innerHTML, /Use selected roster/);

  root.chooseRoster("p1", readyRoster.id);
  root.changeRoster("p1");
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(session.dispatched.length, 1);
  assert.equal(session.dispatched[0].type, "battle.apply_army_roster");
  assert.equal(session.dispatched[0].payload.playerId, "p1");
  assert.equal(session.getState().armyRosters.p1.id, readyRoster.id);
  assert.equal(session.getState().armyRosters.p2.id, "opponent-roster");
  assert.match(root.innerHTML, /Tyranid Test List/);
  assert.match(root.innerHTML, /195 \/ 2,000/);
  assert.match(root.innerHTML, /is-under/);
  panel.destroy();
});

test("roster detachment label does not join the list with the single-name fields", () => {
  assert.equal(rosterDetachmentLabel({
    detachments: ["Shield Host"], detachment: "Auric Champions", detachmentName: "Solar Spearhead"
  }), "Shield Host");
  assert.equal(rosterDetachmentLabel({ detachment: "War Horde", detachmentName: "War Horde" }), "War Horde");
  assert.equal(rosterDetachmentLabel({ detachmentName: "Solar Spearhead" }), "Solar Spearhead");
});

test("over-limit points use the selected battle size", async () => {
  const roster = { id: "big", name: "Too Big", faction: "Orks", detachment: "War Horde", units: [{ id: "u", name: "Mob", points: 2500 }] };
  const session = sessionFor({
    phase: "setup", battle: { status: "setup" }, battleSetup: { battleSize: "incursion" },
    players: [{ id: "p1", name: "You" }, { id: "p2", name: "Opponent" }],
    armyRosters: { p1: roster }
  });
  const root = fakeContainer();
  const panel = createArmySelectionPanel(root, {
    store: { async list() { return [{ id: roster.id, name: roster.name, roster }]; }, async load() { return { roster }; } },
    session
  });
  await panel.refresh();
  assert.match(root.innerHTML, /2,500 \/ 1,000/);
  assert.match(root.innerHTML, /is-over/);
  assert.match(root.innerHTML, /Over limit/);
  panel.destroy();
});

test("a failed loadout gate names the list, lists units, keeps the choice, and offers Army Builder", async () => {
  const text = fs.readFileSync(new URL("../fixtures/space-marines-official-app.txt", import.meta.url), "utf8");
  const parsed = importWarhammerAppRoster({
    text, faction: "Space Marines", name: "Jared", id: "official-custodes", pointsLimit: 2000
  });
  const roster = parsed.roster;
  const session = sessionFor({
    phase: "setup", battle: { status: "setup" }, battleSetup: { battleSize: "strike_force" },
    players: [{ id: "p1", name: "You" }, { id: "p2", name: "Opponent" }],
    armyRosters: {}
  });
  const root = fakeContainer();
  const panel = createArmySelectionPanel(root, {
    store: {
      async list() { return [{ id: roster.id, name: roster.name }]; },
      async load() { return { id: roster.id, roster }; }
    },
    session
  });
  await panel.refresh();
  assert.match(root.innerHTML, /Jared[\s\S]*— needs loadouts/);
  root.chooseRoster("p1", roster.id);
  root.changeRoster("p1");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.dispatched.length, 0);
  assert.match(root.innerHTML, /data-army-selection-error/);
  assert.match(root.innerHTML, /Jared/);
  assert.match(root.innerHTML, /is not battle-ready/);
  assert.match(root.innerHTML, /<li><strong>Land Speeder<\/strong>/);
  assert.match(root.innerHTML, /Heavy bolter is not an 11th-edition option/);
  assert.match(root.innerHTML, /Fix in Army Builder/);
  assert.match(root.innerHTML, /data-setup-workspace-tab="army-builder"/);
  assert.match(root.innerHTML, /data-army-builder-roster="official-custodes"/);
  assert.match(root.innerHTML, /value="official-custodes" selected/);
  assert.equal(root.scrolled.length, 1);
  assert.equal(root.scrolled[0].block, "nearest");
  assert.equal(session.getState().armyRosters.p1, undefined);
  panel.destroy();
});

test("loadout errors list every blocking unit and keep the failed choice selected", async () => {
  const roster = {
    id: "draft", name: "Draft Tyranids", faction: "Tyranids", detachment: "Invasion Fleet",
    units: [
      { id: "g1", name: "Termagants", datasheetId: "tyranids:termagants", modelCount: 10, loadoutValidation: { status: "manual-selection-required" } },
      { id: "g2", name: "Termagant Brood", datasheetId: "tyranids:termagants", modelCount: 10, loadoutValidation: { status: "manual-selection-required" } }
    ]
  };
  const session = sessionFor({
    phase: "setup", battle: { status: "setup" },
    players: [{ id: "p1" }, { id: "p2" }], armyRosters: {}
  });
  const root = fakeContainer();
  const panel = createArmySelectionPanel(root, {
    store: { async list() { return [{ id: roster.id, name: roster.name, roster }]; }, async load() { return { roster }; } },
    session
  });
  await panel.refresh();
  root.chooseRoster("p1", roster.id);
  root.changeRoster("p1");
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(root.innerHTML, /<li><strong>Termagants<\/strong>/);
  assert.match(root.innerHTML, /<li><strong>Termagant Brood<\/strong>/);
  assert.match(root.innerHTML, /value="draft" selected/);
  assert.equal(session.dispatched.length, 0);
  panel.destroy();
});

test("an empty library offers Open Army Builder inside the cards", async () => {
  const session = sessionFor({
    phase: "setup", battle: { status: "setup" }, players: [{ id: "p1" }, { id: "p2" }], armyRosters: {}
  });
  const root = fakeContainer();
  const panel = createArmySelectionPanel(root, { store: { async list() { return []; } }, session });
  await panel.refresh();
  assert.match(root.innerHTML, /No saved lists found/);
  assert.equal(root.innerHTML.match(/<button[^>]*>Open Army Builder<\/button>/g).length, 2);
  assert.match(root.innerHTML, /data-setup-workspace-tab="army-builder"/);
  panel.destroy();
});

test("Clear unassigns one side and leaves the other roster in place", async () => {
  const session = sessionFor({
    phase: "setup", battle: { status: "setup" }, battleSetup: { battleSize: "strike_force" },
    players: [{ id: "p1" }, { id: "p2" }],
    armyRosters: {
      p1: readyRoster,
      p2: { id: "opponent-roster", name: "Opponent List", faction: "Orks", detachment: "War Horde", units: [] }
    }
  });
  const root = fakeContainer();
  const panel = createArmySelectionPanel(root, { store: { async list() { return []; } }, session });
  await panel.refresh();
  root.click("[data-army-selection-clear]", "p1");
  assert.equal(session.dispatched[0].type, "battle.clear_army_roster");
  assert.equal(session.getState().armyRosters.p1, undefined);
  assert.equal(session.getState().armyRosters.p2.id, "opponent-roster");
  assert.match(root.innerHTML, /No army assigned yet/);
  assert.match(root.innerHTML, /Opponent List/);
  panel.destroy();
});

test("advance stays blocked until both sides have a roster", () => {
  const players = [{ id: "p1", name: "You" }, { id: "p2", name: "Opponent" }];
  assert.match(armySelectionAdvanceBlockReason({ players, armyRosters: {} }), /Your Army and Opponent Army/);
  assert.match(armySelectionAdvanceBlockReason({ players, armyRosters: { p1: { id: "a" } } }), /Opponent Army/);
  assert.equal(armySelectionAdvanceBlockReason({ players, armyRosters: { p1: { id: "a" }, p2: { id: "b" } } }), "");
  assert.match(renderSignedOutArmySelection(), /data-setup-workspace-tab="saves"/);
  assert.match(renderSignedOutArmySelection(), />Sign in</);
});

test("clearing a roster removes that side's units only", () => {
  const state = createGameState({
    phase: "setup",
    battle: { id: "clear-test", status: "setup", round: 0 },
    players: [{ id: "p1" }, { id: "p2" }],
    units: [{ id: "p1:a", ownerId: "p1" }, { id: "p2:b", ownerId: "p2" }],
    armyRosters: { p1: { id: "a", name: "Mine" }, p2: { id: "b", name: "Theirs" } }
  });
  const next = clearArmyRosterFromBattle(state, { playerId: "p1" });
  assert.equal(next.armyRosters.p1, undefined);
  assert.equal(next.armyRosters.p2.id, "b");
  assert.deepEqual(next.units.map((unit) => unit.id), ["p2:b"]);
  assert.equal(next.history.at(-1).type, "battle.army_roster_cleared");
  assert.equal(clearArmyRosterFromBattle(next, { playerId: "p1" }), next);
});
