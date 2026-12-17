/* ------------------------------------------------------------------
   Catalogue and API. Products, prices, stock and wording all come from
   the backend (GET /api/store) and are edited in the admin panel.
------------------------------------------------------------------- */

let SETTINGS = {}, CATEGORIES = [], EDITS = [], HUES = [], PRODUCTS = [], PUBLIC_COUPONS = [];
let ALL_SIZES = [], MAXI_LENGTHS = [], FEEDING_OPTIONS = [], STATES = [];

/* Throws an Error with the server's message, plus .fields and .code when it sends them */
async function api(method, path, body, token) {
  let res;
  try {
    res = await fetch("/api" + path, {
      method,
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
  try { res = await fetch(`/api/orders/${order.id}/invoice`, { headers: { "X-Order-Token": order.token } }); }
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
