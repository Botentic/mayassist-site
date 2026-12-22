// The owner panel in a simulated browser (jsdom): every screen renders, user text is isolated,
// Pause and the change flow work end to end on the made-up backend.
// jsdom has no layout engine, so this can't show how text looks; open the pages in real browsers for that.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");

const FILE = path.join(__dirname, "..", "app", "index.html");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const opened = [];
test.afterEach(() => { while (opened.length) opened.pop().close(); }); // also closes windows of failed tests

async function openPanel(hash, mockOptions) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(e.message));
  vc.on("error", (e) => errors.push(String(e)));
  const dom = await JSDOM.fromFile(FILE, {
    runScripts: "dangerously",
    resources: "usable",
    url: "file://" + FILE + (hash || "#/home"),
    virtualConsole: vc,
    beforeParse(w) {
      w.MAYASSIST_MOCK_OPTIONS = Object.assign({ latency: 0, applyMs: 60, checkMs: 20, pairMs: 30, auth: "owner", storage: null }, mockOptions);
      w.confirm = () => { throw new Error("the panel must not use window.confirm"); };
    }
  });
  opened.push(dom.window);
  const panelMode = !mockOptions || !mockOptions.auth || mockOptions.auth === "owner";
  await waitFor(dom.window, () => (!panelMode || dom.window.document.getElementById("pause-maya")) && dom.window.document.getElementById("main").getAttribute("data-rendered") && !dom.window.document.querySelector("#main .loading"));
  return { dom, w: dom.window, doc: dom.window.document, errors };
}

async function waitFor(w, fn, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out waiting");
    await sleep(15);
  }
}

async function go(p, hash) {
  const main = p.doc.getElementById("main");
  const before = main.getAttribute("data-rendered");
  if (p.w.location.hash === hash) return; // already there
  p.w.location.hash = hash;
  await waitFor(p.w, () => main.getAttribute("data-rendered") !== before && !main.querySelector(".loading"));
}

const ROUTES = ["#/home", "#/activity", "#/activity?person=p2&days=30", "#/people", "#/people/p1", "#/people/p2",
  "#/people/p3", "#/people/p5", "#/about", "#/maya", "#/changes", "#/changes/c1", "#/changes/c2", "#/changes/c3",
  "#/connections", "#/skills", "#/reports", "#/reports/new?activity=a1", "#/settings", "#/support", "#/more"];

test("every screen renders with a heading, a title, no missing strings and no errors", async () => {
  const p = await openPanel();
  for (const r of ROUTES) {
    await go(p, r);
    const text = p.doc.getElementById("main").textContent;
    assert.ok(!text.includes("⟦"), r + " has a missing string: " + (text.match(/⟦[^⟧]*⟧/) || [])[0]);
    assert.ok(p.doc.title.endsWith("Mayassist owner panel"), r);
    assert.equal(p.doc.querySelectorAll("#main h1").length, 1, r + " should have one h1");
  }
  await go(p, "#/nothing-here");
  assert.match(p.doc.getElementById("main").textContent, /Nothing here/);
  assert.deepEqual(p.errors, []);
  p.w.close();
});

test("the made-up data is labelled on every screen", async () => {
  const p = await openPanel();
  const banner = p.doc.getElementById("preview");
  assert.equal(banner.hidden, false);
  assert.match(banner.textContent, /made-up data/i);
  p.w.close();
});

test("names are isolated in <bdi>, phone numbers are left-to-right, and hidden controls are removed", async () => {
  const p = await openPanel();
  await go(p, "#/home");
  const bdis = [...p.doc.querySelectorAll("#main bdi.user-value")].map((b) => b.textContent);
  assert.ok(bdis.includes("דנה כהן"), "the Hebrew name is isolated on Home");
  await go(p, "#/people/p2");
  const phone = p.doc.querySelector("#main bdi.ltr");
  assert.equal(phone.getAttribute("dir"), "ltr");
  assert.equal(phone.textContent, "+999 555 0102");
  assert.equal(p.doc.querySelector("#main .user-text").getAttribute("dir"), "auto");
  await go(p, "#/people/p5");
  const html = p.doc.getElementById("main").textContent;
  assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(p.doc.querySelector("#main h1").textContent), "no controls in the shown name");
  assert.match(html, /hidden direction characters/);
  assert.match(html, /\[U\+202E\]/, "controls in free text are shown as markers");
  p.w.close();
});

test("Pause is one click; Resume asks once, in the page", async () => {
  const p = await openPanel();
  p.doc.getElementById("pause-maya").click();
  await waitFor(p.w, () => p.doc.getElementById("pause-maya").textContent === "Resume Maya");
  assert.equal(p.doc.getElementById("pause-maya").getAttribute("aria-pressed"), null, "the label already says it");
  assert.match(p.doc.getElementById("states").textContent, /Paused/);
  p.doc.getElementById("pause-maya").click();
  const yes = await waitFor(p.w, () => [...p.doc.querySelectorAll("#pause-area button")].find((b) => b.textContent === "Resume"));
  yes.click();
  await waitFor(p.w, () => /Running/.test(p.doc.getElementById("states").textContent));
  p.w.close();
});

