/* People: the list, and one person's page (SITE_DESIGN.md \u00A75.4). Read-only in this version. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;

  MA.views.people = function (ctx) {
    var tz = ctx.tz;
    return ctx.api.listPeople().then(function (people) {
      return [
        h("h1", null, MA.t("nav.people")),
        h("p", { class: "muted" }, MA.t("people.intro")),
        people.length ? h("ul", { class: "cards" }, people.map(function (p) {
          return h("li", { class: "card person-row" },
            h("a", { class: "person-name", href: "#/people/" + encodeURIComponent(p.id) }, d.name(p.name)),
            h("span", { class: "tier" }, d.value(p.tier.phrase)),
            h("span", { class: "muted small" }, MA.tp("people.row", {
              language: f.languageName(p.language),
              last: d.ltr(f.dateTime(p.lastContactAt, tz))
            })));
        })) : ui.empty(MA.t("people.none"))
      ];
    });
  };

  MA.views.person = function (ctx, params) {
    var tz = ctx.tz;
    return Promise.all([ctx.api.getPerson(params.id), ctx.api.listActivity({ personId: params.id, days: 30 })]).then(function (r) {
      var p = r[0], activity = r[1];
      var nameInfo = d.cleanName(p.name);
      return [
        h("p", { class: "breadcrumb" }, h("a", { href: "#/people" }, MA.t("nav.people"))),
        h("h1", null, h("bdi", { class: "user-value" }, nameInfo.shown)),
        nameInfo.hadControls ? h("p", { class: "card warn-card", role: "note" }, MA.t("name.controlsWarning")) : null,
        h("dl", { class: "facts" },
          h("dt", null, MA.t("person.phone")), h("dd", null, d.ltr(p.phone)),
          h("dt", null, MA.t("person.language")), h("dd", null, f.languageName(p.language)),
          h("dt", null, MA.t("person.tier")), h("dd", null, d.value(p.tier.phrase)),
          h("dt", null, MA.t("person.lastContact")), h("dd", null, d.ltr(f.dateTime(p.lastContactAt, tz)))),
        ui.section(MA.t("person.knows"), [
          p.context ? d.userText(p.context) : ui.empty(MA.t("person.knowsNothing")),
          h("p", { class: "muted small" }, MA.t("person.knowsReadOnly"))
        ]),
        ui.section(MA.t("person.summary"), p.summary ? [
          d.userText(p.summary.text),
          h("p", { class: "muted small" }, MA.tp("person.summaryBy", { time: d.ltr(f.dateTime(p.summary.writtenAt, tz)) }))
        ] : ui.empty(MA.t("person.noSummary"))),
        ui.section(MA.t("person.bookings"), p.bookings.length ? h("ul", { class: "list" }, p.bookings.map(function (b) {
          return h("li", null,
            h("span", { class: "time" }, d.ltr(f.dateTime(b.when, tz))),
            h("span", { class: "what" }, d.value(b.title)),
            h("span", { class: "act" }, b.status === "waiting_for_you" ? ui.pill("paused", MA.t("booking.waitingForYou")) : ui.pill("running", MA.t("booking.booked"))));
        })) : ui.empty(MA.t("person.noBookings"))),
        p.bookings.some(function (b) { return b.status === "waiting_for_you"; }) ? h("p", { class: "note" }, MA.t("booking.answerInWhatsapp")) : null,
        ui.section(MA.t("person.reminders"), p.reminders.length ? h("ul", { class: "list" }, p.reminders.map(function (rm) {
          return h("li", null, h("span", { class: "time" }, d.ltr(f.dateTime(rm.when, tz))), h("span", { class: "what" }, d.value(rm.text)));
        })) : ui.empty(MA.t("person.noReminders"))),
        ui.section(MA.t("person.recent"), activity.length ? h("ul", { class: "list" }, activity.map(function (a) { return ui.activityItem(a, tz, { withDay: true }); }))
          : ui.empty(MA.t("activity.none"))),
        h("p", { class: "muted small" }, MA.t("person.neverMessages"))
      ];
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
