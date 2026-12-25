/* Orders that go out in several parcels, and pieces that are cancelled or returned by themselves */

Object.assign(process.env, { NODE_ENV: "test", RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "", RAZORPAY_WEBHOOK_SECRET: "" });

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const { connect, disconnect, migrate, query } = await import("../src/db.js");
const { seed } = await import("../src/seed.js");
const { saveAdmin } = await import("../src/auth.js");
const { createApp } = await import("../src/app.js");
const { outbox } = await import("../src/mail.js");
const { comboOffer, shareDiscount, worth } = await import("../src/orders.js");

let server, base, cookie, silk, kurti, buyers = 0;
const send = async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json(), cookie: res.headers.get("set-cookie") };
};
const admin = async (method, path, body, want = 200) => {
  const r = await send(method, "/api/admin" + path, body, { cookie });
  assert.equal(r.status, want, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
};
const shopper = async (o, method, path, body, want = 200) => {
  const r = await send(method, `/api/orders/${o.id}${path}`, body, { "x-order-token": o.token });
  assert.equal(r.status, want, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
};
const full = o => admin("GET", `/orders/${o.id}`);
const stock = async i => (await query("select stock from product_variants where id = $1", [i.variant_id]))[0].stock;
const settings = async over => { const { settings: s } = await admin("GET", "/options"); await admin("PUT", "/settings", { ...s, ...over }); return () => admin("PUT", "/settings", s); };
const lastMail = o => outbox.filter(m => m.to === o.email).at(-1);
const days = (o, n) => query("update shipments set delivered_at = delivered_at - make_interval(days => $2) where order_id = (select id from orders where number = $1)", [o.id, n]);

/* 2 co-ords at 6490 and 3 kurtis at 899 (15,677), unless told otherwise */
async function place({ payment = "online", coupon = null, qty = [2, 3], speed = "standard" } = {}) {
  const line = (p, n) => ({ id: p.id, colorId: p.colors[0].id, size: p.sizes[0], length: p.lengths?.[0] ?? null, feeding: p.feeding ? "none" : null, qty: n });
  const items = [line(silk, qty[0]), line(kurti, qty[1])].filter(i => i.qty);
  const subtotal = qty[0] * 6490 + qty[1] * 899;
  const discount = coupon === "FIRSTBUD" ? Math.round(subtotal * 0.15) : coupon === "FESTIVE400" ? 400 : 0;
  const n = ++buyers, email = `b${n}@example.com`;
  const r = await send("POST", "/api/orders", {
    clientKey: crypto.randomUUID(), email, phone: String(9000000000 + n), gift: "", speed, payment, coupon, items,
    expectedTotal: subtotal - discount + (subtotal >= 2999 ? 0 : 99) + (speed === "express" ? 199 : 0) + (payment === "cod" ? 49 : 0),
    address: { name: "Anu", phone: "9876543210", line1: "1 Road", city: "Salem", state: "Tamil Nadu", pin: "636001" },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return payment === "online" ? shopper(r.body, "POST", "/pay/test") : r.body;
}
const pieces = (o, ...qty) => o.items.map((i, n) => ({ id: i.line ?? i.id, qty: qty[n] || 0 })).filter(i => i.qty);
const ship = (o, items) => admin("POST", `/orders/${o.id}/parcels`, { items, courier: "DTDC", trackingNumber: "D" + buyers }, 201);
const mark = (o, p, status, want) => admin("POST", `/orders/${o.id}/parcels/${p.id}/status`, { status }, want);
const deliver = async (o, items) => { const f = await ship(o, items); return mark(o, f.parcels.at(-1), "delivered"); };
const receive = (o, r, body, want) => admin("POST", `/orders/${o.id}/returns/${r.id}/receive`, body, want);

before(async () => {
  await connect(); await migrate(); await seed();
  await query("update product_variants set stock = 5000");
  await saveAdmin("owner@example.com", "a-test-password");
  server = createApp().listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://localhost:${server.address().port}`;
  const { products } = (await send("GET", "/api/store")).body;
  silk = products.find(p => p.slug === "dusk-silk-co-ord"); kurti = products.find(p => p.slug === "dot-dobby-kurti");
  cookie = (await send("POST", "/api/auth/login", { email: "owner@example.com", password: "a-test-password" })).cookie.split(";")[0];
});
after(async () => { server.closeAllConnections(); server.close(); await disconnect(); });

test("a coupon is shared out to the rupee, and so is each line", () => {
  const lines = [{ price: 899, qty: 3 }, { price: 1333, qty: 1 }, { price: 1, qty: 7 }];
  const subtotal = 899 * 3 + 1333 + 7;
  for (const discount of [0, 1, 399, 400, 777, subtotal]) {
    const shares = shareDiscount(lines, discount, subtotal);
    assert.equal(shares.reduce((a, b) => a + b, 0), discount);
    lines.forEach((l, n) => {
      const i = { ...l, discount: shares[n] };
      assert.equal(Array.from({ length: l.qty }, (_, k) => worth(i, k, 1)).reduce((a, b) => a + b, 0), l.price * l.qty - shares[n]);
    });
  }
});

test("one order goes out in two parcels, each with its own tracking, delivery and return window", async () => {
  const o = await place();
  assert.deepEqual([o.status, o.parcels.length, o.canCancelPieces], ["confirmed", 0, true]);
  let f = await ship(o, pieces(o, 1, 2));
  assert.deepEqual([f.status, f.toSend, f.parcels[0].status, f.canEditAddress], ["part_shipped", 2, "shipped", false]);
  assert.match(lastMail(o).text, /1 x Dusk Silk Co-ord[\s\S]*2 x Dot Dobby Kurti[\s\S]*2 more pieces will follow/);
  await admin("PUT", `/orders/${o.id}/address`, { ...o.address, city: "Erode" }, 409);
  await shopper(o, "POST", "/cancel", {}, 409);
  await admin("POST", `/orders/${o.id}/parcels`, { items: pieces(o, 2) }, 409); // only one co-ord is left

  f = await mark(o, f.parcels[0], "delivered");
  assert.equal(f.status, "part_shipped", "the rest is still to be sent");
  assert.match(lastMail(o).subject, /Delivered/);
  let mine = await shopper(o, "GET", "");
  assert.deepEqual(mine.items.map(i => i.returnable), [1, 2], "what has arrived can already go back");

  f = await ship(o); // everything that is left
  assert.deepEqual([f.status, f.toSend, f.parcels.map(p => p.no)], ["shipped", 0, [1, 2]]);
  f = await admin("PUT", `/orders/${o.id}/parcels/${f.parcels[1].id}`, { courier: "Blue Dart", trackingNumber: "B9", trackingUrl: "https://example.com/B9" });
  assert.equal(f.parcels[1].trackingNumber, "B9");
  assert.equal((await admin("GET", "/orders?q=B9")).found, 1, "found by its tracking number");
  await admin("PUT", `/orders/${o.id}/parcels/${f.parcels[1].id}`, { trackingUrl: "javascript:alert(1)" }, 400);
  await days(o, 8); // the first parcel arrived eight days ago
  f = await mark(o, f.parcels[1], "delivered");
  assert.equal(f.status, "delivered");
  mine = await shopper(o, "GET", "");
  assert.deepEqual(mine.items.map(i => i.returnable), [1, 1], "only the second parcel is still inside its seven days");
});

test("single pieces are returned: asked, approved, received in part, and refunded by what was paid for them", async () => {
  const o = await place({ coupon: "FIRSTBUD" }); // 15,677 less 2,352
  let f = await deliver(o);
  const before = await Promise.all(f.items.map(stock));
  await shopper(o, "POST", "/returns", { items: pieces(o, 0, 4), kind: "size" }, 409);
  await shopper(o, "POST", "/returns", { items: pieces(o, 0, 1), kind: "damaged" }, 400); // say what is wrong
  let mine = await shopper(o, "POST", "/returns", { items: pieces(o, 1, 2), kind: "size" }, 201);
  assert.deepEqual([mine.returns[0].status, mine.items.map(i => i.returnable), mine.status], ["asked", [1, 1], "delivered"]);
  assert.match(lastMail(o).text, /asked to return/);
  assert.deepEqual([(await admin("GET", "/counts")).asked, (await admin("GET", "/orders?status=returns")).found], [1, 1]);
  await shopper(o, "POST", "/returns", { items: pieces(o, 0, 2), kind: "size" }, 409); // one is already in a return

  f = await full(o);
  const r = f.returns[0], each = worth(f.items[0], 0, 1) + worth(f.items[1], 0, 2);
  assert.deepEqual([r.suggest.goods, r.suggest.fees], [each, 0]);
  f = await admin("POST", `/orders/${o.id}/returns/${r.id}/answer`, { approve: true, message: "Pickup is on Friday" });
  assert.match(lastMail(o).text, /Pickup is on Friday/);
  assert.equal((await admin("GET", "/counts")).asked, 0);

  // one co-ord and only one of the two kurtis came, and the kurti can't be sold again
  const goods = worth(f.items[0], 0, 1) + worth(f.items[1], 0, 1);
  await receive(o, r, { items: [{ id: f.items[0].id, qty: 1, putBack: 2 }], amount: 1 }, 400);
  await receive(o, r, { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }], amount: 99999 }, 400);
  const both = await Promise.all([1, 2].map(() => send("POST", `/api/admin/orders/${o.id}/returns/${r.id}/receive`, { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }, { id: f.items[1].id, qty: 1, putBack: 0 }], amount: goods }, { cookie })));
  assert.deepEqual(both.map(x => x.status).sort(), [200, 409], "a double click counts once");
  f = await full(o);
  assert.deepEqual([f.status, f.payment_status, f.owed, f.refund_owed], ["delivered", "refund_due", goods, goods]);
  assert.deepEqual(await Promise.all(f.items.map(stock)), [before[0] + 1, before[1]]);
  const due = (await admin("GET", "/payments/overview")).todo.refunds.find(x => x.number === o.id);
  assert.equal(due.amount - due.refunded, goods, "the Payments page asks for the piece, not the whole order");

  f = await admin("POST", `/orders/${o.id}/refunded`);
  assert.deepEqual([f.payment_status, f.refunded, f.owed], ["paid", goods, 0]);
  mine = await shopper(o, "GET", "");
  assert.deepEqual(mine.items.map(i => i.returnable), [1, 2], "the kurti that never came can still be returned");

  // and later, everything else
  await shopper(o, "POST", "/returns", { items: pieces(o, 1, 2), kind: "changed" }, 201);
  f = await full(o);
  f = await receive(o, f.returns[0], { items: f.returns[0].items.map(x => ({ id: x.line, qty: x.qty, putBack: x.qty })), amount: f.returns[0].suggest.goods });
  assert.deepEqual([f.status, f.payment_status, f.refund_owed], ["returned", "refund_due", o.totals.total]);
  f = await admin("POST", `/orders/${o.id}/refunded`);
  assert.deepEqual([f.payment_status, f.refunded], ["refunded", o.totals.total], "every rupee, however it was split");
});

