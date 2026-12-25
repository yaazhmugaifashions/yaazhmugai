/* ------------------------------------------------------------------
   One order: sending its pieces in one or more parcels, cancelling
   some or all of them, and taking pieces back
------------------------------------------------------------------- */

const ORDERED = ["confirmed", "packed", "shipped", "delivered"];
const PARCEL = { shipped: ["On its way", "sun"], delivered: ["Delivered", "good"], undelivered: ["Came back", "bad"] };
const RETURN = { asked: ["Needs an answer", "bad"], approved: ["Waiting for the pieces", "sun"], declined: ["Declined", ""], withdrawn: ["Withdrawn", ""], received: ["Received", "good"] };
const WHY = { size: "Size or fit", different: "Looks different", changed: "Changed their mind", damaged: "Arrived damaged", wrong: "Wrong piece sent", other: "Something else" };
const chatTo = phone => "https://wa.me/91" + phone;
const addUp = (list, of) => list.reduce((n, x) => n + of(x), 0);
const pieceCount = n => `${n} piece${n === 1 ? "" : "s"}`;
/* The same sums as worth() in backend/src/orders.js: what n pieces cost after the coupon */
const pieceWorth = (i, n) => {
  const upTo = k => i.price * k - Math.round(i.discount * k / i.qty), from = i.cancelled + i.returned;
  return upTo(Math.min(i.qty, from + n)) - upTo(Math.min(i.qty, from));
};
/* [{ i, qty }] for the pieces in a parcel or a return */
const inBox = (o, box) => box.items.map(x => ({ i: o.items.find(i => i.id === x.line), qty: x.qty }));
const BoxLines = ({ o, box }) => <ul className="box-lines">{inBox(o, box).map(({ i, qty }) => <li key={i.id}>{qty} × <b>{i.name}</b> <span className="muted">{optionText(i)}</span></li>)}</ul>;

