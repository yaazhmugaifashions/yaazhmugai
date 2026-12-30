/* ------------------------------------------------------------------
   An order: where its parcels are, cancelling and returning pieces,
   and finding an order with its number
------------------------------------------------------------------- */

const ORDER_STATUS = { pending: "Awaiting payment", confirmed: "Confirmed", packed: "Packed", part_shipped: "Part shipped", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
const dayText = d => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
const countPieces = n => `${n} piece${n === 1 ? "" : "s"}`;
const addUp = (list, of) => list.reduce((n, x) => n + of(x), 0);
/* "1 Dusk Silk Saree, 2 Dot Dobby Kurti" for the pieces in a parcel or a return */
const boxText = (order, box) => box.items.map(x => `${x.qty} ${order.items.find(i => i.line === x.line).name}`).join(", ");

const isClosed = o => ["cancelled", "returned"].includes(o.status);
const toSend = o => addUp(o.items, i => i.toSend);
const openReturns = o => (o.returns || []).filter(r => ["asked", "approved"].includes(r.status));
/* More than one parcel to follow, or something about one that needs saying */
const hasParcelNews = o => o.parcels.length > 0 && (o.parcels.length > 1 || toSend(o) > 0 || o.parcels[0].status === "undelivered");

/* What n pieces of a line cost after the coupon; the same sums as worth() in backend/src/orders.js */
const pieceWorth = (i, n) => {
  const upTo = k => i.price * k - Math.round(i.discount * k / i.qty), from = i.cancelled + i.returned;
  return upTo(Math.min(i.qty, from + n)) - upTo(Math.min(i.qty, from));
};

const refundOwed = o => ["refund_due", "refunding"].includes(o.paymentStatus);
/* Where a refund goes, in words. The payment's record says "UPI", or "Card, Visa, ending 1111" */
function refundPlace(o) {
  if (o.payment === "cod") return "your UPI or bank account";
  const [kind, name, ending] = (o.paidWith || "").split(", ");
  if (kind === "UPI") return "the UPI account you paid with";
  if (kind === "Card" && ending) return `your ${name} card ${ending}`;
  return "the account you paid from";
}
/* What has gone back to the customer or is on its way */
const moneyBack = o => o.refunded + o.refundDue;

/* Where the order is. The first step is the payment until it has gone through. */
function OrderPath({ order }) {
  const at = { pending: -1, confirmed: 0, packed: 1, part_shipped: 2, shipped: 2, delivered: 3 }[order.status];
  const steps = [[at < 0 ? "Payment" : "Confirmed", at < 0 ? "cash" : "check"], ["Packed", "box"], [order.status === "part_shipped" ? "Part shipped" : "Shipped", "truck"], ["Delivered", "home"]];
  return (
    <ol className="path">
      {steps.map(([name, icon], i) => (
        <li key={i} className={i <= at ? "is-done" : i === at + 1 ? "is-next" : ""} aria-current={i === Math.max(at, 0) ? "step" : undefined}>
          <span><Icon name={icon} size={20} /></span>{name}
        </li>
      ))}
    </ol>
  );
}

/* The same line for a cancelled or returned order whose money is going back */
function RefundPath({ order }) {
  const sent = !refundOwed(order);
  const last = order.refunds.filter(r => r.sent).pop();
  const steps = [
    [order.status === "returned" ? "Return received" : "Cancelled", "check", order.cancelledAt && dayText(order.cancelledAt)],
    [sent ? "Refund sent" : "Sending refund", "cash", sent && last && dayText(last.date)],
    ["In your account", "home", "5 to 7 business days"],
  ];
  const at = sent ? 1 : 0;
  return (
    <ol className="path path--3">
      {steps.map(([name, icon, note], i) => <li key={i} className={i <= at ? "is-done" : i === at + 1 ? "is-next" : ""} aria-current={i === at ? "step" : undefined}><span><Icon name={icon} size={20} /></span>{name}{note && <small>{note}</small>}</li>)}
    </ol>
  );
}

/* Each parcel by itself, and what hasn't been sent yet */
function Parcels({ order }) {
  const left = order.items.filter(i => i.toSend > 0);
  const said = p => p.status === "delivered" ? `delivered ${dayText(p.deliveredAt)}` : p.status === "undelivered" ? "couldn't be delivered" : `sent ${dayText(p.shippedAt)}`;
  return (
    <ul className="parcels">
      {order.parcels.map(p => (
        <li key={p.id} className={p.status === "delivered" ? "is-done" : ""}>
          <span className="parcel-icon"><Icon name={p.status === "delivered" ? "check" : p.status === "undelivered" ? "return" : "truck"} size={20} /></span>
          <div>
            <h3>Parcel {p.no}, {said(p)}</h3>
            <p>{boxText(order, p)}</p>
            {p.status === "undelivered" ? <p>It came back to us.</p> : (p.courier || p.trackingNumber) && <p className="parcel-code">{[p.courier, p.trackingNumber].filter(Boolean).join(", ")}</p>}
            {p.status === "shipped" && p.collect > 0 && <p><b>Pay {formatINR(p.collect)} when it arrives</b></p>}
          </div>
          {p.trackingUrl && p.status === "shipped" && <a className="btn btn--ghost btn--sm" href={p.trackingUrl} target="_blank" rel="noreferrer">Track</a>}
        </li>
      ))}
      {left.length > 0 && (
        <li>
          <span className="parcel-icon"><Icon name="box" size={20} /></span>
          <div><h3>Still to be sent</h3><p>{boxText(order, { items: left.map(i => ({ line: i.line, qty: i.toSend })) })}</p><p>We'll email you when it leaves. There's no extra delivery fee.</p></div>
        </li>
      )}
    </ul>
  );
}

/* What became of a line's pieces, for those that weren't simply delivered */
function pieceNotes(order, it) {
  const back = addUp(openReturns(order), r => addUp(r.items.filter(x => x.line === it.line), x => x.qty));
  const say = (n, text) => n > 0 && (it.qty === 1 ? text[0].toUpperCase() + text.slice(1) : `${n} ${text}`);
  return [say(it.cancelled, "cancelled"), say(back, "being returned"), say(it.returned, "returned"), say(it.replaced, "replaced")].filter(Boolean);
}

function OrderPieces({ order }) {
  return (
    <ul className="pieces">
      {order.items.map(it => {
        const p = getProduct(it.id), notes = pieceNotes(order, it); // a tracked order has no prices or returns
        const pic = p && <ProductArt product={p} colorIndex={Math.max(0, p.colors.findIndex(c => c.id === it.colorId))} />;
        const open = !!p; // a sold out piece still has its page
        return (
          <li key={it.line} className={it.cancelled + it.returned >= it.qty ? "is-gone" : ""}>
            {open ? <Link to={"/product/" + p.slug} className="frame" aria-label={it.name}>{pic}</Link> : <span className="frame">{pic}</span>}
            <div>
              <h3>{open ? <Link to={"/product/" + p.slug}>{it.name}</Link> : it.name}</h3>
              <p>{lineOptions(it)}</p>
              <p>Quantity {it.qty}</p>
              {notes.length > 0 && <p className="piece-notes">{notes.map(n => <span className="status" key={n}>{n}</span>)}</p>}
            </div>
            {it.price !== undefined && <b>{formatINR(it.price * it.qty)}</b>}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- Cancelling and returning ---------------- */

/* Tick pieces, and how many of each. can(i) is the most that may be chosen of a line; got is { line: qty }. */
function PiecePicker({ order, can, got, onChange, note }) {
  const set = (line, qty) => { const next = { ...got }; if (qty) next[line] = qty; else delete next[line]; onChange(next); };
  return (
    <ul className="picker">
      {order.items.filter(i => can(i) > 0).map(i => {
        const p = getProduct(i.id), on = got[i.line] > 0;
        return (
          <li key={i.line} className={on ? "is-on" : ""}>
            <label className="check">
              <input type="checkbox" checked={on} onChange={() => set(i.line, on ? 0 : 1)} /><span />
              <div className="picker-pic">{p && <ProductArt product={p} colorIndex={Math.max(0, p.colors.findIndex(c => c.id === i.colorId))} />}</div>
              <div><b>{i.name}</b><small>{lineOptions(i)}</small>{note && <small>{note(i)}</small>}</div>
            </label>
            {on && can(i) > 1 && <div className="picker-qty"><QtyStepper small value={got[i.line]} max={can(i)} onChange={n => set(i.line, n)} /><small>of {can(i)}</small></div>}
          </li>
        );
      })}
    </ul>
  );
}
const picked = got => Object.entries(got).map(([line, qty]) => ({ id: Number(line), qty }));

function OrderDialog({ title, onClose, children }) {
  useLockScroll(true);
  useEscape(onClose);
  const box = useRef(null);
  useEffect(() => { const before = document.activeElement; box.current.focus(); return () => before && before.focus && before.focus(); }, []);
  return ReactDOM.createPortal( // outside the page's sticky card, or the page would cover it
    <div className="modal is-open" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-scrim" onClick={onClose} />
      <div className="modal-panel modal-panel--sm ask" ref={box} tabIndex={-1}>
        <button type="button" className="icon-btn modal-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        <h3>{title}</h3>
        {children}
      </div>
    </div>, document.body);
}

const Choice = ({ name, value, at, onPick, children }) => <label className={"pick" + (at === value ? " is-on" : "")}><input type="radio" name={name} checked={at === value} onChange={() => onPick(value)} />{children}</label>;

/* Cancelling, with what happens to the money said before anything is done */
const CANCEL_REASONS = ["Ordered by mistake", "Wrong size or colour", "Wrong address", "It takes too long", "Found something else", "Another reason"];
function CancelDialog({ order, onClose, onDone }) {
  const { cancelOrder, toast } = useStore();
  const [part, setPart] = useState(false);
  const [got, setGot] = useState({});
  const [reason, setReason] = useState("");
  const [words, setWords] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const other = reason === CANCEL_REASONS[CANCEL_REASONS.length - 1], close = () => { if (!busy) onClose(); };
  const items = picked(got), chosen = addUp(items, x => x.qty), whole = !part || chosen === toSend(order);
  const worth = addUp(items, x => pieceWorth(order.items.find(i => i.line === x.id), x.qty));
  const cod = order.payment === "cod", paid = !cod && order.paymentStatus !== "unpaid", back = !paid ? 0 : whole ? order.totals.total - moneyBack(order) : worth;
  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    if (part && !chosen) return setErr("Choose at least one piece");
    setBusy(true); setErr(null);
    try {
      const o = await cancelOrder(order, other ? words.trim() || reason : reason, whole ? null : items);
      toast((whole ? "Order cancelled" : `${countPieces(chosen)} cancelled`) + (back > 0 ? ". Your refund is on its way" : ""));
      onDone && onDone(o); onClose();
    }
    catch (er) { setErr(er.message); setBusy(false); }
  };
  return (
    <OrderDialog title={order.canCancelPieces ? "What would you like to cancel?" : "Cancel this order?"} onClose={close}>
      <form onSubmit={submit}>
        {order.canCancelPieces && <div className="picks-row"><Choice name="part" value={false} at={part} onPick={setPart}>The whole order</Choice><Choice name="part" value={true} at={part} onPick={setPart}>Only some pieces</Choice></div>}
        {part && <PiecePicker order={order} can={i => i.toSend} got={got} onChange={g => { setGot(g); setErr(null); }} />}
        {(whole || chosen > 0) && <div className="cancel-money">
          <Icon name={back > 0 ? "return" : "check"} size={22} />
          {back > 0 ? <p><b>You'll get {formatINR(back)} back</b>It goes to {refundPlace(order)}, usually within 5 to 7 business days.{!whole && " The rest of your order stays as it is."}</p>
            : !whole ? <p><b>You'll pay {formatINR(order.totals.payable - worth)} on delivery</b>The rest of your order stays as it is.</p>
            : order.status === "pending" ? <p><b>Nothing has been charged</b>If a payment is still going through, we'll send it back to you.</p>
            : cod ? <p><b>Nothing to refund</b>This is cash on delivery, so you haven't paid anything.</p>
            : <p><b>Nothing to refund</b>{moneyBack(order) > 0 ? "Your refund for this order has been dealt with." : "You weren't charged for this order."}</p>}
        </div>}
        <fieldset>
          <legend>Why are you cancelling? <span className="muted">Optional</span></legend>
          <div className="opts">{CANCEL_REASONS.map(r => <button type="button" key={r} className={r === reason ? "is-on" : ""} aria-pressed={r === reason} onClick={() => setReason(r === reason ? "" : r)}>{r}</button>)}</div>
          {other && <input className="input" aria-label="Your reason" placeholder="Tell us a little more" maxLength={300} value={words} onChange={e => setWords(e.target.value)} />}
        </fieldset>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="ask-btns"><button type="button" className="btn btn--ghost" disabled={busy} onClick={close}>Keep {whole ? "my order" : "them"}</button><button className="btn btn--hot" disabled={busy}>{busy ? "Cancelling…" : whole ? "Cancel the order" : `Cancel ${countPieces(chosen)}`}</button></div>
      </form>
    </OrderDialog>
  );
}

const RETURN_WHY = [["size", "Size or fit"], ["different", "Looks different"], ["changed", "Changed my mind"], ["damaged", "Arrived damaged"], ["wrong", "Wrong piece sent"], ["other", "Something else"]];
const FAULTS = ["damaged", "wrong"];

function ReturnDialog({ order, onClose, onDone }) {
  const { askReturn, toast } = useStore();
  const able = order.items.filter(i => i.returnable > 0);
  const [got, setGot] = useState(able.length === 1 && able[0].returnable === 1 ? { [able[0].line]: 1 } : {});
  const [f, setF] = useState({ kind: "", details: "", wants: "replace", refundTo: "" });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const put = patch => { setF({ ...f, ...patch }); setErr({}); };
  const items = picked(got), fault = FAULTS.includes(f.kind), replace = fault && f.wants === "replace";
  const worth = addUp(items, x => pieceWorth(order.items.find(i => i.line === x.id), x.qty));
  const submit = async e => {
    e.preventDefault();
    const er = {};
    if (!items.length) er.form = "Choose at least one piece";
    else if (!f.kind) er.form = "Choose a reason";
    else if ((fault || f.kind === "other") && f.details.trim().length < 5) er.details = "Tell us a little about what's wrong";
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try { const o = await askReturn(order, { ...f, items, wants: fault ? f.wants : "refund" }); toast("We have your return request"); onDone && onDone(o); onClose(); }
    catch (x) { setErr(x.fields && (x.fields.details || x.fields.refundTo) ? x.fields : { form: x.message }); setBusy(false); }
  };
  return (
    <OrderDialog title={order.onlyFaults ? "Report a problem" : "Return pieces"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <fieldset><legend>Which pieces?</legend>
          <PiecePicker order={order} can={i => i.returnable} got={got} onChange={g => { setGot(g); setErr({}); }} note={i => `Until ${dayText(i.returnBy)}`} />
        </fieldset>
        <fieldset><legend>What's the reason?</legend>
          <div className="picks-row">{RETURN_WHY.filter(([id]) => !order.onlyFaults || FAULTS.includes(id)).map(([id, label]) => <Choice key={id} name="kind" value={id} at={f.kind} onPick={kind => put({ kind })}>{label}</Choice>)}</div>
        </fieldset>
        {f.kind && <Field label={fault || f.kind === "other" ? "What's wrong?" : "Anything to add? (optional)"} error={err.details}><textarea className="input" rows="2" maxLength={1000} value={f.details} onChange={e => put({ details: e.target.value })} /></Field>}
        {fault && <fieldset><legend>What would you like?</legend>
          <div className="picks-row"><Choice name="wants" value="replace" at={f.wants} onPick={wants => put({ wants })}>The same piece again</Choice><Choice name="wants" value="refund" at={f.wants} onPick={wants => put({ wants })}>My money back</Choice></div>
        </fieldset>}
        {order.payment === "cod" && f.kind && !replace && <Field label="UPI ID for your refund" error={err.refundTo}><input className="input" autoComplete="off" autoCapitalize="none" placeholder="name@bank" maxLength={120} value={f.refundTo} onChange={e => put({ refundTo: e.target.value.trim() })} /><small className="field-note">You paid in cash, so we need somewhere to send it. Leave it empty if you'd like us to ask.</small></Field>}
        {items.length > 0 && f.kind && <p className="ask-sum">{replace ? "We collect the piece and send the same one again, free. If it's sold out, we refund you."
          : <>You'll get back <b>{formatINR(worth)}</b>{fault ? " and any delivery fee you paid," : ""} once we have the pieces and have checked them.</>}</p>}
        {err.form && <p className="err" role="alert">{err.form}</p>}
        <div className="ask-btns"><button type="button" className="btn btn--ghost" onClick={onClose}>Close</button><button className="btn btn--hot" disabled={busy}>{busy ? "Sending…" : "Send request"}</button></div>
      </form>
    </OrderDialog>
  );
}

/* The returns of an order, newest first, with what happens next */
function Returns({ order, onDone }) {
  const { withdrawReturn, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const keep = async r => {
    if (busy || !window.confirm("Keep these pieces and withdraw the return?")) return;
    setBusy(true);
    try { const o = await withdrawReturn(order, r.id); toast("Return withdrawn"); onDone && onDone(o); } catch (e) { toast(e.message); }
    setBusy(false);
  };
  const say = r => ({
    asked: ["We have your request", "We'll email you about the next step."],
    approved: ["Return approved", "Please keep the pieces ready, unworn and with their tags, until they're collected."],
    declined: ["Return declined", ""],
    received: r.outcome === "replace" ? ["We have it back", "We're sending you the same piece again."] : ["We have it back", r.amount ? `Your refund for this is ${formatINR(r.amount)}.` : ""],
  }[r.status]);
  return (
    <ul className="parcels">
      {order.returns.filter(r => r.status !== "withdrawn").map(r => {
        const [title, text] = say(r), open = ["asked", "approved"].includes(r.status);
        return (
          <li key={r.id} className={r.status === "received" ? "is-done" : ""}>
            <span className="parcel-icon"><Icon name={r.status === "received" ? "check" : r.status === "declined" ? "close" : "return"} size={20} /></span>
            <div>
              <h3>{title}</h3>
              <p>{boxText(order, r)}. Asked {dayText(r.date)}.</p>
              {text && <p>{text}</p>}
              {r.answer && <blockquote>{r.answer}</blockquote>}
            </div>
            {open && <button type="button" className="link-btn small" disabled={busy} onClick={() => keep(r)}>Withdraw</button>}
          </li>
        );
      })}
    </ul>
  );
}
const showsReturns = o => o.returns.some(r => r.status !== "withdrawn");

/* The return button, and the dialog it opens */
function ReturnButton({ order, onDone }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="btn btn--ghost btn--sm" onClick={() => setOpen(true)}><Icon name="return" size={17} />{order.onlyFaults ? "Report a problem" : "Return pieces"}</button>
    {open && <ReturnDialog order={order} onClose={() => setOpen(false)} onDone={onDone} />}
  </>;
}
function CancelButton({ order, onDone, className }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className={className} onClick={() => setOpen(true)}>{order.canCancelPieces ? "Cancel order or pieces" : "Cancel this order"}</button>
    {open && <CancelDialog order={order} onClose={() => setOpen(false)} onDone={onDone} />}
  </>;
}

/* ---------------- Order page ---------------- */

function InvoiceButton({ order, className, children }) {
  const { toast } = useStore();
  const [busy, setBusy] = useState(false);
  if (!order.canInvoice) return null;
  const get = async () => {
    setBusy(true);
    try { await downloadInvoice(order); toast("Invoice downloaded"); } catch (e) { toast(e.message); }
    setBusy(false);
  };
  return <button className={className} disabled={busy} onClick={get} aria-label={`Download invoice for order ${order.id}`}><Icon name="download" size={18} />{busy ? "Preparing…" : children}</button>;
}

/* The time left to pay, counted down by the second. The time itself is in the text above, for screen readers. */
const HOLD_MS = 30 * 60000; // HOLD_MINUTES in backend/src/orders.js
function PayTimer({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, new Date(until) - now), sec = Math.floor(left / 1000);
  if (!sec) return <p className="pay-time">Your time to pay has run out, so we'll release these pieces soon.</p>;
  return (
    <div className="pay-time" aria-hidden="true">
      <p><span>Held for you</span><b>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</b></p>
      <i style={{ "--left": Math.min(1, left / HOLD_MS) }} />
    </div>
  );
}

/* The maroon card: the one thing to know right now (what to pay, when it comes, what was refunded), then the bill */
function OrderBill({ order, eta, children }) {
  const { totals, status } = order, cod = order.payment === "cod";
  const closed = isClosed(order), coming = eta && ["confirmed", "packed", "part_shipped", "shipped"].includes(status);
  const taken = addUp(order.parcels.filter(p => p.status === "delivered"), p => p.collect); // cash, parcel by parcel
  const off = cod ? totals.total - totals.payable : 0, due = totals.payable - taken;
  const unpaid = cod ? !taken : order.paymentStatus === "unpaid";
  const [total, amount] = !cod ? [unpaid ? (status === "pending" ? "To pay" : "Order total") : "Total paid", totals.total]
    : status === "cancelled" && !taken ? ["Order total", totals.total] : due > 0 && !closed ? ["To pay on delivery", due] : ["Total paid", taken];
  const count = addUp(order.items, it => it.qty), owed = order.refundDue > 0, refs = order.refunds.filter(r => r.ref), byHand = order.refunds.length > 0 && order.refunds.every(r => r.byHand);
  const back = closed && moneyBack(order) > 0; // money is going back, or has gone
  const main = back ? [owed ? "Your refund" : "Refunded", moneyBack(order)] : closed && unpaid ? ["Charged to you", 0] : [total, amount];
  return (
    <aside className="bill" aria-label="Order summary">
      <div>
        <p className="bill-label">{coming ? "Expected by" : main[0]}</p>
        <p className="bill-main">{coming ? <>{eta.toLocaleDateString("en-IN", { weekday: "long" })}<br />{eta.toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</> : formatINR(main[1])}</p>
      </div>
      {children}
      {closed && unpaid && !back && <p>{cod ? "This was cash on delivery, so there is nothing to refund." : "Nothing was taken, so there is nothing to refund."}</p>}
      {moneyBack(order) > 0 && <div className="bill-refund">
        <p>{!back && <>{owed ? `${formatINR(order.refundDue)} is going back to you.` : `${formatINR(order.refunded)} refunded.`} </>}{!owed ? byHand ? "We've sent it to you ourselves. Write to us if you can't see it." : `Sent to ${refundPlace(order)}. Banks usually take 5 to 7 business days to show it.` : cod ? "We'll send it to your UPI or bank account, and email you when it has gone." : `We're sending it to ${refundPlace(order)}, and we'll email you when it has gone.`}</p>
        {refs.map(r => <p key={r.ref} className="small">{refs.length > 1 ? `Refund of ${formatINR(r.amount)}` : "Refund reference"}<br /><b>{r.ref}</b></p>)}
      </div>}
      <dl className="bill-rows">
        <div><dt>{countPieces(count)}</dt><dd>{formatINR(totals.subtotal)}</dd></div>
        {totals.combo > 0 && <div className="is-off"><dt>Combo offer</dt><dd>−{formatINR(totals.combo)}</dd></div>}
        {totals.discount > (totals.combo || 0) && <div className="is-off"><dt>Coupon {order.coupon}</dt><dd>−{formatINR(totals.discount - (totals.combo || 0))}</dd></div>}
        <div><dt>Shipping and fees</dt><dd>{totals.shipping ? formatINR(totals.shipping) : "Free"}</dd></div>
        {off > 0 && status !== "cancelled" && <div className="is-off"><dt>Cancelled pieces</dt><dd>−{formatINR(off)}</dd></div>}
        {taken > 0 && due > 0 && !closed && <div><dt>Paid so far</dt><dd>−{formatINR(taken)}</dd></div>}
        {(coming || closed) && <div className="is-total"><dt>{total}</dt><dd>{formatINR(amount)}</dd></div>}
        {owed && (!closed || order.refunded > 0) && <div className="is-total is-off"><dt>Refund on its way</dt><dd>{formatINR(order.refundDue)}</dd></div>}
        {order.refunded > 0 && (!closed || owed) && <div className="is-total"><dt>Refunded to you</dt><dd>{formatINR(order.refunded)}</dd></div>}
      </dl>
    </aside>
  );
}

/* Something went out before and has to go again: a parcel came back, or a replacement is owed */
const sendingAgain = o => toSend(o) > 0 && (o.parcels.some(p => p.status === "undelivered") || o.items.some(i => i.toSend && i.replaced));

/* The headline of an order in a few words, and a sentence that explains it */
function orderNews(order) {
  const first = order.address.name.split(" ")[0], back = openReturns(order), came = order.parcels.filter(p => p.status === "delivered").length, way = order.parcels.some(p => p.status === "shipped");
  const again = toSend(order) > 0 && order.items.some(i => i.toSend && i.replaced) && !order.items.some(i => i.toSend > i.replaced), failed = order.parcels.some(p => p.status === "undelivered");
  if (order.status === "part_shipped" && again) return ["We're sending your replacement", "We have the piece you returned, and the same one is being packed for you."];
  if (failed && toSend(order) > 0) return ["A parcel came back to us", "The courier couldn't deliver it. We'll contact you to send it again."];
  return {
    pending: ["Almost yours, " + first, `Pay to confirm your order. We're holding everything for you until ${new Date(order.payBy).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}.`],
    confirmed: ["Thank you, " + first, `Your order is confirmed and we're getting it ready. We'll email updates to ${order.email}.`],
    packed: ["Packed and ready to go", "Your order is packed and waiting for the courier."],
    part_shipped: [came && !way ? "Part of your order is with you" : "Part of your order is on its way", "The rest will follow in another parcel, at no extra cost."],
    shipped: ["On its way to you", came ? "One parcel has arrived and the rest is with the courier." : order.parcels.length > 1 ? "Your parcels have left us and are with the courier." : "Your order has left us and is with the courier."],
    delivered: ["Delivered", back.length ? "We have your return request. You can follow it below." : `We hope you love it, ${first}.`],
    cancelled: ["Order cancelled", {
      customer: "We've cancelled it, as you asked. Nothing will be sent.",
      store: `We're sorry, we had to cancel this order.${order.cancelReason ? ` Reason: ${order.cancelReason}` : ""}`,
      system: "It wasn't paid in time, so we let the pieces go.",
    }[order.cancelledBy] || "Nothing from this order will be sent."],
    returned: ["Return received", "Your pieces are back with us."],
  }[order.status];
}

function OrderPage({ route }) {
  const { state, dispatch, buyAgain, toast } = useStore();
  const id = route.parts[1], token = route.query.t;
  const [order, setOrder] = useState(() => state.orders.find(o => o.id === id) || null);
  const [missing, setMissing] = useState(null);
  const [paying, setPaying] = useState(false);
  const [test, setTest] = useState(false);
  const started = useRef(false);

  const keep = o => { setOrder(o); dispatch({ type: "order/update", order: o }); };
  const load = () => api("GET", `/orders/${id}`, null, token || (order && order.token)).then(keep);
  useEffect(() => { load().catch(e => { if (e.status === 404 || !order) setMissing(e); }); }, [id]);

  const pay = async () => {
    if (paying) return;
    setPaying(true);
    try {
      const p = await api("POST", `/orders/${id}/pay`, {}, order.token);
      if (p.mode === "test") setTest(true);
      else if (p.mode === "done") await load(); // an earlier try had gone through
      else { const done = await payWithRazorpay(order, p); if (done) keep(done); }
    } catch (e) { toast(e.message, { duration: 6000 }); load().catch(() => {}); }
    setPaying(false);
  };
  // straight from checkout: open the payment window once
  useEffect(() => {
    if (!order || started.current || route.query.pay !== "1") return;
    started.current = true;
    window.history.replaceState(null, "", addressOf(`/order/${id}?t=${order.token}`));
    if (order.status === "pending") pay();
  }, [order]);
  // while waiting, pick up a payment or a refund that Razorpay reports later
  const waiting = !order ? 0 : order.status === "pending" ? 8000 : refundOwed(order) ? 30000 : 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => load().catch(() => {}), waiting);
    return () => clearInterval(t);
  }, [waiting]);

  if (missing) return <main className="container page-pad"><EmptyState icon="box" title={missing.status === 404 ? "Order not found" : "We couldn't load that order"} text={missing.status === 404 ? "Sign in to see your orders, or look it up with your order number and email." : missing.message} cta={<Link to="/track" className="btn btn--ink">Track an order</Link>} /></main>;
  if (!order) return <main className="container page-pad"><p className="muted center">Loading your order…</p></main>;

  const to = order.address;
  const due = new Date(order.date); due.setDate(due.getDate() + (order.speed === "express" ? 3 : 8));
  const eta = due > new Date() && !sendingAgain(order) ? due : null; // a date that has passed helps nobody
  const [heading, lead] = orderNews(order), closed = isClosed(order), split = hasParcelNews(order);
  const parcel = !split && order.parcels[0];

  return (
    <main className="ord pad">
      <header className="ord-head">
        {state.user ? <Link to="/profile?tab=orders" className="ord-back"><Icon name="arrow-left" size={18} />My orders</Link> : <Link to="/track" className="ord-back"><Icon name="arrow-left" size={18} />Track another order</Link>}
        <h1>{heading}</h1>
        <p className="lead">{lead}</p>
        <p className="ord-meta">Order <b>{order.id}</b>, placed {new Date(order.date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
      </header>

      <div className="ord-side">
        <OrderBill order={order} eta={eta}>
          {order.status === "pending" && <>
            <PayTimer until={order.payBy} />
            <div className="bill-pay">
              <button className="btn btn--light btn--lg btn--block" disabled={paying} onClick={pay}>{paying ? "Opening payment…" : `Pay ${formatINR(order.totals.total)}`}</button>
              <p>UPI, cards or net banking</p>
            </div>
          </>}
          {parcel && (parcel.courier || parcel.trackingNumber) && <div className="bill-parcel">
            <p>{[parcel.courier, parcel.trackingNumber].filter(Boolean).join(", ")}</p>
            {parcel.trackingUrl && parcel.status === "shipped" && <a className="btn btn--light btn--lg btn--block" href={parcel.trackingUrl} target="_blank" rel="noreferrer">Track parcel</a>}
          </div>}
        </OrderBill>
        <InvoiceButton order={order} className="btn btn--ghost btn--block">Download invoice</InvoiceButton>
        {order.canCancel && <CancelButton order={order} onDone={keep} className="link-btn small ord-cancel" />}
      </div>

      <div className="ord-main">
        {!closed ? <OrderPath order={order} /> : moneyBack(order) > 0 && <RefundPath order={order} />}
        {split && <section className="ord-card"><h2>Your parcels</h2><Parcels order={order} /></section>}
        {showsReturns(order) && <section className="ord-card"><h2>Returns</h2><Returns order={order} onDone={keep} /></section>}
        <section className="ord-card">
          <h2>{order.items.length === 1 ? "Your piece" : "Your pieces"}</h2>
          <OrderPieces order={order} />
          {order.gift && <p className="ord-gift"><Icon name="sparkle" size={18} /><span><b>Gift note</b>{order.gift}</span></p>}
          {order.canReturn && <div className="ord-return"><ReturnButton order={order} onDone={keep} /><p>{order.onlyFaults ? "If something arrived damaged or wrong, tell us" : "You can send back any piece"} until {dayText(Math.max(...order.items.filter(i => i.returnBy).map(i => new Date(i.returnBy))))}.</p></div>}
        </section>
        <section className="ord-card ord-facts">
          <div><h2>Delivery address</h2><p><b>{to.name}</b><br />{[to.line1, to.line2].filter(Boolean).join(", ")}<br />{to.city}, {to.state} {to.pin}</p></div>
          {!closed && <div><h2>Delivery</h2><p>{order.speed === "express" ? "Express" : "Standard"}<br />{DELIVERY[order.speed === "express" ? "express" : "standard"]}</p></div>}
          <div><h2>Payment</h2><p>{order.payment === "cod" ? "Cash on delivery" : order.paymentStatus === "unpaid" ? "Online, not paid" + (order.status === "pending" ? " yet" : "") : "Paid online"}</p></div>
        </section>
        {!state.user && !["pending", "cancelled"].includes(order.status) && <KeepOrder order={order} />}
        {state.user && !state.user.verified && state.user.email === order.email && <ConfirmEmail />}
        <div className="ord-next">
          {order.status === "cancelled" && <button className="btn btn--hot" onClick={() => buyAgain(order)}>Put back in my bag</button>}
          <Link to="/shop" className="link-arrow">Continue shopping <Icon name="arrow" size={18} /></Link>
        </div>
      </div>
      {test && <TestPayment order={order} onClose={() => setTest(false)} onPaid={o => { setTest(false); keep(o); }} />}
    </main>
  );
}

/* A guest's details are already here, so an account only needs a password */
function KeepOrder({ order }) {
  const { signUp, dispatch, toast } = useStore();
  const [password, setPassword] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { dispatch({ type: "guest/keep", order }); }, [order.id]);
  const submit = async e => {
    e.preventDefault();
    if (password.length < 8) return setErr("Use at least 8 characters");
    setBusy(true); setErr(null);
    try { await signUp(order.address.name, order.email, password); toast("Your account is ready, with this order in it"); }
    catch (er) { setErr(er.message); setBusy(false); }
  };
  return (
    <form className="acct-card keep" onSubmit={submit} noValidate>
      <div><h2>Keep this order in an account</h2><p>Choose a password to follow your orders and check out faster next time. Your account will use {order.email}.</p></div>
      <div className="keep-row">
        <Field label="Password" error={err} wide><input className="input" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <button className="btn btn--hot" disabled={busy}>Create account</button>
      </div>
      <p className="small muted">Already have one? <Link to={`/profile?next=/order/${order.id}`} className="link-btn">Sign in</Link> and this order will be added to it.</p>
    </form>
  );
}

/* What an order number and email show: where the order is. Everything else needs the private link,
   which is only ever sent to the order's own email. */
const TRACK_SAYS = {
  pending: "This order hasn't been paid for yet.", confirmed: "We're getting it ready.", packed: "It's packed and waiting for the courier.", part_shipped: "Part of it has been sent. The rest will follow.",
  shipped: "It has left us and is with the courier.", delivered: "It has been delivered.", cancelled: "Nothing from this order will be sent.", returned: "The pieces are back with us.",
};
function TrackedOrder({ order, email, onBack }) {
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, []);
  const send = async () => {
    setBusy(true); setErr(null);
    try { await api("POST", "/orders/track/link", { number: order.id, email }); setSent(true); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <main className="ord pad">
      <header className="ord-head">
        <button type="button" className="ord-back" onClick={onBack}><Icon name="arrow-left" size={18} />Track another order</button>
        <h1>{ORDER_STATUS[order.status]}</h1>
        <p className="lead">{TRACK_SAYS[order.status]}</p>
        <p className="ord-meta">Order <b>{order.id}</b>, placed {new Date(order.date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
      </header>
      <div className="ord-side">
        <aside className="bill" aria-label="Your order link">
          <div><p className="bill-label">{order.status === "pending" ? "Pay for or change this order" : "Manage this order"}</p></div>
          {sent ? <p role="status">We've emailed the link to {email}. It can take a minute to arrive.</p> : <>
            <p>To keep your details private, we send a link to the email you ordered with. It opens the full order, where you can pay, cancel, return or get your invoice.</p>
            <button type="button" className="btn btn--light btn--lg btn--block" disabled={busy} onClick={send}>{busy ? "Sending…" : "Email me the link"}</button>
            {err && <p role="alert">{err}</p>}
          </>}
        </aside>
      </div>
      <div className="ord-main">
        {!isClosed(order) && <OrderPath order={order} />}
        {order.parcels.length > 0 && <section className="ord-card"><h2>{order.parcels.length > 1 || toSend(order) ? "Your parcels" : "Your parcel"}</h2><Parcels order={order} /></section>}
        <section className="ord-card"><h2>{order.items.length === 1 ? "Your piece" : "Your pieces"}</h2><OrderPieces order={order} /></section>
      </div>
    </main>
  );
}

function TrackPage() {
  const { state } = useStore();
  const [found, setFound] = useState(null);
  const [f, setF] = useState({ number: "", email: state.user ? state.user.email : "" });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const submit = async e => {
    e.preventDefault();
    if (!f.number.trim() || !isEmail(f.email)) { setShake(n => n + 1); return setErr("Enter your order number and the email you ordered with"); }
    setBusy(true); setErr(null);
    try {
      const o = await api("POST", "/orders/track", f);
      const here = state.guestOrders.find(x => x.number === o.id); // ordered in this browser, so it has the link already
      if (o.mine || here) return navigate(`/order/${o.id}${o.mine ? "" : "?t=" + here.token}`);
      setFound(o);
    } catch (er) { setErr(er.message); setShake(n => n + 1); }
    setBusy(false);
  };
  if (found) return <TrackedOrder order={found} email={f.email.trim()} onBack={() => { setFound(null); setF({ ...f, number: "" }); }} />;
  return (
    <main>
      <GateCard nudge={shake}>
        <form onSubmit={submit} noValidate>
          <h1>Track an order</h1>
          {state.user ? <p className="muted">Orders placed while signed in are in <Link to="/profile?tab=orders" className="link-btn">your account</Link>.</p> : <p className="muted">Your order number is in the confirmation email.</p>}
          <Field label="Order number" wide><input className="input" placeholder="YM7K2PX9QD" autoCapitalize="characters" autoComplete="off" value={f.number} onChange={e => setF({ ...f, number: e.target.value })} /></Field>
          <Field label="Email" wide><input className="input" type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn btn--hot btn--lg btn--block" disabled={busy}>Find my order</button>
        </form>
      </GateCard>
    </main>
  );
}
