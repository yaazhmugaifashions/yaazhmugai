/* The invoice a customer can download, drawn as a PDF when they ask for it.
   Nothing is stored: the order keeps its own prices, so the same order always gives the same bill. */

import fs from "node:fs";
import { createRequire } from "node:module";
import PDFDocument from "pdfkit";

/* ---------------- Fonts ---------------- */

/* The shop's own fonts. Each weight is a list: a letter missing from the first file is taken
   from the next. The Tamil one also has the ₹ sign, which the other two don't. */
const { resolve } = createRequire(import.meta.url);
const file = (family, part, weight) => fs.readFileSync(resolve(`@fontsource/${family}/files/${family}-${part}-${weight}-normal.woff`));
const tamil = weight => file("noto-sans-tamil", "tamil", weight);
const FONTS = {
  text: [file("instrument-sans", "latin", 400), file("instrument-sans", "latin-ext", 400), tamil(400)],
  bold: [file("instrument-sans", "latin", 600), file("instrument-sans", "latin-ext", 600), tamil(600)],
  display: [file("tenor-sans", "latin", 400), file("tenor-sans", "latin-ext", 400), tamil(400)],
};

const C = { paper: "#f8f2e7", line: "#e4d8c3", ink: "#1f1a1c", soft: "#6f6468", maroon: "#5b1a25", sun: "#f3cf8b", cream: "#f1e0d6" };
const HANGER = "M3 23 Q10 12 20 10.5 Q30 12 37 23 Z M20 10.5 V8 Q20 6 22 5 Q25 3 22 1.5 Q18.5 .8 18 4"; // the logo, as in frontend/js/components.jsx

const PAGE = { w: 595.28, h: 841.89, edge: 32, x: 48, right: 547.28, bottom: 762 }; // A4, in points
const inr = n => (n < 0 ? "−" : "") + "₹" + Math.abs(n).toLocaleString("en-IN");
const day = d => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/* ---------------- Who can have one ---------------- */

/* Not before the order is confirmed, and not when nothing was sold in the end */
export const canInvoice = o => ["confirmed", "packed", "part_shipped", "shipped", "delivered"].includes(o.status) || (o.status === "returned" && o.payment_status !== "unpaid");
/* Counted up, as bills have to be. Order numbers are random, so that nobody can guess one. */
export const invoiceNumber = o => "INV-" + (10000 + Number(o.id));
export const invoiceFile = o => `Yaazhmugai-invoice-${o.number}.pdf`;

/* ---------------- Writing ---------------- */