test("cash on delivery: each parcel collects its own share, and together they collect the total", async () => {
  const o = await place({ payment: "cod", coupon: "FESTIVE400" }); // 15,677 - 400 + 49
  let f = await ship(o, pieces(o, 1, 0));
  const first = f.parcels[0].collect;
  assert.equal(first, worth(f.items[0], 0, 1) + 49, "the fee goes with the first parcel");
  assert.ok(lastMail(o).text.includes(`₹${first.toLocaleString("en-IN")}`));
  f = await ship(o, pieces(o, 0, 3));
  f = await ship(o);
  assert.equal(f.parcels.reduce((n, p) => n + p.collect, 0), o.totals.total);
  const cash = (await admin("GET", "/payments?show=cod&q=" + o.id)).list;
  assert.deepEqual(cash.map(c => c.status), ["due", "due", "due"]);
  f = await mark(o, f.parcels[0], "delivered");
  assert.deepEqual([f.status, f.payment_status, f.received], ["shipped", "unpaid", first]);

  // the co-ord from the first parcel goes back while the others are still on the way
  await shopper(o, "POST", "/returns", { items: pieces(o, 1), kind: "size", refundTo: "not a upi" }, 400);
  await shopper(o, "POST", "/returns", { items: pieces(o, 1), kind: "size", refundTo: "anu@okbank" }, 201);
  await mark(o, f.parcels[0], "shipped", 409); // it is being returned, so it did arrive
  f = await full(o);
  assert.equal(f.returns[0].refundTo, "anu@okbank");
  f = await receive(o, f.returns[0], { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }], amount: f.returns[0].suggest.goods });
  assert.deepEqual([f.payment_status, f.owed], ["refund_due", first - 49]);
  f = await admin("POST", `/orders/${o.id}/refunded`, { note: "UPI" });
  assert.equal(f.payment_status, "unpaid", "cash for two parcels is still to come");
  f = await mark(o, f.parcels[1], "delivered");
  f = await mark(o, f.parcels[2], "delivered");
  assert.deepEqual([f.status, f.payment_status, f.received, f.refunded], ["delivered", "paid", o.totals.total, first - 49]);
});

