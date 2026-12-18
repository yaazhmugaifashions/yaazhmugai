/* Orders from before payment records were kept are brought into them */

process.env.NODE_ENV = "test";

import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = await PGlite.create();
after(() => db.close());
const run = async name => db.exec(await fs.readFile(new URL(`../db/migrations/${name}`, import.meta.url), "utf8"));

test("old payments and refunds are carried over", async () => {
  for (const f of ["001_init.sql", "002_testimonials.sql", "003_customers.sql"]) await run(f);
  const add = (number, status, pay, gateway, event) => db.exec(
    `insert into orders (number, access_token, client_key, email, address, speed, status, payment_method, payment_status, gateway_payment, subtotal, total)
     values ('${number}', 't', '${number}', 'a@example.com', '{}', 'standard', '${status}', '${gateway ? "online" : "cod"}', '${pay}', ${gateway ? `'${gateway}'` : "null"}, 1500, 1500);
     ${event ? `insert into order_events (order_id, text) select id, '${event}' from orders where number = '${number}';` : ""}`);
  await add("A1", "confirmed", "paid", "test_payment");
  await add("A2", "delivered", "paid", "test_payment");
  await add("A3", "cancelled", "refunded", "pay_a", "Refunded ₹1,200 through Razorpay");
  await add("A4", "cancelled", "refunding", "pay_b");
  await add("A5", "returned", "refunded", null);
  await add("A6", "delivered", "paid", null);
  await add("A7", "pending", "unpaid", null);
  await run("004_payments.sql");
  const { rows: pays } = await db.query("select o.number, p.gateway_id, p.status, p.amount from payments p join orders o on o.id = p.order_id order by 1");
  assert.deepEqual(pays.map(p => Object.values(p)), [["A1", "test_A1", "captured", 150000], ["A2", "test_A2", "captured", 150000], ["A3", "pay_a", "captured", 150000], ["A4", "pay_b", "captured", 150000]]);
  const { rows: refunds } = await db.query("select o.number, r.amount, r.status from refunds r join orders o on o.id = r.order_id order by 1");
  assert.deepEqual(refunds.map(p => Object.values(p)), [["A3", 120000, "processed"], ["A4", 150000, "sending"], ["A5", 150000, "processed"]]);
});

test("older orders get parcels, returns and a price for every piece", async () => {
  const add = (number, status, pay, over = {}) => {
    const v = { method: "online", courier: "", delivered: null, asked: null, reason: "", discount: 0, ...over };
    return db.query(`insert into orders (number, access_token, client_key, email, address, phone, speed, status, payment_method, payment_status, subtotal, discount, total, courier, tracking_number, delivered_at, return_asked_at, return_reason)
      values ($1, 't', $1, 'b@example.com', '{}', '', 'standard', $2, $3, $4, 1000, $5, $6, $7, $7, $8, $9, $10)`, [number, status, v.method, pay, v.discount, 1000 - v.discount, v.courier, v.delivered, v.asked, v.reason]);
  };
  const cod = { method: "cod" }, when = "2026-12-01T10:00:00Z";
  await add("B1", "confirmed", "paid", { discount: 100 });
  await add("B2", "shipped", "unpaid", { ...cod, courier: "DTDC" });
  await add("B3", "delivered", "paid", { delivered: when, asked: when, reason: "Too big" });
  await add("B4", "returned", "refund_due", { delivered: when });
  await add("B5", "returned", "unpaid", cod); // refused at the door
  await add("B6", "cancelled", "unpaid", cod);
  await add("B7", "cancelled", "refund_due");
  await db.exec(`insert into order_items (order_id, name, color, size, price, qty) select o.id, 'Kurta', 'Blue', 'M', x.price, x.qty from orders o cross join (values (333, 1), (333, 1), (167, 2)) x (price, qty) where o.number like 'B%'`);
  for (const f of ["005_cancellations.sql", "006_parcels_returns.sql"]) await run(f);

  const rows = async sql => (await db.query(sql)).rows.map(r => Object.values(r));
  assert.deepEqual(await rows("select number, status, payable, refund_owed from orders where number like 'B%' order by 1"), [
    ["B1", "confirmed", 900, 0], ["B2", "shipped", 1000, 0], ["B3", "delivered", 1000, 0], ["B4", "returned", 1000, 1000], ["B5", "cancelled", 0, 0], ["B6", "cancelled", 0, 0], ["B7", "cancelled", 1000, 1000]]);
  assert.deepEqual((await rows("select i.discount from order_items i join orders o on o.id = i.order_id where o.number = 'B1' order by i.id")).flat(), [33, 33, 34], "the coupon is shared to the rupee");
  assert.deepEqual(await rows("select o.number, s.no, s.status, s.courier, s.collect, (select sum(qty)::int from shipment_items x where x.shipment_id = s.id) from shipments s join orders o on o.id = s.order_id where o.number like 'B%' order by 1"), [
    ["B2", 1, "shipped", "DTDC", 1000, 4], ["B3", 1, "delivered", "", 0, 4], ["B4", 1, "delivered", "", 0, 4], ["B5", 1, "undelivered", "", 1000, 4]]);
  assert.deepEqual(await rows("select o.number, r.status, r.details, r.amount from returns r join orders o on o.id = r.order_id where o.number like 'B%' order by 1"), [["B3", "asked", "Too big", 0], ["B4", "received", "", 1000]]);
  assert.deepEqual(await rows("select o.number, sum(i.cancelled)::int as off, sum(i.returned)::int as back from order_items i join orders o on o.id = i.order_id group by 1 having sum(i.cancelled + i.returned) > 0 order by 1"), [["B4", 0, 4], ["B5", 4, 0], ["B6", 4, 0], ["B7", 4, 0]]);
  // from the first test: what was refunded earlier is remembered
  assert.deepEqual(await rows("select number, refund_owed from orders where refund_owed > 0 and number like 'A%' order by 1"), [["A3", 1200], ["A4", 1500], ["A5", 1500]]);
});

