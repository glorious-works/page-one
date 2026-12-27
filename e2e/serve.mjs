// Serves out/ at the app's address with the security policy from public/.htaccess, as
// SiteGround does, so tests catch anything the live policy would block.
// Usage: node e2e/serve.mjs [port] [folder]
import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const HOME = join(import.meta.dirname, "..");
const ROOT = resolve(HOME, process.argv[3] ?? "out");
const BASE = `/${JSON.parse(readFileSync(join(HOME, "app.json"), "utf8")).slug}`;
const policy = readFileSync(join(HOME, "public", ".htaccess"), "utf8");
const headers = Object.fromEntries(
  Array.from(policy.matchAll(/^\s*Header always set ([\w-]+) "([^"]+)"/gm), ([, name, value]) => [name, value]),
);
if (!headers["Content-Security-Policy"]) throw new Error("No Content-Security-Policy found in public/.htaccess");

const port = Number(process.argv[2] ?? 3221);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  if (path === BASE) {
    res.writeHead(301, { Location: `${BASE}/` }).end();
    return;
  }
  if (!path.startsWith(`${BASE}/`)) {
    res.writeHead(404).end("Not found");
    return;
  }
  let file = normalize(join(ROOT, path.slice(BASE.length)));
  if (!file.startsWith(ROOT + sep) && file !== ROOT) {
    res.writeHead(403).end();
    return;
  }
  try {
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    statSync(file);
  } catch {
    res.writeHead(404).end("Not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    ...headers,
  });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Serving out/ at http://localhost:${port}${BASE}/`));
