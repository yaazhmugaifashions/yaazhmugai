/* ------------------------------------------------------------------
   Helpers for importing many products: sorting photos into products,
   reading colours from photos, and reading Excel and CSV sheets.
   Nothing here touches the page, so it can be tested on its own.
------------------------------------------------------------------- */

const IMPORT_PHOTO_TYPES = /^image\/(jpeg|png|webp|avif)$/;
const squash = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
const oneOfMany = s => s.replace(/(es|s)$/, ""); // kurtis -> kurti, maxis -> maxi
const slugOf = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const titleCase = s => s.replace(/[\s_.-]+/g, " ").trim().replace(/\S+/g, w => w[0].toUpperCase() + w.slice(1));
/* Folder names are kept as written, unless they're all small letters or use dashes for spaces */
const tidyName = s => { const t = s.replace(/_+/g, " ").replace(/\s+/g, " ").trim(); return /[A-Z]/.test(t) && /\s/.test(t) ? t : titleCase(t); };

/* The same photo picked again later has the same name, size and date, wherever it was picked from */
const fileKeyOf = f => `${f.name}|${f.size}|${f.lastModified}`;

/* "Maxis", "maxi dresses", "Maxi Dress" and "maxi-dresses" all find the Maxi dresses category */
function categoryFinder(categories) {
  const list = categories.map(c => ({ id: c.id, keys: [c.id, c.name, c.singular, c.nav_label, c.navLabel].filter(Boolean).map(x => oneOfMany(squash(x))) }));
  return text => {
    const k = oneOfMany(squash(text));
    if (!k) return null;
    const hit = list.find(c => c.keys.includes(k)) || (k.length >= 4 && list.find(c => c.keys.some(x => x.startsWith(k) || (x.length >= 4 && k.startsWith(x)))));
    return hit ? hit.id : null;
  };
}

/* Phone and camera names (IMG_2041.jpg, WhatsApp Image ...) say nothing about the product */
const CAMERA = /^(img|dsc|dscn|dcim|pxl|photo|image|pic|screenshot|signal|mvimg)[\s_-]*\d|^whatsapp image|^\d{6,}/i;
const stemOf = name => name.replace(/\.[^.]+$/, "").trim();
/* rose-maxi-1.jpg, rose-maxi-2.jpg, rose maxi (3).jpg and rose-maxi-back.jpg all share "rose maxi".
   Only one photo number (a single digit, or one in brackets) and one view word come off the end,
   so style numbers stay: kurti-12-1.jpg and kurti-13-1.jpg are two products. */
const PHOTO_NUMBER = /(?:[\s_.-]*\(\d+\)|[\s_.-]+\d|(?<=[a-z])\d)$/i;
const VIEW_WORD = /[\s_.-]+(?:front|back|side|left|right|detail|details|close|closeup|close-up|full|zoom|main)$/i;
function groupKeyOf(name) {
  const stem = stemOf(name);
  if (CAMERA.test(stem)) return stem.toLowerCase();
  let s = stem, number = false, word = false;
  for (let i = 0; i < 2; i++) {
    if (!number && PHOTO_NUMBER.test(s)) { s = s.replace(PHOTO_NUMBER, ""); number = true; }
    else if (!word && VIEW_WORD.test(s)) { s = s.replace(VIEW_WORD, ""); word = true; }
  }
  return s.toLowerCase().replace(/[\s_.-]+/g, " ").trim() || stem.toLowerCase();
}
const nameFromFile = name => CAMERA.test(stemOf(name)) ? "" : titleCase(groupKeyOf(name));

/* Where a photo belongs. path is "Chosen folder/Category/Product/photo.jpg", or only the file name for loose photos.
   The first folder that names a category gives the category, and the folder inside it the product.
   With no category folder: a folder inside the chosen one is a product, and two levels deep it's
   a new category with products inside. Loose photos are grouped by name, or one product each. */
