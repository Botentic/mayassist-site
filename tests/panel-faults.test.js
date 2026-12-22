// The panel with its real client when things go wrong: answers that are late, lost, broken, refused or out of
// order, and what the owner is told then. Each test's fake server is a table of "METHOD /path" to an answer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");

const FILE = path.join(__dirname, "..", "app", "index.html");
const HTML = fs.readFileSync(FILE, "utf8");
const MOCK_META = '<meta name="mayassist-api" content="mock">';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const opened = [];
test.afterEach(() => { while (opened.length) opened.pop().close(); });

const ok = (body, status = 200) => ({ ok: true, status, json: () => Promise.resolve(body) });
const err = (status, code) => ({ ok: false, status, json: () => Promise.resolve({ error: { code } }) });
const page = (status) => ({ ok: status < 400, status, json: () => Promise.reject(new SyntaxError("not JSON")) });
const lost = () => Promise.reject(new TypeError("offline"));
/** An answer the test lets go of when it wants. */
function held(res) {
  let go;
  const wait = new Promise((r) => { go = () => r(res); });
  return { wait, go };
}

const status = (state, extra) => Object.assign({
  readAt: "2026-12-15T21:00:00Z", timeZone: "Asia/Jerusalem", lastHeardAt: "2026-12-15T21:00:00Z",
  maya: { state, since: "2026-12-15T20:00:00Z", reason: null, applying: null }, whatsapp: { state: "linked", since: null }
}, extra);
const session = (state) => ({ owner: { displayName: "Test Owner", email: "owner@example.com" }, timeZone: "Asia/Jerusalem", account: { state } });
const NOTICE = { version: "n-1", text: "The first notice." };
function setup(state, pairing, more) {
  more = more || {};
  const done = { phone: true, whatsapp: state === "linked" };
  return {
    steps: ["about", "maya", "phone", "whatsapp", "google", "people", "test"].map((id) => ({ id, state: done[id] ? "done" : "todo", optional: id === "google" || id === "people" })),
    notBuilt: ["about", "maya", "google", "people", "test", "start"], about: null, maya: null,
    phone: { mayaNumber: "+15555550100", ownerNumber: "+15555550199", kind: "esim" },
    whatsapp: { state, acknowledgedAt: more.accepted || null, pairing: pairing || null, available: true, notice: more.notice || NOTICE },
    google: { state: "not_connected", account: null, scopes: [] }, people: [], tiers: [], test: null, canStart: false, started: false
  };
}
const CODE = { state: "code", code: "ABCD-EFGH", issuedAt: "2026-12-15T21:00:00Z", expiresAt: "2026-12-15T21:03:00Z", reason: null };

async function open(routes, opts) {
  opts = opts || {};
  const errors = [], calls = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(e.message));
  const html = opts.html || HTML.replace(MOCK_META, '<meta name="mayassist-api" content="http">');
  const all = Object.assign({ "GET /session": () => ok(session("ready")), "GET /status": () => ok(status("running")) }, routes);
  const dom = new JSDOM(html, {
    runScripts: "dangerously", resources: "usable", url: "file://" + FILE + (opts.query || "") + (opts.hash || "#/home"), virtualConsole: vc,
    beforeParse(w) {
      w.fetch = (url, init) => {
        const key = init.method + " " + url.replace(/^\/api\/v1/, "").split("?")[0];
        calls.push({ key, body: init.body ? JSON.parse(init.body) : undefined });
        return Promise.resolve(all[key] ? all[key](init) : err(501, "not_built"));
      };
      // Setup looks again every 3 seconds; here every 30 ms.
      const real = w.setTimeout.bind(w);
      w.setTimeout = (f, ms) => real(f, ms === 3000 || ms === 30000 ? 30 : ms);
    }
  });
  const w = dom.window, doc = w.document;
  opened.push(w);
  await new Promise((r) => w.addEventListener("load", r));
  const p = {
    w, doc, errors, calls, routes: all,
    main: () => doc.getElementById("main").textContent,
    note: () => doc.getElementById("header-note").textContent,
    states: () => doc.getElementById("states").textContent,
    pause: () => doc.getElementById("pause-maya"),
    button: (text) => [...doc.querySelectorAll("button")].find((b) => b.textContent.includes(text)),
    count: (key) => calls.filter((c) => c.key === key).length,
    poll: () => w.MA.app.refreshStatus(),
    until: async (fn, what) => {
      const end = Date.now() + 3000;
      while (!fn()) { if (Date.now() > end) throw new Error("timed out: " + (what || fn)); await sleep(10); }
    }
  };
  await p.until(() => { const m = doc.getElementById("main"); return m.getAttribute("data-rendered") && !m.querySelector(".loading"); }, "the first screen");
  return p;
}

