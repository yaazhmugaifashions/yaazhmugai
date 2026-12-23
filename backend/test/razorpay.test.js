/* The Razorpay flow, with Razorpay itself replaced by a stand-in that records calls */

Object.assign(process.env, { NODE_ENV: "test", RAZORPAY_KEY_ID: "rzp_test_abc", RAZORPAY_KEY_SECRET: "key-secret", RAZORPAY_WEBHOOK_SECRET: "hook-secret", ORDER_ALERT_EMAIL: "alerts@example.com" });

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const { connect, disconnect, migrate, query } = await import("../src/db.js");
const { seed } = await import("../src/seed.js");
const { saveAdmin } = await import("../src/auth.js");
const { createApp } = await import("../src/app.js");
const { releaseUnpaid, findPayments, followRefunds, retryEvents, sendDueRefunds } = await import("../src/payments.js");
const { saveSettings } = await import("../src/catalogue.js");
const { outbox } = await import("../src/mail.js");

const sign = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");
const realFetch = globalThis.fetch;
const pay = {}, refunds = {}; // id -> what Razorpay knows
let calls = [], balance = null, refundAnswer, down = false, buyers = 0, made = 0, server, base, piece, cookie;

globalThis.fetch = async (url, opt = {}) => {
  if (!String(url).startsWith("https://api.razorpay.com/v1")) return realFetch(url, opt);
  const path = String(url).slice(27), body = opt.body && JSON.parse(opt.body);
  calls.push(`${opt.method} ${path}`);
  if (down) throw new Error("Razorpay is down");
  const answer = (data, status = 200) => new Response(JSON.stringify(data), { status });
  if (path === "/balance") return balance === null ? answer({ error: {} }, 400) : answer({ balance, refund_credits: 0 });
  if (path === "/orders") return answer({ id: "order_" + ++made, amount: body.amount });
  if (path.endsWith("/refund")) return refundAnswer(body, path.split("/")[2], opt.headers["X-Refund-Idempotency"]);
  if (path.endsWith("/refunds")) return answer({ items: Object.values(refunds).filter(r => r.payment_id === path.split("/")[2]) });
  if (path.startsWith("/refunds/")) return answer(refunds[path.split("/")[2]]);
  if (path.startsWith("/orders/")) return answer({ items: Object.values(pay).filter(p => p.order_id === path.split("/")[2]) });
  const p = pay[path.split("/")[2]];
  if (path.endsWith("/capture")) {
    if (p.status !== "authorized") return answer({ error: { description: "This payment has already been captured" } }, 400);
    p.status = "captured";
  }
  return answer(p);
};

const send = async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body && (typeof body === "string" ? body : JSON.stringify(body)) });
  return { status: res.status, body: await res.json(), cookie: res.headers.get("set-cookie") };
};
const admin = (method, path, body) => send(method, "/api/admin" + path, body, { cookie });
const token = o => ({ "x-order-token": o.token });

const give = (status = "processed") => (b, payment_id) => { const id = "rfnd_" + (Object.keys(refunds).length + 1); refunds[id] = { id, payment_id, amount: b.amount, notes: b.notes, status }; return new Response(JSON.stringify(refunds[id])); };
const orderNow = async o => (await admin("GET", `/orders/${o.id}`)).body;
const event = (type, entity, kind = "payment", id = crypto.randomUUID()) => { const body = JSON.stringify({ event: type, payload: { [kind]: { entity } } }); return send("POST", "/api/webhooks/razorpay", body, { "x-razorpay-signature": sign("hook-secret", body), "x-razorpay-event-id": id }); };