function placePhoto(path, findCategory, each) {
  const parts = path.split("/").filter(Boolean);
  const file = parts.pop();
  const dirs = parts.slice(1); // parts[0] is the folder that was chosen or dropped
  let category = null, newCategory = "", product = "", productAt = -1;
  const at = parts.findIndex(p => findCategory(p));
  if (at >= 0) {
    category = findCategory(parts[at]);
    if (parts.length > at + 1) { product = parts[at + 1]; productAt = at + 1; }
  } else if (dirs.length >= 2) { newCategory = tidyName(dirs[0]); product = dirs[1]; productAt = 2; }
  else if (dirs.length === 1) { product = dirs[0]; productAt = 1; }
  const where = parts.slice(1, productAt >= 0 ? productAt : parts.length).join("/").toLowerCase();
  if (product) return { key: "dir:" + parts.slice(1, productAt + 1).join("/").toLowerCase(), name: tidyName(product), category, newCategory };
  if (each) return { key: "one:" + where + "/" + file.toLowerCase(), name: nameFromFile(file), category, newCategory };
  return { key: "name:" + where + "/" + groupKeyOf(file), name: nameFromFile(file), category, newCategory };
}

/* ---------------- Colours ---------------- */

const COLOUR_NAMES = [
  ["Black", "#1c1c1e"], ["White", "#f6f5f1"], ["Off white", "#ece6d8"], ["Cream", "#e9dcbf"], ["Beige", "#d4bd96"], ["Grey", "#8b8b8b"], ["Charcoal", "#47474b"],
  ["Brown", "#6b4428"], ["Maroon", "#6a1b2a"], ["Wine", "#7b2f43"], ["Red", "#c32630"], ["Rose pink", "#d0657f"], ["Pink", "#f0a3b9"], ["Baby pink", "#f6cfd8"],
  ["Peach", "#f4b392"], ["Coral", "#ec6f59"], ["Orange", "#e17a27"], ["Rust", "#a8461f"], ["Mustard", "#cf9e1d"], ["Yellow", "#f1cf3a"], ["Gold", "#c4a04c"],
  ["Olive", "#6f7834"], ["Green", "#3a8a48"], ["Bottle green", "#124d33"], ["Mint", "#a6dbbf"], ["Teal", "#167479"], ["Turquoise", "#37b3ad"], ["Sky blue", "#88bde4"],
  ["Blue", "#2f5db0"], ["Navy", "#1e2a58"], ["Indigo", "#34397b"], ["Lavender", "#b6a6db"], ["Purple", "#6b3a8d"], ["Magenta", "#b0306d"],
];
/* More to choose from by name. Photos are only ever guessed as one of the plainer names above. The last words help the search. */
const MORE_COLOURS = [
  ["Ivory", "#f5eedc", "white cream"], ["Silver", "#bfc1c4", "grey gray"], ["Ash grey", "#a7a9a6", "gray"], ["Nude", "#dfb99c", "beige skin"], ["Camel", "#b98a55", "brown tan"], ["Khaki", "#a99a68", "brown green"],
  ["Coffee brown", "#4d3226", "chocolate"], ["Copper", "#b06a3f", "brown orange"], ["Brick red", "#9c3a2a", "rust"], ["Tomato red", "#d9432f", "orange"], ["Burgundy", "#5a1424", "maroon wine red"],
  ["Rani pink", "#cf1f6b", "magenta hot pink"], ["Onion pink", "#c98288", "dusty rose"], ["Dusty rose", "#c08a8a", "pink"], ["Mauve", "#a9788f", "purple pink"], ["Fuchsia", "#c9288f", "pink magenta"], ["Plum", "#5e2750", "purple wine"],
  ["Lilac", "#c9b2dc", "purple lavender"], ["Violet", "#6a4bb0", "purple"], ["Royal blue", "#2443a8", ""], ["Peacock blue", "#0f5d7a", "teal"], ["Powder blue", "#bcd6e6", "light sky"], ["Denim blue", "#4b6a8c", "jeans"], ["Aqua", "#7fd3d1", "blue turquoise"],
  ["Sea green", "#3f9b83", "teal"], ["Emerald green", "#0f7a4f", ""], ["Parrot green", "#54a82c", "lime"], ["Pista green", "#b9d39a", "pistachio light"], ["Mehendi green", "#6b6a23", "olive henna"], ["Sage green", "#9caf8c", "light"], ["Lime", "#b5cf3b", "green"],
  ["Lemon yellow", "#f3e36b", "light"], ["Turmeric yellow", "#e0a315", "mustard haldi"], ["Saffron", "#ee8a1d", "orange kesari"], ["Multicolour", "#b98fa0", "multi color mixed print"],
];
const ALL_COLOURS = [...COLOUR_NAMES, ...MORE_COLOURS];
const knownColour = name => ALL_COLOURS.find(c => squash(c[0]) === squash(name));
/* Names that start with the words come first, then names with them inside, then related colours */
function findColours(text) {
  const t = squash(text).replace("gray", "grey").replace("color", "colour");
  if (!t) return ALL_COLOURS;
  const rank = c => { const n = squash(c[0]); return n === t ? 0 : n.startsWith(t) ? 1 : n.includes(t) ? 2 : squash(c[2]).includes(t) ? 3 : 9; };
  return ALL_COLOURS.map(c => [rank(c), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hexOf = rgb => "#" + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/* how different two colours look, roughly as the eye sees it */
const colourGap = ([r1, g1, b1], [r2, g2, b2]) => { const m = (r1 + r2) / 2; return Math.sqrt((2 + m / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - m) / 256) * (b1 - b2) ** 2); };
const colourNameOf = hex => { const c = rgbOf(hex); let best = COLOUR_NAMES[0], gap = Infinity; for (const n of COLOUR_NAMES) { const g = colourGap(c, rgbOf(n[1])); if (g < gap) { gap = g; best = n; } } return best[0]; };
/* The shop's colour filter has eight families */
function hueOf(hex) {
  const [r, g, b] = rgbOf(hex).map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.2 || l > 0.9 || l < 0.12) return "neutral";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h >= 15 && h < 50 && l < 0.36) return "neutral"; // browns
  return h < 15 || h >= 300 ? "red" : h < 45 ? "orange" : h < 70 ? "yellow" : h < 160 ? "green" : h < 200 ? "teal" : h < 255 ? "blue" : "violet";
}
const accentFor = hex => { const [r, g, b] = rgbOf(hex); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#5b1a25" : "#f3cf8b"; };

/* A small picture for the list, and a guess at the garment's colour: the middle of the photo,
   leaving out whatever matches the background in the corners */
async function lookAtPhoto(file) {
  const bmp = await createImageBitmap(file, { resizeHeight: 200, resizeQuality: "medium" });
  const w = 120, h = 160, canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const k = Math.max(w / bmp.width, h / bmp.height), dw = bmp.width * k, dh = bmp.height * k;
  g.drawImage(bmp, (w - dw) / 2, (h - dh) * 0.2, dw, dh);
  bmp.close();
  const px = g.getImageData(0, 0, w, h).data, at = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const corners = [];
  for (const [x0, y0] of [[0, 0], [w - 6, 0], [0, h - 6], [w - 6, h - 6]]) for (let y = y0; y < y0 + 6; y++) for (let x = x0; x < x0 + 6; x++) corners.push(at(x, y));
  const bg = [0, 1, 2].map(i => corners.reduce((n, c) => n + c[i], 0) / corners.length);
  const middle = [];
  for (let y = Math.round(h * 0.28); y < h * 0.75; y += 2) for (let x = Math.round(w * 0.3); x < w * 0.7; x += 2) middle.push(at(x, y));
  const cloth = middle.filter(c => colourGap(c, bg) > 60), use = cloth.length > middle.length * 0.08 ? cloth : middle;
  const hex = hexOf([0, 1, 2].map(i => use.reduce((n, c) => n + c[i], 0) / use.length));
  const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.8));
  return { thumb: URL.createObjectURL(blob), hex };
}

