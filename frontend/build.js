/* npm run build: the finished shop and admin panel for Vercel, in .vercel/output
   (https://vercel.com/docs/build-output-api). Only Vercel uses this: npm start and the
   single-server setup in the README don't need a build.
   BACKEND_URL is the address of the running backend. /api and /uploads are passed on to it, so
   the browser only ever talks to the shop's own address. The shop's pages are made by a small
   function (page-function.js), which asks the backend for the catalogue.
   API_URL (optional) is the backend's address under the shop's domain, such as https://api.yaazhmugai.com.
   With it, pages call the backend directly. Otherwise the backend's host sees every visitor as Vercel,
   and its limit on visits is shared by all of them. */

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");
const { bundle, SITES } = require("./bundle");
const { PAGE_ROUTE } = require("./pages");

const OUT = path.join(__dirname, ".vercel/output"), FILES = path.join(OUT, "static"), FUNCTION = path.join(OUT, "functions/_page.func");
const COPY = ["css", "admin/index.html", "admin/admin.css"];
if (fs.existsSync(path.join(__dirname, "images"))) COPY.push("images"); // empty folders don't reach GitHub

function backendUrl() {
  const given = (process.env.BACKEND_URL || "").trim();
  if (!given) throw new Error("BACKEND_URL is not set. In Vercel, open Settings > Environment Variables and add it with the address of your backend, such as https://yaazhmugai.onrender.com. Then deploy again.");
  let url;
  try { url = new URL(given); } catch { /* said below */ }
  if (url?.protocol !== "https:" || url.pathname !== "/" || url.search) throw new Error(`BACKEND_URL should be only the https address of your backend, such as https://yaazhmugai.onrender.com. It is "${given}".`);
  return url.origin;
}

const SHOP = "https://" + (process.env.VERCEL_PROJECT_PRODUCTION_URL || "www.yaazhmugai.com");

/* Stops the build if the address wouldn't work, so the shop that is already live stays up */
async function apiUrl() {
  const given = (process.env.API_URL || "").trim();
  if (!given || process.env.VERCEL_ENV === "preview") return ""; // the backend only answers the live shop's pages
  const domain = new URL(SHOP).hostname.replace(/^www\./, "");
  let url;
  try { url = new URL(given); } catch { /* said below */ }
  if (url?.protocol !== "https:" || url.pathname !== "/" || url.search || !url.hostname.endsWith("." + domain) || url.hostname === "www." + domain) throw new Error(`API_URL should be only an https address ending in .${domain}, such as https://api.${domain}, or customers couldn't stay signed in. It is "${given}".`);
  let res;
  try { res = await fetch(url.origin + "/api/health", { headers: { Origin: SHOP }, signal: AbortSignal.timeout(30000) }); }
  catch (e) { throw new Error(`API_URL can't be reached at ${url.origin} (${e.cause?.code || e.message}). Check its DNS record and SSL certificate, then deploy again.`); }
  if (res.status === 429) console.warn("The backend's host is limiting visits from Vercel, so API_URL could not be checked.");
  else if (!res.ok) throw new Error(`The backend at API_URL answered with an error (${res.status}). Check that ${url.origin}/api/health opens, then deploy again.`);
  else if (res.headers.get("access-control-allow-origin") !== SHOP) throw new Error(`The backend at API_URL doesn't accept calls from ${SHOP}. Put the latest code on it and set its SITE_URL to ${SHOP}, then deploy again.`);
  return url.origin;
}

// The same protection the backend gives these pages when it serves them itself (backend/src/app.js).
// Vercel lets every website read static files unless told otherwise. Only the shop's own pages need them.
const headersFor = api => ({
  "Access-Control-Allow-Origin": SHOP,
  "Content-Security-Policy": [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'self'",
    "script-src 'self' https://checkout.razorpay.com", "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.razorpay.com https://*.supabase.co",
    `connect-src 'self' https://*.razorpay.com ${api}`.trim(), "frame-src https://*.razorpay.com", "upgrade-insecure-requests",
  ].join("; "),
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
});

/* The function that makes the pages, in one file. Tried once here, so a mistake in it stops the build and the live shop stays as it was. */
async function pageFunction(shell, backend) {
  fs.mkdirSync(FUNCTION, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(__dirname, "page-function.js")], outfile: path.join(FUNCTION, "index.js"), bundle: true, platform: "node", target: "node22", charset: "utf8", logLevel: "error",
    define: { BACKEND: JSON.stringify(backend), SITE: JSON.stringify(SHOP), SHELL: JSON.stringify(shell) },
  });
  fs.writeFileSync(path.join(FUNCTION, ".vc-config.json"), JSON.stringify({ runtime: "nodejs22.x", handler: "index.js", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 15 }, null, 2));
  const home = await require(path.join(FUNCTION, "index.js")).makePage("/");
  if (home.status === 503) console.warn("The backend didn't answer just now, so the pages could not be tried out.");
  else if (home.status !== 200 || !home.body.includes("<h1>")) throw new Error(`The home page could not be made (${home.status}).`);
}

async function main() {
  const backend = backendUrl(), api = await apiUrl();
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const f of COPY) fs.cpSync(path.join(__dirname, f), path.join(FILES, f), { recursive: true });
  for (const site of Object.keys(SITES)) {
    const { code, error } = await bundle(site, api);
    if (error) throw new Error(error);
    fs.writeFileSync(path.join(FILES, site), code);
  }
  let shell = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  if (api) { // the early request for the products has to match the one the page makes
    const early = '<link rel="preload" href="/api/store" as="fetch" crossorigin />';
    if (!shell.includes(early)) throw new Error("index.html no longer has the early request for /api/store. Update build.js to match.");
    shell = shell.replace(early, `<link rel="preload" href="${api}/api/store" as="fetch" crossorigin="use-credentials" />`);
  }
  // Vercel tells a returning browser "not modified" when a page's file is the same, without sending the headers again,
  // so the browser would keep an old Content-Security-Policy. This mark changes the file whenever the headers change.
  const headers = headersFor(api), mark = crypto.createHash("sha1").update(JSON.stringify(headers)).digest("hex").slice(0, 12);
  for (const page of COPY.filter(f => f.endsWith(".html"))) fs.appendFileSync(path.join(FILES, page), `<!-- headers ${mark} -->\n`);
  await pageFunction(`${shell}<!-- headers ${mark} -->\n`, backend);
  const routes = [
    { src: "^/((?:api|uploads)/.*)$", dest: `${backend}/$1` },
    { src: "^/.*$", headers, continue: true },
    { src: "^/admin/?$", dest: "/admin/index.html" },
    { src: PAGE_ROUTE.replace(/^\^(.*)\$$/, "^($1)$"), dest: "/_page?at=$1" },
    { handle: "filesystem" },
  ];
  fs.writeFileSync(path.join(OUT, "config.json"), JSON.stringify({ version: 3, routes }, null, 2));
  console.log(`Built the shop and admin panel. The backend is ${backend}${api ? `, and pages call it at ${api}` : ""}`);
}

main().catch(e => { console.error("\n  " + e.message + "\n"); process.exit(1); });
