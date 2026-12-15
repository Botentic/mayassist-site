/* Settings, Support and More (SITE_DESIGN.md \u00A74, \u00A75.7, \u00A75.8). */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;

  MA.views.settings = function (ctx) {
    var preview = ctx.api.kind === "mock";
    function later(titleKey, textKey) { return ui.section(MA.t(titleKey), h("p", { class: "muted" }, MA.t(textKey))); }
    var result = h("p", { class: "form-error", role: "alert" });
    function dataButton(key, method, danger) {
      return h("button", { class: "button" + (danger ? " pause" : ""), type: "button", disabled: preview,
        on: { click: function () {
          result.textContent = "";
          ctx.api[method]().then(function () { result.textContent = MA.t("settings.requested"); },
            function (err) { result.textContent = MA.strings["error." + err.code] ? MA.t("error." + err.code) : MA.t("error.generic"); });
        } } }, MA.t(key));
    }
    return Promise.resolve([
      h("h1", null, MA.t("nav.settings")),
      ui.section(MA.t("settings.security"), [ui.signedInAs(ctx.auth), h("p", { class: "muted" }, MA.t("settings.securityText"))]),
      later("settings.delegates", "settings.delegatesText"),
      later("settings.apiAccess", "settings.apiAccessText"),
      ui.section(MA.t("settings.export"), [h("p", null, MA.t("settings.exportText")), dataButton("settings.exportButton", "requestExport")]),
      ui.section(MA.t("settings.delete"), [
        h("p", null, MA.t("settings.deleteText")),
        h("ul", null, ["settings.deleteItem1", "settings.deleteItem2", "settings.deleteItem3", "settings.deleteItem4"].map(function (k) { return h("li", null, MA.t(k)); })),
        h("p", { class: "muted" }, MA.t("settings.deleteWhen")),
        dataButton("settings.deleteButton", "requestDelete", true)
      ]),
      preview ? h("p", { class: "note" }, MA.t("settings.previewOff")) : null,
      result
    ]);
  };

  MA.views.support = function (ctx) {
    var tz = ctx.tz;
    return ctx.api.getSupportAccess().then(function (s) {
      var holder = h("div");
      function draw(state) {
        d.clear(holder);
        var grant = state.grant;
        var error = h("p", { class: "form-error", role: "alert" });
        function act(promise) {
          promise.then(draw, function (err) {
            d.clear(error);
            if (err && err.code === "step_up_required") {
              d.append(error, [h("span", null, MA.t("stepUp.support")), " ", ui.stepUpButton(ctx, "/#/support")]);
              return;
            }
            error.textContent = MA.strings["error." + err.code] ? MA.t("error." + err.code) : MA.t("error.generic");
          });
        }
        d.append(holder, [
          ui.section(MA.t("support.access"), [
            h("p", { class: "muted" }, MA.t("support.accessIntro")),
            grant ? [
              h("p", null, ui.pill("paused", MA.t("support.on")), " ", MA.tp("support.until", { time: d.ltr(f.dateTime(grant.until, tz)) })),
              h("button", { class: "button", type: "button", on: { click: function () { act(ctx.api.revokeSupport()); } } }, MA.t("support.revoke"))
            ] : [
              h("p", null, ui.pill("unreachable", MA.t("support.off"))),
              h("div", { class: "actions" }, [1, 24, 72].map(function (n) {
                return h("button", { class: "button", type: "button", on: { click: function () { act(ctx.api.grantSupport({ hours: n })); } } }, MA.t("support.grant." + n));
              }))
            ],
            ctx.api.kind === "mock" ? h("p", { class: "muted small" }, MA.t("proposal.stepUpPreview")) : null,
            error
          ]),
          ui.section(MA.t("support.audit"), state.audit.length ? h("ul", { class: "list" }, state.audit.map(function (a) {
            return h("li", null, h("span", { class: "time" }, d.ltr(f.dateTime(a.at, tz))), h("span", { class: "what" }, d.value(a.who), ": ", d.value(a.what)));
          })) : ui.empty(MA.t("support.noAudit")))
        ]);
      }
      draw(s);
      return [
        h("h1", null, MA.t("nav.support")),
        ui.section(MA.t("support.help"), [
          h("p", null, MA.t("support.helpText")),
          h("p", null, MA.tp("support.contact", { email: h("a", { href: "mailto:team@mayassist.ai" }, d.ltr("team@mayassist.ai")) }))
        ]),
        holder
      ];
    });
  };

  MA.views.more = function () {
    return Promise.resolve([
      h("h1", null, MA.t("nav.more")),
      h("ul", { class: "list" }, MA.NAV.map(function (n) {
        return h("li", null, h("a", { href: "#/" + n.route }, MA.t("nav." + n.key)));
      }))
    ]);
  };
})(typeof window !== "undefined" ? window : globalThis);
