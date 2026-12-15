// The panel with its REAL client (http.js) against a fake server that answers like mayassist-server's control
// plane as built (src/maya_control/app.py and status.py at 822eee6, signed_out and skills/updates from 0437e18): session, status, connections, reports and
// support access are built; everything else answers 501 not_built. This checks the panel copes with what
// exists today. It is a copy of the server's shapes, so it goes stale if the server changes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");

const FILE = path.join(__dirname, "..", "app", "index.html");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const opened = [];
test.afterEach(() => { while (opened.length) opened.pop().close(); });

function fakeServer(state) {
  const calls = [];
  const json = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
  const err = (status, code, message) => json(status, { error: { code, message: message || code } });
  const fetch = (url, init) => {
    const method = (init && init.method) || "GET";
    const p = url.replace(/^\/api\/v1/, "").split("?")[0];
    calls.push(method + " " + p);
    if (method !== "GET" && init.headers["X-Mayassist-CSRF"] !== "1") return err(403, "http_403");
    if (p === "/auth/logout") { state.signedIn = false; return Promise.resolve({ ok: true, status: 204, json: () => Promise.resolve(null) }); }
    if (!state.signedIn) return err(401, "signed_out", "not signed in");
    if (method === "GET" && p === "/session") return json(200, Object.assign({ owner: { displayName: "Test Owner", email: "owner@example.com" }, timeZone: "Asia/Jerusalem" },
      state.setup ? { account: { state: "setup" } } : {}));
    if (state.setup && method === "GET" && p === "/setup") return json(200, state.setup);
    if (state.setup && method === "GET" && p === "/setup/whatsapp/pairing") return json(200, { state: state.setup.whatsapp.state, acknowledgedAt: null, pairing: null });
    if (state.setup && method === "PUT" && p === "/setup/steps/whatsapp") {
      state.sent = JSON.parse(init.body);
      return state.sent.noticeVersion === "early-1" ? json(200, state.setup) : err(409, "notice_changed");
    }
    if (method === "GET" && p === "/status") return json(200, state.status);
    if (method === "GET" && p === "/connections") return json(200, {
      whatsapp: { state: state.status.whatsapp.state, number: null, since: state.status.whatsapp.since },
      google: { state: "configured", account: null, scopes: [], checkedAt: state.status.lastHeardAt } });
    if (method === "GET" && p === "/reports") return json(200, []);
    if (method === "GET" && p === "/support-access") return json(200, { grant: null, audit: [{ at: "2026-12-15T20:00:00Z", who: "owner@example.com", what: "signed in" }] });
    if (method === "GET" && p === "/skills") return json(200, [{ id: "booking", name: "Booking meetings", summary: "Books meetings.", state: "on", uses: [] }]);
    if (method === "GET" && p === "/updates") return json(200, { current: null, next: null, history: [] });
    if (method === "POST" && p === "/support-access") return state.fresh ? json(200, { grant: null, audit: [] }) : err(401, "step_up_required");
    const notBuilt = ["POST /maya/pause", "POST /maya/resume", "GET /needs-you", "GET /activity", "GET /people", "GET /profile", "GET /proposals"];
    if (notBuilt.includes(method + " " + p) || /^GET \/people\//.test(method + " " + p)) return err(501, "not_built", "not built yet");
    return err(404, "not_found");
  };
  return { fetch, calls };
}

async function openReal(hash, state, url) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(e.message));
  const html = fs.readFileSync(FILE, "utf8").replace('<meta name="mayassist-api" content="mock">', '<meta name="mayassist-api" content="http">');
  assert.ok(html.includes('content="http"'), "the test could switch the panel to the real client");
  const server = fakeServer(state);
  const dom = new JSDOM(html, {
    runScripts: "dangerously", resources: "usable", url: "file://" + FILE + (url || "") + hash, virtualConsole: vc,
    beforeParse(w) { w.fetch = server.fetch; }
  });
  opened.push(dom.window);
  await new Promise((r) => dom.window.addEventListener("load", r));
  const end = Date.now() + 3000;
  while (Date.now() < end) {
    const m = dom.window.document.getElementById("main");
    if (m && m.getAttribute("data-rendered") && !m.querySelector(".loading")) break;
    await sleep(15);
  }
  return { w: dom.window, doc: dom.window.document, errors, server };
}

