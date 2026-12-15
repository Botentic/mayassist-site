/* Activity: what Maya did, by day, filterable by person (SITE_DESIGN.md \u00A74). Read-only. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;
  var RANGES = [1, 7, 30];

  MA.views.activity = function (ctx, params, query) {
    var tz = ctx.tz;
    var days = RANGES.indexOf(Number(query.days)) >= 0 ? Number(query.days) : 7;
    var personId = query.person || "";
    return Promise.all([ctx.api.listActivity({ days: days, personId: personId }), ctx.api.listPeople()]).then(function (r) {
      var items = r[0], people = r[1];

      function go(nextPerson, nextDays) {
        var qs = [];
        if (nextPerson) qs.push("person=" + encodeURIComponent(nextPerson));
        qs.push("days=" + nextDays);
        ctx.navigate("#/activity?" + qs.join("&"));
      }

      var personSelect = h("select", { id: "activity-person", on: { change: function (e) { go(e.target.value, days); } } },
        h("option", { value: "", selected: !personId }, MA.t("activity.everyone")),
        people.map(function (p) {
          return h("option", { value: p.id, selected: p.id === personId, dir: "auto" }, d.cleanName(p.name).shown);
        }));
      var rangeSelect = h("select", { id: "activity-range", on: { change: function (e) { go(personId, e.target.value); } } },
        RANGES.map(function (n) { return h("option", { value: String(n), selected: n === days }, MA.t("activity.range." + n)); }));

      var groups = [];
      items.forEach(function (a) {
        var key = f.dayKey(a.at, tz);
        var g = groups[groups.length - 1];
        if (!g || g.key !== key) { g = { key: key, label: f.day(a.at, tz), items: [] }; groups.push(g); }
        g.items.push(a);
      });

      return [
        h("h1", null, MA.t("nav.activity")),
        h("div", { class: "filters" },
          h("label", { for: "activity-person" }, MA.t("activity.person")), personSelect,
          h("label", { for: "activity-range" }, MA.t("activity.when")), rangeSelect),
        groups.length ? groups.map(function (g) {
          return ui.section(g.label, h("ul", { class: "list" }, g.items.map(function (a) { return ui.activityItem(a, tz); })));
        }) : ui.empty(MA.t("activity.none")),
        ui.zoneNote(tz)
      ];
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
