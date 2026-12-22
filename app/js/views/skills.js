/* Skills, plugins and updates. Added with MA.addPage, so it shows how a new screen plugs in from its own file:
 * its route, its navigation entry and its strings all live here.
 * Turning a skill on gives Maya a new power, so the panel never does it directly: the owner asks, and Mayassist
 * turns it on after a check (SITE_DESIGN.md \u00A74: nothing that grants Maya new powers is editable here). */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;
  var PILL = { on: "running", available: "paused", requested: "applying", coming: "unreachable" };

  function skillCard(ctx, k) {
    var error = h("p", { class: "form-error", role: "alert" });
    var card = h("li", { class: "card skill" });
    function draw(skill) {
      d.clear(card);
      var ask = null;
      if (skill.state === "available") {
        ask = h("button", { class: "button", type: "button", on: { click: function () {
          ask.disabled = true;
          error.textContent = "";
          ctx.api.requestSkill(skill.id).then(draw, function (err) {
            ask.disabled = false;
            error.textContent = ui.errText(err);
            if (err && err.uncertain) ctx.api.listSkills().then(function (list) {
              list.forEach(function (now) { if (now.id === skill.id && now.state !== skill.state) { error.textContent = ""; draw(now); } });
            }, function () { /* the line above still holds */ });
          });
        } } }, MA.t("skills.ask"));
      }
      d.append(card, [
        h("div", { class: "change-head" }, h("h3", null, d.value(skill.name)), ui.pill(PILL[skill.state] || "unreachable", MA.t("skills.state." + skill.state))),
        h("p", null, d.value(skill.summary)),
        skill.uses && skill.uses.length ? [h("p", { class: "muted small" }, MA.t("skills.uses")),
          h("ul", { class: "small" }, skill.uses.map(function (u) { return h("li", null, d.value(u)); }))] : null,
        skill.state === "requested" ? h("p", { class: "muted small", role: "status" }, MA.t("skills.requestedNote")) : null,
        ask, error
      ]);
    }
    draw(k);
    return card;
  }

  function view(ctx) {
    var tz = ctx.tz;
    return Promise.all([ctx.api.listSkills(), ctx.api.getUpdates()]).then(function (r) {
      var skills = r[0], up = r[1];
      return [
        h("h1", null, MA.t("skills.title")),
        h("p", { class: "muted" }, MA.t("skills.intro")),
        ctx.api.kind === "mock" ? h("p", { class: "muted small" }, MA.t("skills.previewNote")) : null,
        ui.section(MA.t("skills.skills"), h("ul", { class: "cards skills" }, skills.map(function (k) { return skillCard(ctx, k); }))),
        ui.section(MA.t("skills.plugins"), [
          h("p", null, MA.t("skills.pluginsText")),
          h("ul", null, ["skills.plugin1", "skills.plugin2", "skills.plugin3"].map(function (key) { return h("li", null, MA.t(key)); }))
        ]),
        ui.section(MA.t("skills.updates"), [
          up.current ? h("p", null, MA.tp("skills.current", { version: d.ltr(up.current.version, "code"), time: d.ltr(f.dateTime(up.current.since, tz)) }))
            : h("p", { class: "muted" }, MA.t("skills.currentUnknown")),
          up.next ? h("div", { class: "card" },
            h("p", null, MA.tp("skills.next", { version: d.ltr(up.next.version, "code"), time: d.ltr(f.dateTime(up.next.at, tz)) })),
            h("ul", null, up.next.notes.map(function (n) { return h("li", null, d.value(n)); })),
            h("p", { class: "muted small" }, MA.t("skills.howUpdates"))) : h("p", { class: "muted" }, MA.t("skills.noNext")),
          up.history.length ? h("details", { class: "raw" },
            h("summary", null, MA.t("skills.history")),
            h("ul", { class: "list" }, up.history.map(function (u) {
              return h("li", null, h("span", { class: "time" }, d.ltr(f.shortDay(u.at, tz))),
                h("span", { class: "what" }, d.ltr(u.version, "code"), ": ", u.notes.map(function (n) { return d.value(n); })));
            }))) : null
        ])
      ];
    });
  }

  MA.addPage({
    key: "skills",
    after: "connections",
    view: view,
    strings: {
      "nav.skills": "Skills and updates",
      "skills.title": "Skills and updates",
      "skills.intro": "What Maya can do for you, what is coming, and when she is next updated.",
      "skills.previewNote": "These skills and versions are made up for the preview.",
      "skills.skills": "Skills",
      "skills.state.on": "On",
      "skills.state.available": "Available",
      "skills.state.requested": "Asked for",
      "skills.state.coming": "Coming later",
      "skills.uses": "What it uses:",
      "skills.ask": "Ask to turn this on",
      "skills.requestedNote": "Mayassist will check it with you before Maya starts using it.",
      "skills.plugins": "Plugins",
      "skills.pluginsText": "Later, other developers will be able to offer plugins for Maya. Each one will say, before you add it:",
      "skills.plugin1": "what it can see, such as your calendar or Maya's conversations",
      "skills.plugin2": "what it can do in your name",
      "skills.plugin3": "who made it, and how to remove it",
      "skills.updates": "Updates",
      "skills.current": "Maya is on version {version}, since {time}.",
      "skills.currentUnknown": "Mayassist hasn't heard which version Maya is on yet.",
      "skills.next": "Next update: {version}, planned for {time}.",
      "skills.howUpdates": "Maya updates at a quiet time. She finishes what she is doing first, then restarts, as when a change is applied.",
      "skills.noNext": "No update is planned.",
      "skills.history": "Earlier updates"
    }
  });
})(typeof window !== "undefined" ? window : globalThis);
