/* Sign-in screen and the account area in the header.
 * The real sign-in is a trip to Google's own consent screen, run by the server (app/API.md, "Sign-in").
 * The panel never sees a Google password or token; the server sets an HttpOnly session cookie. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, ui = MA.views.ui;

  // What the server says about the last trip to Google: /?signin=<outcome>.
  var OUTCOMES = ["cancelled", "sign_in_failed", "email_not_verified", "not_invited", "step_up_required"];
  MA.signinOutcomes = OUTCOMES;

  /** opts: { lapsed: true } when an earlier session ended; onAuth(auth) once signed in (the made-up backend). */
  MA.views.signIn = function (ctx, auth, opts) {
    opts = opts || {};
    var preview = ctx.api.kind === "mock";
    var status = h("p", { class: "muted small", role: "status" });
    var error = h("p", { class: "form-error", role: "alert" });
    var buttons = [];

    function start(provider, button) {
      error.textContent = "";
      buttons.forEach(function (b) { b.disabled = true; });
      status.textContent = preview ? MA.t("signin.previewGoing") : MA.t("signin.going");
      ctx.api.signIn(provider, { returnTo: "/" + (root.location.hash || "#/home") }).then(function (next) {
        if (next) opts.onAuth(next);
      }, function (err) {
        buttons.forEach(function (b) { b.disabled = false; });
        status.textContent = "";
        error.textContent = MA.strings["error." + err.code] ? MA.t("error." + err.code) : MA.t("error.generic");
        button.focus();
      });
    }

    var providers = (auth && auth.providers) || MA.api.PROVIDERS;
    providers.forEach(function (p) {
      var b = h("button", { class: "button provider", type: "button", id: "signin-" + p,
        on: { click: function () { start(p, b); } } }, MA.t("signin.with." + p));
      buttons.push(b);
    });

    var who = null;
    if (preview) {
      var choices = [["owner", "signin.previewOwner"], ["setup", "signin.previewNew"]];
      who = h("fieldset", { class: "preview-choice" },
        h("legend", null, MA.t("signin.previewWho")),
        choices.map(function (c, i) {
          var input = h("input", { type: "radio", name: "pv-who", id: "pv-who-" + c[0], value: c[0], checked: i === 0,
            on: { change: function () { ctx.api.preview.setWho(c[0]); } } });
          return h("div", { class: "radio" }, input, h("label", { for: "pv-who-" + c[0] }, MA.t(c[1])));
        }));
      ctx.api.preview.setWho("owner");
    }

    return h("div", { class: "signin" },
      h("div", { class: "signin-card card" },
        h("p", { class: "brand-lg" }, h("span", { class: "orb", "aria-hidden": "true" }), "Mayassist"),
        h("h1", null, MA.t("signin.title")),
        opts.lapsed ? h("p", { class: "note", role: "status" }, MA.t("signin.lapsed")) : null,
        opts.outcome && opts.outcome !== "ok" ? h("p", { class: "note", role: "status" },
          MA.t(OUTCOMES.indexOf(opts.outcome) >= 0 ? "signin.outcome." + opts.outcome : "signin.outcome.sign_in_failed")) : null,
        h("p", null, MA.t("signin.intro")),
        h("div", { class: "actions" }, buttons),
        status, error,
        h("p", { class: "muted small" }, MA.t("signin.what")),
        who,
        h("p", { class: "small" }, MA.tp("signin.noAccount", {
          email: h("a", { href: "mailto:team@mayassist.ai" }, d.ltr("team@mayassist.ai"))
        }))));
  };

  /** The header's account area: who is signed in, and Sign out. */
  MA.views.accountArea = function (ctx, auth, onSignedOut) {
    if (!auth || !auth.signedIn) return null;
    var user = auth.user || {};
    var out = h("button", { class: "button quiet", type: "button", id: "sign-out", on: { click: function () {
      out.disabled = true;
      ctx.api.signOut().then(onSignedOut, function () { out.disabled = false; });
    } } }, MA.t("signin.out"));
    return h("div", { class: "account-area" },
      h("span", { class: "who", title: user.email || "" }, d.name(user.displayName || user.email || "")),
      out);
  };

  ui.signedInAs = function (auth) {
    if (!auth || !auth.signedIn || !auth.user) return null;
    return h("p", null, MA.tp("settings.signedInAs", { email: d.ltr(auth.user.email) }));
  };
})(typeof window !== "undefined" ? window : globalThis);