// ---- Header: Pause, polls, errors ----

test("the note that Pause can't stop Maya stays through polls, and the button keeps focus", async () => {
  const p = await open();
  p.pause().focus();
  p.pause().click();
  await p.until(() => /can't stop Maya/.test(p.note()));
  await p.poll();
  await p.poll();
  assert.match(p.note(), /can't stop Maya.*team@mayassist\.ai/);
  assert.equal(p.doc.getElementById("header-note").hidden, false);
  assert.equal(p.doc.activeElement.id, "pause-maya");
  p.routes["GET /status"] = () => ok(status("applying"));
  await p.poll();
  assert.equal(p.doc.activeElement.id, "pause-maya", "focus is kept when the button is redrawn");
  p.routes["GET /status"] = () => ok(status("held"));
  await p.poll();
  assert.equal(p.doc.activeElement.id, "main", "a switched-off button hands focus on");
});

test("an older status answer never replaces a newer one", async () => {
  const p = await open({ "POST /maya/pause": () => ok(status("paused")) });
  const old = held(ok(status("running")));
  p.routes["GET /status"] = () => old.wait;
  const first = p.poll();
  p.pause().click();
  await p.until(() => /Paused/.test(p.states()));
  old.go();
  await first;
  assert.match(p.states(), /Paused/, "a poll sent before Pause");

  const slow = held(ok(status("running")));
  p.routes["GET /status"] = () => slow.wait;
  const second = p.poll();
  p.routes["GET /status"] = () => ok(status("restarting"));
  await p.poll();
  slow.go();
  await second;
  assert.match(p.states(), /Restarting/, "a poll overtaken by a later poll");
});

test("a poll sent while Pause is on its way doesn't undo it", async () => {
  const p = await open();
  const pausing = held(ok(status("paused")));
  p.routes["POST /maya/pause"] = () => pausing.wait;
  p.pause().click();
  p.pause().click();
  await p.poll();
  pausing.go();
  await p.until(() => /Paused/.test(p.states()));
  assert.equal(p.count("POST /maya/pause"), 1, "one press, one request");
});

test("Pause without a clear answer: never 'nothing changed', the state is read again, and how else to stop Maya", async () => {
  for (const answer of [() => page(504), () => page(200), lost]) {
    const p = await open({ "POST /maya/pause": answer });
    const before = p.count("GET /status");
    p.pause().click();
    await p.until(() => p.count("GET /status") > before);
    await sleep(20);
    assert.match(p.note(), /can't tell whether that worked.*team@mayassist\.ai/);
    assert.doesNotMatch(p.note(), /[Nn]othing was changed/);
    p.routes["GET /status"] = lost;
    await p.poll();
    assert.match(p.note(), /can't tell whether that worked/, "it stays when the state can't be read either");
    p.routes["GET /status"] = () => ok(status("paused"));
    await p.poll();
    assert.doesNotMatch(p.note(), /can't tell/, "it goes once Maya reads Paused");
  }
});

test("a page instead of data on /session or /status gives an error with Try again, not a blank panel", async () => {
  for (const key of ["GET /session", "GET /status"]) {
    const p = await open({ [key]: () => page(200) });
    assert.match(p.main(), /couldn't read/);
    assert.ok(p.button("Try again"));
    assert.deepEqual(p.errors, []);
  }
});

test("a code the panel doesn't know gets plain words", async () => {
  const p = await open({ "POST /reports": () => err(400, "brand_new_code") }, { hash: "#/reports/new" });
  p.doc.getElementById("r-text").value = "Something";
  p.button("Send report").click();
  await p.until(() => /wasn't accepted, so nothing was changed/.test(p.main()));
  assert.doesNotMatch(p.main(), /brand_new_code/);
});

test("while Maya restarts, the Pause button says that and not that she is held", async () => {
  const p = await open({ "GET /status": () => ok(status("restarting")) });
  assert.equal(p.pause().disabled, true);
  assert.match(p.pause().getAttribute("title"), /restarting/);
});

// ---- Sign-in and sign-out ----

test("a trip to Google that didn't end well is told to an owner who is still signed in", async () => {
  const p = await open({ "GET /support-access": () => ok({ grant: null, audit: [] }) }, { hash: "#/support?signin=cancelled" });
  assert.equal(p.doc.body.getAttribute("data-mode"), "panel");
  assert.match(p.note(), /Sign-in was cancelled/);
  await p.poll();
  assert.match(p.note(), /Sign-in was cancelled/);
  const s = await open({ "GET /session": () => ok(session("setup")), "GET /setup": () => ok(setup("needs_acknowledgement")) }, { query: "?signin=sign_in_failed" });
  assert.equal(s.doc.body.getAttribute("data-mode"), "setup");
  assert.match(s.note(), /Sign-in didn't work/);
  const fine = await open({}, { query: "?signin=ok" });
  assert.equal(fine.note(), "");
});

test("a sign-out that fails says so; one whose answer was lost is checked", async () => {
  const p = await open({ "POST /auth/logout": () => err(400, "bad_request") });
  p.doc.getElementById("sign-out").click();
  await p.until(() => /Signing out didn't work/.test(p.note()));
  assert.equal(p.doc.getElementById("sign-out").disabled, false);
  p.routes["POST /auth/logout"] = () => { p.routes["GET /session"] = () => err(401, "signed_out"); return page(502); };
  p.doc.getElementById("sign-out").click();
  await p.until(() => p.doc.body.getAttribute("data-mode") === "signin");
});

test("the Google button works again when the browser's Back brings the page back", async () => {
  const p = await open({ "GET /session": () => err(401, "signed_out") });
  p.w.MA.app.ctx.api.signIn = () => new Promise(() => {});
  const google = p.doc.getElementById("signin-google");
  google.click();
  assert.equal(google.disabled, true);
  const back = new p.w.Event("pageshow");
  back.persisted = true;
  p.w.dispatchEvent(back);
  assert.equal(google.disabled, false);
  assert.doesNotMatch(p.main(), /Opening Google/);
});

test("a page that wasn't told which server to use refuses to start", async () => {
  const p = await open({}, { html: HTML.replace(MOCK_META, "") });
  assert.match(p.main(), /isn't connected/);
  assert.equal(p.doc.getElementById("signin-google"), null);
  assert.equal(p.pause(), null);
  assert.equal(p.calls.length, 0);
});

// ---- Setup ----

const inSetup = (routes) => Object.assign({ "GET /session": () => ok(session("setup")) }, routes);

test("without a Start step, the owner is told that Maya starts with the link before a code can be asked for", async () => {
  const p = await open(inSetup({ "GET /setup": () => ok(setup("needs_acknowledgement")) }));
  assert.match(p.main(), /Maya starts as soon as WhatsApp is linked/);
  assert.doesNotMatch(p.main(), /stays paused until you start her/);
});

test("once linked, setup waits for Maya to run and then opens the panel", async () => {
  let ready = false;
  const p = await open(inSetup({ "GET /session": () => ok(session(ready ? "ready" : "setup")), "GET /setup": () => ok(setup("linked", { state: "linked" })) }));
  assert.match(p.main(), /Maya is starting/);
  assert.doesNotMatch(p.main(), /isn't ready on the server/);
  p.routes["GET /session"] = lost;
  await sleep(80);
  ready = true;
  p.routes["GET /session"] = () => ok(session("ready"));
  await p.until(() => p.doc.body.getAttribute("data-mode") === "panel" && p.pause());
});

test("no new code can be asked for while one is showing; when it ends, the button is back", async () => {
  let now = setup("code", CODE, { accepted: "2026-12-15T21:00:00Z" });
  const p = await open(inSetup({ "GET /setup": () => ok(now), "GET /setup/whatsapp/pairing": () => ok({ state: now.whatsapp.state, acknowledgedAt: null, pairing: now.whatsapp.pairing }) }));
  assert.match(p.main(), /ABCD-EFGH/);
  assert.match(p.doc.querySelector(".visually-hidden").textContent, /A B C D - E F G H/);
  assert.equal(p.button("code"), undefined);
  p.doc.getElementById("step-whatsapp").focus();
  now = setup("failed", { state: "failed", code: null, reason: "expired" }, { accepted: "2026-12-15T21:00:00Z" });
  await p.until(() => /ran out before it was used/.test(p.main()));
  assert.ok(p.button("Get a linking code"));
  assert.match(p.main(), /The first notice/);
  assert.equal(p.doc.activeElement.id, "step-whatsapp", "the keyboard's place is kept");
});

test("a refused request for a code says why and shows what the server has", async () => {
  const p = await open(inSetup({ "GET /setup": () => ok(setup("ready_to_pair", null, { accepted: "2026-12-15T21:00:00Z" })), "PUT /setup/steps/whatsapp": () => err(409, "busy"),
    "GET /setup/whatsapp/pairing": () => ok({ state: "code", acknowledgedAt: null, pairing: CODE }) }));
  p.routes["GET /setup"] = () => ok(setup("code", CODE));
  p.button("Get a linking code").click();
  await p.until(() => /ABCD-EFGH/.test(p.main()));
  assert.match(p.main(), /can't be asked for just yet/);
});

test("a changed notice is shown and ticked again before it is accepted, and its own version is sent", async () => {
  const second = { version: "n-2", text: "The second notice." };
  const p = await open(inSetup({ "GET /setup": () => ok(setup("ready_to_pair", null, { accepted: "2026-12-15T21:00:00Z" })), "PUT /setup/steps/whatsapp": () => err(409, "notice_changed") }));
  // Even if the server still sends the old acceptance along, the new text has to be ticked.
  p.routes["GET /setup"] = () => ok(setup("ready_to_pair", null, { accepted: "2026-12-15T21:00:00Z", notice: second }));
  p.button("Get a linking code").click();
  await p.until(() => /The second notice/.test(p.main()));
  const sent = () => p.calls.filter((c) => c.key === "PUT /setup/steps/whatsapp").map((c) => c.body.noticeVersion);
  assert.deepEqual(sent(), ["n-1"]);
  assert.equal(p.doc.getElementById("wa-ack").checked, false);
  p.button("Get a linking code").click();
  assert.deepEqual(sent(), ["n-1"], "nothing is sent before the new notice is ticked");
  p.doc.getElementById("wa-ack").click();
  p.button("Get a linking code").click();
  assert.deepEqual(sent(), ["n-1", "n-2"]);
  await sleep(80); // let the answer be drawn before the page is closed
});

test("a code that links at the last moment still opens the panel, whatever the page was told before", async () => {
  const late = [
    setup("failed", { state: "failed", code: null, reason: "expired" }, { accepted: "2026-12-15T21:00:00Z" }),
    setup("not_available", { state: "failed", code: null, reason: "early_access_ended" })
  ];
  for (const now of late) {
    let ready = false;
    const p = await open(inSetup({ "GET /session": () => ok(session(ready ? "ready" : "setup")), "GET /setup": () => ok(now) }));
    p.doc.getElementById("step-whatsapp").click();
    ready = true;
    await p.until(() => p.doc.body.getAttribute("data-mode") === "panel" && p.pause());
  }
});

test("a line that is linked reads as linked even when the notice has changed since", async () => {
  const p = await open(inSetup({ "GET /setup": () => ok(setup("needs_acknowledgement", { state: "linked" })) }));
  assert.match(p.main(), /Maya is starting/);
  assert.equal(p.button("Get a linking code"), undefined);
});

test("the end of a code is spoken, with the reason the server gives", async () => {
  const p = await open(inSetup({ "GET /setup": () => ok(setup("failed", { state: "failed", code: null, reason: "number_not_available" })) }));
  assert.match(p.doc.querySelector(".visually-hidden").textContent, /can't be used for Maya/);
});

test("looking for the code survives a failed request, and stops at sign-out", async () => {
  let now = setup("waiting", { state: "waiting" });
  const p = await open(inSetup({ "GET /setup": () => ok(now), "GET /setup/whatsapp/pairing": lost, "POST /auth/logout": () => ({ ok: true, status: 204 }) }));
  await p.until(() => p.count("GET /setup/whatsapp/pairing") >= 2);
  now = setup("code", CODE);
  p.routes["GET /setup/whatsapp/pairing"] = () => ok({ state: "code", acknowledgedAt: null, pairing: CODE });
  p.routes["GET /setup"] = () => { p.routes["GET /setup"] = () => ok(now); return lost(); };
  await p.until(() => /ABCD-EFGH/.test(p.main()));
  p.doc.getElementById("sign-out").click();
  await p.until(() => p.doc.body.getAttribute("data-mode") === "signin");
  await sleep(50);
  const after = p.count("GET /setup/whatsapp/pairing");
  await sleep(120);
  assert.equal(p.count("GET /setup/whatsapp/pairing"), after);
});

test("an answer lost while asking for a code: the page shows what the server has", async () => {
  const p = await open(inSetup({ "GET /setup": () => ok(setup("ready_to_pair", null, { accepted: "2026-12-15T21:00:00Z" })), "PUT /setup/steps/whatsapp": lost,
    "GET /setup/whatsapp/pairing": () => ok({ state: "waiting", acknowledgedAt: null, pairing: { state: "waiting" } }) }));
  p.routes["GET /setup"] = () => ok(setup("waiting", { state: "waiting" }));
  p.button("Get a linking code").click();
  await p.until(() => /Asking Maya's phone/.test(p.main()));
  assert.match(p.main(), /can't tell whether that went through/);
});

test("the phone step sends + and digits, and refuses a (0)", async () => {
  const p = await open(inSetup({ "GET /setup": () => ok(setup("needs_acknowledgement")), "PUT /setup/steps/phone": () => err(409, "number_not_available") }));
  p.doc.getElementById("step-phone").click();
  p.doc.getElementById("maya-number").value = "+972 (0)50-123-4567";
  p.doc.getElementById("owner-number").value = String.fromCharCode(0x202a) + "+972 50-765-4321" + String.fromCharCode(0x202c);
  p.button("Save and continue").click();
  assert.equal(p.count("PUT /setup/steps/phone"), 0);
  p.doc.getElementById("maya-number").value = "+972 (50) 123-4567";
  p.button("Save and continue").click();
  await p.until(() => /can't be used for Maya/.test(p.main()));
  assert.deepEqual(p.calls.filter((c) => c.key === "PUT /setup/steps/phone")[0].body, { mayaNumber: "+972501234567", ownerNumber: "+972507654321", kind: "esim" });
});

// ---- Settings, support and reports ----

test("deleting data asks once more in the page, sends once, and offers a fresh sign-in when asked for one", async () => {
  const answer = held(err(401, "step_up_required"));
  const p = await open({ "POST /data/delete": () => answer.wait }, { hash: "#/settings" });
  p.button("Delete my data").click();
  assert.equal(p.count("POST /data/delete"), 0);
  assert.equal(p.doc.activeElement.textContent, "Cancel");
  p.button("Cancel").click();
  assert.equal(p.doc.activeElement.textContent, "Delete my data");
  p.button("Delete my data").click();
  const yes = p.button("Yes, delete my data");
  yes.click();
  yes.click();
  assert.equal(yes.disabled, true);
  assert.equal(p.count("POST /data/delete"), 1);
  answer.go();
  await p.until(() => p.button("Sign in again"));
  const trips = [];
  p.w.MA.app.ctx.api.signIn = (who, opts) => { trips.push(opts); return new Promise(() => {}); };
  p.button("Sign in again").click();
  assert.equal(trips[0].stepUp, true);
  assert.equal(trips[0].returnTo, "/#/settings");
});

test("an export is asked for once at a time", async () => {
  const answer = held(ok({}, 202));
  const p = await open({ "POST /data/export": () => answer.wait }, { hash: "#/settings" });
  const b = p.button("Request an export");
  b.click();
  b.click();
  assert.equal(b.disabled, true);
  assert.equal(p.count("POST /data/export"), 1);
  answer.go();
  await p.until(() => /Requested/.test(p.main()));
});

test("a report is sent once, and one whose answer was lost points to the list", async () => {
  const answer = held(page(504));
  const p = await open({ "POST /reports": () => answer.wait }, { hash: "#/reports/new" });
  p.doc.getElementById("r-text").value = "Something";
  const form = p.doc.querySelector("#main form");
  form.dispatchEvent(new p.w.Event("submit", { cancelable: true }));
  form.dispatchEvent(new p.w.Event("submit", { cancelable: true }));
  assert.equal(p.count("POST /reports"), 1);
  answer.go();
  await p.until(() => /can't tell whether your report arrived/.test(p.main()));
  assert.ok(p.doc.querySelector('.form-error a[href="#/reports"]'));
  assert.equal(p.button("Send report").disabled, false);
});

test("support access whose answer was lost shows what the server has now", async () => {
  const grant = { grantedAt: "2026-12-15T21:00:00Z", until: "2026-12-16T21:00:00Z" };
  const p = await open({ "GET /support-access": () => ok({ grant: null, audit: [] }), "POST /support-access": () => page(500) }, { hash: "#/support" });
  p.routes["GET /support-access"] = () => ok({ grant, audit: [] });
  p.button("Allow for 24 hours").click();
  await p.until(() => p.button("Revoke now"));
  assert.match(p.main(), /can't tell whether that went through/);
});
