/* End-to-end API tests, run against a throwaway in-memory database. `npm test` */

process.env.NODE_ENV = "test";
process.env.RAZORPAY_WEBHOOK_SECRET = "";

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import sharp from "sharp";

const { connect, disconnect, migrate, query } = await import("../src/db.js");
const { seed } = await import("../src/seed.js");
const { saveAdmin } = await import("../src/auth.js");
const { createApp } = await import("../src/app.js");
const { outbox } = await import("../src/mail.js");
const { UPLOADS_DIR } = await import("../src/storage.js");
const { releaseUnpaid } = await import("../src/payments.js");

let server, base, store, admin;

/* A tiny browser: keeps its own cookie */
function client() {
  let cookie = "";
  return async (method, path, body, headers = {}) => {
    const form = body instanceof FormData;
    const res = await fetch(base + path, {
      method, headers: { ...(cookie && { cookie }), ...(body && !form && { "Content-Type": "application/json" }), ...headers },
      body: form ? body : body && JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, body: type.includes("json") ? await res.json() : await res.text(), set };
  };
}

const ADDRESS = { name: "Anu Kumar", phone: "9876543210", line1: "12 Mill Road", line2: "", city: "Coimbatore", state: "Tamil Nadu", pin: "641001", label: "Home" };
const silk = () => store.products.find(p => p.slug === "dusk-silk-co-ord"); // 6490, one size
const kurti = () => store.products.find(p => p.slug === "dot-dobby-kurti"); // 899
const line = (p, over = {}) => ({ id: p.id, colorId: p.colors[0].id, size: p.sizes[0], length: p.lengths?.[0] ?? null, feeding: p.feeding ? "none" : null, qty: 1, ...over });
/* a different buyer's number for each email */
const phones = new Map();
const phoneFor = email => { if (!phones.has(email)) phones.set(email, String(9000000001 + phones.size)); return phones.get(email); };
const orderBody = (over = {}) => ({ clientKey: crypto.randomUUID(), email: "anu@example.com", phone: phoneFor(over.email || "anu@example.com"), address: ADDRESS, gift: "", speed: "standard", payment: "cod", coupon: null, items: [line(silk())], expectedTotal: 6490 + 49, ...over });
const stockOf = async (p, i = 0) => (await query("select stock from product_variants where product_id = $1 order by id", [p.id]))[i].stock;
const track = o => ({ "x-order-token": o.token });

before(async () => {
  await connect();
  await migrate();
  await seed();
  await saveAdmin("owner@example.com", "a-test-password");
  server = createApp().listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://localhost:${server.address().port}`;
  store = (await client()("GET", "/api/store")).body;
  admin = client();
  assert.equal((await admin("POST", "/api/auth/login", { email: "owner@example.com", password: "a-test-password" })).status, 200);
});
after(async () => {
  server.closeAllConnections(); server.close();
  await disconnect();
  await fs.rm(UPLOADS_DIR, { recursive: true, force: true });
});

test("the catalogue has stock, colours and no private settings", () => {
  assert.equal(store.products.length, 24);
  assert.equal(store.settings.lowStockAt, undefined);
  const maxi = store.products.find(p => p.slug === "polka-mulmul-maxi");
  assert.equal(Object.keys(maxi.stock).length, 3 * 6 * 5 * 3);
  assert.equal(store.occasions[0].looks[0], maxi.id);
  assert.deepEqual(store.categories.map(c => c.id), ["maxi-dresses", "salwar-sets", "kurtis", "co-ords"]);
});

test("running the migrations and seed again changes nothing", async () => {
  assert.deepEqual(await migrate(), []);
  assert.equal(await seed(), false);
});

test("admin routes are closed to guests and customers", async () => {
  const guest = client();
  assert.equal((await guest("GET", "/api/admin/orders")).status, 401);
  assert.equal((await guest("POST", "/api/auth/signup", { name: "Nosy", email: "nosy@example.com", password: "long-enough" })).status, 201);
  for (const p of ["/dashboard", "/orders", "/products", "/customers", "/options"]) assert.equal((await guest("GET", "/api/admin" + p)).status, 403);
  assert.equal((await guest("PUT", "/api/admin/settings", {})).status, 403);
});

test("writes from another website are refused", async () => {
  assert.equal((await client()("POST", "/api/subscribe", { email: "x@example.com" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await client()("POST", "/api/subscribe", { email: "x@example.com" }, { origin: "null" })).status, 403);
  // passed on by another host: the page's address is the shop's, not the one this request came to
  assert.equal((await client()("POST", "/api/subscribe", { email: "x@example.com" }, { origin: "http://localhost:3000" })).status, 200);
});

test("a guest can order cash on delivery, and only they can see it", async () => {
  const before = await stockOf(silk());
  const guest = client();
  const { status, body: o } = await guest("POST", "/api/orders", orderBody());
  assert.equal(status, 201, JSON.stringify(o));
  assert.equal(o.status, "confirmed");
  assert.equal(o.totals.total, 6539);
  assert.equal(await stockOf(silk()), before - 1);
  assert.ok(outbox.some(m => m.to === "anu@example.com" && m.subject.includes(o.id)));

  assert.equal((await client()("GET", `/api/orders/${o.id}`)).status, 404);
  assert.equal((await client()("GET", `/api/orders/${o.id}`, null, { "x-order-token": "wrong" })).status, 404);
  assert.equal((await client()("GET", `/api/orders/${o.id}`, null, track(o))).status, 200);
  assert.equal((await client()("POST", "/api/orders/track", { number: o.id, email: "other@example.com" })).status, 404);
  const found = await client()("POST", "/api/orders/track", { number: `#${o.id.toLowerCase()}`, email: "ANU@example.com" });
  assert.deepEqual([found.status, found.body.id, found.body.status, found.body.mine], [200, o.id, "confirmed", false]);

  const cancelled = await guest("POST", `/api/orders/${o.id}/cancel`, { reason: "Ordered by mistake" }, track(o));
  assert.deepEqual([cancelled.body.cancelReason, cancelled.body.refunds], ["Ordered by mistake", []]);
  assert.match(outbox.find(m => m.subject === `Your order ${o.id} was cancelled`).text, /nothing to refund/);
  assert.equal(cancelled.body.status, "cancelled");
  assert.equal(cancelled.body.paymentStatus, "unpaid");
  assert.equal(await stockOf(silk()), before);
  assert.equal((await guest("POST", `/api/orders/${o.id}/cancel`, null, track(o))).status, 409);
  assert.equal(await stockOf(silk()), before, "cancelling twice must not add stock twice");
});

test("the server sets prices, not the browser", async () => {
  const r = await client()("POST", "/api/orders", orderBody({ expectedTotal: 1 }));
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "price");
  assert.equal((await client()("POST", "/api/orders", orderBody({ items: [line(silk(), { size: "XXXL" })] }))).status, 409);
  assert.equal((await client()("POST", "/api/orders", orderBody({ items: [line(silk(), { qty: -2 })] }))).status, 400);
});

test("an invoice can be downloaded for a confirmed order, only by its buyer", async () => {
  const invoice = (o, headers = track(o)) => fetch(`${base}/api/orders/${o.id}/invoice`, { headers });
  const c = client();
  const { body: o } = await c("POST", "/api/orders", orderBody({ email: "bill@example.com", address: { ...ADDRESS, name: "கயல் Kumar" } }));
  assert.equal(o.canInvoice, true);
  const res = await invoice(o);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.match(res.headers.get("content-disposition"), new RegExp(`Yaazhmugai-invoice-${o.id}.pdf`));
  assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  assert.equal((await invoice(o, {})).status, 404);
  assert.equal((await invoice(o, { "x-order-token": "wrong" })).status, 404);
  await c("POST", `/api/orders/${o.id}/cancel`, null, track(o));
  assert.equal((await invoice(o)).status, 409, "nothing was sold");
  const { body: unpaid } = await c("POST", "/api/orders", orderBody({ email: "bill@example.com", payment: "online", expectedTotal: 6490 }));
  assert.equal(unpaid.canInvoice, false);
  assert.equal((await invoice(unpaid)).status, 409, "not before it is paid for");
  await c("POST", `/api/orders/${unpaid.id}/cancel`, null, track(unpaid));
});

test("sending the same order twice makes one order", async () => {
  const body = orderBody({ email: "twice@example.com" });
  const [a, b] = await Promise.all([client()("POST", "/api/orders", body), client()("POST", "/api/orders", body)]);
  assert.equal(a.body.id, b.body.id);
  assert.equal((await query("select count(*)::int as n from orders where email = 'twice@example.com'"))[0].n, 1);
});

test("the last piece can only be sold once", async () => {
  const p = kurti();
  const [v] = await query("select id from product_variants where product_id = $1 order by id limit 1", [p.id]);
  await query("update product_variants set stock = 1 where id = $1", [v.id]);
  const body = () => orderBody({ items: [line(p)], expectedTotal: 899 + 99 + 49 });
  const results = await Promise.all(Array.from({ length: 5 }, () => client()("POST", "/api/orders", body())));
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409, 409, 409, 409]);
  assert.equal(await stockOf(p), 0);
  await query("update product_variants set stock = 5 where id = $1", [v.id]);
  // the same option on two lines counts together
  const split = await client()("POST", "/api/orders", orderBody({ items: [line(p, { qty: 3 }), line(p, { qty: 3 })], expectedTotal: 899 * 6 + 49 }));
  assert.equal(split.status, 409);
});

