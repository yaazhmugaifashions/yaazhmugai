/* ------------------------------------------------------------------
   Payments: money in, refunds, cash on delivery, the Razorpay
   connection, and a record of what admins have done
------------------------------------------------------------------- */

const PAID_STATE = {
  created: ["Not finished", ""], failed: ["Failed", "bad"], authorized: ["Approved, not taken", "sun"], captured: ["Received", "good"], refunded: ["Refunded", ""],
  sending: ["Being sent", "sun"], pending: ["On its way", "sun"], processed: ["Refunded", "good"], due: ["To collect", "sun"], collected: ["Collected", "good"],
};
const PROBLEM = { duplicate: "Paid twice", amount: "Wrong amount" };
/* Refunds refused before we looked for the reason ourselves were saved with only this */
const whyFailed = text => /^invalid request sent$/i.test(text || "") ? "Razorpay refused this without giving a reason" : text;
const MoneyPill = ({ x }) => <>
  <Pill of={PAID_STATE} value={x.status} />{x.problem && <> <span className="pill pill--bad">{PROBLEM[x.problem]}</span></>}
  {x.refunded > 0 && x.status === "captured" && <div className="muted small">{inr(x.refunded)} refunded</div>}
  {(x.error || x.note) && <div className="muted small">{whyFailed(x.error) || x.note}</div>}
</>;

const PAYMENT_TABS = [["in", "Online payments"], ["failed", "Failed attempts"], ["refunds", "Refunds"], ["cod", "Cash on delivery"]];
const NOTHING = {
  in: ["No online payments yet", "Each payment made through Razorpay is listed here."],
  failed: ["No failed attempts", "If a payment is declined, the reason shows here."],
  refunds: ["No refunds yet", "Refunds are listed here, whether you send them here or in Razorpay."],
  cod: ["No cash on delivery yet", "Each parcel shows here once it's sent, with the cash it should bring."],
};

