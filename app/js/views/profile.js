/* About you and Maya: today's settings, and the form that proposes a change (SITE_DESIGN.md \u00A75.5).
 * Every change is a proposal: the server checks it with Maya's own parsers, then Maya restarts to apply it,
 * and a change she can't start with is rolled back by itself. The AI-disclosure line is locked. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, api = MA.api, ui = MA.views.ui;

  function zoneList() {
    try { return Intl.supportedValuesOf("timeZone"); } catch (e) { return []; }
  }

  /** Early hints only. The server's check decides. */
  function hint(path, value) {
    var rule = api.EDITABLE[path];
    if (rule.kind === "text") {
      if (!value.trim()) return MA.t("refusal.value_empty");
      if (value.length > rule.max) return MA.t("form.tooLong", { max: rule.max });
      if (d.hasControls(value)) return MA.t("refusal.value_has_controls");
    }
    if (rule.kind === "zone" && !f.isValidZone(value)) return MA.t("refusal.tz_unknown");
    if (rule.kind === "clock" && !f.isClock(value)) return MA.t("refusal.clock_invalid");
    return "";
  }

  function field(path, label, current, extra) {
    var rule = api.EDITABLE[path];
    var id = "f-" + path.replace(/\./g, "-");
    var hintId = id + "-hint";
    var input;
    if (rule.kind === "choice") {
      input = h("select", { id: id, name: path },
        rule.options.map(function (o) {
          var text = path === "about.language" ? f.languageName(o) : MA.t("tone." + o);
          return h("option", { value: o, selected: o === current }, text);
        }));
    } else {
      var attrs = { id: id, name: path, value: current, dir: rule.kind === "text" ? "auto" : "ltr", "aria-describedby": hintId, autocomplete: "off" };
      if (rule.kind === "clock") { attrs.inputmode = "numeric"; attrs.placeholder = "HH:MM"; attrs.size = 6; }
      if (rule.kind === "zone") { attrs.list = "zones"; attrs.spellcheck = "false"; }
      if (rule.max) attrs.maxlength = String(rule.max + 20);
      input = h("input", attrs);
    }
    return h("div", { class: "field" },
      h("label", { for: id }, label),
      extra ? h("p", { class: "muted small" }, extra) : null,
      input,
      h("p", { class: "field-hint", id: hintId, role: "status" }));
  }

  /** A form whose submit proposes the changed fields with "approve now", then shows the change's page. */
  function editForm(ctx, fields, current, onCancel) {
    var reason = h("textarea", { id: "f-reason", rows: "2", dir: "auto", maxlength: "500" });
    var formError = h("p", { class: "form-error", role: "alert" });
    var submit = h("button", { class: "button primary", type: "submit" }, MA.t("form.checkAndApply"));
    var form = h("form", { class: "card edit-form", novalidate: true },
      fields,
      h("div", { class: "field" }, h("label", { for: "f-reason" }, MA.t("form.why")), reason),
      h("p", { class: "note" }, MA.t("apply.restartNote")),
      formError,
      h("div", { class: "actions" }, submit,
        h("button", { class: "button", type: "button", on: { click: onCancel } }, MA.t("action.cancel"))));

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      formError.textContent = "";
      var changes = [], bad = false;
      Object.keys(current).forEach(function (path) {
        var el = form.elements[path];
        if (!el) return;
        var value = el.value;
        var hintEl = form.querySelector("#" + el.id + "-hint");
        var problem = el.tagName === "SELECT" ? "" : hint(path, value);
        hintEl.textContent = problem;
        el.setAttribute("aria-invalid", problem ? "true" : "false");
        if (problem) bad = true;
        if (value !== current[path]) changes.push({ path: path, to: value });
      });
      if (bad) { formError.textContent = MA.t("form.fixFirst"); return; }
      if (!changes.length) { formError.textContent = MA.t("form.nothingChanged"); return; }
      submit.disabled = true;
      ctx.api.propose({ changes: changes, reason: reason.value, approveNow: true }).then(function (p) {
        ctx.navigate("#/changes/" + encodeURIComponent(p.id));
      }, function (err) {
        submit.disabled = false;
        d.clear(formError);
        d.append(formError, [ui.errText(err), err && err.uncertain ? [" ", h("a", { href: "#/changes" }, MA.t("nav.changes"))] : null]);
      });
    });
    return form;
  }

  function factsAndEdit(ctx, title, intro, rows, fields, current, extraAfter) {
    var holder = h("div");
    function showFacts() {
      d.clear(holder);
      d.append(holder, [
        h("dl", { class: "facts" }, rows),
        h("button", { class: "button", type: "button", on: { click: showForm } }, MA.t("action.edit"))
      ]);
    }
    function showForm() {
      d.clear(holder);
      holder.appendChild(editForm(ctx, fields(), current, showFacts));
      var first = holder.querySelector("input, select");
      if (first) first.focus();
    }
    showFacts();
    return [h("h1", null, title), intro ? h("p", { class: "muted" }, intro) : null, holder, extraAfter || null];
  }

  MA.views.about = function (ctx) {
    return ctx.api.getProfile().then(function (profile) {
      var a = profile.about;
      var current = {
        "about.name": a.name, "about.calledAs": a.calledAs, "about.language": a.language,
        "about.timeZone": a.timeZone, "about.workingHours.start": a.workingHours.start, "about.workingHours.end": a.workingHours.end
      };
      var rows = [
        h("dt", null, MA.t("about.name")), h("dd", null, d.name(a.name)),
        h("dt", null, MA.t("about.calledAs")), h("dd", null, d.name(a.calledAs)),
        h("dt", null, MA.t("about.language")), h("dd", null, f.languageName(a.language)),
        h("dt", null, MA.t("about.timeZone")), h("dd", null, d.ltr(a.timeZone)),
        h("dt", null, MA.t("about.workingHours")), h("dd", null, MA.tp("about.hoursValue", { start: d.ltr(a.workingHours.start), end: d.ltr(a.workingHours.end) }))
      ];
      function fields() {
        return [
          h("datalist", { id: "zones" }, zoneList().map(function (z) { return h("option", { value: z }); })),
          field("about.name", MA.t("about.name"), a.name),
          field("about.calledAs", MA.t("about.calledAs"), a.calledAs, MA.t("about.calledAsHelp")),
          field("about.language", MA.t("about.language"), a.language),
          field("about.timeZone", MA.t("about.timeZone"), a.timeZone, MA.t("about.timeZoneHelp")),
          field("about.workingHours.start", MA.t("about.dayStarts"), a.workingHours.start),
          field("about.workingHours.end", MA.t("about.dayEnds"), a.workingHours.end)
        ];
      }
      return factsAndEdit(ctx, MA.t("nav.about"), MA.t("about.intro"), rows, fields, current,
        h("p", { class: "muted small" }, MA.tp("profile.version", { version: d.ltr(String(profile.version)) })));
    });
  };

  MA.views.maya = function (ctx) {
    return ctx.api.getProfile().then(function (profile) {
      var m = profile.maya;
      var current = { "maya.nameWithOthers": m.nameWithOthers, "maya.tone": m.tone };
      var rows = [
        h("dt", null, MA.t("maya.nameWithOthers")), h("dd", null, d.name(m.nameWithOthers)),
        h("dt", null, MA.t("maya.tone")), h("dd", null, MA.t("tone." + m.tone), h("span", { class: "muted small block" }, MA.t("tone." + m.tone + ".help")))
      ];
      function fields() {
        return [
          field("maya.nameWithOthers", MA.t("maya.nameWithOthers"), m.nameWithOthers, MA.t("maya.nameHelp")),
          field("maya.tone", MA.t("maya.tone"), m.tone, MA.t("maya.toneHelp"))
        ];
      }
      var locked = ui.section(MA.t("maya.disclosure"), [
        h("blockquote", { class: "card locked" }, d.userText(m.disclosure)),
        h("p", { class: "muted small" }, MA.t("maya.disclosureLocked"))
      ]);
      return factsAndEdit(ctx, MA.t("nav.maya"), MA.t("maya.intro"), rows, fields, current, locked);
    });
  };

  // Shared with the setup steps (views/setup.js), which use the same fields and the same early hints.
  ui.field = field;
  ui.fieldHint = hint;
  ui.zoneList = zoneList;
})(typeof window !== "undefined" ? window : globalThis);
