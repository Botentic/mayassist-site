/* Mayassist panel: safe DOM building and text-direction helpers (SITE_DESIGN.md \u00A76).
 *
 * Rules this file enforces:
 * - User text is always inserted as text (text nodes), never parsed as HTML. There is no way to pass HTML in.
 * - Inline user values are isolated in <bdi>; blocks of user text get dir="auto".
 * - Phone numbers, e-mail addresses and codes are left-to-right islands.
 * - Direction-control characters are removed from names for display (and flagged), and shown as visible
 *   markers in free text.
 */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};

  // U+202A-U+202E (embeddings, overrides), U+2066-U+2069 (isolates), U+200E/U+200F (marks).
  var BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g;

  function asText(value) {
    return value === null || value === undefined ? "" : String(value);
  }

  /** A name as shown: control characters removed, and whether any were there. */
  function cleanName(typed) {
    var text = asText(typed);
    var shown = text.replace(BIDI_CONTROLS, "");
    return { shown: shown, hadControls: shown !== text };
  }

  /** Free text as shown: each control character becomes a visible marker such as [U+202E]. */
  function markControls(typed) {
    return asText(typed).replace(BIDI_CONTROLS, function (ch) {
      return "[U+" + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0") + "]";
    });
  }

  function hasControls(typed) {
    BIDI_CONTROLS.lastIndex = 0;
    return BIDI_CONTROLS.test(asText(typed));
  }

  var FORBIDDEN_ATTRS = { innerHTML: 1, outerHTML: 1, srcdoc: 1 };

  function doc() {
    return root.document;
  }

  function append(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      child.forEach(function (c) { append(parent, c); });
      return;
    }
    if (typeof child === "string" || typeof child === "number") {
      parent.appendChild(doc().createTextNode(String(child)));
      return;
    }
    parent.appendChild(child);
  }

  /**
   * h("p", { class: "note", on: { click: fn } }, "text", node, [more])
   * Strings become text nodes. Attribute values are set with setAttribute, so they are never parsed.
   */
  function h(tag, attrs) {
    var el = doc().createElement(tag);
    var children = Array.prototype.slice.call(arguments, 2);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (FORBIDDEN_ATTRS[key] || /^on./i.test(key)) throw new Error("h(): '" + key + "' is not allowed; use text, and on: { event: fn } for handlers");
        if (value === null || value === undefined || value === false) return;
        if (key === "on") {
          Object.keys(value).forEach(function (ev) { el.addEventListener(ev, value[ev]); });
        } else if (key === "text") {
          el.textContent = asText(value);
        } else if (key === "class") {
          el.className = value;
        } else if (key === "hidden" || key === "disabled" || key === "required" || key === "checked" || key === "selected") {
          if (value) el.setAttribute(key, "");
          if (key === "checked" || key === "selected" || key === "disabled") el[key] = Boolean(value);
        } else if (key === "value") {
          el.value = asText(value);
        } else {
          el.setAttribute(key, value === true ? "" : asText(value));
        }
      });
    }
    append(el, children);
    return el;
  }

  /** An inline person name: isolated, controls removed, with a warning mark if any were there. */
  function name(typed) {
    var c = cleanName(typed);
    var el = h("bdi", { class: "user-value" }, c.shown || "\u2014");
    if (!c.hadControls) return el;
    return [el, h("span", { class: "warn-mark", title: MA.t("name.controlsTitle"), "aria-label": MA.t("name.controlsTitle") }, "\u26A0")];
  }

  /** Any other inline user value (a title, a place): isolated, controls shown as markers. */
  function value(typed) {
    return h("bdi", { class: "user-value" }, markControls(typed));
  }

  /** Always left-to-right: phone numbers, e-mail addresses, codes, versions, time zones. */
  function ltr(typed, extraClass) {
    return h("bdi", { class: "ltr" + (extraClass ? " " + extraClass : ""), dir: "ltr" }, asText(typed));
  }

  /** A block of user text (context, a summary, a report): its own direction, controls visible. */
  function userText(typed, tag) {
    return h(tag || "p", { class: "user-text", dir: "auto" }, markControls(typed));
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  }

  function holds(el, node) {
    for (; node; node = node.parentNode) if (node === el) return true;
    return false;
  }

  /** Redraw something inside el without losing the keyboard's place: focus goes back to the control with the
   * same id, or to what fallback() gives when that control is gone. Focus elsewhere on the page is left alone. */
  function keepFocus(el, redraw, fallback) {
    var had = doc().activeElement;
    var inside = Boolean(had) && had !== el && holds(el, had);
    var id = inside ? had.id : "";
    redraw();
    if (!inside || (doc().activeElement === had && holds(el, had))) return;
    var next = id ? doc().getElementById(id) : null;
    if (!next || next.disabled) next = fallback();
    if (next) next.focus();
  }

  MA.dom = {
    BIDI_CONTROLS: BIDI_CONTROLS,
    cleanName: cleanName,
    markControls: markControls,
    hasControls: hasControls,
    h: h,
    name: name,
    value: value,
    ltr: ltr,
    userText: userText,
    clear: clear,
    append: append,
    keepFocus: keepFocus
  };

  if (typeof module !== "undefined" && module.exports) module.exports = MA.dom;
})(typeof window !== "undefined" ? window : globalThis);
