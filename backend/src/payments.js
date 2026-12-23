/* Payments. Three rules hold everywhere here:

   1. Razorpay's own record decides, never the browser's word or a message's contents.
   2. Every payment and refund has a row of its own (tables payments and refunds). The order
      is changed in the same transaction as the row, with the order locked, so however many
      times we hear about a payment it counts once.
   3. Nothing depends on one message arriving. The browser, Razorpay's messages (webhooks) and
      a check every minute (jobs.js) all end in the same function: accept(). */

import crypto from "node:crypto";
import { query, tx } from "./db.js";
import { config, live, paymentMode } from "./config.js";
import { HttpError, bad, conflict, notFound } from "./http.js";
import { autoRefunds, cancelOrder, getOrder, log, settle } from "./orders.js";
import { getSettings } from "./catalogue.js";
import * as razorpay from "./razorpay.js";
import * as mail from "./mail.js";

const inr = paise => "₹" + (paise / 100).toLocaleString("en-IN");
const RANK = { created: 0, failed: 1, authorized: 2, captured: 3, refunded: 4 };

/* ---------------- Opening the payment window ---------------- */

const LEAST_MINUTES = 10, LONGEST_HOLD = "2 hours";

/* What the browser needs. Opening the window keeps the pieces for at least ten more minutes,
   and the window closes before they are let go. */
export async function startPayment(order) {
  if (order.status !== "pending") throw conflict("This order isn't waiting for payment");
  if (paymentMode === "test") return { mode: "test", amount: order.total };
  if (paymentMode === "off") throw bad("Online payment isn't available right now");
  // trying again: an earlier try may have gone through after all, so nobody is asked to pay twice
  if (order.gateway_order) {
    let now;
    try { now = await checkOrder(order.number); }
    catch (e) { console.error("Payment check failed:", e.message); throw new HttpError(502, "We couldn't reach the payment service. Please try again."); }
    if (now.status !== "pending") return { mode: "done" };
  }
  const [held] = await query(
    `update orders set expires_at = greatest(expires_at, least(now() + interval '${LEAST_MINUTES} minutes', created_at + interval '${LONGEST_HOLD}'))
     where id = $1 and status = 'pending' returning extract(epoch from expires_at - now())::int as left`, [order.id]);
  if (!held || held.left < 60) throw conflict("This order has run out of time. Please order again from your bag.");
  let gatewayOrder = order.gateway_order;
  if (!gatewayOrder) {
    let made;
    try { made = await razorpay.createGatewayOrder(order); }
    catch (e) { console.error("Razorpay order failed:", e.message); throw new HttpError(502, "We couldn't reach the payment service. Please try again."); }
    // two tabs may race here: the first one saved wins
    const [row] = await query("update orders set gateway_order = coalesce(gateway_order, $1) where id = $2 returning gateway_order", [made.id, order.id]);
    gatewayOrder = row.gateway_order;
  }
  return { mode: "razorpay", key: config.razorpay.keyId, orderId: gatewayOrder, amount: order.total * 100, timeout: held.left - 30, name: order.address.name, email: order.email, phone: order.phone };
}

/* ---------------- Money in ---------------- */

const join = list => list.filter(Boolean).join(", ");
function methodOf(p) {
  if (p.method === "card") return join(["Card", p.card?.network, p.card?.last4 && "ending " + p.card.last4]);
  if (p.method === "upi") return "UPI";
  if (p.method === "netbanking") return join(["Net banking", p.bank]);
  if (p.method === "wallet") return join(["Wallet", p.wallet]);
  return p.method || "";
}

/* Write down what Razorpay says about a payment, and move the order if its money has come in.
   News can arrive twice or in the wrong order, so a payment never goes back a step. */