test("coupons: first order only, minimum spend, and release on cancel", async () => {
  const c = client();
  const total = 6490 - Math.round(6490 * 0.15) + 49;
  const first = await c("POST", "/api/orders", orderBody({ email: "new@example.com", coupon: "firstbud", expectedTotal: total }));
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal((await c("POST", "/api/orders", orderBody({ email: "new@example.com", coupon: "FIRSTBUD", expectedTotal: total }))).body.code, "coupon");
  await c("POST", `/api/orders/${first.body.id}/cancel`, null, track(first.body));
  assert.equal((await query("select used_count from coupons where code = 'FIRSTBUD'"))[0].used_count, 0);
  const small = await c("POST", "/api/orders", orderBody({ items: [line(kurti())], coupon: "FESTIVE400", expectedTotal: 647 }));
  assert.match(small.body.error, /3,500/);
  assert.equal((await c("POST", "/api/coupons/check", { code: "NOPE" })).status, 400);
  // trying a code in the bag follows the same minimum as the order
  const tryIt = items => c("POST", "/api/coupons/check", { code: "FESTIVE400", items });
  assert.match((await tryIt([{ id: kurti().id, qty: 1 }])).body.error, /needs an order of ₹3,500 or more/);
  assert.equal((await tryIt(undefined)).status, 400);
  assert.equal((await tryIt([{ id: "not-real", qty: 10 }])).status, 400);
  assert.equal((await tryIt([{ id: kurti().id, qty: 4 }])).body.code, "FESTIVE400");
});

