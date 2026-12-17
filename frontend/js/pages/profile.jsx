/* ------------------------------------------------------------------
   Account: sign in, sign up, password reset, overview, orders,
   addresses, details
------------------------------------------------------------------- */

function AuthPanel({ next }) {
  const { signIn, signUp, toast } = useStore();
  const [mode, setMode] = useState("in"); // in | up | forgot | sent
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [shake, setShake] = useState(0);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const swap = m => { setMode(m); setErrors({}); };
  const submit = async e => {
    e.preventDefault();
    const er = {};
    if (mode === "up" && !f.name.trim()) er.name = "Tell us your name";
    if (!isEmail(f.email)) er.email = "Enter a valid email";
    if (mode === "up" && f.password.length < 8) er.password = "Use at least 8 characters";
    if (mode === "in" && !f.password) er.password = "Enter your password";
    setErrors(er);
    if (Object.keys(er).length) return setShake(n => n + 1);
    setBusy(true);
    try {
      if (mode === "forgot") { await api("POST", "/auth/forgot", { email: f.email }); setBusy(false); return swap("sent"); }
      const user = mode === "up" ? await signUp(f.name.trim(), f.email, f.password) : await signIn(f.email, f.password);
      // one sign-in for everyone: admins go on to the admin panel
      if (user.isAdmin && (!next || next.startsWith("/admin/"))) { window.location.href = next || "/admin/"; return; }
      toast(mode === "up" ? "Welcome to Yaazhmugai" : "Welcome back");
      if (next && next.startsWith("/") && !next.startsWith("/admin/")) navigate(next);
    } catch (er2) { setErrors(er2.fields || { form: er2.message }); setShake(n => n + 1); setBusy(false); }
  };
  if (mode === "sent") return (
    <GateCard>
      <h1>Check your email</h1>
      <p>If there's an account for {f.email}, we've sent a link to choose a new password. It works for one hour.</p>
      <button className="btn btn--hot btn--lg btn--block" onClick={() => swap("in")}>Back to sign in</button>
    </GateCard>
  );
  const long = f.password.length >= 8;
  return (
    <GateCard nudge={shake}>
      {mode === "forgot"
        ? <button type="button" className="link-btn small gate-back" onClick={() => swap("in")}><Icon name="arrow-left" size={16} /> Back to sign in</button>
        : <div className={"gate-tabs" + (mode === "up" ? " is-up" : "")}>
            <button type="button" className={mode === "in" ? "is-on" : ""} aria-pressed={mode === "in"} onClick={() => swap("in")}>Sign in</button>
            <button type="button" className={mode === "up" ? "is-on" : ""} aria-pressed={mode === "up"} onClick={() => swap("up")}>Create account</button>
          </div>}
      <form onSubmit={submit} noValidate>
        <h1>{{ in: "Welcome back", up: "Create your account", forgot: "Reset your password" }[mode]}</h1>
        <p>{{ in: "Sign in to see your orders, addresses and wishlist.", up: "Save your orders, addresses and wishlist.", forgot: "Enter your email and we'll send you a link." }[mode]}</p>
        {mode === "up" && <Field label="Your name" error={errors.name} wide><input className="input" value={f.name} onChange={set("name")} autoComplete="name" /></Field>}
        <Field label="Email" error={errors.email} wide><input className="input" type="email" value={f.email} onChange={set("email")} autoComplete="email" /></Field>
        {mode !== "forgot" && <div>
          <Field label="Password" error={errors.password} wide>
            <div className="pw">
              <input className="input" type={showPw ? "text" : "password"} value={f.password} onChange={set("password")} autoComplete={mode === "in" ? "current-password" : "new-password"} />
              <button type="button" className="link-btn small" onClick={() => setShowPw(s => !s)}>{showPw ? "Hide" : "Show"}</button>
            </div>
          </Field>
          <div className="gate-row">
            {mode === "in" ? <button type="button" className="link-btn small" onClick={() => swap("forgot")}>Forgot your password?</button>
              : !errors.password && <span className={long ? "is-met" : ""}>{long && <Icon name="check" size={15} />}At least 8 characters</span>}
          </div>
        </div>}
        {errors.form && <p className="err" role="alert">{errors.form}</p>}
        <button className="btn btn--hot btn--lg btn--block" type="submit" disabled={busy}>{busy ? <span className="spinner" /> : null}{{ in: "Sign in", up: "Create account", forgot: "Email me a link" }[mode]}</button>
      </form>
      {mode === "up" && <p className="agree">By creating an account you agree to our <PageLink slug="terms">terms</PageLink> and <PageLink slug="privacy-policy">privacy policy</PageLink>.</p>}
      {mode === "in" && <p className="gate-foot">Ordered without an account? <Link to="/track" className="link-btn">Track your order</Link></p>}
    </GateCard>
  );
}

