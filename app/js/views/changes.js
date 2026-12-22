/* Changes: proposals waiting, in progress and history, and one change's page (SITE_DESIGN.md \u00A75.5).
 * Propose -> check -> owner approves -> apply (restart, up to 10 minutes) -> done, or rolled back by itself. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, ui = MA.views.ui;
  var OPEN = ["checking", "check_failed", "waiting"];

  function row(p, tz) {
    return h("li", { class: "card change-row" },
      h("div", { class: "change-head" },
        h("a", { href: "#/changes/" + encodeURIComponent(p.id) }, MA.t("proposal.title", { n: ui.proposalNumber(p) })),
        ui.proposalStatus(p)),
      ui.changeList(p.changes),
      h("p", { class: "muted small" }, MA.tp("proposal.byline", { author: ui.authorLabel(p.author), time: d.ltr(f.dateTime(p.createdAt, tz)) })));
  }

  MA.views.changes = function (ctx) {
    var tz = ctx.tz;
    return ctx.api.listProposals().then(function (list) {
      var open = list.filter(function (p) { return OPEN.indexOf(p.status) >= 0; });
      var applying = list.filter(function (p) { return p.status === "applying"; });
      var history = list.filter(function (p) { return OPEN.indexOf(p.status) < 0 && p.status !== "applying"; });
      return [
        h("h1", null, MA.t("nav.changes")),
        h("p", { class: "muted" }, MA.t("changes.intro")),
        h("p", null, h("a", { href: "#/about" }, MA.t("changes.editAbout")), " \u00B7 ", h("a", { href: "#/maya" }, MA.t("changes.editMaya"))),
        applying.length ? ui.section(MA.t("changes.applying"), h("ul", { class: "cards" }, applying.map(function (p) { return row(p, tz); }))) : null,
        ui.section(MA.t("changes.waiting"), open.length ? h("ul", { class: "cards" }, open.map(function (p) { return row(p, tz); })) : ui.empty(MA.t("changes.noneWaiting"))),
        ui.section(MA.t("changes.history"), history.length ? h("ul", { class: "cards" }, history.map(function (p) { return row(p, tz); })) : ui.empty(MA.t("changes.noHistory")))
      ];
    });
  };

  function actionBar(ctx, p, rerender, problem) {
    var error = h("p", { class: "form-error", role: "alert" }, problem || null);
    function run(promise) {
      Array.prototype.forEach.call(bar.querySelectorAll("button"), function (b) { b.disabled = true; });
      promise.then(function (next) {
        ctx.refreshStatus();
        if (next && next.id && next.id !== p.id) ctx.navigate("#/changes/" + encodeURIComponent(next.id));
        else rerender();
      }, function (err) {
        Array.prototype.forEach.call(bar.querySelectorAll("button"), function (b) { b.disabled = false; });
        error.textContent = ui.errText(err);
        if (err && err.uncertain) { ctx.refreshStatus(); rerender(ui.errText(err)); }
      });
    }
    var bar = h("div", { class: "actions" });
    if (p.status === "waiting") {
      bar.appendChild(h("button", { class: "button primary", type: "button", on: { click: function () { run(ctx.api.approve(p.id)); } } }, MA.t("proposal.approve")));
      bar.appendChild(h("button", { class: "button", type: "button", on: { click: function () { run(ctx.api.decline(p.id)); } } }, MA.t("proposal.decline")));
    } else if (p.status === "check_failed") {
      bar.appendChild(h("button", { class: "button", type: "button", on: { click: function () { run(ctx.api.decline(p.id)); } } }, MA.t("proposal.dismiss")));
    } else if (p.status === "applied") {
      bar.appendChild(h("button", { class: "button", type: "button", on: { click: function () { run(ctx.api.rollBack(p.id)); } } }, MA.t("proposal.rollBack")));
    }
    return [bar, error];
  }

  function statusBlock(ctx, p) {
    var tz = ctx.tz;
    switch (p.status) {
      case "checking":
        return h("p", { class: "note", role: "status" }, MA.t("proposal.checking"));
      case "check_failed":
        return h("p", { class: "card warn-card", role: "status" }, MA.t("proposal.checkFailed", { reason: ui.reasonText(p.check.code) }));
      case "waiting":
        return [
          h("p", { class: "note" }, MA.t("proposal.checkPassed")),
          h("p", null, MA.t("apply.restartNote")),
          ctx.api.kind === "mock" ? h("p", { class: "muted small" }, MA.t("proposal.stepUpPreview")) : null
        ];
      case "applying":
        return h("p", { class: "note", role: "status" }, MA.tp("proposal.applyingSince", { time: d.ltr(f.time(p.applyStartedAt, tz)) }));
      case "applied":
        return h("p", { class: "note", role: "status" }, MA.tp("proposal.appliedAt", { time: d.ltr(f.dateTime(p.appliedAt, tz)), version: d.ltr(String(p.version)) }));
      case "rolled_back":
        return h("p", { class: "card warn-card", role: "status" }, MA.t("proposal.rolledBack", { reason: ui.reasonText(p.rollback.code) }));
      case "declined":
        return h("p", { class: "note" }, MA.t("proposal.declined"));
      default:
        return null;
    }
  }

  MA.views.change = function (ctx, params) {
    var tz = ctx.tz;
    return ctx.api.getProposal(params.id).then(function (p) {
      var holder = h("div");
      function rerender(problem) {
        ctx.api.getProposal(p.id).then(function (next) {
          if (!holder.isConnected) return;
          p = next;
          d.clear(holder);
          d.append(holder, body(problem));
        }, function () { /* keep what is shown; the next look may get through */ });
      }
      function body(problem) {
        return [
          h("h1", null, MA.t("proposal.title", { n: ui.proposalNumber(p) }), " ", ui.proposalStatus(p)),
          h("p", { class: "muted" }, MA.tp("proposal.byline", { author: ui.authorLabel(p.author), time: d.ltr(f.dateTime(p.createdAt, tz)) })),
          p.reason ? ui.section(MA.t("proposal.why"), d.userText(p.reason)) : null,
          ui.section(MA.t("proposal.what"), [ui.changeList(p.changes), ui.changeDetails(p.changes)]),
          ui.section(MA.t("proposal.state"), [statusBlock(ctx, p), actionBar(ctx, p, rerender, problem)])
        ];
      }
      d.append(holder, body());
      // Follow a change while it is checked or applied.
      var timer = setInterval(function () {
        if (p.status === "checking" || p.status === "applying") rerender();
      }, ctx.api.kind === "mock" ? 1000 : 5000);
      ctx.onLeave(function () { clearInterval(timer); });
      return [h("p", { class: "breadcrumb" }, h("a", { href: "#/changes" }, MA.t("nav.changes"))), holder];
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
