/* Customers. An email address is who a customer is, whether or not they have an account.
   A mobile number belongs to one email only, and one email can have several numbers.

   Orders placed as a guest join the account with the same email, but only once the
   shopper has shown the email is theirs: with the code we send, by resetting the password
   from an email, or, for a single order, with that order's private token. Otherwise
   anyone could sign up with a stranger's email and read their orders. */

import crypto from "node:crypto";
import { query, tx } from "./db.js";
import { config, live } from "./config.js";
import { HttpError, bad, conflict } from "./http.js";
import { hashToken, sameText } from "./auth.js";
import * as mail from "./mail.js";

const MAX_PHONES = 10;
/* False only on a test server without email: no code can arrive, so it is shown on screen
   and proves nothing. Orders then join on the email alone. Never so on a live server. */
const CODES_COUNT = live.mail || config.production || config.test;
const CODE_MINUTES = 15, CODE_TRIES = 5, RESEND_SECONDS = CODES_COUNT ? 60 : 0;

/* ---------------- Mobile numbers ---------------- */

/* Gives a number to an email, or throws if it is already someone else's.
   Runs inside the caller's transaction, so two people can't both get it. */
export async function claimPhone(q, { phone, email, userId = null }) {
  const [added] = await q("insert into customer_phones (phone, email, user_id) values ($1, $2, $3) on conflict (phone) do nothing returning phone", [phone, email, userId]);
  if (added) {
    const [{ n }] = await q("select count(*)::int as n from customer_phones where email = $1", [email]);
    if (n > MAX_PHONES) throw bad(`You can use up to ${MAX_PHONES} mobile numbers with one email`, { code: "phone", fields: { phone: "Too many numbers" } });
  } else {
    const [owner] = await q("select email from customer_phones where phone = $1", [phone]);
    if (owner?.email !== email) {
      throw conflict("This mobile number is already linked to another email. Use that email, or a different number.", { code: "phone", fields: { phone: "Already linked to another email" } });
    }
    if (userId) await q("update customer_phones set user_id = $1 where phone = $2", [userId, phone]);
  }
  if (userId) await q("update users set phone = $1 where id = $2 and phone = ''", [phone, userId]);
}

/* An order that came to nothing shouldn't keep a guest's number tied to a mistyped email */
export const releasePhone = (q, { phone, email }) => q(
  `delete from customer_phones c where phone = $1 and email = $2 and user_id is null
   and not exists (select 1 from orders o where o.phone = c.phone and o.email = c.email and o.status <> 'cancelled')`, [phone, email]);

/* Until the email is confirmed, an account only sees numbers it added itself */
export const getPhones = async u => (await query(
  "select phone from customer_phones where user_id = $1 or ($2 and email = $3) order by phone = $4 desc, created_at, phone", [u.id, u.verified, u.email, u.phone])).map(r => r.phone);

export const addPhone = (user, phone) => tx(q => claimPhone(q, { phone, email: user.email, userId: user.id }));

export async function setMainPhone(user, phone) {
  if (!(await getPhones(user)).includes(phone)) throw bad("That number isn't on your account");
  await query("update users set phone = $1 where id = $2", [phone, user.id]);
}

/* Used by the shopper, and by admins to free a number for someone else */
export async function removePhone(email, phone) {
  return tx(async q => {
    const [gone] = await q("delete from customer_phones where phone = $1 and email = $2 returning phone", [phone, email]);
    if (!gone) throw bad("That number isn't linked to this email");
    await q(`update users u set phone = coalesce((select c.phone from customer_phones c where c.user_id = u.id order by c.created_at, c.phone limit 1), '')
             where u.email = $1 and u.phone = $2`, [email, phone]);
  });
}

/* ---------------- Joining guest orders to accounts ---------------- */

/* orders: [{ number, token }] that this browser placed as a guest */
export async function linkOrders(q, user, orders = []) {
  if (user.verified || !CODES_COUNT) {
    await q("update orders set user_id = $1 where user_id is null and email = $2", [user.id, user.email]);
    await q("update customer_phones set user_id = $1 where user_id is null and email = $2", [user.id, user.email]);
  }
  for (const { number, token } of orders) {
    const [o] = await q("select id, phone, access_token from orders where number = $1 and email = $2 and user_id is null", [number, user.email]);
    if (!o || !sameText(token, o.access_token)) continue;
    await q("update orders set user_id = $1 where id = $2", [user.id, o.id]);
    await q("update customer_phones set user_id = $1 where phone = $2 and email = $3", [user.id, o.phone, user.email]);
  }
  await q(`update users u set phone = coalesce((select c.phone from customer_phones c where c.user_id = u.id order by c.created_at, c.phone limit 1), '')
           where u.id = $1 and u.phone = ''`, [user.id]);
}