const initialsOf = name => name.trim().split(/\s+/).map(w => w[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join("").toUpperCase();

/* Proves the email is the shopper's, then brings in the orders placed with it as a guest */
function ConfirmEmail() {
  const { state, sendCode, confirmEmail, toast } = useStore();
  const [code, setCode] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn, done) => {
    if (busy) return;
    setBusy(true); setErr(null);
    try { done(await fn()); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const submit = e => {
    e.preventDefault();
    if (code.length !== 6) return setErr("Enter the 6 digits from the email");
    run(() => confirmEmail(code), found => toast(found > 0 ? `Email confirmed. ${found} earlier order${found > 1 ? "s are" : " is"} now in your account` : "Email confirmed"));
  };
  return (
    <form className="acct-card confirm" onSubmit={submit} noValidate>
      <span className="confirm-icon"><Icon name="mail" size={24} stroke={1.4} /></span>
      <div>
        <h2>Confirm your email</h2>
        <p>{state.codeSent ? <>Enter the 6-digit code we sent to <b>{state.user.email}</b>.</> : "We'll send you a code."} Orders you placed with this email before signing in will then appear here.</p>
        {state.testCode && <p className="confirm-test">Email isn't connected on this test store yet, so here is your code: <b>{state.testCode}</b></p>}
        {state.codeSent ? (
          <div className="confirm-row">
            <input className="input" aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, "")); setErr(null); }} />
            <button className="btn btn--hot" disabled={busy}>Confirm</button>
            <button type="button" className="link-btn small" disabled={busy} onClick={() => run(sendCode, () => { setCode(""); toast("We've sent a code. It can take a minute"); })}>Send a new code</button>
          </div>
        ) : <button type="button" className="btn btn--hot" disabled={busy} onClick={() => run(sendCode, () => toast("Code sent"))}>Send me a code</button>}
        {err && <p className="err" role="alert">{err}</p>}
      </div>
    </form>
  );
}

/* Opened from the link in the password email */
function ResetPage({ route }) {
  const { toast } = useStore();
  const [password, setPassword] = useState("");
  const [err, setErr] = useState(null);
  const submit = async e => {
    e.preventDefault();
    if (password.length < 8) return setErr("Use at least 8 characters");
    try { await api("POST", "/auth/reset", { token: route.query.token || "", password }); toast("Password changed. Sign in with the new one"); navigate("/profile"); }
    catch (er) { setErr(er.message); }
  };
  return (
    <main><GateCard>
      <form onSubmit={submit} noValidate>
        <h1>Choose a new password</h1>
        <Field label="New password" error={err} wide><input className="input" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <button className="btn btn--hot btn--lg btn--block">Save password</button>
      </form>
    </GateCard></main>
  );
}