test("online payment: hold, pay, cancel, refund", async () => {
  const c = client(), before = await stockOf(silk());
  const { body: o } = await c("POST", "/api/orders", orderBody({ payment: "online", expectedTotal: 6490 }));
  assert.equal(o.status, "pending");
  assert.equal(await stockOf(silk()), before - 1);
  assert.equal((await c("POST", `/api/orders/${o.id}/pay`, null, track(o))).body.mode, "test");
  assert.equal((await client()("POST", `/api/orders/${o.id}/pay/test`)).status, 404);
  const paid = await c("POST", `/api/orders/${o.id}/pay/test`, null, track(o));
  assert.equal(paid.body.status, "confirmed");
  assert.equal(paid.body.paymentStatus, "paid");
  const off = await c("POST", `/api/orders/${o.id}/cancel`, null, track(o));
  assert.equal(off.body.paymentStatus, "refund_due");
  assert.equal((await admin("POST", `/api/admin/orders/${o.id}/refund`, { amount: 6490 })).status, 400, "not a Razorpay payment");
  assert.equal((await admin("POST", `/api/admin/orders/${o.id}/refunded`)).body.payment_status, "refunded");
  assert.equal((await admin("POST", `/api/admin/orders/${o.id}/refunded`)).status, 409);
});

test("unpaid orders let go of their stock, and a late payment becomes a refund", async () => {
  const c = client(), before = await stockOf(silk());
  const { body: o } = await c("POST", "/api/orders", orderBody({ payment: "online", expectedTotal: 6490 }));
  await releaseUnpaid();
  assert.equal(await stockOf(silk()), before - 1, "still inside its 30 minutes");
  await query("update orders set expires_at = now() - interval '1 minute' where number = $1", [o.id]);
  await releaseUnpaid();
  assert.equal(await stockOf(silk()), before);
  const late = await c("POST", `/api/orders/${o.id}/pay/test`, null, track(o));
  assert.equal(late.body.status, "cancelled");
  assert.equal(late.body.paymentStatus, "refund_due");
});

test("accounts: addresses, wishlist, password reset", async () => {
  const c = client();
  assert.equal((await c("POST", "/api/auth/signup", { name: "Mala", email: "Mala@Example.com", password: "short" })).status, 400);
  const up = await c("POST", "/api/auth/signup", { name: "Mala", email: "Mala@Example.com", password: "first-password" });
  assert.equal(up.body.user.email, "mala@example.com");
  assert.match(up.set, /HttpOnly/i);
  assert.equal((await client()("POST", "/api/auth/signup", { name: "M", email: "mala@example.com", password: "first-password" })).status, 409);

  const one = await c("POST", "/api/me/addresses", ADDRESS);
  assert.equal(one.body[0].isDefault, true);
  const two = await c("POST", "/api/me/addresses", { ...ADDRESS, label: "Work", isDefault: true });
  assert.deepEqual(two.body.map(a => [a.label, a.isDefault]), [["Work", true], ["Home", false]]);
  assert.equal((await client()("DELETE", `/api/me/addresses/${two.body[0].id}`)).status, 401);
  const left = await c("DELETE", `/api/me/addresses/${two.body[0].id}`);
  assert.equal(left.body[0].isDefault, true);

  assert.deepEqual((await c("POST", "/api/me/wishlist", { add: [silk().id, "not-real"] })).body, [silk().id]);
  assert.deepEqual((await c("POST", "/api/me/wishlist", { remove: [silk().id] })).body, []);

  assert.equal((await c("POST", "/api/auth/forgot", { email: "mala@example.com" })).status, 200);
  const token = outbox.at(-1).text.match(/token=(\S+)/)[1];
  assert.equal((await client()("POST", "/api/auth/reset", { token, password: "second-password" })).status, 200);
  assert.equal((await client()("POST", "/api/auth/reset", { token, password: "third-password" })).status, 400, "works once");
  assert.equal((await c("GET", "/api/me")).body.user, null, "old sessions end");
  assert.equal((await client()("POST", "/api/auth/login", { email: "mala@example.com", password: "first-password" })).status, 401);
  assert.equal((await client()("POST", "/api/auth/login", { email: "mala@example.com", password: "second-password" })).status, 200);
});