function OrderPage({ number }) {
  const { opt, refreshCounts } = useAdmin();
  const { data: o, error, set, load } = useLoad("/orders/" + number);
  const all = useCatalogue();
  const [busy, run] = useAction();
  const [ask, setAsk] = useState(null); // { what: send | tracking | cancel | return | answer | receive | remove | refund | refunded | address, parcel or back }
  const [note, setNote] = useState(null);
  const [slip, setSlip] = useState(null); // the parcel to print; printed as soon as it is on the page
  useEffect(() => { if (slip) { window.print(); setSlip(null); } }, [slip]);
  if (!o) return <Loading error={error} />;

  const act = (path, body, done) => run(async () => { set(await api("POST", `/orders/${number}/${path}`, body || {})); setAsk(null); refreshCounts(); }, done);
  const a = o.address, c = o.customer, at = o.status === "part_shipped" ? 2 : ORDERED.indexOf(o.status);
  const close = () => setAsk(null), online = o.payment_method === "online";
  const taken = addUp(o.parcels.filter(p => p.status !== "undelivered"), p => p.collect);
  const rest = { items: o.items.filter(i => i.toSend).map(i => ({ line: i.id, qty: i.toSend })), collect: online ? 0 : Math.max(0, o.payable - taken) };
  const toAnswer = o.returns.filter(r => r.status === "asked").length;
  const byItself = o.refund_auto && opt.settings.autoRefund && o.payment_status === "refund_due"; // see sendDueRefunds in the backend
  const refused = o.refunds[0] && o.refunds[0].status === "failed" ? o.refunds[0] : null;
  const own = o.payments.find(p => p.ref === o.gateway_payment); // the payment refunds come out of
  const refundTo = [...new Set(o.returns.map(r => r.refundTo).filter(Boolean))];

  return (
    <>
      <Head title={o.number} back={["#/orders", "Orders"]} text={`Placed ${when(o.created_at)}`} labels={<><Pill of={STATUS} value={o.status} /><PayPill o={o} /></>}>
        {o.canCancel && <button className="btn btn--bad" onClick={() => setAsk({ what: "cancel" })}>{o.toSend > 1 || o.parcels.length ? "Cancel pieces" : "Cancel order"}</button>}
        {o.items.some(i => i.canReturn > 0) && <button className="btn" onClick={() => setAsk({ what: "return" })}>Start a return</button>}
        {o.toSend > 0 && o.status !== "pending" && <button className="btn" onClick={() => setSlip(rest)}><Icon name="print" size={19} />Packing slip</button>}
        {o.status === "confirmed" && <button className="btn" disabled={busy} onClick={() => act("status", { status: "packed" }, "Marked as packed")}>Mark as packed</button>}
        {o.canSend && <button className="btn btn--main" onClick={() => setAsk({ what: "send" })}>{o.parcels.length ? "Send the rest" : "Send a parcel"}</button>}
      </Head>

      {o.status === "cancelled" && o.cancelled_by && <div className="notice"><h3>{{ customer: "Cancelled by the customer", store: "Cancelled by the store", system: "Not paid in time" }[o.cancelled_by]}</h3><p>{o.cancel_reason ? `Reason: ${o.cancel_reason}` : o.cancelled_by === "system" ? "The pieces went back into stock." : "No reason was given."}</p></div>}
      {toAnswer > 0 && <div className="notice"><h3>The customer wants to return something</h3><p>Look at {toAnswer > 1 ? `the ${toAnswer} requests` : "the request"} under Returns, then approve or decline. They're emailed your answer.</p></div>}
      {["refund_due", "refunding"].includes(o.payment_status) && (
        <div className="notice">
          <h3>{o.payment_status === "refunding" ? "Refund being sent" : `Refund due: ${inr(o.owed)}`}</h3>
          <p>{byItself ? (refused ? `The last try didn't go through: ${whyFailed(refused.error)}. We'll try again by ourselves after ${when(o.refund_next_at)}, or you can send it now.` : "This goes out through Razorpay by itself, usually within a few minutes.") : o.payment_status === "refunding" ? "We're checking this with Razorpay and will update it here. If it stays like this for a day, look in your Razorpay dashboard." : o.canRefundOnline ? "Send the money back through Razorpay, or mark it as refunded if you've already paid the customer." : "This wasn't paid through Razorpay, so pay the customer back yourself, then mark it as refunded."}</p>
          {!online && <p>{refundTo.length ? <>The customer's UPI ID: <b>{refundTo.join(", ")}</b></> : "The customer hasn't given a UPI ID, so ask them where to send it."}</p>}
          <div className="btns">
            {o.canRefundOnline && o.payment_status === "refund_due" && <button className="btn btn--main btn--sm" onClick={() => setAsk({ what: "refund" })}>Refund through Razorpay</button>}
            <button className="btn btn--sm" onClick={() => setAsk({ what: "refunded" })}>Mark as refunded</button>
          </div>
        </div>
      )}

      <div className="cols">
        <div className="stack">
          {at >= 0 && <div className="panel"><ol className="track" aria-label="Progress">{ORDERED.map((s, i) => <li key={s} className={i <= at ? "is-done" : ""} aria-current={i === at ? "step" : undefined}><span />{i === 2 && o.status === "part_shipped" ? "Part shipped" : STATUS[s][0]}</li>)}</ol></div>}

          {o.returns.length > 0 && <div className="panel">
            <div className="panel-head"><h2>Returns</h2></div>
            <div className="boxes">{o.returns.map(r => <ReturnBox key={r.id} o={o} r={r} busy={busy} onAsk={what => setAsk({ what, back: r })} />)}</div>
          </div>}

          <div className="panel">
            <div className="panel-head"><h2>Pieces</h2></div>
            {o.items.map(i => (
              <div className="piece" key={i.id}>
                <Thumb p={all.find(p => p.id === i.product_id)} colorId={i.color_id} />
                <div>{i.product_id ? <a href={"#/products/" + i.product_id}>{i.name}</a> : <b>{i.name}</b>}<div className="muted small">{optionText(i)}</div><PieceState i={i} o={o} /></div>
                <span className="num muted each">{inr(i.price)} × {i.qty}</span>
                <b className="num">{inr(i.price * i.qty)}</b>
              </div>
            ))}
            <dl className="sum">
              <div><dt>Subtotal</dt><dd>{inr(o.subtotal)}</dd></div>
              {o.combo_discount > 0 && <div><dt>Combo offer</dt><dd>−{inr(o.combo_discount)}</dd></div>}
              {o.discount > (o.combo_discount || 0) && <div><dt>Coupon {o.coupon_code}</dt><dd>−{inr(o.discount - (o.combo_discount || 0))}</dd></div>}
              <div><dt>{o.speed === "express" ? "Express delivery" : "Delivery"}</dt><dd>{o.shipping + o.express_fee ? inr(o.shipping + o.express_fee) : "Free"}</dd></div>
              {o.cod_fee > 0 && <div><dt>Cash on delivery fee</dt><dd>{inr(o.cod_fee)}</dd></div>}
              {!online && o.payable < o.total && <div><dt>Cancelled before payment</dt><dd>−{inr(o.total - o.payable)}</dd></div>}
              <div className="is-total"><dt>Total</dt><dd>{inr(online ? o.total : o.payable)}</dd></div>
              {!online && o.received > 0 && o.received < o.payable && <div><dt>Cash collected so far</dt><dd>{inr(o.received)}</dd></div>}
              {o.refunded > 0 && <div><dt>Refunded</dt><dd>−{inr(o.refunded)}</dd></div>}
              {o.owed > 0 && <div><dt>Still to refund</dt><dd>−{inr(o.owed)}</dd></div>}
            </dl>
          </div>

          {o.parcels.length > 0 && <div className="panel">
            <div className="panel-head"><h2>Parcels</h2>{o.toSend > 0 && <span className="muted">{pieceCount(o.toSend)} still to send</span>}</div>
            <div className="boxes">{o.parcels.map(p => (
              <ParcelBox key={p.id} o={o} p={p} busy={busy} onSlip={() => setSlip(p)} onAsk={what => setAsk({ what, parcel: p })}
                onMark={(status, done) => act(`parcels/${p.id}/status`, { status }, done)} />
            ))}</div>
          </div>}

          {o.gift_note && <div className="panel"><h2>Gift note</h2><p>{o.gift_note}</p></div>}
          <div className="panel">
            <h2>Private note</h2>
            <textarea className="input" rows="3" aria-label="Private note" placeholder="Only admins see this" value={note ?? o.admin_note} onChange={e => setNote(e.target.value)} />
            {note !== null && note !== o.admin_note && <div className="btns" style={{ marginTop: 12 }}><button className="btn btn--sm btn--main" disabled={busy} onClick={() => run(async () => { await api("PUT", `/orders/${number}/note`, { note }); set({ ...o, admin_note: note }); }, "Note saved")}>Save note</button></div>}
          </div>
        </div>

        <div className="stack">
          <div className="panel">
            <h2>Customer</h2>
            <div className="who"><span className="face" aria-hidden="true">{initialsOf((c && c.name) || a.name)}</span><div><a className="link" href={"#/customers/" + encodeURIComponent(o.email)}>{(c && c.name) || a.name}</a><span className="muted small">{c && c.user_id ? "Has an account" : "Ordered as a guest"}{c && c.orders > 0 && `, ${c.orders} order${c.orders > 1 ? "s" : ""}`}</span></div></div>
            <div className="contact">
              <a href={"mailto:" + o.email}><Icon name="mail" />{o.email}</a>
              <a href={"tel:+91" + o.phone}><Icon name="phone" />{showPhone(o.phone)}</a>
              <a href={chatTo(o.phone)} target="_blank" rel="noreferrer"><Icon name="chat" />Message on WhatsApp</a>
            </div>
          </div>
          {o.payments && <PaymentPanel o={o} busy={busy} onCheck={() => act("check", null, "Checked with Razorpay")} onRefund={() => setAsk({ what: "refund" })} />}
          <div className="panel">
            <div className="panel-head"><h2>Deliver to</h2>{o.canEditAddress && <button className="link" onClick={() => setAsk({ what: "address" })}>Edit</button>}</div>
            <AddressText a={a} />
            {a.phone !== o.phone && <div className="contact"><a href={"tel:+91" + a.phone}><Icon name="phone" /><span>{showPhone(a.phone)}<br /><span className="muted small">The person receiving it</span></span></a></div>}
          </div>
          <div className="panel">
            <h2>History</h2>
            <ol className="events">{o.events.map((e, i) => <li key={i}>{e.text}<span className="muted small">{when(e.date)}</span></li>)}</ol>
            {o.status === "packed" && !o.parcels.length && <p style={{ marginTop: 14 }}><button className="link small" disabled={busy} onClick={() => act("status", { status: "confirmed" }, "Moved back to new")}>Undo: move back to new</button></p>}
          </div>
        </div>
      </div>
      {slip && <PackingSlip o={o} parcel={slip} />}

      {ask && ask.what === "send" && <SendDialog o={o} busy={busy} onClose={close} onSave={f => act("parcels", f, "Parcel sent. The customer has been emailed")} />}
      {ask && ask.what === "tracking" && <TrackingDialog p={ask.parcel} busy={busy} onClose={close} onSave={f => run(async () => { set(await api("PUT", `/orders/${number}/parcels/${ask.parcel.id}`, f)); close(); }, "Tracking saved")} />}
      {ask && ask.what === "remove" && (
        <Dialog title={`Remove parcel ${ask.parcel.no}?`} onClose={close}>
          <p>Do this only if it was never handed to the courier. Its pieces go back to waiting to be sent. The customer has already been emailed that it's on its way, so tell them if it will take longer.</p>
          <div className="btns"><button className="btn" onClick={close}>Keep it</button><button className="btn btn--main" disabled={busy} onClick={() => act(`parcels/${ask.parcel.id}/status`, { status: "removed" }, "Parcel removed")}>Remove parcel</button></div>
        </Dialog>
      )}
      {ask && ask.what === "address" && <AddressDialog o={o} onClose={close} onDone={d => { set(d); close(); }} />}
      {ask && ask.what === "cancel" && <CancelDialog o={o} auto={opt.settings.autoRefund && o.canRefundOnline} busy={busy} onClose={close} onSave={f => act("cancel", f, "Cancelled. The customer has been emailed")} />}
      {ask && ask.what === "return" && <StartReturnDialog o={o} onClose={close} onDone={d => { set(d); close(); refreshCounts(); }} />}
      {ask && ["approve", "decline"].includes(ask.what) && <AnswerDialog o={o} r={ask.back} approve={ask.what === "approve"} onClose={close} onDone={d => { set(d); close(); refreshCounts(); }} />}
      {ask && ask.what === "receive" && <ReceiveDialog o={o} r={ask.back} onClose={close} onDone={d => { set(d); close(); refreshCounts(); }} />}
      {ask && ask.what === "refunded" && (
        <PaidBackDialog max={o.toRefund} owed={o.owed} unsure={o.payment_status === "refunding"} busy={busy} onClose={close} onSave={f => act("refunded", f, "Marked as refunded")} />
      )}
      {ask && ask.what === "refund" && <RefundDialog max={o.toRefund} paid={own && { amount: own.amount, fee: own.fee, refunded: own.amount - own.left }} start={o.owed || undefined} text={`${c ? c.name || o.email : o.email} gets this back the way they paid. It sends real money unless Razorpay is in test mode.`} onClose={() => { close(); load(); }} send={f => api("POST", `/orders/${number}/refund`, f)} onDone={d => { set(d); close(); refreshCounts(); }} />}
    </>
  );
}

/* Where the pieces of one line are, when that isn't the same for all of them */
function PieceState({ i, o }) {
  if (["pending", "confirmed", "packed"].includes(o.status) && !i.cancelled && !o.parcels.length) return null;
  const claimed = addUp(o.returns.filter(r => ["asked", "approved"].includes(r.status)), r => addUp(r.items.filter(x => x.line === i.id), x => x.qty));
  const parts = [[i.toSend, "to send", "sun"], [i.coming, "on the way", ""], [i.kept, "delivered", "good"], [claimed, "being returned", "bad"], [i.returned, "returned", ""], [i.replaced, "replaced", ""], [i.cancelled, "cancelled", ""]].filter(p => p[0] > 0);
  return <div className="piece-state">{parts.map(([n, text, tone]) => <span key={text} className={"pill" + (tone ? " pill--" + tone : "")}>{n} {text}</span>)}</div>;
}

function ParcelBox({ o, p, busy, onMark, onAsk, onSlip }) {
  return (
    <section className="box">
      <div className="box-head"><h3>Parcel {p.no}</h3><Pill of={PARCEL} value={p.status} /><span className="muted small">{p.status === "delivered" ? `Delivered ${when(p.deliveredAt)}` : `Sent ${when(p.shippedAt)}`}</span></div>
      <BoxLines o={o} box={p} />
      <p className="muted">{[p.courier, p.trackingNumber].filter(Boolean).join(", ") || "No tracking details"}{p.trackingUrl && <> · <a className="link" href={p.trackingUrl} target="_blank" rel="noreferrer">Open tracking page</a></>}</p>
      {p.collect > 0 && <p><b>{p.status === "delivered" ? `${inr(p.collect)} collected in cash` : p.status === "shipped" ? `Courier collects ${inr(p.collect)} in cash` : `${inr(p.collect)} wasn't collected`}</b></p>}
      <div className="btns">
        {p.status === "shipped" && <>
          <button className="btn btn--sm btn--main" disabled={busy} onClick={() => onMark("delivered", "Marked as delivered. The customer has been emailed")}>Delivered</button>
          <button className="btn btn--sm" disabled={busy} onClick={() => onMark("undelivered", "Its pieces can be sent again or cancelled")}>Came back undelivered</button>
        </>}
        <button className="btn btn--sm" onClick={onSlip}>Packing slip</button>
        <button className="link small" onClick={() => onAsk("tracking")}>Edit tracking</button>
        {p.status === "shipped" && <button className="link small" onClick={() => onAsk("remove")}>Remove</button>}
        {p.status !== "shipped" && <button className="link small" disabled={busy} onClick={() => onMark("shipped", "Moved back to on its way")}>Undo: still on its way</button>}
      </div>
    </section>
  );
}

function ReturnBox({ o, r, busy, onAsk }) {
  return (
    <section className="box">
      <div className="box-head"><h3>{WHY[r.kind]}</h3><Pill of={RETURN} value={r.status} /><span className="muted small">Asked {when(r.date)}</span></div>
      <BoxLines o={o} box={r} />
      {r.details && <blockquote>{r.details}</blockquote>}
      {["asked", "approved"].includes(r.status) && r.fault && <p>They'd like {r.wants === "replace" ? "the same piece again" : "a refund"}.</p>}
      {r.refundTo && <p>Refund to UPI ID <b>{r.refundTo}</b></p>}
      {r.answer && <p className="muted">You wrote: {r.answer}</p>}
      {r.status === "received" && <p>{r.outcome === "replace" ? "Replaced with the same piece." : `${inr(r.amount)} to refund${r.fees ? `, with ${inr(r.fees)} of fees` : ""}.`} Received {when(r.receivedAt)}.</p>}
      <div className="btns">
        {r.status === "asked" && <><button className="btn btn--sm btn--main" disabled={busy} onClick={() => onAsk("approve")}>Approve</button><button className="btn btn--sm" disabled={busy} onClick={() => onAsk("decline")}>Decline</button></>}
        {["asked", "approved"].includes(r.status) && <button className={"btn btn--sm" + (r.status === "approved" ? " btn--main" : "")} disabled={busy} onClick={() => onAsk("receive")}>Pieces received</button>}
        {r.status === "approved" && <button className="link small" onClick={() => onAsk("decline")}>Decline instead</button>}
        {r.status === "declined" && <button className="link small" onClick={() => onAsk("approve")}>Approve after all</button>}
      </div>
    </section>
  );
}

/* ---------------- Choosing pieces ---------------- */

const Count = ({ label, value, max, onChange }) => <select className="input count" aria-label={label} value={value} onChange={e => onChange(Number(e.target.value))}>{Array.from({ length: max + 1 }, (_, n) => <option key={n}>{n}</option>)}</select>;

/* How many of each line. can(i) is the most; got is { id: qty }. */
function PieceCounts({ o, can, got, onChange }) {
  return (
    <ul className="counts">{o.items.filter(i => can(i) > 0).map(i => (
      <li key={i.id}><div><b>{i.name}</b><span className="muted small">{optionText(i)}</span></div><Count label={`How many of ${i.name}`} value={got[i.id] || 0} max={can(i)} onChange={n => onChange({ ...got, [i.id]: n })} /><span className="muted small">of {can(i)}</span></li>
    ))}</ul>
  );
}
const allOf = (o, can) => Object.fromEntries(o.items.map(i => [i.id, can(i)]));
const chosen = got => Object.entries(got).filter(([, qty]) => qty > 0).map(([id, qty]) => ({ id: Number(id), qty }));

function TrackingFields({ f, set }) {
  const put = k => e => set({ ...f, [k]: e.target.value });
  return (
    <div className="form">
      <Field label="Courier"><input className="input" value={f.courier} onChange={put("courier")} /></Field>
      <Field label="Tracking number"><input className="input" value={f.trackingNumber} onChange={put("trackingNumber")} /></Field>
      <Field label="Tracking link" hint="All three are optional. The customer sees them." wide><input className="input" type="url" placeholder="https://" value={f.trackingUrl} onChange={put("trackingUrl")} /></Field>
    </div>
  );
}

function SendDialog({ o, busy, onClose, onSave }) {
  const can = i => i.toSend;
  const [got, setGot] = useState(allOf(o, can));
  const [f, setF] = useState({ courier: "", trackingNumber: "", trackingUrl: "" });
  const items = chosen(got), n = addUp(items, x => x.qty), later = o.toSend - n;
  return (
    <Dialog title="Send a parcel" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (n) onSave({ items, ...f }); }}>
        {o.toSend > 1 && <><p>Choose what goes in this parcel. You can send the rest in another one.</p><PieceCounts o={o} can={can} got={got} onChange={setGot} /></>}
        <TrackingFields f={f} set={setF} />
        <p className="keep">{later > 0 ? `${pieceCount(later)} will wait for the next parcel. ` : ""}{o.payment_method === "cod" && o.payable > 0 ? "The cash to collect is worked out for you and shown on the parcel." : "The customer is emailed as soon as you send it."}</p>
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn btn--main" disabled={busy || !n}>Send {pieceCount(n)}</button></div>
      </form>
    </Dialog>
  );
}

function TrackingDialog({ p, busy, onClose, onSave }) {
  const [f, setF] = useState({ courier: p.courier, trackingNumber: p.trackingNumber, trackingUrl: p.trackingUrl });
  return (
    <Dialog title={`Tracking for parcel ${p.no}`} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); onSave(f); }}>
        <TrackingFields f={f} set={setF} />
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn btn--main" disabled={busy}>Save</button></div>
      </form>
    </Dialog>
  );
}

