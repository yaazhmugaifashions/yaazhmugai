/* ------------------------------------------------------------------
   Profile: dummy sign-in / sign-up, overview, orders, addresses, details
------------------------------------------------------------------- */

function AuthPanel({ next }) {
  const { dispatch, toast } = useStore();
  const [mode, setMode] = useState("in");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [showPw, setShowPw] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = e => {
    e.preventDefault();
    const er = {};
    if (mode === "up" && !f.name.trim()) er.name = "Tell us your name";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = "Enter a valid email";
    if (f.password.length < 6) er.password = "At least 6 characters";
    setErrors(er);
    if (Object.keys(er).length) return;
    dispatch({ type: "auth/login", email: f.email, name: mode === "up" ? f.name.trim() : undefined });
    toast(mode === "up" ? "Welcome to Yaazhmugai — use FIRSTBUD for 15% off" : "Welcome back");
    if (next) navigate(next);
  };
  return (
    <div className="auth">
      <div className="auth-art">
        <LandscapeArt id="kurinji" />
        <div className="auth-art-copy">
          <span className="ta">வணக்கம்</span>
          <h2>Vanakkam.</h2>
          <p>Save your wishlist across visits, track orders and get first look at every new chapter.</p>
        </div>
      </div>
      <form className="auth-form" onSubmit={submit} noValidate>
        <div className="seg seg--lg">
          <button type="button" className={mode === "in" ? "is-on" : ""} onClick={() => { setMode("in"); setErrors({}); }}>Sign in</button>
          <button type="button" className={mode === "up" ? "is-on" : ""} onClick={() => { setMode("up"); setErrors({}); }}>Create account</button>
        </div>
        <h1>{mode === "in" ? "Sign in to your account" : "Join the Yaazhmugai circle"}</h1>
        {mode === "up" && <Field label="Your name" error={errors.name} wide><input className="input" value={f.name} onChange={set("name")} autoComplete="name" /></Field>}
        <Field label="Email" error={errors.email} wide><input className="input" type="email" value={f.email} onChange={set("email")} autoComplete="email" /></Field>
        <Field label="Password" error={errors.password} wide>
          <div className="pw">
            <input className="input" type={showPw ? "text" : "password"} value={f.password} onChange={set("password")} autoComplete={mode === "in" ? "current-password" : "new-password"} />
            <button type="button" className="link-btn small" onClick={() => setShowPw(s => !s)}>{showPw ? "Hide" : "Show"}</button>
          </div>
        </Field>
        <button className="btn btn--ink btn--lg btn--block" type="submit">{mode === "in" ? "Sign in" : "Create account"}</button>
        <p className="demo-note"><Icon name="sparkle" size={14} /> Demo mode: any email and a 6+ character password works. Nothing leaves your browser.</p>
      </form>
    </div>
  );
}