test("admin moves an order to delivered; then it can be reviewed and returned", async () => {
  const c = client();
  await c("POST", "/api/auth/signup", { name: "Devi R", email: "devi@example.com", password: "long-enough" });
  const before = await stockOf(silk());
  const { body: o } = await c("POST", "/api/orders", orderBody({ email: "devi@example.com" }));
  const review = { rating: 5, title: "Lovely", body: "Soft and the colour is rich." };
  assert.equal((await c("POST", `/api/products/${silk().id}/reviews`, review)).status, 403);

  const go = (path, body) => admin("POST", `/api/admin/orders/${o.id}${path}`, body);
  assert.equal((await go("/status", { status: "delivered" })).status, 400, "only a parcel can be delivered");
  assert.equal((await go("/status", { status: "packed" })).status, 200);
  assert.equal((await c("POST", `/api/orders/${o.id}/cancel`)).status, 409, "too late for the customer to cancel");
  assert.equal((await go("/parcels", { trackingUrl: "javascript:alert(1)" })).status, 400);
  const sent = await go("/parcels", { courier: "DTDC", trackingNumber: "D123", trackingUrl: "https://example.com/D123" });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  assert.ok(outbox.at(-1).text.includes("D123"));
  const done = await go(`/parcels/${sent.body.parcels[0].id}/status`, { status: "delivered" });
  assert.equal(done.body.payment_status, "paid", "cash collected");

  assert.equal((await c("POST", `/api/products/${silk().id}/reviews`, review)).status, 201);
  assert.equal((await c("GET", `/api/products/${silk().id}/reviews`)).body.list.length, 0, "waits for approval");
  const [r] = (await admin("GET", "/api/admin/reviews")).body;
  await admin("PUT", `/api/admin/reviews/${r.id}`, { status: "published" });
  assert.equal((await client()("GET", `/api/products/${silk().id}/reviews`)).body.list[0].name, "Devi");
  assert.equal((await client()("GET", "/api/store")).body.products.find(p => p.id === silk().id).rating, 5);

  assert.equal((await c("GET", "/api/me")).body.orders[0].canReturn, true);
  const asked = await c("POST", `/api/orders/${o.id}/returns`, { items: [{ id: o.items[0].line, qty: 1 }], kind: "other", details: "Colour isn't for me" });
  assert.equal(asked.body.returns[0].status, "asked", JSON.stringify(asked.body));
  assert.equal((await admin("GET", "/api/admin/orders?status=returns")).body.found, 1);
  const back = await go(`/returns/${asked.body.returns[0].id}/receive`, { items: [{ id: o.items[0].line, qty: 1, putBack: 1 }], amount: 6490 });
  assert.equal(back.body.status, "returned", JSON.stringify(back.body));
  assert.equal(back.body.payment_status, "refund_due");
  assert.equal(await stockOf(silk()), before);
});

test("admin creates a product, adds a photo and stock, and it sells", async () => {
  const draft = {
    name: "Test Kurti", category: "kurtis", edit: "everyday", hue: "blue", fabric: "Cotton", price: 500, mrp: 700, description: "", details: [], care: "", tags: ["new"],
    sizes: ["L", "S"], lengths: [], feeding: false, model: "", days: 3, pattern: "plain", status: "draft", position: 0, colors: [{ name: "Blue", hex: "#3344aa", accent: "#ffffff" }],
  };
  assert.equal((await admin("POST", "/api/admin/products", { ...draft, mrp: 400 })).status, 400);
  let { status, body: p } = await admin("POST", "/api/admin/products", draft);
  assert.equal(status, 201, JSON.stringify(p));
  assert.deepEqual(p.sizes, ["S", "L"]);
  assert.equal(p.variants.length, 2);
  assert.equal((await admin("POST", "/api/admin/products", draft)).status, 409, "same web address");
  const shown = async () => (await client()("GET", "/api/store")).body.products.find(x => x.id === p.id);
  assert.equal(await shown(), undefined, "drafts are hidden");

  const photo = await sharp({ create: { width: 2000, height: 2600, channels: 3, background: "#3344aa" } }).jpeg().toBuffer();
  const form = new FormData();
  form.append("colorId", String(p.colors[0].id));
  form.append("photos", new Blob([photo], { type: "image/jpeg" }), "a.jpg");
  const up = await admin("POST", `/api/admin/products/${p.id}/images`, form);
  assert.equal(up.status, 201, JSON.stringify(up.body));
  assert.equal((await fetch(base + up.body[0].url)).headers.get("content-type"), "image/webp");
  const fake = new FormData();
  fake.append("photos", new Blob(["<script>hi</script>"], { type: "image/png" }), "x.png");
  assert.equal((await admin("POST", `/api/admin/products/${p.id}/images`, fake)).status, 400);

  const v = p.variants[0];
  assert.equal((await admin("PUT", `/api/admin/products/${p.id}/stock`, { reason: "New stock", changes: [{ id: v.id, from: 0, to: 4 }] })).status, 200);
  assert.equal((await admin("PUT", `/api/admin/products/${p.id}/stock`, { reason: "Recount", changes: [{ id: v.id, from: 0, to: 9 }] })).body.code, "stale");

  // switching a size off and on again keeps its count
  const { body: live } = await admin("PUT", `/api/admin/products/${p.id}`, { ...draft, status: "active", sizes: ["L"], colors: p.colors });
  assert.equal(live.variants.length, 1);
  const { body: again } = await admin("PUT", `/api/admin/products/${p.id}`, { ...draft, status: "active", colors: p.colors });
  assert.equal(again.variants.find(x => x.size === "S").stock, 4);

  const s = await shown();
  assert.equal(s.images.length, 1);
  const sold = await client()("POST", "/api/orders", orderBody({ items: [line(s, { size: "S" })], expectedTotal: 500 + 99 + 49 }));
  assert.equal(sold.status, 201, JSON.stringify(sold.body));
  assert.equal((await admin("DELETE", `/api/admin/products/${p.id}`)).status, 200);
  assert.equal((await fetch(base + up.body[0].url)).status, 404, "its photo goes too");
  assert.equal((await client()("GET", `/api/orders/${sold.body.id}`, null, track(sold.body))).body.items[0].name, "Test Kurti", "old orders keep their details");
});