function PaymentsPage({ route }) {
  const { refreshCounts } = useAdmin();
  const { show = "in", q = "", page = "0" } = route.query;
  const { data: v, error, set, load: reload } = useLoad("/payments/overview");
  const { data, error: listError, load } = useLoad(`/payments?${new URLSearchParams({ show, q, page })}`);
  const [busy, run] = useAction();
  const [refund, setRefund] = useState(null);
  const to = patch => go("/payments?" + new URLSearchParams(Object.entries({ show, q, ...patch }).filter(([, x]) => x && x !== "0" && x !== "in")));
  const check = () => run(async () => { set(await api("POST", "/payments/check")); await load(); refreshCounts(); }, "Payments checked");
  if (!v) return <Loading error={error} />;
  const { money, cod, todo, link } = v;
  const waiting = todo.refunds.length + todo.odd.length;
  return (
    <>
      <Head title="Payments" labels={link.mode !== "live" && <span className="pill">{link.mode === "trial" ? "Razorpay test mode" : link.mode === "test" ? "Simulated" : "Online payment off"}</span>}>
        <a className="btn" {...csv(`/payments/export.csv?${new URLSearchParams({ show, q })}`)}><Icon name="down" size={18} />Download CSV</a>
        {link.connected && <button className="btn btn--main" disabled={busy} onClick={check}>{busy ? "Checking…" : "Check with Razorpay"}</button>}
      </Head>

      <div className="figures">
        <div className="figure"><span>Received online</span><b>{inr(money.received)}</b><small>Last 30 days{money.fees > 0 && `, ${inr(money.fees)} in fees`}</small></div>
        <div className="figure"><span>Refunded</span><b>{inr(money.refunded)}</b><small>Last 30 days</small></div>
        <div className="figure"><span>To refund</span><b className={money.toRefund > 0 ? "is-due" : ""}>{inr(money.toRefund)}</b><small>{money.toRefund > 0 ? "Within 3 business days" : "Nothing owed"}</small></div>
        <div className="figure"><span>Cash to collect</span><b>{inr(cod.due)}</b><small>{cod.parcels ? `${cod.parcels} parcel${cod.parcels > 1 ? "s" : ""} on the way` : "No parcels on the way"}</small></div>
      </div>

      {waiting > 0 && (
        <div className="panel waiting">
          <div className="panel-head"><h2>Needs your attention</h2></div>
          <ul>
            {todo.refunds.map(x => (
              <li key={x.number}>
                <div><b>{x.status === "refunding" ? "Refund being sent" : `Refund ${inr(x.amount - x.refunded)}`}</b><span className="muted small">{x.name}, {x.number}, since {when(x.date)}</span></div>
                <a className="btn btn--sm" href={"#/orders/" + x.number}>Open order</a>
              </li>
            ))}
            {todo.odd.map(x => (
              <li key={x.id}>
                <div><b>{x.problem === "duplicate" ? `Paid twice: ${inr(x.amount)} extra` : `${inr(x.amount)} paid, but that isn't the order's total`}</b><span className="muted small">{x.name}, {x.number}, {when(x.date)}</span></div>
                <button className="btn btn--sm" onClick={() => setRefund(x)}>Refund it</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Tabs label="Show" at={show} onPick={id => to({ show: id })} tabs={PAYMENT_TABS} />
      <div className="bar"><Search label="Order, customer or payment ID" value={q} onChange={x => to({ q: x })} /></div>
      {!data ? <Loading error={listError} /> : !data.list.length ? (
        <Empty icon="payments" title={q ? `Nothing matches "${q}"` : (NOTHING[show] || NOTHING.in)[0]} text={q ? "Check the spelling, or look in another list." : (NOTHING[show] || NOTHING.in)[1]}>{q && <button className="btn" onClick={() => to({ q: "" })}>Show all</button>}</Empty>
      ) : <>
        <div className="table-wrap"><table className="flow flow--pay">
          <thead><tr><th>Order</th><th>Customer</th><th>{show === "cod" ? "Courier" : "Method"}</th><th>Status</th><th className="num">Amount</th></tr></thead>
          <tbody>{data.list.map(x => (
            <tr key={x.id} {...rowLink("/orders/" + x.number)}>
              <td><a href={"#/orders/" + x.number}>{x.number}</a><div className="muted small">{when(x.date)}</div></td>
              <td className="full">{x.name}</td>
              <td>{x.what || "Not given"}<div className="muted small code">{x.ref}</div></td>
              <td><MoneyPill x={x} /></td>
              <td className="num push"><b>{inr(x.amount)}</b>{x.fee > 0 && <div className="muted small">{inr(x.fee)} fee</div>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <Pager data={data} at={Number(page)} onGo={n => to({ page: String(n) })} />
      </>}

      <Connection link={link} stuck={todo.stuck} />
      {refund && <RefundDialog max={refund.amount} paid={{ amount: refund.amount + refund.refunded, fee: refund.fee, refunded: refund.refunded }} text="This goes back to the customer. The order itself isn't changed." onClose={() => { setRefund(null); reload(); }} send={f => api("POST", `/payments/${refund.id}/refund`, f)} onDone={d => { set(d); setRefund(null); load(); refreshCounts(); }} />}
    </>
  );
}

/* Is Razorpay connected, and is it telling us things? */
function Connection({ link, stuck }) {
  const { toast } = useAdmin();
  const copy = () => navigator.clipboard.writeText(link.address).then(() => toast("Address copied"), () => toast("Select the address and copy it", true));
  const rows = [
    [link.mode === "live", "Keys", { live: "Live keys. Payments are real.", trial: "Test keys. No real money moves. Use live keys in backend/.env when you open.", test: "No keys yet, so payments are simulated.", off: "No keys, so shoppers can only pay on delivery." }[link.mode]],
    [link.webhook && !!link.lastEvent, "Messages from Razorpay", !link.webhook ? "Not set up. Payments are still found by the check below, up to a minute later." : link.lastEvent ? `Working. The last one came ${when(link.lastEvent)}.` : "Ready, but none has arrived yet."],
    [link.connected && !!link.checkedAt && !link.problem, "Check every minute", !link.connected ? "Starts once Razorpay is connected." : link.problem ? `Last time something went wrong: ${link.problem}` : link.checkedAt ? `Working. Last done ${when(link.checkedAt)}.` : "Starts a few seconds after the backend does."],
  ];
  return (
    <div className="panel link-panel">
      <div className="panel-head"><h2>Razorpay connection</h2></div>
      <ul className="checks">{rows.map(([ok, name, text]) => <li key={name} className={ok ? "is-ok" : ""}><Icon name={ok ? "check" : "alert"} size={19} /><div><b>{name}</b><span>{text}</span></div></li>)}
        {stuck.n > 0 && <li><Icon name="alert" size={19} /><div><b>{stuck.n} message{stuck.n > 1 ? "s" : ""} couldn't be handled</b><span>{stuck.error}. Compare your latest payments with the Razorpay dashboard.</span></div></li>}
      </ul>
      {(!link.webhook || !link.lastEvent) && (
        <div className="link-help">
          <h3>Set up messages from Razorpay</h3>
          {!link.reachable && <p>Do this once the store is on its https address. Razorpay can't reach a store on your own computer.</p>}
          <ol>
            <li>In the Razorpay dashboard, open Account &amp; Settings, then Webhooks, and add this address: <span className="copy"><code>{link.address}</code><button className="link small" onClick={copy}>Copy</button></span></li>
            <li>Make up a long secret. Put it in Razorpay, and in backend/.env as RAZORPAY_WEBHOOK_SECRET.</li>
            <li>Choose these events: payment.authorized, payment.captured, payment.failed, order.paid, refund.created, refund.processed and refund.failed.</li>
            <li>Restart the backend.</li>
          </ol>
        </div>
      )}
    </div>
  );
}

/* Sends real money. The key stays the same for one attempt, so a second click can't send it twice. */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
const exact = n => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const toPaise = n => Math.round(n * 100) / 100;
/* paid: { amount, fee, refunded }, the payment this comes out of */
function RefundDialog({ max, start = max, paid, text, send, onClose, onDone }) {
  const { toast } = useAdmin();
  const [amount, setAmount] = useState(String(Math.floor(Math.min(start, max))));
  const [note, setNote] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());
  const { data: now, error: noBalance, load: lookAgain } = useLoad("/payments/balance");
  const known = !!now && now.balance !== null, after = known ? toPaise(now.balance - (Number(amount) || 0)) : 0;
  const short = known && after < 0 && now.credits < Number(amount);
  const change = e => { setAmount(e.target.value); if (err) { setErr(null); key.current = newKey(); } };
  const kept = Number(amount) > 0 ? Math.floor(start) - Number(amount) : 0, owed = start !== max;
  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr(null);
    try { const d = await send({ amount: Number(amount), note, key: key.current }); toast("Refund sent. The customer has been emailed"); onDone(d); }
    catch (er) { setErr(er.message); setBusy(false); lookAgain(); }
  };
  return (
    <Dialog title="Refund through Razorpay" onClose={onClose}>
      <form onSubmit={submit}>
        <p>{text}</p>
        <div className="form" style={{ marginTop: 16 }}>
          <Field label="Amount in rupees" hint={`Up to ${inr(Math.floor(max))}`}><input className="input" type="number" min="1" step="1" max={Math.floor(max)} required value={amount} onChange={change} /></Field>
          <Field label="Reason" hint="Optional. Only admins see this."><input className="input" maxLength={200} value={note} onChange={e => setNote(e.target.value)} /></Field>
        </div>
        {paid && <dl className="sum">
          <div><dt>Customer paid</dt><dd>{exact(paid.amount)}</dd></div>
          <div><dt>Razorpay's fee</dt><dd>{paid.fee > 0 ? `−${exact(paid.fee)}` : "Not known yet"}</dd></div>
          {paid.refunded > 0 && <div><dt>Already refunded</dt><dd>−{exact(paid.refunded)}</dd></div>}
          <div className="is-total"><dt>Left from this payment</dt><dd>{exact(toPaise(paid.amount - paid.fee - paid.refunded))}</dd></div>
          <div><dt>Your Razorpay balance now</dt><dd>{known ? exact(now.balance) : now || noBalance ? "Couldn't be checked" : "Checking…"}</dd></div>
          {known && <div><dt>Balance after this refund</dt><dd>{after < 0 ? `${exact(-after)} short` : exact(after)}</dd></div>}
        </dl>}
        {!err && short && <p className="keep" role="status">Your Razorpay balance is {exact(-after)} less than this refund, so Razorpay will probably refuse it. Refund up to {inr(Math.max(0, Math.floor(now.balance)))}, or add money to your balance first.</p>}
        {!err && kept > 0 && <p className="keep">{owed ? `${inr(kept)} will still be due.` : `${inr(kept)} stays with the store.`}</p>}
        {err && <p className="err" role="alert" style={{ marginTop: 14 }}>{err}</p>}
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn btn--main" disabled={busy || !!err}>{busy ? "Sending…" : `Refund ${inr(amount)}`}</button></div>
      </form>
    </Dialog>
  );
}

/* For money paid back by UPI, bank transfer or cash */
function PaidBackDialog({ max, owed, unsure, busy, onClose, onSave }) {
  const [amount, setAmount] = useState(String(Math.floor(owed || max)));
  const [last, setLast] = useState(false);
  const left = owed - Number(amount);
  const [note, setNote] = useState("");
  return (
    <Dialog title="Mark as refunded" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); onSave(unsure ? {} : { amount: Number(amount), note, close: left > 0 && last }); }}>
        <p>{unsure ? "Only do this if you can see the refund in your Razorpay dashboard." : "Use this when you've already paid the customer back yourself. It sends no money, and the customer is emailed."}</p>
        {!unsure && <div className="form" style={{ marginTop: 16 }}>
          <Field label="Amount in rupees" hint={`Up to ${inr(Math.floor(max))}`}><input className="input" type="number" min="1" step="1" max={Math.floor(max)} required value={amount} onChange={e => setAmount(e.target.value)} /></Field>
          <Field label="How you paid it" hint="For example, a UPI reference number"><input className="input" maxLength={200} value={note} onChange={e => setNote(e.target.value)} /></Field>
        </div>}
        {!unsure && left > 0 && Number(amount) > 0 && <div style={{ marginTop: 14 }}><Tick checked={last} onChange={setLast}>We agreed on this amount, so the other {inr(left)} isn't due</Tick></div>}
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Not yet</button><button className="btn btn--main" disabled={busy}>Mark as refunded</button></div>
      </form>
    </Dialog>
  );
}

/* On an order's page: how it was paid, every attempt, and every refund */
function PaymentPanel({ o, busy, onCheck, onRefund }) {
  const more = o.canRefundOnline && ["paid", "refunded"].includes(o.payment_status);
  const lines = [...o.payments.map(p => ({ ...p, kind: "Payment", id: "p" + p.id })), ...o.refunds.map(r => ({ ...r, kind: r.manual ? "Refund by hand" : "Refund", id: "r" + r.id }))].sort((a, b) => new Date(b.date) - new Date(a.date));
  return (
    <div className="panel">
      <div className="panel-head"><h2>Payment</h2><PayPill o={o} /></div>
      <p>{o.payment_method === "cod" ? "Cash on delivery" : "Online"}{o.refunded > 0 && `, ${inr(o.refunded)} refunded`}</p>
      {lines.length > 0 && <ul className="money">{lines.map(x => (
        <li key={x.id}>
          <div><b>{x.kind}</b><span className="muted small">{[x.method, when(x.date), x.by && (x.by === "Automatic" ? "sent automatically" : `by ${x.by}`)].filter(Boolean).join(", ")}</span>{x.ref && <span className="muted small code">{x.ref}</span>}</div>
          <div className="num"><b>{inr(x.amount)}</b></div>
          <div className="wide"><MoneyPill x={x} />{x.fee > 0 && <span className="muted small"> Razorpay fee {inr(x.fee)}</span>}</div>
        </li>
      ))}</ul>}
      {(o.canCheckPayment || more) && <div className="btns" style={{ marginTop: 16 }}>
        {o.canCheckPayment && <button className="btn btn--sm" disabled={busy} onClick={onCheck}>Check with Razorpay</button>}
        {more && <button className="btn btn--sm" onClick={onRefund}>{o.refunded > 0 ? `Refund the other ${inr(o.toRefund)}` : "Refund some or all"}</button>}
      </div>}
    </div>
  );
}

/* ---------------- Activity ---------------- */

function ActivityPage({ route }) {
  const page = route.query.page || "0";
  const { data, error } = useLoad("/activity?page=" + page);
  if (!data) return <Loading error={error} />;
  return (
    <>
      <Head title="Activity" text="Every sign-in and change made in this admin panel." />
      {!data.list.length ? <Empty icon="activity" title="Nothing yet" text="Changes you make will be listed here." /> : <>
        <div className="table-wrap"><table className="flow">
          <thead><tr><th>What</th><th>Who</th><th className="num">When</th></tr></thead>
          <tbody>{data.list.map(x => <tr key={x.id}><td className="full"><b>{x.action}</b></td><td className="muted">{x.email}</td><td className="num push muted">{when(x.date)}</td></tr>)}</tbody>
        </table></div>
        <Pager data={data} at={Number(page)} onGo={n => go("/activity?page=" + n)} />
      </>}
    </>
  );
}
