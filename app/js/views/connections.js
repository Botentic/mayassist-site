/* Connections: WhatsApp and Google, read-only in this version (SITE_DESIGN.md \u00A74, \u00A75.2, \u00A75.6). */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;
  var WA_PILL = { linked: "running", down: "held", not_linked: "unreachable", not_used: "paused", unknown: "unreachable" };

  MA.views.connections = function (ctx) {
    var tz = ctx.tz;
    return ctx.api.getConnections().then(function (c) {
      var wa = c.whatsapp, g = c.google;
      var heldCode = ctx.status && ctx.status.maya.state === "held" && ctx.status.maya.reason && ctx.status.maya.reason.code;
      var held = heldCode && /^whatsapp_/.test(heldCode);
      return [
        h("h1", null, MA.t("nav.connections")),
        ui.section("WhatsApp", h("div", { class: "card" },
          h("p", null, ui.pill(WA_PILL[wa.state] || "unreachable", MA.t("wa." + wa.state))),
          wa.number ? h("p", null, MA.tp("conn.waNumber", { number: d.ltr(wa.number) })) : null,
          wa.since ? h("p", { class: "muted small" }, MA.tp("conn.since", { time: d.ltr(f.dateTime(wa.since, tz)) })) : null,
          held ? h("p", { class: "note" }, MA.t(MA.heldKey(heldCode))) : null,
          wa.state === "not_linked" ? h("p", { class: "muted" }, MA.t("conn.waNotLinked")) : null)),
        ui.section("Google", h("div", { class: "card" },
          h("p", null, ui.pill(g.state === "connected" || g.state === "configured" ? "running" : "unreachable", MA.t("google." + g.state))),
          g.account ? h("p", null, MA.tp("conn.googleAccount", { account: d.ltr(g.account) })) : null,
          g.scopes && g.scopes.length ? [
            h("p", null, MA.t("conn.googleScopes")),
            h("ul", null, g.scopes.map(function (s) { return h("li", null, d.ltr(s.id, "code"), ": ", s.why); }))
          ] : null,
          g.checkedAt ? h("p", { class: "muted small" }, MA.tp("conn.googleChecked", { time: d.ltr(f.dateTime(g.checkedAt, tz)) })) : null,
          h("p", { class: "muted small" }, MA.t("conn.googleRemove")))),
        ui.section(MA.t("conn.later"), ui.empty(MA.t("conn.laterText")))
      ];
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