test("a parcel that comes back can be sent again or cancelled", async () => {
  const o = await place({ payment: "cod", qty: [1, 2] });
  let f = await ship(o, pieces(o, 1));
  f = await ship(o);
  f = await mark(o, f.parcels[0], "undelivered");
  assert.deepEqual([f.status, f.toSend], ["part_shipped", 1]);
  f = await mark(o, f.parcels[1], "undelivered");
  assert.deepEqual([f.status, f.toSend, f.canEditAddress], ["packed", 3, true], "back to the start, and the address can be put right");
  f = await ship(o, pieces(o, 1));
  assert.equal(f.parcels[2].collect, 6490 + 49);
  await mark(o, f.parcels[0], "shipped", 409); // its co-ord has gone out again
  const before = await stock(f.items[1]);
  f = await admin("POST", `/orders/${o.id}/cancel`, { items: pieces(o, 0, 2) });
  assert.deepEqual([f.status, f.payable, await stock(f.items[1])], ["shipped", 6490 + 49, before + 2]);
  f = await mark(o, f.parcels[2], "delivered");
  assert.deepEqual([f.status, f.payment_status, f.received], ["delivered", "paid", 6490 + 49]);
  f = await mark(o, f.parcels[2], "shipped"); // marked by mistake
  assert.deepEqual([f.status, f.payment_status, f.delivered_at], ["shipped", "unpaid", null]);
  f = await mark(o, f.parcels[2], "removed");
  assert.deepEqual([f.status, f.toSend, f.parcels.length], ["packed", 1, 2]);

  // a whole order that never arrived, paid online
  const p = await place();
  let g = await ship(p);
  g = await mark(p, g.parcels[0], "undelivered");
  g = await admin("POST", `/orders/${p.id}/cancel`);
  assert.deepEqual([g.status, g.payment_status, g.owed], ["cancelled", "refund_due", p.totals.total]);
});

