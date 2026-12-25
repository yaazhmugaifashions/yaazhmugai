/* Admin API. Every route here needs a signed-in admin. */

import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { config, live, paymentMode } from "../config.js";
import { query, tx } from "../db.js";
import { STATES, HUES, SIZES, LENGTHS, FEEDING_OPTIONS, PATTERNS, DRAWINGS } from "../constants.js";
import { HttpError, bad, check, conflict, notFound } from "../http.js";
import { requireAdmin } from "../auth.js";
import { getCategories, getOccasions, getProducts, getSettings, saveProduct, saveSettings, slugify } from "../catalogue.js";
import { removePhotos, savePhoto } from "../storage.js";
import * as orders from "../orders.js";
import * as pay from "../payments.js";
import { paymentRoutes } from "./payments.js";
import { describeAction } from "../activity.js";
import * as customers from "../customers.js";
import * as s from "../schemas.js";

export const admin = Router();
admin.use(requireAdmin);
/* Keep a note of every change made here, and by whom */
admin.use((req, res, next) => {
  if (!["GET", "HEAD"].includes(req.method)) {
    const path = req.path;
    res.on("finish", () => {
      if (res.statusCode < 400) query("insert into admin_log (email, action) values ($1, $2)", [req.user.email, describeAction(req.method, path, req.body)]).catch(e => console.error("Activity not saved:", e.message));
    });
  }
  next();
});

const num = v => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 0) throw notFound(); return n; };
const PAGE = 30;

admin.get("/options", async (req, res) => {
  const [settings, categories, occasions] = await Promise.all([getSettings(), getCategories(), getOccasions()]);
  res.json({
    me: { email: req.user.email, name: req.user.name }, settings, categories, occasions,
    states: STATES, hues: HUES, sizes: SIZES, lengths: LENGTHS, feeding: FEEDING_OPTIONS, patterns: PATTERNS, drawings: DRAWINGS,
    setup: { database: live.db, photos: live.storage, payment: paymentMode, webhook: !!config.razorpay.webhookSecret, email: live.mail },
  });
});

/* ---------------- Dashboard ---------------- */

const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
const DAY = "(o.created_at at time zone 'Asia/Kolkata')::date";
const SOLD = "o.status not in ('pending', 'cancelled', 'returned')";
const WORTH = "(o.payable - o.refund_owed)"; // what an order brings in, less pieces that were cancelled or returned
const KEPT = "(i.qty - i.cancelled - i.returned)"

/* What needs doing. The menu asks for this every minute, so it stays small. */
admin.get("/counts", async (req, res) => {
  const [orders, [waiting]] = await Promise.all([
    query("select status, count(*)::int as n from orders group by status"),
    query(`select (select count(*) from reviews where status = 'pending')::int as reviews,
             (select count(*) from orders where payment_status in ('refund_due', 'refunding'))::int as refunds,
             (select count(*) from payments p where p.problem <> '' and p.status = 'captured' and p.amount > coalesce((select sum(r.amount) from refunds r where r.payment_id = p.id and r.status <> 'failed'), 0))::int as odd,
             (select count(*) from returns where status = 'asked')::int as asked,
             (select count(distinct order_id) from returns where status in ('asked', 'approved'))::int as returns`),
  ]);
  res.json({ ...Object.fromEntries(orders.map(c => [c.status, c.n])), ...waiting });
});