test("admin changes many products at once", async () => {
  const draft = {
    name: "Bulk Kurti", category: "kurtis", edit: null, hue: "blue", fabric: "Cotton", price: 1000, mrp: 1100, description: "", details: [], care: "", tags: [],
    sizes: ["M"], lengths: [], feeding: false, model: "", days: 3, pattern: "plain", status: "draft", position: 0, colors: [{ name: "Blue", hex: "#3344aa", accent: "#ffffff" }],
  };
  const a = (await admin("POST", "/api/admin/products", draft)).body;
  const b = (await admin("POST", "/api/admin/products", { ...draft, name: "Bulk Kurti Two", price: 2000, mrp: null })).body;
  const ids = [a.id, b.id];
  const bulk = body => admin("POST", "/api/admin/products/bulk", { ids, ...body });
  const get = async id => (await admin("GET", "/api/admin/products/" + id)).body;

  assert.equal((await bulk({ action: "status", value: "active" })).body.changed, 2);
  assert.ok((await client()("GET", "/api/store")).body.products.some(p => p.id === b.id), "on sale for shoppers");
  assert.equal((await bulk({ action: "category", value: "nope" })).status, 404);
  assert.equal((await bulk({ action: "category", value: "maxi-dresses" })).status, 200);
  assert.equal((await bulk({ action: "tag", value: "bestseller" })).status, 200);
  assert.equal((await bulk({ action: "tag", value: "bestseller" })).status, 200);
  assert.deepEqual((await get(a.id)).tags, ["bestseller"], "a tag isn't added twice");
  assert.equal((await bulk({ action: "price", how: "up", by: 20 })).status, 200);
  let p = await get(a.id);
  assert.equal(p.price, 1200);
  assert.equal(p.mrp, null, "an MRP below the new price is dropped");
  assert.equal((await get(b.id)).price, 2400);
  assert.equal((await bulk({ action: "price", how: "down", by: 150 })).status, 400);
  assert.equal((await bulk({ action: "price", how: "set", by: 799 })).status, 200);
  assert.equal((await get(b.id)).price, 799);
  assert.equal((await bulk({ action: "untag", value: "bestseller" })).status, 200);
  assert.equal((await bulk({ action: "occasion", value: null })).status, 200);
  assert.match((await admin("GET", "/api/admin/products.csv")).body, /Bulk Kurti Two,Maxi/);
  assert.equal((await bulk({ action: "delete" })).body.changed, 2);
  assert.equal((await admin("GET", "/api/admin/products/" + a.id)).status, 404);
});

test("the policy pages can be read without a script and use the store's settings", async () => {
  const guest = client();
  const { body: opt } = await admin("GET", "/api/admin/options");
  const saved = await admin("PUT", "/api/admin/settings", { ...opt.settings, businessName: "Anu <Traders>", address: "1 Mill Road\nDharapuram 638656", returnDays: 9, instagram: "@yaazh" });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.instagram, "yaazh");
  for (const p of ["about", "contact", "privacy-policy", "terms", "shipping-policy", "refund-policy"]) {
    const { status, body } = await guest("GET", "/" + p);
    assert.equal(status, 200, p);
    assert.match(body, /<h1>/);
    assert.doesNotMatch(body, /undefined|id="loader"|\]\(/, p);
  }
  assert.match((await guest("GET", "/contact")).body, /Anu &lt;Traders&gt;/);
  assert.match((await guest("GET", "/refund-policy")).body, /within 9 days/);
  assert.equal((await admin("PUT", "/api/admin/settings", { ...opt.settings, gstin: "123" })).status, 400);
  await admin("PUT", "/api/admin/settings", opt.settings);
});