test("pieces are cancelled one by one, and the money follows", async () => {
  const o = await place({ coupon: "FESTIVE400", speed: "express" });
  let f = await full(o);
  const before = await stock(f.items[1]);
  const mine = await shopper(o, "POST", "/cancel", { items: pieces(o, 0, 1) });
  const one = worth(f.items[1], 0, 1);
  assert.deepEqual([mine.status, mine.paymentStatus, mine.refundDue, mine.items[1].cancelled], ["confirmed", "refund_due", one, 1]);
  assert.equal(await stock(f.items[1]), before + 1);
  assert.match(lastMail(o).text, /been cancelled[\s\S]*1 x Dot Dobby Kurti[\s\S]*We'll refund/);
  // it turns out another one is torn: refunded, but not for sale
  f = await admin("POST", `/orders/${o.id}/cancel`, { items: pieces(o, 0, 1), putBack: false });
  assert.equal(await stock(f.items[1]), before + 1);
  assert.equal(f.owed, worth(f.items[1], 0, 2));
  f = await admin("POST", `/orders/${o.id}/refunded`);
  assert.equal(f.payment_status, "paid");
  f = await admin("POST", `/orders/${o.id}/cancel`); // and then all of it, with its delivery fee
  assert.deepEqual([f.status, f.refund_owed, f.payment_status], ["cancelled", o.totals.total, "refund_due"]);

  const c = await place({ payment: "cod", qty: [1, 1], coupon: "FESTIVE400" });
  const less = await shopper(c, "POST", "/cancel", { items: pieces(c, 0, 1) });
  assert.deepEqual([less.paymentStatus, less.refundDue, less.totals.payable], ["unpaid", 0, c.totals.total - worth((await full(c)).items[1], 0, 1)]);
  f = await ship(c);
  assert.equal(f.parcels[0].collect, less.totals.payable);

  // an order that hasn't been paid for can only be cancelled whole
  const r = await send("POST", "/api/orders", { clientKey: crypto.randomUUID(), email: "wait@example.com", phone: "9555555555", gift: "", speed: "standard", payment: "online", expectedTotal: 12980, address: o.address,
    items: [{ id: silk.id, colorId: silk.colors[0].id, size: silk.sizes[0], qty: 2 }] });
  await shopper(r.body, "POST", "/cancel", { items: pieces(r.body, 1) }, 409);
  assert.equal((await shopper(r.body, "POST", "/cancel", { items: pieces(r.body, 2) })).status, "cancelled");
});

test("a damaged piece: delivery is given back too, or a replacement goes out free", async () => {
  const o = await place({ payment: "cod", qty: [1, 1], speed: "express" }); // 7,389 + 199 + 49
  let f = await deliver(o);
  await shopper(o, "POST", "/returns", { items: pieces(o, 1), kind: "damaged", details: "A pulled thread", wants: "replace" }, 201);
  await shopper(o, "POST", "/returns", { items: pieces(o, 0, 1), kind: "wrong", details: "Not the one I chose", refundTo: "anu@upi" }, 201);
  f = await full(o);
  const [wrong, torn] = f.returns;
  assert.deepEqual([torn.wants, wrong.suggest], ["replace", { goods: 899, fees: 248, most: 7637 }]);

  const before = await stock(f.items[0]);
  f = await receive(o, torn, { items: [{ id: f.items[0].id, qty: 1, putBack: 0 }], replace: true });
  assert.deepEqual([f.status, f.payment_status, f.toSend, f.owed, await stock(f.items[0])], ["part_shipped", "paid", 1, 0, before - 1]);
  f = await ship(o);
  assert.equal(f.parcels[1].collect, 0, "already paid for");
  f = await receive(o, wrong, { items: [{ id: f.items[1].id, qty: 1, putBack: 1 }], amount: 899 + 248 });
  assert.deepEqual([f.owed, f.returns.find(r => r.id === wrong.id).fees], [1147, 248]);
  f = await mark(o, f.parcels[1], "delivered");
  assert.equal(f.status, "delivered");
  // the replacement can be returned as well, but the fees are given back only once
  await shopper(o, "POST", "/returns", { items: pieces(o, 1), kind: "damaged", details: "This one too" }, 201);
  f = await full(o);
  assert.deepEqual(f.returns[0].suggest, { goods: 6490, fees: 0, most: 6490 });

  // if the replacement turns out to be gone, the piece is refunded
  f = await receive(o, f.returns[0], { items: [{ id: f.items[0].id, qty: 1, putBack: 0 }], replace: true });
  f = await admin("POST", `/orders/${o.id}/cancel`, { putBack: false });
  assert.deepEqual([f.status, f.refund_owed, f.received], ["returned", o.totals.total, o.totals.total]);
});

test("a return can be declined, withdrawn, started by the store, or not allowed at all", async () => {
  const o = await place();
  let f = await deliver(o);
  await shopper(o, "POST", "/returns", { items: pieces(o, 1), kind: "changed" }, 201);
  f = await full(o);
  const id = f.returns[0].id;
  await admin("POST", `/orders/${o.id}/returns/${id}/answer`, { approve: false }, 400); // give a reason
  await admin("POST", `/orders/${o.id}/returns/${id}/answer`, { approve: false, message: "The tag was removed" });
  assert.match(lastMail(o).text, /can't accept[\s\S]*tag was removed/);
  let mine = await shopper(o, "GET", "");
  assert.deepEqual([mine.returns[0].answer, mine.items[0].returnable], ["The tag was removed", 1], "a declined piece isn't asked for again");
  f = await admin("POST", `/orders/${o.id}/returns/${id}/answer`, { approve: true, message: "" });
  mine = await shopper(o, "POST", `/returns/${id}/withdraw`);
  assert.deepEqual([mine.returns[0].status, mine.items[0].returnable], ["withdrawn", 2]);
  await receive(o, { id }, { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }], amount: 1 }, 409);
  await shopper(await place(), "POST", `/returns/${id}/withdraw`, null, 404); // someone else's

  await days(o, 30);
  await shopper(o, "POST", "/returns", { items: pieces(o, 1), kind: "changed" }, 409);
  f = await admin("POST", `/orders/${o.id}/returns`, { items: pieces(o, 1), kind: "changed", message: "As we said on the phone" }, 201);
  assert.equal(f.returns[0].status, "approved", "the store may make an exception");

  const undo = await settings({ returnDays: 0 });
  const p = await place();
  await deliver(p);
  mine = await shopper(p, "GET", "");
  assert.deepEqual([mine.onlyFaults, mine.items[0].returnable], [true, 2]);
  await shopper(p, "POST", "/returns", { items: pieces(p, 1), kind: "changed" }, 400);
  await shopper(p, "POST", "/returns", { items: pieces(p, 1), kind: "damaged", details: "Stained sleeve" }, 201);
  await undo();
});

