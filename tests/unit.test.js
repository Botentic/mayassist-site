// Unit tests for the panel's pure parts: text direction helpers, the catalogue, and the API layer.
const test = require("node:test");
const assert = require("node:assert/strict");
const MA = require("./load")();

const RLO = String.fromCharCode(0x202e);
const LRI = String.fromCharCode(0x2066);

test("names lose direction-control characters for display, and say so", () => {
  const r = MA.dom.cleanName("Eve" + RLO + "gnp.exe");
  assert.equal(r.shown, "Evegnp.exe");
  assert.equal(r.hadControls, true);
  assert.deepEqual(MA.dom.cleanName("דנה כהן"), { shown: "דנה כהן", hadControls: false });
});

test("free text shows direction-control characters as visible markers", () => {
  assert.equal(MA.dom.markControls("a" + RLO + "b" + LRI), "a[U+202E]b[U+2066]");
  assert.equal(MA.dom.hasControls("plain"), false);
  assert.equal(MA.dom.hasControls("x" + LRI), true);
});

test("the catalogue keeps user values as separate parts and flags missing keys", () => {
  const node = { nodeType: 1 };
  const parts = MA.tp("home.title", { greeting: "Good morning", name: node });
  assert.deepEqual(parts, ["Good morning", ", ", node]);
  assert.match(MA.t("no.such.key"), /no\.such\.key/);
  assert.throws(() => MA.t("home.title", { greeting: "Hi", name: node }));
});

test("every catalogue string avoids exclamation marks (the design's voice rule)", () => {
  for (const [k, v] of Object.entries(MA.strings)) assert.ok(!v.includes("!"), k);
});

test("the made-up and the real backend expose exactly the contract's methods", () => {
  const mock = MA.api.createMockApi({ latency: 0 });
  const http = MA.api.createHttpApi({ fetch: () => Promise.reject(new Error("no network in tests")) });
  for (const m of MA.api.METHODS) {
    assert.equal(typeof mock[m], "function", "mock." + m);
    assert.equal(typeof http[m], "function", "http." + m);
  }
  const extra = Object.keys(http).filter((k) => k !== "kind" && !MA.api.METHODS.includes(k));
  assert.deepEqual(extra, []);
});

test("the real client calls the paths in app/API.md and turns errors into ApiError", async () => {
  const calls = [];
  const fetch = (url, init) => {
    calls.push([init.method, url, init.headers["X-Mayassist-CSRF"] || ""]);
    if (url.endsWith("/approve")) return Promise.resolve({ ok: false, status: 409, json: () => Promise.resolve({ error: { code: "busy" } }) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
  };
  const http = MA.api.createHttpApi({ fetch, base: "/api/v1" });
  await http.getStatus();
  await http.listActivity({ personId: "p 1", days: 7 });
  await http.pause();
  await assert.rejects(http.approve("c3"), (e) => e instanceof MA.api.ApiError && e.code === "busy" && e.status === 409);
  assert.deepEqual(calls, [
    ["GET", "/api/v1/status", ""],
    ["GET", "/api/v1/activity?personId=p%201&days=7", ""],
    ["POST", "/api/v1/maya/pause", "1"],
    ["POST", "/api/v1/proposals/c3/approve", "1"]
  ]);
});

// A made-up backend whose timers we run by hand, so the restart is instant and predictable.
function manualMock() {
  const queue = [];
  const api = MA.api.createMockApi({ latency: 0, timers: { set: (fn) => queue.push(fn) } });
  api.flush = () => { for (const fn of queue.splice(0)) fn(); }; // runs what is due now, not what that schedules
  return api;
}

test("Pause is instant and Resume brings Maya back", async () => {
  const api = manualMock();
  assert.equal((await api.pause()).maya.state, "paused");
  assert.equal((await api.resume()).maya.state, "running");
});

test("a good change is checked, applied with a restart, and recorded", async () => {
  const api = manualMock();
  const p = await api.propose({ changes: [{ path: "about.calledAs", to: "Alex" }], approveNow: true });
  assert.equal(p.status, "checking");
  assert.equal(p.changes[0].from, "Mr. Sample");
  api.flush(); // the check
  assert.equal((await api.getStatus()).maya.state, "applying");
  api.flush(); // the restart
  const done = await api.getProposal(p.id);
  assert.equal(done.status, "applied");
  assert.equal((await api.getProfile()).about.calledAs, "Alex");
  assert.equal((await api.getStatus()).maya.state, "running");
});

test("a broken change is refused at the check and changes nothing", async () => {
  const api = manualMock();
  const p = await api.propose({ changes: [{ path: "about.timeZone", to: "Mars/Olympus" }], approveNow: true });
  api.flush();
  const after = await api.getProposal(p.id);
  assert.equal(after.status, "check_failed");
  assert.equal(after.check.code, "tz_unknown");
  assert.equal((await api.getProfile()).about.timeZone, "Asia/Jerusalem");
  const hours = await api.propose({ changes: [{ path: "about.workingHours.start", to: "19:00" }] });
  api.flush();
  assert.equal((await api.getProposal(hours.id)).check.code, "hours_order");
});

test("a change Maya can't start with is rolled back by itself and says why", async () => {
  const api = manualMock();
  api.preview.setFailNextApply(true);
  const p = await api.propose({ changes: [{ path: "maya.tone", to: "formal" }], approveNow: true });
  api.flush(); api.flush();
  const after = await api.getProposal(p.id);
  assert.equal(after.status, "rolled_back");
  assert.equal(after.rollback.code, "startup_refused");
  assert.equal((await api.getProfile()).maya.tone, "warm");
  assert.equal((await api.getStatus()).maya.state, "running");
});

test("the AI-disclosure line is locked", async () => {
  const api = manualMock();
  await assert.rejects(api.propose({ changes: [{ path: "maya.disclosure", to: "I'm a person" }] }), (e) => e.code === "locked");
});

test("support's waiting change needs the owner's approval, and can be rolled back", async () => {
  const api = manualMock();
  const before = await api.getProposal("c3");
  assert.equal(before.status, "waiting");
  await api.approve("c3");
  api.flush();
  assert.equal((await api.getProfile()).about.workingHours.end, "17:00");
  const back = await api.rollBack("c3");
  api.flush(); api.flush();
  assert.equal((await api.getProposal(back.id)).status, "applied");
  assert.equal((await api.getProfile()).about.workingHours.end, "18:00");
});

test("nothing can be approved while Maya is held, and Pause is refused then too", async () => {
  const api = manualMock();
  api.preview.setMaya("held-whatsapp");
  const s = await api.getStatus();
  assert.equal(s.maya.state, "held");
  assert.equal(s.whatsapp.state, "down");
  await assert.rejects(api.approve("c3"), (e) => e.code === "maya_held");
  await assert.rejects(api.pause(), (e) => e.code === "maya_held");
});

test("when Maya can't be reached, the last known state and time are kept", async () => {
  const api = manualMock();
  api.preview.setMaya("unreachable");
  const s = await api.getStatus();
  assert.equal(s.maya.state, "unreachable");
  assert.equal(s.lastKnown.state, "running");
  assert.ok(Date.parse(s.lastHeardAt) < Date.now() - 60000);
});

test("made-up people use the +999 test range and example.com", () => {
  const db = MA.mockData.build();
  assert.equal(db.fake, true);
  for (const p of db.people) assert.match(p.phone, /^\+999 /);
  assert.match(db.owner.email, /@example\.com$/);
});