async function record(orderId, p) {
  let paid = null;
  const row = await tx(async q => {
    const [o] = await q("select id, number, status, payment_status, total, gateway_payment from orders where id = $1 for update", [orderId]);
    const [old] = await q("select status, problem from payments where gateway_id = $1", [p.id]);
    const status = old && RANK[old.status] > RANK[p.status] ? old.status : p.status;
    let problem = old?.problem || "";
    if (status === "captured" && old?.status !== "captured") {
      if (p.amount !== o.total * 100 || p.currency !== "INR") {
        problem = "amount";
        await log(q, o.id, `A payment of ${inr(p.amount)} arrived, but this order is for ${inr(o.total * 100)}. It was not counted. Please refund it.`);
      } else if (o.payment_status === "unpaid" && o.status === "pending") {
        await q("update orders set status = 'confirmed', payment_status = 'paid', gateway_payment = $1, expires_at = null where id = $2", [p.id, o.id]);
        await log(q, o.id, "Payment received");
        paid = o.number;
      } else if (o.payment_status === "unpaid") { // cancelled, and its stock released, before the money came
        await q("update orders set payment_status = 'refund_due', refund_owed = total, gateway_payment = $1, refund_auto = $3, refund_tries = 0, refund_next_at = case when $3 then now() end where id = $2", [p.id, o.id, await autoRefunds(q, p.id)]);
        await log(q, o.id, "Payment arrived after the order was cancelled. A refund is due.");
      } else {
        problem = "duplicate";
        await log(q, o.id, `A second payment of ${inr(p.amount)} arrived for this order. Please refund it.`);
      }
    }
    const [saved] = await q(
      `insert into payments (order_id, gateway_id, status, amount, method, fee, error, problem, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (gateway_id) do update set status = excluded.status, amount = excluded.amount, problem = excluded.problem, error = excluded.error,
         method = case when excluded.method = '' then payments.method else excluded.method end, fee = greatest(payments.fee, excluded.fee), updated_at = now()
       returning *`,
      [o.id, p.id, status, p.amount, methodOf(p), p.fee || 0, status === "failed" ? String(p.error_description || "").slice(0, 300) : "", problem, p.created_at ? new Date(p.created_at * 1000) : new Date()]);
    return saved;
  });
  if (paid) mail.orderConfirmed(await getOrder(paid));
  return row;
}

/* p is fresh from Razorpay. Money that is only approved is taken just for an order that still
   wants it, and only when the amount is right; otherwise the bank lets it go by itself. */
async function accept(order, p) {
  if (!order.gateway_order || p.order_id !== order.gateway_order) throw bad("That payment doesn't match this order");
  if (p.status === "authorized" && order.status === "pending" && order.payment_status === "unpaid" && p.amount === order.total * 100 && p.currency === "INR") p = await razorpay.capturePayment(p);
  return record(order.id, p);
}

/* Ask Razorpay about every attempt to pay an order. Returns the order as it is afterwards. */
export async function checkOrder(number) {
  let o = await getOrder(number);
  if (!live.razorpay || !o.gateway_order) return o;
  const list = await razorpay.gatewayPayments(o.gateway_order);
  for (const p of list.sort((a, b) => RANK[b.status] - RANK[a.status])) {
    await accept(o, p);
    o = await getOrder(number);
  }
  await query("update orders set gateway_checked_at = now() where id = $1", [o.id]);
  return o;
}

/* The payment window says it worked */
export async function confirmGatewayPayment(order, { paymentId, signature }) {
  if (!live.razorpay || !order.gateway_order || !razorpay.validCheckout(order.gateway_order, paymentId, signature)) throw bad("That payment could not be verified");
  let row;
  try { row = await accept(order, await razorpay.getPayment(paymentId)); }
  catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Payment check failed:", e.message);
    throw new HttpError(502, "We couldn't confirm your payment yet. Please don't pay again: this page will update shortly.");
  }
  if (row.problem === "amount") throw bad("That payment doesn't match this order. Please contact us and we'll sort it out.");
  if (row.status === "failed") throw bad("That payment didn't go through. Please try again.");
  if (RANK[row.status] < RANK.captured) throw conflict("The payment hasn't completed yet. Please don't pay again: this page will update when it does.");
}

export async function confirmTestPayment(order) {
  if (paymentMode !== "test") throw notFound("That page");
  await record(order.id, { id: "test_" + order.number, status: "captured", amount: order.total * 100, currency: "INR", method: "Test" });
}

