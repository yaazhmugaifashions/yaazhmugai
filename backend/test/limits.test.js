/* Guessing and flooding are slowed down, and a tracked order gives nothing away */

process.env.NODE_ENV = "test";
process.env.TRUST_PROXY = "1"; // so each test can be a visitor with its own address

import test, { before, after } from "node:test";
import assert from "node:assert/strict";

const { connect, disconnect, migrate, query } = await import("../src/db.js");
const { seed } = await import("../src/seed.js");
const { createApp } = await import("../src/app.js");
const { outbox } = await import("../src/mail.js");
const { limits, clearOldAttempts } = await import("../src/limits.js");

let server, base, store, n = 0;
const visitor = (ip = `203.0.113.${++n}`) => {
  let cookie = "";
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + "/api" + path, { method, headers: { "x-forwarded-for": ip, ...(cookie && { cookie }), ...(body && { "Content-Type": "application/json" }), ...headers }, body: body && JSON.stringify(body) });
    if (res.headers.get("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
    return { status: res.status, body: await res.json(), wait: Number(res.headers.get("retry-after")) };
  };
};
const times = async (count, fn) => { const out = []; for (let i = 0; i < count; i++) out.push((await fn(i)).status); return out; };
const signUp = async (email, v = visitor()) => { assert.equal((await v("POST", "/auth/signup", { name: "Anu", email, password: "right-password" })).status, 201); return v; };
const login = (v, email, password = "wrong-password") => v("POST", "/auth/login", { email, password });
/* As if this much time had gone by */
const later = minutes => query("update attempts set locked_until = locked_until - make_interval(mins => $1), expires_at = expires_at - make_interval(mins => $1)", [minutes]);
const place = async (email, phone, payment = "cod") => {
  const p = store.products.find(x => x.slug === "dusk-silk-co-ord");
  const r = await visitor()("POST", "/orders", {
    clientKey: crypto.randomUUID(), email, phone, gift: "For Amma", speed: "standard", payment, coupon: null, expectedTotal: payment === "cod" ? 6539 : 6490,
    address: { name: "Anu Kumar", phone, line1: "12 Mill Road", line2: "", city: "Coimbatore", state: "Tamil Nadu", pin: "641001", label: "Home" },
    items: [{ id: p.id, colorId: p.colors[0].id, size: p.sizes[0], length: null, feeding: null, qty: 1 }],
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
};

before(async () => {
  await connect(); await migrate(); await seed();
  await query("update product_variants set stock = 99");
  limits.on = true;
  server = createApp().listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://localhost:${server.address().port}`;
  store = (await visitor()("GET", "/store")).body;
});
after(async () => { server.closeAllConnections(); server.close(); await disconnect(); });

test("after five wrong passwords there is a wait, and it doubles", async () => {
  await signUp("anu@example.com");
  const thief = visitor();
  assert.deepEqual(await times(5, () => login(thief, "anu@example.com")), [401, 401, 401, 401, 401]);
  const stop = await login(thief, "anu@example.com");
  assert.equal(stop.status, 429);
  assert.match(stop.body.error, /wait 1 minute and try again, or use Forgot password/);
  assert.ok(stop.wait > 50 && stop.wait <= 60);
  assert.equal((await login(thief, "anu@example.com", "right-password")).status, 429, "not even the right one, or it could be told apart");
  for (const wait of [2, 4, 8, 16, 32, 60, 60]) {
    await later(61);
    assert.equal((await login(thief, "ANU@example.com ")).status, 401, "one more try");
    const { status, wait: s } = await login(thief, "anu@example.com");
    assert.equal(status, 429);
    assert.ok(s > wait * 60 - 10 && s <= wait * 60, `${s} for ${wait} minutes`);
  }
  assert.equal((await login(visitor(), "anu@example.com", "right-password")).status, 200, "the owner, elsewhere, can still sign in");
});

test("sending many guesses at once doesn't get more of them in", async () => {
  await signUp("burst@example.com");
  const v = visitor();
  const all = await Promise.all(Array.from({ length: 15 }, () => login(v, "burst@example.com")));
  assert.equal(all.filter(r => r.status === 401).length, 5);
});

test("an email without an account is limited in the same way", async () => {
  const v = visitor();
  const said = []; for (let i = 0; i < 6; i++) said.push(await login(v, "nobody@example.com"));
  assert.deepEqual(said.map(r => r.status), [401, 401, 401, 401, 401, 429]);
  assert.match(said[5].body.error, /Too many wrong passwords/);
});

test("the right password clears the count", async () => {
  await signUp("slips@example.com");
  const v = visitor();
  for (let i = 0; i < 3; i++) {
    await times(4, () => login(v, "slips@example.com"));
    assert.equal((await login(v, "slips@example.com", "right-password")).status, 200);
  }
});

test("guesses from many addresses are slowed down too, and a new password ends the wait", async () => {
  await signUp("many@example.com");
  const tries = await times(21, () => login(visitor(), "many@example.com"));
  assert.deepEqual([tries.filter(s => s === 401).length, tries[20]], [20, 429]);
  const owner = visitor();
  assert.equal((await owner("POST", "/auth/forgot", { email: "many@example.com" })).status, 200);
  const token = outbox.at(-1).text.match(/token=(\S+)/)[1];
  assert.equal((await owner("POST", "/auth/reset", { token, password: "a-new-password" })).status, 200);
  assert.equal((await login(owner, "many@example.com", "a-new-password")).status, 200);
});

test("the current password can't be guessed from a session left open", async () => {
  const v = await signUp("open@example.com");
  const change = current => v("POST", "/me/password", { current, password: "another-password" });
  assert.deepEqual(await times(6, () => change("wrong")), [400, 400, 400, 400, 400, 429]);
  await later(2);
  assert.equal((await change("right-password")).status, 200);
});

test("nobody's inbox can be flooded", async () => {
  await signUp("inbox@example.com");
  const sent = (to, subject) => outbox.filter(m => m.to === to && subject.test(m.subject)).length;
  // from a different address each time, for an account and for an email we don't know
  for (const email of ["inbox@example.com", "unknown@example.com"]) assert.deepEqual(await times(5, () => visitor()("POST", "/auth/forgot", { email })), [200, 200, 200, 429, 429]);
  assert.equal(sent("inbox@example.com", /Reset/), 3);
  // and from one address, for many emails
  const v = visitor();
  assert.deepEqual((await times(11, i => v("POST", "/auth/forgot", { email: `p${i}@example.com` }))).slice(-2), [200, 429]);
});

test("email codes: one a minute, five an hour, and asking too soon costs nothing", async () => {
  const v = await signUp("codes@example.com");
  const ask = () => v("POST", "/me/email/code");
  for (let i = 0; i < 3; i++) assert.equal((await ask()).body.code, "recent");
  for (let i = 0; i < 5; i++) {
    await query("update email_codes set sent_at = now() - interval '2 minutes'");
    assert.equal((await ask()).status, 200);
  }
  await query("update email_codes set sent_at = now() - interval '2 minutes'");
  assert.equal((await ask()).body.code, "limit");
  assert.equal(outbox.filter(m => m.to === "codes@example.com").length, 6, "the first came with signing up");
  await later(61);
  assert.equal((await ask()).status, 200);
});

test("sign-ups, new arrival emails and coupon guesses have limits", async () => {
  const a = visitor(), b = visitor(), c = visitor();
  // the quick limit in memory is off in tests, so these are the stricter ones
  assert.equal((await times(21, i => a("POST", "/auth/signup", { name: "Bot", email: `bot${i}@example.com`, password: "long-enough" }))).filter(s => s === 429).length, 1);
  assert.equal((await times(16, i => b("POST", "/subscribe", { email: `bot${i}@example.com` }))).filter(s => s === 429).length, 1);
  for (let i = 0; i < 25; i++) assert.equal((await c("POST", "/coupons/check", { code: "yaazh10" })).status, 200, "a code that works doesn't count");
  assert.deepEqual((await times(21, i => c("POST", "/coupons/check", { code: "GUESS" + i }))).slice(-2), [400, 429]);
});

test("a tracked order shows where it is, and nothing private", async () => {
  const o = await place("track@example.com", "9400000001");
  assert.match(o.id, /^YM[2-9A-HJ-NP-Z]{8}$/);
  const r = await visitor()("POST", "/orders/track", { number: ` ${o.id.slice(0, 6)}-${o.id.slice(6)} `, email: "track@example.com" });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body).sort(), ["date", "id", "items", "mine", "parcels", "status"]);
  const all = JSON.stringify(r.body);
  for (const secret of [o.token, "Mill Road", "Coimbatore", "Anu Kumar", "9400000001", "track@example.com", "For Amma", "6539"]) assert.ok(!all.includes(secret), secret);
  assert.equal((await visitor()("POST", `/orders/${o.id}/cancel`, {})).status, 404);

  // a signed-in buyer is sent to the order in their account
  const buyer = await signUp("track@example.com");
  await query("update orders set user_id = (select id from users where email = 'track@example.com') where number = $1", [o.id]);
  assert.equal((await buyer("POST", "/orders/track", { number: o.id, email: "track@example.com" })).body.mine, true);
});

