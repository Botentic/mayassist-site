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
  const mock = MA.api.createMockApi({ latency: 0, auth: "owner", storage: null });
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
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ maya: { state: "running" }, whatsapp: { state: "linked" } }) });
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
  const api = MA.api.createMockApi({ latency: 0, auth: "owner", storage: null, timers: { set: (fn) => queue.push(fn) } });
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

// ---- Sign-in and setup (made-up backend and the real client) ----

test("signed out, every method but sign-in answers signed_out", async () => {
  const api = MA.api.createMockApi({ latency: 0, storage: null });
  assert.deepEqual(await api.getAuth(), { signedIn: false, providers: ["google"] });
  await assert.rejects(api.getStatus(), (e) => e.code === "signed_out");
  await assert.rejects(api.listSkills(), (e) => e.code === "signed_out");
  await assert.rejects(api.signIn("facebook"), (e) => e.code === "provider_unknown");
  const auth = await api.signIn("google");
  assert.equal(auth.signedIn, true);
  assert.equal(auth.account.state, "ready");
  assert.match(auth.user.email, /@example\.com$/);
  await api.getStatus();
  await api.signOut();
  await assert.rejects(api.getStatus(), (e) => e.code === "signed_out");
});

test("a new owner's setup checks each step and keeps Maya paused until Start", async () => {
  const api = MA.api.createMockApi({ latency: 0, storage: null, pairMs: 0 });
  api.preview.setWho("setup");
  assert.equal((await api.signIn("google")).account.state, "setup");
  assert.equal((await api.getStatus()).maya.state, "paused");
  await assert.rejects(api.saveSetupStep("whatsapp", { acknowledge: true }), (e) => e.code === "step_order");
  await assert.rejects(api.saveSetupStep("phone", { mayaNumber: "+999 555 0100", ownerNumber: "+999 555 0100", kind: "esim" }), (e) => e.code === "numbers_same");
  await assert.rejects(api.saveSetupStep("about", { timeZone: "Mars/Olympus" }), (e) => e.code === "tz_unknown");
  await assert.rejects(api.startMaya(), (e) => e.code === "setup_incomplete");
  await api.saveSetupStep("about", { name: "Robin Example", calledAs: "Robin", language: "en", timeZone: "Europe/London", workingHours: { start: "08:00", end: "16:00" } });
  await api.saveSetupStep("maya", { nameWithOthers: "Maya", tone: "brief" });
  await api.saveSetupStep("phone", { mayaNumber: "+999 555 0100", ownerNumber: "+999 555 0199", kind: "spare_phone" });
  const notice = (await api.getSetup()).whatsapp.notice;
  assert.match(notice.text, /^Sample notice for the preview/);
  await assert.rejects(api.saveSetupStep("whatsapp", { acknowledge: true, noticeVersion: "draft-1" }), (e) => e.code === "notice_changed");
  let s = await api.saveSetupStep("whatsapp", { acknowledge: true, noticeVersion: notice.version });
  assert.equal(s.whatsapp.pairing.code, "FAKE-1234");
  await assert.rejects(api.saveSetupStep("whatsapp", { acknowledge: true, noticeVersion: notice.version }), (e) => e.code === "already_linked" || e.code === "busy");
  assert.equal((await api.getPairing()).state, "linked");
  await assert.rejects(api.saveSetupStep("people", { people: [{ name: "Sam", phone: "12", tier: 3 }] }), (e) => e.code === "phone_invalid");
  await api.saveSetupStep("people", { people: [{ name: "Sam Test", phone: "+999 555 0111", tier: 3 }] });
  await api.saveSetupStep("google", { skip: true });
  s = await api.saveSetupStep("test", {});
  assert.ok(s.test.sentAt);
  assert.equal(s.canStart, true);
  assert.equal((await api.startMaya()).account.state, "ready");
  assert.equal((await api.getStatus()).maya.state, "running");
  assert.equal((await api.listPeople())[0].name, "Sam Test");
});

test("the real client starts sign-in as a full-page trip and treats the server's 401 as signed out", async () => {
  const went = [];
  const fetch = (url) => Promise.resolve(url.endsWith("/session")
    ? { ok: false, status: 401, json: () => Promise.resolve({ error: { code: "http_401", message: "not signed in" } }) }
    : { ok: true, status: 200, json: () => Promise.resolve({}) });
  const http = MA.api.createHttpApi({ fetch, navigate: (u) => went.push(u) });
  http.signIn("google", { returnTo: "/#/people/p 2" });
  http.connectGoogle({ returnTo: "/#/home" });
  http.signIn("google", { stepUp: true });
  assert.deepEqual(went, [
    "/api/v1/auth/google/start?returnTo=%2F%23%2Fpeople%2Fp%202",
    "/api/v1/connections/google/start?returnTo=%2F%23%2Fhome",
    "/api/v1/auth/google/start?returnTo=%2F&stepUp=1"
  ]);
  assert.deepEqual(await http.getAuth(), { signedIn: false, providers: ["google"] });
  await assert.rejects(http.getSession(), (e) => e.code === "signed_out" && e.status === 401);
  await assert.rejects(http.signIn("myspace"), (e) => e.code === "provider_unknown");
});

