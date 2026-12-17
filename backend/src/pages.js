/* /privacy-policy, /terms and the like: the shop's own page with the words already in it, so
   they can be read without running a script (payment reviewers, search engines). In a browser
   the shop then takes over and draws the same page. The words are in frontend/js/policies.js. */

import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { config, FRONTEND_DIR } from "./config.js";
import { getSettings } from "./catalogue.js";

const { storePages, POLICIES_UPDATED } = createRequire(import.meta.url)(path.join(FRONTEND_DIR, "js/policies.js"));

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inline = s => esc(s).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const part = p => typeof p === "string" ? `<p>${inline(p)}</p>`
  : p.list ? `<ul>${p.list.map(x => `<li>${inline(x)}</li>`).join("")}</ul>`
  : `<dl>${p.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${inline(v)}</dd></div>`).join("")}</dl>`;

export async function showPage(req, res, next) {
  if (req.path.endsWith("/")) return res.redirect(301, req.path.slice(0, -1)); // the page links to its files next to it
  const pages = storePages(await getSettings());
  const page = pages.find(p => "/" + p.slug === req.path);
  if (!page) return next();
  const policy = !["about", "contact"].includes(page.slug);
  const words = `<main class="doc pad"><div class="doc-body"><h1>${esc(page.title)}</h1><p class="doc-intro">${inline(page.intro)}</p>
${policy ? `<p>Last updated ${POLICIES_UPDATED}</p>` : ""}
${page.sections.map(s => `<section><h2>${esc(s.title)}</h2>${s.body.map(part).join("")}</section>`).join("\n")}
<nav><a href="/">Yaazhmugai home</a> ${pages.filter(p => p !== page).map(p => `<a href="/${p.slug}">${esc(p.menu)}</a>`).join(" ")}</nav></div></main>`;
  const html = (await fs.readFile(path.join(FRONTEND_DIR, "index.html"), "utf8"))
    .replace(/<!--loader-->[\s\S]*?<!--\/loader-->/, "")
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(page.title)} — Yaazhmugai</title>\n  <link rel="canonical" href="${esc(config.siteUrl)}/${page.slug}" />`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, start) => start + esc(page.intro))
    .replace('<div id="root"></div>', () => `<div id="root">${words}</div>`);
  res.set("Cache-Control", "no-cache").type("html").send(html);
}
export const PAGE_PATHS = storePages({ supportEmail: "" }).map(p => "/" + p.slug);
