/* ------------------------------------------------------------------
   Coupons, categories, reviews, testimonials and settings
------------------------------------------------------------------- */

/* A dialog holding a small form; fields come from the caller */
function FormDialog({ title, initial, send, done, onClose, onDone, remove, children }) {
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState({});
  const [busy, run] = useAction();
  const put = (k, v) => setF(s => ({ ...s, [k]: v }));
  const finish = (fn, message) => run(async () => {
    let r;
    try { r = await fn(); } catch (e) { setErrors(e.fields || {}); throw e; }
    onDone(r);
  }, message);
  return (
    <Dialog title={title} onClose={onClose}>
      <form noValidate onSubmit={e => { e.preventDefault(); setErrors({}); finish(() => send(f), done); }}>
        <div className="form">{children(f, put, errors)}</div>
        <div className="btns">
          {remove && <button type="button" className="btn btn--bad" style={{ marginRight: "auto" }} disabled={busy} onClick={() => window.confirm("Delete this for good?") && finish(remove, "Deleted")}>Delete</button>}
          <button type="button" className="btn" onClick={onClose}>Close</button>
          <button className="btn btn--main" disabled={busy}>Save</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------------- Coupons ---------------- */

const offer = c => (c.type === "pct" ? c.value + "% off" : inr(c.value) + " off") + (c.min ? ` above ${inr(c.min)}` : "");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function CouponsPage() {
  const { data, error, load } = useLoad("/coupons");
  const [edit, setEdit] = useState(null);
  if (!data) return <Loading error={error} />;
  const blank = { code: "", type: "pct", value: 10, min: 0, label: "", firstOrder: false, isPublic: false, active: true, maxUses: "", endsAt: "" };
  return (
    <>
      <Head title="Coupons" text="Codes shoppers enter in their bag."><button className="btn btn--main" onClick={() => setEdit(blank)}><Icon name="plus" size={18} />Add coupon</button></Head>
      {!data.length ? <Empty icon="coupons" title="No coupons yet" text="Give new shoppers a first-order offer, or reward people who come back." /> : (
        <div className="table-wrap"><table className="flow">
          <thead><tr><th>Code</th><th>Offer</th><th>Who sees it</th><th className="num">Used</th><th>Last day</th><th>Status</th><th></th></tr></thead>
          <tbody>{data.map(c => (
            <tr key={c.code}>
              <td><b>{c.code}</b></td><td className="full">{offer(c)}{c.firstOrder && ", first order"}<div className="muted small">{c.label}</div></td>
              <td>{c.isPublic ? "Shown in the store" : "Only people with the code"}</td>
              <td className="num" data-l="Used">{c.used}{c.maxUses ? ` of ${c.maxUses}` : ""}</td><td data-l="Ends">{c.endsAt ? day(c.endsAt) : "None"}</td>
              <td>{!c.active ? <span className="pill">Off</span> : c.endsAt && c.endsAt < today() ? <span className="pill pill--bad">Ended</span> : <span className="pill pill--good">On</span>}</td>
              <td className="num push"><button className="btn btn--sm" onClick={() => setEdit({ ...c, maxUses: c.maxUses || "", old: c.code })}>Edit</button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {edit && (
        <FormDialog title={edit.old ? "Edit " + edit.old : "New coupon"} initial={edit} done="Coupon saved" onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }}
          send={({ old, used, ...f }) => api(old ? "PUT" : "POST", "/coupons" + (old ? "/" + old : ""), { ...f, maxUses: f.maxUses || null })} remove={edit.old && (() => api("DELETE", "/coupons/" + edit.old))}>
          {(f, put, e) => <>
            <Field label="Code" error={e.code}><input className="input" value={f.code} onChange={x => put("code", x.target.value.toUpperCase())} /></Field>
            <Field label="Last day" hint="Blank if it doesn't end" error={e.endsAt}><input className="input" type="date" value={f.endsAt} onChange={x => put("endsAt", x.target.value)} /></Field>
            <Field label="Type"><select className="input" value={f.type} onChange={x => put("type", x.target.value)}><option value="pct">Percentage off</option><option value="flat">Rupees off</option></select></Field>
            <Field label={f.type === "pct" ? "Percent" : "Rupees"} error={e.value}><input className="input" type="number" min="1" value={f.value} onChange={x => put("value", x.target.value)} /></Field>
            <Field label="Smallest order" hint="In rupees. 0 for any order" error={e.min}><input className="input" type="number" min="0" value={f.min} onChange={x => put("min", x.target.value)} /></Field>
            <Field label="Total uses allowed" hint="Blank for no limit" error={e.maxUses}><input className="input" type="number" min="1" value={f.maxUses} onChange={x => put("maxUses", x.target.value)} /></Field>
            <Field label="What shoppers read" error={e.label} wide><input className="input" placeholder="10% off your order" value={f.label} onChange={x => put("label", x.target.value)} /></Field>
            <div className="wide ticks"><Tick checked={f.active} onChange={v => put("active", v)}>Switched on</Tick><Tick checked={f.isPublic} onChange={v => put("isPublic", v)}>Show to every visitor</Tick><Tick checked={f.firstOrder} onChange={v => put("firstOrder", v)}>First order only</Tick></div>
          </>}
        </FormDialog>
      )}
    </>
  );
}

/* ---------------- Categories and occasions ---------------- */

function CollectionsPage() {
  const { opt, reload } = useAdmin();
  const { data: products } = useLoad("/products");
  const [edit, setEdit] = useState(null); // { kind, row }
  const count = (k, id) => products ? products.filter(p => p[k] === id).length : "";
  const nameOf = id => { const p = products && products.find(x => x.id === id); return p ? p.name : ""; };
  const close = () => setEdit(null);
  const position = (f, put) => <Field label="Position" hint="Lower comes first"><input className="input" type="number" min="0" value={f.position} onChange={x => put("position", x.target.value)} /></Field>;
  const navField = (f, put) => <Field label="Name in the top menu" hint="Blank to leave it out"><input className="input" maxLength="24" value={f.navLabel} onChange={x => put("navLabel", x.target.value)} /></Field>;
  return (
    <>
      <Head title="Categories" text="How the shop is arranged: by kind of clothing, and by occasion." />
      <div className="stack">
        <div className="panel">
          <div className="panel-head"><h2>Categories</h2><button className="btn btn--sm" onClick={() => setEdit({ kind: "categories", row: { name: "", singular: "", note: "", navLabel: "", drawing: "dress", position: opt.categories.length } })}>Add category</button></div>
          <div className="table-wrap"><table className="flow"><thead><tr><th>Name</th><th>Note</th><th>Top menu</th><th className="num">Products</th><th></th></tr></thead>
            <tbody>{opt.categories.map((c, i) => <tr key={c.id}><td><b>{c.name}</b></td><td className="full">{c.note}</td><td data-l="Menu:">{c.nav_label || <span className="muted">Not shown</span>}</td><td className="num" data-l="Products:">{count("category", c.id)}</td><td className="num push"><button className="btn btn--sm" onClick={() => setEdit({ kind: "categories", id: c.id, row: { name: c.name, singular: c.singular, note: c.note, navLabel: c.nav_label, drawing: c.drawing, position: i } })}>Edit</button></td></tr>)}</tbody></table></div>
        </div>
        <div className="panel">
          <div className="panel-head"><h2>Occasions</h2><button className="btn btn--sm" onClick={() => setEdit({ kind: "occasions", row: { name: "", line: "", navLabel: "", lookOne: "", lookTwo: "", position: opt.occasions.length } })}>Add occasion</button></div>
          <div className="table-wrap"><table className="flow"><thead><tr><th>Name</th><th>Line</th><th>Home page pictures</th><th className="num">Products</th><th></th></tr></thead>
            <tbody>{opt.occasions.map((c, i) => <tr key={c.id}><td><b>{c.name}</b></td><td className="full">{c.line}</td><td className="small skip">{[nameOf(c.look_one), nameOf(c.look_two)].filter(Boolean).join(", ") || <span className="muted">Chosen for you</span>}</td><td className="num" data-l="Products:">{count("edit", c.id)}</td><td className="num push"><button className="btn btn--sm" onClick={() => setEdit({ kind: "occasions", id: c.id, row: { name: c.name, line: c.line, navLabel: c.nav_label, lookOne: c.look_one || "", lookTwo: c.look_two || "", position: i } })}>Edit</button></td></tr>)}</tbody></table></div>
        </div>
      </div>
      {edit && (
        <FormDialog title={(edit.id ? "Edit " : "New ") + (edit.kind === "categories" ? "category" : "occasion")} initial={edit.row} done="Saved" onClose={close} onDone={() => { close(); reload(); }}
          send={f => api(edit.id ? "PUT" : "POST", `/${edit.kind}${edit.id ? "/" + edit.id : ""}`, f)} remove={edit.id && (() => api("DELETE", `/${edit.kind}/${edit.id}`))}>
          {(f, put, e) => edit.kind === "categories" ? <>
            <Field label="Name" error={e.name}><input className="input" placeholder="Maxi dresses" value={f.name} onChange={x => put("name", x.target.value)} /></Field>
            <Field label="One of them is a" error={e.singular}><input className="input" placeholder="maxi dress" value={f.singular} onChange={x => put("singular", x.target.value)} /></Field>
            <Field label="Note" hint="Shown under the title in the shop" wide><input className="input" value={f.note} onChange={x => put("note", x.target.value)} /></Field>
            {navField(f, put)}{position(f, put)}
            <Field label="Drawing until there are photos" wide><select className="input" value={f.drawing} onChange={x => put("drawing", x.target.value)}>{opt.drawings.map(d => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}</select></Field>
          </> : <>
            <Field label="Name" error={e.name} wide><input className="input" value={f.name} onChange={x => put("name", x.target.value)} /></Field>
            <Field label="Line" hint="Shown on the home page and in the shop" wide><input className="input" value={f.line} onChange={x => put("line", x.target.value)} /></Field>
            {["lookOne", "lookTwo"].map((k, i) => <Field key={k} label={`Home page picture ${i + 1}`}><select className="input" value={f[k]} onChange={x => put(k, x.target.value)}><option value="">Choose for me</option>{(products || []).filter(p => p.status === "active").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>)}
            {navField(f, put)}{position(f, put)}
          </>}
        </FormDialog>
      )}
    </>
  );
}

/* ---------------- Reviews ---------------- */

const Stars = ({ n }) => <span className="stars" role="img" aria-label={`${n} out of 5`}>{[1, 2, 3, 4, 5].map(i => <svg key={i} className={i > n ? "is-off" : ""} width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={ICONS.reviews} /></svg>)}</span>;

const REVIEW = { pending: ["To check", "sun"], published: ["Published", "good"], hidden: ["Hidden", ""] };

function ReviewsPage() {
  const [tab, setTab] = useState("");
  const { refreshCounts } = useAdmin();
  const { data, error, load } = useLoad("/reviews");
  const [busy, run] = useAction();
  if (!data) return <Loading error={error} />;
  const count = status => data.filter(r => r.status === status).length;
  const list = data.filter(r => !tab || r.status === tab);
  const set = (id, status) => run(async () => { await api("PUT", "/reviews/" + id, { status }); await load(); refreshCounts(); }, status === "published" ? "Published" : "Hidden");
  return (
    <>
      <Head title="Reviews" text="Only customers whose order was delivered can write one. Nothing shows in the store until you publish it." />
      <Tabs label="Show" at={tab} onPick={setTab} tabs={[["", "All"], ["pending", "To check", count("pending")], ["published", "Published", count("published")], ["hidden", "Hidden", count("hidden")]]} />
      {!list.length ? <Empty icon="reviews" title={tab ? "None here" : "No reviews yet"} text={tab ? "" : "Shoppers can write one from their account once an order is delivered."} /> : <div className="quotes">{list.map(r => (
        <article className={"quote" + (r.status === "hidden" ? " is-off" : "")} key={r.id}>
          <div className="quote-top"><Stars n={r.rating} /><Pill of={REVIEW} value={r.status} /></div>
          <blockquote>{r.title && <b>{r.title}</b>}{r.body}</blockquote>
          <div className="quote-foot">
            <p><b>{r.name}</b><span className="muted small"><a href={"#/products/" + r.productId}>{r.product}</a>, {day(r.date)}</span></p>
            {r.status !== "hidden" && <button className="btn btn--sm" disabled={busy} onClick={() => set(r.id, "hidden")}>Hide</button>}
            {r.status !== "published" && <button className="btn btn--sm btn--main" disabled={busy} onClick={() => set(r.id, "published")}>Publish</button>}
          </div>
        </article>
      ))}</div>}
    </>
  );
}

/* ---------------- Testimonials ---------------- */

function TestimonialsPage() {
  const { data, error, load } = useLoad("/testimonials");
  const { data: products } = useLoad("/products");
  const [edit, setEdit] = useState(null);
  if (!data) return <Loading error={error} />;
  const nameOf = id => ((products || []).find(p => p.id === id) || {}).name;
  return (
    <>
      <Head title="Testimonials" text="These show at the foot of the home page, followed by the good reviews you publish. Use your customers' own words, and ask them first."><button className="btn btn--main" onClick={() => setEdit({ name: "", place: "", quote: "", productId: "", active: true, position: data.length })}><Icon name="plus" size={18} />Add testimonial</button></Head>
      {!data.length ? <Empty icon="testimonials" title="None yet" text="Add what customers have told you on WhatsApp, Instagram or in the shop." /> : (
        <div className="quotes">{data.map(t => (
          <div className={"quote" + (t.active ? "" : " is-off")} key={t.id}>
            <blockquote>{t.quote}</blockquote>
            <div className="quote-foot"><p><b>{t.name}</b><span className="muted small">{[t.place, nameOf(t.productId)].filter(Boolean).join(", ")}</span></p>{!t.active && <span className="pill">Hidden</span>}<button className="btn btn--sm" onClick={() => setEdit({ ...t, productId: t.productId || "" })}>Edit</button></div>
          </div>
        ))}</div>
      )}
      {edit && (
        <FormDialog title={edit.id ? "Edit testimonial" : "New testimonial"} initial={edit} done="Testimonial saved" onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }}
          send={({ id, ...f }) => api(id ? "PUT" : "POST", "/testimonials" + (id ? "/" + id : ""), f)} remove={edit.id && (() => api("DELETE", "/testimonials/" + edit.id))}>
          {(f, put, e) => <>
            <Field label="What they said" error={e.quote} hint={`${f.quote.length} of 400 characters`} wide><textarea className="input" rows="4" maxLength="400" value={f.quote} onChange={x => put("quote", x.target.value)} /></Field>
            <Field label="Name" error={e.name}><input className="input" maxLength="60" value={f.name} onChange={x => put("name", x.target.value)} /></Field>
            <Field label="City" error={e.place}><input className="input" maxLength="60" value={f.place} onChange={x => put("place", x.target.value)} /></Field>
            <Field label="Product" hint="Its picture shows beside the name"><select className="input" value={f.productId} onChange={x => put("productId", x.target.value)}><option value="">None</option>{(products || []).filter(p => p.status === "active").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Position" hint="Lower comes first"><input className="input" type="number" min="0" value={f.position} onChange={x => put("position", x.target.value)} /></Field>
            <div className="wide"><Tick checked={f.active} onChange={v => put("active", v)}>Show on the home page</Tick></div>
          </>}
        </FormDialog>
      )}
    </>
  );
}

/* ---------------- Settings ---------------- */

/* The addresses Razorpay asks for, and what it would find missing */
function PolicyLinks({ missing }) {
  return (
    <div className="policy-links">
      {missing.length > 0 && <p className="note">Still needed: {missing.join(", ")}.</p>}
      <p>Pages to give Razorpay:</p>
      <ul>{[["contact", "Contact us"], ["privacy-policy", "Privacy policy"], ["terms", "Terms and conditions"], ["refund-policy", "Cancellation and refunds"], ["shipping-policy", "Shipping"], ["about", "Our story"]].map(([slug, name]) => <li key={slug}><a className="link" href={"/" + slug} target="_blank">{name}</a></li>)}</ul>
    </div>
  );
}

function SettingsPage() {
  const { opt, reload, toast } = useAdmin();
  const [f, setF] = useState(opt.settings);
  const [errors, setErrors] = useState({});
  const [pw, setPw] = useState({ current: "", password: "" });
  const [busy, run] = useAction();
  const dirty = JSON.stringify(f) !== JSON.stringify(opt.settings);
  useEffect(() => { leave.dirty = dirty; return () => { leave.dirty = false; }; }, [dirty]);
  const put = (k, v) => setF(s => ({ ...s, [k]: v }));
  const text = (k, label, props = {}) => <Field label={label} hint={props.hint} error={errors[k]} wide={props.wide}>{props.rows ? <textarea className="input" rows={props.rows} value={f[k]} onChange={e => put(k, e.target.value)} /> : <input className="input" type={props.type || "text"} min={props.type === "number" ? 0 : undefined} value={f[k]} onChange={e => put(k, e.target.value)} />}</Field>;
  const save = e => {
    e.preventDefault(); setErrors({});
    run(async () => {
      try { const s = await api("PUT", "/settings", f); setF(s); await reload(); } catch (er) { setErrors(er.fields || {}); throw er; }
    }, "Settings saved");
  };
  const changePassword = e => {
    e.preventDefault();
    run(async () => { await api("POST", "/api/me/password", pw); setPw({ current: "", password: "" }); toast("Password changed"); });
  };
  return (
    <>
      <Head title="Settings" />
      <form onSubmit={save} noValidate>
        <div className="stack">
          <section className="panel set"><div><h2>Delivery and payment</h2><p>Charged at checkout and shown across the store.</p></div><div className="form">
            {text("freeShippingAt", "Free delivery from", { type: "number", hint: "In rupees" })}{text("shippingFee", "Delivery fee below that", { type: "number" })}
            {text("expressFee", "Express delivery fee", { type: "number" })}{text("codFee", "Cash on delivery fee", { type: "number" })}
            {text("returnDays", "Days allowed for returns", { type: "number" })}{text("lowStockAt", "Warn when stock reaches", { type: "number" })}
            <Tick checked={f.codEnabled} onChange={v => put("codEnabled", v)}>Accept cash on delivery</Tick>
            <Tick checked={f.autoRefund !== false} onChange={v => put("autoRefund", v)}>Refund cancelled orders through Razorpay automatically</Tick>
          </div></section>
          <section className="panel set"><div><h2>Combo offer</h2><p>For any 3 pieces you tick as "Combo offer" on their product page, or many at once from the <a className="link" href="#/products">product list</a>. It comes off in the bag by itself, once for every 3 pieces. A coupon doesn't count on pieces already in a set.</p></div><div className="form">
            <div className="wide"><Tick checked={f.comboOn} onChange={v => put("comboOn", v)}>Switched on</Tick></div>
            <Field label="What they get"><select className="input" value={f.comboKind} onChange={e => put("comboKind", e.target.value)}><option value="price">Any 3 for a fixed price</option><option value="pct">A percentage off any 3</option><option value="flat">Rupees off any 3</option></select></Field>
            {text("comboValue", { price: "Price for 3, in rupees", pct: "Percent off", flat: "Rupees off every 3" }[f.comboKind], { type: "number", hint: f.comboKind === "price" ? "Three pieces that already cost less keep their own prices" : "" })}
          </div></section>
          <section className="panel set"><div><h2>Business and contact</h2><p>Shown in the footer, on the contact page and in your policies. Razorpay compares these with your account, so use the same name and address.</p><PolicyLinks missing={[["businessName", "business name"], ["phone", "phone number"], ["address", "full address with a pincode"]].filter(([k]) => k === "address" ? !/\d{6}/.test(opt.settings.address.replace(/\s/g, "")) : !opt.settings[k]).map(([, name]) => name)} /></div><div className="form">
            {text("businessName", "Business name", { hint: "As registered, or the owner's full name" })}{text("gstin", "GSTIN", { hint: "Blank if you don't have one" })}
            {text("supportEmail", "Email shown to customers", { type: "email", hint: "Use one you read every day" })}{text("phone", "Phone number", { hint: "Like +91 98765 43210" })}
            {text("whatsapp", "WhatsApp number", { hint: "With country code, digits only: 919876543210. Blank to hide it." })}{text("instagram", "Instagram name", { hint: "Without the @. Blank to hide it." })}
            {text("address", "Business address", { wide: true, rows: 3, hint: "Door number, street, town, state and pincode" })}
            {text("supportHours", "When you reply")}{text("grievanceOfficer", "Who handles complaints", { hint: "Indian e-commerce rules ask for a named person" })}
          </div></section>
          <section className="panel set"><div><h2>Home page</h2><p>The words at the top. The featured occasion is the picture shown first.</p></div><div className="form">
            {text("announcement", "Strip at the top", { wide: true, hint: "Blank to hide it. If you change a delivery fee or a coupon, update this too." })}
            {text("heroTitle", "Main heading", { wide: true })}{text("heroText", "Text under it", { wide: true, rows: 2 })}
            <Field label="Featured occasion"><select className="input" value={f.featureOccasion} onChange={e => put("featureOccasion", e.target.value)}><option value="">None</option>{opt.occasions.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
            {text("featureTitle", "Feature heading")}{text("featureText", "Feature text", { wide: true, rows: 3 })}
          </div></section>
        </div>
        {dirty && <div className="savebar"><span>You have unsaved changes</span><button type="button" className="btn" onClick={() => { setF(opt.settings); setErrors({}); }}>Discard</button><button className="btn btn--main" disabled={busy}>Save settings</button></div>}
      </form>
      <form className="panel set" style={{ marginTop: 20 }} onSubmit={changePassword}>
        <div><h2>Your password</h2><p>For {opt.me.email}</p></div>
        <div><div className="form">
          <Field label="Current password"><input className="input" type="password" autoComplete="current-password" required value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New password" hint="At least 8 characters"><input className="input" type="password" autoComplete="new-password" minLength="8" required value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} /></Field>
        </div>
        <div className="btns" style={{ marginTop: 18 }}><button className="btn" disabled={busy}>Change password</button></div></div>
      </form>
    </>
  );
}
