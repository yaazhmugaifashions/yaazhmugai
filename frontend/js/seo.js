/* ------------------------------------------------------------------
   Addresses, and what search engines, AI assistants and shared links
   are told about each page. The shop uses this in the browser, and
   frontend/pages.js uses it to put the same words in a page before any
   script runs. Everything comes from the catalogue: prices, stock and
   ratings here are always the ones the page shows.
------------------------------------------------------------------- */

const formatINR = n => "₹" + Math.round(n).toLocaleString("en-IN");

/* ---------- Addresses ----------
   Pages anyone may find have real addresses: /shop/kurtis, /product/…, /help.
   The bag, checkout, account and orders stay behind a # (/#/order/…). What follows a # is never
   sent to a server, and the link to an order holds the key to it. */
const OPEN_PAGES = ["shop", "product", "help", "about", "contact", "privacy-policy", "terms", "shipping-policy", "refund-policy"];

/* The shop with a set of filters. The category is part of the path, the rest follow a ?. */
const shopLink = ({ cat, ...q }) => {
  const s = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  return "/shop" + (cat ? "/" + encodeURIComponent(cat) : "") + (s ? "?" + s : "");
};

const cutAddress = at => /^([^?#]*)(?:\?([^#]*))?(#[^]*)?$/.exec(at);

/* The address to show for a page of the shop: /product/x, or /#/cart. Also puts right the old
   forms (/shop?cat=kurtis and /story). Always starts with one slash, so it can't lead to another site. */
function addressOf(to) {
  const [, path, qs, anchor = ""] = cutAddress(to), parts = path.split(/[/\\]+/).filter(Boolean), [first] = parts;
  const query = qs ? "?" + qs : "";
  if (!first) return "/" + query + anchor;
  if (first === "story") return anchor ? "/help" + anchor : "/about";
  if (first === "shop" && parts.length === 1 && /(^|&)cat=[^&]/.test(qs || "")) return shopLink(Object.fromEntries(new URLSearchParams(qs))) + anchor;
  return (OPEN_PAGES.includes(first) ? "/" : "/#/") + parts.join("/") + query + anchor;
}

const decode = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
/* What an address asks for. A category comes out in the query, beside the other filters. */
function readAddress(at) {
  const [, rawPath, qs, anchor] = cutAddress(at);
  const parts = rawPath.split("/").filter(Boolean).map(decode);
  const query = Object.fromEntries(new URLSearchParams(qs || ""));
  if (parts[0] === "shop" && parts[1]) query.cat = parts[1];
  return { path: parts[0] === "shop" ? "/shop" : "/" + parts.join("/"), parts, query, anchor: anchor ? anchor.slice(1) : null };
}

/* ---------- Lists of pieces that are pages of their own ---------- */

/* Ways into a category: shown under it in the menu and on the shop page. Each is a set of filters. */
const CATEGORY_KINDS = {
  "maxi-dresses": [
    { id: "feeding", name: "Feeding maxis", short: "Feeding", query: { feeding: "1" } },
    { id: "non-feeding", name: "Non-feeding maxis", short: "Non-feeding", query: { feeding: "0" } },
    { id: "festive", name: "Festive maxis", short: "Festive", query: { edit: "festive" } },
  ],
};
/* The kind a query is showing, when it is exactly one of them */
const kindFor = q => q.cat && (CATEGORY_KINDS[q.cat] || []).find(k => Object.entries(k.query).every(([key, v]) => q[key] === v));

const COMBO_SIZE = 3;
/* "Any 3 for ₹999" or "10% off any 3". s: the store's settings */
const comboWords = s => s.comboKind === "price" ? `Any ${COMBO_SIZE} for ${formatINR(s.comboValue)}`
  : `${s.comboKind === "pct" ? s.comboValue + "%" : formatINR(s.comboValue)} off any ${COMBO_SIZE}`;

/* The page a set of filters belongs to. Price, size and sorting only narrow a page down, so
   /shop/kurtis?price=u500 is known to search engines as /shop/kurtis. */
function listFor({ settings, products, categories, occasions }, q) {
  const all = { to: "/shop", heading: "All products", title: "All women's clothing", list: products };
  if (q.q) return { to: shopLink({ q: q.q }), heading: `“${q.q}”`, title: `“${q.q}”`, list: [], search: true };
  if (q.cat) {
    const cat = categories.find(c => c.id === q.cat);
    if (!cat) return null;
    const own = products.filter(p => p.category === cat.id), kind = kindFor(q);
    if (!kind) return { to: shopLink({ cat: cat.id }), heading: cat.name, title: `${cat.name} for women`, note: cat.note, list: own };
    const { feeding, edit } = kind.query;
    return { to: shopLink({ cat: cat.id, ...kind.query }), heading: kind.name, title: kind.name, note: cat.note, list: own.filter(p => (!feeding || p.feeding === (feeding === "1")) && (!edit || p.edit === edit)) };
  }
  const edit = q.edit && occasions.find(o => o.id === q.edit);
  if (edit) return { to: shopLink({ edit: edit.id }), heading: edit.name, title: `${edit.name} clothing for women`, note: edit.line, list: products.filter(p => p.edit === edit.id) };
  const tagged = products.filter(p => p.tags.includes(q.tag));
  if (q.tag === "new") return { to: shopLink({ tag: "new" }), heading: "New arrivals", title: "New arrivals in women's clothing", list: tagged };
  if (q.tag === "bestseller") return { to: shopLink({ tag: "bestseller" }), heading: "Bestsellers", title: "Bestselling women's clothing", list: tagged };
  if (q.tag === "combo" && settings.comboOn && settings.comboValue > 0) return { to: shopLink({ tag: "combo" }), heading: "Combo offer", title: `Combo offer: ${comboWords(settings).replace(/^A/, "a")}`, note: comboWords(settings), list: tagged };
  return all;
}

/* ---------- What a page is about ---------- */

/* A piece is only put forward to search engines once it has a photo of its own. Until then its page
   works as usual, but isn't listed: the sample pieces from `npm run seed` have made-up stock and only drawings. */
const canBeListed = p => p.images.length > 0;
const inStock = p => Object.keys(p.stock).length > 0;
const sizesLeft = p => p.sizes.filter(s => Object.keys(p.stock).some(k => k.split("|")[1] === s));
const andList = l => l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l.join("");
const priceWords = p => formatINR(p.price) + (p.mrp ? ` (MRP ${formatINR(p.mrp)})` : "");

function productWords(p, s) {
  const left = sizesLeft(p);
  return [
    `${p.name}, ${priceWords(p)}.`, p.fabric && `Fabric: ${p.fabric}.`,
    !left.length ? "Sold out for now." : left.join() === "Free Size" ? "Free size, in stock." : `In stock in ${left.length > 1 ? "sizes" : "size"} ${andList(left)}.`,
    `Delivered across India${s.codEnabled ? ", with cash on delivery" : ""}.`,
  ].filter(Boolean).join(" ");
}
function listWords({ heading, note, list }) {
  if (!list.length) return `${heading} at YaazhMugai, delivered across India.`;
  const prices = list.map(p => p.price), low = Math.min(...prices), high = Math.max(...prices);
  return `${heading}: ${list.length} ${list.length === 1 ? "piece" : "pieces"} ${low === high ? "at " + formatINR(low) : `from ${formatINR(low)} to ${formatINR(high)}`}.${note ? ` ${note.replace(/\.$/, "")}.` : ""} Delivered across India.`;
}

/* Everything about one page, or null for a page only its visitor should see (the bag, an order).
   store: the answer of /api/store. info: storePages(settings). at: readAddress(). site: https://… of the shop. */
function pageFor(store, info, at, site) {
  const { settings, products, categories } = store, [first, second] = at.parts;
  const whole = url => /^https?:/.test(url) ? url : site + url;
  const photoOf = list => { const p = list.find(canBeListed); return p ? { url: whole(p.images[0].url), alt: p.name } : null; };
  const lost = heading => ({ kind: "lost", status: 404, listed: false, heading, title: heading, description: "The link may be old, or the piece may have sold out." });

  if (!first) return {
    kind: "home", to: "/", listed: true, heading: settings.heroTitle, title: "Women's clothing", image: photoOf(products),
    description: `Shop ${andList(categories.map(c => c.name.toLowerCase()))} at YaazhMugai, delivered across India.`,
    facts: [
      { "@context": "https://schema.org", "@type": "WebSite", name: "YaazhMugai", url: site + "/" },
      {
        "@context": "https://schema.org", "@type": "OnlineStore", name: "YaazhMugai", url: site + "/", areaServed: "IN",
        ...(settings.supportEmail && { email: settings.supportEmail }), ...(settings.phone && { telephone: settings.phone }), ...(settings.address && { address: settings.address }),
        ...(settings.instagram && { sameAs: ["https://www.instagram.com/" + settings.instagram] }),
      },
    ],
  };

  if (first === "shop") {
    const view = at.parts.length > 2 ? null : listFor(store, at.query);
    if (!view) return lost("We can't find that page");
    return { kind: "list", listed: !view.search && view.list.some(canBeListed), description: listWords(view), image: photoOf(view.list), ...view };
  }

  if (first === "product") {
    const p = at.parts.length === 2 && (products.find(x => x.slug === second) || products.find(x => x.id === second));
    if (!p) return lost("We couldn't find that piece");
    const to = "/product/" + p.slug, cat = categories.find(c => c.id === p.category), twin = products.some(x => x !== p && x.name === p.name);
    const description = productWords(p, settings), trail = [["Home", "/"], ...(cat ? [[cat.name, shopLink({ cat: cat.id })]] : []), [p.name, to]];
    return {
      kind: "product", to, listed: canBeListed(p), heading: p.name, title: p.name + (twin ? ` (${p.id})` : ""), description, image: photoOf([p]), product: p, cat,
      facts: !canBeListed(p) ? [] : [
        {
          "@context": "https://schema.org", "@type": "Product", name: p.name, sku: p.id, description, image: p.images.map(i => whole(i.url)), url: site + to,
          ...(cat && { category: cat.name }), ...(p.fabric && { material: p.fabric }), color: p.colors.map(c => c.name).join(", "), size: p.sizes,
          offers: { "@type": "Offer", url: site + to, price: p.price, priceCurrency: "INR", availability: "https://schema.org/" + (inStock(p) ? "InStock" : "OutOfStock"), seller: { "@type": "Organization", name: "YaazhMugai" } },
          // reviews are written by buyers after delivery (Reviews in product.jsx); with none, nothing is said
          ...(p.reviews > 0 && { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.reviews } }),
        },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: trail.map(([name, to], i) => ({ "@type": "ListItem", position: i + 1, name, item: site + to })) },
      ],
    };
  }

  if (at.parts.length > 1) return OPEN_PAGES.includes(first) ? lost("We can't find that page") : null;
  if (first === "help") return { kind: "help", to: "/help", listed: true, heading: "Help and sizing", title: "Help, size guide and care", description: "Size chart in inches, maxi lengths, how to care for each fabric, and answers about delivery, payment, returns and cancelling." };
  const words = info.find(p => p.slug === first);
  return words ? { kind: "info", to: "/" + words.slug, listed: true, heading: words.title, title: words.title, description: words.intro, info: words } : null;
}