const running = (heard) => ({
  readAt: "2026-12-15T21:00:00Z", timeZone: "Asia/Jerusalem", lastHeardAt: heard,
  maya: { state: "running", since: "2026-12-15T20:00:00Z", reason: null, applying: null },
  whatsapp: { state: "linked", since: null }
});

test("signed out on the built server: the sign-in screen, not an error", async () => {
  const p = await openReal("#/home", { signedIn: false, status: running("2026-12-15T21:00:00Z") });
  assert.equal(p.doc.body.getAttribute("data-mode"), "signin");
  assert.ok(p.doc.getElementById("signin-google"));
  assert.equal(p.doc.querySelector("fieldset"), null, "no made-up preview choices against a real server");
  assert.deepEqual(p.errors, []);
});

test("Home on the built server: what isn't built says so, the rest shows", async () => {
  const p = await openReal("#/home", { signedIn: true, status: running("2026-12-15T21:00:00Z") });
  assert.equal(p.doc.body.getAttribute("data-mode"), "panel");
  const main = p.doc.getElementById("main").textContent;
  assert.match(main, /Test Owner/);
  assert.match(main, /isn't ready on the server yet/);
  assert.doesNotMatch(main, /Something went wrong/);
  assert.match(p.doc.getElementById("states").textContent, /Running/);
  assert.deepEqual(p.errors, []);
});

test("Pause on the built server says how else to stop Maya", async () => {
  const p = await openReal("#/home", { signedIn: true, status: running("2026-12-15T21:00:00Z") });
  p.doc.getElementById("pause-maya").click();
  await sleep(50);
  const note = p.doc.getElementById("header-note") || p.doc.body;
  assert.match(note.textContent, /this button can't stop Maya/);
  assert.match(note.textContent, /team@mayassist\.ai/);
  assert.doesNotMatch(note.textContent, /placeholder/);
});

test("held and never heard from: words from the server's codes", async () => {
  const held = running("2026-12-15T21:00:00Z");
  held.maya = { state: "held", since: "2026-12-15T20:00:00Z", reason: { code: "not_linked" }, applying: null };
  held.whatsapp = { state: "not_linked", since: null };
  let p = await openReal("#/connections", { signedIn: true, status: held });
  assert.match(p.doc.body.textContent, /isn't answering anyone until her WhatsApp is linked/);
  assert.match(p.doc.getElementById("main").textContent, /Set up/); // Google "configured"
  const never = { readAt: "2026-12-15T21:00:00Z", timeZone: "Asia/Jerusalem", lastHeardAt: null,
    maya: { state: "unreachable", since: null, reason: null, applying: null }, whatsapp: { state: "unknown", since: null } };
  p = await openReal("#/home", { signedIn: true, status: never });
  assert.match(p.doc.body.textContent, /hasn't heard from Maya yet/);
  assert.deepEqual(p.errors, []);
});

test("support access asks for a fresh sign-in when the server wants one", async () => {
  const p = await openReal("#/support", { signedIn: true, status: running("2026-12-15T21:00:00Z"), fresh: false });
  const grant = [...p.doc.querySelectorAll("#main button")].find((b) => /24/.test(b.textContent));
  grant.click();
  await sleep(50);
  const again = [...p.doc.querySelectorAll("#main button")].find((b) => b.textContent === "Sign in again");
  assert.ok(again, "a Sign in again button");
  const asked = [];
  p.w.MA.app.ctx.api.signIn = (provider, opts) => { asked.push([provider, opts]); return new Promise(() => {}); };
  again.click();
  assert.deepEqual(JSON.parse(JSON.stringify(asked)), [["google", { stepUp: true, returnTo: "/#/support" }]]);
});

test("back from Google with ?signin=not_invited on the built server", async () => {
  const p = await openReal("#/home", { signedIn: false, status: running(null) }, "?signin=not_invited");
  assert.match(p.doc.getElementById("main").textContent, /isn't part of the pilot/);
});

test("back from Google into a hash route: ?signin= inside the hash is read too", async () => {
  const p = await openReal("#/support?signin=step_up_required", { signedIn: false, status: running(null) });
  assert.match(p.doc.getElementById("main").textContent, /sign in again to confirm/i);
});

test("Skills and updates on the built server, before Maya reports a version", async () => {
  const p = await openReal("#/skills", { signedIn: true, status: running("2026-12-15T21:00:00Z") });
  const main = p.doc.getElementById("main").textContent;
  assert.match(main, /Booking meetings/);
  assert.match(main, /hasn't heard which version/);
  assert.deepEqual(p.errors, []);
});

// GET /setup as mayassist-server builds it (src/maya_control/setup.py setup_out, 365e3fd): only the phone and
// WhatsApp steps are built. /session has no account.state yet; the test adds it (asked of the server).
const SERVER_NOTICE = require("../app/js/api/mock-data.js").WA_NOTICE;
function serverSetup(waState) {
  const ids = [["about", false], ["maya", false], ["phone", false], ["whatsapp", false], ["google", true], ["people", true], ["test", false]];
  return {
    steps: ids.map(([id, optional]) => ({ id, state: id === "phone" ? "done" : "todo", optional })),
    notBuilt: ["about", "maya", "google", "people", "test", "start"],
    about: null, maya: null,
    phone: { mayaNumber: "+15555550100", ownerNumber: "+15555550199", kind: "spare_phone" },
    whatsapp: { state: waState, acknowledgedAt: null, pairing: null, available: waState !== "not_available",
      linkKind: "whatsapp_unofficial", notice: { version: "early-1", text: SERVER_NOTICE.text } },
    google: { state: "not_connected", account: null, scopes: [] },
    people: [], tiers: [], test: null, canStart: false, started: false
  };
}

test("setup on the built server: the WhatsApp step shows the server's notice and sends its version", async () => {
  const state = { signedIn: true, status: running(null), setup: serverSetup("needs_acknowledgement") };
  const p = await openReal("#/home", state);
  assert.equal(p.doc.body.getAttribute("data-mode"), "setup");
  assert.match(p.doc.getElementById("setup-step-title").textContent, /WhatsApp/, "the not-built steps are passed by");
  const notice = p.doc.querySelector(".notice");
  assert.ok(notice.textContent.includes(SERVER_NOTICE.text), "the notice is the server's text as it is");
  assert.match(notice.textContent, /early-1/);
  const getCode = [...p.doc.querySelectorAll("button")].find((b) => /linking code/.test(b.textContent));
  getCode.click();
  assert.equal(state.sent, undefined, "nothing is sent before the box is ticked");
  p.doc.getElementById("wa-ack").click();
  getCode.click();
  await sleep(50);
  assert.deepEqual(state.sent, { acknowledge: true, noticeVersion: "early-1" });
  assert.deepEqual(p.errors, []);
});

test("setup on the built server: an owner not on the early-access list is told so", async () => {
  const p = await openReal("#/home", { signedIn: true, status: running(null), setup: serverSetup("not_available") });
  const main = p.doc.getElementById("main").textContent;
  assert.match(main, /early access/);
  assert.equal(p.doc.getElementById("wa-ack"), null);
  assert.deepEqual(p.errors, []);
});

test("setup on the built server: a step the server hasn't built says so", async () => {
  const p = await openReal("#/home", { signedIn: true, status: running(null), setup: serverSetup("needs_acknowledgement") });
  const about = [...p.doc.querySelectorAll(".step-link")].find((b) => /About you/.test(b.textContent));
  about.click();
  assert.match(p.doc.getElementById("main").textContent, /isn't ready on the server yet/);
  assert.deepEqual(p.errors, []);
});
