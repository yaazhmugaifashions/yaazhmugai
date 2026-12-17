/* The starting catalogue. Only runs on an empty database. */

import { query, tx } from "./db.js";
import { SIZES, LENGTHS } from "./constants.js";
import { saveProduct, slugify } from "./catalogue.js";

const CATEGORIES = [
  ["maxi-dresses", "Maxi dresses", "maxi dress", "Lengths from 44 to 57 inches", "Maxis", "dress"],
  ["salwar-sets", "Salwar sets", "salwar set", "Kurta, pants and dupatta", "Salwar sets", "kurta"],
  ["short-kurtis", "Short kurtis", "short kurti", "Hip length, goes with anything", "Kurtis", "top"],
  ["co-ords", "Co-ord sets", "co-ord set", "Matched top and pants", "Co-ords", "coord"],
  ["sarees", "Sarees", "saree", "Cotton and silk, with blouse piece", "", "saree"],
  ["dupattas", "Dupattas", "dupatta", "One layer that finishes it", "", "dupatta"],
];
const OCCASIONS = [
  ["everyday", "Everyday", "Soft cottons for school runs, errands and long afternoons.", "", ["Polka Mulmul Maxi", "Kalamkari Stripe Set"]],
  ["work", "Workday", "Crisp checks and stripes that hold their shape until six.", "", ["Paisley Cotton Set", "Dot Dobby Kurti"]],
  ["weekend", "Weekend", "Light layers that pack small and dry overnight.", "", ["Ripple Kota Maxi", "Palm Linen Kurti"]],
  ["festive", "Festive", "Silk, zari and full colour for weddings and holidays.", "Festive", ["Harvest Chanderi Set", "Trellis Banarasi Dupatta"]],
];
const COUPONS = [
  ["FIRSTBUD", "pct", 15, 0, "15% off your first order", true],
  ["YAAZH10", "pct", 10, 0, "10% off your order", false],
  ["FESTIVE400", "flat", 400, 3500, "₹400 off on orders above ₹3,500", false],
];
// name, category, edit, hue, fabric, price, mrp, pattern, [colorName, hex, accentHex], tags
const RAW = [
  ["Dusk Silk Saree",          "sarees",       "festive",  "blue",    "Kanchi soft silk",        6490, 7990,  "zari",    ["Indigo", "#3a4aa3", "#f0c65a"], ["new"]],
  ["Paisley Cotton Set",       "salwar-sets",  "work",     "blue",    "Jaipur cotton",           2490, 2990,  "buta",    ["Cornflower", "#5672d4", "#f3f0ff"], ["new", "bestseller"]],
  ["Pinstripe Co-ord",         "co-ords",      "work",     "violet",  "Linen blend",             2190, 0,     "stripe",  ["Lilac", "#a7a1e4", "#4b3fa0"], []],
  ["Polka Mulmul Maxi",        "maxi-dresses", "everyday", "violet",  "Premium mulmul cotton",   1890, 2490,  "dots",    ["Iris", "#6d60c9", "#fff1c9"], ["bestseller"]],
  ["Moonlight Organza Dupatta","dupattas",     "festive",  "violet",  "Silk organza",            1190, 0,     "zari",    ["Silver", "#b6b9de", "#d7a93d"], []],

  ["Garden Print Maxi",        "maxi-dresses", "everyday", "green",   "Hand-block print cotton", 1990, 2690,  "buta",    ["Bottle Green", "#1f5c3f", "#f4efcf"], ["bestseller"]],
  ["Fern Mulmul Set",          "salwar-sets",  "everyday", "green",   "Mulmul cotton",           2290, 0,     "leaf",    ["Sage", "#8db079", "#24503a"], ["new"]],
  ["Breeze Stripe Maxi",       "maxi-dresses", "weekend",  "green",   "Cotton voile",            1790, 2290,  "stripe",  ["Moss", "#5d8c4b", "#eff0c4"], []],
  ["Dot Dobby Kurti",          "short-kurtis", "work",     "neutral", "Cotton dobby",            899,  1299,  "dots",    ["Milk", "#f3eedd", "#1f5c3f"], ["bestseller"]],
  ["Khadi Check Co-ord",       "co-ords",      "work",     "green",   "Handloom khadi",          2390, 0,     "checks",  ["Forest", "#2a5540", "#dcc968"], []],

  ["Heirloom Silk Saree",      "sarees",       "festive",  "yellow",  "Kanchipuram silk",        9990, 11990, "zari",    ["Gold", "#dc9c17", "#a31f3d"], ["new"]],
  ["Harvest Chanderi Set",     "salwar-sets",  "festive",  "yellow",  "Chanderi silk",           3290, 3990,  "zari",    ["Amber", "#eab53a", "#a31f3d"], ["bestseller"]],
  ["Gala Modal Maxi",          "maxi-dresses", "festive",  "yellow",  "Modal silk",              2690, 0,     "buta",    ["Marigold", "#f29d1f", "#8f1c39"], ["new"]],
  ["Picnic Check Kurti",       "short-kurtis", "festive",  "yellow",  "Cotton silk",             1190, 1490,  "checks",  ["Butter", "#f4cf52", "#b2442a"], []],
  ["Trellis Banarasi Dupatta", "dupattas",     "festive",  "red",     "Banarasi silk",           1690, 2190,  "trellis", ["Garnet", "#a31f3d", "#f4c65f"], []],

  ["Ripple Kota Maxi",         "maxi-dresses", "weekend",  "teal",    "Kota doria",              2290, 0,     "wave",    ["Deep Teal", "#10737e", "#e8f2d9"], ["new"]],
  ["Coastline Linen Co-ord",   "co-ords",      "weekend",  "teal",    "Linen",                   2590, 3190,  "stripe",  ["Sea Glass", "#8dcfc9", "#10737e"], ["bestseller"]],
  ["Pearl Dot Kurti",          "short-kurtis", "everyday", "neutral", "Cotton poplin",           849,  0,     "dots",    ["Pearl", "#ece4d6", "#10737e"], []],
  ["Lagoon Cotton Set",        "salwar-sets",  "work",     "teal",    "Jaipur cotton",           2190, 2690,  "wave",    ["Lagoon", "#2a95a0", "#f4f3dc"], []],
  ["Palm Linen Kurti",         "short-kurtis", "weekend",  "neutral", "Linen blend",             999,  0,     "leaf",    ["Shell", "#ead3b3", "#10737e"], ["new"]],

  ["Ajrakh Cotton Saree",      "sarees",       "work",     "red",     "Ajrakh mul cotton",       3490, 3990,  "trellis", ["Brick", "#b23f2b", "#f8ddc0"], ["bestseller"]],
  ["Hand-Painted Maxi",        "maxi-dresses", "weekend",  "red",     "Hand-painted cotton",     2190, 0,     "buta",    ["Tomato", "#d94b34", "#ffe9d6"], ["new"]],
  ["Terrace Check Co-ord",     "co-ords",      "everyday", "orange",  "Block-print cotton",      2290, 2790,  "checks",  ["Rust", "#cb6537", "#fff0dc"], []],
  ["Kalamkari Stripe Set",     "salwar-sets",  "everyday", "orange",  "Kalamkari cotton",        2490, 0,     "stripe",  ["Apricot", "#e2935a", "#6b2415"], ["bestseller"]],
];
const EXTRA_COLORS = [["Ivory", "#f3ecdc"], ["Garnet", "#a31f3d"], ["Ink", "#2a2d45"], ["Rose", "#e59aa0"]];
/* fabric names that keep their capital letter mid-sentence */
const PLACE_NAMES = /^(Jaipur|Kanchi|Kanchipuram|Chanderi|Banarasi|Kota|Ajrakh|Kalamkari)\b/;
const FEATURES = {
  "maxi-dresses": ["Side pockets", "Fully lined bodice", "Adjustable back knot"],
  "salwar-sets": ["Kurta with side pockets", "Elasticated pants with drawstring", "Matching dupatta with tassels"],
  "short-kurtis": ["Side slits", "Relaxed hip-length fit", "Coconut-shell buttons"],
  "co-ords": ["Top & pants", "Elasticated waist", "Deep pockets"],
  "sarees": ["5.5 m saree with 0.8 m blouse piece", "Tasselled pallu", "Blouse piece included"],
  "dupattas": ["2.4 m length", "Neatly finished edges", "Tassel trim"],
};

