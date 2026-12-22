// Loads the panel's plain scripts into this Node process, in the same order as app/index.html.
const path = require("node:path");
const APP = path.join(__dirname, "..", "app", "js");
const ORDER = [
  "core/i18n.js", "core/strings.js", "core/dom.js", "core/format.js",
  "api/contract.js", "api/mock-data.js", "api/mock.js", "api/http.js", "api/index.js"
];
module.exports = function load() {
  for (const f of ORDER) require(path.join(APP, f));
  return globalThis.MA;
};