function OrdersList() {
  const { state, dispatch, toast, addToCart } = useStore();
  const [open, setOpen] = useState(null);
  if (!state.orders.length) return <EmptyState icon="box" title="No orders yet" text="When you place an order it will show up here with live tracking." cta={<Link to="/shop" className="btn btn--ink">Start shopping</Link>} />;
  return (
    <div className="orders">
      {state.orders.map(o => (
        <div className={"order" + (open === o.id ? " is-open" : "")} key={o.id}>
          <button className="order-head" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
            <div className="order-thumbs">
              {o.items.slice(0, 3).map((it, i) => { const p = getProduct(it.id); return <div key={i}>{p && <ProductArt product={p} colorIndex={it.colorIndex} />}</div>; })}
            </div>
            <div className="order-meta">
              <b>#{o.id}</b>
              <span className="muted small">{new Date(o.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {o.items.reduce((s, i) => s + i.qty, 0)} items</span>
            </div>
            <span className={"status status--" + o.status.toLowerCase()}>{o.status}</span>
            <b>{formatINR(o.totals.total)}</b>
            <Icon name={open === o.id ? "minus" : "plus"} size={16} />
          </button>
          {open === o.id && (
            <div className="order-body">
              <OrderStatusTrack status={o.status} date={o.date} />
              {o.items.map((it, i) => (
                <div className="summary-line" key={i}>
                  <div className="summary-img">{getProduct(it.id) && <ProductArt product={getProduct(it.id)} colorIndex={it.colorIndex} />}<span>{it.qty}</span></div>
                  <div><b>{it.name}</b><span className="muted small">{["Size " + it.size, it.length && it.length + " length", feedingLabel(it.feeding)].filter(Boolean).join(" · ")}</span></div>
                  <b>{formatINR(it.price * it.qty)}</b>
                </div>
              ))}
              <p className="small muted"><Icon name="pin" size={14} /> {o.address.name}, {o.address.line1}, {o.address.city} – {o.address.pin} · Paid via {o.payment.toUpperCase()}</p>
              <div className="order-actions">
                <Link to={"/order/" + o.id} className="btn btn--ghost btn--sm">View receipt</Link>
                <button className="btn btn--ghost btn--sm" onClick={() => { o.items.forEach(it => { const p = getProduct(it.id); p && addToCart(p, it.size, it.colorIndex, it.qty, { silent: true, feeding: it.feeding, length: it.length }); }); toast("Items added to your bag again"); }}>Buy again</button>
                {o.status === "Confirmed" && <button className="link-btn small err" onClick={() => { dispatch({ type: "order/cancel", id: o.id }); toast("Order cancelled"); }}>Cancel order</button>}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function AddressBook() {
  const { state, dispatch, toast } = useStore();
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const save = e => {
    e.preventDefault();
    const er = validateAddress(editing);
    setErrors(er);
    if (Object.keys(er).length) return;
    dispatch({ type: "address/save", address: editing });
    setEditing(null);
    toast("Address saved");
  };
  if (editing) {
    return (
      <form className="panel" onSubmit={save} noValidate>
        <h3>{editing.id ? "Edit address" : "New address"}</h3>
        <AddressForm value={editing} onChange={setEditing} errors={errors} />
        <label className="check"><input type="checkbox" checked={!!editing.isDefault} onChange={e => setEditing({ ...editing, isDefault: e.target.checked })} /><span />Make this my default address</label>
        <div className="row-btns">
          <button type="button" className="btn btn--ghost" onClick={() => { setEditing(null); setErrors({}); }}>Cancel</button>
          <button type="submit" className="btn btn--ink">Save address</button>
        </div>
      </form>
    );
  }
  return (
    <div className="addr-grid">
      {state.addresses.map(a => (
        <div className="addr-card is-static" key={a.id}>
          <div>
            <b>{a.name}</b> <span className="chip-mini">{a.label}</span>{a.isDefault && <span className="chip-mini chip-mini--accent">Default</span>}
            <p className="small muted">{a.line1}{a.line2 && ", " + a.line2}<br />{a.city}, {a.state} – {a.pin}<br />{a.phone}</p>
          </div>
          <div className="addr-actions">
            <button className="link-btn small" onClick={() => setEditing(a)}><Icon name="edit" size={14} /> Edit</button>
            {!a.isDefault && <button className="link-btn small" onClick={() => dispatch({ type: "address/save", address: { ...a, isDefault: true } })}>Set default</button>}
            <button className="link-btn small" onClick={() => { dispatch({ type: "address/remove", id: a.id }); toast("Address removed"); }}><Icon name="trash" size={14} /> Remove</button>
          </div>
        </div>
      ))}
      <button className="addr-add" onClick={() => setEditing({ ...EMPTY_ADDR, name: state.user.name, phone: state.user.phone || "" })}>
        <Icon name="plus" size={26} /><span>Add a new address</span>
      </button>
    </div>
  );
}

function DetailsForm() {
  const { state, dispatch, toast } = useStore();
  const [f, setF] = useState({ name: state.user.name, phone: state.user.phone || "", dob: state.user.dob || "" });
  const [err, setErr] = useState({});
  const submit = e => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = "Required";
    if (f.phone && !/^[6-9]\d{9}$/.test(f.phone)) er.phone = "10-digit mobile number";
    setErr(er);
    if (Object.keys(er).length) return;
    dispatch({ type: "profile/update", data: { ...f, name: f.name.trim() } });
    toast("Profile updated");
  };
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h3>Personal details</h3>
      <div className="form-grid">
        <Field label="Full name" error={err.name}><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" value={state.user.email} disabled /></Field>
        <Field label="Mobile" error={err.phone}><input className="input" inputMode="numeric" maxLength={10} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value.replace(/\D/g, "") })} /></Field>
        <Field label="Birthday (for a little surprise)"><input className="input" type="date" value={f.dob} onChange={e => setF({ ...f, dob: e.target.value })} /></Field>
      </div>
      <div className="row-btns"><button className="btn btn--ink" type="submit">Save changes</button></div>
    </form>
  );
}

function ProfilePage({ route }) {
  const { state, dispatch, toast } = useStore();
  useReveal();
  const tab = route.query.tab || "overview";
  if (!state.user) return <main className="page-pad"><div className="container"><AuthPanel next={route.query.next} /></div></main>;

  const u = state.user;
  const spent = state.orders.filter(o => o.status !== "Cancelled").reduce((s, o) => s + o.totals.total, 0);
  const tier = spent >= 20000 ? "Malar · Bloom" : spent >= 5000 ? "Mottu · Bud" : "Vithai · Seed";
  const nextTier = spent >= 20000 ? null : spent >= 5000 ? 20000 : 5000;
  const tabs = [
    { id: "overview", label: "Overview", icon: "sparkle" },
    { id: "orders", label: "Orders", icon: "box", count: state.orders.length },
    { id: "addresses", label: "Addresses", icon: "pin", count: state.addresses.length },
    { id: "details", label: "Details", icon: "user" },
  ];
  const wish = state.wishlist.map(getProduct).filter(Boolean);

  return (
    <main className="page-pad profile">
      <div className="container">
        <div className="profile-hero">
          <div className="avatar avatar--xl">{u.name[0].toUpperCase()}</div>
          <div>
            <span className="eyebrow">Vanakkam</span>
            <h1>{u.name}</h1>
            <p className="muted small">{u.email} · Member since {new Date(u.joined).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
          </div>
          <button className="btn btn--ghost btn--sm profile-logout" onClick={() => { dispatch({ type: "auth/logout" }); toast("Signed out — see you soon"); }}><Icon name="logout" size={16} /> Sign out</button>
        </div>

        <div className="profile-layout">
          <nav className="profile-tabs" aria-label="Account">
            {tabs.map(t => (
              <Link key={t.id} to={`/profile?tab=${t.id}`} className={tab === t.id ? "is-on" : ""}><Icon name={t.icon} size={18} /> {t.label}{t.count > 0 && <span className="count">{t.count}</span>}</Link>
            ))}
            <Link to="/wishlist"><Icon name="heart" size={18} /> Wishlist{wish.length > 0 && <span className="count">{wish.length}</span>}</Link>
          </nav>

          <div className="profile-main">
            {tab === "overview" && (
              <>
                <div className="tier-card">
                  <div>
                    <span className="eyebrow eyebrow--sun">Your circle</span>
                    <h2>{tier}</h2>
                    <p>{nextTier ? <>Spend {formatINR(nextTier - spent)} more to blossom into the next circle — with early access and free alterations.</> : <>You're in full bloom. Enjoy free express shipping and first access to every chapter.</>}</p>
                    <div className="tier-bar"><span style={{ width: (nextTier ? Math.min(100, spent / nextTier * 100) : 100) + "%" }} /></div>
                  </div>
                  <svg viewBox="0 0 120 120" className="tier-bud" aria-hidden="true"><path d="M60 14c18 22 26 44 0 92C34 58 42 36 60 14z" fill="currentColor" /><path d="M60 30v66" stroke="var(--ink)" strokeWidth="2" opacity=".35" /></svg>
                </div>
                <div className="stat-grid">
                  <Link to="/profile?tab=orders" className="stat"><b>{state.orders.length}</b><span>Orders</span></Link>
                  <Link to="/wishlist" className="stat"><b>{wish.length}</b><span>Wishlist</span></Link>
                  <Link to="/profile?tab=addresses" className="stat"><b>{state.addresses.length}</b><span>Addresses</span></Link>
                  <div className="stat"><b>{formatINR(spent)}</b><span>Total spent</span></div>
                </div>
                {state.orders[0] && (
                  <div className="panel">
                    <div className="panel-head"><h3>Latest order</h3><Link to="/profile?tab=orders" className="link-arrow small">All orders <Icon name="arrow" size={14} /></Link></div>
                    <p><b>#{state.orders[0].id}</b> · {formatINR(state.orders[0].totals.total)} · <span className={"status status--" + state.orders[0].status.toLowerCase()}>{state.orders[0].status}</span></p>
                    <OrderStatusTrack status={state.orders[0].status} date={state.orders[0].date} />
                  </div>
                )}
                <div className="panel">
                  <div className="panel-head"><h3>Your codes</h3></div>
                  <div className="coupon-list">
                    {Object.entries(COUPONS).map(([k, v]) => <div key={k} className="coupon-chip is-static"><b>{k}</b><span>{v.label}</span></div>)}
                  </div>
                </div>
                {wish.length > 0 && (
                  <div>
                    <SectionHead title="Saved for you" action={<Link to="/wishlist" className="link-arrow">Open wishlist <Icon name="arrow" size={16} /></Link>} />
                    <div className="grid grid--3">{wish.slice(0, 3).map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>
                  </div>
                )}
              </>
            )}
            {tab === "orders" && <><h2 className="tab-title">Your orders</h2><OrdersList /></>}
            {tab === "addresses" && <><h2 className="tab-title">Saved addresses</h2><AddressBook /></>}
            {tab === "details" && <><h2 className="tab-title">Account details</h2><DetailsForm /></>}
          </div>
        </div>
      </div>
    </main>
  );
}
