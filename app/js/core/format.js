/* Mayassist panel: dates, times and languages, always in the owner's time zone (SITE_DESIGN.md \u00A76 rule 7). */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};
  var LOCALE = "en-GB"; // English UI with a 24-hour clock, as the design's examples use.

  function fmt(iso, tz, options) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(LOCALE, Object.assign({ timeZone: tz }, options)).format(d);
  }

  function time(iso, tz) { return fmt(iso, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
  function day(iso, tz) { return fmt(iso, tz, { weekday: "long", day: "numeric", month: "long" }); }
  function shortDay(iso, tz) { return fmt(iso, tz, { weekday: "short", day: "numeric", month: "short" }); }
  function dateTime(iso, tz) { return shortDay(iso, tz) + ", " + time(iso, tz); }

  /** A key that groups timestamps by the owner's calendar day. */
  function dayKey(iso, tz) {
    return fmt(iso, tz, { year: "numeric", month: "2-digit", day: "2-digit" });
  }

  function isSameDay(a, b, tz) { return dayKey(a, tz) === dayKey(b, tz); }

  function viewerZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; }
  }

  function isValidZone(tz) {
    if (!tz || typeof tz !== "string") return false;
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch (e) { return false; }
  }

  function languageName(code) {
    if (!code) return "";
    try { return new Intl.DisplayNames([LOCALE], { type: "language" }).of(code) || code; } catch (e) { return code; }
  }

  /** "HH:MM" on a 24-hour clock. */
  function isClock(text) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(text || "")); }

  /** A typed phone number as + and digits, or "" when it isn't one. Spaces, dashes, dots, brackets and hidden
   * direction marks (copied along from contact cards) are dropped, and 00 becomes +. A "(0)" after the country
   * code, or its Israeli form +9720..., is refused rather than guessed at. */
  function phone(typed) {
    var text = String(typed || "").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\u061C\uFEFF]/g, "");
    if (/\(\s*0\s*\)/.test(text)) return "";
    text = text.replace(/[\s\-\u2010-\u2015().]/g, "").replace(/^00/, "+");
    return /^\+[1-9][0-9]{6,14}$/.test(text) && !/^\+9720/.test(text) ? text : "";
  }

  MA.format = {
    time: time, day: day, shortDay: shortDay, dateTime: dateTime, dayKey: dayKey, isSameDay: isSameDay,
    viewerZone: viewerZone, isValidZone: isValidZone, languageName: languageName, isClock: isClock, phone: phone
  };
  if (typeof module !== "undefined" && module.exports) module.exports = MA.format;
})(typeof window !== "undefined" ? window : globalThis);