/* The one way people cancel an order. A payment may have gone through a moment ago, so look before
   cancelling. The refund is sent straight away; if Razorpay is slow or down, the minute check sends it. */
export async function cancelSafely(number, options) {
  const o = await getOrder(number);
  // if Razorpay can't be reached, findPayments() looks again after the order is cancelled
  if (o.status === "pending" && o.gateway_order) await checkOrder(number).catch(e => console.error(`Could not check ${number} before cancelling:`, e.message));
  const done = await cancelOrder(number, options);
  if (!done.refund_auto) return done;
  let timer;
  await Promise.race([
    sendDueRefunds(number).catch(e => console.error(`The refund for ${number} will be tried again:`, e.message)),
    new Promise(r => { timer = setTimeout(r, REFUND_WAIT); }),
  ]);
  clearTimeout(timer);
  return getOrder(number);
}

/* ---------------- Messages from Razorpay ---------------- */

const PAYMENT_NEWS = ["payment.authorized", "payment.captured", "payment.failed", "order.paid"];
const REFUND_NEWS = ["refund.created", "refund.processed", "refund.failed"];
const EVENT_TRIES = 30, ANSWER_WITHIN = 3500; // Razorpay stops waiting for an answer after 5 seconds

/* Keep the message first, then act on it. If that fails or is slow, the minute check carries on. */
export async function receiveEvent(id, event) {
  if (![...PAYMENT_NEWS, ...REFUND_NEWS].includes(event.event)) return;
  const entity = k => String(event.payload?.[k]?.entity?.id || "").slice(0, 60);
  await query("insert into gateway_events (id, type, payment, refund) values ($1,$2,$3,$4) on conflict (id) do nothing", [id, event.event, entity("payment"), entity("refund")]);
  let timer;
  await Promise.race([handleEvent(id), new Promise(r => { timer = setTimeout(r, ANSWER_WITHIN); })]);
  clearTimeout(timer);
}
async function handleEvent(id) {
  try {
    const [e] = await query("update gateway_events set tries = tries + 1 where id = $1 and status <> 'done' returning *", [id]);
    if (!e) return; // a repeat
    if (REFUND_NEWS.includes(e.type)) { if (e.refund) await recordRefund(await razorpay.getRefund(e.refund)); }
    else if (e.payment) {
      const p = await razorpay.getPayment(e.payment);
      const [o] = p.order_id ? await query("select * from orders where gateway_order = $1", [p.order_id]) : [];
      if (o) await accept(o, p); // otherwise it belongs to something else on the same Razorpay account
    }
    await query("update gateway_events set status = 'done', error = '' where id = $1", [id]);
  } catch (err) {
    console.error("A message from Razorpay could not be handled yet:", err.message);
    await query("update gateway_events set status = case when tries >= $2 then 'failed' else 'new' end, error = $3 where id = $1", [id, EVENT_TRIES, String(err.message).slice(0, 300)]).catch(() => {});
  }
}

/* ---------------- Money out ---------------- */

/* Razorpay often says only "invalid request sent", most of all when the balance is too low, so look for the reason */
async function whyRefused(message, paise, payment) {
  const vague = /^(invalid request sent|razorpay answered \d+)\.?$/i.test(message.trim());
  if (!vague && !/balance|fund/i.test(message)) return message;
  const now = await razorpay.getBalance();
  if (now && Math.max(now.balance, now.credits) < paise) {
    return `${vague ? "Most likely your Razorpay balance is too low" : "Your Razorpay balance is too low"}. It has ${inr(now.balance)}, and this refund needs ${inr(paise)}, so it is ${inr(paise - now.balance)} short. Add money in the Razorpay dashboard or wait for more payments, then try again`;
  }
  if (!vague) return message;
  return `Razorpay gave no reason${now ? `, and your balance of ${inr(now.balance)} is enough` : ", and your balance couldn't be checked"}. Look at payment ${payment} in the Razorpay dashboard, or ask Razorpay support about it`;
}

/* Send money back through Razorpay. The refund is written down before it is asked for, so if the
   answer is lost we know to go and look, and the key stops a repeat from paying twice.
   which: { number } for an order's own payment, or { paymentId } for a payment with a problem.
   amount: in rupees, or nothing for all that is left. auto: only if the refund is still owed. */
