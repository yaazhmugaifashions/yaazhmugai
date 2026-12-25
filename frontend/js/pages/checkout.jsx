/* ------------------------------------------------------------------
   Checkout, payment, order page and order tracking
------------------------------------------------------------------- */

const EMPTY_ADDR = { name: "", phone: "", line1: "", line2: "", city: "", state: "Tamil Nadu", pin: "", label: "Home" };

/* The state a pincode is in, for the ranges that belong to one state only */
const PIN_STATES = [[110, 110, "Delhi"], [121, 136, "Haryana"], [140, 159, "Punjab"], [171, 177, "Himachal Pradesh"], [201, 243, "Uttar Pradesh"], [301, 345, "Rajasthan"], [360, 395, "Gujarat"],
  [400, 402, "Maharashtra"], [403, 403, "Goa"], [404, 445, "Maharashtra"], [450, 488, "Madhya Pradesh"], [490, 497, "Chhattisgarh"], [500, 509, "Telangana"], [515, 535, "Andhra Pradesh"],
  [560, 591, "Karnataka"], [600, 604, "Tamil Nadu"], [606, 606, "Tamil Nadu"], [608, 608, "Tamil Nadu"], [610, 643, "Tamil Nadu"], [670, 672, "Kerala"], [674, 681, "Kerala"], [683, 695, "Kerala"],
  [700, 736, "West Bengal"], [737, 737, "Sikkim"], [751, 770, "Odisha"], [781, 788, "Assam"]];
const stateOfPin = pin => { const n = Number(pin.slice(0, 3)), hit = PIN_STATES.find(([a, b]) => n >= a && n <= b); return hit && STATES.includes(hit[2]) ? hit[2] : null; };

function validateAddress(a) {
  const e = {};
  if (!a.name.trim()) e.name = "Required";
  if (!isPhone(a.phone)) e.phone = "Enter a 10-digit mobile number";
  if (!a.line1.trim()) e.line1 = "Required";
  if (!a.city.trim()) e.city = "Required";
  if (!/^[1-9]\d{5}$/.test(a.pin)) e.pin = "6-digit pincode";
  return e;
}

function Field({ label, error, children, wide }) {
  return (
    <label className={"field" + (wide ? " field--wide" : "") + (error ? " has-err" : "")}>
      <span>{label}</span>
      {children}
      {error && <em>{error}</em>}
    </label>
  );
}

function PhoneInput({ value, onChange, ...rest }) {
  // a pasted "+91 98765 43210" or "098765 43210" still works
  const clean = v => { const d = v.replace(/\D/g, ""); return (d.length > 10 ? d.replace(/^(0|91)/, "") : d).slice(0, 10); };
  return <div className="phone"><span>+91</span><input className="input" type="tel" inputMode="numeric" value={value} onChange={e => onChange(clean(e.target.value))} autoComplete="tel-national" {...rest} /></div>;
}

