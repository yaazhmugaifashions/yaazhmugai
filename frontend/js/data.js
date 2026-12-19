/* ------------------------------------------------------------------
   Catalogue and API. Products, prices, stock and wording all come from
   the backend (GET /api/store) and are edited in the admin panel.
------------------------------------------------------------------- */

let SETTINGS = {}, CATEGORIES = [], EDITS = [], HUES = [], PRODUCTS = [], PUBLIC_COUPONS = [];
let ALL_SIZES = [], MAXI_LENGTHS = [], FEEDING_OPTIONS = [], STATES = [];

/* API_URL is filled in by bundle.js: blank, or the backend's own address.
   Throws an Error with the server's message, plus .fields and .code when it sends them */
async function api(method, path, body, token) {
  let res;
  try {
    res = await fetch(API_URL + "/api" + path, {
      method, credentials: "include",
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { "X-Order-Token": token } : {}) },
      body: body && JSON.stringify(body),
    });
  } catch (e) { throw new Error("We can't reach the store right now. Check your connection and try again."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), data, { status: res.status });
  return data;
}

/* Fetched first, then saved, so a problem shows as a message instead of a broken file */
async function downloadInvoice(order) {
  let res;
  try { res = await fetch(`${API_URL}/api/orders/${order.id}/invoice`, { credentials: "include", headers: { "X-Order-Token": order.token } }); }
  catch (e) { throw new Error("We can't reach the store right now. Check your connection and try again."); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "We couldn't make your invoice. Please try again.");
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: `Yaazhmugai-invoice-${order.id}.pdf` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function loadCatalogue() {
  const d = await api("GET", "/store");
  SETTINGS = d.settings; CATEGORIES = d.categories; HUES = d.hues; PUBLIC_COUPONS = d.coupons;
  ALL_SIZES = d.sizes; MAXI_LENGTHS = d.lengths; FEEDING_OPTIONS = d.feedingOptions; STATES = d.states;
  PRODUCTS = d.products.map(p => {
    const inStock = Object.keys(p.stock).map(k => k.split("|")); // [colour, size, length, zip]
    return { ...p, soldOut: p.sizes.filter(s => !inStock.some(k => k[1] === s)), gone: inStock.length === 0 };
  });
  // the two pictures for each occasion: the admin's pick, then the first of that occasion, then anything
  EDITS = PRODUCTS.length ? d.occasions.map(e => {
    const own = PRODUCTS.filter(p => p.edit === e.id);
    const looks = [...new Set([...e.looks.map(getProduct), ...own, ...PRODUCTS].filter(Boolean))].slice(0, 2);
    return { ...e, looks: looks.length === 2 ? looks : [looks[0], looks[0]] };
  }) : [];
}

/* Pieces left of one exact option (shown up to 10) */
const stockOf = (p, colorIndex, size, length, feeding) => {
  const c = p.colors[colorIndex];
  return (c && p.stock[[c.id, size, p.lengths ? length : "", p.feeding ? feeding || "none" : ""].join("|")]) || 0;
};
/* Best starting options: the first colour that has stock, and 54" for maxis if it's there */
const startColor = p => Math.max(0, p.colors.findIndex(c => Object.keys(p.stock).some(k => k.startsWith(c.id + "|"))));
const startLength = p => !p.lengths ? null : p.lengths.includes('54"') ? '54"' : p.lengths[0];

const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const formatINR = n => "₹" + Math.round(n).toLocaleString("en-IN");

/* ------------------------------------------------------------------
   Shop filters. Everything a list of pieces can be narrowed by lives in
   the address (#/shop?cat=…&price=…), so a link can open any view.
------------------------------------------------------------------- */

const PRICE_BANDS = [
  { id: "u500", label: "Under ₹500", test: p => p.price < 500 },
  { id: "500-1000", label: "₹500 – ₹1,000", test: p => p.price >= 500 && p.price <= 1000 },
  { id: "1000-2000", label: "₹1,000 – ₹2,000", test: p => p.price > 1000 && p.price <= 2000 },
];

/* Ways into a category: shown under it in the menu and on the shop page. Each is a set of filters. */
const CATEGORY_KINDS = {
  "maxi-dresses": [
    { id: "feeding", name: "Feeding maxis", short: "Feeding", query: { feeding: "1" } },
    { id: "non-feeding", name: "Non-feeding maxis", short: "Non-feeding", query: { feeding: "0" } },
    { id: "festive", name: "Festive maxis", short: "Festive", query: { edit: "festive" } },
  ],
};

const listOf = v => (v ? String(v).split(",").filter(Boolean) : []);

/* q is the shop address's query. Every key is optional. */
function passes(p, q) {
  const t = (q.q || "").trim().toLowerCase();
  const bands = listOf(q.price).map(id => PRICE_BANDS.find(b => b.id === id)).filter(Boolean);
  const sizes = listOf(q.size);
  return (!q.cat || p.category === q.cat)
    && (!q.edit || p.edit === q.edit)
    && (!q.hue || p.hue === q.hue)
    && (!q.tag || p.tags.includes(q.tag))
    && (!t || searchText(p).includes(t))
    && (!q.under || p.price < +q.under)
    && (!bands.length || bands.some(b => b.test(p)))
    && (!sizes.length || sizes.some(s => p.sizes.includes(s) && !p.soldOut.includes(s)))
    && (q.sale !== "1" || !!p.mrp)
    && (q.feeding !== "1" || p.feeding)
    && (q.feeding !== "0" || !p.feeding)
    && (!q.length || (!!p.lengths && p.lengths.includes(q.length + '"')));
}

const shopLink = q => {
  const s = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  return "/shop" + (s ? "?" + s : "");
};

/* A category's kinds that have something on sale, each with its address */
const kindsOf = cat => (CATEGORY_KINDS[cat.id] || [])
  .map(k => ({ ...k, to: shopLink({ cat: cat.id, ...k.query }) }))
  .filter(k => PRODUCTS.some(p => !p.gone && passes(p, { cat: cat.id, ...k.query })));

/* The kind a query is showing, when it is exactly one of them */
const kindFor = q => q.cat && (CATEGORY_KINDS[q.cat] || []).find(k => Object.entries(k.query).every(([key, v]) => q[key] === v));

/* A product code such as YM1004, typed in any case */
const byCode = term => PRODUCTS.find(p => p.id.toLowerCase() === term.trim().toLowerCase());
