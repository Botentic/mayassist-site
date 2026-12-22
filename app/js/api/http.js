/* Mayassist panel: the REAL backend client, for when the server serves the panel.
 * Same methods as mock.js. Paths follow app/API.md, which says what is built.
 * The panel and the API share one origin, so the session cookie goes with each request and no token is
 * kept in JavaScript. Writes carry a CSRF header the server is asked to check.
 * A write that ends without a clear answer (no connection, no answer in time, a 5xx, or a page instead of data)
 * may still have gone through. Its error carries uncertain: true, and the panel never says "nothing changed". */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};
  var api = MA.api;

  function createHttpApi(options) {
    options = options || {};
    var base = (options.base || "/api/v1").replace(/\/$/, "");
    var fetchFn = options.fetch || root.fetch.bind(root);
    var timeoutMs = options.timeoutMs || 20000;

    /** check(data): false when a 2xx answer isn't the shape this call needs. */
    function request(method, path, body, check) {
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
      var write = method !== "GET";
      function failure(code, message, status) {
        var err = new api.ApiError(code, message, status);
        err.write = write;
        err.uncertain = write && (!status || status < 400 || (status >= 500 && code !== "not_built"));
        return err;
      }
      var stop = typeof root.AbortController === "function" ? new root.AbortController() : null;
      if (stop) init.signal = stop.signal;
      var timer = null;
      var late = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(failure("timeout", "No answer in time."));
          if (stop) stop.abort();
        }, timeoutMs);
      });
      var answer = fetchFn(base + path, init).then(function (res) {
        if (res.status === 204) return null;
        return res.json().then(function (data) { return { data: data }; }, function () { return {}; }).then(function (got) {
          var data = got.data;
          if (res.ok) {
            if (!data || typeof data !== "object" || (check && !check(data))) throw failure("bad_answer", "Not the answer the panel expected.", res.status);
            return data;
          }
          var err = (data && data.error) || {};
          var code = typeof err.code === "string" ? err.code : "";
          // The server says "http_401" (or nothing) when there's no session; the panel calls that signed_out.
          if (res.status === 401 && (!code || code === "http_401")) code = "signed_out";
          throw failure(code || "http_" + res.status, err.message, res.status);
        });
      }, function () {
        throw failure("network", "The panel couldn't reach Mayassist.");
      });
      function done() { clearTimeout(timer); }
      answer.then(done, done);
      return Promise.race([answer, late]);
    }
    function isStatus(s) { return Boolean(s.maya && typeof s.maya.state === "string" && s.whatsapp && typeof s.whatsapp.state === "string"); }
    function isSession(s) { return Boolean(s.owner && typeof s.owner === "object"); }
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
      // The server's /session is who is signed in; signed out is a 401. Turned into the panel's auth shape.
      getAuth: function () {
        return request("GET", "/session", undefined, isSession).then(function (s) {
          var owner = s.owner;
          return { signedIn: true, provider: "google",
            user: { displayName: owner.displayName || "", email: owner.email || "" },
            account: { state: (s.account && s.account.state) || "ready" } };
        }, function (err) {
          if (err && err.code === "signed_out") return { signedIn: false, providers: api.PROVIDERS.slice() };
          throw err;
        });
      },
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
      getSession: function () { return request("GET", "/session", undefined, isSession); },
      getStatus: function () { return request("GET", "/status", undefined, isStatus); },
      pause: function () { return request("POST", "/maya/pause", {}, isStatus); },
      resume: function () { return request("POST", "/maya/resume", {}, isStatus); },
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
