/* npm run build: the finished shop and admin panel for Vercel, in .vercel/output
   (https://vercel.com/docs/build-output-api). Only Vercel uses this: npm start and the
   single-server setup in the README don't need a build.
   BACKEND_URL is the address of the running backend. /api, /uploads and the policy pages are
   passed on to it, so the browser only ever talks to the shop's own address. */

const fs = require("fs");
const path = require("path");
const { bundle, SITES } = require("./bundle");
const PAGES = require("./js/policies").storePages({}).map(p => p.slug);

const OUT = path.join(__dirname, ".vercel/output"), FILES = path.join(OUT, "static");
const COPY = ["index.html", "css", "admin/index.html", "admin/admin.css"];
if (fs.existsSync(path.join(__dirname, "images"))) COPY.push("images"); // empty folders don't reach GitHub

function backendUrl() {
  const given = (process.env.BACKEND_URL || "").trim();
  if (!given) throw new Error("BACKEND_URL is not set. In Vercel, open Settings > Environment Variables and add it with the address of your backend, such as https://yaazhmugai.onrender.com. Then deploy again.");
  let url;
  try { url = new URL(given); } catch { /* said below */ }
  if (url?.protocol !== "https:" || url.pathname !== "/" || url.search) throw new Error(`BACKEND_URL should be only the https address of your backend, such as https://yaazhmugai.onrender.com. It is "${given}".`);
  return url.origin;
}

// Vercel lets every website read static files unless told otherwise. Only the shop's own pages need them.
const SHOP = "https://" + (process.env.VERCEL_PROJECT_PRODUCTION_URL || "www.yaazhmugai.com");

// The same protection the backend gives these pages when it serves them itself (backend/src/app.js)
const HEADERS = {
  "Access-Control-Allow-Origin": SHOP,
  "Content-Security-Policy": [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'self'",
    "script-src 'self' https://checkout.razorpay.com", "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.razorpay.com https://*.supabase.co",
    "connect-src 'self' https://*.razorpay.com", "frame-src https://*.razorpay.com", "upgrade-insecure-requests",
  ].join("; "),
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
};

async function main() {
  const backend = backendUrl();
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const f of COPY) fs.cpSync(path.join(__dirname, f), path.join(FILES, f), { recursive: true });
  for (const site of Object.keys(SITES)) {
    const { code, error } = await bundle(site);
    if (error) throw new Error(error);
    fs.writeFileSync(path.join(FILES, site), code);
  }
  const routes = [
    { src: `^/((?:api|uploads)/.*|(?:${PAGES.join("|")})/?)$`, dest: `${backend}/$1` },
    { src: "^/.*$", headers: HEADERS, continue: true },
    { src: "^/admin/?$", dest: "/admin/index.html" },
    { handle: "filesystem" },
  ];
  fs.writeFileSync(path.join(OUT, "config.json"), JSON.stringify({ version: 3, routes }, null, 2));
  console.log(`Built the shop and admin panel. The backend is ${backend}`);
}

main().catch(e => { console.error("\n  " + e.message + "\n"); process.exit(1); });