/* A page as a search engine gets it: no script is run */
const facts = html => [...html.matchAll(/<script data-page type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const productFacts = html => facts(html).find(f => f["@type"] === "Product");

test("a product's own address has its name, price, sizes and facts in the page", async () => {
  const guest = client(), p = silk(), at = "/product/" + p.slug;
  const bare = await guest("GET", at);
  assert.equal(bare.status, 200);
  assert.match(bare.body, new RegExp(`<h1>${p.name}</h1>`));
  assert.match(bare.body, /₹6,490/);
  assert.match(bare.body, /name="robots" content="noindex"/, "a piece with no photo isn't put forward to search engines");
  assert.equal(productFacts(bare.body), undefined);
  assert.ok(!(await guest("GET", "/sitemap.xml")).body.includes(at));

  const photo = await sharp({ create: { width: 60, height: 80, channels: 3, background: "#5b1a25" } }).png().toBuffer();
  const form = new FormData();
  form.append("photos", new Blob([photo], { type: "image/png" }), "silk.png");
  const added = await admin("POST", `/api/admin/products/${p.id}/images`, form);
  assert.ok(added.status < 300, JSON.stringify(added.body));
  const { status, body } = await guest("GET", at);
  assert.equal(status, 200);
  assert.doesNotMatch(body, /noindex|undefined/);
  assert.match(body, new RegExp(`<title data-page>${p.name} — YaazhMugai</title>`));
  assert.match(body, new RegExp(`rel="canonical" href="http://localhost:3000${at}"`));
  assert.match(body, /property="og:image" content="http:\/\/localhost:3000\/uploads\//);
  const fact = productFacts(body);
  assert.deepEqual([fact.name, fact.sku, fact.offers.price, fact.offers.priceCurrency, fact.offers.availability], [p.name, p.id, 6490, "INR", "https://schema.org/InStock"]);
  // a rating only comes from reviews the store has published
  const reviewed = await query("update reviews set status = 'published' where product_id = $1 returning rating", [p.id]);
  await guest("POST", "/api/coupons/check", { code: "NONE" }); // any write drops the copy kept in memory
  assert.equal(productFacts((await guest("GET", at)).body).aggregateRating?.reviewCount, reviewed.length || undefined);
  await query("update reviews set status = 'pending' where product_id = $1", [p.id]);
  await guest("POST", "/api/coupons/check", { code: "NONE" });
  assert.equal(productFacts((await guest("GET", at)).body).aggregateRating, undefined);
  await query("update reviews set status = 'published' where product_id = $1", [p.id]);
  assert.ok((await guest("GET", "/sitemap.xml")).body.includes(`<loc>http://localhost:3000${at}</loc>`));

  // sold out in the shop is sold out here too
  const was = await query("select id, stock from product_variants where product_id = $1", [p.id]);
  await query("update product_variants set stock = 0 where product_id = $1", [p.id]);
  await guest("POST", "/api/coupons/check", { code: "NONE" });
  const gone = (await guest("GET", at)).body;
  assert.equal(productFacts(gone).offers.availability, "https://schema.org/OutOfStock");
  assert.match(gone, /<dd>Sold out<\/dd>/);
  for (const v of was) await query("update product_variants set stock = $1 where id = $2", [v.stock, v.id]);
  const [image] = await query("delete from product_images where product_id = $1 returning id", [p.id]);
  assert.ok(image);
  await guest("POST", "/api/coupons/check", { code: "NONE" });
});

test("categories and pages have real addresses, and old forms lead to them", async () => {
  const guest = client(), go = path => fetch(base + path, { redirect: "manual" }).then(r => [r.status, r.headers.get("location")]);
  const kurtis = (await guest("GET", "/shop/kurtis")).body;
  assert.match(kurtis, /<h1>Kurtis<\/h1>/);
  assert.match(kurtis, /<a href="\/product\/dot-dobby-kurti">Dot Dobby Kurti<\/a>: ₹899/);
  assert.match((await guest("GET", "/shop/kurtis?price=u500&sort=new")).body, /rel="canonical" href="http:\/\/localhost:3000\/shop\/kurtis"/, "filters aren't pages of their own");
  assert.match((await guest("GET", "/shop/maxi-dresses?feeding=1")).body, /<h1>Feeding maxis<\/h1>/);
  assert.match((await guest("GET", "/shop?q=%3Cscript%3E")).body, /<h1>“&lt;script&gt;”<\/h1>/);
  assert.match((await guest("GET", "/help")).body, /<h1>Help and sizing<\/h1>/);
  assert.deepEqual(await go("/shop?cat=kurtis"), [301, "/shop/kurtis"]);
  assert.deepEqual(await go("/about/"), [301, "/about"]);
  assert.deepEqual(await go("/product/" + silk().id), [302, "/product/" + silk().slug]);
  for (const p of ["/product/nothing", "/shop/nothing", "/shop/kurtis/more", "/about/more"]) assert.equal((await guest("GET", p)).status, 404, p);
  const robots = (await guest("GET", "/robots.txt")).body;
  assert.match(robots, /Sitemap: http:\/\/localhost:3000\/sitemap\.xml/);
  assert.doesNotMatch(robots, /Disallow: \/(api|$)/m, "a search engine that runs the shop needs its products");
  const map = (await guest("GET", "/sitemap.xml")).body;
  for (const p of ["/", "/help", "/about", "/refund-policy"]) assert.ok(map.includes(`<loc>http://localhost:3000${p}</loc>`), p);
  assert.doesNotMatch(map, /cart|checkout|profile|admin/);
});

test("admin settings, coupons and lists work", async () => {
  const { body: opt } = await admin("GET", "/api/admin/options");
  assert.equal((await admin("PUT", "/api/admin/settings", { ...opt.settings, codFee: 60 })).body.codFee, 60);
  assert.equal((await client()("POST", "/api/orders", orderBody())).body.code, "price", "a shopper on an old page is told");
  await admin("PUT", "/api/admin/settings", opt.settings);

  const coupon = { code: "diwali20", type: "pct", value: 20, min: 0, label: "20% off", firstOrder: false, isPublic: false, active: true, maxUses: 1, endsAt: "2099-11-01" };
  assert.equal((await admin("POST", "/api/admin/coupons", coupon)).status, 201);
  assert.equal((await admin("GET", "/api/admin/coupons")).body.find(c => c.code === "DIWALI20").endsAt, "2099-11-01");
  assert.ok(!(await client()("GET", "/api/store")).body.coupons.some(c => c.code === "DIWALI20"), "private codes aren't listed");
  assert.equal((await client()("POST", "/api/coupons/check", { code: "diwali20" })).body.value, 20);
  assert.equal((await admin("PUT", "/api/admin/coupons/DIWALI20", { ...coupon, endsAt: "2020-01-01" })).status, 200);
  assert.match((await client()("POST", "/api/coupons/check", { code: "diwali20" })).body.error, /expired/);

  assert.equal((await admin("DELETE", "/api/admin/categories/co-ords")).status, 409);
  assert.equal((await admin("POST", "/api/admin/categories", { name: "Night wear", singular: "nightie", drawing: "dress" })).status, 201);
  assert.ok((await admin("GET", "/api/admin/options")).body.categories.some(c => c.id === "night-wear"), "the admin panel lists it");
  assert.equal((await admin("DELETE", "/api/admin/categories/night-wear")).status, 200);
  for (const p of ["/dashboard", "/dashboard?days=90", "/counts", "/search?q=anu", "/customers", "/customers?kind=guest&sort=spent&q=anu", "/customers/anu@example.com", "/orders.csv", "/customers.csv", "/subscribers.csv", "/products", `/products/${silk().id}/movements`, "/orders?q=anu&page=0"]) {
    const r = await admin("GET", "/api/admin" + p);
    assert.equal(r.status, 200, p + JSON.stringify(r.body));
  }
  assert.equal((await admin("GET", "/api/admin/orders?q=%25")).body.found, 0, "search text is taken literally");
});

test("testimonials: samples in a test store, then the shop's own", async () => {
  const shown = async () => (await client()("GET", "/api/testimonials")).body;
  const before = await shown();
  assert.ok(before.every(t => !t.sample) || before.every(t => t.sample), "samples never mix with real ones");
  const t = { name: "Meena", place: "Salem", quote: "The cotton is soft and it fits just right.", productId: silk().id };
  assert.equal((await client()("POST", "/api/admin/testimonials", t)).status, 401);
  assert.equal((await admin("POST", "/api/admin/testimonials", { ...t, quote: "Nice" })).status, 400);
  assert.equal((await admin("POST", "/api/admin/testimonials", t)).status, 201);
  let list = await shown();
  assert.equal(list[0].name, "Meena");
  assert.ok(!list.some(x => x.sample));
  const [row] = (await admin("GET", "/api/admin/testimonials")).body;
  await admin("PUT", `/api/admin/testimonials/${row.id}`, { ...t, active: false });
  assert.ok(!(await shown()).some(x => x.name === "Meena"), "hidden when switched off");
  assert.equal((await admin("DELETE", `/api/admin/testimonials/${row.id}`)).status, 200);
  assert.equal((await admin("GET", "/api/admin/testimonials")).body.length, 0);
});

test("the dashboard has a figure for every day, and they add up", async () => {
  for (const days of [7, 30, 90]) {
    const d = (await admin("GET", "/api/admin/dashboard?days=" + days)).body;
    assert.equal(d.daily.length, days);
    assert.deepEqual([d.daily.at(-1).sales, d.daily.at(-1).orders], [d.today.sales, d.today.orders]);
    assert.ok(d.now.sales > 0);
    assert.equal(d.daily.reduce((n, x) => n + x.sales, 0), d.now.sales);
  }
});

test("private files aren't served", async () => {
  for (const p of ["/../backend/.env", "/%2e%2e/backend/.env", "/.old-theme/index.html", "/api/nothing"]) assert.equal((await client()("GET", p)).status, 404, p);
  assert.equal((await client()("POST", "/api/webhooks/razorpay", { event: "payment.captured" })).status, 400);
});

test("guest orders join the account with the same email, once the email is proven", async () => {
  await query("update product_variants set stock = 50 where product_id = $1", [silk().id]); // enough for the rest of the tests
  const email = "guest@example.com", guest = client();
  const { body: one } = await guest("POST", "/api/orders", orderBody({ email, phone: "9100000001" }));
  const { body: two } = await client()("POST", "/api/orders", orderBody({ email, phone: "9100000002" }));
  assert.equal(two.status, "confirmed", "one email can use several numbers");

  // someone who only knows the email sees nothing
  const stranger = client();
  const up = await stranger("POST", "/api/auth/signup", { name: "Guest", email: "GUEST@example.com", password: "long-enough", guestOrders: [{ number: one.id, token: "guessed" }] });
  assert.equal(up.status, 201, JSON.stringify(up.body));
  assert.equal(up.body.user.verified, false);
  assert.deepEqual([up.body.orders, up.body.user.phones], [[], []]);
  assert.equal(up.body.testCode, undefined);

  // the browser that placed an order can bring that one in straight away
  const here = await client()("POST", "/api/auth/login", { email, password: "long-enough", guestOrders: [{ number: one.id, token: one.token }] });
  assert.deepEqual(here.body.orders.map(o => o.id), [one.id]);
  assert.deepEqual(here.body.user.phones, ["9100000001"]);

  // the code from the email brings in the rest
  const code = outbox.filter(m => m.to === email).at(-1).text.match(/code is (\d{6})/)[1];
  assert.equal((await stranger("POST", "/api/me/email/code")).status, 429, "one code a minute");
  assert.equal((await stranger("POST", "/api/me/email/confirm", { code: code === "111111" ? "222222" : "111111" })).status, 400);
  const done = await stranger("POST", "/api/me/email/confirm", { code });
  assert.equal(done.body.user.verified, true, JSON.stringify(done.body));
  assert.deepEqual(done.body.orders.map(o => o.id), [two.id, one.id]);
  assert.deepEqual(done.body.user.phones.sort(), ["9100000001", "9100000002"]);

  // later guest orders with a confirmed email land in the account by themselves
  const { body: three } = await client()("POST", "/api/orders", orderBody({ email, phone: "9100000001" }));
  assert.equal((await stranger("GET", "/api/me")).body.orders[0].id, three.id);
});

test("codes stop working after five wrong tries", async () => {
  const c = client();
  await c("POST", "/api/auth/signup", { name: "Tries", email: "tries@example.com", password: "long-enough" });
  const code = outbox.at(-1).text.match(/code is (\d{6})/)[1];
  for (let i = 0; i < 5; i++) assert.equal((await c("POST", "/api/me/email/confirm", { code: code === "000000" ? "000001" : "000000" })).status, 400);
  assert.equal((await c("POST", "/api/me/email/confirm", { code })).body.code, "expired");
});

test("a password reset proves the email too", async () => {
  const email = "reset-me@example.com";
  const { body: o } = await client()("POST", "/api/orders", orderBody({ email }));
  const c = client();
  await c("POST", "/api/auth/signup", { name: "Reset", email, password: "long-enough" });
  assert.equal((await c("GET", "/api/me")).body.orders.length, 0);
  await c("POST", "/api/auth/forgot", { email });
  const token = outbox.at(-1).text.match(/token=(\S+)/)[1];
  await c("POST", "/api/auth/reset", { token, password: "another-password" });
  const back = await c("POST", "/api/auth/login", { email, password: "another-password" });
  assert.equal(back.body.user.verified, true);
  assert.deepEqual(back.body.orders.map(x => x.id), [o.id]);
});

test("a mobile number belongs to one email", async () => {
  const phone = "9200000001", a = client(), b = client();
  await a("POST", "/api/auth/signup", { name: "Asha", email: "asha@example.com", password: "long-enough" });
  await b("POST", "/api/auth/signup", { name: "Bhavna", email: "bhavna@example.com", password: "long-enough" });
  const mine = await a("POST", "/api/me/phones", { phone });
  assert.deepEqual([mine.body.phone, mine.body.phones], [phone, [phone]]);
  assert.equal((await b("POST", "/api/me/phones", { phone })).body.code, "phone");
  const blocked = await client()("POST", "/api/orders", orderBody({ email: "third@example.com", phone }));
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "phone");
  // the parcel can still go to that number: it is only the buyer's own number that is linked
  assert.equal((await b("POST", "/api/orders", orderBody({ phone: "9200000002", address: { ...ADDRESS, phone } }))).status, 201);
  assert.equal((await b("GET", "/api/me")).body.orders[0].email, "bhavna@example.com", "an account orders with its own email");

  // at the same moment, only one of them gets it
  const race = await Promise.all([a, b, client(), client()].map((c, i) => c("POST", "/api/orders", orderBody({ email: `race${i}@example.com`, phone: "9200000003" }))));
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409, 409, 409]);

  await a("POST", "/api/me/phones", { phone: "9200000004" });
  assert.equal((await a("PUT", "/api/me/phones/9200000004/main")).body.phone, "9200000004");
  assert.equal((await b("DELETE", "/api/me/phones/9200000004")).status, 400, "not theirs to remove");
  assert.equal((await b("DELETE", `/api/admin/customers/asha@example.com/phones/${phone}`)).status, 403);
  assert.equal((await admin("DELETE", `/api/admin/customers/asha@example.com/phones/${phone}`)).status, 200);
  assert.equal((await b("POST", "/api/me/phones", { phone })).status, 200, "free once an admin removes it");
});

