/* Mayassist panel: pick the backend. index.html says which in <meta name="mayassist-api">:
 * "http" (the real server) or "mock" (made-up data, as committed in this repo).
 * Made-up data looks like a working panel, so it never runs by accident: only from a file, on this computer
 * (localhost), or on a preview whose page also says <meta name="mock-preview" content="allow">. Anything else,
 * a missing or misspelt choice included, gives null and the panel refuses to start. */
(function (root) {
  "use strict";
  var MA = root.MA;
  MA.api.choose = function (doc) {
    var meta = doc.querySelector('meta[name="mayassist-api"]');
    var mode = meta ? meta.getAttribute("content") : "";
    if (mode === "http") return MA.api.createHttpApi({ base: "/api/v1" });
    var flag = doc.querySelector('meta[name="mock-preview"]');
    if (mode === "mock" && MA.api.mockAllowed(root.location, flag && flag.getAttribute("content"))) {
      return MA.api.createMockApi(root.MAYASSIST_MOCK_OPTIONS); // tests may shorten the made-up delays
    }
    return null;
  };

  MA.api.mockAllowed = function (loc, flag) {
    if (flag === "allow") return true;
    loc = loc || {};
    return loc.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].indexOf(loc.hostname) >= 0;
  };

  /** Wrap a backend so that any answer of "signed_out" (a lapsed session) calls onSignedOut once per answer.
   * The panel then shows the sign-in screen instead of an error. */
  MA.api.guard = function (backend, onSignedOut) {
    var out = { kind: backend.kind, preview: backend.preview };
    MA.api.METHODS.forEach(function (m) {
      out[m] = function () {
        return backend[m].apply(backend, arguments).catch(function (err) {
          if (err && err.code === "signed_out" && m !== "getAuth") onSignedOut();
          throw err;
        });
      };
    });
    return out;
  };
})(typeof window !== "undefined" ? window : globalThis);
