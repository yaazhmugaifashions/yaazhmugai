/* ------------------------------------------------------------------
   Admin shell: access, menu, search, pages
------------------------------------------------------------------- */

/* Everyone signs in on the store's own page, which sends admins back here */
const toSignIn = () => { leave.dirty = false; window.location.replace("/#/profile?next=" + encodeURIComponent("/admin/" + window.location.hash)); };

function NoAccess() {
  const [err, setErr] = useState("");
  return (
    <div className="noaccess"><div>
      <LogoMark />
      <h1>This account can't open the admin panel</h1>
      <p>Sign in with the shop's admin account to continue.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="btns"><button className="btn btn--main" onClick={() => api("POST", "/api/auth/logout").then(toSignIn, e => setErr(e.message))}>Use another account</button><a className="btn" href="/">Go to the store</a></div>
    </div></div>
  );
}

/* [address, label, what its badge counts] */
const MENU = [
  ["Selling", [["", "Today"], ["orders", "Orders", c => (c.confirmed || 0) + (c.part_shipped || 0) + c.asked], ["payments", "Payments", c => c.refunds + (c.odd || 0)], ["customers", "Customers"]]],
  ["Catalogue", [["products", "Products"], ["stock", "Stock"], ["collections", "Categories"]]],
  ["Marketing", [["coupons", "Coupons"], ["reviews", "Reviews", c => c.reviews], ["testimonials", "Testimonials"]]],
];

function Page({ route }) {
  const [first = "", second] = route.parts;
  switch (first) {
    case "": return <Dashboard route={route} />;
    case "orders": return second ? <OrderPage key={second} number={second} /> : <OrdersPage route={route} />;
    case "payments": return <PaymentsPage route={route} />;
    case "activity": return <ActivityPage route={route} />;
    case "customers": return second ? <CustomerPage key={second} email={decodeURIComponent(second)} /> : <CustomersPage route={route} />;
    case "products": return second === "bulk" ? <ImportPage /> : second ? <ProductPage id={second} at={route.query.at} from={route.query.from} /> : <ProductsPage route={route} />;
    case "stock": return <ProductsPage route={route} stock />;
    case "collections": return <CollectionsPage />;
    case "coupons": return <CouponsPage />;
    case "reviews": return <ReviewsPage />;
    case "testimonials": return <TestimonialsPage />;
    case "settings": return <SettingsPage />;
    default: return <Empty icon="search" title="That page doesn't exist"><a className="btn" href="#/">Go to Today</a></Empty>;
  }
}

/* Orders, products and customers in one search */
function Finder({ onClose }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const [at, setAt] = useState(0);
  const list = useRef(null);
  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) { setFound(null); return; }
    let on = true;
    const t = setTimeout(() => api("GET", "/search?" + new URLSearchParams({ q: term })).then(d => { if (on) { setFound(d); setAt(0); } }, () => on && setFound({ orders: [], products: [], customers: [] })), 220);
    return () => { on = false; clearTimeout(t); };
  }, [term]);
  const groups = found ? [
    ["Orders", found.orders.map(o => ["#/orders/" + o.number, o.number, `${o.name}, ${inr(o.total)}`, "orders"])],
    ["Customers", found.customers.map(c => ["#/customers/" + encodeURIComponent(c.email), c.name || c.email, c.name ? c.email : "", "customers"])],
    ["Products", found.products.map(p => ["#/products/" + p.id, p.name, inr(p.price), "products"])],
  ].filter(g => g[1].length) : [["Go to", [["#/orders?status=confirmed", "New orders", "", "orders"], ["#/products/new", "Add a product", "", "plus"], ["#/products/bulk", "Add many products", "", "photo"], ["#/stock?show=low", "Products running low", "", "stock"], ["#/payments", "Payments and refunds", "", "payments"], ["#/settings", "Settings", "", "settings"]]]];
  const flat = groups.flatMap(g => g[1]);
  useEffect(() => { const el = list.current.querySelector(".is-at"); if (el) el.scrollIntoView({ block: "nearest" }); }, [at, found]);
  const key = e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (flat.length) setAt((at + (e.key === "ArrowDown" ? 1 : flat.length - 1)) % flat.length); }
    if (e.key === "Enter" && flat[at]) { e.preventDefault(); onClose(); window.location.hash = flat[at][0]; }
  };
  let n = -1;
  return (
    <Dialog title="Search" onClose={onClose} finder>
      <div className="search"><Icon name="search" /><input className="input" type="search" autoComplete="off" placeholder="Order, customer, mobile or product" aria-label="Search everything" value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} /></div>
      <div className="finder-list" ref={list}>
        {groups.map(([title, rows]) => <div key={title}><h3>{title}</h3>{rows.map(([to, name, note, icon]) => { const i = ++n; return <a key={to} href={to} className={i === at ? "is-at" : ""} onMouseMove={() => i !== at && setAt(i)} onClick={onClose}><Icon name={icon} /><b>{name}</b><span className="muted small">{note}</span></a>; })}</div>)}
        {found && !flat.length && <p>Nothing matches "{term}".</p>}
      </div>
    </Dialog>
  );
}

