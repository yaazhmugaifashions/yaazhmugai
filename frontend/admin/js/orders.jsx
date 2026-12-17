/* ------------------------------------------------------------------
   Today, orders and customers
------------------------------------------------------------------- */

const SPANS = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]];

function Dashboard({ route }) {
  const { opt, counts } = useAdmin();
  const days = SPANS.some(s => s[0] === route.query.days) ? route.query.days : "30";
  const { data: d, error } = useLoad("/dashboard?days=" + days);
  if (!d) return <Loading error={error} />;
  const { setup } = opt;
  const todo = [
    !setup.database && "Orders and products are in a local test database. Add your Supabase database address to backend/.env.",
    !setup.photos && "Photos are saved in a local folder. Add your Supabase storage keys.",
    setup.payment === "test" && "Online payment is simulated. Add your Razorpay keys to take real payments.",
    setup.payment === "off" && "Online payment is off until Razorpay keys are added.",
    setup.payment === "razorpay" && !setup.webhook && "Set up messages from Razorpay, so payments and refunds show at once. The Payments page has the steps.",
    !setup.email && "Emails and confirmation codes are only printed in the server window. Add your SMTP details to send them.",
  ].filter(Boolean);
  const jobs = [
    [counts.confirmed, "to pack", "/orders?status=confirmed"],
    [counts.packed, "to ship", "/orders?status=packed"],
    [counts.part_shipped, "with pieces left to ship", "/orders?status=part_shipped"],
    counts.asked ? [counts.asked, counts.asked === 1 ? "return request to answer" : "return requests to answer", "/orders?status=returns"] : [counts.returns, counts.returns === 1 ? "return to receive" : "returns to receive", "/orders?status=returns"],
    [counts.refunds, counts.refunds === 1 ? "refund due" : "refunds due", "/payments"],
    [counts.odd, counts.odd === 1 ? "payment to look at" : "payments to look at", "/payments"],
    [counts.reviews, counts.reviews === 1 ? "review to check" : "reviews to check", "/reviews"],
  ].filter(j => j[0]);
  const stages = [["confirmed", "New", "orders"], ["packed", "Packed", "stock"], ["shipped", "Shipped", "truck"], ["delivered", "Delivered", "check"]];
  return (
    <>
      <Head title="Today" text={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}>
        <a className="btn btn--main" href="#/products/new"><Icon name="plus" size={18} />Add product</a>
      </Head>

      <div className="today">
        <SalesPanel d={d} days={days} />
        <div className="today-card">
          <h2>Sales today</h2>
          <b>{inr(d.today.sales)}</b>
          <p>{d.today.orders ? `From ${d.today.orders} order${d.today.orders > 1 ? "s" : ""}` : "No orders yet today"}</p>
          {jobs.length ? <div className="jobs">{jobs.map(([n, label, to]) => <a key={label} href={"#" + to}><b>{n}</b>{label}<Icon name="arrow" size={18} /></a>)}</div> : <p className="jobs-none">Nothing is waiting for you.</p>}
        </div>
      </div>

      <nav className="stages" aria-label="Orders by stage">
        {stages.map(([id, label, icon]) => <a key={id} href={"#/orders?status=" + id} className={id !== "delivered" && counts[id] ? "is-busy" : ""}><Icon name={icon} size={24} /><span>{label}</span><b>{counts[id] || 0}</b></a>)}
      </nav>

      <div className="cols">
        <div className="panel">
          <div className="panel-head"><h2>Latest orders</h2><a className="link" href="#/orders">All orders</a></div>
          {d.recent.length ? <OrderTable list={d.recent} short /> : <Empty icon="orders" title="No orders yet" text="They'll show here as soon as someone buys." />}
        </div>
        <div className="stack">
          <div className="panel">
            <h2>Best sellers</h2>
            {d.best.length ? <BestSellers list={d.best} /> : <p className="muted">Nothing sold in the last {days} days.</p>}
          </div>
          <div className="panel">
            <div className="panel-head"><h2>Running low</h2>{d.low.length > 0 && <a className="link" href="#/stock?show=low">See all</a>}</div>
            {d.low.length ? <ul className="rows">{d.low.map(p => <li key={p.id}><a href={`#/products/${p.id}?at=stock`}>{p.name}</a><span className="muted small">{[p.out && `${p.out} sold out`, p.low && `${p.low} low`].filter(Boolean).join(", ")}</span></li>)}</ul>
              : <p className="muted">Every option has more than {opt.settings.lowStockAt} in stock.</p>}
          </div>
        </div>
      </div>
      {todo.length > 0 && <div className="notice golive"><Icon name="alert" size={22} /><div><h3>Before you open the store</h3><ul>{todo.map(t => <li key={t}>{t}</li>)}</ul></div></div>}
    </>
  );
}