/* Place an online order and open its payment. Each buyer is a different person. */
async function start(qty = 1) {
  const n = ++buyers;
  const { body: o, status } = await send("POST", "/api/orders", {
    clientKey: crypto.randomUUID(), email: `a${n}@example.com`, phone: String(9000000000 + n), gift: "", speed: "standard", payment: "online", coupon: null, expectedTotal: 6490 * qty,
    address: { name: "Anu", phone: "9876543210", line1: "1 Road", city: "Salem", state: "Tamil Nadu", pin: "636001" },
    items: [{ id: piece.id, colorId: piece.colors[0].id, size: "Free Size", qty }],
  });
  assert.equal(status, 201, JSON.stringify(o));
  const { body: p } = await send("POST", `/api/orders/${o.id}/pay`, {}, token(o));
  return { o, p };
}
const add = (id, order_id, over = {}) => (pay[id] = { id, order_id, amount: 649000, currency: "INR", status: "captured", ...over });
const confirm = (o, p, id, signature = sign("key-secret", `${p.orderId}|${id}`)) => send("POST", `/api/orders/${o.id}/pay/confirm`, { paymentId: id, signature }, token(o));
const hook = (id, secret = "hook-secret") => { const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: pay[id] } } }); return send("POST", "/api/webhooks/razorpay", body, { "x-razorpay-signature": sign(secret, body) }); };

before(async () => {
  await connect(); await migrate(); await seed();
  await query("update product_variants set stock = 50");
  await saveAdmin("owner@example.com", "a-test-password");
  await saveSettings({ autoRefund: false }); // refunds by hand first; the automatic ones have their own tests at the end
  server = createApp().listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://localhost:${server.address().port}`;
  piece = (await send("GET", "/api/store")).body.products.find(p => p.slug === "dusk-silk-co-ord");
  cookie = (await send("POST", "/api/auth/login", { email: "owner@example.com", password: "a-test-password" })).cookie.split(";")[0];
});
after(async () => { server.closeAllConnections(); server.close(); await disconnect(); });

test("a signed payment confirms the order, capturing it if needed", async () => {
  const { o, p } = await start();
  assert.deepEqual([p.mode, p.key, p.amount], ["razorpay", "rzp_test_abc", 649000]);
  assert.equal((await send("POST", `/api/orders/${o.id}/pay`, {}, token(o))).body.orderId, p.orderId, "opening it again reuses the payment");
  add("pay_one1", p.orderId, { status: "authorized" });
  assert.equal((await confirm(o, p, "pay_one1", "0".repeat(64))).status, 400, "forged signature");
  assert.equal((await send("POST", `/api/orders/${o.id}/pay/test`, {}, token(o))).status, 404, "no pretend payments once Razorpay is on");
  const r = await confirm(o, p, "pay_one1");
  assert.equal(r.body.status, "confirmed", JSON.stringify(r.body));
  assert.ok(calls.includes("POST /payments/pay_one1/capture"));
});

test("a payment for the wrong amount doesn't count", async () => {
  const { o, p } = await start();
  add("pay_low1", p.orderId, { amount: 100 });
  assert.equal((await confirm(o, p, "pay_low1")).status, 400);
  assert.equal((await send("GET", `/api/orders/${o.id}`, null, token(o))).body.status, "pending");
});

test("the webhook confirms an order on its own, once, and only when signed", async () => {
  const { o, p } = await start();
  add("pay_hook1", p.orderId);
  assert.equal((await hook("pay_hook1", "wrong")).status, 400);
  assert.equal((await hook("pay_hook1")).status, 200);
  assert.equal((await hook("pay_hook1")).status, 200);
  assert.equal((await query("select count(*)::int as n from order_events e join orders o on o.id = e.order_id where o.number = $1 and text = 'Payment received'", [o.id]))[0].n, 1);
});

test("an expired order that was in fact paid is kept", async () => {
  const { o, p } = await start();
  add("pay_late1", p.orderId);
  await query("update orders set expires_at = now() - interval '1 minute' where number = $1", [o.id]);
  await releaseUnpaid();
  assert.equal((await send("GET", `/api/orders/${o.id}`, null, token(o))).body.status, "confirmed");
});

test("refunds go out once, and an unclear answer is never retried blindly", async () => {
  const paid = async id => {
    const { o, p } = await start();
    add(id, p.orderId); await confirm(o, p, id);
    await admin("POST", `/orders/${o.id}/cancel`);
    return o;
  };
  const sent = id => calls.filter(c => c === `POST /payments/${id}/refund`).length;

  let o = await paid("pay_ref1");
  refundAnswer = () => new Response(JSON.stringify({ error: { description: "Not enough balance" } }), { status: 400 });
  assert.match((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).body.error, /Not enough balance/);
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 9999 })).status, 400);
  refundAnswer = give();
  const both = await Promise.all([1, 2].map(() => admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })));
  assert.deepEqual(both.map(r => r.status).sort(), [200, 409]);
  assert.equal(sent("pay_ref1"), 2, "one refused, one sent");

  o = await paid("pay_ref2");
  refundAnswer = () => { throw new Error("connection lost"); };
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).status, 502);
  assert.equal((await admin("GET", `/orders/${o.id}`)).body.payment_status, "refunding");
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).status, 409);
  assert.equal(sent("pay_ref2"), 1);
  assert.equal((await admin("POST", `/orders/${o.id}/refunded`)).body.payment_status, "refunded");
});

