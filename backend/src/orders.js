/* Orders: pricing, placing, sending, cancelling and returning. Money is in payments.js.

   An order can go out in several parcels, and any piece of it can be cancelled or returned by
   itself. The rows say what happened to each piece (shipments, returns and the counts on
   order_items), and settle() works out the status of the order from them. */

import { query, tx } from "./db.js";
import { paymentMode } from "./config.js";
import { getSettings } from "./catalogue.js";
import { newToken, sameText } from "./auth.js";
import { bad, conflict, notFound } from "./http.js";
import { claimPhone, releasePhone } from "./customers.js";
import { canInvoice } from "./invoice.js";
import * as mail from "./mail.js";

const HOLD_MINUTES = 30; // how long stock is kept for an order that hasn't been paid
const MAX_UNPAID = 4; // orders one shopper may have waiting for payment, so nobody can hold all the stock
const MAX_COD = 5; // the same for cash on delivery orders that haven't been sent yet

/* ---------------- Coupons ---------------- */

export const publicCoupon = c => ({ code: c.code, type: c.type, value: c.value, min: c.min_subtotal, label: c.label, firstOrder: c.first_order });

/* Returns a usable coupon or throws with the reason. who: { email, userId }, either may be missing. */
export async function findCoupon(q, code, who, { lock = false } = {}) {
  const [c] = await q(`select * from coupons where code = $1 ${lock ? "for update" : ""}`, [code.trim().toUpperCase()]);
  if (!c || !c.active) throw bad("That code doesn't exist", { code: "coupon" });
  if (c.ends_at && new Date(c.ends_at) < new Date()) throw bad("That code has expired", { code: "coupon" });
  if (c.max_uses && c.used_count >= c.max_uses) throw bad("That code has been fully used", { code: "coupon" });
  if (c.first_order && (who.email || who.userId)) {
    const [before] = await q("select 1 from orders where status <> 'cancelled' and (email = $1 or user_id = $2) limit 1", [who.email || null, who.userId || null]);
    if (before) throw bad(`${c.code} is for first orders only`, { code: "coupon" });
  }
  return c;
}

/* The same check when a code is tried in the bag and when the order is placed */
export function checkMinimum(coupon, subtotal) {
  if (subtotal < coupon.min_subtotal) throw bad(`${coupon.code} needs an order of ₹${coupon.min_subtotal.toLocaleString("en-IN")} or more`, { code: "coupon" });
}

/* ---------------- Pricing (the storefront shows the same sums; this one counts) ---------------- */

const COMBO_SIZE = 3;
/* The combo offer. Every 3 pieces that are in it make a set, dearest first, which is the best way round
   for the shopper. lines: [{ price, qty, combo }]. Gives back, for each line, what comes off it and
   how much of it (in rupees) is in a set: a coupon doesn't count on those, so no piece gets two offers. */
export function comboOffer(lines, s) {
  const off = lines.map(() => 0), used = lines.map(() => 0);
  if (s.comboOn && s.comboValue > 0) {
    const pieces = lines.flatMap((l, at) => l.combo ? Array.from({ length: l.qty }, () => ({ at, price: l.price, qty: 1 })) : []).sort((a, b) => b.price - a.price || a.at - b.at);
    for (let i = 0; i + COMBO_SIZE <= pieces.length; i += COMBO_SIZE) {
      const set = pieces.slice(i, i + COMBO_SIZE), full = sum(set, p => p.price);
      const less = s.comboKind === "pct" ? Math.round(full * s.comboValue / 100) : s.comboKind === "flat" ? Math.min(full, s.comboValue) : Math.max(0, full - s.comboValue);
      if (!less) continue; // these three already cost no more than the offer
      shareDiscount(set, less, full).forEach((x, n) => { off[set[n].at] += x; used[set[n].at] += set[n].price; });
    }
  }
  return { off, used, discount: sum(off, x => x) };
}

/* rest: what the coupon counts on, which is everything outside a combo set */
export function priceOrder({ subtotal, combo = 0, rest = subtotal, coupon, speed, payment, settings: s }) {
  let couponOff = 0;
  if (coupon) {
    checkMinimum(coupon, subtotal);
    couponOff = Math.min(rest, coupon.type === "pct" ? Math.round(rest * coupon.value / 100) : coupon.value);
    if (!couponOff) throw bad(`${coupon.code} can't be added to pieces already in the combo offer`, { code: "coupon" });
  }
  const discount = combo + couponOff;
  const shipping = subtotal >= s.freeShippingAt ? 0 : s.shippingFee;
  const express = speed === "express" ? s.expressFee : 0;
  const cod = payment === "cod" ? s.codFee : 0;
  return { subtotal, discount, combo, couponOff, shipping, express, cod, total: subtotal - discount + shipping + express + cod };
}

/* A discount is shared between the lines by price, so every piece has a price of its own when it is
   cancelled or returned. Rupees left over by rounding go to the biggest remainders. */
export function shareDiscount(lines, discount, subtotal) {
  const shares = lines.map((l, at) => { const exact = subtotal ? discount * l.price * l.qty / subtotal : 0; return { at, base: Math.floor(exact), rest: exact % 1 }; });
  let spare = discount - shares.reduce((n, x) => n + x.base, 0);
  for (const x of [...shares].sort((a, b) => b.rest - a.rest || a.at - b.at)) if (spare-- > 0) x.base++;
  return shares.map(x => x.base);
}