test("the keyboard shortcut pauses Maya from any screen", async () => {
  const p = await openPanel("#/people");
  p.doc.dispatchEvent(new p.w.KeyboardEvent("keydown", { key: "P", altKey: true, shiftKey: true, bubbles: true }));
  await waitFor(p.w, () => /Paused/.test(p.doc.getElementById("states").textContent));
  p.w.close();
});

test("editing About you proposes, checks, applies and shows the result", async () => {
  const p = await openPanel();
  await go(p, "#/about");
  [...p.doc.querySelectorAll("#main button")].find((b) => b.textContent === "Edit").click();
  const input = p.doc.getElementById("f-about-calledAs");
  assert.equal(input.getAttribute("dir"), "auto");
  input.value = "Alex";
  p.doc.querySelector("#main form").dispatchEvent(new p.w.Event("submit", { cancelable: true }));
  await waitFor(p.w, () => /^#\/changes\/c\d+$/.test(p.w.location.hash));
  await waitFor(p.w, () => /Applied/.test(p.doc.getElementById("main").textContent), 5000);
  assert.match(p.doc.getElementById("main").textContent, /Maya will call you Alex instead of Mr\. Sample/);
  p.w.close();
});

test("a bad time zone is caught before it is sent", async () => {
  const p = await openPanel();
  await go(p, "#/about");
  [...p.doc.querySelectorAll("#main button")].find((b) => b.textContent === "Edit").click();
  p.doc.getElementById("f-about-timeZone").value = "Mars/Olympus";
  p.doc.querySelector("#main form").dispatchEvent(new p.w.Event("submit", { cancelable: true }));
  await sleep(50);
  assert.match(p.doc.getElementById("f-about-timeZone-hint").textContent, /time zone not recognised/);
  assert.equal(p.w.location.hash, "#/about");
  p.w.close();
});

test("a change that fails to start is rolled back and the page says why", async () => {
  const p = await openPanel();
  p.doc.getElementById("pv-fail").click();
  await go(p, "#/changes/c3");
  [...p.doc.querySelectorAll("#main button")].find((b) => b.textContent === "Approve and apply").click();
  await waitFor(p.w, () => /Rolled back/.test(p.doc.getElementById("main").textContent), 5000);
  assert.match(p.doc.getElementById("main").textContent, /start-up check refused/);
  p.w.close();
});

test("Held from WhatsApp offers no re-link and no Pause", async () => {
  const p = await openPanel();
  const sel = p.doc.getElementById("pv-maya");
  sel.value = "held-whatsapp";
  sel.dispatchEvent(new p.w.Event("change"));
  await waitFor(p.w, () => /Held/.test(p.doc.getElementById("states").textContent));
  assert.equal(p.doc.getElementById("pause-maya").disabled, true);
  assert.match(p.doc.getElementById("header-note").textContent, /nothing to press/);
  await go(p, "#/connections");
  assert.ok(![...p.doc.querySelectorAll("#main button, #main a")].some((el) => /link|connect/i.test(el.textContent)));
  p.w.close();
});

test("an urgent report offers Pause on the same screen", async () => {
  const p = await openPanel();
  await go(p, "#/reports/new?activity=a3");
  const box = p.doc.querySelector("#main .warn-card");
  assert.equal(box.hidden, true);
  p.doc.getElementById("r-sev-urgent").click();
  assert.equal(box.hidden, false);
  box.querySelector("button").click();
  await waitFor(p.w, () => /Paused/.test(p.doc.getElementById("states").textContent));
  p.doc.getElementById("r-text").value = "Maya told Sam about Dana's plans.";
  p.doc.querySelector("#main form").dispatchEvent(new p.w.Event("submit", { cancelable: true }));
  await waitFor(p.w, () => p.w.location.hash === "#/reports" && /Report 2/.test(p.doc.getElementById("main").textContent));
  p.w.close();
});

// ---- Sign-in, setup, and screens added with MA.addPage ----

test("signed out: the sign-in screen shows no Maya state, and signing in opens the panel", async () => {
  const p = await openPanel("#/people", { auth: "signed_out" });
  assert.equal(p.doc.body.getAttribute("data-mode"), "signin");
  assert.equal(p.doc.getElementById("pause-maya"), null);
  assert.match(p.doc.querySelector("#main h1").textContent, /Sign in to your Maya/);
  assert.match(p.doc.getElementById("main").textContent, /only your name, e-mail address and profile picture/);
  p.doc.getElementById("signin-google").click();
  await waitFor(p.w, () => p.doc.body.getAttribute("data-mode") === "panel" && p.doc.getElementById("pause-maya") && /People/.test(p.doc.querySelector("#main h1").textContent));
  assert.match(p.doc.getElementById("account").textContent, /Alex Sample/);
  p.doc.getElementById("sign-out").click();
  await waitFor(p.w, () => p.doc.body.getAttribute("data-mode") === "signin");
  assert.deepEqual(p.errors, []);
});

test("a lapsed session goes back to sign-in and says why", async () => {
  const p = await openPanel();
  await p.w.MA.app.ctx.api.signOut();
  await p.w.MA.app.refreshStatus();
  await waitFor(p.w, () => p.doc.body.getAttribute("data-mode") === "signin");
  assert.match(p.doc.getElementById("main").textContent, /You were signed out/);
});

test("a new owner goes through every setup step, starts Maya and lands on Home", async () => {
  const p = await openPanel("#/home", { auth: "setup" });
  const main = p.doc.getElementById("main");
  const step = () => main.querySelector("#setup-step-title").textContent;
  const primary = () => main.querySelector(".setup-step .button.primary");
  const submit = () => main.querySelector(".setup-step form").dispatchEvent(new p.w.Event("submit", { cancelable: true }));
  assert.equal(p.doc.body.getAttribute("data-mode"), "setup");
  assert.equal(step(), "About you");
  main.querySelector("#f-about-timeZone").value = "Europe/London";
  submit();
  await waitFor(p.w, () => step() === "Your Maya");
  submit();
  await waitFor(p.w, () => step() === "Maya's phone");
  main.querySelector("#maya-number").value = "+999 555 0100";
  main.querySelector("#owner-number").value = "+999 555 0100";
  submit();
  await waitFor(p.w, () => /different from your own/.test(main.textContent));
  main.querySelector("#owner-number").value = "+999 555 0199";
  submit();
  await waitFor(p.w, () => step() === "WhatsApp");
  primary().click();
  assert.match(main.textContent, /tick the box/);
  main.querySelector("#wa-ack").click();
  primary().click();
  await waitFor(p.w, () => /FAKE-1234/.test(main.textContent));
  assert.match(main.querySelector(".visually-hidden").textContent, /F A K E - 1 2 3 4/, "the code is said to a screen reader");
  assert.equal(p.doc.activeElement.id, "setup-step-title", "the keyboard's place is kept");
  assert.equal(main.querySelector(".pair-code bdi").getAttribute("dir"), "ltr");
  await waitFor(p.w, () => /linked to WhatsApp/.test(main.textContent), 4000);
  primary().click();
  await waitFor(p.w, () => step() === "Google Calendar");
  primary().click();
  await waitFor(p.w, () => step() === "People");
  [...main.querySelectorAll(".setup-step button")].find((b) => b.textContent === "Skip for now").click();
  await waitFor(p.w, () => step() === "Test and start");
  [...main.querySelectorAll(".setup-step button")].find((b) => b.textContent === "Send me a test message").click();
  await waitFor(p.w, () => /Sent to/.test(main.textContent) && !p.doc.getElementById("start-maya").disabled);
  p.doc.getElementById("start-maya").click();
  await waitFor(p.w, () => p.doc.body.getAttribute("data-mode") === "panel" && p.doc.getElementById("pause-maya") && /Good (morning|afternoon|evening), Robin/.test((main.querySelector("h1") || {}).textContent || ""));
  assert.match(p.doc.getElementById("states").textContent, /Running/);
  assert.deepEqual(p.errors, []);
});

test("a screen added with MA.addPage gets a route and a place in the navigation", async () => {
  const p = await openPanel("#/skills");
  const keys = p.w.MA.NAV.map((n) => n.key);
  assert.equal(keys[keys.indexOf("connections") + 1], "skills");
  assert.match(p.doc.querySelector("#main h1").textContent, /Skills and updates/);
  assert.ok(p.doc.querySelector('#nav a[href="#/skills"][aria-current="page"]'));
  const ask = [...p.doc.querySelectorAll("#main button")].find((b) => b.textContent === "Ask to turn this on");
  ask.click();
  await waitFor(p.w, () => /Asked for/.test(p.doc.getElementById("main").textContent));
  assert.deepEqual(p.errors, []);
});


test("every hold reason, WhatsApp state and sign-in outcome the server sends has words", async () => {
  const p = await openPanel("#/home");
  const MA = p.w.MA;
  const codes = ["setting_refused", "keeps_stopping", "operator_needed", "not_linked", "whatsapp_logged_out",
    "whatsapp_unlinked", "whatsapp_elsewhere", "whatsapp_banned", "whatsapp_refused", "whatsapp_keeps_failing",
    "whatsapp_ended", "something_new"];
  for (const c of codes) assert.ok(MA.strings[MA.heldKey(c)], c);
  for (const w of ["linked", "not_linked", "down", "not_used", "unknown"]) assert.ok(MA.strings["wa." + w], w);
  for (const o of MA.signinOutcomes) assert.ok(MA.strings["signin.outcome." + o], o);
});

test("back from Google with an outcome: the sign-in screen says why, once", async () => {
  const p = await openPanel("?signin=not_invited#/home", { auth: "signed_out" });
  assert.equal(p.doc.body.getAttribute("data-mode"), "signin");
  assert.match(p.doc.getElementById("main").textContent, /isn't part of the pilot/);
  // (taking ?signin= off the address can't be checked on a file: URL)
  assert.deepEqual(p.errors, []);
});