test("sarees, dupattas, Workday and Weekend leave the shop; short kurtis become Kurtis", async () => {
  await db.exec(`
    insert into categories (id, name, singular, nav_label) values ('short-kurtis', 'Short kurtis', 'short kurti', 'Kurtis'), ('sarees', 'Sarees', 'saree', ''), ('dupattas', 'Dupattas', 'dupatta', '');
    insert into occasions (id, name) values ('everyday', 'Everyday'), ('work', 'Workday'), ('weekend', 'Weekend');
    insert into products (id, slug, name, category_id, occasion_id, hue, price, sizes, status) values
      ('K1', 'k1', 'Kurti', 'short-kurtis', 'work', 'blue', 900, '{M}', 'active'),
      ('S1', 's1', 'Saree', 'sarees', 'weekend', 'red', 6000, '{Free Size}', 'active'),
      ('D1', 'd1', 'Dupatta', 'dupattas', null, 'red', 900, '{Free Size}', 'draft');
    update settings set data = '{"heroText": "Maxis, salwar sets, kurtis and sarees in sizes XS to 2XL, delivered across India.", "featureOccasion": "weekend"}';`);
  await run("007_catalogue_tidy.sql");

  const rows = async sql => (await db.query(sql)).rows.map(r => Object.values(r));
  assert.deepEqual(await rows("select id, name, singular from categories where id = 'short-kurtis'"), [["short-kurtis", "Kurtis", "kurti"]]);
  assert.deepEqual(await rows("select id, status, occasion_id from products where id in ('K1', 'S1', 'D1') order by id"), [["D1", "archived", null], ["K1", "active", "everyday"], ["S1", "archived", "everyday"]]);
  assert.deepEqual(await rows("select id from occasions order by id"), [["everyday"]]);
  const [{ data }] = (await db.query("select data from settings")).rows;
  assert.equal(data.heroText, "Maxis, salwar sets, kurtis and co-ords in sizes XS to 2XL, delivered across India.");
  assert.equal(data.featureOccasion, "festive");
});

test("order numbers can't be counted through, and an unannounced coupon is private", async () => {
  await db.exec("insert into coupons (code, type, value, label) values ('YAAZH10', 'pct', 10, '10% off'), ('FIRSTBUD', 'pct', 15, '15% off')");
  await run("008_security.sql");
  const rows = async sql => (await db.query(sql)).rows.map(r => Object.values(r));
  assert.deepEqual(await rows("select code, is_public from coupons order by code"), [["FIRSTBUD", true], ["YAAZH10", false]]);
  assert.equal((await rows("select 1 from orders where number = 'A1'")).length, 1, "earlier orders keep their numbers");
  const made = (await rows("select new_order_number() from generate_series(1, 3000)")).flat();
  assert.equal(new Set(made).size, 3000);
  assert.ok(made.every(n => /^YM[2-9A-HJ-NP-Z]{8}$/.test(n)), made[0]);
  for (let i = 2; i < 10; i++) assert.equal(new Set(made.map(n => n[i])).size, 32, "every place uses every letter");
});