/* What an order's status means for the shopper */
const ORDER_NEWS = {
  pending: "Waiting for your payment", confirmed: "We're getting it ready", packed: "Packed and ready to go", part_shipped: "Part of it has been sent", shipped: "On its way to you",
  delivered: "Delivered", cancelled: "Cancelled", returned: "Returned",
};
const ORDER_GROUPS = [
  { id: "all", label: "All", has: () => true },
  { id: "open", label: "In progress", has: s => ["pending", "confirmed", "packed", "part_shipped", "shipped"].includes(s) },
  { id: "delivered", label: "Delivered", has: s => s === "delivered" },
  { id: "closed", label: "Cancelled and returned", has: s => ["cancelled", "returned"].includes(s) },
];
const orderHeadline = o => o.status === "delivered" && openReturns(o).length ? "Delivered, return in progress" : ORDER_NEWS[o.status];
/* Money on its way back, or already given back */
const refundText = o => o.refundDue > 0 ? `${formatINR(o.refundDue)} is being refunded` : o.refunded > 0 ? `${formatINR(o.refunded)} refunded` : "";
const orderDate = o => new Date(o.date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const orderNames = o => o.items[0].name + (o.items.length > 1 ? ` and ${o.items.length - 1} more` : "");

function OrderPics({ order, max = 4 }) {
  const more = order.items.length - max;
  return (
    <div className="order-pics">
      {order.items.slice(0, max).map((it, i) => {
        const p = getProduct(it.id);
        return <div key={i}>{p && <ProductArt product={p} colorIndex={Math.max(0, p.colors.findIndex(c => c.id === it.colorId))} />}{i === max - 1 && more > 0 && <span>+{more}</span>}</div>;
      })}
    </div>
  );
}

const StatusPill = ({ order }) => <span className={"status status--" + order.status}>{ORDER_STATUS[order.status]}</span>;

function OrderCard({ o }) {
  const { buyAgain } = useStore();
  const [open, setOpen] = useState(false);
  return (
    <article className="order-card">
      <div className="order-top">
        <OrderPics order={o} max={3} />
        <div className="order-about">
          <h3>{orderHeadline(o)}</h3>
          <p>{orderNames(o)}</p>
          <p className="muted small">#{o.id}, placed {orderDate(o)}</p>
          {refundText(o) && <p className="small order-refund">{refundText(o)}</p>}
        </div>
        <div className="order-sum"><StatusPill order={o} /><b>{formatINR(o.totals.total)}</b></div>
      </div>
      {open && (
        <div className="order-more">
          {isClosed(o) ? moneyBack(o) > 0 && <RefundPath order={o} /> : o.status !== "pending" && <OrderPath order={o} />}
          {o.parcels.length > 0 && !isClosed(o) && <Parcels order={o} />}
          {showsReturns(o) && <div><h4>Returns</h4><Returns order={o} /></div>}
          <OrderPieces order={o} />
          <p className="small order-to"><Icon name="pin" size={16} /><span>{o.address.name}, {o.address.line1}, {o.address.city} {o.address.pin}<br />{o.payment === "cod" ? "Cash on delivery" : o.paymentStatus === "unpaid" ? "Online, not paid" : "Paid online"}</span></p>
          {(o.canReturn || o.canCancel) && <div className="order-change">
            {o.canReturn && <ReturnButton order={o} />}
            {o.canCancel && <CancelButton order={o} className="link-btn small" />}
          </div>}
        </div>
      )}
      <div className="order-foot">
        <div className="order-links">
          <button className="link-btn" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? "Hide details" : "Show details"}</button>
          <InvoiceButton order={o} className="link-btn">Invoice</InvoiceButton>
        </div>
        <div>
          {o.status !== "pending" && <button className="btn btn--ghost btn--sm" onClick={() => buyAgain(o)}>Buy again</button>}
          <Link to={"/order/" + o.id} className={"btn btn--sm " + (o.status === "pending" ? "btn--hot" : "btn--ghost")}>{o.status === "pending" ? "Finish paying" : "View order"}</Link>
        </div>
      </div>
    </article>
  );
}

function OrdersList() {
  const { state } = useStore();
  const [group, setGroup] = useState("all");
  if (!state.orders.length) return <AccountEmpty icon="box" title="No orders yet" text="Orders you place while signed in will show up here." to="/shop" cta="Start shopping" />;
  const groups = ORDER_GROUPS.map(g => ({ ...g, list: state.orders.filter(o => g.has(o.status)) })).filter(g => g.list.length);
  const now = groups.find(g => g.id === group) || groups[0];
  return (
    <>
      {groups.length > 2 && <div className="pill-tabs" role="group" aria-label="Show orders">
        {groups.map(g => <button key={g.id} className={g === now ? "is-on" : ""} aria-pressed={g === now} onClick={() => setGroup(g.id)}>{g.label} <i>{g.list.length}</i></button>)}
      </div>}
      {now.list.map(o => <OrderCard key={o.id} o={o} />)}
    </>
  );
}

function AccountEmpty({ icon, title, text, to, cta }) {
  return (
    <div className="acct-card acct-empty">
      <span><Icon name={icon} size={30} stroke={1.3} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      <Link to={to} className="btn btn--hot">{cta}</Link>
    </div>
  );
}

