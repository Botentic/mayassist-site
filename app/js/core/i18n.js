/* Mayassist panel: the message catalogue lookup (SITE_DESIGN.md \u00A76 rule 1).
 * MA.t(key, params) gives a string. MA.tp(key, params) gives parts for MA.dom.h(), so a person's name or
 * any other user value can be passed as an isolated node and never pasted into the sentence as text.
 * A missing key shows as \u27E6key\u27E7, which the smoke test looks for. */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};

  function lookup(key) {
    var s = MA.strings && MA.strings[key];
    return typeof s === "string" ? s : "\u27E6" + key + "\u27E7";
  }

  function tp(key, params) {
    params = params || {};
    var parts = [];
    lookup(key).split(/(\{\w+\})/).forEach(function (piece) {
      var m = /^\{(\w+)\}$/.exec(piece);
      if (m) {
        var v = params[m[1]];
        parts.push(v === undefined || v === null ? "" : v);
      } else if (piece) {
        parts.push(piece);
      }
    });
    return parts;
  }

  function t(key, params) {
    return tp(key, params).map(function (p) {
      if (typeof p === "string" || typeof p === "number") return String(p);
      throw new Error("MA.t('" + key + "'): pass nodes with MA.tp(), not MA.t()");
    }).join("");
  }

  /** "1 change" / "2 changes": keys key.one and key.other. */
  function tn(key, count, params) {
    return t(key + (count === 1 ? ".one" : ".other"), Object.assign({ count: count }, params));
  }

  MA.t = t;
  MA.tp = tp;
  MA.tn = tn;
  if (typeof module !== "undefined" && module.exports) module.exports = { t: t, tp: tp, tn: tn };
})(typeof window !== "undefined" ? window : globalThis);