test("cancelling a guest's only order frees their number", async () => {
  const phone = "9300000001";
  const { body: o } = await client()("POST", "/api/orders", orderBody({ email: "typo@exmaple.com", phone }));
  assert.equal((await client()("POST", "/api/orders", orderBody({ email: "typo@example.com", phone }))).body.code, "phone");
  await client()("POST", `/api/orders/${o.id}/cancel`, null, track(o));
  assert.equal((await client()("POST", "/api/orders", orderBody({ email: "typo@example.com", phone }))).status, 201);
});

test("admin sees one customer per email, and can correct an address before shipping", async () => {
  const { body: c } = await admin("GET", "/api/admin/customers/guest@example.com");
  assert.equal(c.orders, 3);
  assert.deepEqual(c.phones.sort(), ["9100000001", "9100000002"]);
  assert.ok(c.verified);
  const { body: found } = await admin("GET", "/api/admin/customers?q=9100000002");
  assert.deepEqual(found.list.map(x => x.email), ["guest@example.com"]);
  const number = c.list[0].number;
  const { body: o } = await admin("PUT", `/api/admin/orders/${number}/address`, { ...ADDRESS, line1: "14 New Street" });
  assert.equal(o.address.line1, "14 New Street");
  assert.equal(o.customer.orders, 3);
  assert.equal((await admin("POST", `/api/admin/orders/${number}/parcels`, {})).status, 201);
  assert.equal((await admin("PUT", `/api/admin/orders/${number}/address`, ADDRESS)).status, 409);
  assert.equal((await admin("GET", "/api/admin/customers/nobody@example.com")).status, 404);
});