test("a refusal without a reason is explained, and the balance can be seen first", async () => {
  const { o, p } = await start();
  add("pay_why1", p.orderId, { fee: 15316 }); await confirm(o, p, "pay_why1");
  const refund = async () => (await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).body.error;
  refundAnswer = () => new Response(JSON.stringify({ error: { description: "invalid request sent" } }), { status: 400 });
  assert.deepEqual((await admin("GET", "/payments/balance")).body, { balance: null, credits: null });
  assert.match(await refund(), /gave no reason, and your balance couldn't be checked/);
  balance = 633684;
  assert.deepEqual((await admin("GET", "/payments/balance")).body, { balance: 6336.84, credits: 0 });
  assert.match(await refund(), /balance is too low. It has ₹6,336.84, and this refund needs ₹6,490, so it is ₹153.16 short/);
  const now = await orderNow(o);
  assert.match(now.refunds[0].error, /too low/);
  assert.deepEqual([now.payment_status, now.payments[0].fee], ["paid", 153.16]);
  balance = 900000;
  assert.match(await refund(), /balance of ₹9,000 is enough. Look at payment pay_why1/);
  assert.equal((await send("GET", "/api/admin/payments/balance")).status, 401);
  balance = null;
});

/* ---------------- When things go wrong ---------------- */

const paidOrder = async (id, qty = 1) => { const { o, p } = await start(qty); add(id, p.orderId, { amount: 649000 * qty }); assert.equal((await confirm(o, p, id)).status, 200); return { o, p }; };

test("the browser and Razorpay's message can both take an approved payment at once", async () => {
  const { o, p } = await start();
  add("pay_race1", p.orderId, { status: "authorized", method: "card", card: { network: "Visa", last4: "1111" }, fee: 15316 });
  const both = await Promise.all([confirm(o, p, "pay_race1"), event("payment.authorized", { id: "pay_race1" })]);
  assert.deepEqual(both.map(r => r.status), [200, 200]);
  const now = await orderNow(o);
  assert.equal(now.status, "confirmed");
  assert.deepEqual(now.payments.map(x => [x.ref, x.status, x.amount, x.method, x.fee]), [["pay_race1", "captured", 6490, "Card, Visa, ending 1111", 153.16]]);
});

test("a wrong amount is never taken from the bank", async () => {
  const { o, p } = await start();
  add("pay_low2", p.orderId, { amount: 100, status: "authorized" });
  await confirm(o, p, "pay_low2");
  assert.ok(!calls.includes("POST /payments/pay_low2/capture"));
  assert.equal((await orderNow(o)).status, "pending");
});

test("a second payment for one order is kept apart and can be given back", async () => {
  const { o, p } = await paidOrder("pay_two1");
  add("pay_two2", p.orderId);
  await event("payment.captured", pay.pay_two2);
  let now = await orderNow(o);
  assert.equal(now.payment_status, "paid");
  const second = now.payments.find(x => x.ref === "pay_two2");
  assert.equal(second.problem, "duplicate");
  let view = (await admin("GET", "/payments/overview")).body;
  assert.ok(view.todo.odd.some(x => x.id === second.id && x.amount === 6490));
  refundAnswer = give();
  view = (await admin("POST", `/payments/${second.id}/refund`, { amount: 6490 })).body;
  assert.ok(!view.todo.odd.some(x => x.id === second.id));
  now = await orderNow(o);
  assert.equal(now.payment_status, "paid", "the order's own payment is untouched");
  assert.equal(now.refunded, 0);
});

test("a message is handled once, and old news never undoes a payment", async () => {
  const { o } = await paidOrder("pay_old1");
  const id = crypto.randomUUID();
  await event("payment.captured", { id: "pay_old1" }, "payment", id);
  const before = calls.length;
  assert.equal((await event("payment.captured", { id: "pay_old1" }, "payment", id)).status, 200);
  assert.equal(calls.length, before, "the repeat asks Razorpay nothing");
  pay.pay_old1.status = "failed";
  await event("payment.failed", { id: "pay_old1" });
  const now = await orderNow(o);
  assert.deepEqual([now.status, now.payment_status, now.payments[0].status], ["confirmed", "paid", "captured"]);
});

test("a message that arrives while Razorpay can't be read is kept and handled later", async () => {
  const { o, p } = await start();
  add("pay_later1", p.orderId);
  down = true;
  assert.equal((await event("payment.captured", { id: "pay_later1" })).status, 200);
  assert.equal((await orderNow(o)).status, "pending");
  down = false;
  await query("update gateway_events set received_at = now() - interval '1 minute'");
  await retryEvents();
  assert.equal((await orderNow(o)).status, "confirmed");
});

test("a failed attempt is recorded with its reason, and the shopper can still pay", async () => {
  const { o, p } = await start();
  add("pay_fail1", p.orderId, { status: "failed", method: "upi", error_description: "Payment was declined by the bank" });
  assert.equal((await confirm(o, p, "pay_fail1")).status, 400);
  add("pay_fail2", p.orderId, { method: "upi" });
  const after = await send("POST", `/api/orders/${o.id}/pay/check`, {}, token(o));
  assert.equal(after.body.status, "confirmed", "closing the window looks for the payment");
  assert.match((await admin("GET", "/payments?show=failed")).body.list.find(x => x.ref === "pay_fail1").error, /declined/);
});

test("paying again first looks for an earlier payment that went through", async () => {
  const { o, p } = await start();
  add("pay_retry1", p.orderId);
  assert.equal((await send("POST", `/api/orders/${o.id}/pay`, {}, token(o))).body.mode, "done");
  assert.equal((await orderNow(o)).status, "confirmed");
});

test("money that reached us unseen is found, before and after cancelling", async () => {
  let { o, p } = await start();
  add("pay_lost1", p.orderId);
  await query("update orders set created_at = now() - interval '2 minutes' where number = $1", [o.id]);
  await findPayments();
  assert.equal((await orderNow(o)).status, "confirmed", "nobody told us, the minute check found it");

  ({ o, p } = await start());
  add("pay_lost2", p.orderId);
  assert.equal((await send("POST", `/api/orders/${o.id}/cancel`, {}, token(o))).body.paymentStatus, "refund_due", "paid, then cancelled by the shopper");

  ({ o, p } = await start());
  assert.equal((await send("POST", `/api/orders/${o.id}/cancel`, {}, token(o))).body.paymentStatus, "unpaid");
  add("pay_lost3", p.orderId, { status: "authorized" });
  await query("update orders set gateway_checked_at = now() - interval '3 hours' where number = $1", [o.id]);
  await findPayments();
  assert.ok(!calls.includes("POST /payments/pay_lost3/capture"), "not taken for a cancelled order");
  assert.equal((await orderNow(o)).payment_status, "unpaid");
  pay.pay_lost3.status = "captured";
  await query("update orders set gateway_checked_at = now() - interval '3 hours' where number = $1", [o.id]);
  await findPayments();
  assert.equal((await orderNow(o)).payment_status, "refund_due");
});

test("an unpaid order waits while Razorpay can't be asked", async () => {
  const { o } = await start();
  await query("update orders set expires_at = now() - interval '1 minute' where number = $1", [o.id]);
  down = true;
  await assert.rejects(releaseUnpaid());
  assert.equal((await orderNow(o)).status, "pending");
  down = false;
  await releaseUnpaid();
  assert.equal((await orderNow(o)).status, "cancelled");
});

test("a refund whose answer was lost is found again, or put back to be sent", async () => {
  const cut = async id => {
    const { o } = await paidOrder(id);
    await admin("POST", `/orders/${o.id}/cancel`);
    return o;
  };
  let o = await cut("pay_gone1");
  refundAnswer = (b, id) => { give()(b, id); throw new Error("connection lost"); }; // it did go through
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).status, 502);
  await query("update refunds set created_at = now() - interval '3 minutes' where status = 'sending'");
  await followRefunds();
  assert.equal((await orderNow(o)).payment_status, "refunded");

  o = await cut("pay_gone2");
  refundAnswer = () => { throw new Error("connection lost"); }; // it never arrived
  await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 });
  await query("update refunds set created_at = now() - interval '3 minutes' where status = 'sending'");
  await followRefunds();
  assert.equal((await orderNow(o)).payment_status, "refunding", "too soon to be sure");
  await query("update refunds set created_at = now() - interval '11 minutes' where status = 'sending'");
  await followRefunds();
  const now = await orderNow(o);
  assert.equal(now.payment_status, "refund_due");
  assert.equal(now.refunds[0].status, "failed");
  assert.equal(now.canRefundOnline, true);
});