export async function sendRefund(which, { amount, auto = false, key = crypto.randomUUID(), note = "", by = "" }) {
  const { p, o, paise } = await tx(async q => {
    const [found] = which.paymentId ? await q("select order_id as id from payments where id = $1", [which.paymentId]) : await q("select id from orders where number = $1", [which.number]);
    if (!found) throw notFound(which.paymentId ? "Payment" : "Order");
    const [o] = await q("select * from orders where id = $1 for update", [found.id]);
    const [p] = which.paymentId ? await q("select * from payments where id = $1", [which.paymentId]) : await q("select * from payments where order_id = $1 and gateway_id = $2", [o.id, o.gateway_payment]);
    if (!live.razorpay || !p?.gateway_id.startsWith("pay_")) throw bad("This order wasn't paid through Razorpay. Refund the customer yourself, then mark it as refunded.");
    if (auto && !(o.refund_auto && o.payment_status === "refund_due")) throw conflict("This refund has already been dealt with");
    const [again] = await q("select 1 from refunds where key = $1", [key]);
    const [r] = await q(
      `select coalesce(bool_or(status in ('sending', 'pending')), false) as open, coalesce(sum(amount) filter (where status <> 'failed'), 0)::int as used
       from refunds where payment_id = $1 or (payment_id is null and order_id = $2 and $3)`, [p.id, o.id, p.gateway_id === o.gateway_payment]);
    if (again || r.open) throw conflict("That refund is already being sent");
    if (p.status !== "captured" || r.used >= p.amount) throw conflict("There is nothing left to refund on this payment");
    // by itself it sends what is owed and no more
    const paise = amount ? amount * 100 : auto ? Math.min(o.refund_owed * 100, p.amount) - r.used : p.amount - r.used;
    if (paise <= 0) throw conflict("This refund has already been dealt with");
    if (paise > p.amount - r.used) throw bad(`You can refund up to ${inr(p.amount - r.used)}`, { fields: { amount: "Too much" } });
    await q("insert into refunds (order_id, payment_id, key, amount, status, note, made_by) values ($1,$2,$3,$4,'sending',$5,$6)", [o.id, p.id, key, paise, note, by]);
    if (p.gateway_id === o.gateway_payment) await settle(q, o.id);
    return { p, o, paise };
  });
  let answer;
  try { answer = await razorpay.refundPayment(p.gateway_id, paise, key); }
  catch (e) {
    if (e.refused) {
      const why = await whyRefused(e.message, paise, p.gateway_id);
      await failRefund(key, why);
      throw new HttpError(502, `The refund wasn't sent. ${why}.`);
    }
    await log(query, o.id, "Refund sent, but Razorpay didn't answer. We'll check whether it went through.");
    throw new HttpError(502, "Razorpay didn't answer. We'll check whether the refund went through in a few minutes, so don't send it again.");
  }
  await recordRefund({ ...answer, payment_id: p.gateway_id, notes: { key } });
}

const failRefund = (key, error) => tx(async q => {
  const [f] = await q("select order_id from refunds where key = $1", [key]);
  const [o] = await q("select * from orders where id = $1 for update", [f.order_id]);
  const [r] = await q(
    `update refunds set status = 'failed', error = $2, updated_at = now() where key = $1 and status in ('sending', 'pending')
     returning amount, (select gateway_id from payments where id = payment_id) as payment`, [key, String(error).slice(0, 300)]);
  if (!r) return;
  if (r.payment === o.gateway_payment) await settle(q, o.id);
  await log(q, o.id, `The refund of ${inr(r.amount)} didn't go through: ${error}`);
});

/* ---------------- Refunds that send themselves ---------------- */

const AUTO = "Automatic", REFUND_WAIT = 5000; // how long a shopper's screen waits for the first try
const NEXT_TRY = ["30 minutes", "3 hours", "12 hours", "1 day", "1 hour"]; // after each try. Most refusals are a low balance, which the next day's sales fix.

