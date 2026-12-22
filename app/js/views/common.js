/* Mayassist panel: pieces shared by the screens. */
(function (root) {
  "use strict";
  var MA = root.MA;
  var d = MA.dom, h = d.h, f = MA.format;
  var V = MA.views = MA.views || {};
  var ui = V.ui = {};

  /**
   * Extending the panel: a screen in its own file registers itself here, and app.js adds its route and its
   * navigation entry. Example (views/skills.js):
   *   MA.addPage({ key: "skills", after: "connections", view: function (ctx, params, query) { ... },
   *                routes: [[/^skills\/([^/]+)$/, "skill", ["id"]]], strings: { "nav.skills": "Skills" } });
   * key: the route and the "nav.<key>" label. after: the entry it follows in the navigation (default: last).
   * phone: true to put it in the phone's bottom bar (keep that bar to five). nav: false for a route with no entry.
   * routes: extra patterns as [regex, viewName, paramNames]; views: their functions by name.
   * strings: the page's own English strings, added to the catalogue.
   */
  MA.pages = MA.pages || [];
  MA.addPage = function (page) {
    if (!page || !page.key || typeof page.view !== "function") throw new Error("MA.addPage: key and view are required");
    if (V[page.key]) throw new Error("MA.addPage: '" + page.key + "' already exists");
    V[page.key] = page.view;
    Object.keys(page.views || {}).forEach(function (name) { V[name] = page.views[name]; });
    Object.assign(MA.strings, page.strings || {});
    MA.pages.push(page);
  };

  /** The words for why Maya is held, by the server's reason code. */
  var HELD = {
    setting_refused: "held.setting", keeps_stopping: "held.keepsStopping", operator_needed: "held.operator",
    not_linked: "held.notLinked",
    whatsapp_logged_out: "held.waUnlinked", whatsapp_unlinked: "held.waUnlinked", whatsapp_elsewhere: "held.waUnlinked",
    whatsapp_keeps_failing: "held.waFailing",
    whatsapp_banned: "held.whatsapp", whatsapp_refused: "held.whatsapp", whatsapp_ended: "held.whatsapp"
  };
  MA.heldKey = function (code) {
    if (HELD[code]) return HELD[code];
    return /^whatsapp_/.test(code || "") ? "held.waFailing" : "held.unknown";
  };

  /** The words for a failed call. extra: a screen's own wording by code, tried first ("setup.error." and so on).
   * A write whose answer never came is never described as "nothing changed". */
  ui.errText = function (err, extra) {
    var code = (err && err.code) || "";
    if (err && err.uncertain) return MA.t("error.uncertain");
    if (extra && MA.strings[extra + code]) return MA.t(extra + code);
    if (code !== "title" && MA.strings["error." + code]) return MA.t("error." + code);
    return err && err.write ? MA.t("error.refused") : MA.t("error.generic");
  };

  /** Switching a button off can drop the keyboard's place; put it back, unless the owner has moved on. */
  ui.refocus = function (el) {
    var now = root.document.activeElement;
    if (el && (!now || now === root.document.body)) el.focus();
  };

  /** Data the server hasn't built yet stands in as null, so a screen can still show the rest. */
  ui.orNotBuilt = function (promise) {
    return promise.catch(function (err) { if (err && err.code === "not_built") return null; throw err; });
  };
  ui.notBuilt = function () { return h("p", { class: "muted" }, MA.t("error.not_built")); };

  /** A fresh Google sign-in for a step that needs one; the server sends the owner back to this screen. */
  ui.stepUpButton = function (ctx, returnTo) {
    return h("button", { class: "button", type: "button", on: { click: function () {
      ctx.api.signIn("google", { stepUp: true, returnTo: returnTo });
    } } }, MA.t("stepUp.button"));
  };

  /** The support address as a mail link, marked while it is a placeholder. */
  ui.supportEmail = function () {
    var e = MA.support.email;
    return [h("a", { href: "mailto:" + e }, d.ltr(e)),
      MA.support.confirmed ? null : [" ", h("span", { class: "muted small placeholder" }, MA.t("support.placeholder"))]];
  };

  ui.section = function (title, children, opts) {
    opts = opts || {};
    var id = "s-" + Math.random().toString(36).slice(2, 8);
    return h("section", { class: "panel-section" + (opts.class ? " " + opts.class : ""), "aria-labelledby": id },
      h("h2", { id: id }, title),
      children);
  };

  ui.empty = function (text) { return h("p", { class: "empty" }, text); };

  ui.errorCard = function (err, retry) {
    var code = err && err.code;
    var message = ui.errText(err);
    if (code === "not_built") return h("div", { class: "card" }, h("p", { class: "muted" }, message));
    return h("div", { class: "card error-card", role: "alert" },
      h("p", null, message),
      retry ? h("button", { class: "button", type: "button", on: { click: retry } }, MA.t("action.tryAgain")) : null);
  };

  /** The state pill: a coloured dot and always a word (SITE_DESIGN.md \u00A78). */
  ui.pill = function (state, label) {
    return h("span", { class: "pill " + state }, h("span", null, label));
  };

  ui.statusPhrase = function (code) {
    var key = "report.status." + code;
    return MA.strings[key] ? MA.t(key) : code;
  };

  /** A person's name as a link to their page. */
  ui.personLink = function (person) {
    if (!person || !person.id) return d.name("");
    return h("a", { href: "#/people/" + encodeURIComponent(person.id) }, d.name(person.name));
  };

  /** One activity item as a sentence, with the person isolated. */
  ui.activitySentence = function (a, tz) {
    var person = ui.personLink(a.person);
    var title = a.title ? d.value(a.title) : MA.t("activity.aMeeting");
    var when = a.when ? f.dateTime(a.when, tz) : "";
    switch (a.kind) {
      case "booked": return MA.tp("activity.booked", { title: title, person: person, when: when });
      case "reminded": return MA.tp("activity.reminded", { title: title, person: person });
      case "asked_you": return MA.tp("activity.askedYou", { title: title, person: person });
      case "replied": return MA.tp("activity.replied", { person: person });
      default: return MA.tp("activity.other", { person: person });
    }
  };

  ui.activityItem = function (a, tz, opts) {
    opts = opts || {};
    return h("li", null,
      h("span", { class: "time" }, d.ltr(opts.withDay ? f.dateTime(a.at, tz) : f.time(a.at, tz))),
      h("span", { class: "what" }, ui.activitySentence(a, tz)),
      opts.report === false ? null : h("a", { class: "act small", href: "#/reports/new?activity=" + encodeURIComponent(a.id) }, MA.t("report.thisItem")));
  };

  /** A proposed value, shown the way its field reads. */
  function shownValue(path, v) {
    var rule = MA.api.EDITABLE[path] || {};
    if (path === "about.language") return f.languageName(v);
    if (path === "maya.tone") return MA.strings["tone." + v] ? MA.t("tone." + v) : d.value(v);
    if (rule.kind === "zone" || rule.kind === "clock") return d.ltr(v);
    return d.value(v);
  }

  /** "Maya will call you \u2018Alex\u2019 instead of \u2018Mr. Sample\u2019." One sentence per changed field. */
  ui.changeSentence = function (c) {
    var key = "change." + c.path;
    if (!MA.strings[key]) key = "change.generic";
    return MA.tp(key, { to: shownValue(c.path, c.to), from: shownValue(c.path, c.from), field: d.ltr(c.path, "code") });
  };

  ui.changeList = function (changes) {
    return h("ul", { class: "change-list" }, changes.map(function (c) { return h("li", null, ui.changeSentence(c)); }));
  };

  ui.changeDetails = function (changes) {
    return h("details", { class: "raw" },
      h("summary", null, MA.t("change.showDetails")),
      h("table", null,
        h("thead", null, h("tr", null, h("th", null, MA.t("change.col.field")), h("th", null, MA.t("change.col.from")), h("th", null, MA.t("change.col.to")))),
        h("tbody", null, changes.map(function (c) {
          return h("tr", null,
            h("td", null, d.ltr(c.path, "code")),
            h("td", { dir: "auto" }, d.markControls(c.from)),
            h("td", { dir: "auto" }, d.markControls(c.to)));
        }))));
  };

  ui.authorLabel = function (author) {
    if (!author) return "";
    var key = "author." + author.kind;
    return MA.strings[key] ? MA.t(key) : d.value(author.name);
  };

  ui.proposalNumber = function (p) { return p.id.replace(/^c/, ""); };

  ui.proposalStatus = function (p) {
    var map = { checking: "applying", check_failed: "held", waiting: "paused", applying: "applying", applied: "running", rolled_back: "held", declined: "unreachable" };
    return ui.pill(map[p.status] || "unreachable", MA.t("proposal.status." + p.status));
  };

  ui.reasonText = function (code) {
    var key = "refusal." + code;
    return MA.strings[key] ? MA.t(key) : MA.t("refusal.unknown", { code: code });
  };

  /** Times are shown in the owner's zone; say so when this device is set to another one. */
  ui.zoneNote = function (tz) {
    var viewer = f.viewerZone();
    if (!viewer || viewer === tz) return h("p", { class: "muted small" }, MA.tp("zone.same", { zone: d.ltr(tz) }));
    return h("p", { class: "muted small" }, MA.tp("zone.differs", { zone: d.ltr(tz), device: d.ltr(viewer) }));
  };

  ui.greeting = function (tz) {
    var hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    return hour < 5 ? MA.t("home.evening") : hour < 12 ? MA.t("home.morning") : hour < 18 ? MA.t("home.afternoon") : MA.t("home.evening");
  };
})(typeof window !== "undefined" ? window : globalThis);
