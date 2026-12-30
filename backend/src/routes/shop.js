/* Public API: catalogue, accounts, checkout and orders */

import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config, live, paymentMode } from "../config.js";
import { query, tx } from "../db.js";
import { HUES, SIZES, LENGTHS, FEEDING_OPTIONS, STATES } from "../constants.js";
import { bad, check, conflict, notFound, HttpError } from "../http.js";
import { getCategories, getOccasions, getProducts, getSettings } from "../catalogue.js";
import { checkPassword, endSession, hashPassword, hashToken, newToken, publicUser, requireUser, startSession } from "../auth.js";
import * as orders from "../orders.js";
import * as payments from "../payments.js";
import * as customers from "../customers.js";
import { canInvoice, invoiceFile, makeInvoice } from "../invoice.js";
import * as mail from "../mail.js";
import { afterLogin, afterPasswordChange, allow, beforeLogin, beforePasswordChange, giveBack, ipOf } from "../limits.js";
import * as s from "../schemas.js";

export const shop = Router();

/* A quick first limit for each visitor, kept in memory. The stricter ones are in limits.js. */
const limit = (max, minutes) => rateLimit({
  windowMs: minutes * 60000, limit: max, standardHeaders: true, legacyHeaders: false, skip: () => config.test,
  message: { error: "Too many tries. Please wait a few minutes." },
});
const authLimit = limit(20, 15), formLimit = limit(60, 15), payLimit = limit(120, 15), invoiceLimit = limit(60, 15);

/* ---------------- Catalogue ---------------- */

/* Every visitor needs the whole catalogue, so it is kept in memory for a moment.
   app.js drops the copy whenever anything is written. */
let shelf = null, lastGood = null; // lastGood is shown only while the database can't be reached
export const clearStore = () => { shelf = null; };
export async function getStore() {
  if (!shelf || shelf.until < Date.now()) {
    const mine = shelf = { until: Date.now() + 30000, data: readStore() };
    mine.data.then(d => { lastGood = d; }, () => { if (shelf === mine) shelf = null; });
  }
  return shelf.data.catch(e => {
    if (!lastGood) throw e;
    console.error("Store not read, showing the last copy:", e.message);
    return lastGood; // checkout still checks prices and stock
  });
}
shop.get("/store", async (req, res) => res.json(await getStore()));
async function readStore() {
  const [settings, categories, occasions, products, coupons] = await Promise.all([
    getSettings(), getCategories(), getOccasions(), getProducts(),
    query("select * from coupons where active and is_public and (ends_at is null or ends_at > now()) and (max_uses is null or used_count < max_uses) order by created_at, code"),
  ]);
  const { lowStockAt, autoRefund, ...shown } = settings;
  // a category or occasion with nothing on sale stays out of the menus and filters
  const used = key => new Set(products.map(p => p[key]));
  const cats = used("category"), edits = used("edit");
  return {
    settings: { ...shown, onlinePayment: paymentMode !== "off", testPayment: paymentMode === "test" },
    categories: categories.filter(c => cats.has(c.id)).map(c => ({ id: c.id, name: c.name, one: c.singular, note: c.note, nav: c.nav_label })),
    occasions: occasions.filter(o => edits.has(o.id)).map(o => ({ id: o.id, name: o.name, line: o.line, nav: o.nav_label, looks: [o.look_one, o.look_two] })),
    coupons: coupons.map(orders.publicCoupon),
    hues: HUES, sizes: SIZES, lengths: LENGTHS, feedingOptions: FEEDING_OPTIONS, states: STATES, products,
  };
}

/* For the foot of the home page: testimonials added in the admin panel, then recent good reviews.
   The local test store shows sample text, marked as such, until it has some of its own. */