test("the shop may call this server from its own address, and no other site may", async () => {
  const ask = (origin, method = "GET", path = "/api/store") => fetch(base + path, { method, headers: { origin, ...(method === "OPTIONS" && { "access-control-request-method": "PUT" }) } });
  const shop = "http://localhost:3000";
  const ok = await ask(shop);
  assert.deepEqual([ok.headers.get("access-control-allow-origin"), ok.headers.get("access-control-allow-credentials")], [shop, "true"]);
  assert.match(ok.headers.get("vary"), /Origin/);
  const refused = await ask(shop, "GET", "/api/admin/counts");
  assert.deepEqual([refused.status, refused.headers.get("access-control-allow-origin")], [401, shop], "the page can read why it was refused");
  const first = await ask(shop, "OPTIONS", "/api/admin/products/1");
  assert.equal(first.status, 204);
  for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assert.ok(first.headers.get("access-control-allow-methods").includes(m), m);
  assert.match(first.headers.get("access-control-allow-headers"), /Content-Type, X-Order-Token/);
  for (const origin of ["https://evil.example", "http://localhost:3000.evil.example", "null"]) for (const method of ["GET", "OPTIONS"]) {
    assert.equal((await ask(origin, method)).headers.get("access-control-allow-origin"), null, `${method} from ${origin}`);
  }
});