test("part of a payment can be refunded, never more than was paid, and a repeat counts once", async () => {
  const { o } = await paidOrder("pay_part1");
  refundAnswer = give();
  const key = "dialog-key-0001";
  const twice = await Promise.all([1, 2].map(() => admin("POST", `/orders/${o.id}/refund`, { amount: 490, key })));
  assert.deepEqual(twice.map(r => r.status).sort(), [200, 409]);
  let now = await orderNow(o);
  assert.deepEqual([now.payment_status, now.refunded, now.toRefund], ["paid", 490, 6000]);
  assert.ok(outbox.some(m => m.subject.includes(o.id) && /refunded ₹490/.test(m.text)));
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6001 })).status, 400);
  await admin("POST", `/orders/${o.id}/cancel`);
  assert.equal((await orderNow(o)).payment_status, "refund_due");
  assert.equal((await admin("POST", `/orders/${o.id}/refunded`, { amount: 6000, note: "Bank transfer" })).body.payment_status, "refunded");
  now = await orderNow(o);
  assert.deepEqual([now.refunded, now.toRefund, now.canRefundOnline], [6490, 0, false]);
});

test("a refund that Razorpay is still sending, and one made in its dashboard, are followed", async () => {
  let { o } = await paidOrder("pay_slow1");
  await admin("POST", `/orders/${o.id}/cancel`);
  refundAnswer = give("pending");
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).body.payment_status, "refunding");
  const slow = Object.values(refunds).find(r => r.payment_id === "pay_slow1");
  slow.status = "failed";
  await event("refund.failed", slow, "refund");
  assert.equal((await orderNow(o)).payment_status, "refund_due");
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).body.payment_status, "refunding", "it can be sent again");
  const again = Object.values(refunds).filter(r => r.payment_id === "pay_slow1").at(-1);
  again.status = "processed";
  await event("refund.processed", again, "refund");
  assert.equal((await orderNow(o)).payment_status, "refunded");

  ({ o } = await paidOrder("pay_dash1"));
  refunds.rfnd_dash = { id: "rfnd_dash", payment_id: "pay_dash1", amount: 649000, status: "processed", notes: [] };
  await event("refund.processed", refunds.rfnd_dash, "refund");
  const now = await orderNow(o);
  assert.deepEqual([now.payment_status, now.refunds[0].by], ["refunded", "Razorpay dashboard"]);
});