const SAMPLES = [
  ["Customer name", "City", "A customer's words go here. Add real ones from the admin panel, under Testimonials, and these samples disappear."],
  ["Customer name", "City", "Two or three sentences work best: what they bought, how it fits, and where they wore it."],
  ["Customer name", "City", "You can link a testimonial to a product, and its picture appears beside the name."],
].map(([name, place, quote], i) => ({ id: "s" + i, name, place, quote, productId: null, rating: null, sample: true }));
shop.get("/testimonials", async (req, res) => {
  const [own, reviews] = await Promise.all([
    query(`select 't' || id as id, name, place, quote, product_id as "productId", null::int as rating from testimonials where active order by position, id desc limit 12`),
    query(`select 'r' || r.id as id, split_part(u.name, ' ', 1) as name, '' as place, r.body as quote, r.product_id as "productId", r.rating
           from reviews r join users u on u.id = r.user_id join products p on p.id = r.product_id and p.status = 'active'
           where r.status = 'published' and r.rating >= 4 and length(r.body) <= 400 order by r.created_at desc limit 6`),
  ]);
  const list = [...own, ...reviews].slice(0, 12);
  res.json(list.length || live.db || config.production ? list : SAMPLES);
});

/* A piece can be reviewed as soon as its own parcel has arrived */
const BOUGHT = `select 1 from orders o join order_items i on i.order_id = o.id join shipment_items x on x.order_item_id = i.id join shipments s on s.id = x.shipment_id
  where o.user_id = $1 and i.product_id = $2 and s.status = 'delivered' limit 1`;
shop.get("/products/:id/reviews", async (req, res) => {
  const list = await query(
    `select r.id::int, split_part(u.name, ' ', 1) as name, r.rating, r.title, r.body, r.created_at as date
     from reviews r join users u on u.id = r.user_id where r.product_id = $1 and r.status = 'published' order by r.created_at desc limit 100`, [req.params.id]);
  let mine = null, canReview = false;
  if (req.user) {
    [mine] = await query("select rating, title, body, status from reviews where product_id = $1 and user_id = $2", [req.params.id, req.user.id]);
    canReview = !mine && (await query(BOUGHT, [req.user.id, req.params.id])).length > 0;
  }
  res.json({ list, mine: mine || null, canReview });
});
shop.post("/products/:id/reviews", requireUser, formLimit, async (req, res) => {
  const d = check(s.review, req.body);
  if (!(await query(BOUGHT, [req.user.id, req.params.id])).length) throw new HttpError(403, "You can review a piece once it has been delivered to you");
  const [r] = await query("insert into reviews (product_id, user_id, rating, title, body) values ($1,$2,$3,$4,$5) on conflict do nothing returning id",
    [req.params.id, req.user.id, d.rating, d.title, d.body]);
  if (!r) throw conflict("You've already reviewed this piece");
  res.status(201).json({ ok: true });
});

shop.post("/subscribe", formLimit, async (req, res) => {
  const { email } = check(z.object({ email: s.email }), req.body);
  await allow("subscribe", ipOf(req), 15, 60);
  await query("insert into subscribers (email) values ($1) on conflict do nothing", [email]);
  res.json({ ok: true });
});

shop.post("/coupons/check", formLimit, async (req, res) => {
  const d = check(z.object({
    code: z.string().trim().min(1, "Enter a code").max(40),
    items: z.array(z.object({ id: z.string().max(40), qty: z.number().int().min(1).max(10) })).max(50).default([]), // what is in the bag, for codes with a minimum
  }), req.body);
  await allow("coupon", ipOf(req), 20, 60, "Too many codes tried."); // private codes can't be found by guessing
  const coupon = await orders.findCoupon(query, d.code, { email: req.user?.email, userId: req.user?.id });
  await giveBack("coupon", ipOf(req));
  const prices = new Map((await query("select id, price from products where status = 'active' and id = any($1::text[])", [d.items.map(i => i.id)])).map(p => [p.id, p.price]));
  orders.checkMinimum(coupon, d.items.reduce((n, i) => n + (prices.get(i.id) || 0) * i.qty, 0));
  res.json(orders.publicCoupon(coupon));
});

/* ---------------- Account ---------------- */

const getAddresses = userId => query(
  `select id::int, label, name, phone, line1, line2, city, state, pin, is_default as "isDefault" from addresses where user_id = $1 order by is_default desc, id`, [userId]);
const getWishlist = async userId => (await query("select product_id from wishlist_items where user_id = $1 order by created_at desc", [userId])).map(w => w.product_id);
const userById = async id => (await query("select id, email, name, phone, dob::text as dob, role, created_at as joined, email_verified_at is not null as verified from users where id = $1", [id]))[0];