admin.get("/dashboard", async (req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const { lowStockAt } = await getSettings();
  const span = (from, to) => `where ${DAY} > ${TODAY} - ${from}::int and ${DAY} <= ${TODAY} - ${to}::int`;
  const [[today], [now], [before], daily, best, recent, low] = await Promise.all([
    query(`select coalesce(sum(${WORTH}), 0)::int as sales, count(*)::int as orders from orders o where ${DAY} = ${TODAY} and ${SOLD}`),
    ...[[days, 0], [days * 2, days]].map(([from, to]) => query(
      `select coalesce(sum(${WORTH}), 0)::int as sales, count(*)::int as orders, count(distinct o.email)::int as customers, coalesce(round(avg(${WORTH})), 0)::int as average
       from orders o ${span(from, to)} and ${SOLD}`)),
    // one row a day, quiet days included
    query(`select d::date::text as day, coalesce(sum(${WORTH}), 0)::int as sales, count(o.id)::int as orders
           from generate_series(${TODAY} - ${days - 1}::int, ${TODAY}, interval '1 day') d
           left join orders o on ${DAY} = d::date and ${SOLD} group by d order by d`),
    query(`select i.product_id as id, max(i.name) as name, sum(${KEPT})::int as pieces, sum(${KEPT} * (i.price - i.discount::numeric / i.qty))::int as sales
           from order_items i join orders o on o.id = i.order_id ${span(days, 0)} and ${SOLD} and i.product_id is not null and ${KEPT} > 0
           group by i.product_id order by pieces desc, sales desc limit 5`),
    listOrders({ limit: 6 }),
    query(`select p.id, p.name, count(*) filter (where v.stock = 0)::int as out, count(*) filter (where v.stock between 1 and $1)::int as low, sum(v.stock)::int as units
           from products p join product_variants v on v.product_id = p.id and v.active where p.status = 'active'
           group by p.id having count(*) filter (where v.stock <= $1) > 0 order by count(*) filter (where v.stock = 0) desc, sum(v.stock) limit 5`, [lowStockAt]),
  ]);
  res.json({ days, today, now, before, daily, best, recent, low });
});

/* The search box: orders, products and customers at once */
admin.get("/search", async (req, res) => {
  const term = termOf(req.query.q);
  if (term.length < 2) return res.json({ orders: [], products: [], customers: [] });
  const [found, products, people] = await Promise.all([
    listOrders({ term, limit: 5 }),
    query("select id, name, price, status from products where position(lower($1) in lower(concat_ws(' ', name, id, fabric))) > 0 order by status, position limit 5", [term]),
    customers.listCustomers({ term, limit: 5 }),
  ]);
  res.json({ orders: found, products, customers: people });
});