/* ---------------- Reading ---------------- */

const linesOf = (table, where, more = "") => `(select coalesce(json_agg(json_build_object('line', x.order_item_id, 'qty', x.qty${more}) order by x.order_item_id), '[]') from ${table} x where x.${where})`;
const ORDER_SQL = `
  select o.*,
    (select coalesce(json_agg(json_build_object('id', i.id, 'product_id', i.product_id, 'variant_id', i.variant_id, 'color_id', i.color_id, 'name', i.name,
       'color', i.color, 'size', i.size, 'length', i.length, 'feeding', i.feeding, 'price', i.price, 'mrp', i.mrp, 'qty', i.qty,
       'discount', i.discount, 'cancelled', i.cancelled, 'returned', i.returned, 'replaced', i.replaced) order by i.id), '[]')
     from order_items i where i.order_id = o.id) as items,
    (select coalesce(json_agg(json_build_object('id', s.id, 'no', s.no, 'status', s.status, 'courier', s.courier, 'trackingNumber', s.tracking_number, 'trackingUrl', s.tracking_url,
       'collect', s.collect, 'shippedAt', s.shipped_at, 'deliveredAt', s.delivered_at, 'items', ${linesOf("shipment_items", "shipment_id = s.id")}) order by s.no), '[]')
     from shipments s where s.order_id = o.id) as parcels,
    (select coalesce(json_agg(json_build_object('id', r.id, 'status', r.status, 'kind', r.kind, 'details', r.details, 'wants', r.wants, 'refundTo', r.refund_to, 'answer', r.answer,
       'outcome', r.outcome, 'amount', r.amount, 'fees', r.fees, 'date', r.created_at, 'receivedAt', r.received_at, 'items', ${linesOf("return_items", "return_id = r.id", ", 'putBack', x.put_back")}) order by r.id desc), '[]')
     from returns r where r.order_id = o.id) as returns,
    (select coalesce(json_agg(json_build_object('amount', r.amount, 'status', r.status, 'ref', r.gateway_id, 'manual', r.payment_id is null, 'at', r.created_at) order by r.id), '[]')
     from refunds r left join payments p on p.id = r.payment_id where r.order_id = o.id and r.status <> 'failed' and coalesce(p.problem, '') = '') as money_back,
    (select p.method from payments p where p.gateway_id = o.gateway_payment) as paid_with,
    (select coalesce(sum(r.amount), 0) / 100 from refunds r left join payments p on p.id = r.payment_id
     where r.order_id = o.id and r.status in ('pending', 'processed') and coalesce(p.problem, '') = '')::int as refunded
  from orders o`;

const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);

/* What the customer pays for n pieces of a line, after its share of the coupon. Counting along the
   line (from) keeps the rounding right: the pieces always add up to exactly what the line cost. */
const upTo = (i, n) => i.price * n - Math.round(i.discount * n / i.qty);
export const worth = (i, from, n) => upTo(i, Math.min(i.qty, from + n)) - upTo(i, Math.min(i.qty, from));

/* Where every piece is. None of this is stored, so it can't disagree with the parcels and returns. */
function tally(o) {
  const inside = (list, line) => sum(list, x => sum(x.items.filter(y => y.line === line), y => y.qty));
  for (const i of o.items) {
    i.coming = inside(o.parcels.filter(p => p.status === "shipped"), i.id);
    i.delivered = inside(o.parcels.filter(p => p.status === "delivered"), i.id);
    i.sent = i.coming + i.delivered;
    i.toSend = i.qty + i.replaced - i.cancelled - i.sent;
    i.kept = i.delivered - i.returned - i.replaced;
    i.claimed = inside(o.returns.filter(r => r.status !== "withdrawn"), i.id); // in a return, whatever came of it
    i.declined = inside(o.returns.filter(r => r.status === "declined"), i.id);
  }
  o.received = !o.total ? 0 : o.payment_method === "cod" ? sum(o.parcels.filter(p => p.status === "delivered"), p => p.collect) : o.payment_status === "unpaid" ? 0 : o.total;
  o.owed = Math.max(0, o.refund_owed - o.refunded); // still to be given back
  return o;
}
const total = (o, key) => sum(o.items, i => i[key]);

async function findOrder(q, where, value) {
  const [o] = await q(`${ORDER_SQL} where o.${where} = $1`, [value]);
  if (!o) throw notFound("Order");
  return tally(o);
}
export const getOrder = (number, q = query) => findOrder(q, "number", number);
/* Every change to an order starts here: others wait until this one is finished */
async function lock(q, number) {
  const [o] = await q("select id from orders where number = $1 for update", [number]);
  if (!o) throw notFound("Order");
  return findOrder(q, "id", o.id);
}
/* Only the buyer, or someone holding the private link, can see an order */
export async function getOrderFor(number, { user, token }) {
  const o = await getOrder(number);
  const mine = (user && o.user_id === user.id) || (token && sameText(token, o.access_token));
  if (!mine) throw notFound("Order");
  return o;
}
export const getUserOrders = async userId => (await query(`${ORDER_SQL} where o.user_id = $1 order by o.created_at desc`, [userId])).map(tally);