function CancelDialog({ o, auto, busy, onClose, onSave }) {
  const can = i => i.toSend;
  const [got, setGot] = useState(allOf(o, can));
  const [putBack, setPutBack] = useState(true);
  const [reason, setReason] = useState("");
  const items = chosen(got), n = addUp(items, x => x.qty), everything = n === o.toSend && !addUp(o.items, i => i.sent), pending = o.status === "pending";
  const worth = everything ? o.received - o.refunded - o.owed : addUp(items, x => pieceWorth(o.items.find(i => i.id === x.id), x.qty));
  const back = o.received > 0 && o.payment_method === "online" && worth > 0;
  return (
    <Dialog title={everything ? `Cancel ${o.number}?` : "Cancel pieces"} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (n) onSave({ items: everything ? undefined : items, putBack, reason }); }}>
        {o.toSend > 1 && !pending && <PieceCounts o={o} can={can} got={got} onChange={setGot} />}
        {!pending && <Tick checked={putBack} onChange={setPutBack}>Put {n === 1 ? "it" : "them"} back into stock</Tick>}
        <Field label="Reason" hint="Optional. The customer sees this."><input className="input" maxLength={300} placeholder="For example, a piece was damaged" value={reason} onChange={e => setReason(e.target.value)} /></Field>
        <p className="keep">{pending ? "The pieces go back into stock." : back ? (auto ? `${inr(worth)} is refunded through Razorpay straight away.` : `You'll then need to refund ${inr(worth)}.`) : o.payment_method === "cod" ? "The cash to collect goes down to match." : ""} The customer is emailed. This can't be undone.</p>
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Keep {everything ? "order" : "them"}</button><button className="btn btn--main" disabled={busy || !n}>Cancel {everything ? "order" : pieceCount(n)}</button></div>
      </form>
    </Dialog>
  );
}

