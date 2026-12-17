/* ------------------------------------------------------------------
   Checkout (dummy — no payment is processed) + order confirmation
------------------------------------------------------------------- */

const STATES = ["Tamil Nadu", "Karnataka", "Kerala", "Andhra Pradesh", "Telangana", "Maharashtra", "Delhi", "Gujarat", "West Bengal", "Puducherry", "Other"];
const EMPTY_ADDR = { name: "", phone: "", line1: "", line2: "", city: "", state: "Tamil Nadu", pin: "", label: "Home" };

function validateAddress(a) {
  const e = {};
  if (!a.name.trim()) e.name = "Required";
  if (!/^[6-9]\d{9}$/.test(a.phone)) e.phone = "Enter a 10-digit mobile number";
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

function AddressForm({ value, onChange, errors = {} }) {
  const set = k => e => onChange({ ...value, [k]: k === "phone" || k === "pin" ? e.target.value.replace(/\D/g, "") : e.target.value });
  return (
    <div className="form-grid">
      <Field label="Full name" error={errors.name}><input className="input" value={value.name} onChange={set("name")} autoComplete="name" /></Field>
      <Field label="Mobile" error={errors.phone}><input className="input" inputMode="numeric" maxLength={10} value={value.phone} onChange={set("phone")} autoComplete="tel" /></Field>
      <Field label="House / flat, street" error={errors.line1} wide><input className="input" value={value.line1} onChange={set("line1")} autoComplete="address-line1" /></Field>
      <Field label="Area, landmark (optional)" wide><input className="input" value={value.line2} onChange={set("line2")} autoComplete="address-line2" /></Field>
      <Field label="City" error={errors.city}><input className="input" value={value.city} onChange={set("city")} autoComplete="address-level2" /></Field>
      <Field label="Pincode" error={errors.pin}><input className="input" inputMode="numeric" maxLength={6} value={value.pin} onChange={set("pin")} autoComplete="postal-code" /></Field>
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
  const { state, dispatch, totals, toast } = useStore();
  const defaultAddr = state.addresses.find(a => a.isDefault) || state.addresses[0];
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState(state.user ? state.user.email : "");
  const [addrId, setAddrId] = useState(defaultAddr ? defaultAddr.id : "new");
  const [addr, setAddr] = useState({ ...EMPTY_ADDR, name: state.user ? state.user.name : "", phone: state.user ? state.user.phone || "" : "" });
  const [errors, setErrors] = useState({});
  const [saveAddr, setSaveAddr] = useState(true);
  const [speed, setSpeed] = useState("standard");
  const [gift, setGift] = useState("");
  const [pay, setPay] = useState("upi");
  const [upi, setUpi] = useState("");
  const [placing, setPlacing] = useState(false);
  useReveal();

  if (totals.lines.length === 0 && !placing) {
    return <main className="container page-pad"><EmptyState icon="bag" title="Nothing to check out yet" text="Your bag is empty. Let's fix that." cta={<Link to="/shop" className="btn btn--ink">Shop now</Link>} /></main>;
  }

  const expressFee = speed === "express" ? 199 : 0;
  const codFee = pay === "cod" ? 49 : 0;
  const grand = totals.total + expressFee + codFee;
  const chosenAddr = addrId === "new" ? addr : state.addresses.find(a => a.id === addrId);

  const next1 = e => {
    e.preventDefault();
    const er = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) er.email = "Enter a valid email";
    if (addrId === "new") Object.assign(er, validateAddress(addr));
    setErrors(er);
    if (Object.keys(er).length) return;
    setStep(1); window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const place = e => {
    e.preventDefault();
    if (pay === "upi" && !/^[\w.\-]{2,}@[a-z]{2,}$/i.test(upi)) { setErrors({ upi: "Enter a UPI ID like name@bank" }); return; }
    setErrors({});
    setPlacing(true);
    if (addrId === "new" && saveAddr) dispatch({ type: "address/save", address: { ...addr, isDefault: state.addresses.length === 0 } });
    const id = "YM" + Date.now().toString().slice(-7);
    const order = {
      id, date: new Date().toISOString(), email,
      items: totals.lines.map(l => ({ id: l.id, name: l.product.name, size: l.size, colorIndex: l.colorIndex, qty: l.qty, price: l.product.price, feeding: l.feeding, length: l.length, note: l.note })),
      totals: { subtotal: totals.subtotal, discount: totals.discount, shipping: totals.shipping + expressFee + codFee, total: grand },
      coupon: state.coupon, address: chosenAddr, payment: pay, speed, gift, status: "Confirmed",
    };
    setTimeout(() => {
      dispatch({ type: "order/place", order });
      navigate("/order/" + id);
    }, 1100);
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

        <div className="cart-layout">
          <div className="checkout-main">
            {step === 0 && (
              <form onSubmit={next1} className="panel" noValidate>
                <h2>Where should we send it?</h2>
                {!state.user && <p className="muted small">Have an account? <Link to="/profile?next=/checkout">Sign in</Link> for faster checkout.</p>}
                <Field label="Email for order updates" error={errors.email} wide><input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field>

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
                    <AddressForm value={addr} onChange={setAddr} errors={errors} />
                    <label className="check"><input type="checkbox" checked={saveAddr} onChange={e => setSaveAddr(e.target.checked)} /><span />Save this address for next time</label>
                  </>
                )}
                <button className="btn btn--ink btn--lg" type="submit">Continue to delivery <Icon name="arrow" size={18} /></button>
              </form>
            )}

            {step === 1 && (
              <form onSubmit={place} className="panel" noValidate>
                <div className="ship-to">
                  <Icon name="pin" size={18} />
                  <div><span className="eyebrow">Shipping to</span><p><b>{chosenAddr.name}</b> · {chosenAddr.line1}, {chosenAddr.city} – {chosenAddr.pin}</p></div>
                  <button type="button" className="link-btn small" onClick={() => setStep(0)}>Change</button>
                </div>

                <h2>Delivery speed</h2>
                <div className="radio-cards">
                  <label className={"radio-card" + (speed === "standard" ? " is-on" : "")}><input type="radio" checked={speed === "standard"} onChange={() => setSpeed("standard")} /><div><b>Standard</b><span className="muted small">4–6 business days</span></div><b>{totals.shipping ? formatINR(totals.shipping) : "Free"}</b></label>
                  <label className={"radio-card" + (speed === "express" ? " is-on" : "")}><input type="radio" checked={speed === "express"} onChange={() => setSpeed("express")} /><div><b>Express</b><span className="muted small">1–2 business days</span></div><b>+{formatINR(199)}</b></label>
                </div>

                <Field label="Gift note (optional)" wide><textarea className="input" rows="2" maxLength={160} placeholder="We'll handwrite it on a seed-paper card" value={gift} onChange={e => setGift(e.target.value)} /></Field>

                <h2>Payment</h2>
                <p className="demo-note"><Icon name="sparkle" size={14} /> Demo store — no payment is taken and no details are sent anywhere.</p>
                <div className="radio-cards">
                  <label className={"radio-card" + (pay === "upi" ? " is-on" : "")}><input type="radio" checked={pay === "upi"} onChange={() => setPay("upi")} /><div><b>UPI</b><span className="muted small">GPay, PhonePe, Paytm</span></div></label>
                  {pay === "upi" && <Field label="UPI ID" error={errors.upi} wide><input className="input" placeholder="yourname@okbank" value={upi} onChange={e => setUpi(e.target.value)} /></Field>}
                  <label className={"radio-card" + (pay === "card" ? " is-on" : "")}><input type="radio" checked={pay === "card"} onChange={() => setPay("card")} /><div><b>Card / Net banking</b><span className="muted small">You'd be redirected to a secure gateway</span></div></label>
                  <label className={"radio-card" + (pay === "cod" ? " is-on" : "")}><input type="radio" checked={pay === "cod"} onChange={() => setPay("cod")} /><div><b>Cash on delivery</b><span className="muted small">Pay when it arrives</span></div><b>+{formatINR(49)}</b></label>
                </div>
                <button className="btn btn--ink btn--lg btn--block" type="submit" disabled={placing}>
                  {placing ? <><span className="spinner" /> Placing your order…</> : <>Place order · {formatINR(grand)}</>}
                </button>
                <p className="small muted center">By placing this order you agree to our terms. (Dummy store.)</p>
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

function OrderStatusTrack({ status, date }) {
  const steps = ["Confirmed", "On the loom", "Shipped", "Delivered"];
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
  const at = status === "Cancelled" ? -1 : Math.min(3, days >= 5 ? 3 : days >= 2 ? 2 : days >= 1 ? 1 : 0);
  if (at < 0) return <p className="err small">This order was cancelled. Any payment would be refunded in 3–5 days.</p>;
  return (
    <ol className="track">
      {steps.map((s, i) => <li key={s} className={i <= at ? "is-done" : ""}><span />{s}</li>)}
    </ol>
  );
}

function OrderSuccessPage({ route }) {
  const { state } = useStore();
  const order = state.orders.find(o => o.id === route.parts[1]);
  useReveal();
  if (!order) return <main className="container page-pad"><EmptyState icon="box" title="Order not found" text="It may belong to another browser or account." cta={<Link to="/profile?tab=orders" className="btn btn--ink">My orders</Link>} /></main>;
  const eta = new Date(order.date); eta.setDate(eta.getDate() + (order.speed === "express" ? 2 : 5));
  return (
    <main className="page-pad success">
      <div className="success-bloom" aria-hidden="true">{Array.from({ length: 12 }).map((_, i) => <span key={i} style={{ "--i": i }} />)}</div>
      <div className="container success-inner">
        <div className="success-check"><Icon name="check" size={38} stroke={2} /></div>
        <span className="eyebrow">Order {order.id}</span>
        <h1>Nandri{state.user ? ", " + state.user.name.split(" ")[0] : ""}! <span className="ta">நன்றி</span></h1>
        <p className="lead">Your order is confirmed. Our weavers and studio team have been told — expect it by <b>{eta.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</b>.</p>
        <OrderStatusTrack status={order.status} date={order.date} />
        <div className="success-card panel">
          {order.items.map((it, i) => {
            const p = getProduct(it.id);
            return (
              <div className="summary-line" key={i}>
                <div className="summary-img">{p && <ProductArt product={p} colorIndex={it.colorIndex} />}<span>{it.qty}</span></div>
                <div><b>{it.name}</b><span className="muted small">{["Size " + it.size, it.length && it.length + " length", feedingLabel(it.feeding)].filter(Boolean).join(" · ")}</span></div>
                <b>{formatINR(it.price * it.qty)}</b>
              </div>
            );
          })}
          <div className="sum-rows">
            {order.totals.discount > 0 && <div className="sum-row good"><span>Coupon {order.coupon}</span><span>−{formatINR(order.totals.discount)}</span></div>}
            <div className="sum-row"><span>Shipping & fees</span><span>{order.totals.shipping ? formatINR(order.totals.shipping) : "Free"}</span></div>
            <div className="sum-row sum-total"><span>Total paid ({order.payment.toUpperCase()})</span><b>{formatINR(order.totals.total)}</b></div>
          </div>
          <p className="small muted"><Icon name="pin" size={14} /> {order.address.name}, {order.address.line1}, {order.address.city} – {order.address.pin}</p>
          {order.gift && <p className="small"><Icon name="sparkle" size={14} /> Gift note: “{order.gift}”</p>}
        </div>
        <div className="success-ctas">
          <Link to="/profile?tab=orders" className="btn btn--ghost">View my orders</Link>
          <Link to="/shop" className="btn btn--ink">Continue shopping</Link>
        </div>
      </div>
    </main>
  );
}