/* Damaged and wrong pieces can be reported even when the store takes no other returns */
const FAULTS = ["damaged", "wrong"], FAULT_DAYS = 2, DAY = 86400000;
const daysToReturn = settings => settings.returnDays || FAULT_DAYS;
const parcelsWith = (o, i) => o.parcels.filter(p => p.status === "delivered" && p.items.some(x => x.line === i.id));
/* Each piece has its own last day, counted from when its own parcel was delivered */
function returnable(o, i, days) {
  const fresh = parcelsWith(o, i).filter(p => Date.now() - new Date(p.deliveredAt) < days * DAY);
  return Math.max(0, Math.min(sum(fresh, p => p.items.find(x => x.line === i.id).qty), i.delivered - i.claimed));
}
const returnBy = (o, i, days) => new Date(Math.max(...parcelsWith(o, i).map(p => new Date(p.deliveredAt).getTime())) + days * DAY);

/* Delivery and other fees the customer paid that haven't been given back yet */
const feesLeft = o => o.shipping + o.express_fee + o.cod_fee - sum(o.returns, r => r.fees);
/* The refund a return should bring by the store's policy, and the most this order can still give */
function refundFor(o, r) {
  const goods = sum(r.items, x => { const i = o.items.find(y => y.id === x.line); return worth(i, i.cancelled + i.returned, x.qty); });
  const fees = FAULTS.includes(r.kind) ? feesLeft(o) : 0;
  const most = Math.max(0, o.received - Math.max(o.refund_owed, o.refunded));
  return { goods: Math.min(goods, most), fees: Math.min(fees, Math.max(0, most - goods)), most };
}

/* A customer may cancel until the order is packed, the store until each piece is handed to the courier */
export const CUSTOMER_CANCELS = ["pending", "confirmed"], STORE_CANCELS = ["pending", "confirmed", "packed", "part_shipped"];

export function publicOrder(o, settings) {
  const days = daysToReturn(settings);
  const items = o.items.map(i => {
    const can = returnable(o, i, days);
    return {
      line: i.id, id: i.product_id, colorId: i.color_id, name: i.name, color: i.color, size: i.size, length: i.length || null, feeding: i.feeding || null, price: i.price, qty: i.qty,
      discount: i.discount, cancelled: i.cancelled, returned: i.returned, replaced: i.replaced, toSend: i.toSend, returnable: can, returnBy: can ? returnBy(o, i, days) : null,
    };
  });
  return {
    id: o.number, token: o.access_token, date: o.created_at, email: o.email, phone: o.phone, status: o.status, address: o.address, gift: o.gift_note, speed: o.speed,
    payment: o.payment_method, paymentStatus: o.payment_status, refunded: o.refunded, refundDue: o.owed, coupon: o.coupon_code, payBy: o.status === "pending" ? o.expires_at : null,
    items, parcels: o.parcels,
    returns: o.returns.map(r => ({
      id: r.id, status: r.status, kind: r.kind, details: r.details, wants: r.wants, answer: r.answer, outcome: r.outcome, amount: r.amount, date: r.date,
      items: r.items.map(x => ({ line: x.line, qty: x.qty })),
    })),
    canReturn: items.some(i => i.returnable), onlyFaults: !settings.returnDays,
    canCancel: CUSTOMER_CANCELS.includes(o.status), canCancelPieces: o.status === "confirmed" && total(o, "toSend") > 1,
    canInvoice: canInvoice(o), paidWith: o.paid_with || "", cancelledAt: o.cancelled_at, cancelledBy: o.cancelled_by, cancelReason: o.cancel_reason,
    // sent: Razorpay has passed it to the bank, or the store paid it by hand
    refunds: o.money_back.map(r => ({ amount: r.amount / 100, sent: r.status === "processed", ref: r.ref || "", byHand: r.manual, date: r.at })),
    totals: { subtotal: o.subtotal, discount: o.discount, combo: o.combo_discount, shipping: o.shipping + o.express_fee + o.cod_fee, total: o.total, payable: o.payable },
  };
}

/* For someone who only knows the order number and the email: where the order is, and nothing that
   says who or where the buyer is, what was paid, or that lets them change anything. */
export const trackedOrder = o => ({
  id: o.number, date: o.created_at, status: o.status,
  items: o.items.map(i => ({
    line: i.id, id: i.product_id, colorId: i.color_id, name: i.name, color: i.color, size: i.size, length: i.length || null, feeding: i.feeding || null,
    qty: i.qty, cancelled: i.cancelled, returned: i.returned, replaced: i.replaced, toSend: i.toSend,
  })),
  parcels: o.parcels.map(({ id, no, status, courier, trackingNumber, trackingUrl, shippedAt, deliveredAt, items }) => ({ id, no, status, courier, trackingNumber, trackingUrl, shippedAt, deliveredAt, items })),
});

/* ---------------- Working out where an order stands ---------------- */