test("one shopper can't hold all the stock with unpaid orders", async () => {
  const place = () => send("POST", "/api/orders", {
    clientKey: crypto.randomUUID(), email: "holder@example.com", phone: "9111111111", gift: "", speed: "standard", payment: "online", coupon: null, expectedTotal: 6490,
    address: { name: "Anu", phone: "9876543210", line1: "1 Road", city: "Salem", state: "Tamil Nadu", pin: "636001" }, items: [{ id: piece.id, colorId: piece.colors[0].id, size: "Free Size", qty: 1 }],
  });
  const got = []; for (let i = 0; i < 5; i++) got.push((await place()).status);
  assert.deepEqual(got, [201, 201, 201, 201, 409]);
});

test("the admin Payments page adds up, and only admins see it", async () => {
  for (const path of ["/payments", "/payments/overview", "/payments/export.csv", "/activity"]) assert.equal((await send("GET", "/api/admin" + path).catch(() => ({ status: 401 }))).status, 401, path);
  for (const show of ["in", "failed", "refunds", "cod"]) assert.equal((await admin("GET", `/payments?show=${show}&q=anu`)).status, 200, show);
  assert.equal((await admin("GET", "/payments?show=constructor")).status, 404);
  const { money, link } = (await admin("GET", "/payments/overview")).body;
  const [sum] = await query("select sum(amount) filter (where problem = '' and status = 'captured')::float / 100 as received from payments");
  assert.equal(money.received, sum.received);
  assert.deepEqual([link.mode, link.connected, link.webhook], ["trial", true, true]);
  assert.doesNotMatch(JSON.stringify(link), /key-secret|hook-secret/);
  const log = (await admin("GET", "/activity")).body.list.map(x => x.action).join("\n");
  assert.match(log, /Signed in/);
  assert.match(log, /Refunded ₹490 on YM\w+ through Razorpay/);
});

