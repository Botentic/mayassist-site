/* Home: what needs you, today's activity, and when Maya's state was read (SITE_DESIGN.md \u00A75.3). */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;

  function needsYouItem(item, tz) {
    if (item.kind === "confirm_booking") {
      return h("li", null,
        h("span", { class: "what" }, MA.tp("home.confirmBooking", {
          title: d.value(item.title), when: f.dateTime(item.when, tz), person: d.name(item.person.name)
        })),
        h("a", { class: "act chevron", href: "#/people/" + encodeURIComponent(item.person.id) }, MA.t("action.open")));
    }
    if (item.kind === "proposal_waiting") {
      return h("li", null,
        h("span", { class: "what" }, MA.tp("home.proposalWaiting", { author: ui.authorLabel(item.author) })),
        h("a", { class: "act chevron", href: "#/changes/" + encodeURIComponent(item.proposalId) }, MA.t("action.review")));
    }
    return null;
  }

  MA.views.home = function (ctx) {
    var tz = ctx.tz;
    return Promise.all([ui.orNotBuilt(ctx.api.listNeedsYou()), ui.orNotBuilt(ctx.api.listActivity({ days: 2 }))]).then(function (r) {
      var needs = r[0], activity = r[1];
      var now = new Date().toISOString();
      var today = (activity || []).filter(function (a) { return f.isSameDay(a.at, now, tz); });
      return [
        h("h1", null, MA.tp("home.title", { greeting: ui.greeting(tz), name: d.name(ctx.session.owner.displayName) })),
        !needs ? ui.section(MA.t("home.needsYouPlain"), ui.notBuilt()) :
        ui.section(MA.t("home.needsYou", { count: needs.length }),
          needs.length ? h("ul", { class: "list" }, needs.map(function (i) { return needsYouItem(i, tz); }))
            : ui.empty(MA.t("home.nothingNeedsYou"))),
        ui.section(MA.t("home.today"),
          !activity ? ui.notBuilt() : today.length ? h("ul", { class: "list" }, today.map(function (a) { return ui.activityItem(a, tz); }))
            : ui.empty(MA.t("home.quietToday")),
          null),
        h("p", { class: "muted small" }, h("a", { href: "#/activity" }, MA.t("home.allActivity"))),
        h("p", { class: "muted small", id: "state-read-at" },
          MA.tp("home.stateReadAt", { time: d.ltr(f.time(ctx.status.readAt, tz)) })),
        ui.zoneNote(tz)
      ];
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