/* The status always follows from the pieces. Only "confirmed" and "packed" are chosen by hand. */
function stageOf(o) {
  if (total(o, "qty") + total(o, "replaced") === total(o, "cancelled")) return "cancelled";
  if (total(o, "toSend")) return total(o, "sent") ? "part_shipped" : ["pending", "confirmed"].includes(o.status) ? o.status : "packed";
  if (total(o, "coming")) return "shipped";
  return total(o, "kept") ? "delivered" : "returned";
}
function paymentOf(o, { open, done }) {
  if (o.payment_method === "online" && o.payment_status === "unpaid") return "unpaid";
  if (!o.total) return "paid";
  if (open) return "refunding";
  if (o.refund_owed * 100 > done) return "refund_due";
  if (done && (["cancelled", "returned"].includes(o.status) || done >= o.received * 100)) return "refunded";
  // cash counts as paid once every parcel that was to bring some has been delivered
  return o.payment_method === "cod" && (!o.received || (o.received < o.payable && (total(o, "toSend") || total(o, "coming")))) ? "unpaid" : "paid";
}
/* Call at the end of every change, with the order locked */
export async function settle(q, id) {
  const o = await findOrder(q, "id", id);
  const [money] = await q(
    `select coalesce(bool_or(r.status in ('sending', 'pending')), false) as open, coalesce(sum(r.amount) filter (where r.status = 'processed'), 0)::int as done
     from refunds r left join payments p on p.id = r.payment_id where r.order_id = $1 and (p.id is null or p.gateway_id = $2)`, [o.id, o.gateway_payment]);
  o.status = stageOf(o);
  o.refund_owed = Math.max(o.refund_owed, Math.floor(money.done / 100)); // a refund given as a kindness counts too
  const last = Math.max(...o.parcels.filter(p => p.status === "delivered").map(p => new Date(p.deliveredAt).getTime()));
  await q("update orders set status = $1, payment_status = $2, refund_owed = $3, delivered_at = $4, refund_auto = refund_auto and $2 in ('refund_due', 'refunding') where id = $5",
    [o.status, paymentOf(o, money), o.refund_owed, ["delivered", "returned"].includes(o.status) ? new Date(last) : null, o.id]);
}
/* More is owed to the customer, on top of whatever has been given back already. Returns how much was added. */
async function owe(q, o, amount) {
  const [{ given }] = await q("select (coalesce(sum(r.amount), 0) / 100)::int as given from refunds r left join payments p on p.id = r.payment_id where r.order_id = $1 and r.status <> 'failed' and coalesce(p.problem, '') = ''", [o.id]);
  const now = Math.max(o.refund_owed, given), next = Math.max(now, Math.min(o.received, now + amount));
  await q("update orders set refund_owed = $1 where id = $2", [next, o.id]);
  return next - now;
}

export const log = (q, orderId, text) => q("insert into order_events (order_id, text) values ($1, $2)", [orderId, text]);

/* ---------------- Placing ---------------- */

/* Everything happens in one transaction with the stock rows locked, so two people
   can never buy the same last piece. */