/* ---------------- Returns ---------------- */

/* Sends a form and shows what the backend didn't like next to the field */
function useSend(send, onDone, done) {
  const { toast } = useAdmin();
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async body => {
    if (busy) return;
    setBusy(true); setErr({});
    try { const d = await send(body); toast(done); onDone(d); } catch (e) { setErr(e.fields && Object.keys(e.fields).length ? { ...e.fields, form: e.message } : { form: e.message }); setBusy(false); }
  };
  return [busy, err, submit];
}

/* For a customer who called or wrote instead of using the website */
function StartReturnDialog({ o, onClose, onDone }) {
  const can = i => i.canReturn, few = o.items.filter(i => can(i) > 0);
  const [got, setGot] = useState(few.length === 1 && can(few[0]) === 1 ? { [few[0].id]: 1 } : {});
  const [f, setF] = useState({ kind: "size", details: "", wants: "refund", refundTo: "", message: "" });
  const [busy, err, submit] = useSend(b => api("POST", `/orders/${o.number}/returns`, b), onDone, "Return started. The customer has been emailed");
  const put = k => e => setF({ ...f, [k]: e.target.value }), items = chosen(got), fault = ["damaged", "wrong"].includes(f.kind);
  return (
    <Dialog title="Start a return" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (items.length) submit({ ...f, items }); }}>
        <p>For someone who called or wrote to you. It's approved straight away, even after the usual number of days.</p>
        <PieceCounts o={o} can={can} got={got} onChange={setGot} />
        <div className="form">
          <Field label="Reason"><select className="input" value={f.kind} onChange={put("kind")}>{Object.entries(WHY).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
          {fault && <Field label="They'd like"><select className="input" value={f.wants} onChange={put("wants")}><option value="refund">A refund</option><option value="replace">The same piece again</option></select></Field>}
          {o.payment_method === "cod" && <Field label="UPI ID for the refund" hint="Optional" error={err.refundTo}><input className="input" placeholder="name@bank" value={f.refundTo} onChange={put("refundTo")} /></Field>}
          <Field label="What they said" hint="Optional" wide><textarea className="input" rows="2" maxLength={1000} value={f.details} onChange={put("details")} /></Field>
          <Field label="Message to the customer" hint="Optional. For example, when the pickup is." wide><textarea className="input" rows="2" maxLength={500} value={f.message} onChange={put("message")} /></Field>
        </div>
        {err.form && <p className="err" role="alert">{err.form}</p>}
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn btn--main" disabled={busy || !items.length}>Start return</button></div>
      </form>
    </Dialog>
  );
}

