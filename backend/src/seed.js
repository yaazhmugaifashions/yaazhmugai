/* The starting catalogue. Only runs on an empty database. */

import { query, tx } from "./db.js";
import { SIZES, LENGTHS } from "./constants.js";
import { saveProduct, slugify } from "./catalogue.js";

const CATEGORIES = [
  ["maxi-dresses", "Maxi dresses", "maxi dress", "Lengths from 44 to 57 inches", "Maxis", "dress"],
  ["salwar-sets", "Salwar sets", "salwar set", "Kurta, pants and dupatta", "Salwar sets", "kurta"],
  ["kurtis", "Kurtis", "kurti", "Hip length, goes with anything", "Kurtis", "top"],
  ["co-ords", "Co-ord sets", "co-ord set", "Matched top and pants", "Co-ords", "coord"],
];
const OCCASIONS = [
  ["everyday", "Everyday", "Soft cottons for school runs, errands and long afternoons.", "", ["Polka Mulmul Maxi", "Kalamkari Stripe Set"]],
  ["festive", "Festive", "Silk, zari and full colour for weddings and holidays.", "Festive", ["Harvest Chanderi Set", "Temple Border Maxi"]],
];
const COUPONS = [
  // the last value: shown to every visitor, or only for people who are given the code
  ["FIRSTBUD", "pct", 15, 0, "15% off your first order", true, true],
  ["YAAZH10", "pct", 10, 0, "10% off your order", false, false],
  ["FESTIVE400", "flat", 400, 3500, "₹400 off on orders above ₹3,500", false, true],
];
// name, category, edit, hue, fabric, price, mrp, pattern, [colorName, hex, accentHex], tags
const RAW = [
  ["Dusk Silk Co-ord",         "co-ords",      "festive",  "blue",    "Silk blend",              6490, 7990,  "zari",    ["Indigo", "#3a4aa3", "#f0c65a"], ["new"]],
  ["Paisley Cotton Set",       "salwar-sets",  "everyday", "blue",    "Jaipur cotton",           1890, 2290,  "buta",    ["Cornflower", "#5672d4", "#f3f0ff"], ["new", "bestseller"]],
  ["Pinstripe Co-ord",         "co-ords",      "everyday", "violet",  "Linen blend",             1590, 0,     "stripe",  ["Lilac", "#a7a1e4", "#4b3fa0"], []],
  ["Polka Mulmul Maxi",        "maxi-dresses", "everyday", "violet",  "Premium mulmul cotton",   1890, 2490,  "dots",    ["Iris", "#6d60c9", "#fff1c9"], ["bestseller"]],
  ["Moonlight Tiered Maxi",    "maxi-dresses", "everyday", "violet",  "Rayon crepe",             1490, 0,     "wave",    ["Lavender", "#b6b9de", "#4b3fa0"], []],

  ["Garden Print Maxi",        "maxi-dresses", "everyday", "green",   "Hand-block print cotton", 1990, 2690,  "buta",    ["Bottle Green", "#1f5c3f", "#f4efcf"], ["bestseller"]],
  ["Fern Mulmul Set",          "salwar-sets",  "everyday", "green",   "Mulmul cotton",           1690, 0,     "leaf",    ["Sage", "#8db079", "#24503a"], ["new"]],
  ["Breeze Stripe Maxi",       "maxi-dresses", "everyday", "green",   "Cotton voile",            1790, 2290,  "stripe",  ["Moss", "#5d8c4b", "#eff0c4"], []],
  ["Dot Dobby Kurti",          "kurtis",       "everyday", "neutral", "Cotton dobby",            899,  1299,  "dots",    ["Milk", "#f3eedd", "#1f5c3f"], ["bestseller"]],
  ["Khadi Check Co-ord",       "co-ords",      "everyday", "green",   "Handloom khadi",          1790, 0,     "checks",  ["Forest", "#2a5540", "#dcc968"], []],

  ["Temple Border Maxi",       "maxi-dresses", "festive",  "yellow",  "Modal silk",              1990, 2490,  "zari",    ["Gold", "#dc9c17", "#a31f3d"], ["new"]],
  ["Harvest Chanderi Set",     "salwar-sets",  "festive",  "yellow",  "Chanderi silk",           1990, 2490,  "zari",    ["Amber", "#eab53a", "#a31f3d"], ["bestseller"]],
  ["Gala Modal Maxi",          "maxi-dresses", "festive",  "yellow",  "Modal silk",              1890, 0,     "buta",    ["Marigold", "#f29d1f", "#8f1c39"], ["new"]],
  ["Picnic Check Kurti",       "kurtis",       "festive",  "yellow",  "Cotton silk",             1190, 1490,  "checks",  ["Butter", "#f4cf52", "#b2442a"], []],
  ["Trellis Silk Kurti",       "kurtis",       "festive",  "red",     "Cotton silk",             1290, 1590,  "trellis", ["Garnet", "#a31f3d", "#f4c65f"], []],

  ["Ripple Kota Maxi",         "maxi-dresses", "everyday", "teal",    "Kota doria",              1690, 0,     "wave",    ["Deep Teal", "#10737e", "#e8f2d9"], ["new"]],
  ["Coastline Linen Co-ord",   "co-ords",      "everyday", "teal",    "Linen",                   1890, 2290,  "stripe",  ["Sea Glass", "#8dcfc9", "#10737e"], ["bestseller"]],
  ["Pearl Dot Kurti",          "kurtis",       "everyday", "neutral", "Cotton poplin",           449,  0,     "dots",    ["Pearl", "#ece4d6", "#10737e"], []],
  ["Lagoon Cotton Set",        "salwar-sets",  "everyday", "teal",    "Jaipur cotton",           1590, 1990,  "wave",    ["Lagoon", "#2a95a0", "#f4f3dc"], []],
  ["Palm Linen Kurti",         "kurtis",       "everyday", "neutral", "Linen blend",             499,  0,     "leaf",    ["Shell", "#ead3b3", "#10737e"], ["new"]],

  ["Ajrakh Cotton Kurti",      "kurtis",       "everyday", "red",     "Ajrakh mul cotton",       1090, 1390,  "trellis", ["Brick", "#b23f2b", "#f8ddc0"], ["bestseller"]],
  ["Hand-Painted Maxi",        "maxi-dresses", "everyday", "red",     "Hand-painted cotton",     1590, 0,     "buta",    ["Tomato", "#d94b34", "#ffe9d6"], ["new"]],
  ["Terrace Check Co-ord",     "co-ords",      "everyday", "orange",  "Block-print cotton",      1690, 1990,  "checks",  ["Rust", "#cb6537", "#fff0dc"], []],
  ["Kalamkari Stripe Set",     "salwar-sets",  "everyday", "orange",  "Kalamkari cotton",        1790, 0,     "stripe",  ["Apricot", "#e2935a", "#6b2415"], ["bestseller"]],
];
/* Maxis without feeding zips, so the shop has some of each, and one piece in a single free size */
const NO_FEEDING = ["Moonlight Tiered Maxi", "Breeze Stripe Maxi", "Temple Border Maxi", "Hand-Painted Maxi"];
const FREE_SIZE = ["Dusk Silk Co-ord"];
const EXTRA_COLORS = [["Ivory", "#f3ecdc"], ["Garnet", "#a31f3d"], ["Ink", "#2a2d45"], ["Rose", "#e59aa0"]];
/* fabric names that keep their capital letter mid-sentence */
const PLACE_NAMES = /^(Jaipur|Kanchi|Kanchipuram|Chanderi|Banarasi|Kota|Ajrakh|Kalamkari)\b/;
const FEATURES = {
  "maxi-dresses": ["Side pockets", "Fully lined bodice", "Adjustable back knot"],
  "salwar-sets": ["Kurta with side pockets", "Elasticated pants with drawstring", "Matching dupatta with tassels"],
  "kurtis": ["Side slits", "Relaxed hip-length fit", "Coconut-shell buttons"],
  "co-ords": ["Top & pants", "Elasticated waist", "Deep pockets"],
};