test("less than expected can be agreed as final, and a kindness refund isn't taken off a later return", async () => {
  const o = await place({ qty: [2, 0] });
  let f = await deliver(o);
  f = await admin("POST", `/orders/${o.id}/returns`, { items: pieces(o, 1), kind: "size" }, 201);
  f = await receive(o, f.returns[0], { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }], amount: 6490 });
  f = await admin("POST", `/orders/${o.id}/refunded`, { amount: 6000 });
  assert.deepEqual([f.payment_status, f.owed], ["refund_due", 490], "the rest is still owed");
  f = await admin("POST", `/orders/${o.id}/refunded`, { amount: 90, close: true });
  assert.deepEqual([f.payment_status, f.owed, f.refunded], ["paid", 0, 6090]);
  f = await admin("POST", `/orders/${o.id}/returns`, { items: pieces(o, 1), kind: "size" }, 201);
  assert.equal(f.returns[0].suggest.goods, 6490);
  f = await receive(o, f.returns[0], { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }], amount: 6490 });
  assert.equal(f.owed, 6490);
});

test("sales, best sellers and what a customer spent leave out what came back", async () => {
  const before = (await admin("GET", "/dashboard")).today.sales;
  const o = await place();
  let f = await deliver(o);
  f = await admin("POST", `/orders/${o.id}/returns`, { items: pieces(o, 1), kind: "size" }, 201);
  await receive(o, f.returns[0], { items: [{ id: f.items[0].id, qty: 1, putBack: 1 }], amount: 6490 });
  const left = o.totals.total - 6490;
  const d = await admin("GET", "/dashboard");
  assert.equal(d.today.sales, before + left);
  assert.equal(d.daily.reduce((n, x) => n + x.sales, 0), d.now.sales);
  assert.equal((await admin("GET", "/customers/" + o.email)).spent, left);
  assert.equal(JSON.parse(JSON.stringify(d.best)).every(b => Number.isInteger(b.sales)), true);
});

