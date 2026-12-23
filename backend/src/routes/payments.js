/* Admin API: payments, refunds and the connection to Razorpay. Mounted inside the admin routes. */

import { Router } from "express";
import { config, live, paymentMode } from "../config.js";
import { query } from "../db.js";
import { check, notFound } from "../http.js";
import { sendRefund } from "../payments.js";
import { getBalance } from "../razorpay.js";
import { health, runJobs } from "../jobs.js";
import * as s from "../schemas.js";

const PAGE = 30;
/* Refunds that count against a payment, and what an order has had back */
const USED = "coalesce((select sum(r.amount) from refunds r where r.payment_id = p.id and r.status <> 'failed'), 0)";
const GIVEN = "coalesce((select sum(r.amount) from refunds r left join payments x on x.id = r.payment_id where r.order_id = o.id and r.status in ('pending', 'processed') and coalesce(x.problem, '') = ''), 0)";
/* Cash is taken parcel by parcel */
const COD = "from shipments s join orders o on o.id = s.order_id where o.payment_method = 'cod' and s.collect > 0";
const FIND = also => `($1 = '' or position(lower($1) in lower(concat_ws(' ', o.number, o.email, o.phone, o.address->>'name', ${also}))) > 0)`;

const paymentList = where =>
  `select p.id::int, p.created_at as date, o.number, o.address->>'name' as name, p.gateway_id as ref, p.method as what, p.status, p.problem, p.error, p.amount, p.fee, ${USED}::int as refunded, count(*) over ()::int as found
   from payments p join orders o on o.id = p.order_id where ${where} and ${FIND("p.gateway_id")} order by p.created_at desc, p.id desc limit $2 offset $3`;
/* Each list has the same shape: date, number, name, ref, what, status, amount */
const LISTS = {
  in: paymentList("p.status <> 'failed'"),
  failed: paymentList("p.status = 'failed'"),
  refunds:
    `select r.id::int, r.created_at as date, o.number, o.address->>'name' as name, coalesce(r.gateway_id, '') as ref, case when r.payment_id is null then 'By hand' else 'Razorpay' end as what, r.status, r.note, r.error, r.made_by as by, r.amount, count(*) over ()::int as found
     from refunds r join orders o on o.id = r.order_id where ${FIND("r.gateway_id")} order by r.id desc limit $2 offset $3`,
  cod:
    `select s.id::int, coalesce(s.delivered_at, s.shipped_at) as date, o.number, o.address->>'name' as name, s.tracking_number as ref, s.courier as what, case s.status when 'shipped' then 'due' else 'collected' end as status, s.collect * 100 as amount, count(*) over ()::int as found
     ${COD} and s.status in ('shipped', 'delivered') and ${FIND("s.tracking_number")} order by s.status desc, s.id desc limit $2 offset $3`,
};
const rupees = x => ({ ...x, amount: x.amount / 100, ...("fee" in x && { fee: x.fee / 100 }), ...("refunded" in x && { refunded: x.refunded / 100 }) });

/* Everything waiting for the admin, oldest first */
async function attention() {
  const [refunds, odd, [stuck]] = await Promise.all([
    query(`select o.number, o.address->>'name' as name, o.payment_status as status, o.payment_method as method, greatest(o.refund_owed * 100, ${GIVEN})::int as amount, ${GIVEN}::int as refunded,
             (select max(e.created_at) from order_events e where e.order_id = o.id) as date
           from orders o where o.payment_status in ('refund_due', 'refunding') order by date limit 50`),
    query(`select p.id::int, o.number, o.address->>'name' as name, p.problem, p.gateway_id as ref, (p.amount - ${USED})::int as amount, p.fee, ${USED}::int as refunded, p.created_at as date
           from payments p join orders o on o.id = p.order_id where p.problem <> '' and p.status = 'captured' and p.amount > ${USED} order by p.created_at limit 50`),
    query("select count(*)::int as n, max(error) as error from gateway_events where status = 'failed'"),
  ]);
  return { refunds: refunds.map(rupees), odd: odd.map(rupees), stuck };
}

async function overview() {
  const [[money], [cod], [last], todo] = await Promise.all([
    query(`select (select coalesce(sum(amount), 0) from payments where status in ('captured', 'refunded') and problem = '' and created_at > now() - interval '30 days')::float / 100 as received,
             (select coalesce(sum(fee), 0) from payments where status in ('captured', 'refunded') and created_at > now() - interval '30 days')::float / 100 as fees,
             (select coalesce(sum(amount), 0) from refunds where status in ('pending', 'processed') and created_at > now() - interval '30 days')::float / 100 as refunded,
             (select coalesce(sum(greatest(0, o.refund_owed * 100 - ${GIVEN})), 0) from orders o where o.payment_status = 'refund_due')::float / 100 as "toRefund"`),
    query(`select coalesce(sum(s.collect), 0)::int as due, count(*)::int as parcels ${COD} and s.status = 'shipped'`),
    query("select max(received_at) as at from gateway_events"),
    attention(),
  ]);
  return {
    money, cod, todo,
    link: {
      mode: !live.razorpay ? paymentMode : config.razorpay.keyId.startsWith("rzp_live") ? "live" : "trial",
      connected: live.razorpay, webhook: !!config.razorpay.webhookSecret, lastEvent: last.at, checkedAt: health.at, problem: health.problem,
      address: config.siteUrl + "/api/webhooks/razorpay", reachable: /^https:/.test(config.siteUrl),
    },
  };
}

export function paymentRoutes({ sendCsv, csvDate, pageOf, termOf }) {
  const r = Router();
  const listOf = req => { const show = String(req.query.show || "in"); if (!Object.hasOwn(LISTS, show)) throw notFound("That list"); return show; };
  r.get("/", async (req, res) => {
    const show = listOf(req), page = pageOf(req);
    const rows = await query(LISTS[show], [termOf(req.query.q), PAGE, page * PAGE]);
    res.json({ list: rows.map(rupees), found: rows[0]?.found || 0, page, pageSize: PAGE });
  });
  r.get("/overview", async (req, res) => res.json(await overview()));
  /* In rupees, or null when Razorpay can't be asked */
  r.get("/balance", async (req, res) => {
    const now = live.razorpay ? await getBalance() : null;
    res.json({ balance: now && now.balance / 100, credits: now && now.credits / 100 });
  });
  r.get("/export.csv", async (req, res) => {
    const show = listOf(req), rows = (await query(LISTS[show], [termOf(req.query.q), 10000, 0])).map(rupees);
    sendCsv(res, "payments-" + show, ["Date", "Order", "Customer", "Reference", "Method", "Status", "Amount", "Razorpay fee", "Refunded", "Note"],
      rows.map(x => [csvDate(x.date), x.number, x.name, x.ref, x.what, [x.status, x.problem].filter(Boolean).join(", "), x.amount, x.fee ?? "", x.refunded ?? "", x.error || x.note || ""]));
  });
  /* Run the minute check now */
  r.post("/check", async (req, res) => { await runJobs(); res.json(await overview()); });
  /* Give back a payment that doesn't belong to its order */
  r.post("/:id/refund", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id)) throw notFound("Payment");
    await sendRefund({ paymentId: id }, { ...check(s.refund, req.body), by: req.user.email });
    res.json(await overview());
  });
  return r;
}
