// Site checks with no dependencies: `npm run check`.
// Links, noindex, no outside requests, legal pages unchanged, CNAME, tokens in sync, panel safe-HTML rules,
// no hidden direction characters in source, and colour contrast (WCAG 2.2 AA).
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LEGAL = ["privacy.html", "privacy-he.html", "terms.html"];
const PUBLIC = ["index.html", "how-it-works.html", "safety.html"];
// The owner panel has no public address yet, so no public page may link to one. When it is live, set this to true
// and put the sign-in links back (README.md, "The owner panel's address").
const PANEL_IS_LIVE = false;
const problems = [];
const notes = [];
const fail = (msg) => problems.push(msg);
const read = (f) => readFileSync(join(ROOT, f), "utf8");

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === "node_modules" || name === ".git") continue;
    const rel = dir ? dir + "/" + name : name;
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out); else out.push(rel);
  }
  return out;
}
const files = walk("");
const htmlFiles = files.filter((f) => f.endsWith(".html"));

// 1. Legal pages are byte for byte what is live on main.
for (const f of LEGAL) {
  try {
    const live = execFileSync("git", ["show", "origin/main:" + f], { cwd: ROOT });
    if (!live.equals(readFileSync(join(ROOT, f)))) fail(`${f} differs from origin/main (legal text must not change here)`);
  } catch {
    (process.env.CI ? problems : notes).push(`could not compare ${f} with origin/main (run \`git fetch origin main\`)`);
  }
}

// The switch that lets a hosted preview run on made-up data belongs in that preview's own copy only.
if (/<meta name="mock-preview"/.test(read("app/index.html"))) fail("app/index.html: the mock-preview line must not be committed");

// 2. CNAME is untouched.
if (read("CNAME").trim() !== "mayassist.ai") fail("CNAME is not mayassist.ai");

// 3. Public pages: noindex, language and direction, shared stylesheet, the footer.
for (const f of PUBLIC) {
  const s = read(f);
  if (!/<meta name="robots" content="noindex/.test(s)) fail(`${f}: missing noindex`);
  if (!/<html lang="en" dir="ltr">/.test(s)) fail(`${f}: missing lang/dir on <html>`);
  if (!s.includes('href="/assets/site.css"')) fail(`${f}: doesn't use /assets/site.css`);
  for (const href of ["/privacy", "/privacy-he", "/terms", "mailto:team@mayassist.ai"]) {
    if (!s.includes(`href="${href}"`)) fail(`${f}: footer link ${href} missing`);
  }
}

// 3b. No link to the owner panel before it is live: its own host, any other host under mayassist.ai, or /app.
function isPanelAddress(href) {
  if (/^\/?app(\/|$)/.test(href)) return true;
  if (!/^(https?:)?\/\//i.test(href)) return false;
  return /\.mayassist\.ai$/.test(new URL(href, "https://mayassist.ai").hostname);
}
if (!PANEL_IS_LIVE) {
  for (const f of [...PUBLIC, ...LEGAL]) {
    for (const m of read(f).matchAll(/\bhref="([^"]+)"/g)) {
      if (isPanelAddress(m[1])) fail(`${f}: links to the owner panel (${m[1]}), which isn't live (PANEL_IS_LIVE in tools/check.mjs)`);
    }
  }
}

// 3c. GitHub Pages publishes the public files and nothing else: every other tracked file is in _config.yml's
// exclude list. Jekyll itself leaves out dotfiles and its own _config.yml.
const ALWAYS_OUT = (f) => f.startsWith(".") || f === "_config.yml";
const NOT_ASSETS = ["assets/brand/README.md", "assets/brand/mayassist-logo-source.png"];
const isPublic = (f) => PUBLIC.includes(f) || LEGAL.includes(f) || f === "CNAME" || f === "manifest.webmanifest" ||
  (f.startsWith("assets/") && !NOT_ASSETS.includes(f));
const excluded = [...read("_config.yml").split(/^exclude:\s*$/m)[1].matchAll(/^  - (.+?)\s*$/gm)].map((m) => m[1]);
const isExcluded = (f) => excluded.some((e) => (e.endsWith("/") ? f.startsWith(e) : f === e));
let tracked = files;
try { tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean); }
catch { notes.push("no git here: checked the files on disk against _config.yml instead"); }
for (const f of tracked) {
  if (isPublic(f)) { if (isExcluded(f)) fail(`_config.yml leaves out ${f}, which the site needs`); }
  else if (!ALWAYS_OUT(f) && !isExcluded(f)) fail(`_config.yml: ${f} would be published; add it to exclude`);
}