const userData = async user => ({ ...publicUser(user), phones: await customers.getPhones(user) });
async function accountData(user) {
  if (!user) return { user: null, addresses: [], orders: [], wishlist: [] };
  const [shown, settings, addresses, list, wishlist] = await Promise.all([userData(user), getSettings(), getAddresses(user.id), orders.getUserOrders(user.id), getWishlist(user.id)]);
  return { user: shown, addresses, orders: list.map(o => orders.publicOrder(o, settings)), wishlist };
}

shop.get("/me", async (req, res) => {
  if (req.user) await customers.linkWhileTesting(req.user);
  res.json(await accountData(req.user));
});

shop.post("/auth/signup", authLimit, async (req, res) => {
  const d = check(s.signup, req.body);
  await allow("signup", ipOf(req), 20, 60);
  const [u] = await query("insert into users (email, password_hash, name) values ($1,$2,$3) on conflict (email) do nothing returning id", [d.email, await hashPassword(d.password), d.name]);
  if (!u) throw conflict("There is already an account with that email. Try signing in.", { fields: { email: "Already registered" } });
  const user = await userById(u.id);
  await customers.linkOrders(query, user, d.guestOrders);
  const testCode = await customers.sendCode(user);
  await startSession(res, u.id);
  res.status(201).json({ ...await accountData(await userById(u.id)), testCode });
});
shop.post("/auth/login", authLimit, async (req, res) => {
  const d = check(s.login, req.body), ip = ipOf(req);
  await beforeLogin(d.email, ip);
  const [u] = await query("select id, password_hash from users where email = $1", [d.email]);
  if (!(await checkPassword(d.password, u?.password_hash))) throw new HttpError(401, "That email and password don't match");
  await afterLogin(d.email, ip);
  await customers.linkOrders(query, await userById(u.id), d.guestOrders);
  await startSession(res, u.id);
  const user = await userById(u.id);
  if (user.role === "admin") await query("insert into admin_log (email, action) values ($1, 'Signed in')", [user.email]);
  res.json(await accountData(user));
});
shop.post("/auth/logout", async (req, res) => { await endSession(req, res); res.json({ ok: true }); });

