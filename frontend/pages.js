/* The shop's pages with their words already in them, so search engines, AI assistants and payment
   reviewers can read them without running a script: name, price, sizes and description, the page's own
   title and share picture, and the facts for search engines. In a browser the shop then takes over and
   draws the full page. Also makes sitemap.xml and robots.txt.
   Used by server.js while developing, by the backend when it serves the shop itself, and on Vercel by
   page-function.js. The addresses and titles are in js/seo.js, the policies in js/policies.js. */

const { OPEN_PAGES, addressOf, readAddress, shopLink, pageFor, headTags, everyPage, formatINR, priceWords, inStock, sizesLeft } = require("./js/seo");
const { storePages, faqs, CARE, FIT, SIZE_CHART, DELIVERY, POLICIES_UPDATED } = require("./js/policies");

/* The addresses renderPage answers. A pattern, because Vercel and Express are both given it. */
const PAGE_ROUTE = `^/(?:index\\.html|robots\\.txt|sitemap\\.xml|(?:${OPEN_PAGES.join("|")})(?:/.*)?)?$`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inline = s => esc(s).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const part = p => typeof p === "string" ? `<p>${inline(p)}</p>`
  : p.list ? `<ul>${p.list.map(x => `<li>${inline(x)}</li>`).join("")}</ul>`
  : `<dl>${p.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${inline(v)}</dd></div>`).join("")}</dl>`;
const link = (to, text) => `<a href="${esc(addressOf(to))}">${esc(text)}</a>`;
const items = list => `<ul>${list.map(x => `<li>${x}</li>`).join("")}</ul>`;
const pieces = list => items(list.map(p => `${link("/product/" + p.slug, p.name)}: ${esc(priceWords(p))}, ${esc(p.fabric)}. ${inStock(p) ? `Sizes ${esc(sizesLeft(p).join(", "))}` : "Sold out"}`));

const WORDS = {
  home: (page, { settings: s, products, categories }) => {
    const fresh = products.filter(p => p.tags.includes("new") && inStock(p));
    return `<h1>${esc(page.heading)}</h1><p>${esc(s.heroText)}</p>
<h2>What are you looking for?</h2>${items(categories.map(c => `${link(shopLink({ cat: c.id }), c.name)}${c.note ? `: ${esc(c.note)}` : ""}`))}
${fresh.length ? `<h2>New arrivals</h2>${pieces(fresh.slice(0, 12))}<p>${link("/shop?tag=new", "See all new arrivals")}</p>` : ""}`;
  },
  list: page => `<h1>${esc(page.heading)}</h1><p>${esc(page.description)}</p>${pieces(page.list)}`,
  product: ({ product: p, cat }, { settings: s, products }) => {
    const left = sizesLeft(p), related = products.filter(x => x !== p && (x.edit === p.edit || x.category === p.category)).slice(0, 8);
    const rows = [
      ["Price", `${priceWords(p)}, inclusive of all taxes`], ["Availability", inStock(p) ? "In stock" : "Sold out"], ["Product code", p.id], ["Fabric", p.fabric],
      [p.colors.length > 1 ? "Colours" : "Colour", p.colors.map(c => c.name).join(", ")],
      ["Sizes", p.sizes.map(x => x + (left.includes(x) ? "" : " (sold out)")).join(", ")], p.lengths && ["Lengths, shoulder to hem", p.lengths.join(", ")],
    ].filter(r => r && r[1]);
    return `<nav aria-label="Breadcrumb">${link("/", "Home")}${cat ? ` / ${link(shopLink({ cat: cat.id }), cat.name)}` : ""}</nav>
<h1>${esc(p.name)}</h1>
${p.reviews > 0 ? `<p>${p.rating.toFixed(1)} out of 5, from ${p.reviews} ${p.reviews === 1 ? "review" : "reviews"}</p>` : ""}
${part({ rows: rows.map(([k, v]) => [k, v]) })}
${p.images.map((i, n) => `<img src="${esc(i.url)}" alt="${esc(p.name + (n ? `, picture ${n + 1}` : ""))}" width="420" loading="lazy" />`).join("")}
<h2>Description</h2><p>${esc(p.description)}</p>
<h2>Details and fabric</h2>${items([...p.details, ...(p.feeding ? ["Feeding options have concealed zips, at the sides or the centre"] : [])].map(esc))}
<h2>Care</h2><p>${esc(p.care)}</p>
<h2>Shipping and returns</h2><p>Delivery in ${DELIVERY.standard} across India. Free shipping over ${formatINR(s.freeShippingAt)}.${s.codEnabled ? " Cash on delivery available." : ""} ${s.returnDays > 0 ? `Free returns within ${s.returnDays} days of delivery, unworn and with tags.` : "We don't take returns for a change of mind. If something arrives damaged or wrong, we replace it or refund you."}</p>
${related.length ? `<h2>You may also like</h2>${pieces(related)}` : ""}`;
  },
  help: (page, { settings: s }) => `<h1>${esc(page.heading)}</h1>
