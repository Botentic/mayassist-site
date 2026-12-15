// A small local preview server: `npm run serve`, then open http://127.0.0.1:8080/ and /app/.
// Public pages are served like GitHub Pages ("/privacy" -> privacy.html). The panel (app/) is served with
// the Content-Security-Policy the control plane is asked to send (app/API.md), so you see it under that policy.
// It listens on this computer only. No dependencies.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, resolve, extname, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PORT = Number(process.env.PORT || 8080);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".md": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };
export const PANEL_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; " +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

async function find(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^([/\\])+/, "");
  const base = join(ROOT, clean);
  if (!(base + sep).startsWith(ROOT + sep) && base !== ROOT) return null;
  if (/(^|[/\\])(node_modules|\.git)([/\\]|$)/.test(clean)) return null;
  for (const candidate of [base, base + ".html", join(base, "index.html")]) {
    try { if ((await stat(candidate)).isFile()) return candidate; } catch { /* next */ }
  }
  return null;
}

createServer(async (req, res) => {
  const file = await find(req.url || "/");
  if (!file) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("Not found"); return; }
  const headers = { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
  if (file.startsWith(join(ROOT, "app") + sep)) headers["Content-Security-Policy"] = PANEL_CSP;
  res.writeHead(200, headers);
  res.end(await readFile(file));
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Site:  http://127.0.0.1:${PORT}/\nPanel: http://127.0.0.1:${PORT}/app/ (made-up data)`);
});