/* askPhone: false leaves out the number, when it has been asked for already */
function AddressForm({ value, onChange, errors = {}, askPhone = true }) {
  const set = k => e => onChange({ ...value, [k]: e.target.value });
  const setPin = e => { const pin = e.target.value.replace(/\D/g, ""); onChange({ ...value, pin, state: (pin.length === 6 && stateOfPin(pin)) || value.state }); };
  return (
    <div className="form-grid">
      <Field label="Full name" error={errors.name} wide={!askPhone}><input className="input" value={value.name} onChange={set("name")} autoComplete="name" /></Field>
      {askPhone && <Field label="Mobile for the delivery" error={errors.phone}><PhoneInput value={value.phone} onChange={phone => onChange({ ...value, phone })} /></Field>}
      <Field label="House / flat, street" error={errors.line1} wide><input className="input" value={value.line1} onChange={set("line1")} autoComplete="address-line1" /></Field>
      <Field label="Area, landmark (optional)" wide><input className="input" value={value.line2} onChange={set("line2")} autoComplete="address-line2" /></Field>
      <Field label="City" error={errors.city}><input className="input" value={value.city} onChange={set("city")} autoComplete="address-level2" /></Field>
      <Field label="Pincode" error={errors.pin}><input className="input" inputMode="numeric" maxLength={6} value={value.pin} onChange={setPin} autoComplete="postal-code" /></Field>
      <Field label="State"><select className="input" value={value.state} onChange={set("state")}>{STATES.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Save as">
        <div className="seg">
          {["Home", "Work", "Other"].map(l => <button type="button" key={l} className={value.label === l ? "is-on" : ""} onClick={() => onChange({ ...value, label: l })}>{l}</button>)}
        </div>
      </Field>
    </div>
  );
}

function CheckoutPage() {
  const { state, dispatch, totals, toast, refresh, saveAddress, reloadAccount } = useStore();
  const defaultAddr = state.addresses.find(a => a.isDefault) || state.addresses[0];
  const [step, setStep] = useState(0);
  const user = state.user;
  const [email, setEmail] = useState(user ? user.email : "");
  const [phone, setPhone] = useState(user ? user.phone : ""); // the buyer's own number
  const [newPhone, setNewPhone] = useState(!user || !user.phones.length);
  const [forOther, setForOther] = useState(false); // someone else receives the parcel
  const [addrId, setAddrId] = useState(defaultAddr ? defaultAddr.id : "new");
  const [addr, setAddr] = useState({ ...EMPTY_ADDR, name: user ? user.name : "" });
  const [errors, setErrors] = useState({});
  // a field's message goes as soon as it's being put right
  const fixed = (...keys) => setErrors(er => keys.some(k => er[k]) ? Object.fromEntries(Object.entries(er).filter(([k]) => !keys.includes(k))) : er);
  const editAddr = next => { setAddr(next); fixed(...Object.keys(next).filter(k => next[k] !== addr[k])); };
  const editEmail = v => { setEmail(v); fixed("email"); };
  const editPhone = v => { setPhone(v); fixed("contact"); };
  const [saveAddr, setSaveAddr] = useState(true);
  const [speed, setSpeed] = useState("standard");
  const [gift, setGift] = useState("");
  const canPayOnline = SETTINGS.onlinePayment, canCod = SETTINGS.codEnabled;
  const [pay, setPay] = useState(canPayOnline ? "online" : "cod");
  const [placing, setPlacing] = useState(false);
  const [failed, setFailed] = useState(null);
  const attempt = useRef({ body: "", key: "" }); // the same order sent twice keeps its key, so it's only placed once

  if (totals.lines.length === 0 && !placing) {
    return <main className="container page-pad"><EmptyState icon="bag" title="Nothing to check out yet" text="Your bag is empty." cta={<Link to="/shop" className="btn btn--ink">Shop now</Link>} /></main>;
  }

  const expressFee = speed === "express" ? SETTINGS.expressFee : 0;
  const codFee = pay === "cod" ? SETTINGS.codFee : 0;
  const grand = totals.total + expressFee + codFee;
  const typed = { ...addr, phone: forOther ? addr.phone : phone };
  const chosenAddr = addrId === "new" ? typed : state.addresses.find(a => a.id === addrId) || typed;
  const fix = user ? null : emailFix(email);

  const showError = () => setTimeout(() => {
    const el = document.querySelector(".checkout .has-err");
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const input = el.querySelector("input"); if (input) input.focus({ preventScroll: true });
  }, 50);
  const next1 = e => {
    e.preventDefault();
    const er = {};
    if (!isEmail(email)) er.email = "Enter a valid email";
    if (!isPhone(phone)) er.contact = "Enter a 10-digit mobile number";
    if (addrId === "new") {
      const { phone: other, ...rest } = validateAddress(typed);
      Object.assign(er, rest, forOther && other ? { phone: other } : {});
    }
    setErrors(er);
    if (Object.keys(er).length) return showError();
    setStep(1); window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const place = async e => {
    e.preventDefault();
    if (placing) return;
    setFailed(null);
    const address = Object.fromEntries(Object.keys(EMPTY_ADDR).map(k => [k, chosenAddr[k]]));
    const body = {
      email, phone, address, gift, speed, payment: pay, coupon: totals.couponOff > 0 ? state.coupon.code : null, expectedTotal: grand,
      items: totals.lines.map(l => ({ id: l.id, colorId: l.colorId, size: l.size, length: l.length, feeding: l.feeding, qty: l.qty })),
    };
    const text = JSON.stringify(body);
    if (attempt.current.body !== text) attempt.current = { body: text, key: newKey() };
    setPlacing(true);
    let order;
    try { order = await api("POST", "/orders", { ...body, clientKey: attempt.current.key }); }
    catch (er) {
      setPlacing(false);
      if (er.code === "phone") { setErrors({ contact: er.message }); setNewPhone(true); setStep(0); return showError(); }
      setFailed(er.message);
      if (er.code === "coupon") dispatch({ type: "coupon/set", coupon: null });
      if (er.status === 409) refresh(); // show the new prices and stock
      return;
    }
    if (user && addrId === "new" && saveAddr) saveAddress(typed).catch(() => toast("Your order is placed, but the address couldn't be saved"));
    dispatch({ type: "order/placed", order });
    if (!user) dispatch({ type: "guest/keep", order });
    else if (!user.phones.includes(phone)) reloadAccount().catch(() => {});
    refresh();
    navigate(`/order/${order.id}?t=${order.token}${order.status === "pending" ? "&pay=1" : ""}`);
  };

  const steps = ["Address", "Delivery & payment"];
  return (
    <main className="page-pad checkout">
      <div className="container">
        <div className="checkout-top">
          <Logo />
          <ol className="stepper">
            {[...steps, "Done"].map((s, i) => <li key={s} className={i < step ? "is-done" : i === step ? "is-on" : ""}><span>{i < step ? <Icon name="check" size={14} /> : i + 1}</span>{s}</li>)}
          </ol>
          <Link to="/cart" className="link-btn small"><Icon name="arrow-left" size={14} /> Back to bag</Link>
        </div>

        {totals.problem && <p className="demo-note form-alert" role="alert">Something in your bag has sold out or is low in stock. <Link to="/cart">Check your bag</Link> before you order.</p>}

        <div className="cart-layout">
          <div className="checkout-main">
            {step === 0 && (
              <form onSubmit={next1} className="panel" noValidate>
                <div className="check-head"><h2>Your contact details</h2>{!user && <p className="small">Have an account? <Link to="/profile?next=/checkout" className="link-btn">Sign in</Link></p>}</div>
                {user ? (
                  <p className="check-who"><span className="acct-face" aria-hidden="true">{initialsOf(user.name)}</span><span><b>{user.name}</b>{user.email}</span></p>
                ) : (
                  <div>
                    <Field label="Email" error={errors.email} wide><input className="input" type="email" value={email} onChange={e => editEmail(e.target.value)} autoComplete="email" /></Field>
                    {fix ? <p className="field-note">Did you mean <button type="button" className="link-btn" onClick={() => editEmail(fix)}>{fix}</button>?</p>
                      : <p className="field-note">We send your receipt and delivery updates here. Create an account with the same email later and this order will be in it.</p>}
                  </div>
                )}
                {!newPhone ? (
                  <Field label="Your mobile" error={errors.contact} wide>
                    <select className="input" value={phone} onChange={e => { if (e.target.value) setPhone(e.target.value); else { setPhone(""); setNewPhone(true); } }}>
                      {user.phones.map(p => <option key={p} value={p}>{showPhone(p)}</option>)}<option value="">Use another number</option>
                    </select>
                  </Field>
                ) : <Field label="Your mobile" error={errors.contact} wide><PhoneInput value={phone} onChange={editPhone} /></Field>}

                <h2>Where should we send it?</h2>
                {state.addresses.length > 0 && (
                  <div className="addr-pick">
                    {state.addresses.map(a => (
                      <label key={a.id} className={"addr-card" + (addrId === a.id ? " is-on" : "")}>
                        <input type="radio" name="addr" checked={addrId === a.id} onChange={() => setAddrId(a.id)} />
                        <div><b>{a.name}</b> <span className="chip-mini">{a.label}</span>{a.isDefault && <span className="chip-mini chip-mini--accent">Default</span>}<p className="small muted">{a.line1}{a.line2 && ", " + a.line2}, {a.city}, {a.state} – {a.pin}<br />{a.phone}</p></div>
                      </label>
                    ))}
                    <label className={"addr-card addr-card--new" + (addrId === "new" ? " is-on" : "")}>
                      <input type="radio" name="addr" checked={addrId === "new"} onChange={() => setAddrId("new")} />
                      <div><Icon name="plus" size={16} /> Deliver to a new address</div>
                    </label>
                  </div>
                )}
                {addrId === "new" && (
                  <>
                    <AddressForm value={addr} onChange={editAddr} errors={errors} askPhone={false} />
                    <label className="check"><input type="checkbox" checked={forOther} onChange={e => setForOther(e.target.checked)} /><span />Someone else will receive this</label>
                    {forOther && <Field label="Their mobile, for the delivery person" error={errors.phone} wide><PhoneInput value={addr.phone} onChange={v => editAddr({ ...addr, phone: v })} autoComplete="off" /></Field>}
                    {user && <label className="check"><input type="checkbox" checked={saveAddr} onChange={e => setSaveAddr(e.target.checked)} /><span />Save this address for next time</label>}
                  </>
                )}
                <button className="btn btn--hot btn--lg" type="submit">Continue to delivery <Icon name="arrow" size={18} /></button>
              </form>
            )}

            {step === 1 && (
              <form onSubmit={place} className="panel" noValidate>
                <div className="ship-to">
                  <Icon name="pin" size={18} />
                  <div><span className="label">Shipping to</span><p><b>{chosenAddr.name}</b>, {chosenAddr.line1}, {chosenAddr.city} {chosenAddr.pin}<br /><span className="muted small">Updates to {email} and {showPhone(phone)}</span></p></div>
                  <button type="button" className="link-btn small" onClick={() => setStep(0)}>Change</button>
                </div>

                <h2>Delivery speed</h2>
                <div className="radio-cards">
                  <label className={"radio-card" + (speed === "standard" ? " is-on" : "")}><input type="radio" name="speed" checked={speed === "standard"} onChange={() => setSpeed("standard")} /><div><b>Standard</b><span className="muted small">{DELIVERY.standard}</span></div><b>{totals.shipping ? formatINR(totals.shipping) : "Free"}</b></label>
                  <label className={"radio-card" + (speed === "express" ? " is-on" : "")}><input type="radio" name="speed" checked={speed === "express"} onChange={() => setSpeed("express")} /><div><b>Express</b><span className="muted small">{DELIVERY.express}</span></div><b>+{formatINR(SETTINGS.expressFee)}</b></label>
                </div>

                <Field label="Gift note (optional)" wide><textarea className="input" rows="2" maxLength={160} placeholder="A short message for the person receiving it" value={gift} onChange={e => setGift(e.target.value)} /></Field>

                <h2>Payment</h2>
                <div className="radio-cards">
                  {canPayOnline && <label className={"radio-card" + (pay === "online" ? " is-on" : "")}><input type="radio" name="pay" checked={pay === "online"} onChange={() => setPay("online")} /><div><b>Pay now</b><span className="muted small">UPI, card or net banking, through Razorpay</span></div></label>}
                  {canCod && <label className={"radio-card" + (pay === "cod" ? " is-on" : "")}><input type="radio" name="pay" checked={pay === "cod"} onChange={() => setPay("cod")} /><div><b>Cash on delivery</b><span className="muted small">Pay when it arrives</span></div>{SETTINGS.codFee > 0 && <b>+{formatINR(SETTINGS.codFee)}</b>}</label>}
                  {!canPayOnline && !canCod && <p className="err">We can't take orders right now. Please try again later.</p>}
                </div>
                {failed && <p className="err" role="alert">{failed}</p>}
                <button className="btn btn--hot btn--lg btn--block" type="submit" disabled={placing || totals.problem || (!canPayOnline && !canCod)}>
                  {placing ? <><span className="spinner" /> Placing your order…</> : pay === "online" ? <>Pay {formatINR(grand)}</> : <>Place order · {formatINR(grand)}</>}
                </button>
                <p className="agree">By placing this order you agree to our <PageLink slug="terms">terms</PageLink>, <PageLink slug="privacy-policy">privacy policy</PageLink> and <PageLink slug="refund-policy">refund policy</PageLink>.</p>
              </form>
            )}
          </div>

          <aside className="cart-side">
            <OrderSummary compact cta={(expressFee || codFee) ? (
              <div className="sum-rows">
                {expressFee > 0 && <div className="sum-row"><span>Express delivery</span><span>{formatINR(expressFee)}</span></div>}
                {codFee > 0 && <div className="sum-row"><span>COD fee</span><span>{formatINR(codFee)}</span></div>}
                <div className="sum-row sum-total"><span>To pay</span><b>{formatINR(grand)}</b></div>
              </div>
            ) : null} />
          </aside>
        </div>
      </div>
    </main>
  );
}

/* crypto.randomUUID only exists on https and localhost; this also works on a phone over Wi-Fi */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");

/* ---------------- Payment ---------------- */

let razorpayScript = null;
function loadRazorpay() {
  razorpayScript = razorpayScript || new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = ok;
    s.onerror = () => { razorpayScript = null; s.remove(); fail(new Error("The payment window couldn't load. Check your connection and try again.")); };
    document.head.appendChild(s);
  });
  return razorpayScript;
}

/* Opens Razorpay. Resolves with the order as it is afterwards. Some banks finish just after the
   window closes, so closing it asks the store to look before the shopper is told anything. */
async function payWithRazorpay(order, p) {
  await loadRazorpay();
  return new Promise((ok, fail) => {
    const rz = new window.Razorpay({
      key: p.key, order_id: p.orderId, amount: p.amount, currency: "INR", name: "YaazhMugai", description: "Order " + order.id,
      prefill: { name: p.name, email: p.email, contact: "+91" + p.phone }, theme: { color: "#5b1a25" }, timeout: p.timeout,
      handler: r => api("POST", `/orders/${order.id}/pay/confirm`, { paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }, order.token).then(ok, fail),
      modal: { ondismiss: () => api("POST", `/orders/${order.id}/pay/check`, {}, order.token).then(ok, () => ok(null)) },
    });
    rz.open();
  });
}

/* Stands in for Razorpay until its keys are in backend/.env */
function TestPayment({ order, onPaid, onClose }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useLockScroll(true);
  useEscape(onClose);
  const pay = async () => {
    setBusy(true);
    try { onPaid(await api("POST", `/orders/${order.id}/pay/test`, {}, order.token)); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="modal is-open" role="dialog" aria-modal="true" aria-label="Test payment">
      <div className="modal-scrim" onClick={onClose} />
      <div className="modal-panel modal-panel--sm test-pay">
        <h3>Test payment</h3>
        <p className="muted">Razorpay isn't connected yet, so no money moves. Choose what should happen.</p>
        {err && <p className="err">{err}</p>}
        <button className="btn btn--ink btn--block" autoFocus disabled={busy} onClick={pay}>Pay {formatINR(order.totals.total)}</button>
        <button className="btn btn--ghost btn--block" disabled={busy} onClick={onClose}>Close without paying</button>
      </div>
    </div>
  );
}