/* ---------------- Cancelling, with refunds that send themselves ---------------- */

const cancel = (o, body) => send("POST", `/api/orders/${o.id}/cancel`, body, token(o));
const refundCalls = id => calls.filter(c => c === `POST /payments/${id}/refund`).length;
const stockNow = async () => (await query("select stock from product_variants where product_id = $1 order by id limit 1", [piece.id]))[0].stock;
const tryNow = async o => { await query("update orders set refund_next_at = now() - interval '1 second' where number = $1", [o.id]); return sendDueRefunds().catch(() => {}); };
const refuse = () => new Response(JSON.stringify({ error: { description: "Not enough balance" } }), { status: 400 });

test("cancelling a paid order sends all of the money back at once, and only once", async () => {
  await saveSettings({ autoRefund: true });
  refundAnswer = give();
  const { o } = await paidOrder("pay_auto1");
  const before = await stockNow();
  const all = await Promise.all([1, 2, 3].map(() => cancel(o, { reason: "Wrong size" })));
  assert.deepEqual(all.map(r => r.status).sort(), [200, 409, 409]);
  const { body } = all.find(r => r.status === 200);
  assert.deepEqual([body.status, body.paymentStatus, body.refunded, body.canCancel, body.cancelledBy, body.cancelReason], ["cancelled", "refunded", 6490, false, "customer", "Wrong size"]);
  assert.deepEqual(body.refunds.map(r => [r.amount, r.sent, r.byHand]), [[6490, true, false]]);
  assert.equal(refundCalls("pay_auto1"), 1);
  assert.equal(await stockNow(), before + 1, "the piece is back in stock once");
  const mails = outbox.filter(m => m.subject.includes(o.id)).map(m => `${m.to}: ${m.subject}`);
  assert.equal(mails.filter(m => /was cancelled$/.test(m)).length, 1);
  assert.equal(mails.filter(m => /Your refund for order/.test(m)).length, 1);
  assert.ok(mails.some(m => m.startsWith("alerts@example.com") && /don't pack it/.test(m)));
  const now = await orderNow(o);
  assert.ok(now.events.some(e => e.text === "Cancelled by the customer: Wrong size") && now.events.some(e => /Refunded ₹6,490 through Razorpay, automatically/.test(e.text)));
  assert.doesNotMatch(JSON.stringify(now), /money_back|access_token/);
});

test("only the buyer can cancel, and not once the order is packed", async () => {
  const { o } = await paidOrder("pay_auto2");
  assert.equal((await send("POST", `/api/orders/${o.id}/cancel`, {})).status, 404);
  assert.equal((await send("POST", `/api/orders/${o.id}/cancel`, {}, { "x-order-token": "guess" })).status, 404);
  assert.equal((await cancel(o, { reason: "x".repeat(301) })).status, 400);
  await admin("POST", `/orders/${o.id}/status`, { status: "packed" });
  assert.equal((await cancel(o)).status, 409);
  assert.equal(refundCalls("pay_auto2"), 0);
  const now = (await admin("POST", `/orders/${o.id}/cancel`, { reason: "Damaged in our shop" })).body;
  assert.deepEqual([now.status, now.payment_status, now.cancelled_by], ["cancelled", "refunded", "store"]);
  assert.ok(outbox.some(m => m.subject.includes(o.id) && /Reason: Damaged in our shop/.test(m.text)));
});

test("a refused refund is tried again later, not before its time, and two checks at once send one", async () => {
  const { o } = await paidOrder("pay_auto3");
  refundAnswer = refuse;
  assert.deepEqual([(await cancel(o)).body.status, (await orderNow(o)).payment_status], ["cancelled", "refund_due"]);
  refundAnswer = give();
  await sendDueRefunds();
  assert.equal(refundCalls("pay_auto3"), 1, "too soon");
  await query("update orders set refund_next_at = now() - interval '1 second' where number = $1", [o.id]);
  await Promise.all([sendDueRefunds(), sendDueRefunds(), sendDueRefunds()]);
  assert.equal(refundCalls("pay_auto3"), 2);
  assert.equal((await orderNow(o)).payment_status, "refunded");
});

test("if Razorpay is down, the order is still cancelled and the money follows", async () => {
  const { o } = await paidOrder("pay_auto4");
  down = true;
  const r = await cancel(o);
  assert.deepEqual([r.status, r.body.status, r.body.paymentStatus], [200, "cancelled", "refund_due"]);
  down = false; refundAnswer = give();
  await tryNow(o);
  assert.equal((await orderNow(o)).payment_status, "refunded");
});

test("a refund whose answer was lost isn't sent again until Razorpay has been asked", async () => {
  const { o } = await paidOrder("pay_auto5");
  refundAnswer = (b, id) => { give()(b, id); throw new Error("connection lost"); }; // it did go through
  assert.equal((await cancel(o)).body.paymentStatus, "refunding");
  refundAnswer = give();
  await tryNow(o);
  assert.equal(refundCalls("pay_auto5"), 1);
  await query("update refunds set created_at = now() - interval '3 minutes' where status = 'sending'");
  await followRefunds();
  assert.equal((await orderNow(o)).payment_status, "refunded");
  assert.equal(refundCalls("pay_auto5"), 1);
});

test("a refund already made in Razorpay's dashboard is found instead of being sent twice", async () => {
  const { o } = await paidOrder("pay_auto6");
  refunds.rfnd_seen = { id: "rfnd_seen", payment_id: "pay_auto6", amount: 649000, status: "processed", notes: [] };
  refundAnswer = give();
  assert.equal((await cancel(o)).body.paymentStatus, "refunded");
  assert.equal(refundCalls("pay_auto6"), 0);
});

test("money already given back is taken off an automatic refund", async () => {
  const { o } = await paidOrder("pay_auto7");
  refundAnswer = give();
  await admin("POST", `/orders/${o.id}/refund`, { amount: 490 });
  const { body } = await cancel(o);
  assert.deepEqual(body.refunds.map(r => r.amount), [490, 6000]);
  assert.deepEqual([body.paymentStatus, body.refunded], ["refunded", 6490]);
});

test("after the last try the store is told, once, and can still send it", async () => {
  const { o } = await paidOrder("pay_auto8");
  refundAnswer = refuse;
  await cancel(o);
  for (let i = 0; i < 8; i++) await tryNow(o);
  assert.equal(refundCalls("pay_auto8"), 5);
  const mails = outbox.filter(m => m.subject === `Please refund order ${o.id}`);
  assert.equal(mails.length, 1);
  assert.match(mails[0].text, /Not enough balance/);
  refundAnswer = give();
  assert.equal((await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).body.payment_status, "refunded");
});

test("money that arrives after cancelling goes back by itself", async () => {
  const { o, p } = await start();
  assert.equal((await cancel(o)).body.paymentStatus, "unpaid");
  add("pay_auto9", p.orderId);
  await event("payment.captured", { id: "pay_auto9" });
  assert.equal((await orderNow(o)).payment_status, "refund_due");
  refundAnswer = give();
  await sendDueRefunds();
  assert.equal((await orderNow(o)).payment_status, "refunded");
});

test("orders cancelled while automatic refunds were off are left to the store", async () => {
  await saveSettings({ autoRefund: false });
  const { o } = await paidOrder("pay_auto10");
  assert.equal((await cancel(o)).body.paymentStatus, "refund_due");
  await saveSettings({ autoRefund: true });
  await tryNow(o);
  assert.deepEqual([(await orderNow(o)).payment_status, refundCalls("pay_auto10")], ["refund_due", 0]);
});

/* ---------------- Some of the pieces ---------------- */

const refundsOf = id => Object.values(refunds).filter(r => r.payment_id === id).map(r => r.amount);

test("cancelling some pieces sends back what they cost, and no more", async () => {
  await saveSettings({ autoRefund: true });
  refundAnswer = give();
  const { o } = await paidOrder("pay_bit1", 3), line = o.items[0].line;
  let now = (await cancel(o, { items: [{ id: line, qty: 1 }], reason: "Ordered by mistake" })).body;
  assert.deepEqual([now.status, now.paymentStatus, now.refunded, now.refundDue, now.items[0].toSend], ["confirmed", "paid", 6490, 0, 2]);
  assert.deepEqual(refundsOf("pay_bit1"), [649000]);
  assert.ok(outbox.some(m => m.to === "alerts@example.com" && m.subject.includes(o.id) && /some pieces were cancelled/.test(m.subject)));
  // two at once: one may find the other's refund still being sent, and the minute check finishes it
  await Promise.all([admin("POST", `/orders/${o.id}/cancel`, { items: [{ id: line, qty: 1 }] }), admin("POST", `/orders/${o.id}/cancel`, { items: [{ id: line, qty: 1 }] })]);
  await tryNow(o);
  now = await orderNow(o);
  assert.deepEqual([now.status, now.payment_status, now.refunded], ["cancelled", "refunded", 19470]);
  assert.equal(refundsOf("pay_bit1").reduce((n, x) => n + x, 0), 1947000);
});

test("a refund for one piece that Razorpay refuses is tried again for the same amount", async () => {
  const { o } = await paidOrder("pay_bit2", 2);
  refundAnswer = refuse;
  const now = (await cancel(o, { items: [{ id: o.items[0].line, qty: 1 }] })).body;
  assert.deepEqual([now.status, now.paymentStatus, now.refundDue], ["confirmed", "refund_due", 6490]);
  refundAnswer = give();
  await tryNow(o);
  assert.deepEqual([(await orderNow(o)).payment_status, refundsOf("pay_bit2")], ["paid", [649000]]);
});

test("money for a returned piece waits for the store, and only that much is owed", async () => {
  const { o } = await paidOrder("pay_bit3", 2), line = o.items[0].line;
  let now = (await admin("POST", `/orders/${o.id}/parcels`, { items: [{ id: line, qty: 2 }] })).body;
  await admin("POST", `/orders/${o.id}/parcels/${now.parcels[0].id}/status`, { status: "delivered" });
  const asked = (await send("POST", `/api/orders/${o.id}/returns`, { items: [{ id: line, qty: 1 }], kind: "size" }, token(o))).body;
  const back = asked.returns[0].id;
  await admin("POST", `/orders/${o.id}/returns/${back}/answer`, { approve: true });
  now = (await admin("POST", `/orders/${o.id}/returns/${back}/receive`, { items: [{ id: line, qty: 1, putBack: 1 }], amount: 6490 })).body;
  assert.deepEqual([now.status, now.payment_status, now.owed], ["delivered", "refund_due", 6490], JSON.stringify(now.error));
  await tryNow(o);
  assert.equal(refundCalls("pay_bit3"), 0, "never by itself");
  now = (await admin("POST", `/orders/${o.id}/refund`, { amount: 6490 })).body;
  assert.deepEqual([now.payment_status, now.refunded], ["paid", 6490]);
});

test("the invoice follows a split order with a cancelled piece", async () => {
  refundAnswer = give();
  const { o } = await paidOrder("pay_bit4", 3), line = o.items[0].line;
  await cancel(o, { items: [{ id: line, qty: 1 }] });
  await admin("POST", `/orders/${o.id}/parcels`, { items: [{ id: line, qty: 1 }] });
  const r = await fetch(`${base}/api/orders/${o.id}/invoice`, { headers: token(o) });
  assert.deepEqual([r.status, r.headers.get("content-type"), (await orderNow(o)).status], [200, "application/pdf", "part_shipped"]);
  assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0, 4).toString(), "%PDF");
});