/* A spreadsheet file. Text that looks like a formula is kept as text. */
function sendCsv(res, name, head, rows) {
  const cell = v => {
    const t = v === null || v === undefined ? "" : String(v);
    const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(t) ? "'" + t : t;
    return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  res.attachment(`${name}-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}.csv`);
  res.send("\ufeff" + [head, ...rows].map(row => row.map(cell).join(",")).join("\r\n"));
}
const csvDate = d => d ? new Date(d).toLocaleString("en-CA", { timeZone: "Asia/Kolkata", hour12: false }).replace(",", "") : "";

// pageOf and termOf are defined further down
admin.use("/payments", paymentRoutes({ sendCsv, csvDate, pageOf: req => pageOf(req), termOf: v => termOf(v) }));

admin.get("/activity", async (req, res) => {
  const page = pageOf(req), size = 50;
  const list = await query("select id::int, email, action, created_at as date, count(*) over ()::int as found from admin_log order by id desc limit $1 offset $2", [size, page * size]);
  res.json({ list, found: list[0]?.found || 0, page, pageSize: size });
});

/* ---------------- Products and photos ---------------- */

admin.get("/products", async (req, res) => {
  const [list, { lowStockAt }] = await Promise.all([getProducts({ admin: true }), getSettings()]);
  res.json(list.map(({ variants, description, details, care, ...p }) => ({
    ...p, units: variants.reduce((n, v) => n + v.stock, 0), variantCount: variants.length,
    outCount: variants.filter(v => !v.stock).length, lowCount: variants.filter(v => v.stock > 0 && v.stock <= lowStockAt).length,
  })));
});
/* Every product as a spreadsheet, to check prices and stock at a glance */
admin.get("/products.csv", async (req, res) => {
  const [list, categories, occasions] = await Promise.all([getProducts({ admin: true }), getCategories(), getOccasions()]);
  const nameOf = (all, id) => (all.find(x => x.id === id) || {}).name || "";
  const STATUS = { active: "On sale", draft: "Draft", archived: "Archived" };
  sendCsv(res, "products",
    ["Code", "Name", "Category", "Occasion", "Colour family", "Fabric", "Price", "MRP", "Status", "Colours", "Sizes", "Lengths", "Feeding zips", "In stock", "Sold out options", "Photos", "New arrival", "Bestseller", "Combo offer", "Web address", "Added"],
    list.map(p => [p.id, p.name, nameOf(categories, p.category), nameOf(occasions, p.edit), p.hue, p.fabric, p.price, p.mrp ?? "", STATUS[p.status] || p.status,
      p.colors.map(c => c.name).join("; "), p.sizes.join("; "), (p.lengths || []).join("; "), p.feeding ? "Yes" : "No",
      p.variants.reduce((n, v) => n + v.stock, 0), p.variants.filter(v => !v.stock).length, p.images.length,
      p.tags.includes("new") ? "Yes" : "No", p.tags.includes("bestseller") ? "Yes" : "No", p.tags.includes("combo") ? "Yes" : "No", `${config.siteUrl}/#/product/${p.slug}`, csvDate(p.added)]));
});

/* One change to many products, in one go: either all of them change or none */
admin.post("/products/bulk", async (req, res) => {
  const d = check(s.bulkProducts, req.body);
  const ids = [...new Set(d.ids)];
  if (d.action === "delete") {
    const photos = await query("select path from product_images where product_id = any($1)", [ids]);
    const gone = await query("delete from products where id = any($1) returning id", [ids]);
    await removePhotos(photos.map(p => p.path));
    return res.json({ changed: gone.length });
  }
  if (d.action === "category" && !(await getCategories()).some(c => c.id === d.value)) throw notFound("Category");
  if (d.action === "occasion" && d.value && !(await getOccasions()).some(c => c.id === d.value)) throw notFound("Occasion");
  const SET = {
    status: "status = $2", category: "category_id = $2", occasion: "occasion_id = $2", hue: "hue = $2",
    tag: "tags = case when $2 = any(tags) then tags else tags || $2::text end", untag: "tags = array_remove(tags, $2::text)",
  };
  let changed;
  if (d.action === "price") {
    // whole rupees, never below ₹1. An MRP that is no longer above the price is dropped, so no offer is shown.
    const next = { set: "$2::numeric", up: "round(price * (1 + $2::numeric / 100))", down: "round(price * (1 - $2::numeric / 100))" }[d.how];
    changed = await query(`update products p set price = n.price, mrp = case when p.mrp > n.price then p.mrp end, updated_at = now()
                           from (select id, greatest(1, ${next})::int as price from products where id = any($1)) n where p.id = n.id returning p.id`, [ids, d.by]);
  } else {
    changed = await query(`update products set ${SET[d.action]}, updated_at = now() where id = any($1) returning id`, [ids, d.value || null]);
  }
  res.json({ changed: changed.length });
});

const oneProduct = async id => { const [p] = await getProducts({ admin: true, id }); if (!p) throw notFound("Product"); return p; };
admin.get("/products/:id", async (req, res) => res.json(await oneProduct(req.params.id)));
admin.post("/products", async (req, res) => res.status(201).json(await oneProduct(await saveProduct(null, check(s.product, req.body)))));
admin.put("/products/:id", async (req, res) => res.json(await oneProduct(await saveProduct(req.params.id, check(s.product, req.body)))));
admin.delete("/products/:id", async (req, res) => {
  const photos = await query("select path from product_images where product_id = $1", [req.params.id]);
  const [gone] = await query("delete from products where id = $1 returning id", [req.params.id]);
  if (!gone) throw notFound("Product");
  await removePhotos(photos.map(p => p.path));
  res.json({ ok: true });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 12 } });
admin.post("/products/:id/images", upload.array("photos", 12), async (req, res) => {
  if (!req.files?.length) throw bad("Choose at least one photo");
  const p = await oneProduct(req.params.id);
  const colorId = req.body.colorId ? num(req.body.colorId) : null;
  if (colorId && !p.colors.some(c => c.id === colorId)) throw notFound("Colour");
  const saved = [];
  try {
    for (const f of req.files) saved.push(await savePhoto(f.buffer, p.id));
    await tx(async q => {
      const [{ n }] = await q("select coalesce(max(position), -1)::int + 1 as n from product_images where product_id = $1", [p.id]);
      for (const [i, path] of saved.entries()) await q("insert into product_images (product_id, color_id, path, position) values ($1,$2,$3,$4)", [p.id, colorId, path, n + i]);
    });
  } catch (e) { await removePhotos(saved); throw e; }
  res.status(201).json((await oneProduct(p.id)).images);
});
/* The order of the list is the order on the site */
admin.put("/products/:id/images", async (req, res) => {
  const list = check(s.images, req.body);
  await tx(async q => {
    for (const [i, im] of list.entries()) {
      await q(`update product_images set position = $1, alt = $2, color_id = (select id from product_colors where id = $3 and product_id = $4)
               where id = $5 and product_id = $4`, [i, im.alt, im.colorId, req.params.id, im.id]);
    }
  });
  res.json((await oneProduct(req.params.id)).images);
});
admin.delete("/products/:id/images/:image", async (req, res) => {
  const [gone] = await query("delete from product_images where id = $1 and product_id = $2 returning path", [num(req.params.image), req.params.id]);
  if (!gone) throw notFound("Photo");
  await removePhotos([gone.path]);
  res.json((await oneProduct(req.params.id)).images);
});