function AnswerDialog({ o, r, approve, onClose, onDone }) {
  const [message, setMessage] = useState("");
  const [busy, err, submit] = useSend(b => api("POST", `/orders/${o.number}/returns/${r.id}/answer`, b), onDone, approve ? "Return approved. The customer has been emailed" : "Return declined. The customer has been emailed");
  return (
    <Dialog title={approve ? "Approve this return?" : "Decline this return?"} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); submit({ approve, message }); }}>
        <BoxLines o={o} box={r} />
        <Field label={approve ? "Message to the customer" : "Why are you declining it?"} hint={approve ? "Optional. For example, when the courier will collect it." : "The customer sees this."} error={err.message}><textarea className="input" rows="3" maxLength={500} value={message} onChange={e => setMessage(e.target.value)} /></Field>
        {err.form && !err.message && <p className="err" role="alert">{err.form}</p>}
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn btn--main" disabled={busy}>{approve ? "Approve return" : "Decline return"}</button></div>
      </form>
    </Dialog>
  );
}

/* The pieces are in your hands: how many came, which can be sold again, and what the customer gets */
function ReceiveDialog({ o, r, onClose, onDone }) {
  const lines = inBox(o, r);
  const [came, setCame] = useState(Object.fromEntries(lines.map(l => [l.i.id, l.qty])));
  const [good, setGood] = useState(Object.fromEntries(lines.map(l => [l.i.id, r.kind === "damaged" ? 0 : l.qty])));
  const [replace, setReplace] = useState(r.fault && r.wants === "replace");
  const [typed, setTyped] = useState(null);
  const [busy, err, submit] = useSend(b => api("POST", `/orders/${o.number}/returns/${r.id}/receive`, b), onDone, "Return received. The customer has been emailed");
  const { fees, most } = r.suggest, goods = Math.min(most, addUp(lines, l => pieceWorth(l.i, came[l.i.id]))), n = addUp(lines, l => came[l.i.id]);
  const usual = Math.min(most, goods + (n ? fees : 0)), amount = typed ?? String(usual);
  const count = (id, qty) => { setCame({ ...came, [id]: qty }); setGood({ ...good, [id]: r.kind === "damaged" ? Math.min(good[id], qty) : qty }); setTyped(null); };
  return (
    <Dialog title="Pieces received" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (n) submit({ items: lines.map(l => ({ id: l.i.id, qty: came[l.i.id], putBack: good[l.i.id] })), amount: replace ? 0 : Number(amount), replace }); }}>
        <ul className="counts counts--two">
          <li className="counts-head" aria-hidden="true"><span /><span>Came back</span><span>Can be sold</span></li>
          {lines.map(({ i, qty }) => <li key={i.id}><div><b>{i.name}</b><span className="muted small">{optionText(i)}</span></div>
            <Count label={`How many of ${i.name} came back`} value={came[i.id]} max={qty} onChange={v => count(i.id, v)} />
            <Count label={`How many of ${i.name} can be sold again`} value={good[i.id]} max={came[i.id]} onChange={v => setGood({ ...good, [i.id]: v })} /></li>)}
        </ul>
        <p className="muted small">Those that can be sold go back into stock. A piece that didn't come stays with the customer.</p>
        <Tabs label="What the customer gets" at={replace ? "replace" : "refund"} onPick={id => setReplace(id === "replace")} tabs={[["refund", "Refund"], ["replace", "Send the same again"]]} />
        {replace ? <p>The same {n === 1 ? "piece is" : "pieces are"} taken from stock and added to this order, ready to send free of charge.</p>
          : <Field label="Refund in rupees" error={err.amount} hint={`${inr(goods)} for the pieces${fees && n ? `, ${inr(usual - goods)} for delivery and fees` : ""}. Up to ${inr(most)}.`}><input className="input" type="number" min="0" step="1" max={most} required value={amount} onChange={e => setTyped(e.target.value)} /></Field>}
        {err.form && !err.amount && <p className="err" role="alert">{err.form}</p>}
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn btn--main" disabled={busy || !n}>{replace ? "Receive and replace" : "Receive and refund"}</button></div>
      </form>
    </Dialog>
  );
}

