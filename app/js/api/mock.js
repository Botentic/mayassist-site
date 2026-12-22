/* Mayassist panel: a MADE-UP backend that runs in the browser, for the preview.
 * It follows the same contract as http.js (see contract.js and app/API.md), so swapping it for the real
 * server is a one-line change in index.html (js/api/index.js says where this one may run). It also simulates what the server design says owners will
 * see: a restart to apply a change, a refused change rolled back by itself, Held and Can't reach.
 * In the preview, a restart takes a few seconds; the real one can take up to 10 minutes. */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};
  var api = MA.api;

  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function nowIso() { return new Date().toISOString(); }
  var BIDI = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/;

  function zoneOk(tz) {
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch (e) { return false; }
  }
  function clockOk(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || "")); }

  /** What the server's check would refuse. Codes are the same ones the server is asked to return. */
  function checkChanges(profile, changes) {
    var next = clone(profile);
    for (var i = 0; i < changes.length; i++) {
      var c = changes[i];
      var rule = api.EDITABLE[c.path];
      var v = c.to;
      if (rule.kind === "text") {
        if (typeof v !== "string" || !v.trim()) return "value_empty";
        if (v.length > rule.max) return "value_too_long";
        if (BIDI.test(v)) return "value_has_controls";
      } else if (rule.kind === "zone") {
        if (!zoneOk(v)) return "tz_unknown";
      } else if (rule.kind === "clock") {
        if (!clockOk(v)) return "clock_invalid";
      } else if (rule.kind === "choice") {
        if (rule.options.indexOf(v) < 0) return "choice_unknown";
      }
      api.setPath(next, c.path, v);
    }
    var wh = next.about.workingHours;
    if (wh.start >= wh.end) return "hours_order";
    return null;
  }

  var STORE_KEY = "mayassist-preview-auth";
  function tabStorage() {
    try { var st = root.sessionStorage; st.getItem(STORE_KEY); return st; } catch (e) { return null; }
  }
  function readStored(st) {
    if (!st) return null;
    try { var v = st.getItem(STORE_KEY); return v === "owner" || v === "setup" ? v : null; } catch (e) { return null; }
  }

  function createMockApi(options) {
    options = options || {};
    var latency = options.latency === undefined ? 250 : options.latency;
    var applyMs = options.applyMs === undefined ? 6000 : options.applyMs;
    var checkMs = options.checkMs === undefined ? 900 : options.checkMs;
    var timers = options.timers || { set: function (f, ms) { return setTimeout(f, ms); } };

    var pairMs = options.pairMs === undefined ? 5000 : options.pairMs;

    // Sign-in state. The preview keeps it for this browser tab only, so a reload doesn't sign you out.
    var store = options.storage !== undefined ? options.storage : tabStorage();
    var auth = { state: options.auth || readStored(store) || "signed_out", who: "owner" };
    var db = MA.mockData.build(options.now, { fresh: auth.state === "setup" });
    var flags = { failNextApply: false, unreachable: false, lastKnown: null };
    var seq = 4;
    function remember() { if (store) { try { store.setItem(STORE_KEY, auth.state); } catch (e) { /* the preview works without it */ } } }

    function respond(value) {
      var out = clone(value);
      if (!latency) return Promise.resolve(out);
      return new Promise(function (resolve) { timers.set(function () { resolve(out); }, latency * (0.6 + Math.random() * 0.8)); });
    }
    function fail(code, message) {
      var err = new api.ApiError(code, message);
      if (!latency) return Promise.reject(err);
      return new Promise(function (_, reject) { timers.set(function () { reject(err); }, latency); });
    }
    function personRef(id) {
      var p = db.people.filter(function (x) { return x.id === id; })[0];
      return p ? { id: p.id, name: p.name } : { id: id, name: "" };
    }
    function tierOf(level) {
      var t = db.tiers.filter(function (x) { return x.level === level; })[0];
      return { level: level, of: db.tiers.length, phrase: t ? t.phrase : "" };
    }
    function findProposal(id) { return db.proposals.filter(function (p) { return p.id === id; })[0]; }
    function mayaBlocked() {
      if (flags.unreachable) return "unreachable";
      var s = db.status.maya.state;
      if (s === "held") return "maya_held";
      if (s === "applying") return "busy";
      return null;
    }

    function startApply(p) {
      var maya = db.status.maya;
      var before = maya.state;
      p.status = "applying";
      p.applyStartedAt = nowIso();
      maya.state = "applying";
      maya.applying = { proposalId: p.id, startedAt: p.applyStartedAt, resumeAs: before };
      maya.since = p.applyStartedAt;
      timers.set(function () { finishApply(p); }, applyMs);
    }

    function finishApply(p) {
      var maya = db.status.maya;
      var resumeAs = (maya.applying && maya.applying.resumeAs) || "running";
      maya.state = resumeAs === "applying" ? "running" : resumeAs;
      maya.applying = null;
      maya.since = nowIso();
      if (flags.failNextApply) {
        flags.failNextApply = false;
        p.status = "rolled_back";
        p.rollback = { code: "startup_refused", at: nowIso() };
        return;
      }
      p.changes.forEach(function (c) { api.setPath(db.profile, c.path, c.to); });
      db.profile.version += 1;
      p.status = "applied";
      p.appliedAt = nowIso();
      p.version = db.profile.version;
    }

    function setupDone(id) { var v = db.setup.steps[id]; return v === "done" || v === "skipped"; }
    function canStart() {
      return api.SETUP_STEPS.every(function (id) { return api.SETUP_OPTIONAL.indexOf(id) >= 0 || db.setup.steps[id] === "done"; });
    }
    function openingLine() {
      return "Hi, I'm " + db.profile.maya.nameWithOthers + ", an AI assistant working for " + (db.profile.about.calledAs || db.profile.about.name) + ".";
    }
    function linkIfDue() {
      var pr = db.setup.whatsapp.pairing;
      if (!pr || pr.state !== "code") return;
      if (Date.now() - new Date(pr.issuedAt).getTime() < pairMs) return;
      pr.state = "linked";
      db.status.whatsapp = { state: "linked", since: nowIso() };
      db.connections.whatsapp = { state: "linked", number: db.setup.phone.mayaNumber, since: nowIso() };
      db.setup.steps.whatsapp = "done";
    }
    function setupView() {
      linkIfDue();
      var st = db.setup;
      return {
        steps: api.SETUP_STEPS.map(function (id) { return { id: id, state: st.steps[id], optional: api.SETUP_OPTIONAL.indexOf(id) >= 0 }; }),
        about: db.profile.about,
        maya: db.profile.maya,
        phone: st.phone,
        notBuilt: [],
        whatsapp: { state: db.status.whatsapp.state, acknowledgedAt: st.whatsapp.acknowledgedAt, pairing: st.whatsapp.pairing,
          available: true, notice: MA.mockData.WA_NOTICE },
        google: { state: db.connections.google.state, account: db.connections.google.account, scopes: db.connections.google.scopes },
        people: db.people.map(function (p) { return { id: p.id, name: p.name, phone: p.phone, tier: p.tier }; }),
        tiers: db.tiers,
        test: { sentAt: st.test.sentAt, line: openingLine() },
        canStart: canStart(),
        started: st.started
      };
    }
    function authView() {
      if (auth.state === "signed_out") return { signedIn: false, providers: api.PROVIDERS.slice() };
      return {
        signedIn: true,
        provider: "google",
        user: { displayName: db.profile.about.name || db.owner.displayName, email: db.owner.email },
        account: { state: db.setup.started ? "ready" : "setup" },
        fake: true
      };
    }
    function profileChanges(group, data, fields) {
      return fields.filter(function (k) { return data[k] !== undefined; }).map(function (k) {
        return { path: group + "." + k, to: data[k] };
      });
    }

    var mock = {
      kind: "mock",

      // ---- Sign-in (the real one is Google's own consent screen, run by the server; see app/API.md) ----

      getAuth: function () { return respond(authView()); },

      signIn: function (provider) {
        if (api.PROVIDERS.indexOf(provider) < 0) return fail("provider_unknown");
        var next = auth.who === "setup" ? "setup" : "owner";
        if (next !== auth.state || !db.setup) db = MA.mockData.build(options.now, { fresh: next === "setup" });
        auth.state = next;
        remember();
        return respond(authView());
      },

      signOut: function () {
        auth.state = "signed_out";
        remember();
        return respond(null);
      },

      // ---- Setup steps for a new owner (SITE_DESIGN.md \u00A75.6) ----

      getSetup: function () { return respond(setupView()); },

      saveSetupStep: function (id, data) {
        data = data || {};
        var st = db.setup;
        if (api.SETUP_STEPS.indexOf(id) < 0) return fail("not_found");
        if (st.started) return fail("already_started");
        if (id === "about" || id === "maya") {
          var fields = id === "about" ? ["name", "calledAs", "language", "timeZone"] : ["nameWithOthers", "tone"];
          var changes = profileChanges(id, data, fields);
          if (id === "about" && data.workingHours) {
            changes.push({ path: "about.workingHours.start", to: data.workingHours.start });
            changes.push({ path: "about.workingHours.end", to: data.workingHours.end });
          }
          var code = checkChanges(db.profile, changes);
          if (code) return fail(code);
          changes.forEach(function (c) { api.setPath(db.profile, c.path, c.to); });
          db.profile.maya.disclosure = "I'm " + db.profile.maya.nameWithOthers + ", an AI assistant working for " + db.profile.about.name.split(" ")[0] + ".";
        } else if (id === "phone") {
          var maya = MA.format.phone(data.mayaNumber), own = MA.format.phone(data.ownerNumber);
          if (!maya || !own) return fail("phone_invalid");
          if (maya === own) return fail("numbers_same");
          if (["spare_phone", "esim"].indexOf(data.kind) < 0) return fail("choice_unknown");
          st.phone = { mayaNumber: maya, ownerNumber: own, kind: data.kind };
        } else if (id === "whatsapp") {
          if (st.steps.phone !== "done") return fail("step_order");
          if (data.acknowledge !== true) return fail("acknowledge_needed");
          if (data.noticeVersion !== MA.mockData.WA_NOTICE.version) return fail("notice_changed");
          if (db.status.whatsapp.state === "linked") return fail("already_linked");
          var live = st.whatsapp.pairing;
          if (live && live.state === "code" && Date.now() < new Date(live.expiresAt).getTime()) return fail("busy");
          st.whatsapp.acknowledgedAt = nowIso();
          st.whatsapp.noticeVersion = String(data.noticeVersion || "");
          st.whatsapp.pairing = { state: "code", code: "FAKE-1234", issuedAt: nowIso(), expiresAt: new Date(Date.now() + 180000).toISOString() };
          return respond(setupView()); // the step is done once WhatsApp reports the link
        } else if (id === "google") {
          if (data.skip !== true) return fail("use_connect");
          st.steps.google = "skipped";
          return respond(setupView());
        } else if (id === "people") {
          var list = Array.isArray(data.people) ? data.people : [];
          for (var i = 0; i < list.length; i++) {
            var pp = list[i];
            if (!String(pp.name || "").trim()) return fail("value_empty");
            if (BIDI.test(pp.name)) return fail("value_has_controls");
            if (!MA.format.phone(pp.phone)) return fail("phone_invalid");
            if (!(pp.tier >= 1 && pp.tier <= db.tiers.length)) return fail("choice_unknown");
          }
          list.forEach(function (pp) {
            db.people.push({ id: "p" + (db.people.length + 1), name: String(pp.name).trim(), phone: MA.format.phone(pp.phone),
              language: db.profile.about.language, tier: Number(pp.tier), lastContactAt: null, context: "", summary: null });
          });
          st.steps.people = list.length ? "done" : "skipped";
          return respond(setupView());
        } else if (id === "test") {
          if (db.status.whatsapp.state !== "linked") return fail("whatsapp_not_linked");
          st.test.sentAt = nowIso();
        }
        st.steps[id] = "done";
        return respond(setupView());
      },

      getPairing: function () { var w = setupView().whatsapp; return respond({ state: w.state, acknowledgedAt: w.acknowledgedAt, pairing: w.pairing }); },

      connectGoogle: function () {
        db.connections.google = Object.assign({}, db.connections.google, { state: "connected", account: db.owner.email, checkedAt: nowIso() });
        if (!db.setup.started) db.setup.steps.google = "done";
        return respond(setupView());
      },

      startMaya: function () {
        if (!canStart()) return fail("setup_incomplete");
        db.setup.started = true;
        db.status.maya = { state: "running", since: nowIso(), reason: null, applying: null };
        return respond(authView());
      },

      // ---- Skills and updates ----

      listSkills: function () { return respond(db.skills); },

      requestSkill: function (id) {
        var k = db.skills.filter(function (x) { return x.id === id; })[0];
        if (!k) return fail("not_found");
        if (k.state !== "available") return fail("not_available");
        k.state = "requested";
        return respond(k);
      },

      getUpdates: function () { return respond(db.updates); },

      // ---- Maya ----

      getSession: function () {
        return respond({ owner: db.owner, timeZone: db.profile.about.timeZone, fake: true });
      },

      getStatus: function () {
        var s = clone(db.status);
        s.readAt = nowIso();
        s.timeZone = db.profile.about.timeZone;
        if (flags.unreachable) {
          s.lastKnown = flags.lastKnown;
          s.maya = { state: "unreachable", since: flags.lastKnown.lastHeardAt };
          s.lastHeardAt = flags.lastKnown.lastHeardAt;
        } else {
          s.lastHeardAt = nowIso();
          if (s.maya.applying) {
            var ap = findProposal(s.maya.applying.proposalId);
            s.maya.applying = { proposalId: ap.id, startedAt: s.maya.applying.startedAt, changes: clone(ap.changes) };
          }
        }
        return respond(s);
      },

      pause: function () {
        var blocked = mayaBlocked();
        if (blocked === "unreachable" || blocked === "maya_held") return fail(blocked);
        var maya = db.status.maya;
        if (maya.state === "applying") { maya.applying.resumeAs = "paused"; return mock.getStatus(); }
        if (maya.state !== "paused") { maya.state = "paused"; maya.since = nowIso(); }
        return mock.getStatus();
      },

      resume: function () {
        var blocked = mayaBlocked();
        if (blocked === "unreachable" || blocked === "maya_held") return fail(blocked);
        var maya = db.status.maya;
        if (maya.state === "applying") { maya.applying.resumeAs = "running"; return mock.getStatus(); }
        if (maya.state === "paused") { maya.state = "running"; maya.since = nowIso(); }
        return mock.getStatus();
      },

      listNeedsYou: function () {
        var items = [];
        db.bookings.forEach(function (b) {
          if (b.status === "waiting_for_you") {
            items.push({ kind: "confirm_booking", id: "n-" + b.id, person: personRef(b.personIds[0]), title: b.title, when: b.when });
          }
        });
        db.proposals.forEach(function (p) {
          if (p.status === "waiting") {
            items.push({ kind: "proposal_waiting", id: "n-" + p.id, proposalId: p.id, author: p.author, changes: p.changes });
          }
        });
        return respond(items);
      },

      listActivity: function (query) {
        query = query || {};
        var since = query.days ? Date.now() - query.days * 86400000 : 0;
        var items = db.activity
          .filter(function (a) { return !query.personId || a.personId === query.personId; })
          .filter(function (a) { return new Date(a.at).getTime() >= since; })
          .sort(function (a, b) { return a.at < b.at ? 1 : -1; })
          .map(function (a) { var out = clone(a); out.person = personRef(a.personId); delete out.personId; return out; });
        return respond(items);
      },

      listPeople: function () {
        return respond(db.people.map(function (p) {
          return { id: p.id, name: p.name, language: p.language, tier: tierOf(p.tier), lastContactAt: p.lastContactAt };
        }));
      },

      getPerson: function (id) {
        var p = db.people.filter(function (x) { return x.id === id; })[0];
        if (!p) return fail("not_found");
        var out = clone(p);
        out.tier = tierOf(p.tier);
        out.bookings = db.bookings.filter(function (b) { return b.personIds.indexOf(id) >= 0; });
        out.reminders = db.reminders.filter(function (r) { return r.personId === id; });
        return respond(out);
      },

      getProfile: function () {
        return respond({ about: db.profile.about, maya: db.profile.maya, version: db.profile.version, locked: api.LOCKED });
      },

      listProposals: function () {
        return respond(db.proposals.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }));
      },

      getProposal: function (id) {
        var p = findProposal(id);
        return p ? respond(p) : fail("not_found");
      },

      propose: function (input) {
        input = input || {};
        var changes = input.changes || [];
        if (!changes.length) return fail("no_changes");
        for (var i = 0; i < changes.length; i++) {
          if (api.LOCKED.indexOf(changes[i].path) >= 0) return fail("locked");
          if (!api.EDITABLE[changes[i].path]) return fail("not_editable");
        }
        var p = {
          id: "c" + seq++,
          status: "checking",
          author: { kind: "owner", name: "You" },
          reason: String(input.reason || ""),
          createdAt: nowIso(),
          check: { state: "running" },
          changes: changes.map(function (c) {
            return { path: c.path, from: api.getPath(db.profile, c.path), to: c.to };
          })
        };
        db.proposals.push(p);
        timers.set(function () {
          var code = checkChanges(db.profile, p.changes);
          p.check = code ? { state: "failed", code: code, checkedAt: nowIso() } : { state: "passed", checkedAt: nowIso() };
          if (code) { p.status = "check_failed"; return; }
          p.status = "waiting";
          if (input.approveNow && !mayaBlocked()) startApply(p);
        }, checkMs);
        return respond(p);
      },

      approve: function (id) {
        var p = findProposal(id);
        if (!p) return fail("not_found");
        if (p.status !== "waiting" || p.check.state !== "passed") return fail("not_waiting");
        var blocked = mayaBlocked();
        if (blocked) return fail(blocked);
        startApply(p);
        return respond(p);
      },

      decline: function (id) {
        var p = findProposal(id);
        if (!p) return fail("not_found");
        if (p.status !== "waiting" && p.status !== "check_failed") return fail("not_waiting");
        p.status = "declined";
        p.declinedAt = nowIso();
        return respond(p);
      },

      rollBack: function (id) {
        var p = findProposal(id);
        if (!p) return fail("not_found");
        if (p.status !== "applied") return fail("not_applied");
        var stillCurrent = p.changes.every(function (c) { return api.getPath(db.profile, c.path) === c.to; });
        if (!stillCurrent) return fail("conflict");
        return mock.propose({
          changes: p.changes.map(function (c) { return { path: c.path, to: c.from }; }),
          reason: "Roll back change " + p.id.replace(/^c/, ""),
          approveNow: true
        });
      },

      getConnections: function () {
        var c = clone(db.connections);
        c.whatsapp.state = db.status.whatsapp.state;
        return respond(c);
      },

      listReports: function () {
        return respond(db.reports.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }));
      },

      createReport: function (input) {
        input = input || {};
        var text = String(input.text || "").trim();
        if (!text) return fail("value_empty");
        if (text.length > 2000) return fail("value_too_long");
        var r = {
          id: "rep" + (db.reports.length + 1),
          createdAt: nowIso(),
          severity: input.severity === "urgent" ? "urgent" : "normal",
          activityId: input.activityId || null,
          text: text,
          status: "received",
          statusNote: ""
        };
        db.reports.push(r);
        return respond(r);
      },

      getSupportAccess: function () {
        var s = clone(db.support);
        if (s.grant && new Date(s.grant.until).getTime() < Date.now()) s.grant = null;
        return respond(s);
      },

      grantSupport: function (input) {
        var hours = Number((input || {}).hours);
        if ([1, 24, 72].indexOf(hours) < 0) return fail("choice_unknown");
        db.support.grant = { grantedAt: nowIso(), until: new Date(Date.now() + hours * 3600000).toISOString() };
        db.support.audit.unshift({ at: nowIso(), who: "You", what: "Gave support access for " + hours + (hours === 1 ? " hour" : " hours") });
        return mock.getSupportAccess();
      },

      revokeSupport: function () {
        db.support.grant = null;
        db.support.audit.unshift({ at: nowIso(), who: "You", what: "Revoked support access" });
        return mock.getSupportAccess();
      },

      requestExport: function () { return fail("not_in_preview"); },
      requestDelete: function () { return fail("not_in_preview"); },

      /** Preview controls: only the made-up backend has these. */
      preview: {
        setMaya: function (state) {
          var maya = db.status.maya;
          flags.unreachable = false;
          if (state === "unreachable") {
            flags.unreachable = true;
            flags.lastKnown = { state: maya.state === "held" ? "held" : maya.state, since: maya.since, lastHeardAt: new Date(Date.now() - 7 * 60000).toISOString() };
            return;
          }
          if (maya.state === "applying") return; // let the restart finish first
          maya.reason = null;
          if (state === "held-whatsapp") {
            maya.state = "held"; maya.reason = { code: "whatsapp_banned" };
            db.status.whatsapp = { state: "down", since: nowIso() };
          } else if (state === "held-setting") {
            maya.state = "held"; maya.reason = { code: "setting_refused" };
          } else {
            maya.state = state;
            if (db.status.whatsapp.state === "down") db.status.whatsapp = { state: "linked", since: nowIso() };
          }
          maya.since = nowIso();
        },
        setWhatsapp: function (state) {
          if (api.WHATSAPP_STATES.indexOf(state) >= 0) db.status.whatsapp = { state: state, since: nowIso() };
        },
        setFailNextApply: function (on) { flags.failNextApply = Boolean(on); },
        getFlags: function () { return { failNextApply: flags.failNextApply, unreachable: flags.unreachable }; },
        setWho: function (who) { auth.who = who === "setup" ? "setup" : "owner"; },
        linkWhatsappNow: function () { var pr = db.setup.whatsapp.pairing; if (pr) pr.issuedAt = new Date(0).toISOString(); },
        reset: function () {
          db = MA.mockData.build(undefined, { fresh: auth.state === "setup" });
          flags = { failNextApply: false, unreachable: false, lastKnown: null };
          seq = 4;
        }
      }
    };
    // Signed out: every method but the sign-in ones answers "signed_out", as the server will.
    api.METHODS.forEach(function (m) {
      if (m === "getAuth" || m === "signIn" || m === "signOut") return;
      var inner = mock[m];
      mock[m] = function () { return auth.state === "signed_out" ? fail("signed_out") : inner.apply(mock, arguments); };
    });
    return mock;
  }

  MA.api.createMockApi = createMockApi;
  MA.api.checkChanges = checkChanges;
  if (typeof module !== "undefined" && module.exports) module.exports = { createMockApi: createMockApi, checkChanges: checkChanges };
})(typeof window !== "undefined" ? window : globalThis);