<section id="fit"><h2>Size and fit</h2>${FIT.map(t => `<p>${esc(t)}</p>`).join("")}<table class="table"><thead><tr><th>Size</th><th>Bust</th><th>Waist</th><th>Hip</th></tr></thead><tbody>${SIZE_CHART.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></section>
<section id="care"><h2>Care guide</h2>${CARE.map(([t, d]) => `<h3>${esc(t)}</h3><p>${esc(d)}</p>`).join("")}</section>
<section id="faq"><h2>Common questions</h2>${faqs(s).map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}</section>`,
  info: ({ info }) => `<h1>${esc(info.title)}</h1><p class="doc-intro">${inline(info.intro)}</p>
${["about", "contact"].includes(info.slug) ? "" : `<p>Last updated ${POLICIES_UPDATED}</p>`}
${info.sections.map(x => `<section><h2>${esc(x.title)}</h2>${x.body.map(part).join("")}</section>`).join("\n")}`,
  lost: page => `<h1>${esc(page.heading)}</h1><p>${esc(page.description)}</p>`,
};

const tag = ([name, attributes, text]) => {
  const start = `<${name} data-page${Object.entries(attributes).map(([k, v]) => ` ${k}="${esc(v)}"`).join("")}`;
  // a script's text is not HTML, and headTags has already made it safe
  return text === undefined ? `${start} />` : `${start}>${name === "script" ? text : esc(text)}</${name}>`;
};
const read = shell => typeof shell === "function" ? shell() : shell;
const html = (status, body) => ({ status, type: "text/html; charset=utf-8", body });

/* url: the path and query asked for. store: the answer of /api/store. site: the shop's address.
   shell: index.html, or a function that reads it. Returns { status, type, body }, or { status, location } to send the visitor on. */
function renderPage({ shell, store, site, url }) {
  if (url.split("?")[0] === "/robots.txt") return { status: 200, type: "text/plain; charset=utf-8", body: `User-agent: *\nDisallow: /admin/\n\nSitemap: ${site}/sitemap.xml\n` };
  const { settings, categories } = store, info = storePages(settings);
  if (url.split("?")[0] === "/sitemap.xml") return {
    status: 200, type: "application/xml; charset=utf-8",
    body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${everyPage(store, info, site).map(p =>
      `<url><loc>${esc(site + p.to)}</loc>${p.product ? p.product.images.map(i => `<image:image><image:loc>${esc(/^https?:/.test(i.url) ? i.url : site + i.url)}</image:loc></image:image>`).join("") : ""}</url>`).join("\n")}\n</urlset>\n`,
  };

  const right = url.replace(/^\/index\.html/, "/"), to = addressOf(right);
  if (to !== url) return { status: 301, location: to }; // /about/, /shop?cat=kurtis
  const page = pageFor(store, info, readAddress(url), site), blank = read(shell);
  if (!page) return html(404, blank);
  if (page.kind === "product" && page.to !== url.split("?")[0]) return { status: 302, location: page.to }; // /product/YM1004

  const more = [["/", "YaazhMugai home"], ["/shop", "All products"], ...categories.map(c => [shopLink({ cat: c.id }), c.name]), ["/help", "Help and sizing"], ...info.map(p => ["/" + p.slug, p.menu])];
  const words = `<main class="doc pad"><div class="doc-body">${WORDS[page.kind](page, store)}
<nav aria-label="More pages">${more.filter(([to]) => to !== page.to).map(([to, name]) => link(to, name)).join(" ")}</nav></div></main>`;
  // the words of a policy are shown straight away, so its page doesn't need the curtain
  const start = page.kind === "info" ? blank.replace(/<!--loader-->[\s\S]*?<!--\/loader-->/, "") : blank;
  return html(page.status || 200, start
    .replace(/<!--page-->[\s\S]*?<!--\/page-->/, () => headTags(page, site).map(tag).join("\n  "))
    .replace('<div id="root"></div>', () => `<div id="root">${words}</div>`));
}

/* For a server that isn't the backend: asks it for the catalogue first.
   keep: how long, in ms, one answer is used for. If the backend can't be asked, the last answer is used, and
   without one the visitor gets the page as it is with no words in it. A browser still draws the shop from that,
   because it asks the backend itself, and 503 tells search engines to come back later. */
function pageMaker({ backend, site, shell, keep = 0 }) {
  let last = null, asking = null;
  const ask = () => asking ||= fetch(backend + "/api/store", { signal: AbortSignal.timeout(6000) })
    .then(r => { if (!r.ok) throw new Error(`it answered ${r.status}`); return r.json(); })
    .then(store => { last = { store, at: Date.now() }; })
    .finally(() => { asking = null; });
  return async url => {
    if (url.split("?")[0] === "/robots.txt") return renderPage({ url, site });
    if (!last || Date.now() - last.at >= keep) await ask().catch(e => console.error(`The catalogue could not be read from ${backend}: ${e.message}`));
    return last ? renderPage({ shell, store: last.store, site, url }) : html(503, read(shell));
  };
}

module.exports = { renderPage, pageMaker, PAGE_ROUTE };