export async function placeOrder(d, user) {
  const email = user ? user.email : d.email; // an account always orders with its own email
  const settings = await getSettings();
  if (d.payment === "cod" && !settings.codEnabled) throw bad("Cash on delivery isn't available right now");
  if (d.payment === "online" && paymentMode === "off") throw bad("Online payment isn't available right now");

  const repeat = async () => {
    const [o] = await query("select number from orders where client_key = $1", [d.clientKey]);
    return o && getOrder(o.number);
  };
  const already = await repeat(); // a double click or a retried request
  if (already) return already;

  let number;
  try {
    number = await tx(async q => {
      // a guest using the confirmed email of an account: the order goes straight to that account
      const [owner] = user ? [user] : await q("select id from users where email = $1 and email_verified_at is not null", [email]);
      await claimPhone(q, { phone: d.phone, email, userId: owner?.id });

      if (d.payment === "online") {
        const [{ n }] = await q("select count(*)::int as n from orders where status = 'pending' and (email = $1 or phone = $2)", [email, d.phone]);
        if (n >= MAX_UNPAID) throw conflict("You have several orders waiting for payment. Please pay for or cancel one of them first.");
      } else {
        const [{ n }] = await q("select count(*)::int as n from orders where payment_method = 'cod' and status in ('confirmed', 'packed') and (email = $1 or phone = $2)", [email, d.phone]);
        if (n >= MAX_COD) throw conflict("We're still packing several cash on delivery orders for you. Please pay online for this one, or try again once one of them is sent.");
      }

      const lines = new Map();
      for (const it of d.items) {
        const [v] = await q(
          `select v.id, p.id as product_id, c.id as color_id, p.name, c.name as color, v.size, v.length, v.feeding, p.price, p.mrp, 'combo' = any(p.tags) as combo
           from product_variants v join products p on p.id = v.product_id join product_colors c on c.id = v.color_id
           where v.active and p.status = 'active' and p.id = $1 and c.id = $2 and v.size = $3 and v.length = $4 and v.feeding = $5`,
          [it.id, it.colorId, it.size, it.length || "", it.feeding || ""]);
        if (!v) throw conflict("Something in your bag is no longer sold in that option. Please remove it and choose again.", { code: "stock" });
        const seen = lines.get(String(v.id));
        if (seen) seen.qty += it.qty; else lines.set(String(v.id), { ...v, qty: it.qty });
      }
      const ids = [...lines.keys()];
      const stock = await q("select id, stock from product_variants where id = any($1::bigint[]) order by id for update", [ids]);
      for (const s of stock) {
        const l = lines.get(String(s.id));
        if (s.stock < l.qty) {
          const what = `${l.name} (${[l.color, l.size, l.length].filter(Boolean).join(", ")})`;
          throw conflict(s.stock ? `Only ${s.stock} left of ${what}. Please lower the quantity.` : `${what} has just sold out.`, { code: "stock" });
        }
      }

      const bought = [...lines.values()], subtotal = sum(bought, l => l.price * l.qty);
      const combo = comboOffer(bought, settings), rest = bought.map((l, n) => ({ price: l.price * l.qty - combo.used[n], qty: 1 })), restTotal = sum(rest, l => l.price);
      const coupon = d.coupon ? await findCoupon(q, d.coupon, { email, userId: user?.id }, { lock: true }) : null;
      const t = priceOrder({ subtotal, combo: combo.discount, rest: restTotal, coupon, speed: d.speed, payment: d.payment, settings });
      if (t.total !== d.expectedTotal) throw conflict("A price or delivery fee has changed since you opened this page. Please check the new total.", { code: "price" });

      const paidAlready = t.total === 0;
      const pending = d.payment === "online" && !paidAlready;
      const [o] = await q(
        `insert into orders (access_token, client_key, user_id, email, phone, address, gift_note, speed, status, payment_method, payment_status,
           subtotal, discount, shipping, express_fee, cod_fee, total, payable, coupon_code, combo_discount, expires_at)
         values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17,$18,$19, case when $20 then now() + interval '${HOLD_MINUTES} minutes' end)
         returning id, number`,
        [newToken(), d.clientKey, owner?.id || null, email, d.phone, JSON.stringify(d.address), d.gift, d.speed, pending ? "pending" : "confirmed", d.payment, paidAlready ? "paid" : "unpaid",
          t.subtotal, t.discount, t.shipping, t.express, t.cod, t.total, coupon?.code || null, t.combo, pending]);
      const shares = shareDiscount(rest, t.couponOff, restTotal).map((x, n) => x + combo.off[n]);
      for (const [n, l] of bought.entries()) {
        await q(`insert into order_items (order_id, product_id, variant_id, color_id, name, color, size, length, feeding, price, mrp, qty, discount)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, [o.id, l.product_id, l.id, l.color_id, l.name, l.color, l.size, l.length, l.feeding, l.price, l.mrp, l.qty, shares[n]]);
        await q("update product_variants set stock = stock - $1 where id = $2", [l.qty, l.id]);
        await q("insert into stock_movements (variant_id, change, reason, order_id) values ($1, $2, 'Order', $3)", [l.id, -l.qty, o.id]);
      }
      if (coupon) await q("update coupons set used_count = used_count + 1 where code = $1", [coupon.code]);
      await log(q, o.id, pending ? "Order placed, waiting for payment" : "Order placed");
      return o.number;
    });
  } catch (e) {
    if (e.code === "23505") { const o = await repeat(); if (o) return o; }
    throw e;
  }
  const order = await getOrder(number);
  if (order.status === "confirmed") mail.orderConfirmed(order);
  return order;
}

/* ---------------- Choosing pieces ---------------- */

/* items: [{ id, qty }] for some of the pieces, or nothing for all of them. limit says how many of a line may be chosen. */
function pick(o, items, limit, can) {
  const lines = new Map();
  for (const w of items || o.items.filter(i => limit(i) > 0).map(i => ({ id: i.id, qty: limit(i) }))) {
    const i = o.items.find(x => x.id === w.id);
    if (!i) throw notFound("That piece");
    lines.set(i.id, { i, qty: (lines.get(i.id)?.qty || 0) + w.qty });
  }
  if (!lines.size) throw conflict(`Nothing in this order can ${can} now`);
  for (const { i, qty } of lines.values()) {
    const most = limit(i);
    if (qty > most) throw conflict(most > 0 ? `Only ${most} of ${i.name} can ${can}` : `${i.name} can't ${can} now`, { code: "pieces" });
  }
  return [...lines.values()];
}
const lineName = i => `${i.name} (${[i.color, i.size, i.length].filter(Boolean).join(", ")})`;
const nameLines = lines => lines.map(({ i, qty }) => `${qty} x ${lineName(i)}`).join(", ");

// always in the same order, so two changes at once can't block each other
const byVariant = lines => lines.filter(l => l.i.variant_id && l.qty > 0).sort((a, b) => a.i.variant_id - b.i.variant_id);
async function moveStock(q, orderId, lines, sign, reason) {
  for (const { i, qty } of byVariant(lines)) {
    const [v] = await q("update product_variants set stock = stock + $1 where id = $2 and stock + $1 >= 0 returning id", [sign * qty, i.variant_id]);
    if (v) await q("insert into stock_movements (variant_id, change, reason, order_id) values ($1, $2, $3, $4)", [v.id, sign * qty, reason, orderId]);
    else if (sign < 0) throw conflict(`There aren't enough of ${lineName(i)} in stock to send a replacement. Please refund it instead.`);
  }
}

/* ---------------- Cancelling ---------------- */

/* Only a payment Razorpay holds can be sent back by itself (pay_ is how its payment ids start) */
export const autoRefunds = async (q, payment) => !!payment?.startsWith("pay_") && (await getSettings(q)).autoRefund;

/* Of the last pieces of a line, those that cash is still to be taken for. Replacements are already paid for. */
const unpaid = (i, left) => Math.max(0, left - Math.min(i.replaced, left));
const tailWorth = (i, n) => worth(i, i.qty - n, n);

/* Calls off pieces that haven't been sent: all of them, or only some (items).
   from: the statuses it may be done in. by: customer, store, or system for an order nobody paid for.
   Everything happens in one transaction with the order locked: if the store packs it at the same
   moment, one of the two is told it was too late. The money follows in payments.js. */
const CANCELLED_BY = { customer: "Cancelled by the customer", store: "Cancelled by the store", system: "Cancelled: not paid in time" };
export async function cancelOrder(number, { items = null, from, by, reason = "", putBack = true }) {
  const done = await tx(async q => {
    const o = await lock(q, number);
    if (!from.includes(o.status)) throw conflict(o.status === "cancelled" ? "This order is already cancelled" : "This order can't be cancelled any more");
    const lines = pick(o, items, i => i.toSend, "be cancelled");
    const whole = !total(o, "sent") && sum(lines, l => l.qty) === total(o, "toSend");
    if (o.status === "pending" && !whole) throw conflict("Please pay for the order first, or cancel all of it");
    for (const { i, qty } of lines) await q("update order_items set cancelled = cancelled + $1 where id = $2", [qty, i.id]);
    let back = 0;
    if (o.payment_method === "cod") { // less cash to take at the door, and money back only for a replacement that won't come
      const less = whole ? o.payable : sum(lines, ({ i, qty }) => { const left = unpaid(i, i.toSend); return tailWorth(i, left) - tailWorth(i, Math.max(0, left - qty)); });
      await q("update orders set payable = greatest(0, payable - $1) where id = $2", [less, o.id]);
      const paidFor = sum(lines, ({ i, qty }) => worth(i, i.cancelled + i.returned, Math.max(0, qty - unpaid(i, i.toSend))));
      if (paidFor) back = await owe(q, o, paidFor);
    } else if (o.received) back = await owe(q, o, whole ? o.received : sum(lines, ({ i, qty }) => worth(i, i.cancelled + i.returned, qty)));
    if (putBack) await moveStock(q, o.id, lines, 1, "Order cancelled");
    if (whole) {
      await q("update orders set expires_at = null, cancelled_at = now(), cancelled_by = $1, cancel_reason = $2 where id = $3", [by, reason, o.id]);
      if (o.coupon_code) await q("update coupons set used_count = greatest(0, used_count - 1) where code = $1", [o.coupon_code]);
    }
    // the money goes back by itself if Razorpay holds it
    if (back && o.payment_method === "online") await q("update orders set refund_auto = $1, refund_tries = 0, refund_next_at = case when $1 then now() end where id = $2", [await autoRefunds(q, o.gateway_payment), o.id]);
    await settle(q, o.id);
    if (whole) await releasePhone(q, o);
    await log(q, o.id, (whole ? CANCELLED_BY[by] : `${CANCELLED_BY[by]}: ${nameLines(lines)}`) + (reason ? `${whole ? ":" : "."} ${reason}` : "") + (putBack ? "" : ". Not put back in stock"));
    return { before: o.status, whole, lines, back };
  });
  const order = await getOrder(number);
  if (done.before !== "pending") done.whole ? mail.orderCancelled(order) : mail.piecesCancelled(order, done.lines, done.back, by, reason);
  return order;
}

/* ---------------- Sending ---------------- */

/* "Packed" is the store's own note that an order is ready to go */
export const setStage = (number, status) => tx(async q => {
  const o = await lock(q, number);
  if (!["confirmed", "packed"].includes(o.status) || o.status === status) throw conflict(`This order can't be marked as ${status === "packed" ? "packed" : "new"} now`);
  await q("update orders set status = $1 where id = $2", [status, o.id]);
  await log(q, o.id, status === "packed" ? "Marked packed" : "Moved back to new");
});

/* Cash for the courier to take with a parcel: everything still to pay, less the pieces that will follow.
   So fees go with the first parcel, and all the parcels together come to exactly what is owed. */
function cashFor(o, lines) {
  if (o.payment_method !== "cod") return 0;
  const taken = sum(o.parcels.filter(p => p.status !== "undelivered"), p => p.collect);
  const later = sum(o.items, i => tailWorth(i, unpaid(i, i.toSend - (lines.find(l => l.i.id === i.id)?.qty || 0))));
  return Math.max(0, o.payable - taken - later);
}

/* Send all of the pieces that are left, or only some */
export async function sendParcel(number, { items, courier, trackingNumber, trackingUrl }) {
  const id = await tx(async q => {
    const o = await lock(q, number);
    if (o.status === "pending") throw conflict("This order hasn't been paid for yet");
    const lines = pick(o, items, i => i.toSend, "be sent");
    const no = Math.max(0, ...o.parcels.map(p => p.no)) + 1;
    const [s] = await q("insert into shipments (order_id, no, courier, tracking_number, tracking_url, collect) values ($1,$2,$3,$4,$5,$6) returning id", [o.id, no, courier, trackingNumber, trackingUrl, cashFor(o, lines)]);
    for (const { i, qty } of lines) await q("insert into shipment_items (shipment_id, order_item_id, qty) values ($1,$2,$3)", [s.id, i.id, qty]);
    await settle(q, o.id);
    await log(q, o.id, `Sent parcel ${no}: ${nameLines(lines)}`);
    return Number(s.id);
  });
  const order = await getOrder(number), p = parcelOf(order, id);
  mail.parcelSent(order, p, linesIn(order, p));
}

const parcelOf = (o, id) => { const p = o.parcels.find(x => x.id === id); if (!p) throw notFound("Parcel"); return p; };
const returnOf = (o, id) => { const r = o.returns.find(x => x.id === id); if (!r) throw notFound("Return"); return r; };
/* The lines inside a parcel or a return */
const linesIn = (o, box) => box.items.map(x => ({ i: o.items.find(i => i.id === x.line), qty: x.qty }));

const PARCEL_NEXT = { shipped: ["delivered", "undelivered", "removed"], delivered: ["shipped"], undelivered: ["shipped"] };
const PARCEL_SAID = { delivered: "was delivered", undelivered: "came back undelivered", shipped: "is on its way again", removed: "was removed. It hadn't been sent" };

export async function setParcel(number, id, status) {
  await tx(async q => {
    const o = await lock(q, number), p = parcelOf(o, id), lines = linesIn(o, p);
    if (!PARCEL_NEXT[p.status].includes(status)) throw conflict(p.status === status ? "That has already been done" : `A parcel that is ${p.status} can't become ${status}`);
    if (p.status === "delivered") { // undoing a delivery
      if (lines.some(({ i, qty }) => i.claimed > i.delivered - qty)) throw conflict("A piece from this parcel is being returned, so it can't be marked as not delivered");
      if (o.payment_method === "cod" && Math.max(o.refund_owed, o.refunded) > o.received - p.collect) throw conflict("Some of this parcel's cash is being refunded, so it can't be marked as not delivered");
    }
    if (p.status === "undelivered") {
      if (lines.some(({ i, qty }) => qty > i.toSend)) throw conflict("Its pieces have been sent again or cancelled since");
      await q("update shipments set collect = $1 where id = $2", [cashFor(o, lines), p.id]);
    }
    if (status === "removed") await q("delete from shipments where id = $1", [p.id]);
    else await q("update shipments set status = $1::text, delivered_at = case when $1::text = 'delivered' then now() end where id = $2", [status, p.id]);
    await settle(q, o.id);
    await log(q, o.id, `Parcel ${p.no} ${PARCEL_SAID[status]}`);
  });
  if (status !== "delivered") return;
  const order = await getOrder(number), p = parcelOf(order, id);
  mail.parcelDelivered(order, p, linesIn(order, p), (await getSettings()).returnDays);
}

export const editParcel = (number, id, { courier, trackingNumber, trackingUrl }) => tx(async q => {
  const o = await lock(q, number), p = parcelOf(o, id);
  await q("update shipments set courier = $1, tracking_number = $2, tracking_url = $3 where id = $4", [courier, trackingNumber, trackingUrl, p.id]);
  await log(q, o.id, `Tracking changed on parcel ${p.no}`);
});

/* A correction before anything leaves, or after it has all come back */
export const changeAddress = (number, address) => tx(async q => {
  const o = await lock(q, number);
  if (!["pending", "confirmed", "packed"].includes(o.status)) throw conflict("The address can't be changed once a parcel has been sent");
  await q("update orders set address = $1::jsonb where id = $2", [JSON.stringify(address), o.id]);
  await log(q, o.id, "Delivery address changed");
});

/* ---------------- Returns ---------------- */

const OPEN = ["asked", "approved"];

/* Asked for by the customer, or entered by the store (byStore) for someone who called or wrote */
export async function askReturn(number, { items, kind, details, refundTo, wants, message = "" }, { byStore = false } = {}) {
  const settings = await getSettings(), days = daysToReturn(settings), fault = FAULTS.includes(kind);
  if (!byStore && !settings.returnDays && !fault) throw bad("We only take back pieces that arrived damaged or wrong");
  const id = await tx(async q => {
    const o = await lock(q, number);
    const lines = pick(o, items, byStore ? i => i.delivered - i.claimed + i.declined : i => returnable(o, i, days), "be returned");
    const [r] = await q(
      `insert into returns (order_id, status, kind, details, wants, refund_to, answer, answered_at) values ($1,$2,$3,$4,$5,$6,$7, case when $8 then now() end) returning id`,
      [o.id, byStore ? "approved" : "asked", kind, details, fault ? wants : "refund", o.payment_method === "cod" ? refundTo : "", message, byStore]);
    for (const { i, qty } of lines) await q("insert into return_items (return_id, order_item_id, qty) values ($1,$2,$3)", [r.id, i.id, qty]);
    await log(q, o.id, `${byStore ? "Return started by the store" : "Customer asked to return"}: ${nameLines(lines)}`);
    return Number(r.id);
  });
  const order = await getOrder(number), r = returnOf(order, id);
  byStore ? mail.returnAnswered(order, r, linesIn(order, r)) : mail.returnAsked(order, r, linesIn(order, r));
}

export async function withdrawReturn(number, id) {
  await tx(async q => {
    const o = await lock(q, number), r = returnOf(o, id);
    if (!OPEN.includes(r.status)) throw conflict("This return can't be withdrawn any more");
    await q("update returns set status = 'withdrawn' where id = $1", [r.id]);
    await log(q, o.id, `Customer withdrew the return of ${nameLines(linesIn(o, r))}`);
  });
  const order = await getOrder(number);
  mail.returnWithdrawn(order, linesIn(order, returnOf(order, id)));
}

export async function answerReturn(number, id, { approve, message }) {
  await tx(async q => {
    const o = await lock(q, number), r = returnOf(o, id), next = approve ? "approved" : "declined";
    if (!["asked", "approved", "declined"].includes(r.status) || r.status === next) throw conflict("This return has already been dealt with");
    if (r.status === "declined" && linesIn(o, r).some(({ i, qty }) => qty > i.delivered - i.claimed + i.declined)) throw conflict("These pieces are in another return now");
    await q("update returns set status = $1, answer = $2, answered_at = now() where id = $3", [next, message, r.id]);
    await log(q, o.id, `Return ${next}: ${nameLines(linesIn(o, r))}`);
  });
  const order = await getOrder(number), r = returnOf(order, id);
  mail.returnAnswered(order, r, linesIn(order, r));
}

/* The pieces are back. items: [{ id, qty, putBack }], how many of each came and how many can be sold again.
   Either amount is owed to the customer, or the same pieces are taken from stock and wait to be sent. */
export async function receiveReturn(number, id, { items, amount, replace }) {
  await tx(async q => {
    const o = await lock(q, number), r = returnOf(o, id);
    if (!OPEN.includes(r.status)) throw conflict("This return has already been dealt with");
    const came = r.items.map(x => { const g = items.find(y => y.id === x.line); return { line: x.line, most: x.qty, qty: g?.qty || 0, putBack: g?.putBack || 0 }; });
    if (came.some(g => g.qty > g.most || g.putBack > g.qty)) throw bad("Check how many pieces came back");
    const got = came.filter(g => g.qty), lines = linesIn(o, { items: got });
    if (!got.length) throw bad("Choose at least one piece that came back");
    const { goods, most } = refundFor(o, { kind: r.kind, items: got });
    if (!replace && amount > most) throw bad(`The most this order can still give back is ₹${most.toLocaleString("en-IN")}`, { fields: { amount: "Too much" } });

    for (const g of came) {
      if (!g.qty) { await q("delete from return_items where return_id = $1 and order_item_id = $2", [r.id, g.line]); continue; } // never came: it can be returned another time
      await q("update return_items set qty = $1, put_back = $2 where return_id = $3 and order_item_id = $4", [g.qty, g.putBack, r.id, g.line]);
      await q(`update order_items set ${replace ? "replaced = replaced" : "returned = returned"} + $1 where id = $2`, [g.qty, g.line]);
    }
    await moveStock(q, o.id, linesIn(o, { items: got.map(g => ({ line: g.line, qty: g.putBack })) }), 1, "Order returned");
    if (replace) {
      if (lines.some(l => !l.i.variant_id)) throw conflict("That option is no longer in the store, so it can't be replaced. Please refund it instead.");
      await moveStock(q, o.id, lines, -1, "Replacement");
    }
    const back = replace ? 0 : await owe(q, o, amount);
    await q("update returns set status = 'received', outcome = $1, amount = $2, fees = $3, received_at = now() where id = $4",
      [replace ? "replace" : "refund", back, Math.min(feesLeft(o), Math.max(0, back - goods)), r.id]);
    await settle(q, o.id);
    const spoiled = sum(got, g => g.qty - g.putBack);
    await log(q, o.id, `Return received: ${nameLines(lines)}. ${replace ? "A replacement is to be sent" : `₹${back.toLocaleString("en-IN")} to refund`}${spoiled ? `. ${spoiled} not put back in stock` : ""}`);
  });
  const order = await getOrder(number), r = returnOf(order, id);
  mail.returnReceived(order, r, linesIn(order, r));
}

/* What the admin screen needs on top of the order itself */
export const adminView = o => ({
  ...o, toSend: total(o, "toSend"), refundLeft: Math.max(0, o.received - o.refunded),
  items: o.items.map(i => ({ ...i, canReturn: Math.max(0, i.delivered - i.claimed + i.declined) })),
  returns: o.returns.map(r => ({ ...r, fault: FAULTS.includes(r.kind), suggest: OPEN.includes(r.status) ? refundFor(o, r) : null })),
  canSend: o.status !== "pending" && total(o, "toSend") > 0, canCancel: total(o, "toSend") > 0, canEditAddress: ["pending", "confirmed", "packed"].includes(o.status),
});