/* ---------------- Stock ---------------- */

/* Each change says what the count was on screen. If an order has changed it since,
   nothing is overwritten and the admin is shown the new counts. */
admin.put("/products/:id/stock", async (req, res) => {
  const d = check(s.stock, req.body);
  await tx(async q => {
    const rows = await q("select id, stock from product_variants where product_id = $1 order by id for update", [req.params.id]);
    const now = new Map(rows.map(v => [Number(v.id), v.stock]));
    for (const c of d.changes) {
      if (!now.has(c.id)) throw notFound("That option");
      if (now.get(c.id) !== c.from) throw conflict("Stock changed while you were editing, probably because of a new order. Nothing was saved. The latest counts are now loaded, so please enter your changes again.", { code: "stale" });
      if (c.to === c.from) continue;
      await q("update product_variants set stock = $1 where id = $2", [c.to, c.id]);
      await q("insert into stock_movements (variant_id, change, reason, user_id) values ($1,$2,$3,$4)", [c.id, c.to - c.from, d.reason, req.user.id]);
    }
  });
  res.json(await oneProduct(req.params.id));
});
admin.get("/products/:id/movements", async (req, res) => res.json(await query(
  `select m.id::int, m.change, m.reason, m.created_at as date, o.number as "order", c.name as color, v.size, v.length, v.feeding
   from stock_movements m join product_variants v on v.id = m.variant_id join product_colors c on c.id = v.color_id left join orders o on o.id = m.order_id
   where v.product_id = $1 order by m.id desc limit 50`, [req.params.id])));

/* ---------------- Orders ---------------- */

