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
})(typeof window !== "undefined" ? window : globalThis);