/* Orders with money owed for something cancelled, or just one of them. Refunds for returns wait for an admin. Each is claimed before it is sent, so two
   copies of the backend, or the shopper's request and the minute check, never work on the same one. */
export async function sendDueRefunds(number = null) {
  if (!live.razorpay || !(await getSettings()).autoRefund) return;
  const due = await query(
    `update orders set refund_tries = refund_tries + 1, refund_next_at = now() + ($2::text[])[refund_tries + 1]::interval
     where id in (select id from orders where refund_auto and payment_status = 'refund_due' and refund_next_at <= now() and refund_tries < $3
                  and ($1::text is null or number = $1) order by refund_next_at limit 20 for update skip locked)
     returning number, gateway_payment`, [number, NEXT_TRY, NEXT_TRY.length]);
  await each(due, "send a refund", async o => {
    // one made in Razorpay's dashboard may not have reached us, so look before sending any money
    for (const r of await razorpay.paymentRefunds(o.gateway_payment)) await recordRefund({ ...r, payment_id: o.gateway_payment });
    try { await sendRefund({ number: o.number }, { auto: true, by: AUTO }); }
    catch (e) { if (e.status !== 409) throw e; } // already sent or settled
  });
  // given up: someone has to look
  const stuck = await query(
    `update orders set refund_auto = false where refund_auto and payment_status = 'refund_due' and refund_next_at <= now() and refund_tries >= $1
     returning id, number, (select error from refunds r where r.order_id = orders.id and r.status = 'failed' order by r.id desc limit 1) as error`, [NEXT_TRY.length]);
  for (const o of stuck) {
    await log(query, o.id, "The refund could not be sent automatically. Please send it yourself.");
    mail.refundStuck(await getOrder(o.number), o.error);
  }
}

/* Write down what Razorpay says about a refund, including ones made in its own dashboard */
async function recordRefund(r) {
  const status = { processed: "processed", failed: "failed" }[r.status] || "pending";
  const told = await tx(async q => {
    const [p] = await q("select id, order_id, gateway_id from payments where gateway_id = $1", [r.payment_id]);
    if (!p) return null;
    const [o] = await q("select * from orders where id = $1 for update", [p.order_id]);
    const [old] = await q("select * from refunds where payment_id = $1 and (gateway_id = $2 or (gateway_id is null and key = $3)) limit 1", [p.id, r.id, String(r.notes?.key || "")]);
    if (old && (old.status === "processed" || (old.status === status && old.gateway_id))) return null;
    const first = !old || old.status === "sending";
    const [row] = old ? await q("update refunds set gateway_id = $1, status = $2, updated_at = now() where id = $3 returning *", [r.id, status, old.id])
      : await q("insert into refunds (order_id, payment_id, gateway_id, key, amount, status, made_by) values ($1,$2,$3,$4,$5,$6,'Razorpay dashboard') returning *", [o.id, p.id, r.id, r.id, r.amount, status]);
    if (p.gateway_id === o.gateway_payment) await settle(q, o.id);
    if (status === "failed") await log(q, o.id, `The refund of ${inr(row.amount)} didn't go through. Please try again.`);
    else if (first) await log(q, o.id, `Refunded ${inr(row.amount)} through Razorpay${row.made_by === AUTO ? ", automatically" : row.made_by ? `, by ${row.made_by}` : ""}`);
    return first && status !== "failed" ? { number: o.number, amount: row.amount } : null;
  });
  if (told) mail.refundSent(await getOrder(told.number), told.amount / 100, true);
}

/* The store paid the customer back some other way: cash, UPI or a bank transfer.
   close: nothing more is owed, even if this was less than expected. */