// 4. No outside requests: scripts, styles, images, frames, fonts and CSS imports come from this repo only.
const RESOURCE = /<(?:script|img|iframe|source|audio|video)\b[^>]*\bsrc="([^"]+)"|<link\b[^>]*\bhref="([^"]+)"/g;
for (const f of htmlFiles) {
  const s = read(f);
  for (const m of s.matchAll(RESOURCE)) {
    const url = m[1] || m[2];
    if (/^(https?:)?\/\//i.test(url)) fail(`${f}: loads ${url} from outside the site`);
  }
}
for (const f of files.filter((x) => x.endsWith(".css"))) {
  const s = read(f);
  if (/@import|url\(\s*["']?(https?:)?\/\//i.test(s)) fail(`${f}: loads something from outside the site`);
}

// 5. Every local link resolves. "/x" is served from x.html by GitHub Pages, as the live pages already use.
function resolveLocal(from, href) {
  const clean = href.split("#")[0].split("?")[0];
  if (!clean) return true;
  const target = clean.startsWith("/") ? clean.slice(1) : relative(ROOT, resolve(join(ROOT, dirname(from)), clean));
  const candidates = [target, target + ".html", join(target, "index.html")];
  if (target === "") return true;
  return candidates.some((c) => existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile());
}
let linkCount = 0;
const outside = new Set();
for (const f of htmlFiles) {
  for (const m of read(f).matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const href = m[1];
    if (/^(mailto:|#)/.test(href)) continue;
    if (/^https?:\/\//.test(href)) { outside.add(href); continue; }
    linkCount++;
    if (!resolveLocal(f, href)) fail(`${f}: broken link ${href}`);
  }
}
notes.push(`${linkCount} local links checked; outside links (not followed): ${[...outside].join(", ") || "none"}`);

// 6. The panel's tokens are the site's tokens.
if (read("assets/tokens.css") !== read("app/css/tokens.css")) fail("app/css/tokens.css differs from assets/tokens.css");

// 7. Panel safe-HTML rules: user text is never parsed as HTML; the page works under a strict CSP.
const BANNED = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function)\b/;
for (const f of files.filter((x) => x.startsWith("app/js/"))) {
  read(f).split("\n").forEach((line, i) => {
    if (BANNED.test(line) && !/FORBIDDEN_ATTRS|is not allowed/.test(line)) fail(`${f}:${i + 1}: uses ${line.match(BANNED)[0]}`);
  });
}
const appHtml = read("app/index.html");
if (/<script(?![^>]*\bsrc=)[^>]*>/.test(appHtml)) fail("app/index.html: inline <script> (breaks the CSP)");
if (/<style\b|\sstyle="/.test(appHtml)) fail("app/index.html: inline style (breaks the CSP)");
if (/\son[a-z]+="/.test(appHtml)) fail("app/index.html: inline event handler (breaks the CSP)");
for (const m of appHtml.matchAll(/<script src="([^"]+)"/g)) {
  if (!existsSync(join(ROOT, "app", m[1]))) fail(`app/index.html: script ${m[1]} is missing`);
}

// 8. No hidden direction-control characters in any source file (they can make code read differently).
const CONTROLS = /[\u202A-\u202E\u2066-\u2069]/;
for (const f of files.filter((x) => /\.(html|css|js|mjs|md|json|yml)$/.test(x))) {
  const lines = read(f).split("\n");
  lines.forEach((line, i) => { if (CONTROLS.test(line)) fail(`${f}:${i + 1}: hidden direction-control character`); });
}

// 9. Colour contrast, light and dark (WCAG 2.2 AA: 4.5:1 for text).
function tokens(css, block) {
  const out = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}
const css = read("assets/tokens.css");
const light = tokens(css, css.slice(css.indexOf(":root"), css.indexOf("@media")));
const dark = { ...light, ...tokens(css, css.slice(css.indexOf("@media (prefers-color-scheme: dark)"))) };
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [
  ["fg", "bg"], ["muted", "bg"], ["accent", "bg"], ["fg", "surface"], ["muted", "surface"], ["accent", "surface"],
  ["accent-fg", "accent"], ["danger", "surface"], ["accent-fg", "danger"],
  ["hero-fg", "hero"], ["hero-muted", "hero"], ["hero-fg", "hero-2"], ["hero-muted", "hero-2"],
  ["info", "surface"]
];
const rows = [];
for (const [mode, t] of [["light", light], ["dark", dark]]) {
  for (const [fg, bg] of PAIRS) {
    const r = ratio(t[fg], t[bg]);
    rows.push(`${mode.padEnd(5)} ${fg.padEnd(9)} on ${bg.padEnd(8)} ${r.toFixed(2)}:1`);
    if (r < 4.5) fail(`contrast ${mode}: --${fg} on --${bg} is ${r.toFixed(2)}:1, below 4.5:1`);
  }
  // Borders of inputs: 3:1 (WCAG 1.4.11) against the input itself and against the page.
  for (const bg of ["surface", "bg"]) {
    const r = ratio(t["field-line"], t[bg]);
    rows.push(`${mode.padEnd(5)} field-line on ${bg.padEnd(8)} ${r.toFixed(2)}:1`);
    if (r < 3) fail(`contrast ${mode}: --field-line on --${bg} is ${r.toFixed(2)}:1, below 3:1`);
  }
  const banner = ratio("#1d1d1f", t["needs-you"]);
  rows.push(`${mode.padEnd(5)} banner text on needs-you ${banner.toFixed(2)}:1`);
  if (banner < 4.5) fail(`contrast ${mode}: preview banner text is ${banner.toFixed(2)}:1`);
}

// 10. Logo files: every image a page names exists, and the panel's copies match assets/brand.
for (const f of htmlFiles) {
  const base = f.startsWith("app/") ? "app" : "";
  for (const m of read(f).matchAll(/<(?:img|link)\b[^>]*\b(?:src|href)="([^"]+\.(?:svg|png))"/g)) {
    const p = m[1].startsWith("/") ? m[1].slice(1) : join(base, m[1]);
    if (!existsSync(join(ROOT, p))) fail(`${f}: image ${m[1]} is missing`);
  }
}
for (const name of ["mark.svg", "logo-horizontal.svg", "favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) {
  const a = join(ROOT, "assets/brand", name), b = join(ROOT, "app/img", name);
  if (!existsSync(a) || !existsSync(b) || !readFileSync(a).equals(readFileSync(b))) fail(`app/img/${name} differs from assets/brand/${name} (run tools/logo/build.py)`);
}

if (!/\.field input,[^{]*\{[^}]*border: 1px solid var\(--field-line\)/.test(read("app/css/panel.css"))) fail("app/css/panel.css: input borders don't use --field-line");

console.log("Contrast:\n  " + rows.join("\n  "));
for (const n of notes) console.log("note: " + n);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ` + problems.join("\n- "));
  process.exit(1);
}
console.log(`\nAll checks passed (${htmlFiles.length} pages).`);
