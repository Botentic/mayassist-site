// The site and the panel in a real Chrome, driven over its DevTools protocol, with no dependencies.
// `node tests/browser/render.mjs` (CHROME=/path/to/chrome if it isn't on the PATH). Screenshots go to screenshots/.
// Checks, at a phone and a desktop size, in light and dark mode: nothing wider than the screen, no script or load
// errors, no outside requests, and visible keyboard focus. Then Pause from the keyboard and mixed-direction names.
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const OUT = join(ROOT, "screenshots");
const PORT = 8123, BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const fail = (m) => { problems.push(m); console.log("FAIL " + m); };

const SIZES = [["phone", 390, 844, true], ["desktop", 1280, 900, false]];
const PAGES = ["/", "/how-it-works", "/safety", "/privacy", "/privacy-he", "/terms", "/_design/bidi-test.html"];
const PANEL = ["home", "activity", "people", "people/p2", "people/p5", "about", "maya", "changes", "changes/c3",
  "connections", "skills", "reports", "reports/new", "settings", "support", "more"];

mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [join(ROOT, "tools/serve.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--disable-gpu", "--no-first-run",
  "--hide-scrollbars", "--remote-debugging-port=0", "--user-data-dir=" + mkdtempSync(join(tmpdir(), "chrome-")), "about:blank"],
{ stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, no) => {
  let text = "";
  chrome.on("error", no);
  chrome.stderr.on("data", (d) => { text += d; const m = /DevTools listening on (ws:\S+)/.exec(text); if (m) ok(m[1]); });
  setTimeout(() => no(new Error("Chrome did not start: " + text)), 20000).unref();
});