/* Big photos are made smaller before they're sent, so a batch uploads quickly even on a phone.
   The server still makes its own copy, so nothing about the stored photo changes. */
async function shrinkPhoto(file) {
  if (file.size < 1.5e6 || !window.createImageBitmap) return file;
  try {
    const bmp = await createImageBitmap(file); // the browser turns it upright
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob && blob.size < file.size ? new File([blob], stemOf(file.name) + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

/* ---------------- Sizes ---------------- */

/* "xl", "XXL" and "2xl" find the shop's own size */
const sizeOf = (text, all) => { const u = String(text).toUpperCase().replace(/\s+/g, ""), v = u === "XXL" ? "2XL" : u === "XXXL" ? "3XL" : u; return all.find(x => x.toUpperCase().replace(/\s+/g, "") === v); };
const isFree = s => /free/i.test(s);
/* "S-XL", "S to 2XL", "S, M, L", "xxl" and "Free size" */
function readSizes(text, all) {
  const t = String(text || "").trim();
  if (!t) return null;
  const fix = s => sizeOf(s, all);
  if (/free/i.test(t)) return all.filter(x => /free/i.test(x));
  const range = t.match(/^(\w+)\s*(?:-|–|—|to)\s*(\w+)$/i);
  if (range) {
    const from = all.indexOf(fix(range[1])), to = all.indexOf(fix(range[2]));
    if (from >= 0 && to >= from) return all.slice(from, to + 1);
  }
  const list = t.split(/[,/;\s]+/).map(fix).filter(Boolean);
  return list.length ? all.filter(x => list.includes(x)) : null;
}
const readLengths = (text, all) => { const ns = String(text || "").match(/\d+/g); return ns ? all.filter(l => ns.includes(l.replace(/\D/g, ""))) : null; };
/* XS, S, M, L, XL reads as "XS to XL" */
function sizesText(list, all) {
  if (!list || !list.length) return "None";
  const at = list.map(s => all.indexOf(s));
  if (list.length > 2 && at.every((n, i) => i === 0 || n === at[i - 1] + 1)) return `${list[0]} to ${list[list.length - 1]}`;
  return list.join(", ");
}

/* ---------------- Stock for each size ----------------
   stock is one number for every size, and stocks holds the sizes with a number of their own,
   such as { S: 4, M: 6 }. A product uses its own numbers first, then the starting values. */
function stockFor(r, size, d) {
  const n = r.stocks?.[size] ?? r.stock ?? d.stocks?.[size] ?? d.stock;
  return Math.max(0, Math.trunc(Number(n)) || 0);
}
/* Every piece of a product. Each size's number goes in each of its lengths and zip choices. */
const piecesOf = (r, d) => (r.sizes ?? d.sizes).reduce((n, s) => n + stockFor(r, s, d), 0) * Math.max(1, (r.lengths ?? d.lengths).length) * ((r.feeding ?? d.feeding) ? 3 : 1);
/* A number typed under a size also puts that size on sale, and clearing it undoes that */
function withSize(r, size, value, d, all) {
  const own = { ...(r.stocks || {}) }, now = r.sizes ?? d.sizes;
  let sizes = r.sizes;
  if (value === "" || value === null) {
    delete own[size];
    if (r.sizes && !d.sizes.includes(size)) { const rest = r.sizes.filter(s => s !== size); sizes = rest.length ? rest : null; }
  } else {
    own[size] = value;
    if (!now.includes(size)) {
      // a product is either Free Size or in sizes
      sizes = isFree(size) ? [size] : all.filter(s => s === size || (now.includes(s) && !isFree(s)));
      for (const s of Object.keys(own)) if (!sizes.includes(s)) delete own[s];
    }
  }
  return { sizes, stocks: Object.keys(own).length ? own : null };
}
/* 5, "5 pcs" and "1,000" are counts. A blank, a dash or "no" means there is none: null. Anything else: NaN. */
function countOf(text) {
  const t = String(text ?? "").trim().toLowerCase();
  if (/^(-+|–|—|x|no|nil|na|n\/a)?$/.test(t)) return null;
  const m = t.replace(/,/g, "").match(/^(\d+)(?:\.0+)?\s*(?:pcs?|pieces?|nos?)?\.?$/);
  return m && Number(m[1]) <= 99999 ? Number(m[1]) : NaN;
}

/* ---------------- Sheets ---------------- */

/* A CSV file: quoted cells, commas and line breaks inside quotes. Excel in some countries uses ; */
function readCsv(text) {
  text = text.replace(/^\ufeff/, "");
  const first = text.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : first.includes("\t") && !first.includes(",") ? "\t" : ",";
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

/* An Excel file (.xlsx) is a zip of XML files. This reads the first sheet, using the browser's own unzipping. */
async function readXlsx(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 70000); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("That file isn't an Excel workbook. Save it as .xlsx or .csv and try again.");
  const files = new Map();
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true), size = view.getUint32(p + 20, true), nameLen = view.getUint16(p + 28, true);
    const skip = nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true), local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    files.set(name, { method, size, local });
    p += 46 + skip;
  }
  const open = async name => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.local + 30 + view.getUint16(f.local + 26, true) + view.getUint16(f.local + 28, true);
    const data = bytes.subarray(start, start + f.size);
    const raw = f.method === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    return new DOMParser().parseFromString(new TextDecoder().decode(raw), "application/xml");
  };
  const all = (doc, tag) => doc ? [...doc.getElementsByTagName(tag)] : [];
  const strings = all(await open("xl/sharedStrings.xml"), "si").map(si => all(si, "t").map(t => t.textContent).join(""));
  // the first sheet as Excel lists it
  let sheet = "xl/worksheets/sheet1.xml";
  const book = await open("xl/workbook.xml"), rels = await open("xl/_rels/workbook.xml.rels");
  const first = all(book, "sheet")[0];
  if (first && rels) {
    const id = first.getAttribute("r:id") || [...first.attributes].find(a => a.name.endsWith(":id"))?.value;
    const target = all(rels, "Relationship").find(r => r.getAttribute("Id") === id)?.getAttribute("Target");
    if (target) sheet = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
  }
  const doc = await open(sheet);
  if (!doc) throw new Error("That workbook has no sheet we can read.");
  const colOf = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const rows = all(doc, "row").map(row => {
    const out = [];
    for (const c of all(row, "c")) {
      const type = c.getAttribute("t"), v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      let value = type === "s" ? strings[Number(v)] ?? "" : type === "inlineStr" ? all(c, "t").map(t => t.textContent).join("") : v;
      if (!type && /^-?\d+\.\d{6,}$/.test(value)) value = String(Math.round(Number(value) * 100) / 100); // 1499.0000000002
      out[colOf(c.getAttribute("r") || "A")] = value;
    }
    return Array.from(out, v => (v ?? "").toString().trim());
  });
  return rows.filter(r => r.some(Boolean));
}