shop.post("/auth/forgot", authLimit, async (req, res) => {
  const { email } = check(z.object({ email: s.email }), req.body);
  await allow("forgot-ip", ipOf(req), 10, 60);
  await allow("forgot", email, 3, 60, "We've already sent a few links to this email if it has an account. Please check your inbox and spam."); // the same for emails we don't know
  const [u] = await query("select id, email, name from users where email = $1", [email]);
  if (u) {
    const token = newToken();
    await query("delete from password_resets where user_id = $1 or expires_at < now()", [u.id]);
    await query("insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [hashToken(token), u.id]);
    mail.passwordReset(u, token);
  }
  res.json({ ok: true }); // same answer either way
});
shop.post("/auth/reset", authLimit, async (req, res) => {
  const d = check(z.object({ token: z.string().min(10).max(100), password: s.password }), req.body);
  const hash = await hashPassword(d.password);
  const user = await tx(async q => {
    const [r] = await q("delete from password_resets where token_hash = $1 and expires_at > now() returning user_id", [hashToken(d.token)]);
    if (!r) return null;
    await q("update users set password_hash = $1 where id = $2", [hash, r.user_id]);
    await q("delete from sessions where user_id = $1", [r.user_id]);
    // the link went to their inbox, so this also proves the email is theirs
    const [u] = await q("select id, email from users where id = $1", [r.user_id]);
    await customers.confirmEmail(q, u);
    return u;
  });
  if (!user) throw bad("This link has expired or was already used. Ask for a new one.");
  await afterLogin(user.email, ipOf(req), { signedIn: false });
  res.json({ ok: true });
});

shop.patch("/me", requireUser, async (req, res) => {
  const d = check(s.profile, req.body);
  await query("update users set name = $1, dob = $2 where id = $3", [d.name, d.dob || null, req.user.id]);
  res.json(await userData(await userById(req.user.id)));
});

/* Confirming the email brings in orders placed with it before there was an account */
shop.post("/me/email/code", requireUser, authLimit, async (req, res) => {
  const limits = [["code-ip", ipOf(req), 20], ["code", req.user.id, 5]];
  for (const [name, who, max] of limits) await allow(name, who, max, 60, "We've sent you several codes already.");
  try { res.json({ ok: true, testCode: await customers.sendCode(req.user) }); }
  catch (e) { for (const [name, who] of limits) await giveBack(name, who); throw e; } // nothing was sent
});
shop.post("/me/email/confirm", requireUser, authLimit, async (req, res) => {
  const { code } = check(z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6 digits from the email") }), req.body);
  await customers.checkCode(req.user, code);
  res.json(await accountData(await userById(req.user.id)));
});

const phoneOf = data => check(z.object({ phone: s.phone }), data).phone;
shop.post("/me/phones", requireUser, formLimit, async (req, res) => { await customers.addPhone(req.user, phoneOf(req.body)); res.json(await userData(await userById(req.user.id))); });
shop.put("/me/phones/:phone/main", requireUser, async (req, res) => { await customers.setMainPhone(req.user, phoneOf(req.params)); res.json(await userData(await userById(req.user.id))); });
shop.delete("/me/phones/:phone", requireUser, async (req, res) => {
  const phone = phoneOf(req.params);
  if (!(await customers.getPhones(req.user)).includes(phone)) throw bad("That number isn't on your account");
  await customers.removePhone(req.user.email, phone);
  res.json(await userData(await userById(req.user.id)));
});
shop.post("/me/password", requireUser, authLimit, async (req, res) => {
  const d = check(z.object({ current: z.string().max(200), password: s.password }), req.body);
  await beforePasswordChange(req.user.id);
  const [u] = await query("select password_hash from users where id = $1", [req.user.id]);
  if (!(await checkPassword(d.current, u.password_hash))) throw bad("Your current password isn't right", { fields: { current: "Not right" } });
  await afterPasswordChange(req.user.id);
  await query("update users set password_hash = $1 where id = $2", [await hashPassword(d.password), req.user.id]);
  await query("delete from sessions where user_id = $1", [req.user.id]); // sign out everywhere else
  await startSession(res, req.user.id);
  res.json({ ok: true });
});

const addressBody = s.address.extend({ isDefault: z.boolean().default(false) });
async function writeAddress(user, id, body) {
  const d = check(addressBody, body);
  await tx(async q => {
    const [{ n }] = await q("select count(*)::int as n from addresses where user_id = $1", [user.id]);
    if (!id && n >= 20) throw bad("You can save up to 20 addresses");
    const makeDefault = d.isDefault || n === 0;
    if (makeDefault) await q("update addresses set is_default = false where user_id = $1", [user.id]);
    const v = [d.label, d.name, d.phone, d.line1, d.line2, d.city, d.state, d.pin, makeDefault, user.id];
    const rows = id
      ? await q("update addresses set label=$1, name=$2, phone=$3, line1=$4, line2=$5, city=$6, state=$7, pin=$8, is_default = is_default or $9 where user_id=$10 and id=$11 returning id", [...v, id])
      : await q("insert into addresses (label, name, phone, line1, line2, city, state, pin, is_default, user_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id", v);
    if (!rows.length) throw notFound("Address");
  });
  return getAddresses(user.id);
}
const idParam = req => { const n = Number(req.params.id); if (!Number.isSafeInteger(n)) throw notFound("Address"); return n; };
shop.post("/me/addresses", requireUser, async (req, res) => res.json(await writeAddress(req.user, null, req.body)));
shop.put("/me/addresses/:id", requireUser, async (req, res) => res.json(await writeAddress(req.user, idParam(req), req.body)));
shop.delete("/me/addresses/:id", requireUser, async (req, res) => {
  await query("delete from addresses where id = $1 and user_id = $2", [idParam(req), req.user.id]);
  await query(`update addresses set is_default = true where id = (select min(id) from addresses where user_id = $1)
               and not exists (select 1 from addresses where user_id = $1 and is_default)`, [req.user.id]);
  res.json(await getAddresses(req.user.id));
});

/* Adds and removes saved pieces, and returns the full list */
const idList = z.array(z.string().max(40)).max(200).default([]);
shop.post("/me/wishlist", requireUser, async (req, res) => {
  const { add, remove } = check(z.object({ add: idList, remove: idList }), req.body);
  if (add.length) await query("insert into wishlist_items (user_id, product_id) select $1::uuid, id from products where id = any($2::text[]) on conflict do nothing", [req.user.id, add]);
  if (remove.length) await query("delete from wishlist_items where user_id = $1 and product_id = any($2::text[])", [req.user.id, remove]);
  res.json(await getWishlist(req.user.id));
});

/* ---------------- Orders ---------------- */

const show = async o => orders.publicOrder(o, await getSettings());
const reload = async o => show(await orders.getOrder(o.number));
/* Signed-in buyers see their own orders; guests send the private token from their order link */
const mine = req => orders.getOrderFor(req.params.number, { user: req.user, token: req.get("x-order-token") });

shop.post("/orders", formLimit, async (req, res) => {
  const d = check(s.order, req.body);
  await allow("order", ipOf(req), 40, 60, "Too many orders from your connection.");
  res.status(201).json(await show(await orders.placeOrder(d, req.user)));
});
/* An order number and its email are easy to come by, so they only show where the order is. Changing
   it, or seeing who bought it, takes the account or the private link. */
async function findTracked(req) {
  const d = check(z.object({ number: z.string().trim().toUpperCase().max(30).transform(n => n.replace(/[^A-Z0-9]/g, "")), email: s.email }), req.body);
  const tries = [["track-ip", ipOf(req), 20], ["track", d.number, 10]];
  for (const [name, who, max] of tries) await allow(name, who, max, 60);
  const [o] = await query("select number from orders where number = $1 and email = $2", [d.number, d.email]);
  if (!o) throw new HttpError(404, "We couldn't find an order with that number and email");
  for (const [name, who] of tries) await giveBack(name, who);
  return orders.getOrder(o.number);
}
shop.post("/orders/track", authLimit, async (req, res) => {
  const o = await findTracked(req);
  res.json({ ...orders.trackedOrder(o), mine: !!req.user && o.user_id === req.user.id });
});
/* The private link goes to the order's own email, never to the screen */
shop.post("/orders/track/link", authLimit, async (req, res) => {
  const o = await findTracked(req);
  await allow("link", o.number, 3, 60, "We've already emailed this link a few times. Please check your inbox and spam.");
  mail.orderLink(o);
  res.json({ ok: true });
});
shop.get("/orders/:number", async (req, res) => res.json(await show(await mine(req))));
shop.get("/orders/:number/invoice", invoiceLimit, async (req, res) => {
  const o = await mine(req);
  if (!canInvoice(o)) throw conflict(o.status === "pending" ? "Your invoice will be ready once the order is paid for" : "There is no invoice for this order");
  const [settings, [buyer]] = await Promise.all([getSettings(), query("select name from users where id = $1", [o.user_id])]);
  res.attachment(invoiceFile(o)).type("pdf").send(await makeInvoice(o, settings, buyer?.name));
});
shop.post("/orders/:number/pay", payLimit, async (req, res) => res.json(await payments.startPayment(await mine(req))));
shop.post("/orders/:number/pay/test", payLimit, async (req, res) => {
  const o = await mine(req);
  await payments.confirmTestPayment(o);
  res.json(await reload(o));
});
shop.post("/orders/:number/pay/confirm", payLimit, async (req, res) => {
  const o = await mine(req);
  await payments.confirmGatewayPayment(o, check(z.object({ paymentId: z.string().min(5).max(60), signature: z.string().min(10).max(200) }), req.body));
  res.json(await reload(o));
});
/* The payment window was closed: some banks finish a moment later, so ask Razorpay */
shop.post("/orders/:number/pay/check", payLimit, async (req, res) => {
  const o = await mine(req);
  try { res.json(await show(o.status === "pending" ? await payments.checkOrder(o.number) : o)); }
  catch (e) { console.error("Payment check failed:", e.message); throw new HttpError(502, "We couldn't check your payment just now. This page will update by itself."); }
});
shop.post("/orders/:number/cancel", formLimit, async (req, res) => {
  const o = await mine(req);
  const { items, reason } = check(s.cancel, req.body); // some of the pieces, or all of them
  res.json(await show(await payments.cancelSafely(o.number, { items, reason, from: orders.CUSTOMER_CANCELS, by: "customer" })));
});
shop.post("/orders/:number/returns", formLimit, async (req, res) => {
  const o = await mine(req);
  await orders.askReturn(o.number, check(s.returnAsk, req.body));
  res.status(201).json(await reload(o));
});
shop.post("/orders/:number/returns/:id/withdraw", formLimit, async (req, res) => {
  const o = await mine(req), id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) throw notFound("Return");
  await orders.withdrawReturn(o.number, id);
  res.json(await reload(o));
});