test("the private link goes to the order's own email, a few times at most", async () => {
  const o = await place("link@example.com", "9400000002", "online"); // not paid yet, so no email has been sent before
  const ask = (email, v = visitor()) => v("POST", "/orders/track/link", { number: o.id, email });
  assert.equal((await ask("thief@example.com")).status, 404);
  assert.equal(outbox.filter(m => m.to === "thief@example.com").length, 0);
  const r = await ask("link@example.com");
  assert.deepEqual(r.body, { ok: true });
  assert.ok(outbox.at(-1).to === "link@example.com" && outbox.at(-1).text.includes(`/order/${o.id}?t=${o.token}`));
  assert.deepEqual(await times(3, () => ask("link@example.com")), [200, 200, 429]);
});

test("order numbers and emails can't be tried out", async () => {
  const o = await place("owner@example.com", "9400000003"), v = visitor();
  assert.deepEqual((await times(21, i => v("POST", "/orders/track", { number: "YM2222222" + i, email: "owner@example.com" }))).slice(-2), [404, 429]);
  // one order, guessing its email from many addresses
  assert.deepEqual((await times(11, i => visitor()("POST", "/orders/track", { number: o.id, email: `try${i}@example.com` }))).slice(-2), [404, 429]);
});

test("a visitor can't place orders without end", async () => {
  const v = visitor();
  const tries = await times(41, () => v("POST", "/orders", { clientKey: crypto.randomUUID(), email: "x@example.com", phone: "9400000009", gift: "", speed: "standard", payment: "cod", expectedTotal: 1,
    address: { name: "X", phone: "9400000009", line1: "1", city: "C", state: "Tamil Nadu", pin: "641001" }, items: [{ id: "nothing", colorId: 1, size: "M", qty: 1 }] }));
  assert.deepEqual(tries.slice(-2), [409, 429]);
});

test("counts hold no emails or addresses, and old ones are cleared away", async () => {
  const rows = await query("select key from attempts");
  assert.ok(rows.length > 10 && rows.every(r => /^[0-9a-f]{64}$/.test(r.key)));
  await later(60 * 25);
  await clearOldAttempts();
  assert.equal((await query("select 1 from attempts")).length, 0);
});

test("only coupons meant for everyone are sent to everyone", () => {
  assert.deepEqual(store.coupons.map(c => c.code).sort(), ["FESTIVE400", "FIRSTBUD"]);
  assert.ok(!JSON.stringify(store).includes("YAAZH10"));
});
