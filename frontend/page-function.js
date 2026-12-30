/* On Vercel, this small function makes the shop's pages (see pages.js). build.js packs it into one file and
   fills in BACKEND, SITE and SHELL. Vercel keeps each page for a minute, so the backend is rarely asked, and
   goes on showing the last good copy for a day if the backend can't answer. The shop then fetches the newest
   prices and stock itself, as it always has. */

const { pageMaker } = require("./pages");
const makePage = pageMaker({ backend: BACKEND, site: SITE, shell: SHELL, keep: 30000 });

/* The address the visitor asked for. The route in build.js also passes it on as ?at=, in case Vercel gives us the function's own. */
function asked(url) {
  const [path, qs = ""] = url.split(/\?([^]*)/), query = new URLSearchParams(qs), at = query.get("at");
  if (at === null) return url;
  query.delete("at");
  const rest = query.toString();
  return (path === "/_page" ? at : path) + (rest ? "?" + rest : "");
}

module.exports = async (req, res) => {
  if (!["GET", "HEAD"].includes(req.method)) { res.statusCode = 405; return res.end("Method not allowed"); }
  let page;
  try { page = await makePage(asked(req.url)); }
  catch (e) { console.error(e); page = { status: 503, type: "text/html; charset=utf-8", body: SHELL }; }
  res.statusCode = page.status;
  res.setHeader("Cache-Control", page.status === 503 ? "no-store" : "public, max-age=0, s-maxage=60, stale-while-revalidate=300, stale-if-error=86400");
  if (page.location) { res.setHeader("Location", page.location); return res.end(); }
  res.setHeader("Content-Type", page.type);
  res.end(page.body);
};
module.exports.makePage = makePage; // build.js tries it once