test("one shopper can't hold all the stock with cash on delivery orders", async () => {
  const body = () => ({ clientKey: crypto.randomUUID(), email: "cash@example.com", phone: "9444444444", gift: "", speed: "standard", payment: "cod", expectedTotal: 6539,
    address: { name: "Anu", phone: "9876543210", line1: "1 Road", city: "Salem", state: "Tamil Nadu", pin: "636001" }, items: [{ id: silk.id, colorId: silk.colors[0].id, size: silk.sizes[0], qty: 1 }] });
  const got = []; for (let i = 0; i < 6; i++) got.push((await send("POST", "/api/orders", body())).status);
  assert.deepEqual(got, [201, 201, 201, 201, 201, 409]);
});

/* Do things at random, many times over, and check that pieces and money always add up */
test("nothing is ever lost, whatever is done to an order and in whatever order", async () => {
  let x = 12345;
  const rnd = n => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 1831565813 | 0; return ((x ^ (x >>> 13)) >>> 0) % n; }; // the same every run
  const start = new Map((await query("select id, stock from product_variants")).map(v => [Number(v.id), v.stock - 0]));
  const moved = new Map((await query("select variant_id as id, sum(change)::int as n from stock_movements group by variant_id")).map(v => [Number(v.id), v.n]));
  const used = new Set();
  for (let run = 0; run < 45; run++) {
    const cod = run % 2 === 1;
    const o = await place({ payment: cod ? "cod" : "online", coupon: [null, "FIRSTBUD", "FESTIVE400"][run % 3], qty: [1 + rnd(3), 1 + rnd(4)], speed: rnd(2) ? "express" : "standard" });
    for (let step = 0; step < 14; step++) {
      const f = await full(o);
      const some = (limit, least = 0) => f.items.map(i => ({ id: i.id, qty: Math.min(limit(i), least + rnd(limit(i) + 1)) })).filter(i => i.qty > 0);
      const toSend = some(i => i.toSend), back = some(i => i.canReturn);
      const act = rnd(8);
      let r = { status: 0 };
      const go = (method, path, body) => send(method, `/api/admin/orders/${o.id}${path}`, body, { cookie });
      if (act === 0 && toSend.length && rnd(2)) r = await go("POST", "/cancel", { items: toSend, putBack: rnd(3) > 0 });
      else if (act <= 2 && toSend.length) r = await go("POST", "/parcels", { items: toSend });
      else if (act <= 4 && f.parcels.length) r = await go("POST", `/parcels/${f.parcels[rnd(f.parcels.length)].id}/status`, { status: ["delivered", "delivered", "undelivered", "shipped", "removed"][rnd(5)] });
      else if (act === 5 && back.length) r = await go("POST", "/returns", { items: back, kind: ["size", "damaged"][rnd(2)], details: "because" });
      else if (act === 6 && f.returns.some(y => y.suggest)) {
        const y = f.returns.find(z => z.suggest), replace = rnd(3) === 0;
        r = await go("POST", `/returns/${y.id}/receive`, { items: y.items.map(i => ({ id: i.line, qty: i.qty, putBack: rnd(i.qty + 1) })), amount: replace ? 0 : y.suggest.goods + y.suggest.fees, replace });
      } else if (act === 7 && f.owed) r = await go("POST", "/refunded", { amount: 1 + rnd(f.owed) });
      assert.ok([0, 200, 201, 409].includes(r.status), JSON.stringify(r));

      const n = await full(o), all = k => n.items.reduce((a, i) => a + i[k], 0);
      for (const i of n.items) assert.ok(i.toSend >= 0 && i.kept >= 0 && i.claimed <= i.delivered && i.returned + i.cancelled <= i.qty + i.replaced, JSON.stringify(i));
      assert.ok(n.refunded <= n.refund_owed && n.refund_owed <= Math.max(n.received, n.refunded), `money: ${n.refunded} of ${n.refund_owed} of ${n.received}`);
      assert.equal(n.payment_status === "refund_due", n.owed > 0);
      if (cod) {
        const coming = n.parcels.filter(p => p.status !== "undelivered").reduce((a, p) => a + p.collect, 0);
        if (!all("toSend")) assert.ok(Math.abs(coming - n.payable) <= 1, `cash: ${coming} of ${n.payable}`);
        else assert.ok(coming <= n.payable + 1, `too much cash: ${coming} of ${n.payable}`);
      }
      const want = !all("toSend") ? (all("qty") + all("replaced") === all("cancelled") ? ["cancelled"] : all("coming") ? ["shipped"] : all("kept") ? ["delivered"] : ["returned"]) : all("sent") ? ["part_shipped"] : ["confirmed", "packed"];
      assert.ok(want.includes(n.status), n.status);
      for (const i of n.items) used.add(i.variant_id);
    }
    // finish it off online: send, deliver and return everything, and all of the goods are paid back
    if (!cod && run % 4 === 0) {
      let f = await full(o);
      if (f.status === "cancelled") continue;
      if (f.toSend) f = await ship(o);
      for (const p of f.parcels.filter(p => p.status === "shipped")) f = await mark(o, p, "delivered");
      for (const r of f.returns.filter(r => r.suggest)) f = await receive(o, r, { items: r.items.map(i => ({ id: i.line, qty: i.qty, putBack: i.qty })), amount: (await full(o)).returns.find(y => y.id === r.id).suggest.goods });
      const rest = f.items.filter(i => i.canReturn).map(i => ({ id: i.id, qty: i.canReturn }));
      if (rest.length) { f = await admin("POST", `/orders/${o.id}/returns`, { items: rest, kind: "size" }, 201); f = await receive(o, f.returns[0], { items: rest.map(i => ({ ...i, putBack: i.qty })), amount: f.returns[0].suggest.goods }); }
      assert.equal(f.status, "returned");
      assert.equal(f.refund_owed - f.returns.reduce((n, r) => n + r.fees, 0), f.subtotal - f.discount);
    }
  }
  for (const v of await query("select v.id, v.stock, coalesce(sum(m.change), 0)::int as n from product_variants v left join stock_movements m on m.variant_id = v.id group by v.id")) {
    if (used.has(Number(v.id))) assert.equal(v.stock, start.get(Number(v.id)) + v.n - (moved.get(Number(v.id)) || 0), "every stock change is written down");
  }
});