export async function seed() {
  if ((await query("select 1 from categories limit 1")).length) return false;
  await tx(async q => {
    for (const [i, c] of CATEGORIES.entries()) await q("insert into categories (id, name, singular, note, nav_label, drawing, position) values ($1,$2,$3,$4,$5,$6,$7)", [...c, i]);
    for (const [i, o] of OCCASIONS.entries()) await q("insert into occasions (id, name, line, nav_label, position) values ($1,$2,$3,$4,$5)", [...o.slice(0, 4), i]);
    for (const c of COUPONS) await q("insert into coupons (code, type, value, min_subtotal, label, first_order, is_public) values ($1,$2,$3,$4,$5,$6,$7)", c);
  });
  for (const [i, r] of RAW.entries()) {
    const [name, category, edit, hue, fabric, price, mrp, pattern, color, tags] = r;
    const free = FREE_SIZE.includes(name);
    const feeding = ["maxi-dresses", "salwar-sets", "kurtis"].includes(category) && !NO_FEEDING.includes(name);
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
      details: [`Fabric: ${fabric}`, free ? "Fit: Free size, with an adjustable waist" : "Fit: Relaxed, true to size", ...FEATURES[category], "Colours may vary slightly with lighting and screen settings"],
      care: /silk/i.test(fabric) ? "Dry clean only. Store in a cotton bag." : "Gentle hand wash in cold water. Dry in shade. Warm iron on reverse.",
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