/* For someone who was already signed in when the order was placed elsewhere */
export const linkWhileTesting = async user => { if (!CODES_COUNT) await linkOrders(query, user); };

/* The email is proven: confirm it and bring in everything ordered with it */
export async function confirmEmail(q, user) {
  await q("update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1", [user.id]);
  await q("delete from email_codes where user_id = $1", [user.id]);
  await linkOrders(q, { ...user, verified: true });
}

/* ---------------- Confirming an email ---------------- */

const codeHash = (userId, code) => hashToken(`${userId}:${code}`);

/* Returns the code only while email isn't set up on a test server, so it can be shown on screen */
export async function sendCode(user) {
  if (user.verified) throw conflict("Your email is already confirmed");
  const code = String(crypto.randomInt(1_000_000)).padStart(6, "0");
  const [sent] = await query(
    `insert into email_codes (user_id, code_hash, expires_at) values ($1, $2, now() + interval '${CODE_MINUTES} minutes')
     on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, sent_at = now(), tries = 0
       where email_codes.sent_at < now() - interval '${RESEND_SECONDS} seconds' returning user_id`, [user.id, codeHash(user.id, code)]);
  if (!sent) throw new HttpError(429, "We've just sent you a code. Please wait a minute before asking for another.", { code: "recent" });
  mail.emailCode(user, code, CODE_MINUTES);
  return CODES_COUNT ? undefined : code;
}

export async function checkCode(user, code) {
  // the try is counted before the code is looked at, so guesses can't be raced
  const [row] = await query("update email_codes set tries = tries + 1 where user_id = $1 and expires_at > now() and tries < $2 returning code_hash", [user.id, CODE_TRIES]);
  if (!row) throw bad("That code has expired. Ask for a new one.", { code: "expired", fields: { code: "Expired" } });
  if (!sameText(row.code_hash, codeHash(user.id, code))) throw bad("That code isn't right. Check the email and try again.", { fields: { code: "Not right" } });
  await tx(q => confirmEmail(q, user));
}

/* ---------------- For the admin panel ---------------- */

const COUNTED = "o.status not in ('pending', 'cancelled', 'returned')";
const PEOPLE = `
  select e.email, u.id as user_id, u.created_at as joined, u.email_verified_at is not null as verified,
         coalesce(nullif(u.name, ''), s.name, '') as name, coalesce(s.city, '') as city, coalesce(s.orders, 0) as orders, coalesce(s.spent, 0) as spent,
         s.last, coalesce(p.phones, '{}') as phones
  from (select email from orders union select email from users where role = 'customer') e
  left join users u on u.email = e.email
  left join (select o.email, count(*) filter (where ${COUNTED})::int as orders, (sum(o.payable - o.refund_owed) filter (where ${COUNTED}))::int as spent, max(o.created_at) as last,
                    (array_agg(o.address->>'name' order by o.id desc))[1] as name, (array_agg(o.address->>'city' order by o.id desc))[1] as city
             from orders o group by o.email) s on s.email = e.email
  left join (select c.email, array_agg(c.phone order by c.phone = m.phone desc nulls last, c.created_at, c.phone) as phones -- the main number first
             from customer_phones c left join users m on m.email = c.email group by c.email) p on p.email = e.email`;

const SORTS = { recent: "greatest(last, joined) desc nulls last", spent: "spent desc, orders desc", orders: "orders desc, spent desc", name: "lower(name)" };
export function listCustomers({ term = "", kind = "", sort = "recent", limit, offset = 0 }) {
  return query(
    `select *, count(*) over ()::int as found from (${PEOPLE}) c
     where ($1 = '' or position(lower($1) in lower(concat_ws(' ', email, name, array_to_string(phones, ' ')))) > 0)
       and ($2 = '' or ($2 = 'account') = (user_id is not null))
     order by ${SORTS[sort] || SORTS.recent}, email limit $3 offset $4`, [term, kind, limit, offset]);
}
export const getCustomer = async email => (await query(`select * from (${PEOPLE}) c where email = $1`, [email]))[0];
