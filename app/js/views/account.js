/* Settings, Support and More (SITE_DESIGN.md \u00A74, \u00A75.7, \u00A75.8). */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;

  MA.views.settings = function (ctx) {
    var preview = ctx.api.kind === "mock";
    function later(titleKey, textKey) { return ui.section(MA.t(titleKey), h("p", { class: "muted" }, MA.t(textKey))); }

    /** A request about the owner's data. One is sent at a time; confirm: ask once more, in the page, first. */
    function dataRequest(key, method, confirm) {
      var area = h("div", { class: "actions" });
      var result = h("p", { class: "form-error", role: "alert" });
      var done = h("p", { role: "status" });
      function button(cls, label, fn) { return h("button", { class: "button" + cls, type: "button", disabled: preview, on: { click: fn } }, MA.t(label)); }
      function buttons() { return Array.prototype.slice.call(area.querySelectorAll("button")); }
      function idle(focus) {
        var b = button(confirm ? " pause" : "", key, confirm ? ask : send);
        d.clear(area);
        area.appendChild(b);
        if (focus) b.focus();
      }
      function ask() {
        d.clear(result);
        d.clear(done);
        d.clear(area);
        var no = button("", "action.cancel", function () { d.clear(result); idle(true); });
        d.append(area, h("span", { class: "confirm", role: "group", "aria-label": MA.t(confirm) },
          h("span", null, MA.t(confirm)), " ", button(" pause", "settings.deleteYes", send), " ", no));
        no.focus();
      }
      function send() {
        d.clear(result);
        d.clear(done);
        buttons().forEach(function (b) { b.disabled = true; });
        ctx.api[method]().then(function () {
          idle(false);
          ui.refocus(buttons()[0]);
          done.textContent = MA.t("settings.requested");
        }, function (err) {
          buttons().forEach(function (b) { b.disabled = false; });
          ui.refocus(buttons()[0]);
          if (err && err.code === "step_up_required") {
            d.append(result, [MA.t("stepUp.data"), " ", ui.stepUpButton(ctx, "/#/settings")]);
          } else {
            result.textContent = ui.errText(err);
          }
        });
      }
      idle(false);
      return [area, done, result];
    }
    return Promise.resolve([
      h("h1", null, MA.t("nav.settings")),
      ui.section(MA.t("settings.security"), [ui.signedInAs(ctx.auth), h("p", { class: "muted" }, MA.t("settings.securityText"))]),
      later("settings.delegates", "settings.delegatesText"),
      later("settings.apiAccess", "settings.apiAccessText"),
      ui.section(MA.t("settings.export"), [h("p", null, MA.t("settings.exportText")), dataRequest("settings.exportButton", "requestExport")]),
      ui.section(MA.t("settings.delete"), [
        h("p", null, MA.t("settings.deleteText")),
        h("ul", null, ["settings.deleteItem1", "settings.deleteItem2", "settings.deleteItem3", "settings.deleteItem4"].map(function (k) { return h("li", null, MA.t(k)); })),
        h("p", { class: "muted" }, MA.t("settings.deleteWhen")),
        dataRequest("settings.deleteButton", "requestDelete", "settings.deleteAsk")
      ]),
      preview ? h("p", { class: "note" }, MA.t("settings.previewOff")) : null
    ]);
  };

  MA.views.support = function (ctx) {
    var tz = ctx.tz;
    return ctx.api.getSupportAccess().then(function (s) {
      var holder = h("div");
      function draw(state, problem) {
        d.clear(holder);
        var grant = state.grant;
        var error = h("p", { class: "form-error", role: "alert" }, problem || null);
        function busy(on) { Array.prototype.forEach.call(holder.querySelectorAll("button"), function (b) { b.disabled = on; }); }
        function act(promise) {
          busy(true);
          promise.then(function (next) { draw(next); ui.refocus(holder.querySelector("button")); }, function (err) {
            busy(false);
            ui.refocus(holder.querySelector("button"));
            d.clear(error);
            if (err && err.uncertain) {
              error.textContent = ui.errText(err);
              ctx.api.getSupportAccess().then(function (now) { draw(now, ui.errText(err)); }, function () { /* the line above still holds */ });
              return;
            }
            if (err && err.code === "step_up_required") {
              d.append(error, [h("span", null, MA.t("stepUp.support")), " ", ui.stepUpButton(ctx, "/#/support")]);
              return;
            }
            error.textContent = ui.errText(err);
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
          h("p", null, MA.tp("support.contact", { email: ui.supportEmail() }))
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