function AddressBook() {
  const { state, saveAddress, removeAddress, toast } = useStore();
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const attempt = async (fn, message) => { try { await fn(); toast(message); return true; } catch (e) { setErrors(e.fields || {}); toast(e.message); return false; } };
  const save = async e => {
    e.preventDefault();
    const er = validateAddress(editing);
    setErrors(er);
    if (Object.keys(er).length) return;
    if (await attempt(() => saveAddress(editing), "Address saved")) setEditing(null);
  };
  if (editing) {
    return (
      <form className="acct-card acct-form" onSubmit={save} noValidate>
        <h2>{editing.id ? "Edit address" : "New address"}</h2>
        <AddressForm value={editing} onChange={setEditing} errors={errors} />
        <label className="check"><input type="checkbox" checked={!!editing.isDefault} onChange={e => setEditing({ ...editing, isDefault: e.target.checked })} /><span />Make this my default address</label>
        <div className="acct-btns">
          <button type="submit" className="btn btn--hot">Save address</button>
          <button type="button" className="btn btn--ghost" onClick={() => { setEditing(null); setErrors({}); }}>Cancel</button>
        </div>
      </form>
    );
  }
  return (
    <div className="book">
      {state.addresses.map(a => (
        <article className="acct-card book-card" key={a.id}>
          <div className="book-head"><Icon name="pin" size={18} /><b>{a.label}</b>{a.isDefault && <span className="status">Default</span>}</div>
          <p><b>{a.name}</b><br />{a.line1}{a.line2 && <><br />{a.line2}</>}<br />{a.city}, {a.state} {a.pin}<br />{a.phone}</p>
          <div className="book-foot">
            <button className="link-btn small" onClick={() => setEditing(a)}>Edit</button>
            {!a.isDefault && <button className="link-btn small" onClick={() => attempt(() => saveAddress({ ...a, isDefault: true }), "Default address changed")}>Make default</button>}
            <button className="link-btn small" onClick={() => attempt(() => removeAddress(a.id), "Address removed")}>Remove</button>
          </div>
        </article>
      ))}
      <button className="book-add" onClick={() => setEditing({ ...EMPTY_ADDR, name: state.user.name, phone: state.user.phone || "" })}>
        <span><Icon name="plus" size={22} /></span>Add a new address
      </button>
    </div>
  );
}

function DetailsForm() {
  const { state, saveProfile, toast } = useStore();
  const [f, setF] = useState({ name: state.user.name, dob: state.user.dob || "" });
  const [err, setErr] = useState({});
  const [pw, setPw] = useState({ current: "", password: "" });
  const [pwErr, setPwErr] = useState({});
  const submit = async e => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = "Required";
    setErr(er);
    if (Object.keys(er).length) return;
    try { await saveProfile({ ...f, name: f.name.trim() }); toast("Profile updated"); } catch (x) { setErr(x.fields || {}); toast(x.message); }
  };
  const changePw = async e => {
    e.preventDefault();
    if (pw.password.length < 8) return setPwErr({ password: "Use at least 8 characters" });
    try { await api("POST", "/me/password", pw); setPw({ current: "", password: "" }); setPwErr({}); toast("Password changed"); }
    catch (x) { setPwErr(x.fields || { password: x.message }); }
  };
  return (
    <>
      <form className="acct-card acct-set" onSubmit={submit} noValidate>
        <div><h2>Personal details</h2><p>Your email is how we know you, so it stays the same.</p></div>
        <div className="acct-form">
          <div className="form-grid">
            <Field label="Full name" error={err.name}><input className="input" autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Email"><input className="input" value={state.user.email} disabled /></Field>
            <Field label="Birthday (optional)" error={err.dob}><input className="input" type="date" value={f.dob} onChange={e => setF({ ...f, dob: e.target.value })} /></Field>
          </div>
          <div className="acct-btns"><button className="btn btn--hot" type="submit">Save changes</button></div>
        </div>
      </form>
      <Phones />
      <form className="acct-card acct-set" onSubmit={changePw} noValidate>
        <div><h2>Password</h2><p>Use at least 8 characters.</p></div>
        <div className="acct-form">
          <div className="form-grid">
            <Field label="Current password" error={pwErr.current}><input className="input" type="password" autoComplete="current-password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="New password" error={pwErr.password}><input className="input" type="password" autoComplete="new-password" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} /></Field>
          </div>
          <div className="acct-btns"><button className="btn btn--ghost" type="submit">Change password</button></div>
        </div>
      </form>
    </>
  );
}

