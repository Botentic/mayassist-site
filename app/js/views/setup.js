/* Setting Maya up, step by step, for a new owner (SITE_DESIGN.md \u00A75.6).
 * Steps: About you, Your Maya, Maya's phone, WhatsApp, Google Calendar (can skip), People (can skip),
 * Test and start. Each step is saved on the server as it is finished, so the owner can stop and come back.
 * Maya stays paused until the owner presses Start Maya. Nothing is sent to anyone before the test message,
 * and that one goes only to the owner's own number. */
(function (root) {
  "use strict";
  var MA = root.MA, d = MA.dom, h = d.h, f = MA.format, api = MA.api, ui = MA.views.ui;
  var PHONE = /^\+[0-9][0-9 ]{6,19}$/;

  /* Setup's own wording wins for codes that mean something else elsewhere (busy, locked, not_available). */
  function errText(err) {
    var code = err && err.code;
    if (MA.strings["setup.error." + code]) return MA.t("setup.error." + code);
    return MA.strings["error." + code] ? MA.t("error." + code) : MA.t("error.generic");
  }
  /* Steps the server lists in notBuilt (their save answers 501) are shown as not ready, and passed by. */
  function notBuilt(s, id) { return (s.notBuilt || []).indexOf(id) >= 0; }
  function isClosed(state) { return state === "done" || state === "skipped"; }

  /** opts.onStarted(auth): called when the owner has pressed Start Maya. */
  MA.views.setup = function (ctx, opts) {
    opts = opts || {};
    var holder = h("div", { class: "setup" });
    var st = { setup: null, current: null, timer: null, flash: null };
    var preview = ctx.api.kind === "mock";
    ctx.onLeave(stopPolling);

    function stopPolling() { if (st.timer) { clearTimeout(st.timer); st.timer = null; } }

    function firstOpen(s, from) {
      var ids = api.SETUP_STEPS;
      for (var i = from || 0; i < ids.length; i++) {
        var step = s.steps.filter(function (x) { return x.id === ids[i]; })[0];
        if (!isClosed(step.state) && !notBuilt(s, ids[i])) return ids[i];
      }
      return "test";
    }
    function go(id) { stopPolling(); st.current = id; draw(true); }
    function goNext() { go(firstOpen(st.setup, api.SETUP_STEPS.indexOf(st.current) + 1)); }
    function goBack() { var i = api.SETUP_STEPS.indexOf(st.current); if (i > 0) go(api.SETUP_STEPS[i - 1]); }

    /** Save a step; on success move on (or stay, for steps that wait on something). */
    function save(id, data, button, error, stay) {
      button.disabled = true;
      error.textContent = "";
      return ctx.api.saveSetupStep(id, data).then(function (s) {
        st.setup = s;
        if (stay) draw(false); else goNext();
        return s;
      }, function (err) {
        button.disabled = false;
        error.textContent = errText(err);
        error.dataset.code = (err && err.code) || "";
        return null;
      });
    }

    function nav(primary, extra) {
      var i = api.SETUP_STEPS.indexOf(st.current);
      return h("div", { class: "actions" },
        primary,
        extra || null,
        i > 0 ? h("button", { class: "button quiet", type: "button", on: { click: goBack } }, MA.t("setup.back")) : null);
    }

    // ---- Steps ----

    function aboutStep(s) {
      var a = s.about;
      var tz = a.timeZone || f.viewerZone() || "";
      var paths = ["about.name", "about.calledAs", "about.language", "about.timeZone", "about.workingHours.start", "about.workingHours.end"];
      var error = h("p", { class: "form-error", role: "alert" });
      var submit = h("button", { class: "button primary", type: "submit" }, MA.t("setup.saveNext"));
      var form = h("form", { class: "edit-form", novalidate: true },
        h("p", { class: "muted" }, MA.t("setup.about.intro")),
        ui.field("about.name", MA.t("about.name"), a.name),
        ui.field("about.calledAs", MA.t("about.calledAs"), a.calledAs, MA.t("about.calledAsHelp")),
        ui.field("about.language", MA.t("about.language"), a.language),
        ui.field("about.timeZone", MA.t("about.timeZone"), tz, a.timeZone ? MA.t("about.timeZoneHelp") : MA.t("setup.about.tzDetected")),
        h("datalist", { id: "zones" }, ui.zoneList().map(function (z) { return h("option", { value: z }); })),
        h("div", { class: "row" },
          ui.field("about.workingHours.start", MA.t("about.dayStarts"), a.workingHours.start),
          ui.field("about.workingHours.end", MA.t("about.dayEnds"), a.workingHours.end)),
        error, nav(submit));
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var bad = false, v = {};
        paths.forEach(function (p) {
          var el = form.elements[p];
          var problem = el.tagName === "SELECT" ? "" : ui.fieldHint(p, el.value);
          form.querySelector("#" + el.id + "-hint").textContent = problem;
          el.setAttribute("aria-invalid", problem ? "true" : "false");
          if (problem) bad = true;
          v[p] = el.value.trim();
        });
        if (bad) { error.textContent = MA.t("form.fixFirst"); return; }
        save("about", {
          name: v["about.name"], calledAs: v["about.calledAs"], language: v["about.language"], timeZone: v["about.timeZone"],
          workingHours: { start: v["about.workingHours.start"], end: v["about.workingHours.end"] }
        }, submit, error);
      });
      return form;
    }

    function mayaStep(s) {
      var m = s.maya;
      var error = h("p", { class: "form-error", role: "alert" });
      var submit = h("button", { class: "button primary", type: "submit" }, MA.t("setup.saveNext"));
      var tones = api.EDITABLE["maya.tone"].options;
      var form = h("form", { class: "edit-form", novalidate: true },
        h("p", { class: "muted" }, MA.t("setup.maya.intro")),
        ui.field("maya.nameWithOthers", MA.t("maya.nameWithOthers"), m.nameWithOthers, MA.t("maya.nameHelp")),
        h("fieldset", null,
          h("legend", null, MA.t("maya.tone")),
          tones.map(function (t) {
            return h("div", { class: "radio" },
              h("input", { type: "radio", name: "tone", id: "tone-" + t, value: t, checked: m.tone === t }),
              h("label", { for: "tone-" + t }, h("strong", null, MA.t("tone." + t)), " ", h("span", { class: "muted" }, MA.t("setup.tone." + t))));
          })),
        h("div", { class: "locked card" },
          h("p", { class: "small muted" }, MA.t("maya.disclosureLocked")),
          d.userText(m.disclosure)),
        error, nav(submit));
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var el = form.elements["maya.nameWithOthers"];
        var problem = ui.fieldHint("maya.nameWithOthers", el.value);
        form.querySelector("#" + el.id + "-hint").textContent = problem;
        if (problem) { error.textContent = MA.t("form.fixFirst"); return; }
        var tone = form.querySelector('input[name="tone"]:checked');
        save("maya", { nameWithOthers: el.value.trim(), tone: tone ? tone.value : m.tone }, submit, error);
      });
      return form;
    }

    function phoneField(id, label, value, help) {
      return h("div", { class: "field" },
        h("label", { for: id }, label),
        help ? h("p", { class: "muted small" }, help) : null,
        h("input", { id: id, name: id, type: "tel", value: value || "", dir: "ltr", inputmode: "tel", autocomplete: "off", placeholder: "+999 555 0100", "aria-describedby": id + "-hint" }),
        h("p", { class: "field-hint", id: id + "-hint", role: "status" }));
    }

    function phoneStep(s) {
      var p = s.phone || {};
      var error = h("p", { class: "form-error", role: "alert" });
      var submit = h("button", { class: "button primary", type: "submit" }, MA.t("setup.saveNext"));
      var kinds = ["spare_phone", "esim"];
      var form = h("form", { class: "edit-form", novalidate: true },
        h("p", null, MA.t("setup.phone.intro")),
        h("ol", { class: "need-list" }, ["setup.phone.need1", "setup.phone.need2", "setup.phone.need3"].map(function (k) { return h("li", null, MA.t(k)); })),
        h("fieldset", null,
          h("legend", null, MA.t("setup.phone.kind")),
          kinds.map(function (k, i) {
            return h("div", { class: "radio" },
              h("input", { type: "radio", name: "kind", id: "kind-" + k, value: k, checked: p.kind ? p.kind === k : i === 0 }),
              h("label", { for: "kind-" + k }, h("strong", null, MA.t("setup.phone." + k)), " ", h("span", { class: "muted" }, MA.t("setup.phone." + k + "Help"))));
          })),
        phoneField("maya-number", MA.t("setup.phone.mayaNumber"), p.mayaNumber, MA.t("setup.phone.mayaNumberHelp")),
        phoneField("owner-number", MA.t("setup.phone.ownerNumber"), p.ownerNumber, MA.t("setup.phone.ownerNumberHelp")),
        preview ? h("p", { class: "muted small" }, MA.t("setup.phone.previewNumbers")) : null,
        error, nav(submit));
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var bad = false;
        ["maya-number", "owner-number"].forEach(function (id) {
          var el = form.elements[id];
          var ok = PHONE.test(el.value.trim());
          form.querySelector("#" + id + "-hint").textContent = ok ? "" : MA.t("setup.phone.badNumber");
          el.setAttribute("aria-invalid", ok ? "false" : "true");
          if (!ok) bad = true;
        });
        if (bad) { error.textContent = MA.t("form.fixFirst"); return; }
        var kind = form.querySelector('input[name="kind"]:checked');
        save("phone", { mayaNumber: form.elements["maya-number"].value.trim(), ownerNumber: form.elements["owner-number"].value.trim(), kind: kind ? kind.value : "spare_phone" }, submit, error);
      });
      return form;
    }

    function whatsappStep(s) {
      var w = s.whatsapp;
      var error = h("p", { class: "form-error", role: "alert" });
      var zone = (s.about && s.about.timeZone) || f.viewerZone() || "UTC";
      var pairing = w.pairing || null;
      if (w.state === "linked") {
        return [
          h("p", null, ui.pill("running", MA.t("wa.linked")), " ", MA.tp("setup.wa.linkedTo", { number: d.ltr(s.phone.mayaNumber) })),
          nav(h("button", { class: "button primary", type: "button", on: { click: goNext } }, MA.t("setup.next")))
        ];
      }
      if (w.state === "not_available") {
        return [h("p", null, MA.t("setup.wa.notAvailable")), nav(null)];
      }
      if (w.state === "needs_phone") {
        return [h("p", null, MA.t("setup.wa.needsPhone")),
          nav(h("button", { class: "button primary", type: "button", on: { click: function () { go("phone"); } } }, MA.t("setup.step.phone")))];
      }
      /* A new code needs the notice the owner already accepted, so the version is the one the server shows now. */
      function askCode(button) {
        if (!w.notice || !w.notice.version) { error.textContent = MA.t("setup.wa.noNotice"); return; }
        save("whatsapp", { acknowledge: true, noticeVersion: w.notice.version }, button, error, true).then(function (r) {
          if (!r && error.dataset.code === "notice_changed") { st.flash = error.textContent; refresh(); }
        });
      }
      if (pairing && (pairing.state === "code" || pairing.state === "waiting")) {
        poll();
        var again = h("button", { class: "button", type: "button", on: { click: function () { askCode(this); } } }, MA.t("setup.wa.newCode"));
        if (pairing.state === "waiting") {
          return [h("p", { role: "status" }, MA.t("setup.wa.codeComing")), error, nav(null)];
        }
        return [
          h("p", null, MA.t("setup.wa.codeIntro")),
          h("p", { class: "pair-code" }, d.ltr(pairing.code, "code")),
          h("ol", { class: "need-list" }, ["setup.wa.how1", "setup.wa.how2", "setup.wa.how3"].map(function (k) { return h("li", null, MA.t(k)); })),
          pairing.expiresAt ? h("p", { class: "muted small" }, MA.tp("setup.wa.expires", { time: d.ltr(f.time(pairing.expiresAt, zone)) })) : null,
          h("p", { class: "muted", role: "status" }, MA.t("setup.wa.waiting")),
          preview ? h("p", null, h("button", { class: "button", type: "button", id: "pv-link-now", on: { click: function () {
            ctx.api.preview.linkWhatsappNow();
            stopPolling();
            refresh();
          } } }, MA.t("setup.wa.previewLink"))) : null,
          error,
          nav(again)
        ];
      }
      var flash = st.flash ? h("p", { class: "form-error", role: "alert" }, st.flash) : null;
      st.flash = null;
      var failed = pairing && pairing.state === "failed"
        ? h("p", { class: "form-error" }, MA.t(MA.strings["setup.wa.failed." + pairing.reason] ? "setup.wa.failed." + pairing.reason : "setup.wa.failed"))
        : null;
      if (!w.notice || !w.notice.text) {
        return [failed, h("p", { class: "form-error" }, MA.t("setup.wa.noNotice")), nav(null)];
      }
      var accepted = Boolean(w.acknowledgedAt);
      var ack = h("input", { type: "checkbox", id: "wa-ack", checked: accepted });
      var submit = h("button", { class: "button primary", type: "button", on: { click: function () {
        if (!ack.checked) { error.textContent = MA.t("setup.wa.ackFirst"); ack.focus(); return; }
        askCode(submit);
      } } }, MA.t("setup.wa.getCode"));
      return [
        flash, failed,
        h("p", null, MA.t("setup.wa.intro")),
        /* The server's text, shown as it is (it records the version the owner accepts). */
        h("div", { class: "card notice" },
          h("h3", null, MA.t("setup.wa.noticeTitle")),
          h("p", null, w.notice.text),
          h("p", { class: "muted small" }, MA.tp("setup.wa.noticeVersion", { version: d.ltr(w.notice.version, "code") }))),
        h("div", { class: "radio" }, ack, h("label", { for: "wa-ack" }, MA.t("setup.wa.ack"))),
        accepted ? h("p", { class: "muted small" }, MA.tp("setup.wa.acceptedAt", { time: d.ltr(f.time(w.acknowledgedAt, zone)) })) : null,
        error, nav(submit)
      ];
    }

    function poll() {
      stopPolling();
      st.timer = setTimeout(function () {
        st.timer = null;
        ctx.api.getPairing().then(function (w) {
          if (st.current !== "whatsapp") return;
          var p = w.pairing && w.pairing.state;
          var shown = st.setup.whatsapp.pairing && st.setup.whatsapp.pairing.state;
          if (w.state === "linked" || p !== shown) refresh(); else poll();
        }, function () { poll(); });
      }, preview ? 1000 : 3000);
    }
    function refresh() { return ctx.api.getSetup().then(function (s) { st.setup = s; draw(false); }); }

    function googleStep(s) {
      var g = s.google;
      var error = h("p", { class: "form-error", role: "alert" });
      if (g.state === "connected") {
        return [
          h("p", null, ui.pill("running", MA.t("google.connected")), " ", MA.tp("conn.googleAccount", { account: d.ltr(g.account) })),
          nav(h("button", { class: "button primary", type: "button", on: { click: goNext } }, MA.t("setup.next")))
        ];
      }
      var connect = h("button", { class: "button primary", type: "button", on: { click: function () {
        connect.disabled = true;
        error.textContent = "";
        ctx.api.connectGoogle({ returnTo: "/#/home" }).then(function (next) { st.setup = next; goNext(); },
          function (err) { connect.disabled = false; error.textContent = errText(err); });
      } } }, MA.t("setup.google.connect"));
      var skip = h("button", { class: "button", type: "button", on: { click: function () { save("google", { skip: true }, skip, error); } } }, MA.t("setup.skip"));
      return [
        h("p", null, MA.t("setup.google.intro")),
        h("ul", null, (g.scopes || []).map(function (sc) { return h("li", null, d.ltr(sc.id, "code"), ": ", sc.why); })),
        h("p", { class: "muted small" }, MA.t("setup.google.separate")),
        preview ? h("p", { class: "muted small" }, MA.t("setup.google.preview")) : null,
        h("p", { class: "muted small" }, MA.t("setup.google.skipNote")),
        error, nav(connect, skip)
      ];
    }

    function peopleStep(s) {
      var error = h("p", { class: "form-error", role: "alert" });
      var rows = h("div", { class: "people-rows" });
      var n = 0;
      function addRow() {
        n += 1;
        var id = "np" + n;
        var row = h("fieldset", { class: "person-entry" },
          h("legend", null, MA.t("setup.people.person", { n: n })),
          h("div", { class: "field" }, h("label", { for: id + "-name" }, MA.t("setup.people.name")),
            h("input", { id: id + "-name", dir: "auto", autocomplete: "off", maxlength: "80" })),
          h("div", { class: "field" }, h("label", { for: id + "-phone" }, MA.t("setup.people.phone")),
            h("input", { id: id + "-phone", type: "tel", dir: "ltr", inputmode: "tel", autocomplete: "off", placeholder: "+999 555 0101" })),
          h("div", { class: "field" }, h("label", { for: id + "-tier" }, MA.t("setup.people.tier")),
            h("select", { id: id + "-tier" }, s.tiers.map(function (t) { return h("option", { value: String(t.level), selected: t.level === 3 }, t.phrase); }))));
        rows.appendChild(row);
        return row;
      }
      addRow();
      var submit = h("button", { class: "button primary", type: "button", on: { click: function () {
        var list = [];
        Array.prototype.forEach.call(rows.querySelectorAll(".person-entry"), function (row) {
          var inputs = row.querySelectorAll("input, select");
          var name = inputs[0].value.trim(), phone = inputs[1].value.trim();
          if (!name && !phone) return;
          list.push({ name: name, phone: phone, tier: Number(inputs[2].value) });
        });
        if (!list.length) { error.textContent = MA.t("setup.people.none"); return; }
        save("people", { people: list }, submit, error);
      } } }, MA.t("setup.people.save"));
      var skip = h("button", { class: "button", type: "button", on: { click: function () { save("people", { people: [] }, skip, error); } } }, MA.t("setup.skip"));
      var already = s.people.length ? h("p", null, MA.tp("setup.people.already", { count: String(s.people.length) })) : null;
      return [
        h("p", null, MA.t("setup.people.intro")),
        h("p", { class: "muted small" }, MA.t("setup.people.nothingSent")),
        already,
        rows,
        h("p", null, h("button", { class: "button quiet", type: "button", on: { click: function () { addRow().querySelector("input").focus(); } } }, MA.t("setup.people.add"))),
        error, nav(submit, skip)
      ];
    }

    function testStep(s) {
      var error = h("p", { class: "form-error", role: "alert" });
      var linked = s.whatsapp.state === "linked";
      var missing = s.steps.filter(function (x) { return !x.optional && x.state !== "done" && x.id !== "test"; });
      var send = h("button", { class: "button", type: "button", disabled: !linked, on: { click: function () {
        save("test", {}, send, error, true);
      } } }, s.test.sentAt ? MA.t("setup.test.sendAgain") : MA.t("setup.test.send"));
      var startBtn = h("button", { class: "button primary", type: "button", id: "start-maya", disabled: !s.canStart, on: { click: function () {
        startBtn.disabled = true;
        error.textContent = "";
        ctx.api.startMaya().then(function (auth) { stopPolling(); opts.onStarted(auth); },
          function (err) { startBtn.disabled = false; error.textContent = errText(err); });
      } } }, MA.t("setup.test.start"));
      return [
        h("p", null, MA.t("setup.test.intro")),
        h("div", { class: "bubble" }, h("span", { class: "who" }, d.name(s.maya.nameWithOthers)), d.userText(s.test.line)),
        h("p", null, send),
        s.test.sentAt ? h("p", { role: "status" }, MA.tp("setup.test.sent", {
          number: d.ltr(s.phone.ownerNumber), time: d.ltr(f.time(s.test.sentAt, s.about.timeZone || f.viewerZone() || "UTC"))
        })) : null,
        !linked ? h("p", { class: "muted" }, MA.t("setup.test.needWhatsapp")) : null,
        missing.length ? h("p", { class: "muted" }, MA.t("setup.test.missing", { steps: missing.map(function (x) { return MA.t("setup.step." + x.id); }).join(", ") })) : null,
        h("p", { class: "note" }, MA.t("setup.test.startNote")),
        error, nav(startBtn)
      ];
    }

    var STEP = { about: aboutStep, maya: mayaStep, phone: phoneStep, whatsapp: whatsappStep, google: googleStep, people: peopleStep, test: testStep };

    function notBuiltStep() {
      var i = api.SETUP_STEPS.indexOf(st.current);
      var next = i < api.SETUP_STEPS.length - 1
        ? h("button", { class: "button primary", type: "button", on: { click: function () { go(api.SETUP_STEPS[i + 1]); } } }, MA.t("setup.next"))
        : null;
      return [ui.notBuilt(), nav(next)];
    }

    function draw(focus) {
      var s = st.setup;
      d.clear(holder);
      var closed = s.steps.filter(function (x) { return isClosed(x.state); }).length;
      var title = h("h2", { id: "setup-step-title", tabindex: "-1" }, MA.t("setup.step." + st.current));
      d.append(holder, [
        h("h1", null, MA.t("setup.title")),
        h("p", { class: "muted" }, MA.t("setup.intro")),
        h("div", { class: "setup-layout" },
          h("nav", { class: "setup-steps", "aria-label": MA.t("setup.stepsLabel") },
            h("p", { class: "small muted" }, MA.t("setup.progress", { done: String(closed), total: String(s.steps.length) })),
            h("ol", null, s.steps.map(function (x) {
              var here = x.id === st.current;
              return h("li", { class: "st-" + x.state + (here ? " here" : "") },
                h("button", { type: "button", class: "step-link", "aria-current": here ? "step" : null, on: { click: function () { go(x.id); } } },
                  h("span", { class: "step-name" }, MA.t("setup.step." + x.id)),
                  h("span", { class: "step-state" }, MA.t("setup.state." + x.state) + (x.optional && x.state === "todo" ? " \u00B7 " + MA.t("setup.optional") : ""))));
            }))),
          h("section", { class: "card setup-step", "aria-labelledby": "setup-step-title" }, title,
            notBuilt(s, st.current) ? notBuiltStep() : STEP[st.current](s)))
      ]);
      if (focus) title.focus();
    }

    return ctx.api.getSetup().then(function (s) {
      st.setup = s;
      st.current = firstOpen(s, 0);
      draw(false);
      return holder;
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