export async function recordManualRefund(number, { amount, note = "", by = "", close = false } = {}) {
  const done = await tx(async q => {
    const [o] = await q("select * from orders where number = $1 for update", [number]);
    if (!o) throw notFound("Order");
    if (!["refund_due", "refunding"].includes(o.payment_status)) throw conflict("There is no refund due on this order");
    // one we were unsure about: the admin has seen that it went through
    const open = await q(
      `update refunds set status = 'processed', note = 'Checked by hand', updated_at = now() where order_id = $1 and status in ('sending', 'pending')
       and (payment_id is null or payment_id in (select id from payments where gateway_id = $2)) returning amount`, [o.id, o.gateway_payment]);
    let sum = open.reduce((n, r) => n + r.amount, 0);
    if (!open.length) {
      const now = await getOrder(number, q), left = (now.received - now.refunded) * 100;
      sum = amount ? amount * 100 : now.owed * 100;
      if (sum > left) throw bad(`You can refund up to ${inr(left)}`, { fields: { amount: "Too much" } });
      if (sum > 0) await q("insert into refunds (order_id, key, amount, status, note, made_by) values ($1,$2,$3,'processed',$4,$5)", [o.id, crypto.randomUUID(), sum, note, by]);
    }
    if (close) await q("update orders set refund_owed = 0 where id = $1", [o.id]); // settle() raises it to what has been given
    await settle(q, o.id);
    await log(q, o.id, `Marked as refunded: ${inr(sum)}${note ? ` (${note})` : ""}${by ? `, by ${by}` : ""}`);
    return sum;
  });
  if (done) mail.refundSent(await getOrder(number), done / 100, false);
}

/* ---------------- The minute check (see jobs.js) ---------------- */

/* One that fails doesn't hold up the others */
async function each(list, what, fn) {
  let failed = null;
  for (const x of list) try { await fn(x); } catch (e) { failed = e; console.error(`Could not ${what}:`, e.message); }
  if (failed) throw failed;
}

/* Let go of stock held by orders nobody paid for. If Razorpay can't be asked, the order waits. */
export async function releaseUnpaid() {
  const list = await query("select number from orders where status = 'pending' and expires_at < now() order by expires_at limit 50");
  await each(list, "release an unpaid order", async ({ number }) => {
    if ((await checkOrder(number)).status === "pending") await cancelOrder(number, { from: ["pending"], by: "system" });
  });
}

/* Find payments nobody told us about. Banks can approve one up to three days late,
   so orders that were cancelled unpaid are watched for four. */
export async function findPayments() {
  if (!live.razorpay) return;
  const list = await query(
    `select number from orders where gateway_order is not null and payment_status = 'unpaid' and (
       (status = 'pending' and coalesce(gateway_checked_at, created_at) < now() - interval '50 seconds')
       or (status = 'cancelled' and created_at > now() - interval '4 days' and coalesce(gateway_checked_at, created_at) < now() - interval '2 hours'))
     order by (status = 'pending') desc, gateway_checked_at nulls first limit 20`);
  await each(list, "check a payment", o => checkOrder(o.number));
}

/* Follow refunds to the end */
export async function followRefunds() {
  if (!live.razorpay) return;
  const open = await query(
    `select r.*, r.created_at < now() - interval '10 minutes' as old, p.gateway_id as payment from refunds r join payments p on p.id = r.payment_id
     where p.gateway_id like 'pay_%' and ((r.status = 'sending' and r.created_at < now() - interval '2 minutes') or (r.status = 'pending' and r.updated_at < now() - interval '1 hour'))
     order by r.updated_at limit 20`);
  await each(open, "check a refund", async r => {
    if (r.gateway_id) {
      const now = await razorpay.getRefund(r.gateway_id);
      await query("update refunds set updated_at = now() where id = $1", [r.id]);
      return recordRefund(now);
    }
    const list = await razorpay.paymentRefunds(r.payment);
    // refunds from before we kept records have no key, so they are matched by amount
    const found = list.find(x => x.notes?.key === r.key) || (r.key.startsWith("before-records-") && list.find(x => x.amount === r.amount));
    if (found) await recordRefund({ ...found, payment_id: r.payment, notes: { key: r.key } });
    else if (r.old) await failRefund(r.key, "Razorpay has no record of it, so it's safe to send again");
  });
}

export async function retryEvents() {
  if (!live.razorpay) return;
  for (const e of await query("select id from gateway_events where status = 'new' and received_at < now() - interval '30 seconds' order by received_at limit 20")) await handleEvent(e.id);
  await query("delete from gateway_events where status = 'done' and received_at < now() - interval '90 days'");
}