function listOrders({ status = "", term = "", email = "", limit, offset = 0 }) {
  return query(
    `select o.number, o.status, o.payment_method, o.payment_status, o.total, o.email, o.phone, o.address->>'name' as name, o.address->>'city' as city, o.created_at, o.payable - o.refund_owed as worth,
            exists (select 1 from returns r where r.order_id = o.id and r.status in ('asked', 'approved')) as returning,
            (select sum(qty) from order_items i where i.order_id = o.id)::int as pieces,
            (select string_agg(concat_ws(' ', nullif(s.courier, ''), nullif(s.tracking_number, '')), '; ' order by s.no) from shipments s where s.order_id = o.id) as tracking,
            (select json_agg(json_build_object('id', i.product_id, 'colorId', i.color_id, 'name', i.name) order by i.id) from order_items i where i.order_id = o.id) as items,
            count(*) over ()::int as found
     from orders o
     where ($1 = '' or o.status = $1 or ($1 = 'refunds' and o.payment_status in ('refund_due', 'refunding')) or ($1 = 'returns' and exists (select 1 from returns r where r.order_id = o.id and r.status in ('asked', 'approved'))))
       and ($2 = '' or position(lower($2) in lower(concat_ws(' ', o.number, o.email, o.phone, o.address->>'name', o.address->>'phone', (select string_agg(s.tracking_number, ' ') from shipments s where s.order_id = o.id)))) > 0)
       and ($3 = '' or o.email = $3)
     order by o.id desc limit $4 offset $5`, [status, term, email, limit, offset]);
}
// "+91 98765 43210" finds 9876543210
const termOf = v => { const t = String(v || "").trim().slice(0, 100); return /^[+\d][\d\s-]{9,}$/.test(t) ? t.replace(/\D/g, "").slice(-10) : t; };
const orderFilter = q => ({ status: String(q.status || ""), term: termOf(q.q) });
const pageOf = req => Math.min(10000, Math.max(0, Math.trunc(Number(req.query.page)) || 0));
admin.get("/orders", async (req, res) => {
  const page = pageOf(req);
  const list = await listOrders({ ...orderFilter(req.query), limit: PAGE, offset: page * PAGE });
  res.json({ list, found: list[0]?.found || 0, page, pageSize: PAGE });
});
admin.get("/orders.csv", async (req, res) => {
  const list = await listOrders({ ...orderFilter(req.query), limit: 10000 });
  sendCsv(res, "orders", ["Order", "Placed", "Status", "Payment", "Payment status", "Customer", "Email", "Mobile", "City", "Pieces", "Items", "Parcels", "Total", "After cancellations and refunds"],
    list.map(o => [o.number, csvDate(o.created_at), o.status, o.payment_method, o.payment_status, o.name, o.email, o.phone, o.city, o.pieces, o.items.map(i => i.name).join("; "), o.tracking, o.total, o.worth]));
});
async function fullOrder(number) {
  const { access_token, client_key, id, money_back, ...o } = orders.adminView(await orders.getOrder(number));
  const [events, customer, paid, refunds] = await Promise.all([
    query("select text, created_at as date from order_events where order_id = $1 order by id desc", [id]),
    customers.getCustomer(o.email),
    query(`select p.id::int, p.gateway_id as ref, p.status, p.amount, p.method, p.fee, p.error, p.problem, p.created_at as date,
             (p.amount - coalesce((select sum(r.amount) from refunds r where r.status <> 'failed' and (r.payment_id = p.id or (r.payment_id is null and r.order_id = p.order_id and p.gateway_id = $2))), 0))::int as left
           from payments p where p.order_id = $1 order by p.id desc`, [id, o.gateway_payment]),
    query("select id::int, gateway_id as ref, status, amount, note, error, made_by as by, created_at as date, payment_id is null as manual from refunds where order_id = $1 order by id desc", [id]),
  ]);
  const payments = paid.map(p => ({ ...p, amount: p.amount / 100, fee: p.fee / 100, left: p.left / 100 }));
  const own = payments.find(p => p.ref === o.gateway_payment);
  return {
    ...o, events, customer, payments, refunds: refunds.map(r => ({ ...r, amount: r.amount / 100 })),
    toRefund: own ? own.left : o.refundLeft,
    canRefundOnline: live.razorpay && !!own?.ref.startsWith("pay_") && own.status === "captured" && own.left > 0 && o.payment_status !== "refunding",
    canCheckPayment: live.razorpay && !!o.gateway_order,
  };
}
admin.get("/orders/:number", async (req, res) => res.json(await fullOrder(req.params.number)));
admin.post("/orders/:number/status", async (req, res) => {
  await orders.setStage(req.params.number, check(s.status, req.body).status);
  res.json(await fullOrder(req.params.number));
});
/* All the pieces that haven't been sent, or only some of them */
admin.post("/orders/:number/cancel", async (req, res) => {
  const { items, putBack, reason } = check(s.adminCancel, req.body);
  await pay.cancelSafely(req.params.number, { items, putBack, reason, from: orders.STORE_CANCELS, by: "store" });
  res.json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/parcels", async (req, res) => {
  await orders.sendParcel(req.params.number, check(s.parcel, req.body));
  res.status(201).json(await fullOrder(req.params.number));
});
admin.put("/orders/:number/parcels/:id", async (req, res) => {
  await orders.editParcel(req.params.number, num(req.params.id), check(s.tracking, req.body));
  res.json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/parcels/:id/status", async (req, res) => {
  await orders.setParcel(req.params.number, num(req.params.id), check(s.parcelStatus, req.body).status);
  res.json(await fullOrder(req.params.number));
});
/* A return for someone who called or wrote */
admin.post("/orders/:number/returns", async (req, res) => {
  await orders.askReturn(req.params.number, check(s.adminReturn, req.body), { byStore: true });
  res.status(201).json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/returns/:id/answer", async (req, res) => {
  await orders.answerReturn(req.params.number, num(req.params.id), check(s.returnAnswer, req.body));
  res.json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/returns/:id/receive", async (req, res) => {
  await orders.receiveReturn(req.params.number, num(req.params.id), check(s.returnReceived, req.body));
  res.json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/refund", async (req, res) => {
  await pay.sendRefund({ number: req.params.number }, { ...check(s.refund, req.body), by: req.user.email });
  res.json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/refunded", async (req, res) => {
  await pay.recordManualRefund(req.params.number, { ...check(s.manualRefund, req.body), by: req.user.email });
  res.json(await fullOrder(req.params.number));
});
admin.post("/orders/:number/check", async (req, res) => {
  await pay.checkOrder(req.params.number).catch(e => { throw e.status ? e : new HttpError(502, `Razorpay couldn't be checked: ${e.message}`); });
  res.json(await fullOrder(req.params.number));
});
admin.put("/orders/:number/address", async (req, res) => {
  await orders.changeAddress(req.params.number, check(s.address, req.body));
  res.json(await fullOrder(req.params.number));
});
admin.put("/orders/:number/note", async (req, res) => {
  const { note } = check(z.object({ note: z.string().max(2000) }), req.body);
  await query("update orders set admin_note = $1 where number = $2", [note, req.params.number]);
  res.json({ ok: true });
});

