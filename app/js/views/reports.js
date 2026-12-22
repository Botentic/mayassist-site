/* Reports: report a problem and follow its status (SITE_DESIGN.md \u00A75.7). */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;

  MA.views.reports = function (ctx) {
    var tz = ctx.tz;
    return ctx.api.listReports().then(function (list) {
      return [
        h("h1", null, MA.t("nav.reports")),
        h("p", null, h("a", { class: "button primary", href: "#/reports/new" }, MA.t("report.new"))),
        list.length ? h("ul", { class: "cards" }, list.map(function (r) {
          return h("li", { class: "card" },
            h("div", { class: "change-head" },
              h("strong", null, MA.t("report.title", { n: r.id.replace(/^rep/, "") })),
              ui.pill(r.severity === "urgent" ? "held" : "paused", MA.t("report.severity." + r.severity)),
              ui.pill(r.status === "received" || r.status === "looking" ? "applying" : "running", ui.statusPhrase(r.status))),
            d.userText(r.text),
            r.statusNote ? h("p", { class: "muted" }, d.userText(r.statusNote, "span")) : null,
            h("p", { class: "muted small" }, MA.tp("report.sent", { time: d.ltr(f.dateTime(r.createdAt, tz)) })));
        })) : ui.empty(MA.t("report.none"))
      ];
    });
  };

  MA.views.reportNew = function (ctx, params, query) {
    var activityId = query.activity || "";
    var text = h("textarea", { id: "r-text", rows: "5", dir: "auto", maxlength: "2000", required: true });
    var urgentBox = h("div", { class: "card warn-card", hidden: true },
      h("p", null, MA.t("report.urgentNow")),
      h("button", { class: "button pause", type: "button", on: { click: function () { ctx.pauseMaya(); } } }, MA.t("pause.now")));
    function radio(value, labelKey, helpKey) {
      var id = "r-sev-" + value;
      return h("div", { class: "radio" },
        h("input", { type: "radio", name: "severity", id: id, value: value, checked: value === "normal",
          on: { change: function () { urgentBox.hidden = value !== "urgent"; } } }),
        h("label", { for: id }, h("strong", null, MA.t(labelKey)), " ", h("span", { class: "muted" }, MA.t(helpKey))));
    }
    var error = h("p", { class: "form-error", role: "alert" });
    var submit = h("button", { class: "button primary", type: "submit" }, MA.t("report.send"));
    var sending = false;
    var form = h("form", { class: "card edit-form", novalidate: true },
      h("fieldset", null, h("legend", null, MA.t("report.how")),
        radio("urgent", "report.severity.urgent", "report.urgentHelp"),
        radio("normal", "report.severity.normal", "report.normalHelp")),
      urgentBox,
      h("div", { class: "field" }, h("label", { for: "r-text" }, MA.t("report.what")), text),
      activityId ? h("p", { class: "muted small" }, MA.tp("report.about", { ref: d.ltr(activityId, "code") })) : null,
      error,
      h("div", { class: "actions" }, submit,
        h("a", { class: "button", href: "#/reports" }, MA.t("action.cancel"))));
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;
      d.clear(error);
      var severity = form.elements.severity.value;
      if (!text.value.trim()) { error.textContent = MA.t("refusal.value_empty"); text.focus(); return; }
      sending = submit.disabled = true;
      ctx.api.createReport({ severity: severity, text: text.value, activityId: activityId || null }).then(function () {
        ctx.navigate("#/reports");
      }, function (err) {
        sending = submit.disabled = false;
        ui.refocus(submit);
        if (err && err.uncertain) d.append(error, MA.tp("report.uncertain", { reports: h("a", { href: "#/reports" }, MA.t("nav.reports")) }));
        else error.textContent = ui.errText(err);
      });
    });
    return Promise.resolve([
      h("p", { class: "breadcrumb" }, h("a", { href: "#/reports" }, MA.t("nav.reports"))),
      h("h1", null, MA.t("report.new")),
      form
    ]);
  };
})(typeof window !== "undefined" ? window : globalThis);