/* Which column is which. Headings can be in any order, and some other words work too. */
const SHEET_HEADINGS = {
  key: ["key", "photo folder", "photos", "photo", "photo name", "file", "image", "images"],
  name: ["name", "product", "product name", "title", "item", "item name"],
  category: ["category", "type", "collection"],
  price: ["price", "selling price", "sale price", "rate", "our price"],
  mrp: ["mrp", "m.r.p", "original price", "compare at price"],
  stock: ["stock", "pieces", "quantity", "qty", "each option", "stock each"],
  colour: ["colour", "color", "colour name", "color name"],
  hex: ["colour code", "color code", "hex"],
  fabric: ["fabric", "material"],
  sizes: ["sizes", "size"],
  lengths: ["lengths", "length"],
  occasion: ["occasion"],
  description: ["description", "about"],
  details: ["details", "features"],
  care: ["care", "wash care"],
};
/* Columns with the stock of one size: "Stock S", "S", "M (qty)", "Stock XXL", "Free Size".
   unknown lists stock columns for sizes the shop doesn't have, such as "Stock 5XL". */
function sizeColumns(head, all) {
  const at = {}, unknown = [];
  head.forEach((x, i) => {
    const rest = x.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(stock|qty|quantity|pieces|pcs|nos|size|sizes|in|of|for)\b/g, " ").replace(/\s+/g, "");
    const size = rest && (rest === "free" ? all.find(isFree) : sizeOf(rest, all));
    if (size) { if (at[size] === undefined) at[size] = i; }
    else if (/^(\d*x*[sl]|\d+|m)$/.test(rest)) unknown.push(x);
  });
  return { at, unknown };
}
/* What a line of the sheet says about sizes and stock, as changes to the product.
   Numbers under the sizes decide which sizes are sold; a "Sizes" column can add more. */