function Phones() {
  const { state, addPhone, setMainPhone, removePhone, toast } = useStore();
  const { phones, phone: main } = state.user;
  const [adding, setAdding] = useState(null); // the number being typed
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn, message) => {
    setBusy(true); setErr(null);
    try { await fn(); toast(message); setAdding(null); } catch (e) { adding === null ? toast(e.message) : setErr(e.message); }
    setBusy(false);
  };
  const add = e => { e.preventDefault(); if (!isPhone(adding)) return setErr("Enter a 10-digit mobile number"); run(() => addPhone(adding), "Number added"); };
  return (
    <section className="acct-card acct-set">
      <div><h2>Mobile numbers</h2><p>Add as many as you use. Each number can belong to one account only.</p></div>
      <div className="acct-form">
        {phones.length > 0 && <ul className="phones">{phones.map(p => (
          <li key={p}><Icon name="phone" size={18} /><b>{showPhone(p)}</b>{p === main ? <span className="status">Main</span> : <button type="button" className="link-btn small" disabled={busy} onClick={() => run(() => setMainPhone(p), "Main number changed")}>Make main</button>}
            <button type="button" className="link-btn small" disabled={busy} aria-label={"Remove " + showPhone(p)} onClick={() => run(() => removePhone(p), "Number removed")}>Remove</button></li>
        ))}</ul>}
        {adding === null ? <div className="acct-btns"><button type="button" className="btn btn--ghost" onClick={() => { setAdding(""); setErr(null); }}><Icon name="plus" size={18} /> Add a number</button></div> : (
          <form className="phone-add" onSubmit={add} noValidate>
            <Field label="New mobile number" error={err}><PhoneInput value={adding} autoFocus onChange={v => { setAdding(v); setErr(null); }} /></Field>
            <div className="acct-btns"><button className="btn btn--hot" disabled={busy}>Add number</button><button type="button" className="btn btn--ghost" onClick={() => setAdding(null)}>Cancel</button></div>
          </form>
        )}
      </div>
    </section>
  );
}

function Offers() {
  const { toast } = useStore();
  const copy = async code => {
    try { await navigator.clipboard.writeText(code); toast(`${code} copied`); }
    catch (e) { toast(`Enter ${code} at checkout`); }
  };
  return (
    <div className="offers">
      {PUBLIC_COUPONS.map(c => <div className="offer" key={c.code}><span>{c.label}</span><div><b>{c.code}</b><button className="link-btn small" onClick={() => copy(c.code)} aria-label={`Copy ${c.code}`}>Copy</button></div></div>)}
    </div>
  );
}