const ws = new WebSocket(wsUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0;
const waiting = new Map();
let session, where = "start", listening = false;
function send(method, params = {}) {
  return new Promise((ok, no) => {
    waiting.set(++id, { ok, no });
    ws.send(JSON.stringify({ id, method, params, sessionId: session }));
  });
}
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result);
    return;
  }
  if (!listening) return;
  if (m.method === "Runtime.exceptionThrown") fail(`${where}: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error"
    // The legal pages stay as they are on the live site, without an icon link, so the browser guesses this address.
    && m.params.entry.url !== BASE + "/favicon.ico") fail(`${where}: ${m.params.entry.text} ${m.params.entry.url || ""}`);
  if (m.method === "Network.requestWillBeSent" && !/^(data:|blob:)/.test(m.params.request.url) && !m.params.request.url.startsWith(BASE)) {
    fail(`${where}: asked for ${m.params.request.url}`);
  }
};
async function js(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(where + ": " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function until(expression, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await js(expression)) return true;
  fail(`${where}: never true: ${expression}`);
  return false;
}
async function open(path, ready = "document.readyState === 'complete'") {
  where = path;
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: BASE + path });
  await until(`location.href.startsWith("${BASE}") && (${ready})`);
  await js("document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))");
}
async function shot(name, full = true) {
  const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 70, captureBeyondViewport: full });
  writeFileSync(join(OUT, name + ".jpg"), Buffer.from(data, "base64"));
}
async function key(k, code, vk, modifiers = 0, text) {
  await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers, text });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers });
}
const tab = () => key("Tab", "Tab", 9);
const enter = () => key("Enter", "Enter", 13, 0, "\r");

// Anything that sticks out sideways, unless it sits in a box that scrolls or clips by itself.
const WIDE = `(() => { const w = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > w) out.push("page is " + document.documentElement.scrollWidth + " wide on " + w);
  for (const e of document.querySelectorAll("body *")) { const r = e.getBoundingClientRect();
    if (!r.width || !r.height || r.right <= w + 1 && r.left >= -1) continue;
    let p = e, clipped = getComputedStyle(e).position === "absolute" && e.className.toString().includes("skip");
    while (!clipped && (p = p.parentElement) && p !== document.body) clipped = getComputedStyle(p).overflowX !== "visible";
    if (!clipped) out.push(e.tagName + "." + e.className + " " + Math.round(r.left) + ".." + Math.round(r.right)); }
  return out.slice(0, 4).join("; "); })()`;
// Text cut off inside its own box.
const CUT = `[...document.querySelectorAll("button, a, h1, h2, h3, .pill, td, th, label")].filter((e) => e.offsetParent &&
  getComputedStyle(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 40)).slice(0, 4).join("; ")`;
async function layout(name) {
  const wide = await js(WIDE), cut = await js(CUT);
  if (wide) fail(`${name}: too wide: ${wide}`);
  if (cut) fail(`${name}: cut text: ${cut}`);
}
// Tab through the page: focus always shows, is on screen, and reaches the main part.
async function keyboard(name) {
  await js("document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0)");
  const seen = [];
  for (let i = 0; i < 40; i++) {
    await tab();
    const f = await js(`(() => { const e = document.activeElement; if (!e || e === document.body) return null;
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      return { what: (e.id || e.tagName) + ":" + (e.textContent || e.value || "").trim().slice(0, 24), main: !!e.closest("main"),
        shows: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none",
        on: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0 }; })()`);
    if (!f) break;
    seen.push(f);
    if (!f.shows) fail(`${name}: no visible focus on ${f.what}`);
    if (!f.on) fail(`${name}: focus is off screen on ${f.what}`);
  }
  if (!seen.some((f) => f.main)) fail(`${name}: Tab never reaches the main part`);
  console.log(`keyboard ${name}: ${seen.map((f) => f.what).join(" | ").slice(0, 600)}`);
}
// Left edge of each character of a text, to see the order it is really drawn in.
const ORDER = `window.drawn = (el) => { const out = []; const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode; for (let i = 0; i < n.length; i++) { const r = document.createRange();
    r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getBoundingClientRect(); if (b.width) out.push([b.left, n.data[i]]); } }
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(""); }; true`;

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + "/")).ok) break; } catch { /* starting */ } await sleep(100); }
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  session = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  for (const d of ["Page", "Runtime", "Log", "Network"]) await send(d + ".enable");
  listening = true;
  console.log((await js("navigator.userAgent")));

  for (const [size, width, height, mobile] of SIZES) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    for (const mode of ["light", "dark"]) {
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: mode }, { name: "prefers-reduced-motion", value: "reduce" }] });
      for (const page of PAGES) {
        const name = `site-${page.replace(/^\/|\.html$/g, "").replace(/\W+/g, "-") || "home"}-${size}-${mode}`;
        await open(page);
        await layout(name);
        await shot(name);
        if (mode === "light" && !page.includes("_design")) await keyboard(name);
      }
      // The panel, signed out, then as a new owner in setup, then every screen.
      const states = [["signed_out", ["home"]], ["setup", ["setup"]], ["owner", PANEL]];
      for (const [state, routes] of states) {
        const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source:
          `try { sessionStorage.setItem("mayassist-preview-auth", "${state}"); } catch {}` });
        for (const route of routes) {
          const name = `panel-${state === "owner" ? "" : state + "-"}${route.replace(/\W+/g, "-")}-${size}-${mode}`;
          await open("/app/#/" + route, "document.querySelector('#main[data-rendered]') && !document.querySelector('#main .loading')");
          await layout(name);
          await shot(name);
          if (mode === "light" && ["home", "setup", "people/p2"].includes(route)) await keyboard(name);
        }
        await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      }
    }
    // Pause and Resume with the keyboard only.
    const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source:
      'try { sessionStorage.setItem("mayassist-preview-auth", "owner"); } catch {}' });
    await open("/app/#/home", "document.querySelector('#pause-maya') && !document.querySelector('#main .loading')");
    await js('document.getElementById("pause-maya").focus()');
    await enter();
    await until('/Resume/.test(document.getElementById("pause-maya").textContent)');
    if (!(await js('document.activeElement && document.activeElement !== document.body'))) fail(`${size}: focus lost after Pause`);
    await shot(`panel-paused-${size}`, false);

    // Mixed directions, as drawn: a Hebrew name keeps its own order and what follows it stays after it.
    await open("/app/#/people", "document.querySelector('#main[data-rendered]') && !document.querySelector('#main .loading')");
    await js(ORDER);
    const name = await js(`(() => { const b = [...document.querySelectorAll("#main bdi")].find((x) => x.textContent.includes("\\u05D3\\u05E0\\u05D4")); return b && drawn(b); })()`);
    if (name !== [..."\u05D3\u05E0\u05D4 \u05DB\u05D4\u05DF"].reverse().join("")) fail(`${size}: the Hebrew name is drawn as ${JSON.stringify(name)}`);
    await open("/app/#/people/p2", "document.querySelector('#main[data-rendered]') && !document.querySelector('#main .loading')");
    await js(ORDER);
    const phone = await js(`(() => { const b = [...document.querySelectorAll("#main *")].find((x) => !x.children.length && x.textContent.includes("555 0102")); return b && drawn(b).replace(/\\s/g, ""); })()`);
    if (!phone || !phone.includes("+9995550102")) fail(`${size}: the phone number is drawn as ${JSON.stringify(phone)}`);
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
} catch (err) {
  fail(String(err && err.stack || err));
} finally {
  chrome.kill();
  server.kill();
}
console.log(problems.length ? `\n${problems.length} problem(s)` : "\nAll browser checks passed.");
process.exit(problems.length ? 1 : 0);
