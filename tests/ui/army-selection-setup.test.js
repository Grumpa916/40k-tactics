import test from "node:test";
import assert from "node:assert/strict";
import { createGameState } from "../../src/state/game-state.js";
import { createGameSession } from "../../src/application/game-session.js";
import { registerCoreCommandHandlers } from "../../src/engine/register-core-commands.js";
import { clearCommandHandlers } from "../../src/engine/command-engine.js";
import { createBattleShell } from "../../src/ui/battle-shell.js";

function classList() {
  const names = new Set();
  return {
    add(name) { names.add(name); },
    remove(name) { names.delete(name); },
    contains(name) { return names.has(name); }
  };
}

function element() {
  return {
    innerHTML: "",
    hidden: false,
    disabled: false,
    textContent: "",
    classList: classList(),
    replaceChildren() { this.innerHTML = ""; },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    setAttribute() {},
    getAttribute() { return null; },
    contains() { return true; }
  };
}

function queryChain(result) {
  const chain = {
    select() { return chain; },
    eq() { return chain; },
    order() { return chain; },
    limit() { return chain; },
    single() { return chain; },
    insert() { return chain; },
    update() { return chain; },
    delete() { return chain; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
  };
  return chain;
}

function setup({ user = null } = {}) {
  clearCommandHandlers();
  registerCoreCommandHandlers();
  const state = createGameState({
    phase: "setup",
    players: [{ id: "p1", name: "You" }, { id: "p2", name: "Opponent" }],
    battle: { id: "setup-nav", status: "setup", round: 0 }
  });
  const session = createGameSession(state);
  const listeners = new Set();
  const setupFooter = { hidden: false };
  const continueButton = { disabled: false, textContent: "" };
  const status = { textContent: "", classList: classList() };
  const selection = element();
  const roster = element();
  const auth = element();
  const host = element();
  const screen = element();
  const root = {
    innerHTML: "",
    replaceChildren() {},
    contains: () => true,
    querySelector(selector) {
      if (selector === "[data-phase-progression-host]") return host;
      if (selector === "[data-battle-screen]") return screen;
      if (selector === ".battle-shell__setup-bottom-nav") return setupFooter;
      if (selector === "[data-setup-workspace-continue]") return continueButton;
      if (selector === "[data-setup-navigation-message]") return status;
      if (selector === "[data-army-selection-panel]") return selection;
      if (selector === "[data-army-roster-panel]") return roster;
      if (selector === "[data-supabase-auth-panel]") return auth;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { if (type === "click") listeners.add(fn); },
    removeEventListener(type, fn) { listeners.delete(fn); }
  };
  const client = {
    auth: {
      async getUser() { return { data: { user }, error: null }; },
      async signInWithPassword() { return { data: { user }, error: null }; },
      async signOut() { return { error: null }; },
      onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }
    },
    from() { return queryChain({ data: [], error: null }); }
  };
  const shell = createBattleShell(root, { session, screenFactories: {}, supabaseClient: client });
  const clickTab = (tab) => {
    const button = { getAttribute: (name) => name === "data-setup-workspace-tab" ? tab : null };
    const event = { target: { closest: (value) => value === "[data-setup-workspace-tab]" ? button : null } };
    for (const fn of listeners) fn(event);
  };
  const clickContinue = () => {
    const event = { target: { closest: (value) => value === "[data-setup-workspace-continue]" ? continueButton : null } };
    for (const fn of listeners) fn(event);
  };
  const clickFix = (rosterId) => {
    const button = {
      getAttribute(name) {
        if (name === "data-setup-workspace-tab") return "army-builder";
        if (name === "data-army-builder-roster") return rosterId;
        return null;
      }
    };
    const event = { target: { closest: (value) => value === "[data-setup-workspace-tab]" ? button : null } };
    for (const fn of listeners) fn(event);
  };
  return { session, root, setupFooter, continueButton, status, selection, roster, shell, clickTab, clickContinue, clickFix };
}

test("signed-out Select Armies shows Sign in and disables Continue", async () => {
  const x = setup({ user: null });
  try {
    await new Promise((resolve) => setImmediate(resolve));
    x.clickTab("army-selection");
    assert.match(x.selection.innerHTML, /Sign in/);
    assert.match(x.selection.innerHTML, /data-setup-workspace-tab="saves"/);
    assert.equal(x.continueButton.disabled, true);
    assert.match(x.status.textContent, /Sign in to assign saved army lists/);
    assert.equal(x.setupFooter.hidden, false);
    x.clickContinue();
    assert.equal(x.setupFooter.hidden, false);
  } finally { x.shell.destroy(); }
});

test("Continue to Prepare Game waits until both sides have an assigned roster", async () => {
  const x = setup({ user: { id: "owner", email: "owner@example.com" } });
  try {
    await new Promise((resolve) => setImmediate(resolve));
    x.clickTab("pre-game");
    assert.equal(x.setupFooter.hidden, true);
    x.clickTab("army-selection");
    assert.equal(x.setupFooter.hidden, false);
    assert.equal(x.continueButton.disabled, false);
    x.clickTab("pre-game");
    assert.equal(x.setupFooter.hidden, false);
    assert.match(x.status.textContent, /Your Army and Opponent Army/);
    x.clickContinue();
    assert.equal(x.setupFooter.hidden, false);
    const current = x.session.getState();
    x.session.replaceState({
      ...current,
      armyRosters: { p1: { id: "a", name: "A" }, p2: { id: "b", name: "B" } }
    });
    x.clickContinue();
    assert.equal(x.setupFooter.hidden, true);
    x.clickFix("missing-list");
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    assert.match(x.roster.innerHTML, /Opened this list in Army Builder|no usable roster payload/);
    assert.equal(x.setupFooter.hidden, true);
  } finally { x.shell.destroy(); }
});