/* ---------------- Customers and reviews ---------------- */

admin.get("/customers", async (req, res) => {
  const page = pageOf(req), { kind = "", sort } = req.query;
  const [list, [totals]] = await Promise.all([
    customers.listCustomers({ term: orderFilter(req.query).term, kind: String(kind), sort, limit: PAGE, offset: page * PAGE }),
    query(`select (select count(*) from (select email from orders union select email from users where role = 'customer') e)::int as everyone,
             (select count(*) from users where role = 'customer')::int as accounts, (select count(*) from subscribers)::int as subscribers,
             (select count(*) from (select email from orders o where ${SOLD} group by email having count(*) > 1) r)::int as "returning"`),
  ]);
  res.json({ list, totals, found: list[0]?.found || 0, page, pageSize: PAGE });
});
admin.get("/customers.csv", async (req, res) => {
  const list = await customers.listCustomers({ limit: 10000 });
  sendCsv(res, "customers", ["Email", "Name", "Mobiles", "City", "Account", "Orders", "Spent", "Last order"],
    list.map(c => [c.email, c.name, c.phones.join("; "), c.city, c.user_id ? "Yes" : "Guest", c.orders, c.spent, csvDate(c.last)]));
});
admin.get("/subscribers.csv", async (req, res) => {
  const list = await query("select email, created_at from subscribers order by created_at desc");
  sendCsv(res, "email-list", ["Email", "Joined"], list.map(x => [x.email, csvDate(x.created_at)]));
});
const oneCustomer = async email => {
  const c = await customers.getCustomer(email);
  if (!c) throw notFound("Customer");
  const [list, addresses] = await Promise.all([
    listOrders({ email, limit: 100 }),
    query(`select id::int, label, name, phone, line1, line2, city, state, pin, is_default as "isDefault" from addresses where user_id = $1 order by is_default desc, id`, [c.user_id]),
  ]);
  return { ...c, list, addresses, cancelled: list.filter(o => o.status === "cancelled").length, returned: list.filter(o => o.status === "returned").length };
};
admin.get("/customers/:email", async (req, res) => res.json(await oneCustomer(req.params.email)));
/* Frees a number, so the person it really belongs to can use it with their own email */
admin.delete("/customers/:email/phones/:phone", async (req, res) => {
  await customers.removePhone(req.params.email, req.params.phone);
  res.json(await oneCustomer(req.params.email));
});

admin.get("/reviews", async (req, res) => res.json(await query(
  `select r.id::int, r.rating, r.title, r.body, r.status, r.created_at as date, u.name, u.email, p.name as product, p.id as "productId"
   from reviews r join users u on u.id = r.user_id join products p on p.id = r.product_id order by (r.status = 'pending') desc, r.id desc limit 300`)));
admin.put("/reviews/:id", async (req, res) => {
  const { status } = check(z.object({ status: z.enum(["published", "hidden"]) }), req.body);
  await query("update reviews set status = $1 where id = $2", [status, num(req.params.id)]);
  res.json({ ok: true });
});

/* ---------------- Testimonials ---------------- */

const quoteValues = d => [d.name, d.place, d.quote, d.productId || null, d.active, d.position];
admin.get("/testimonials", async (req, res) => res.json(await query(
  `select id::int, name, place, quote, product_id as "productId", active, position from testimonials order by position, id desc`)));
admin.post("/testimonials", async (req, res) => {
  await query("insert into testimonials (name, place, quote, product_id, active, position) values ($1,$2,$3,$4,$5,$6)", quoteValues(check(s.testimonial, req.body)));
  res.status(201).json({ ok: true });
});
admin.put("/testimonials/:id", async (req, res) => {
  const [r] = await query("update testimonials set name=$1, place=$2, quote=$3, product_id=$4, active=$5, position=$6 where id=$7 returning id", [...quoteValues(check(s.testimonial, req.body)), num(req.params.id)]);
  if (!r) throw notFound("Testimonial");
  res.json({ ok: true });
});
admin.delete("/testimonials/:id", async (req, res) => {
  await query("delete from testimonials where id = $1", [num(req.params.id)]);
  res.json({ ok: true });
});