/* Text that can mix fonts. y is the line the letters stand on. */
function writer(doc) {
  const covers = {};
  for (const [name, files] of Object.entries(FONTS)) {
    covers[name] = files.map((f, i) => { doc.registerFont(name + i, f); return doc.font(name + i)._font.font; });
  }
  const runs = (text, name) => {
    const out = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0), last = out.at(-1);
      let i = cp === 0x200c || cp === 0x200d ? last?.i ?? 0 : covers[name].findIndex(f => f.hasGlyphForCodePoint(cp)); // joiners stay with their word
      if (i < 0) i = 0;
      if (last?.i === i) last.text += ch; else out.push({ i, text: ch });
    }
    return out;
  };
  const width = (text, name, size) => runs(text, name).reduce((w, r) => w + doc.font(name + r.i).fontSize(size).widthOfString(r.text), 0);

  const wrap = (text, name, size, max) => {
    const lines = [];
    let line = "";
    for (let word of String(text).split(/\s+/).filter(Boolean)) {
      if (line && width(`${line} ${word}`, name, size) <= max) { line += " " + word; continue; }
      if (line) lines.push(line);
      while (width(word, name, size) > max) { // one very long word, such as an email
        let n = word.length - 1;
        while (n > 1 && width(word.slice(0, n), name, size) > max) n--;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    if (line) lines.push(line);
    return lines;
  };

  const write = (text, x, y, { font = "text", size = 9.5, color = C.ink, align = "left" } = {}) => {
    text = String(text);
    if (align === "right") x -= width(text, font, size);
    for (const r of runs(text, font)) {
      doc.font(font + r.i).fontSize(size).fillColor(color);
      const w = doc.widthOfString(r.text);
      doc.text(r.text, x, y, { lineBreak: false, baseline: "alphabetic" });
      x += w;
    }
  };
  /* Several lines, each wrapped to fit; returns where the next line would go */
  const block = (list, x, y, max, { lead = 14, ...style } = {}) => {
    for (const item of list.filter(Boolean)) {
      const { text, ...own } = typeof item === "string" ? { text: item } : item;
      const s = { font: "text", size: 9.5, ...style, ...own };
      for (const line of wrap(text, s.font, s.size, max)) { write(line, x, y, s); y += lead; }
    }
    return y;
  };
  return { wrap, write, block };
}

function hanger(doc, x, y, scale, color, opacity = 1) {
  doc.save().translate(x, y).scale(scale).path(HANGER).lineWidth(2.8).lineCap("round").lineJoin("round").strokeOpacity(opacity).stroke(color).restore();
}

/* ---------------- The page ---------------- */

const COL = { qty: 372, price: 456, amount: PAGE.right - 14 }; // right edges of the number columns

/* o: an order from getOrder; buyer: the name on the account, if there is one */
export function makeInvoice(o, settings, buyer) {
  const doc = new PDFDocument({
    size: "A4", margin: 0, bufferPages: true, lang: "en-IN",
    info: { Title: `Invoice ${invoiceNumber(o)}`, Author: settings.businessName || "YaazhMugai", Subject: `Order ${o.number}`, CreationDate: new Date(o.created_at) },
  });
  const done = new Promise((ok, fail) => {
    const parts = [];
    doc.on("data", p => parts.push(p)).on("end", () => ok(Buffer.concat(parts))).on("error", fail);
  });
  const t = writer(doc);
  const label = (text, x, y, more) => t.write(text, x, y, { size: 8.5, color: C.soft, ...more });

  const paid = o.payment_status !== "unpaid"; // also while a refund is on its way
  const refunding = ["refund_due", "refunding"].includes(o.payment_status);

  // the maroon card, with the logo large and faint behind the title
  const top = { x: PAGE.edge, y: PAGE.edge, w: PAGE.w - PAGE.edge * 2, h: 112 };
  doc.save().roundedRect(top.x, top.y, top.w, top.h, 20).clip();
  doc.rect(top.x, top.y, top.w, top.h).fill(C.maroon);
  hanger(doc, 318, 28, 7, C.sun, 0.1);
  doc.restore();
  hanger(doc, 56, 70, 1.05, C.sun);
  t.write("YaazhMugai", 107, 93, { font: "bold", size: 23, color: "#ffffff" });
  t.write("Invoice", PAGE.right - 10, 89, { font: "display", size: 30, color: C.sun, align: "right" });
  t.write(invoiceNumber(o), PAGE.right - 10, 108, { size: 10, color: C.cream, align: "right" });

  // the facts
  const facts = [
    ["Date", day(o.created_at)],
    ["Order number", o.number],
    ["Payment", o.payment_method === "cod" ? "Cash on delivery" : "Online"],
    ["Status", !paid ? "To pay on delivery" : o.payment_status === "refunded" ? "Refunded" : refunding ? "Refund in progress" : "Paid"],
  ];
  facts.forEach(([k, v], i) => { const x = PAGE.x + i * 128; label(k, x, 172); t.write(v, x, 187, { font: "bold", size: 10.5, color: i === 3 ? C.maroon : C.ink }); });
  doc.moveTo(PAGE.x, 206).lineTo(PAGE.right, 206).lineWidth(0.75).stroke(C.line);

  // who sold it, who bought it, where it goes
  const to = o.address;
  const people = [
    ["Sold by", [{ text: settings.businessName || "YaazhMugai", font: "bold" }, settings.address, settings.phone, settings.supportEmail, settings.gstin && `GSTIN ${settings.gstin}`]],
    ["Billed to", [{ text: buyer || to.name, font: "bold" }, o.phone, o.email]],
    ["Delivery address", [{ text: to.name, font: "bold" }, to.line1, to.line2, `${to.city} ${to.pin}`, to.state]],
  ];
  const ends = people.map(([k, lines], i) => { const x = PAGE.x + i * 170; label(k, x, 228); return t.block(lines, x, 244, 154); });
  let y = Math.max(...ends) + 10;

  // the pieces
  const head = () => {
    doc.roundedRect(PAGE.x, y, PAGE.right - PAGE.x, 28, 10).fill(C.paper);
    const s = { font: "bold", size: 9, color: C.maroon };
    t.write("Item", PAGE.x + 14, y + 17.5, s);
    for (const [text, x] of [["Qty", COL.qty], ["Price", COL.price], ["Amount", COL.amount]]) t.write(text, x, y + 17.5, { ...s, align: "right" });
    y += 28;
  };
  const room = need => {
    if (y + need <= PAGE.bottom) return false;
    doc.addPage();
    hanger(doc, PAGE.x, 40, 0.6, C.maroon);
    label(`Invoice ${invoiceNumber(o)}, continued`, PAGE.right, 52, { align: "right" });
    y = 72;
    return true;
  };
  head();
  o.items.forEach((it, i) => {
    const name = t.wrap(it.name, "bold", 10.5, 270);
    const zip = { side: "side zips", centre: "centre zip" }[it.feeding];
    const options = t.wrap([it.color, it.size, it.length && it.length + " length", zip, it.cancelled && `${it.cancelled} cancelled`, it.returned && `${it.returned} returned`].filter(Boolean).join(", "), "text", 9, 270);
    const h = 21 + name.length * 14 + options.length * 12;
    if (room(h)) head();
    else if (i) doc.moveTo(PAGE.x + 14, y).lineTo(PAGE.right - 14, y).lineWidth(0.75).stroke(C.line);
    const first = y + 21;
    name.forEach((l, n) => t.write(l, PAGE.x + 14, first + n * 14, { font: "bold", size: 10.5 }));
    options.forEach((l, n) => t.write(l, PAGE.x + 14, first + name.length * 14 + n * 12, { size: 9, color: C.soft }));
    t.write(it.qty, COL.qty, first, { size: 10.5, align: "right" });
    t.write(inr(it.price), COL.price, first, { size: 10.5, align: "right" });
    t.write(inr(it.price * it.qty), COL.amount, first, { font: "bold", size: 10.5, align: "right" });
    y += h;
  });

  // the sums. Pieces cancelled before the cash was taken are never paid for; online, they are refunded.
  const total = o.payment_method === "cod" ? o.payable : o.total;
  const sums = [
    ["Subtotal", inr(o.subtotal)],
    o.combo_discount > 0 && ["Combo offer", inr(-o.combo_discount)],
    o.discount > o.combo_discount && [o.coupon_code ? `Coupon ${o.coupon_code}` : "Discount", inr(o.combo_discount - o.discount)],
    ["Shipping", o.shipping ? inr(o.shipping) : "Free"],
    o.express_fee > 0 && ["Express delivery", inr(o.express_fee)],
    o.cod_fee > 0 && ["Cash on delivery fee", inr(o.cod_fee)],
    total < o.total && ["Cancelled pieces", inr(total - o.total)],
  ].filter(Boolean);
  const left = 318;
  if (!room(sums.length * 18 + 100 + (o.refunded > 0 ? 24 : 0))) doc.moveTo(PAGE.x, y).lineTo(PAGE.right, y).lineWidth(0.75).stroke(C.line);
  const start = y + 24;
  y = start;
  for (const [k, v] of sums) { t.write(k, left + 14, y, { color: C.soft, size: 10 }); t.write(v, COL.amount, y, { size: 10, align: "right" }); y += 18; }
  y -= 4;
  doc.roundedRect(left, y, PAGE.right - left, 42, 12).fill(C.maroon);
  t.write(paid ? "Total paid" : "Total to pay", left + 14, y + 26, { font: "bold", size: 11, color: "#ffffff" });
  t.write(inr(total), COL.amount, y + 27.5, { font: "bold", size: 16, color: C.sun, align: "right" });
  if (o.refunded > 0) {
    t.write("Refunded to you", left + 14, y + 62, { size: 10, color: C.soft });
    t.write(inr(o.refunded), COL.amount, y + 62, { font: "bold", size: 10, align: "right" });
  }
  // beside them, a thank you
  t.write("Thank you for your order", PAGE.x, start + 6, { font: "display", size: 16, color: C.maroon });
  t.block(["Prices include all taxes.", `Questions about this invoice? Write to ${settings.supportEmail} with your order number.`], PAGE.x, start + 26, 230, { color: C.soft });

  // the foot of every page
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    doc.moveTo(PAGE.x, 790).lineTo(PAGE.right, 790).lineWidth(0.75).stroke(C.line);
    label("This invoice was made by computer and needs no signature.", PAGE.x, 807);
    if (count > 1) label(`Page ${i + 1} of ${count}`, PAGE.right, 807, { align: "right" });
  }
  doc.end();
  return done;
}