test("the combo offer counts every 3 pieces, dearest first, to the rupee", () => {
  const on = (comboKind, comboValue) => ({ comboOn: true, comboKind, comboValue });
  const lines = [{ price: 500, qty: 2, combo: true }, { price: 9000, qty: 3, combo: false }, { price: 400, qty: 1, combo: true }, { price: 100, qty: 1, combo: true }];
  const price = comboOffer(lines, on("price", 999));
  assert.equal(price.discount, 401); // 500 + 500 + 400, and the piece at 100 is left out
  assert.deepEqual(price.used, [1000, 0, 400, 0]);
  assert.equal(price.off.reduce((a, b) => a + b, 0), 401);
  assert.equal(price.off[1] + price.off[3], 0);
  assert.equal(comboOffer(lines, on("pct", 10)).discount, 140);
  assert.equal(comboOffer(lines, on("flat", 200)).discount, 200);
  assert.equal(comboOffer([{ price: 500, qty: 7, combo: true }], on("flat", 200)).discount, 400, "two sets, one piece over");
  const dear = comboOffer(lines, on("price", 5000));
  assert.equal(dear.discount, 0, "an offer never makes a set cost more");
  assert.deepEqual(dear.used, [0, 0, 0, 0], "and then a coupon still counts on them");
  assert.equal(comboOffer(lines, { ...on("pct", 10), comboOn: false }).discount, 0);
  assert.equal(comboOffer([{ price: 500, qty: 2, combo: true }], on("pct", 10)).discount, 0);
});