function readStock({ sizesText, stockText, perSize }, all) {
  const out = {}, own = {};
  let wrong = 0;
  for (const [size, text] of Object.entries(perSize)) { const n = countOf(text); if (Number.isNaN(n)) wrong++; else if (n !== null) own[size] = n; }
  const every = countOf(stockText), listed = readSizes(sizesText, all), filled = Object.keys(own);
  if (Number.isNaN(every)) wrong++;
  if (listed || filled.length) out.sizes = all.filter(s => filled.includes(s) || (listed || []).includes(s));
  if (every !== null && !Number.isNaN(every)) { out.stock = every; out.stocks = null; }
  if (filled.length) out.stocks = own;
  return { patch: out, wrong };
}
function sheetColumns(head) {
  const h = head.map(x => x.toLowerCase().replace(/\s+/g, " ").replace(/\s*\(.*\)$/, "").trim());
  return Object.fromEntries(Object.entries(SHEET_HEADINGS).map(([k, words]) => [k, h.findIndex(x => words.includes(x))]));
}
const moneyOf = v => { const t = String(v || "").replace(/[₹,\s]|rs\.?|inr/gi, ""); return t === "" || isNaN(Number(t)) ? null : String(Math.round(Number(t))); };
/* A spreadsheet file with a byte order mark, so Excel shows ₹ and Tamil letters properly */
function downloadCsv(name, head, rows) {
  const cell = v => { const t = v === null || v === undefined ? "" : String(v); return /[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + [head, ...rows].map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