// ---- Answers that are missing, broken or late (the real client) ----

const answers = (status, body) => ({ ok: status < 400, status, json: () => body === undefined ? Promise.reject(new SyntaxError("not JSON")) : Promise.resolve(body) });
const client = (res, more) => MA.api.createHttpApi(Object.assign({ fetch: () => Promise.resolve(res) }, more));
const failed = (promise) => promise.then(() => assert.fail("should have failed"), (e) => e);

test("a 200 that isn't the JSON the call needs is an error, not an empty answer", async () => {
  for (const res of [answers(200), answers(200, null), answers(200, "hello"), answers(200, {})]) {
    for (const m of ["getAuth", "getSession", "getStatus", "pause", "resume"]) {
      assert.equal((await failed(client(res)[m]())).code, "bad_answer", m);
    }
  }
  assert.equal((await failed(client(answers(200)).listReports())).code, "bad_answer");
  assert.equal(await client({ ok: true, status: 204 }).signOut(), null);
});

test("a write without a clear answer is uncertain; a refusal and a read are not", async () => {
  const lost = MA.api.createHttpApi({ fetch: () => Promise.reject(new Error("offline")) });
  assert.equal((await failed(lost.pause())).uncertain, true);
  assert.equal((await failed(lost.getStatus())).uncertain, false);
  assert.equal((await failed(client(answers(504)).pause())).uncertain, true);
  assert.equal((await failed(client(answers(503, { error: { code: "unreachable" } })).pause())).uncertain, true);
  assert.equal((await failed(client(answers(200)).pause())).uncertain, true);
  assert.equal((await failed(client(answers(501, { error: { code: "not_built" } })).pause())).uncertain, false);
  assert.equal((await failed(client(answers(409, { error: { code: "busy" } })).pause())).uncertain, false);
});

test("a call with no answer ends by itself, and is uncertain for a write", async () => {
  let aborted = 0;
  const fetch = (url, init) => { init.signal.addEventListener("abort", () => { aborted += 1; }); return new Promise(() => {}); };
  const slow = MA.api.createHttpApi({ fetch, timeoutMs: 20 });
  const read = await failed(slow.getStatus());
  assert.equal(read.code, "timeout");
  assert.equal(read.uncertain, false);
  assert.equal((await failed(slow.pause())).uncertain, true);
  assert.equal(aborted, 2);
});

test("made-up data never runs by accident", () => {
  const page = (api, preview) => ({ querySelector: (s) => {
    const v = s.includes("mayassist-api") ? api : preview;
    return v === undefined ? null : { getAttribute: () => v };
  } });
  const at = (loc, doc) => {
    const had = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", { value: loc, configurable: true, writable: true });
    const fetchWas = globalThis.fetch;
    try { const got = MA.api.choose(doc); return got && got.kind; } finally {
      globalThis.fetch = fetchWas;
      if (had) Object.defineProperty(globalThis, "location", had); else delete globalThis.location;
    }
  };
  const disk = { protocol: "file:", hostname: "" }, here = { protocol: "http:", hostname: "127.0.0.1" };
  const web = { protocol: "https:", hostname: "panel.example.com" };
  assert.equal(at(disk, page("mock")), "mock");
  assert.equal(at(here, page("mock")), "mock");
  assert.equal(at({ protocol: "http:", hostname: "localhost" }, page("mock")), "mock");
  assert.equal(at(web, page("mock")), null);
  assert.equal(at({ protocol: "https:", hostname: "localhost.example.com" }, page("mock")), null);
  assert.equal(at(web, page("mock", "allow")), "mock");
  assert.equal(at(web, page("mock", "")), null);
  for (const loc of [disk, here, web]) {
    assert.equal(at(loc, page(undefined)), null, "a missing choice is not a choice of made-up data");
    assert.equal(at(loc, page("htp")), null);
    assert.equal(at(loc, page("http")), "http");
  }
});

test("phone numbers: separators and hidden marks are dropped, doubtful ones are refused", () => {
  const mark = String.fromCharCode(0x202a), end = String.fromCharCode(0x202c), lrm = String.fromCharCode(0x200e);
  for (const typed of ["+972501234567", "+972 50-123-4567", "+972 (50) 123.4567", "00972501234567", mark + "+972 50-123-4567" + end, lrm + "+972501234567"]) {
    assert.equal(MA.format.phone(typed), "+972501234567", typed);
  }
  for (const typed of ["", "0501234567", "+972 (0)50 123 4567", "+972 0501234567", "+97 2", "+12345678901234567", "call me"]) {
    assert.equal(MA.format.phone(typed), "", typed);
  }
  assert.equal(MA.format.phone("+39 06 1234 5678"), "+390612345678", "a 0 belongs there in Italy");
});