export async function seed() {
  if ((await query("select 1 from categories limit 1")).length) return false;
  await tx(async q => {
    for (const [i, c] of CATEGORIES.entries()) await q("insert into categories (id, name, singular, note, nav_label, drawing, position) values ($1,$2,$3,$4,$5,$6,$7)", [...c, i]);
    for (const [i, o] of OCCASIONS.entries()) await q("insert into occasions (id, name, line, nav_label, position) values ($1,$2,$3,$4,$5)", [...o.slice(0, 4), i]);
    for (const c of COUPONS) await q("insert into coupons (code, type, value, min_subtotal, label, first_order) values ($1,$2,$3,$4,$5,$6)", c);
  });
  for (const [i, r] of RAW.entries()) {
    const [name, category, edit, hue, fabric, price, mrp, pattern, color, tags] = r;
    const free = category === "sarees" || category === "dupattas";
    const feeding = ["maxi-dresses", "salwar-sets", "short-kurtis"].includes(category);
    const alt = EXTRA_COLORS[i % 4], alt2 = EXTRA_COLORS[(i + 2) % 4];
    const id = await saveProduct(null, {
      name, category, edit, hue, fabric, price, mrp, pattern, tags, feeding, status: "active", position: i, model: "", days: 3 + (i % 4),
      sizes: free ? ["Free Size"] : SIZES.slice(0, 6),
      lengths: category === "maxi-dresses" ? LENGTHS : [],
      colors: [
        { name: color[0], hex: color[1], accent: color[2] },
        { name: alt[0], hex: alt[1], accent: color[1] },
        { name: alt2[0], hex: alt2[1], accent: color[2] },
      ],
      description: `${OCCASIONS.find(o => o[0] === edit)[2]} This ${CATEGORIES.find(c => c[0] === category)[2]} comes in ${PLACE_NAMES.test(fabric) ? fabric : fabric.toLowerCase()}, comfortable through a hot day and still sharp in the evening.`
        + (feeding ? " Also available with discreet feeding zips, at the same price." : ""),
      details: [`Fabric: ${fabric}`, ...(free ? [] : ["Fit: Relaxed, true to size"]), ...FEATURES[category], "Colours may vary slightly with lighting and screen settings"],
      care: category === "sarees" && price > 6000 ? "Dry clean only. Store in a cotton bag." : "Gentle hand wash in cold water. Dry in shade. Warm iron on reverse.",
    });
    // newest first should follow the "new" tag
    await query("update products set created_at = now() - make_interval(days => $2) where id = $1", [id, i + (tags.includes("new") ? 0 : 60)]);
    await query("update product_variants set stock = 5 where product_id = $1", [id]);
  }
  for (const o of OCCASIONS) {
    await query("update occasions set look_one = (select id from products where slug = $2), look_two = (select id from products where slug = $3) where id = $1", [o[0], ...o[4].map(slugify)]);
  }
  return true;
}