/* ---------------- Address and packing slip ---------------- */

const AddressText = ({ a }) => <p><b>{a.name}</b><br />{a.line1}{a.line2 && <><br />{a.line2}</>}<br />{a.city}, {a.state} {a.pin}</p>;

/* Hidden on screen; the Packing slip buttons print this and nothing else. It lists only what is in the parcel.
   No prices, as it may be a gift. */
function PackingSlip({ o, parcel }) {
  const { opt } = useAdmin();
  const later = parcel.no ? 0 : 1;
  return (
    <div className="slip" aria-hidden="true">
      <header><b>YaazhMugai</b><span>Order {o.number}{!later && o.parcels.length + (o.toSend ? 1 : 0) > 1 ? `, parcel ${parcel.no}` : ""}<br />{day(o.created_at)}</span></header>
      <section>
        <div><h2>Deliver to</h2><AddressText a={o.address} /><p>{showPhone(o.address.phone)}</p></div>
        <div>{parcel.collect > 0 && <><h2>Collect on delivery</h2><p>{inr(parcel.collect)}</p></>}{o.gift_note && <><h2>Gift note</h2><p>{o.gift_note}</p></>}</div>
      </section>
      <table><thead><tr><th>Piece</th><th>Option</th><th className="num">Qty</th></tr></thead>
        <tbody>{inBox(o, parcel).map(({ i, qty }) => <tr key={i.id}><td>{i.name}</td><td>{optionText(i)}</td><td className="num">{qty}</td></tr>)}</tbody></table>
      {!later && addUp(o.items, i => i.toSend) > 0 && <p>The rest of your order will follow in another parcel.</p>}
      <footer>Questions about this order? Write to {opt.settings.supportEmail} with the order number.</footer>
    </div>
  );
}

function AddressDialog({ o, onClose, onDone }) {
  const { opt } = useAdmin();
  return (
    <FormDialog title="Delivery address" initial={{ ...o.address, line2: o.address.line2 || "" }} done="Address changed" onClose={onClose} onDone={onDone} send={f => api("PUT", `/orders/${o.number}/address`, f)}>
      {(f, put, e) => {
        const text = (k, label, wide, props) => <Field label={label} error={e[k]} wide={wide}><input className="input" value={f[k]} onChange={x => put(k, x.target.value)} {...props} /></Field>;
        return <>
          {text("name", "Name")}{text("phone", "Mobile for the delivery", false, { inputMode: "numeric", maxLength: 10 })}
          {text("line1", "House and street", true)}{text("line2", "Area or landmark", true)}
          {text("city", "City")}{text("pin", "Pincode", false, { inputMode: "numeric", maxLength: 6 })}
          <Field label="State" error={e.state} wide><select className="input" value={f.state} onChange={x => put("state", x.target.value)}>{opt.states.map(s => <option key={s}>{s}</option>)}</select></Field>
        </>;
      }}
    </FormDialog>
  );
}
