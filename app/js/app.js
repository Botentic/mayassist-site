/* Mayassist owner panel: header, navigation, routes, Pause, and the preview controls. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, V = MA.views, ui = V.ui;
  var doc = root.document;

  MA.NAV = [
    { key: "home", route: "home", phone: true },
    { key: "activity", route: "activity", phone: true },
    { key: "people", route: "people", phone: true },
    { key: "about", route: "about" },
    { key: "maya", route: "maya" },
    { key: "changes", route: "changes", phone: true },
    { key: "connections", route: "connections" },
    { key: "reports", route: "reports" },
    { key: "settings", route: "settings" },
    { key: "support", route: "support" }
  ];

  var ROUTES = [
    [/^home$/, "home", "home"],
    [/^activity$/, "activity", "activity"],
    [/^people$/, "people", "people"],
    [/^people\/([^/]+)$/, "person", "people", ["id"]],
    [/^about$/, "about", "about"],
    [/^maya$/, "maya", "maya"],
    [/^changes$/, "changes", "changes"],
    [/^changes\/([^/]+)$/, "change", "changes", ["id"]],
    [/^connections$/, "connections", "connections"],
    [/^reports$/, "reports", "reports"],
    [/^reports\/new$/, "reportNew", "reports"],
    [/^settings$/, "settings", "settings"],
    [/^support$/, "support", "support"],
    [/^more$/, "more", "more"]
  ];

  // Screens added from their own files with MA.addPage (views/common.js).
  (MA.pages || []).forEach(function (pg) {
    if (!/^[a-z][a-z0-9-]*$/.test(pg.key)) throw new Error("MA.addPage: key '" + pg.key + "' must be lower-case letters, digits and hyphens");
    if (pg.nav !== false) {
      var at = -1;
      MA.NAV.forEach(function (n, i) { if (n.key === pg.after) at = i; });
      MA.NAV.splice(at >= 0 ? at + 1 : MA.NAV.length, 0, { key: pg.key, route: pg.key, phone: Boolean(pg.phone) });
    }
    ROUTES.push([new RegExp("^" + pg.key + "$"), pg.key, pg.key]);
    (pg.routes || []).forEach(function (r) { ROUTES.push([r[0], r[1], pg.key, r[2]]); });
  });

  function parseHash(hash) {
    var raw = (hash || "").replace(/^#\/?/, "");
    var qIndex = raw.indexOf("?");
    var path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
    var query = {};
    if (qIndex >= 0) {
      raw.slice(qIndex + 1).split("&").forEach(function (pair) {
        if (!pair) return;
        var kv = pair.split("=");
        try { query[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ""); } catch (e) { /* ignore a broken pair */ }
      });
    }
    path = path || "home";
    for (var i = 0; i < ROUTES.length; i++) {
      var m = ROUTES[i][0].exec(path);
      if (m) {
        var params = {};
        (ROUTES[i][3] || []).forEach(function (name, j) {
          try { params[name] = decodeURIComponent(m[j + 1]); } catch (e) { params[name] = m[j + 1]; }
        });
        return { view: ROUTES[i][1], section: ROUTES[i][2], params: params, query: query };
      }
    }
    return { view: null, section: null, params: {}, query: query };
  }

  function start() {
    var mode = "";
    var backend = MA.api.choose(doc);
    if (!backend) { refuseToStart(); return; }
    var api = MA.api.guard(backend, function () {
      // A lapsed session: go back to the sign-in screen, once.
      if (mode !== "signin") applyAuth({ signedIn: false, providers: MA.api.PROVIDERS.slice() }, { lapsed: true });
    });
    var els = {
      banner: doc.getElementById("preview"),
      states: doc.getElementById("states"),
      pauseArea: doc.getElementById("pause-area"),
      account: doc.getElementById("account"),
      headerNote: doc.getElementById("header-note"),
      nav: doc.getElementById("nav"),
      main: doc.getElementById("main")
    };
    var ctx = {
      api: api, auth: null, session: null, status: null, tz: "UTC",
      navigate: function (hash) { if (root.location.hash === hash) render(true); else root.location.hash = hash; },
      refreshStatus: refreshStatus,
      pauseMaya: function () { doPause(); },
      onLeave: function (fn) { leaveFns.push(fn); },
      onReturn: function (fn) { returnFns.push(fn); }, // the browser's Back brought this page out of its cache
      showAlert: function (parts) { showAlert(parts); }
    };
    var leaveFns = [], returnFns = [];
    var renderToken = 0;
    var confirmingResume = false;
    var drawn = {};       // what each part of the header shows now, so a poll redraws only what changed
    var headerAlert = null; // { parts, state }: stays until Maya's state changes, a new try, or another screen

    // ---- Header: Maya's state, WhatsApp's state, Pause ----

    function mayaLabel(s) {
      var m = s.maya;
      if (m.state === "unreachable") return MA.t("state.unreachable");
      var label = MA.t("state." + m.state);
      return m.since ? MA.t("state.withSince", { state: label, time: f.time(m.since, ctx.tz) }) : label;
    }

    function headerNote(s) {
      var m = s.maya;
      if (m.state === "applying") {
        return [h("span", null, MA.t("apply.headerNote")), " ",
          m.applying ? h("a", { href: "#/changes/" + encodeURIComponent(m.applying.proposalId) }, MA.t("apply.whatChanges")) : null];
      }
      if (m.state === "held") {
        var code = m.reason && m.reason.code;
        var key = MA.heldKey(code);
        return [h("span", null, MA.t(key)),
          code === "setting_refused" ? [" ", h("a", { href: "#/changes" }, MA.t("held.seeChanges"))] : null,
          code === "not_linked" ? [" ", h("a", { href: "#/connections" }, MA.t("nav.connections"))] : null];
      }
      if (m.state === "unreachable") {
        var lk = s.lastKnown;
        if (!s.lastHeardAt) return MA.t("unreachable.never");
        return MA.tp("unreachable.note", {
          time: d.ltr(f.time(s.lastHeardAt, ctx.tz)),
          state: lk ? MA.t("state." + lk.state) : MA.t("state.unknown")
        });
      }
      return null;
    }

    /** Redraw one part of the header when its key changed, keeping the keyboard's place. */
    function drawPart(name, key, el, draw) {
      if (drawn[name] === key) return;
      drawn[name] = key;
      d.keepFocus(el, function () { d.clear(el); draw(); }, function () {
        var b = doc.getElementById("pause-maya");
        return b && !b.disabled ? b : els.main;
      });
    }

    function renderHeader() {
      var s = ctx.status;
      if (!s || mode !== "panel") return;
      var m = s.maya.state;
      if (m !== "paused") confirmingResume = false;
      if (headerAlert && headerAlert.state && headerAlert.state !== m && m !== "unreachable") headerAlert = null;

      drawPart("states", [m, s.maya.since, s.whatsapp.state, ctx.tz].join("|"), els.states, function () {
        els.states.appendChild(ui.pill(m, mayaLabel(s)));
        els.states.appendChild(ui.pill(s.whatsapp.state === "linked" ? "running" : s.whatsapp.state === "down" ? "held" : "unreachable",
          MA.t("wa.pill", { state: MA.t("wa." + s.whatsapp.state) })));
      });

      drawPart("pause", [m, confirmingResume].join("|"), els.pauseArea, function () {
        if (confirmingResume) {
          els.pauseArea.appendChild(h("span", { class: "confirm", role: "group", "aria-label": MA.t("pause.resumeAsk") },
            h("span", null, MA.t("pause.resumeAsk")), " ",
            h("button", { class: "button primary", type: "button", id: "resume-yes", on: { click: doResume } }, MA.t("pause.resumeYes")), " ",
            h("button", { class: "button", type: "button", id: "resume-no", on: { click: function () { confirmingResume = false; renderHeader(); focusPause(); } } }, MA.t("action.cancel"))));
          return;
        }
        var paused = m === "paused";
        var canAct = m === "running" || m === "paused" || m === "applying";
        // The label says what a press does ("Pause Maya", "Resume Maya"), so there is no aria-pressed as well.
        els.pauseArea.appendChild(h("button", {
          class: "button pause" + (paused ? " is-paused" : ""), type: "button", id: "pause-maya",
          "aria-keyshortcuts": "Alt+Shift+P",
          title: MA.t(canAct ? "pause.shortcut" : m === "restarting" ? "pause.cantRestarting" : "pause.cantNow"),
          disabled: !canAct,
          on: { click: function () { if (paused) askResume(); else doPause(); } }
        }, paused ? MA.t("pause.resume") : MA.t("pause.pause")));
      });

      renderNote(headerNote(s), [m, m === "unreachable" ? s.lastHeardAt : "", s.maya.reason && s.maya.reason.code].join("|"));
    }

    /** The line under the header: what Maya's state means, then anything that just went wrong. */
    function renderNote(note, key) {
      drawPart("note", key + "|" + (headerAlert ? headerAlert.n : ""), els.headerNote, function () {
        els.headerNote.hidden = !note && !headerAlert;
        if (note) d.append(els.headerNote, h("div", null, note));
        if (headerAlert) els.headerNote.appendChild(h("div", { role: "alert" }, headerAlert.parts));
      });
    }

    var alerts = 0;
    /** whileState: Maya's state the line is about; it goes when that state does. */
    function showAlert(parts, whileState) {
      headerAlert = { parts: parts, state: whileState || "", n: ++alerts };
      if (mode === "panel" && ctx.status) renderHeader(); else renderNote(null, mode);
    }
    function clearAlert() {
      if (!headerAlert) return;
      headerAlert = null;
      if (mode === "panel" && ctx.status) renderHeader(); else renderNote(null, mode);
    }

    function focusPause() {
      var b = doc.getElementById("pause-maya");
      if (b) b.focus();
    }

    // Answers can arrive out of order. Every status question takes a number when it is sent; an answer older than
    // what is shown is dropped, and so is any poll that was already on its way when a Pause or Resume finished.
    var asked = 0, shown = 0;
    var writing = null; // the Pause or Resume whose answer we are waiting for

    function ask() { asked += 1; return asked; }
    function isStale(n) { return n < shown || writing !== null; }

    function writeState(name, call) {
      if (!ctx.status || (writing && writing.name === name)) return;
      var mine = writing = { name: name };
      clearAlert();
      call().then(function (s) {
        if (writing !== mine) return; // a newer press decides
        writing = null;
        confirmingResume = false;
        shown = ask();
        setStatus(s);
      }, function (err) {
        if (writing !== mine) return;
        writing = null;
        shown = ask();
        if (err && err.code === "signed_out") return;
        showStateError(err, name);
        if (err && err.uncertain) refreshStatus();
      });
    }
    // Pause is instant and asks nothing (SITE_DESIGN.md \u00A75.2).
    function doPause() { writeState("pause", api.pause); }
    function doResume() { writeState("resume", api.resume); }
    function askResume() { confirmingResume = true; renderHeader(); doc.getElementById("resume-yes").focus(); }
    function showStateError(err, name) {
      // Pause is the owner's brake: if it can't be done, or can't be confirmed, say how else to stop Maya.
      var key = err.code === "not_built" ? "pause.notBuilt" : err.uncertain && name === "pause" ? "pause.uncertain" : "";
      showAlert(key ? MA.tp(key, { email: ui.supportEmail() }) : ui.errText(err), ctx.status.maya.state);
    }

    function setStatus(s) {
      ctx.status = s;
      if (s.timeZone) ctx.tz = s.timeZone;
      renderHeader();
      var readAt = doc.getElementById("state-read-at");
      if (readAt) { d.clear(readAt); d.append(readAt, MA.tp("home.stateReadAt", { time: d.ltr(f.time(s.readAt, ctx.tz)) })); }
    }

    function refreshStatus() {
      if (mode !== "panel") return Promise.resolve();
      var n = ask();
      return api.getStatus().then(function (s) {
        if (isStale(n) || mode !== "panel") return;
        shown = n;
        setStatus(s);
      }, function (err) {
        if ((err && err.code === "signed_out") || isStale(n) || mode !== "panel") return;
        shown = n;
        // The panel itself can't reach the server: keep the last state and say so.
        if (ctx.status && ctx.status.maya.state !== "unreachable") {
          ctx.status = Object.assign({}, ctx.status, { maya: { state: "unreachable" }, lastKnown: { state: ctx.status.maya.state }, lastHeardAt: ctx.status.readAt });
          renderHeader();
        }
      });
    }

    doc.addEventListener("keydown", function (e) {
      if (e.altKey && e.shiftKey && (e.key === "P" || e.key === "p" || e.code === "KeyP")) {
        e.preventDefault();
        if (mode !== "panel" || !ctx.status) return;
        if (ctx.status.maya.state === "paused") askResume(); else doPause();
      }
    });

    // ---- Navigation ----

    function renderNav(section) {
      d.clear(els.nav);
      var list = h("ul", null, MA.NAV.map(function (n) {
        return h("li", { class: n.phone ? "phone" : "wide" },
          h("a", { href: "#/" + n.route, "aria-current": n.key === section ? "page" : null }, MA.t("nav." + n.key)));
      }));
      list.appendChild(h("li", { class: "phone-only" },
        h("a", { href: "#/more", "aria-current": section === "more" ? "page" : null }, MA.t("nav.more"))));
      els.nav.appendChild(list);
    }

    // ---- Routes ----

    function setTitle() {
      var h1 = els.main.querySelector("h1");
      var text = "";
      if (h1) {
        var copy = h1.cloneNode(true);
        Array.prototype.forEach.call(copy.querySelectorAll(".pill"), function (p) { p.parentNode.removeChild(p); });
        text = copy.textContent.trim();
      }
      doc.title = (text ? text + " \u00B7 " : "") + MA.t("app.title");
    }

    function leave() {
      leaveFns.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } });
      leaveFns = [];
      returnFns = [];
    }

    function render(focus) {
      if (mode !== "panel") return;
      leave();
      var route = parseHash(root.location.hash);
      var token = ++renderToken;
      renderNav(route.section);
      d.clear(els.main);
      els.main.appendChild(h("p", { class: "loading", role: "status" }, MA.t("loading")));
      if (!route.view) {
        d.clear(els.main);
        d.append(els.main, [h("h1", null, MA.t("notFound.title")), h("p", null, h("a", { href: "#/home" }, MA.t("notFound.home")))]);
        setTitle();
        els.main.setAttribute("data-rendered", String(token));
        return;
      }
      Promise.resolve().then(function () { return V[route.view](ctx, route.params, route.query); }).then(function (content) {
        if (token !== renderToken) return;
        d.clear(els.main);
        d.append(els.main, content);
        setTitle();
        els.main.setAttribute("data-rendered", String(token)); // lets tests (and you, in dev tools) see a screen finished
        if (focus) els.main.focus();
      }).then(null, function (err) {
        if (token !== renderToken) return;
        d.clear(els.main);
        d.append(els.main, [h("h1", null, MA.t("error.title")), ui.errorCard(err, function () { render(true); })]);
      });
    }

    // ---- Preview controls (made-up data only) ----

    function renderPreview() {
      if (api.kind !== "mock") { els.banner.hidden = true; return; }
      els.banner.hidden = false;
      var mayaSelect = h("select", { id: "pv-maya" },
        ["running", "paused", "held-whatsapp", "held-setting", "unreachable"].map(function (v) {
          return h("option", { value: v }, MA.t("preview.maya." + v));
        }));
      var waSelect = h("select", { id: "pv-wa" }, MA.api.WHATSAPP_STATES.map(function (v) { return h("option", { value: v }, MA.t("wa." + v)); }));
      var fail = h("input", { type: "checkbox", id: "pv-fail" });
      mayaSelect.addEventListener("change", function () { api.preview.setMaya(mayaSelect.value); refreshStatus(); });
      waSelect.addEventListener("change", function () { api.preview.setWhatsapp(waSelect.value); refreshStatus(); });
      fail.addEventListener("change", function () { api.preview.setFailNextApply(fail.checked); });
      d.append(els.banner, [
        h("p", null, h("strong", null, MA.t("preview.title")), " ", MA.t("preview.text")),
        h("details", { class: "panel-only" },
          h("summary", null, MA.t("preview.controls")),
          h("div", { class: "preview-controls" },
            h("label", { for: "pv-maya" }, MA.t("preview.mayaLabel")), mayaSelect,
            h("label", { for: "pv-wa" }, MA.t("preview.waLabel")), waSelect,
            h("span", null, fail, " ", h("label", { for: "pv-fail" }, MA.t("preview.failNext"))),
            h("button", { class: "button", type: "button", on: { click: function () {
              api.preview.reset(); fail.checked = false; mayaSelect.value = "running"; waSelect.value = "linked";
              api.getAuth().then(function (auth) { applyAuth(auth); });
            } } }, MA.t("preview.reset"))))
      ]);
    }

    // Skip links move focus without touching the route.
    Array.prototype.forEach.call(doc.querySelectorAll(".skip-link"), function (a) {
      a.addEventListener("click", function (e) {
        var target = doc.getElementById(a.getAttribute("href").slice(1));
        if (!target) return;
        e.preventDefault();
        if (!target.hasAttribute("tabindex") && target.tagName !== "BUTTON") target.setAttribute("tabindex", "-1");
        target.focus();
      });
    });

    // ---- Signed out, setting up, or the panel ----

    var pollTimer = null;
    var hashListening = false;

    function setMode(next) {
      mode = next;
      doc.body.setAttribute("data-mode", next);
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      leave();
      drawn = {};
      headerAlert = null;
      confirmingResume = false;
      writing = null;
      shown = ask(); // answers still on their way belong to the screen before
      ctx.status = null;
      d.clear(els.states);
      d.clear(els.pauseArea);
      d.clear(els.nav);
      d.clear(els.headerNote);
      els.headerNote.hidden = true;
    }

    function showScreen(content, focus) {
      d.clear(els.main);
      d.append(els.main, content);
      setTitle();
      els.main.setAttribute("data-rendered", String(++renderToken));
      if (focus) els.main.focus();
    }

    function renderAccount() {
      d.clear(els.account);
      var area = V.accountArea(ctx, ctx.auth, function () {
        applyAuth({ signedIn: false, providers: MA.api.PROVIDERS.slice() }, { focus: true });
      });
      if (area) els.account.appendChild(area);
    }

    /** Show what fits the sign-in state: the sign-in screen, the setup steps, or the panel. */
    function applyAuth(auth, opts) {
      opts = opts || {};
      ctx.auth = auth;
      if (!auth.signedIn) {
        setMode("signin");
        renderAccount();
        showScreen(V.signIn(ctx, auth, { lapsed: opts.lapsed, outcome: opts.outcome, onAuth: function (next) { applyAuth(next, { focus: true }); } }), opts.focus || opts.lapsed);
        return;
      }
      if (auth.account && auth.account.state === "setup") {
        setMode("setup");
        renderAccount();
        showOutcome(opts.outcome);
        showScreen(h("p", { class: "loading", role: "status" }, MA.t("loading")), false);
        V.setup(ctx, { onStarted: function (next) { applyAuth(next, next.signedIn ? { focus: true, started: true } : { lapsed: true }); } }).then(function (content) {
          if (mode === "setup" && ctx.auth === auth) showScreen(content, opts.focus);
        }).then(null, showFatal);
        return;
      }
      setMode("panel");
      renderAccount();
      showOutcome(opts.outcome);
      Promise.all([api.getSession(), api.getStatus()]).then(function (r) {
        if (mode !== "panel" || ctx.auth !== auth) return;
        ctx.session = r[0];
        ctx.tz = r[0].timeZone || "UTC";
        setStatus(r[1]);
        if (!hashListening) {
          hashListening = true;
          root.addEventListener("hashchange", function () {
            // Only "#/..." is a route; skip links and other anchors leave the screen as it is.
            if (/^#\//.test(root.location.hash) || !root.location.hash) { if (headerAlert && !headerAlert.state) clearAlert(); render(true); }
          });
        }
        if (opts.started && root.location.hash !== "#/home") root.location.hash = "#/home"; // the hashchange renders it
        else render(Boolean(opts.focus));
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = setInterval(refreshStatus, api.kind === "mock" ? 3000 : 15000);
      }).then(null, showFatal);
    }

    /** A trip to Google that didn't end in "ok" while the owner is still signed in, such as a cancelled re-check. */
    function showOutcome(outcome) {
      if (outcome && outcome !== "ok") showAlert(V.outcomeText(outcome));
    }

    function showFatal(err) {
      if (err && err.code === "signed_out") return; // the guard has already shown the sign-in screen
      showScreen([h("h1", null, MA.t("error.title")), ui.errorCard(err, function () { root.location.reload(); })], false);
    }

    // ---- Start ----

    renderPreview();
    root.addEventListener("pageshow", function (e) {
      if (e.persisted) returnFns.slice().forEach(function (fn) { fn(); });
    });
    // Back from Google: the server sends the browser to /?signin=<outcome>. Read it once, then take it off the
    // address so a reload doesn't show it again.
    // With returnTo the server lands on <returnTo>?signin=<outcome>; returnTo is a hash route such as /#/support,
    // so the outcome may sit in the address's query or inside the hash. Either way it's read and removed.
    var SIGNIN = /([?&])signin=([a-z_]{1,40})(&|$)/;
    var loc = root.location || {};
    var inSearch = SIGNIN.exec(loc.search || ""), inHash = SIGNIN.exec(loc.hash || "");
    var found = inSearch || inHash;
    var outcome = found ? found[2] : null;
    if (found) {
      var strip = function (s) { return s.replace(SIGNIN, function (all, pre, v, post) { return post ? pre : ""; }); };
      try {
        root.history.replaceState(null, "", loc.pathname + (inSearch ? strip(loc.search) : loc.search || "") + (inHash ? strip(loc.hash) : loc.hash || ""));
      } catch (e) { /* keep going */ }
    }
    api.getAuth().then(function (auth) { applyAuth(auth, { outcome: outcome, focus: !!outcome }); }).then(null, showFatal);

    MA.app = { ctx: ctx, render: render, refreshStatus: refreshStatus, applyAuth: applyAuth };
  }

  /** No usable backend (api/index.js says when): one plain page, and nothing that looks like Maya's state. */
  function refuseToStart() {
    doc.body.setAttribute("data-mode", "stopped");
    var main = doc.getElementById("main");
    d.clear(main);
    d.append(main, [h("h1", null, MA.t("stopped.title")), h("p", { role: "alert" }, MA.t("stopped.text")),
      h("p", null, MA.tp("support.contact", { email: ui.supportEmail() }))]);
    doc.title = MA.t("stopped.title") + " \u00B7 " + MA.t("app.title");
    main.setAttribute("data-rendered", "stopped");
  }

  MA.parseHash = parseHash;
  if (doc && doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else if (doc) start();
})(typeof window !== "undefined" ? window : globalThis);