test("an order with the combo offer, a coupon beside it, and a returned piece", async () => {
  await admin("PUT", "/settings", { ...(await admin("GET", "/options")).settings, comboOn: true, comboValue: 0 }, 400);
  await admin("POST", "/products/bulk", { ids: [kurti.id], action: "tag", value: "combo" });
  const undo = await settings({ comboOn: true, comboKind: "price", comboValue: 1999 });
  const { settings: shown, products } = (await send("GET", "/api/store")).body;
  assert.equal(shown.comboValue, 1999);
  assert.ok(products.find(p => p.id === kurti.id).tags.includes("combo"));

  const line = (p, n) => ({ id: p.id, colorId: p.colors[0].id, size: p.sizes[0], length: p.lengths?.[0] ?? null, feeding: p.feeding ? "none" : null, qty: n });
  const buy = (items, coupon, expectedTotal) => {
    const n = ++buyers;
    return send("POST", "/api/orders", {
      clientKey: crypto.randomUUID(), email: `b${n}@example.com`, phone: String(9000000000 + n), gift: "", speed: "standard", payment: "online", coupon, items, expectedTotal,
      address: { name: "Anu", phone: "9876543210", line1: "1 Road", city: "Salem", state: "Tamil Nadu", pin: "636001" },
    });
  };
  // 3 kurtis at 899 for 1999, with delivery
  assert.equal((await buy([line(kurti, 3)], null, 2697 + 99)).status, 409, "the old price is refused");
  const first = await buy([line(kurti, 3)], null, 1999 + 99);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.deepEqual([first.body.totals.combo, first.body.totals.discount], [698, 698]);
  assert.equal((await buy([line(kurti, 3)], "FIRSTBUD", 1999 + 99)).status, 400, "a coupon has nothing to count on");

  // a fourth kurti and a co-ord are outside the set, so 15% comes off those two only
  const off = Math.round((899 + 6490) * 0.15);
  const both = await buy([line(kurti, 4), line(silk, 1)], "FIRSTBUD", 1999 + 899 + 6490 - off);
  assert.equal(both.status, 201, JSON.stringify(both.body));
  assert.deepEqual([both.body.totals.combo, both.body.totals.discount], [698, 698 + off]);
  assert.equal(both.body.items.reduce((n, i) => n + i.discount, 0), 698 + off);

  // sending back one of the three gives back what that piece cost in the set
  const paid = await shopper(first.body, "POST", "/pay/test");
  await deliver(paid);
  const asked = await shopper(paid, "POST", "/returns", { items: pieces(paid, 1), kind: "size" }, 201);
  await admin("POST", `/orders/${paid.id}/returns/${asked.returns[0].id}/answer`, { approve: true, message: "" });
  const back = await full(paid);
  assert.ok(Math.abs(worth(back.items[0], 0, 1) - 1999 / 3) < 1);
  assert.equal([0, 1, 2].reduce((n, k) => n + worth(back.items[0], k, 1), 0), 1999);

  const pdf = await fetch(`${base}/api/orders/${paid.id}/invoice`, { headers: { "x-order-token": paid.token } });
  assert.equal(pdf.status, 200);
  await undo();
  await admin("POST", "/products/bulk", { ids: [kurti.id], action: "untag", value: "combo" });
});
