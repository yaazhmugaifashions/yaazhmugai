/* Turns the JSX files into one small script per site, the first time each is asked for
   and again after an edit. Used by server.js while developing and by the backend when live.
   The files share one scope, in this order, so nothing needs importing or exporting. */

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const ROOT = __dirname;
const SITES = {
  "/app.js": ["js/seo.js", "js/data.js", "js/policies.js", "js/art.jsx", "js/store.jsx", "js/components.jsx", "js/pages/home.jsx", "js/pages/shop.jsx", "js/pages/product.jsx", "js/pages/cart.jsx",
    "js/pages/checkout.jsx", "js/pages/order.jsx", "js/pages/wishlist.jsx", "js/pages/profile.jsx", "js/pages/story.jsx", "js/pages/help.jsx", "js/app.jsx"],
  "/admin/app.js": ["admin/js/ui.jsx", "js/art.jsx", "admin/js/payments.jsx", "admin/js/orders.jsx", "admin/js/order.jsx", "admin/js/products.jsx", "admin/js/bulk.jsx", "admin/js/import-tools.jsx", "admin/js/colour.jsx", "admin/js/import.jsx", "admin/js/store.jsx", "admin/js/app.jsx"],
};
const REACT = ["react/umd/react.production.min.js", "react-dom/umd/react-dom.production.min.js"].map(f => path.join(ROOT, "node_modules", f));

const made = new Map();
/* Returns { code, etag } for a path in SITES, or null for any other path.
   api is the backend's address when pages call it directly; blank means the page's own address.
   If a file has a mistake, error says where and the code shows it on the page. */
async function bundle(url, api = "") {
  if (!SITES[url]) return null;
  const files = SITES[url].map(f => path.join(ROOT, f));
  const key = (await Promise.all(files.map(async f => (await fs.promises.stat(f)).mtimeMs))).join() + api;
  const last = made.get(url);
  if (last && last.key === key) return last.result;
  const result = build(files, api);
  made.set(url, { key, result });
  return result;
}

async function build(files, api) {
  const read = list => Promise.all(list.map(f => fs.promises.readFile(f, "utf8")));
  const sources = await read(files);
  let app, error;
  try { app = (await esbuild.transform(sources.join("\n"), { loader: "jsx", format: "iife", target: "es2020", minify: true, charset: "utf8", define: { API_URL: JSON.stringify(api) } })).code; }
  catch (e) {
    // name the file and line, not the line in the joined text
    const at = e.errors && e.errors[0] && e.errors[0].location;
    let line = at ? at.line : 0, i = 0;
    while (at && i < sources.length - 1 && line > sources[i].split("\n").length) line -= sources[i++].split("\n").length;
    error = at ? `${path.relative(ROOT, files[i])}:${line}: ${e.errors[0].text}` : e.message;
    console.error("  Could not build the page script:", error);
    app = `document.body.textContent = ${JSON.stringify("Could not build the page. " + error)};`;
  }
  const code = [...await read(REACT), app].join("\n");
  return { code, etag: `"${crypto.createHash("sha1").update(code).digest("base64url")}"`, error };
}

module.exports = { bundle, SITES };