function BestSellers({ list }) {
  const all = useCatalogue();
  return <ul className="rows">{list.map(b => <li key={b.id}><Thumb p={all.find(p => p.id === b.id)} /><a href={"#/products/" + b.id}>{b.name}</a><span><b>{b.pieces}</b> sold<br /><span className="muted small">{inr(b.sales)}</span></span></li>)}</ul>;
}

/* How this period compares with the one before it */
function Change({ now, before, days }) {
  if (!before) return <small>{now ? `None in the ${days} days before` : " "}</small>;
  const by = Math.round((now - before) / before * 100);
  if (!by) return <small>Same as the {days} days before</small>;
  return <small className={by > 0 ? "up" : "down"}>{by > 0 ? "Up" : "Down"} {Math.abs(by)}%</small>;
}

/* Sales or orders for each day. One series, so no legend; the figures are also in a table. */
function SalesPanel({ d, days }) {
  const [by, setBy] = useState("sales");
  const [table, setTable] = useState(false);
  const daily = d.daily;
  const count = n => `${n} order${n === 1 ? "" : "s"}`;
  const top = Math.max(...daily.map(x => x[by]));
  // a round step that gives at most four lines
  const step = [1, 2, 5].flatMap(m => Array.from({ length: 8 }, (_, e) => m * 10 ** e)).sort((a, b) => a - b).find(v => top / v <= 4) || 1;
  const max = Math.max(step, Math.ceil(top / step) * step);
  const lines = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const short = n => by === "orders" ? n : n >= 100000 ? `₹${+(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}k` : "₹" + n;
  const date = (x, long) => new Date(x + "T00:00").toLocaleDateString("en-IN", long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
  // label about six days, always including today
  const gap = Math.ceil(daily.length / (window.innerWidth < 720 ? 4 : 7));
  const tile = (id, label, value) => <button key={id} aria-pressed={by === id} className={by === id ? "is-on" : ""} onClick={() => setBy(id)}><span>{label}</span><b>{value}</b><Change now={d.now[id]} before={d.before[id]} days={d.days} /></button>;
  return (
    <div className="panel">
      <div className="head"><h2 className="head-text">How it's going</h2><Tabs label="Period" tabs={SPANS} at={days} onPick={v => go("/?days=" + v)} /></div>
      <div className="facts">
        {tile("sales", "Sales", inr(d.now.sales))}{tile("orders", "Orders", d.now.orders)}
        <div><span>Average order</span><b>{inr(d.now.average)}</b><Change now={d.now.average} before={d.before.average} days={d.days} /></div>
        <div><span>Shoppers</span><b>{d.now.customers}</b><Change now={d.now.customers} before={d.before.customers} days={d.days} /></div>
      </div>
      {table ? (
        <div className="chart-table"><table><thead><tr><th>Day</th><th className="num">Sales</th><th className="num">Orders</th></tr></thead>
          <tbody>{[...daily].reverse().map(x => <tr key={x.day}><td>{date(x.day, true)}</td><td className="num">{inr(x.sales)}</td><td className="num">{x.orders}</td></tr>)}</tbody></table></div>
      ) : (
        <div className="plot">
          <div className="plot-lines" aria-hidden="true">{lines.map(v => <i key={v} style={{ bottom: `${v / max * 100}%` }}><span>{short(v)}</span></i>)}</div>
          {top === 0 && <p className="plot-empty">Nothing sold in these {d.days} days yet.</p>}
          <div className="plot-cols">
            {daily.map((x, i) => (
              <div key={x.day} className={"col" + (i < daily.length * .12 ? " at-start" : i > daily.length * .88 ? " at-end" : "")} tabIndex={x.orders ? 0 : undefined} role="img" aria-label={`${date(x.day, true)}: ${inr(x.sales)}, ${count(x.orders)}`}>
                <div className="col-bar" style={{ height: `${x[by] / max * 100}%` }} />
                {(daily.length - 1 - i) % gap === 0 && <span className="col-day" aria-hidden="true">{date(x.day)}</span>}
                <div className="tip" aria-hidden="true"><b>{by === "sales" ? inr(x.sales) : count(x.orders)}</b>{by === "sales" ? count(x.orders) : inr(x.sales)}<br />{date(x.day, true)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="chart-foot"><span className="muted small">Compared with the {d.days} days before</span><button className="link small" aria-expanded={table} onClick={() => setTable(v => !v)}>{table ? "Show as a chart" : "Show as a table"}</button></p>
    </div>
  );
}

/* ---------------- Orders ---------------- */

/* short: the few columns that fit beside other things. anon: leaves out the customer. picked + onPick: boxes to choose several. */
function OrderTable({ list, short, anon, picked, onPick }) {
  const boxes = list.filter(o => o.status === "confirmed").map(o => o.number);
  const all = boxes.length > 0 && boxes.every(n => picked && picked.includes(n));
  return (
    <div className="table-wrap">
      <table className="flow">
        <thead><tr>
          {onPick && <th className="tick-cell">{boxes.length > 0 && <input type="checkbox" aria-label="Choose all new orders" checked={all} onChange={() => onPick(all ? [] : boxes)} />}</th>}
          <th>Order</th><th>Pieces</th>{!anon && <th>Customer</th>}<th>Status</th>{!short && <th>Payment</th>}<th className="num">Total</th>
        </tr></thead>
        <tbody>{list.map(o => {
          const row = rowLink("/orders/" + o.number), on = picked && picked.includes(o.number);
          return (
            <tr key={o.number} {...row} className={row.className + (on ? " is-picked" : "")}>
              {onPick && <td className="tick-cell">{o.status === "confirmed" && <input type="checkbox" aria-label={"Choose " + o.number} checked={!!on} onChange={() => onPick(on ? picked.filter(n => n !== o.number) : [...picked, o.number])} />}</td>}
              <td><a href={"#/orders/" + o.number}>{o.number}</a><div className="muted small">{when(o.created_at)}</div></td>
              <td className={short ? "skip" : "push"}><div className="with-thumb" style={{ minWidth: 0 }}><Thumbs items={o.items || []} />{!short && <span className="muted small">{o.pieces} piece{o.pieces > 1 ? "s" : ""}</span>}</div></td>
              {!anon && <td className="full">{o.name}<div className="muted small">{o.city}</div></td>}
              <td><Pill of={STATUS} value={o.status} />{o.returning && <> <span className="pill pill--bad">Return</span></>}</td>
              {!short && <td><PayPill o={o} /></td>}
              <td className="num push"><b>{inr(o.total)}</b></td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

const ORDER_TABS = [["", "All"], ["confirmed", "New"], ["packed", "Packed"], ["part_shipped", "Part shipped"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["returns", "Returns"], ["refunds", "Refund due"], ["pending", "Awaiting payment"], ["cancelled", "Cancelled"], ["returned", "Returned"]];
const BUSY_TABS = ["confirmed", "packed", "part_shipped", "shipped", "returns", "refunds", "pending"]; // the ones that still need something

function OrdersPage({ route }) {
  const { counts, refreshCounts, toast } = useAdmin();
  const { status = "", q = "", page = "0" } = route.query;
  const { data, error, load } = useLoad(`/orders?${new URLSearchParams({ status, q, page })}`);
  const [picked, setPicked] = useState([]);
  const [busy, run] = useAction();
  useEffect(() => setPicked([]), [status, q, page]);
  const to = patch => go("/orders?" + new URLSearchParams(Object.entries({ status, q, ...patch }).filter(([, v]) => v && v !== "0")));
  const pack = () => run(async () => {
    let done = 0;
    try { for (const n of picked) { await api("POST", `/orders/${n}/status`, { status: "packed" }); done++; } }
    finally { setPicked([]); await load(); refreshCounts(); if (done) toast(`${done} order${done > 1 ? "s" : ""} marked as packed`); }
  });
  return (
    <>
      <Head title="Orders"><a className="btn" {...csv(`/orders.csv?${new URLSearchParams({ status, q })}`)}><Icon name="down" size={18} />Download CSV</a></Head>
      <Tabs label="Show" at={status} onPick={id => to({ status: id })} tabs={ORDER_TABS.map(([id, label]) => [id, label, BUSY_TABS.includes(id) ? counts[id] : 0])} />
      <div className="bar"><Search label="Order, name, email, mobile or tracking number" value={q} onChange={v => to({ q: v })} /></div>
      {!data ? <Loading error={error} /> : !data.list.length ? (
        <Empty icon="orders" title={q ? `Nothing matches "${q}"` : "No orders here"} text={q ? "Check the spelling, or look in all orders." : status ? "Orders move here as you work through them." : "They'll show here as soon as someone buys."}>{(q || status) && <button className="btn" onClick={() => go("/orders")}>Show all orders</button>}</Empty>
      ) : <>
        <OrderTable list={data.list} picked={picked} onPick={setPicked} />
        <Pager data={data} at={Number(page)} onGo={n => to({ page: String(n) })} />
      </>}
      {picked.length > 0 && <div className="savebar"><span>{picked.length} new order{picked.length > 1 ? "s" : ""} chosen</span><button className="btn" onClick={() => setPicked([])}>Clear</button><button className="btn btn--main" disabled={busy} onClick={pack}>{busy ? "Working…" : "Mark as packed"}</button></div>}
    </>
  );
}

/* ---------------- Customers: one for each email ---------------- */

const PEOPLE_TABS = [["", "Everyone"], ["account", "With an account"], ["guest", "Guests"]];
const PEOPLE_SORTS = [["recent", "Latest order"], ["spent", "Spent the most"], ["orders", "Most orders"], ["name", "Name"]];

function CustomersPage({ route }) {
  const { kind = "", q = "", sort = "recent", page = "0" } = route.query;
  const { data, error } = useLoad(`/customers?${new URLSearchParams({ kind, q, sort, page })}`);
  const to = patch => go("/customers?" + new URLSearchParams(Object.entries({ kind, q, sort, ...patch }).filter(([, v]) => v && v !== "0" && v !== "recent")));
  if (!data) return <Loading error={error} />;
  const { totals: t } = data;
  return (
    <>
      <Head title="Customers" text="Each email is one customer, with every order placed using it."><a className="btn" {...csv("/customers.csv")}><Icon name="down" size={18} />Download CSV</a></Head>
      <div className="figures">
        <div className="figure"><span>Customers</span><b>{t.everyone}</b></div>
        <div className="figure"><span>With an account</span><b>{t.accounts}</b></div>
        <div className="figure"><span>Ordered again</span><b>{t.returning}</b></div>
        <div className="figure"><span>On the email list</span><b>{t.subscribers}</b>{t.subscribers > 0 && <a className="link" {...csv("/subscribers.csv")}>Download</a>}</div>
      </div>
      <Tabs label="Show" tabs={PEOPLE_TABS} at={kind} onPick={v => to({ kind: v })} />
      <div className="bar">
        <Search label="Name, email or mobile" value={q} onChange={v => to({ q: v })} />
        <select className="input" aria-label="Sort by" value={sort} onChange={e => to({ sort: e.target.value })}>{PEOPLE_SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      </div>
      {!data.list.length ? <Empty icon="customers" title={q ? `Nobody matches "${q}"` : "Nobody here yet"} text={q ? "Try part of the email or mobile number." : "Customers appear here when they order or create an account."} /> : <>
        <div className="table-wrap"><table className="flow">
          <thead><tr><th>Customer</th><th>Mobile</th><th>City</th><th className="num">Orders</th><th className="num">Spent</th><th>Last order</th></tr></thead>
          <tbody>{data.list.map(c => {
            const to = "/customers/" + encodeURIComponent(c.email);
            return (
              <tr key={c.email} {...rowLink(to)}>
                <td className="full"><div className="who"><span className="face" aria-hidden="true">{initialsOf(c.name || c.email)}</span><div><a href={"#" + to}>{c.name || c.email}</a>{!c.user_id && <> <span className="pill">Guest</span></>}<span className="muted small">{c.email}</span></div></div></td>
                <td className="full">{c.phones.length ? <>{showPhone(c.phones[0])}{c.phones.length > 1 && <div className="muted small">and {c.phones.length - 1} more</div>}</> : null}</td>
                <td>{c.city}</td>
                <td className="num" data-l="Orders">{c.orders}</td>
                <td className="num push">{inr(c.spent)}</td>
                <td className="muted small skip">{c.last ? day(c.last) : "None yet"}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
        <Pager data={data} at={Number(page)} onGo={n => to({ page: String(n) })} />
      </>}
    </>
  );
}

function CustomerPage({ email }) {
  const path = "/customers/" + encodeURIComponent(email);
  const { data: c, error, set } = useLoad(path);
  const [free, setFree] = useState(null); // the number being released
  const [busy, run] = useAction();
  if (!c) return <Loading error={error} />;
  const labels = c.user_id ? <><span className="pill">Account</span>{!c.verified && <span className="pill pill--sun">Email not confirmed</span>}</> : <span className="pill">Guest</span>;
  return (
    <>
      <Head title={c.name || c.email} text={c.user_id ? `Joined ${day(c.joined)}` : "Hasn't created an account. Their orders will be in it if they do."} back={["#/customers", "Customers"]} labels={labels}>
        <a className="btn" href={"mailto:" + c.email}><Icon name="mail" size={19} />Email</a>
        {c.phones.length > 0 && <a className="btn" href={chatTo(c.phones[0])} target="_blank" rel="noreferrer"><Icon name="chat" size={19} />WhatsApp</a>}
      </Head>
      <div className="figures">
        <div className="figure"><span>Spent</span><b>{inr(c.spent)}</b></div>
        <div className="figure"><span>Orders</span><b>{c.orders}</b></div>
        <div className="figure"><span>Average order</span><b>{inr(c.orders ? Math.round(c.spent / c.orders) : 0)}</b></div>
        <div className="figure"><span>Cancelled or returned</span><b>{c.cancelled + c.returned}</b></div>
      </div>
      <div className="cols">
        <div className="panel">
          <div className="panel-head"><h2>Orders</h2></div>
          {c.list.length ? <OrderTable list={c.list} short anon /> : <p className="muted">No orders yet.</p>}
        </div>
        <div className="stack">
          <div className="panel">
            <h2>Contact</h2>
            <ul className="rows">
              <li><Icon name="mail" /><a href={"mailto:" + c.email} style={{ overflowWrap: "anywhere", margin: 0, textAlign: "left" }}>{c.email}</a></li>
              {c.phones.map(p => <li key={p}><Icon name="phone" /><a href={"tel:+91" + p}>{showPhone(p)}</a><button className="link small" onClick={() => setFree(p)}>Remove</button></li>)}
            </ul>
            {!c.phones.length && <p className="muted small" style={{ marginTop: 12 }}>No mobile number yet.</p>}
          </div>
          {c.addresses.length > 0 && <div className="panel"><h2>Saved addresses</h2><ul className="rows">{c.addresses.map(a => <li key={a.id}><AddressText a={a} />{a.isDefault && <span className="pill">Main</span>}</li>)}</ul></div>}
        </div>
      </div>
      {free && (
        <Dialog title="Remove this number?" onClose={() => setFree(null)}>
          <p>{showPhone(free)} will no longer belong to {c.email}, so someone can use it with another email. Past orders keep it.</p>
          <div className="btns"><button className="btn" onClick={() => setFree(null)}>Keep it</button><button className="btn btn--main" disabled={busy} onClick={() => run(async () => { set(await api("DELETE", `${path}/phones/${free}`)); setFree(null); }, "Number removed")}>Remove number</button></div>
        </Dialog>
      )}
    </>
  );
}
