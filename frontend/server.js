/* ------------------------------------------------------------------
   Frontend server:  http://localhost:3000
   - Serves this folder: the shop at /, the admin panel at /admin/
   - Compiles the JSX files into /app.js and /admin/app.js (see bundle.js)
   - Makes the shop's pages with their words already in them (see pages.js)
   - Passes /api and /uploads on to the backend (http://localhost:5000), so the browser
     only ever talks to one address and sign-in just works
   Change the ports with PORT and BACKEND_URL.
------------------------------------------------------------------- */

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const os = require("os");
const zlib = require("zlib");
const { bundle, SITES } = require("./bundle");
const { pageMaker, PAGE_ROUTE } = require("./pages");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const BACKEND = new URL(process.env.BACKEND_URL || "http://localhost:5000");
const PRIVATE = ["server.js", "bundle.js", "build.js", "pages.js", "page-function.js", "node_modules", "package.json", "package-lock.json"];

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jsx": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".mp4": "video/mp4",
};

const plain = (res, status, text) => res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }).end(text);

const GZIP = [".html", ".js", ".css", ".svg", ".json"];
/* Text files are compressed, and the browser is told when its copy is still good */
function sendText(req, res, type, body, etag) {
  const headers = { "Content-Type": type, "Cache-Control": "no-cache", ETag: etag, Vary: "Accept-Encoding" };
  if (req.headers["if-none-match"] === etag) return res.writeHead(304, headers).end();
  const zip = /\bgzip\b/.test(req.headers["accept-encoding"] || "");
  const out = zip ? zlib.gzipSync(body) : Buffer.from(body);
  res.writeHead(200, { ...headers, "Content-Length": out.length, ...(zip ? { "Content-Encoding": "gzip" } : {}) });
  res.end(req.method === "HEAD" ? undefined : out);
}

/* Hand a request to the backend and stream its answer back. The Host header is
   kept, because the backend checks that writes come from the store's own pages. */
function passToBackend(req, res) {
  const from = [req.headers["x-forwarded-for"], req.socket.remoteAddress].filter(Boolean).join(", ");
  const up = (BACKEND.protocol === "https:" ? https : http).request({
    protocol: BACKEND.protocol, hostname: BACKEND.hostname, port: BACKEND.port,
    method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-for": from },
  }, answer => {
    res.writeHead(answer.statusCode, answer.headers);
    answer.on("error", () => res.destroy());
    answer.pipe(res);
  });
  up.on("error", err => {
    if (res.headersSent || res.destroyed) return res.destroy();
    console.error(`  Backend not reachable at ${BACKEND.origin} (${err.code || err.message}). Is it running?`);
    res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" })
      .end(JSON.stringify({ error: "We can't reach the store right now. Please try again in a moment." }));
  });
  res.on("close", () => { if (!res.writableFinished) up.destroy(); });
  req.pipe(up);
}

const shell = () => fs.readFileSync(path.join(ROOT, "index.html"), "utf8"); // read each time, so edits show on refresh
const pages = new RegExp(PAGE_ROUTE), makePage = pageMaker({ backend: BACKEND.origin, site: `http://localhost:${PORT}`, shell });
async function sendPage(req, res) {
  const page = await makePage(req.url);
  if (page.location) return res.writeHead(page.status, { Location: page.location }).end();
  res.writeHead(page.status, { "Content-Type": page.type, "Cache-Control": "no-cache" }).end(req.method === "HEAD" ? undefined : page.body);
}

const server = http.createServer((req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN"); // no other site can show the store inside its own page
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  let url, urlPath;
  try {
    url = new URL(req.url, "http://localhost");
    urlPath = decodeURIComponent(url.pathname);
  } catch (e) { return plain(res, 400, "Bad request"); }

  if (/^\/(api|uploads)(\/|$)/.test(urlPath)) return passToBackend(req, res);
  if (req.method !== "GET" && req.method !== "HEAD") return plain(res, 405, "Method not allowed");
  if (urlPath.includes("\0")) return plain(res, 400, "Bad request");
  if (pages.test(url.pathname)) return void sendPage(req, res).catch(e => { console.error(e); plain(res, 500, "Could not make the page"); });
  if (SITES[urlPath]) return void bundle(urlPath).then(b => sendText(req, res, TYPES[".js"], b.code, b.etag), e => { console.error("  " + e.message); plain(res, 500, "Could not build the page"); });

  const filePath = path.join(ROOT, urlPath.endsWith("/") ? urlPath + "index.html" : urlPath);
  const inside = path.relative(ROOT, filePath);
  // nothing outside this folder, no dotfiles, and not this server's own files
  if (path.isAbsolute(inside) || inside.split(path.sep).some(part => part.startsWith(".")) || PRIVATE.includes(inside.toLowerCase().split(path.sep)[0])) return plain(res, 404, "Not found");

  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isDirectory()) // /admin -> /admin/
      return res.writeHead(302, { Location: "/" + inside.split(path.sep).map(encodeURIComponent).join("/") + "/" + url.search }).end();
    if (err || !stat.isFile()) return plain(res, 404, "Not found");
    const ext = path.extname(filePath).toLowerCase();
    if (GZIP.includes(ext)) return fs.readFile(filePath, (e, body) => e ? plain(res, 404, "Not found") : sendText(req, res, TYPES[ext], body, `"${stat.size}-${stat.mtimeMs}"`));
    res.writeHead(200, {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "no-store, must-revalidate", // edits show on refresh
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).on("error", () => res.destroy()).pipe(res);
  });
});

server.on("error", err => {
  console.error(err.code === "EADDRINUSE" ? `\n  Port ${PORT} is already in use. Stop the other program using it (Ctrl+C in its terminal), then try again.\n` : err);
  process.exit(1);
});

server.listen(PORT, () => {
  for (const site of Object.keys(SITES)) bundle(site).catch(e => console.error("  " + e.message)); // ready before the first visit
  const ips = Object.values(os.networkInterfaces()).flat()
    .filter(n => n && n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254."))
    .map(n => n.address);
  console.log(["", "  Frontend is running", "",
    `  Store     http://localhost:${PORT}`, `  Admin     http://localhost:${PORT}/admin/`,
    ...ips.map(ip => `  Phone     http://${ip}:${PORT}  (same Wi-Fi)`),
    `  Backend   ${BACKEND.origin}`, "", "  Press Ctrl+C to stop.", ""].join("\n"));
});
