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

async function openPanel(hash) {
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
      w.MAYASSIST_MOCK_OPTIONS = { latency: 0, applyMs: 60, checkMs: 20 };
      w.confirm = () => { throw new Error("the panel must not use window.confirm"); };
    }
  });
  opened.push(dom.window);
  await waitFor(dom.window, () => dom.window.document.getElementById("pause-maya") && dom.window.document.getElementById("main").getAttribute("data-rendered"));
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
  "#/connections", "#/reports", "#/reports/new?activity=a1", "#/settings", "#/support", "#/more"];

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
  await waitFor(p.w, () => p.doc.getElementById("pause-maya") && p.doc.getElementById("pause-maya").getAttribute("aria-pressed") === "true");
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