function AccountOverview({ wish }) {
  const { state } = useStore();
  const u = state.user, latest = state.orders[0];
  const home = state.addresses.find(a => a.isDefault) || state.addresses[0];
  const dob = u.dob && new Date(u.dob + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  return (
    <div className="acct-grid">
      {latest ? (
        <section className="acct-card is-wide latest">
          <div className="acct-card-head"><h2>Latest order</h2><Link to="/profile?tab=orders" className="link-arrow small">All orders</Link></div>
          <div className="order-top">
            <OrderPics order={latest} max={3} />
            <div className="order-about">
              <h3>{orderHeadline(latest)}</h3>
              <p>{orderNames(latest)}</p>
              <p className="muted small">#{latest.id}, placed {orderDate(latest)}</p>
            </div>
            <Link to={"/order/" + latest.id} className="btn btn--hot btn--sm">{latest.status === "pending" ? "Finish paying" : "View order"}</Link>
          </div>
          {!isClosed(latest) && <OrderPath order={latest} />}
        </section>
      ) : <div className="is-wide"><AccountEmpty icon="box" title="No orders yet" text="Your first order will appear here, with updates until it's delivered." to="/shop?tag=new" cta="See new arrivals" /></div>}

      <section className="acct-card">
        <div className="acct-card-head"><h2>Delivery address</h2><Link to="/profile?tab=addresses" className="link-arrow small">{home ? "Change" : "Add"}</Link></div>
        {home ? <p><b>{home.name}</b><br />{home.line1}{home.line2 && ", " + home.line2}<br />{home.city}, {home.state} {home.pin}<br />{home.phone}</p>
          : <p className="muted">Save an address and checkout will be quicker next time.</p>}
      </section>
      <section className="acct-card">
        <div className="acct-card-head"><h2>Your details</h2><Link to="/profile?tab=details" className="link-arrow small">Edit</Link></div>
        <dl className="acct-dl">
          <div><dt>Name</dt><dd>{u.name}</dd></div>
          <div><dt>Mobile</dt><dd>{u.phone ? <>{showPhone(u.phone)}{u.phones.length > 1 && <span className="muted"> and {u.phones.length - 1} more</span>}</> : <span className="muted">Not added</span>}</dd></div>
          <div><dt>Birthday</dt><dd>{dob || <span className="muted">Not added</span>}</dd></div>
        </dl>
      </section>

      <section className="acct-card is-wide">
        <div className="acct-card-head"><h2>Wishlist</h2>{wish.length > 0 && <Link to="/profile?tab=wishlist" className="link-arrow small">View all {wish.length}</Link>}</div>
        {wish.length ? <div className="saved">{wish.slice(0, 4).map(p => <Link key={p.id} to={`/product/${p.slug}`}><span className="frame"><ProductArt product={p} colorIndex={startColor(p)} /></span><b>{p.name}</b><span>{formatINR(p.price)}</span></Link>)}</div>
          : <p className="muted">Tap the heart on any piece to keep it here.</p>}
      </section>

      {PUBLIC_COUPONS.length > 0 && <section className="acct-card is-wide">
        <div className="acct-card-head"><h2>Offers for you</h2></div>
        <Offers />
      </section>}
    </div>
  );
}

function ProfilePage({ route }) {
  const { state, signOut, reloadAccount, toast } = useStore();
  const nav = useRef(null);
  const wish = state.wishlist.map(getProduct).filter(Boolean);
  const tabs = [
    { id: "overview", label: "Overview", icon: "home" },
    { id: "orders", label: "Orders", icon: "box", count: state.orders.length, title: "Orders", text: "Follow a delivery, buy a piece again or ask for a return." },
    { id: "wishlist", label: "Wishlist", icon: "heart", count: wish.length, title: "Wishlist", text: "Pieces you've saved for later." },
    { id: "addresses", label: "Addresses", icon: "pin", count: state.addresses.length, title: "Addresses", text: "Where we should deliver your orders." },
    { id: "details", label: "Details", icon: "user", title: "Details", text: "Your name, contact number and password." },
  ];
  const tab = tabs.find(t => t.id === route.query.tab) || tabs[0];
  // order status can change while the shopper is away
  useEffect(() => { if (state.user) reloadAccount().catch(() => {}); }, []);
  // a new tab starts at its top; on phones the tabs are a row that scrolls sideways
  useEffect(() => {
    if (!state.user) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    const on = nav.current && nav.current.querySelector(".is-on");
    if (on) nav.current.scrollTo({ left: on.offsetLeft - 20 });
  }, [tab.id, !state.user]);
  if (!state.user) return <main><AuthPanel next={route.query.next} /></main>;

  const u = state.user;
  const leave = () => signOut().then(() => toast("Signed out"), e => toast(e.message));

  return (
    <main className="acct pad">
      <aside className="acct-side">
        <div className="acct-who">
          <span className="acct-face" aria-hidden="true">{initialsOf(u.name)}</span>
          <div><b>{u.name}</b><span>{u.email}</span></div>
        </div>
        <nav className="acct-nav" aria-label="Account" ref={nav}>
          {tabs.map(t => (
            <Link key={t.id} to={t.id === "overview" ? "/profile" : `/profile?tab=${t.id}`} className={t === tab ? "is-on" : ""} aria-current={t === tab ? "page" : undefined}>
              <Icon name={t.icon} size={20} stroke={1.5} /><span>{t.label}</span>{t.count > 0 && <i>{t.count}</i>}
            </Link>
          ))}
        </nav>
        <div className="acct-exit">
          {u.isAdmin && <a href="/admin/"><Icon name="grid" size={20} stroke={1.5} /><span>Admin panel</span></a>}
          <button onClick={leave}><Icon name="logout" size={20} stroke={1.5} /><span>Sign out</span></button>
        </div>
      </aside>
      <div className="acct-main" key={tab.id}>
        <header className="acct-head">
          <h1>{tab.title || `Hello, ${u.name.trim().split(/\s+/)[0]}`}</h1>
          <p>{tab.text || `Shopping with us since ${new Date(u.joined).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`}</p>
        </header>
        {!u.verified && ["overview", "orders"].includes(tab.id) && <ConfirmEmail />}
        {tab.id === "overview" && <AccountOverview wish={wish} />}
        {tab.id === "orders" && <OrdersList />}
        {tab.id === "wishlist" && (wish.length ? <div className="grid grid--3">{wish.map(p => <WishItem key={p.id} p={p} />)}</div>
          : <AccountEmpty icon="heart" title="Nothing saved yet" text="Tap the heart on any piece and it will be kept here." to="/shop" cta="Browse the shop" />)}
        {tab.id === "addresses" && <AddressBook />}
        {tab.id === "details" && <DetailsForm />}
      </div>
    </main>
  );
}
