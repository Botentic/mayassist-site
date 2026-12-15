/* Mayassist panel: the REAL backend client, for when mayassist-server's control plane serves the panel.
 * Same methods as mock.js. The paths below are this front end's proposal for the server (see app/API.md);
 * nothing here is verified against a running server yet, because it doesn't exist yet.
 * The panel and the API share one origin, so the session cookie goes with each request and no token is
 * kept in JavaScript. Writes carry a CSRF header the server is asked to check. */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};
  var api = MA.api;

  function createHttpApi(options) {
    options = options || {};
    var base = (options.base || "/api/v1").replace(/\/$/, "");
    var fetchFn = options.fetch || root.fetch.bind(root);

    function request(method, path, body) {
      var init = {
        method: method,
        credentials: "same-origin",
        headers: { "Accept": "application/json" }
      };
      if (body !== undefined) {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      if (method !== "GET") init.headers["X-Mayassist-CSRF"] = "1";
      return fetchFn(base + path, init).then(function (res) {
        if (res.status === 204) return null;
        return res.json().catch(function () { return null; }).then(function (data) {
          if (res.ok) return data;
          var err = (data && data.error) || {};
          throw new api.ApiError(err.code || (res.status === 401 ? "signed_out" : "http_" + res.status), err.message, res.status);
        });
      }, function () {
        throw new api.ApiError("network", "The panel couldn't reach Mayassist.");
      });
    }
    function q(params) {
      var parts = Object.keys(params || {}).filter(function (k) { return params[k] !== undefined && params[k] !== null && params[k] !== ""; })
        .map(function (k) { return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]); });
      return parts.length ? "?" + parts.join("&") : "";
    }
    function id(x) { return encodeURIComponent(String(x)); }

    // Sign-in and connecting Google are full-page trips to Google's own consent screen, run by the server
    // (authorization code flow with PKCE, state and nonce). The panel only starts the trip; it never sees a
    // Google token. returnTo is a path inside the panel; the server must accept only its own paths.
    var go = options.navigate || function (url) { root.location.assign(url); };
    function trip(path, returnTo, extra) {
      go(base + path + q(Object.assign({ returnTo: returnTo || "/" }, extra || {})));
      return new Promise(function () { /* the page is leaving */ });
    }

    return {
      kind: "http",
      getAuth: function () { return request("GET", "/auth/session"); },
      signIn: function (provider, opts) {
        if (api.PROVIDERS.indexOf(provider) < 0) return Promise.reject(new api.ApiError("provider_unknown"));
        opts = opts || {};
        return trip("/auth/" + id(provider) + "/start", opts.returnTo, opts.stepUp ? { stepUp: "1" } : null);
      },
      signOut: function () { return request("POST", "/auth/logout", {}); },
      getSetup: function () { return request("GET", "/setup"); },
      saveSetupStep: function (step, data) { return request("PUT", "/setup/steps/" + id(step), data || {}); },
      getPairing: function () { return request("GET", "/setup/whatsapp/pairing"); },
      connectGoogle: function (opts) { return trip("/connections/google/start", (opts || {}).returnTo); },
      startMaya: function () { return request("POST", "/setup/start", {}); },
      listSkills: function () { return request("GET", "/skills"); },
      requestSkill: function (skillId) { return request("POST", "/skills/" + id(skillId) + "/request", {}); },
      getUpdates: function () { return request("GET", "/updates"); },
      getSession: function () { return request("GET", "/session"); },
      getStatus: function () { return request("GET", "/status"); },
      pause: function () { return request("POST", "/maya/pause", {}); },
      resume: function () { return request("POST", "/maya/resume", {}); },
      listNeedsYou: function () { return request("GET", "/needs-you"); },
      listActivity: function (query) { return request("GET", "/activity" + q(query)); },
      listPeople: function () { return request("GET", "/people"); },
      getPerson: function (personId) { return request("GET", "/people/" + id(personId)); },
      getProfile: function () { return request("GET", "/profile"); },
      listProposals: function () { return request("GET", "/proposals"); },
      getProposal: function (pid) { return request("GET", "/proposals/" + id(pid)); },
      propose: function (input) { return request("POST", "/proposals", input); },
      approve: function (pid) { return request("POST", "/proposals/" + id(pid) + "/approve", {}); },
      decline: function (pid) { return request("POST", "/proposals/" + id(pid) + "/decline", {}); },
      rollBack: function (pid) { return request("POST", "/proposals/" + id(pid) + "/roll-back", {}); },
      getConnections: function () { return request("GET", "/connections"); },
      listReports: function () { return request("GET", "/reports"); },
      createReport: function (input) { return request("POST", "/reports", input); },
      getSupportAccess: function () { return request("GET", "/support-access"); },
      grantSupport: function (input) { return request("POST", "/support-access", input); },
      revokeSupport: function () { return request("DELETE", "/support-access"); },
      requestExport: function () { return request("POST", "/data/export", {}); },
      requestDelete: function () { return request("POST", "/data/delete", {}); }
    };
  }

  MA.api.createHttpApi = createHttpApi;
  if (typeof module !== "undefined" && module.exports) module.exports = { createHttpApi: createHttpApi };
})(typeof window !== "undefined" ? window : globalThis);
