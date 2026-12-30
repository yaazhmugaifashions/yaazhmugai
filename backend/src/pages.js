/* The shop's own pages (/product/…, /shop/kurtis, /privacy-policy), with their words already in them, so
   they can be read without running a script (search engines, AI assistants, payment reviewers). In a browser
   the shop then takes over and draws the same page. They are made in frontend/pages.js. */

import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { config, FRONTEND_DIR } from "./config.js";
import { getStore } from "./routes/shop.js";

const { renderPage, PAGE_ROUTE } = createRequire(import.meta.url)(path.join(FRONTEND_DIR, "pages.js"));

export async function showPage(req, res) {
  const shell = await fs.readFile(path.join(FRONTEND_DIR, "index.html"), "utf8");
  const robots = req.path === "/robots.txt"; // the same whatever is in the shop
  const store = robots ? null : await getStore().catch(e => { console.error("A page was sent without its words:", e.message); return null; });
  // the browser still opens the shop, which says what is wrong, and 503 tells search engines to come back later
  if (!store && !robots) return res.status(503).set("Cache-Control", "no-store").type("html").send(shell);
  const page = renderPage({ shell, store, site: config.siteUrl, url: req.originalUrl });
  if (page.location) return res.redirect(page.status, page.location);
  res.status(page.status).set({ "Cache-Control": "no-cache", "Content-Type": page.type }).send(page.body);
}
export const PAGES = new RegExp(PAGE_ROUTE);
