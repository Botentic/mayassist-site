/* Mayassist panel: the API contract shared by the made-up backend (mock.js) and the real one (http.js).
 * Both must expose exactly METHODS; `npm test` checks it. The full shapes are described in app/API.md.
 * The server's check (engine parsers plus a dry boot) is the authority on what a change may be;
 * EDITABLE here only shapes the forms and gives early hints. */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};
  MA.api = MA.api || {};

  MA.api.METHODS = [
    "getAuth", "signIn", "signOut",
    "getSetup", "saveSetupStep", "getPairing", "connectGoogle", "startMaya",
    "listSkills", "requestSkill", "getUpdates",
    "getSession", "getStatus", "pause", "resume",
    "listNeedsYou", "listActivity", "listPeople", "getPerson",
    "getProfile", "listProposals", "getProposal", "propose", "approve", "decline", "rollBack",
    "getConnections", "listReports", "createReport",
    "getSupportAccess", "grantSupport", "revokeSupport",
    "requestExport", "requestDelete"
  ];

  /** Fields an owner may propose to change, with the hints the form uses. */
  MA.api.EDITABLE = {
    "about.name": { kind: "text", max: 60 },
    "about.calledAs": { kind: "text", max: 40 },
    "about.language": { kind: "choice", options: ["en", "he", "ar", "ru", "fr", "es"] },
    "about.timeZone": { kind: "zone" },
    "about.workingHours.start": { kind: "clock" },
    "about.workingHours.end": { kind: "clock" },
    "maya.nameWithOthers": { kind: "text", max: 30 },
    "maya.tone": { kind: "choice", options: ["warm", "brief", "formal"] }
  };

  /** Never editable from the panel: the AI-disclosure line, and anything that grants Maya new powers. */
  MA.api.LOCKED = ["maya.disclosure"];

  MA.api.MAYA_STATES = ["running", "paused", "applying", "held", "unreachable"];
  MA.api.WHATSAPP_STATES = ["linked", "down", "not_linked"];
  /** How owners sign in. Google only for now; the panel shows one button per provider the server lists. */
  MA.api.PROVIDERS = ["google"];
  /** The setup steps, in order (SITE_DESIGN.md \u00A75.6). "people" and "google" can be skipped. */
  MA.api.SETUP_STEPS = ["about", "maya", "phone", "whatsapp", "google", "people", "test"];
  MA.api.SETUP_OPTIONAL = ["google", "people"];
  MA.api.SKILL_STATES = ["on", "available", "requested", "coming"];
  MA.api.PROPOSAL_STATES = ["checking", "check_failed", "waiting", "applying", "applied", "rolled_back", "declined"];

  function ApiError(code, message, status) {
    this.name = "ApiError";
    this.code = code || "unknown";
    this.message = message || this.code;
    this.status = status || 0;
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;
  MA.api.ApiError = ApiError;

  /** Read a nested value such as "about.workingHours.end". */
  MA.api.getPath = function (obj, path) {
    return path.split(".").reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  };
  MA.api.setPath = function (obj, path, value) {
    var keys = path.split(".");
    var last = keys.pop();
    var target = keys.reduce(function (o, k) { return o[k]; }, obj);
    target[last] = value;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = MA.api;
})(typeof window !== "undefined" ? window : globalThis);
