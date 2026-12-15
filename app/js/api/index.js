/* Mayassist panel: pick the backend. index.html says which in <meta name="mayassist-api">:
 * "mock" (made-up data, the default in this repo) or "http" (the real control plane). */
(function (root) {
  "use strict";
  var MA = root.MA;
  MA.api.choose = function (doc) {
    var meta = doc.querySelector('meta[name="mayassist-api"]');
    var mode = meta ? meta.getAttribute("content") : "mock";
    if (mode === "http") return MA.api.createHttpApi({ base: "/api/v1" });
    return MA.api.createMockApi(root.MAYASSIST_MOCK_OPTIONS); // tests may shorten the made-up delays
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