/* ---------------- Coupons ---------------- */

// a code works until the end of its last day, Indian time
const ENDS = "(($10::text::date + 1)::timestamp at time zone 'Asia/Kolkata')";
const couponValues = d => [d.code, d.type, d.value, d.min, d.label, d.firstOrder, d.isPublic, d.active, d.maxUses || null, d.endsAt || null];
admin.get("/coupons", async (req, res) => res.json(await query(
  `select code, type, value, min_subtotal as min, label, first_order as "firstOrder", is_public as "isPublic", active, max_uses as "maxUses", used_count as used,
     coalesce(((ends_at at time zone 'Asia/Kolkata')::date - 1)::text, '') as "endsAt"
   from coupons order by active desc, created_at desc, code`)));
admin.post("/coupons", async (req, res) => {
  await query(`insert into coupons (code, type, value, min_subtotal, label, first_order, is_public, active, max_uses, ends_at)
               values ($1,$2,$3,$4,$5,$6,$7,$8,$9,${ENDS})`, couponValues(check(s.coupon, req.body)));
  res.status(201).json({ ok: true });
});
admin.put("/coupons/:code", async (req, res) => {
  const [r] = await query(`update coupons set code=$1, type=$2, value=$3, min_subtotal=$4, label=$5, first_order=$6, is_public=$7, active=$8, max_uses=$9, ends_at=${ENDS}
                           where code=$11 returning code`, [...couponValues(check(s.coupon, req.body)), req.params.code]);
  if (!r) throw notFound("Coupon");
  res.json({ ok: true });
});
admin.delete("/coupons/:code", async (req, res) => {
  await query("delete from coupons where code = $1", [req.params.code]);
  res.json({ ok: true });
});

/* ---------------- Categories, occasions, settings ---------------- */

const newId = name => { const id = slugify(name); if (!id) throw bad("The name needs at least one letter or number"); return id; };
admin.post("/categories", async (req, res) => {
  const d = check(s.category, req.body);
  await query("insert into categories (id, name, singular, note, nav_label, drawing, position) values ($1,$2,$3,$4,$5,$6,$7)", [newId(d.name), d.name, d.singular, d.note, d.navLabel, d.drawing, d.position]);
  res.status(201).json({ ok: true });
});
admin.put("/categories/:id", async (req, res) => {
  const d = check(s.category, req.body);
  await query("update categories set name=$1, singular=$2, note=$3, nav_label=$4, drawing=$5, position=$6 where id=$7", [d.name, d.singular, d.note, d.navLabel, d.drawing, d.position, req.params.id]);
  res.json({ ok: true });
});
admin.post("/occasions", async (req, res) => {
  const d = check(s.occasion, req.body);
  await query("insert into occasions (id, name, line, nav_label, look_one, look_two, position) values ($1,$2,$3,$4,$5,$6,$7)", [newId(d.name), d.name, d.line, d.navLabel, d.lookOne || null, d.lookTwo || null, d.position]);
  res.status(201).json({ ok: true });
});
admin.put("/occasions/:id", async (req, res) => {
  const d = check(s.occasion, req.body);
  await query("update occasions set name=$1, line=$2, nav_label=$3, look_one=$4, look_two=$5, position=$6 where id=$7", [d.name, d.line, d.navLabel, d.lookOne || null, d.lookTwo || null, d.position, req.params.id]);
  res.json({ ok: true });
});
for (const [table, column] of [["categories", "category_id"], ["occasions", "occasion_id"]]) {
  admin.delete(`/${table}/:id`, async (req, res) => {
    const [{ n }] = await query(`select count(*)::int as n from products where ${column} = $1`, [req.params.id]);
    if (n) throw conflict(`${n} product${n > 1 ? "s" : ""} still use this. Move them first.`);
    await query(`delete from ${table} where id = $1`, [req.params.id]);
    res.json({ ok: true });
  });
}
admin.put("/settings", async (req, res) => res.json(await saveSettings(check(s.settings, req.body))));