/* The tags for the page's <head>, as [name, attributes, text] */
function headTags(page, site) {
  const title = `${page.title} — YaazhMugai`, url = page.to && site + page.to;
  const image = page.image || { url: site + "/images/share.png", alt: "YaazhMugai, women's clothing", size: [1200, 630] };
  const og = (property, content) => ["meta", { property, content: String(content) }];
  return [
    ["title", {}, title],
    ["meta", { name: "description", content: page.description }],
    !page.listed && ["meta", { name: "robots", content: "noindex" }],
    url && ["link", { rel: "canonical", href: url }],
    url && og("og:url", url),
    og("og:type", page.kind === "product" ? "product" : "website"), og("og:site_name", "YaazhMugai"), og("og:locale", "en_IN"),
    og("og:title", page.title), og("og:description", page.description),
    og("og:image", image.url), og("og:image:alt", image.alt), ...(image.size ? [og("og:image:width", image.size[0]), og("og:image:height", image.size[1])] : []),
    ...(page.product ? [og("product:price:amount", page.product.price), og("product:price:currency", "INR")] : []),
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ...(page.facts || []).map(f => ["script", { type: "application/ld+json" }, JSON.stringify(f).replace(/</g, "\\u003c")]),
  ].filter(Boolean);
}

/* Every address worth finding, for sitemap.xml */
function everyPage(store, info, site) {
  const { products, categories, occasions } = store;
  const lists = [{}, ...categories.flatMap(c => [{ cat: c.id }, ...(CATEGORY_KINDS[c.id] || []).map(k => ({ cat: c.id, ...k.query }))]),
    ...occasions.map(o => ({ edit: o.id })), { tag: "new" }, { tag: "bestseller" }, { tag: "combo" }].map(shopLink);
  const pages = ["/", ...lists, ...products.map(p => "/product/" + p.slug), "/help", ...info.map(p => "/" + p.slug)].map(to => pageFor(store, info, readAddress(to), site));
  return pages.filter((p, i) => p && p.listed && pages.findIndex(x => x && x.to === p.to) === i);
}

if (typeof module !== "undefined") module.exports = { OPEN_PAGES, addressOf, readAddress, shopLink, pageFor, headTags, everyPage, formatINR, priceWords, inStock, sizesLeft }; // for pages.js