function App() {
  const route = useRoute();
  const [who, setWho] = useState("loading"); // loading | wrong | in | error
  const [opt, setOpt] = useState(null);
  const [counts, setCounts] = useState({});
  const [toasts, setToasts] = useState([]);
  const [finding, setFinding] = useState(false);

  const toast = useCallback((text, bad) => {
    const id = Math.random();
    setToasts(t => [...t, { id, text, bad }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), bad ? 7000 : 3500);
  }, []);
  const refreshCounts = useCallback(() => api("GET", "/counts").then(setCounts).catch(() => {}), []);
  const reload = useCallback(async () => setOpt(await api("GET", "/options")), []);
  const enter = useCallback(async () => {
    try {
      const { user } = await api("GET", "/api/me");
      if (!user) return toSignIn();
      if (!user.isAdmin) return setWho("wrong");
      await reload();
      setWho("in");
    } catch (e) { setWho("error"); }
  }, []);

  useEffect(() => {
    enter();
    window.addEventListener("signed-out", toSignIn);
    return () => window.removeEventListener("signed-out", toSignIn);
  }, []);
  useEffect(() => {
    if (who !== "in") return;
    const t = setInterval(() => document.visibilityState === "visible" && refreshCounts(), 60000);
    const on = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (!document.querySelector(".scrim")) setFinding(true); } };
    window.addEventListener("keydown", on);
    return () => { clearInterval(t); window.removeEventListener("keydown", on); };
  }, [who]);
  const at = route.parts[0] || "";
  useEffect(() => { if (who === "in") refreshCounts(); }, [who, at]);

  // the tab's name, and on phones the menu is a row that scrolls sideways
  useEffect(() => {
    const on = document.querySelector(".side nav .is-on");
    if (on) on.parentElement.scrollTo({ left: on.offsetLeft - 40 });
    const item = [...MENU.flatMap(m => m[1]), ["settings", "Settings"], ["activity", "Activity"]].find(m => m[0] === at);
    document.title = (item ? item[1] : "Admin") + " | YaazhMugai admin";
  }, [who, at]);

  if (who === "loading") return <p className="loading">Opening the admin panel…</p>;
  if (who === "error") return <p className="loading">Can't reach the server. <button className="link" onClick={enter}>Try again</button></p>;
  if (who !== "in") return <NoAccess />;

  const item = ([id, label, count]) => {
    const n = count ? count(counts) : 0;
    return <a key={id} href={"#/" + id} className={at === id ? "is-on" : ""} aria-current={at === id ? "page" : undefined}><Icon name={id || "today"} /><span>{label}</span>{n > 0 && <i aria-label={`${n} waiting`}>{n}</i>}</a>;
  };
  const signOut = () => {
    if (leave.dirty && !window.confirm("Leave without saving your changes?")) return;
    leave.dirty = false;
    api("POST", "/api/auth/logout").then(() => window.location.replace("/#/profile")).catch(e => toast(e.message, true));
  };
  return (
    <Admin.Provider value={{ opt, reload, toast, refreshCounts, counts }}>
      <div className="shell">
        <aside className="side">
          <a className="side-logo" href="#/" aria-label="YaazhMugai admin, today"><LogoMark />YaazhMugai</a>
          <button className="find" onClick={() => setFinding(true)} aria-label="Search"><Icon name="search" size={19} /><span>Search</span><kbd>Ctrl K</kbd></button>
          <nav aria-label="Admin">
            {MENU.map(([title, items]) => <React.Fragment key={title}><h2>{title}</h2>{items.map(item)}</React.Fragment>)}
            <h2>Store</h2>{item(["settings", "Settings"])}{item(["activity", "Activity"])}
          </nav>
          <div className="side-foot">
            <a href="/" target="_blank" rel="noreferrer" title="Open the store"><Icon name="store" /><span>Open the store</span></a>
            <button onClick={signOut} title="Sign out"><Icon name="out" /><span>Sign out</span></button>
          </div>
        </aside>
        <main className="main" key={route.parts.join("/")}><Page route={route} /></main>
      </div>
      {finding && <Finder onClose={() => setFinding(false)} />}
      <div className="toasts" aria-live="polite">{toasts.map(t => <div key={t.id} className={"toast" + (t.bad ? " is-bad" : "")}>{t.text}</div>)}</div>
    </Admin.Provider>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
