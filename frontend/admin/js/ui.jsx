/* ------------------------------------------------------------------
   Shared pieces: API calls, routing, fields, dialogs, messages
------------------------------------------------------------------- */

const { useState, useEffect, useRef, useMemo, useCallback, useContext, createContext } = React;

const inr = n => "₹" + Number(n || 0).toLocaleString("en-IN");
const when = d => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const day = d => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/* Calls /api/admin by default. API_URL is filled in by bundle.js: blank, or the backend's own address. Throws an Error with .fields and .code from the server. */
async function api(method, path, body) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch(API_URL + (path.startsWith("/api") ? path : "/api/admin" + path), {
      method, credentials: "include", headers: body && !form ? { "Content-Type": "application/json" } : {}, body: form ? body : body && JSON.stringify(body),
    });
  } catch (e) { throw new Error("Can't reach the server. Is it running?"); }
  if (method !== "GET" && path.startsWith("/products")) forgetCatalogue();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/auth")) window.dispatchEvent(new Event("signed-out"));
    throw Object.assign(new Error(data.error || "Something went wrong"), data);
  }
  return data;
}

/* ---------------- Routing (#/orders/YM7K2PX9QD?x=y) ---------------- */
const leave = { dirty: false }; // set while a form has unsaved changes
const readRoute = () => {
  const [path, qs] = (window.location.hash.slice(1) || "/").split("?");
  return { hash: window.location.hash, parts: path.split("/").filter(Boolean), query: Object.fromEntries(new URLSearchParams(qs || "")) };
};
function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    let current = window.location.hash;
    const on = () => {
      if (window.location.hash === current) return;
      if (leave.dirty && !window.confirm("Leave without saving your changes?")) { window.history.replaceState(null, "", current || "#/"); return; }
      leave.dirty = false;
      current = window.location.hash;
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    const unload = e => { if (leave.dirty) e.preventDefault(); };
    window.addEventListener("hashchange", on);
    window.addEventListener("beforeunload", unload);
    return () => { window.removeEventListener("hashchange", on); window.removeEventListener("beforeunload", unload); };
  }, []);
  return route;
}
const go = to => { window.location.hash = to; };

/* ---------------- Context ---------------- */
const Admin = createContext(null);
const useAdmin = () => useContext(Admin); // { opt, reload, toast }

/* Load something, and reload it on demand */
function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null });
  const latest = useRef(0);
  const load = useCallback(() => {
    const turn = ++latest.current;
    return api("GET", path)
      .then(data => { if (turn === latest.current) setState({ data, error: null }); })
      .catch(e => { if (turn === latest.current) setState(s => ({ ...s, error: e.message })); });
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return { ...state, load, set: data => setState({ data, error: null }) };
}
const Loading = ({ error }) => error ? <Empty icon="alert" title="This page didn't load" text={error} /> : <div className="ghost" role="status" aria-label="Loading"><i /><i /><i /></div>;

/* Every product, for the little pictures beside orders. Fetched once, and again after an edit. */
const shelf = { list: null, wait: null };
function useCatalogue() {
  const [list, setList] = useState(shelf.list);
  useEffect(() => {
    let here = true;
    shelf.wait = shelf.wait || api("GET", "/products").catch(() => { shelf.wait = null; return shelf.list; });
    shelf.wait.then(l => { shelf.list = l; if (here) setList(l); });
    return () => { here = false; };
  }, []);
  return list || [];
}
const forgetCatalogue = () => { shelf.wait = null; };

/* Runs an action with a busy flag and shows any error */
function useAction() {
  const { toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const run = async (fn, done) => {
    if (busy) return false;
    setBusy(true);
    try { const r = await fn(); if (done) toast(done); return r === undefined ? true : r; }
    catch (e) { toast(e.message, true); return false; }
    finally { setBusy(false); }
  };
  return [busy, run];
}

/* ---------------- Small parts ---------------- */
const ICONS = {
  today: "M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-5.5H9V20H4.5a.5.5 0 0 1-.5-.5z",
  orders: "M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9",
  products: "M3 18.5Q8 12 12 11.5Q16 12 21 18.5ZM12 11.5V9.5Q12 8 13.5 7.3Q15.5 6 13.8 4.7Q11.5 3.8 10.8 6",
  stock: "M4 5h16v5H4zM5.5 10v9h13v-9M10 13.5h4",
  collections: "M4 5.5A1.5 1.5 0 0 1 5.5 4h3A1.5 1.5 0 0 1 10 5.5v3A1.5 1.5 0 0 1 8.5 10h-3A1.5 1.5 0 0 1 4 8.5zM14 5.5A1.5 1.5 0 0 1 15.5 4h3A1.5 1.5 0 0 1 20 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 14 8.5zM4 15.5A1.5 1.5 0 0 1 5.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 20h-3A1.5 1.5 0 0 1 4 18.5zM14 15.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5z",
  coupons: "M3.5 12.5V4H12l8.5 8.5-8.5 8.5zM8 8.5h.01",
  customers: "M12 12.3a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6ZM4.5 20.5c1.4-3.8 4.3-5.5 7.5-5.5s6.1 1.7 7.5 5.5",
  reviews: "M12 4l2.4 5.1 5.6.7-4.1 3.9 1.1 5.6L12 16.5l-5 2.8 1.1-5.6L4 9.8l5.6-.7z",
  testimonials: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6.5L7 20v-4H6a2 2 0 0 1-2-2zM8 9.2h8M8 12.2h5",
  settings: "M4 7h8.8M17.2 7H20M4 17h2.8M11.2 17H20M15 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4ZM9 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z",
  store: "M14 5h5v5M19 5l-8 8M17 14v3.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 17.5v-9A1.5 1.5 0 0 1 6.5 7H10",
  out: "M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10",
  payments: "M3.5 8A2 2 0 0 1 5.5 6h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM3.5 10h17M7 14.5h3.5",
  activity: "M12 20a8 8 0 1 0-8-8M4 7.5V12h4.5M12 8v4.3l3 1.7",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  alert: "M12 4 21 19.5H3zM12 10v4.5M12 17h.01",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
  truck: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 18.7a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6ZM17 18.7a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  photo: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4.5 17.5l5-5.5 4 4 2.5-2.5 3.5 3.5M15.5 9h.01",
  print: "M7 9V4h10v5M7 17H5.5A1.5 1.5 0 0 1 4 15.5v-5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v6H7z",
  down: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14",
  mail: "M3.5 8A2.5 2.5 0 0 1 6 5.5h12A2.5 2.5 0 0 1 20.5 8v8a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 16zM4.5 7.5l7.5 5.5 7.5-5.5",
  phone: "M7 5.5A2.5 2.5 0 0 1 9.5 3h5A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5zM11 18h2",
  chat: "M4 20l1.3-3.6A8 8 0 1 1 8 19zM9 10.5h6M9 13.5h4",
};
const Icon = ({ name, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
const LogoMark = () => <svg className="hanger" viewBox="0 0 40 26" aria-hidden="true"><path d="M3 23 Q10 12 20 10.5 Q30 12 37 23 Z M20 10.5 V8 Q20 6 22 5 Q25 3 22 1.5 Q18.5 .8 18 4" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/* The top of every page: a way back, the title with its labels, a line of help, and buttons */
function Head({ title, text, back, labels, children }) {
  return (
    <>
      {back && <a className="back" href={back[0]}><Icon name="arrow" size={17} />{back[1]}</a>}
      <div className="head">
        <div className="head-text"><div className="head-title"><h1>{title}</h1>{labels}</div>{text && <p>{text}</p>}</div>
        {children}
      </div>
    </>
  );
}
const Empty = ({ icon, title, text, children }) => <div className="empty">{icon && <span><Icon name={icon} size={30} /></span>}<h2>{title}</h2>{text && <p>{text}</p>}{children}</div>;
/* tabs: [id, label, count] */
const Tabs = ({ tabs, at, onPick, label }) => <div className="tabs" role="group" aria-label={label}>{tabs.map(([id, name, n]) => <button type="button" key={id} className={at === id ? "is-on" : ""} aria-pressed={at === id} onClick={() => onPick(id)}>{name}{n > 0 && <> <i>{n}</i></>}</button>)}</div>;
const Pager = ({ data, at, onGo }) => data.found > data.pageSize && (
  <div className="pager">
    <span className="muted">{at * data.pageSize + 1} to {Math.min(data.found, (at + 1) * data.pageSize)} of {data.found}</span>
    <button className="btn btn--sm" disabled={at === 0} onClick={() => onGo(at - 1)}>Previous</button>
    <button className="btn btn--sm" disabled={(at + 1) * data.pageSize >= data.found} onClick={() => onGo(at + 1)}>Next</button>
  </div>
);
/* A search box that looks as you type, after a short pause */
function Search({ value, onChange, label }) {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  useEffect(() => { if (value !== sent.current) { sent.current = value; setText(value); } }, [value]);
  useEffect(() => {
    const t = setTimeout(() => { if (text.trim() !== sent.current) { sent.current = text.trim(); onChange(sent.current); } }, 300);
    return () => clearTimeout(t);
  }, [text]);
  return <div className="search"><Icon name="search" size={19} /><input className="input" type="search" placeholder={label} aria-label={label} value={text} onChange={e => setText(e.target.value)} /></div>;
}
/* The whole row opens the page; its own links, buttons and boxes still work */
const rowLink = to => ({ className: "is-link", onClick: e => { if (!e.target.closest("a, button, input, label") && !String(window.getSelection())) go(to); } });
const initialsOf = name => name.trim().split(/\s+/).map(w => w[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join("").toUpperCase() || "?";
const showPhone = p => /^\d{10}$/.test(p) ? "+91 " + p.slice(0, 5) + " " + p.slice(5) : p;
const csv = path => ({ href: API_URL + "/api/admin" + path, download: "" });

/* Pictures of the pieces in an order */
function Thumbs({ items, max = 3 }) {
  const all = useCatalogue();
  return <div className="thumbs">{items.slice(0, max).map((i, n) => <Thumb key={n} p={all.find(p => p.id === i.id)} colorId={i.colorId} />)}</div>;
}
const Thumb = ({ p, colorId }) => <div className="thumb">{p && <ProductArt product={p} colorIndex={Math.max(0, p.colors.findIndex(c => c.id === colorId))} />}</div>;

function Field({ label, hint, error, wide, children }) {
  return (
    <label className={"field" + (wide ? " wide" : "") + (error ? " has-err" : "")}>
      <span>{label}</span>{children}{error ? <em>{error}</em> : hint && <small>{hint}</small>}
    </label>
  );
}
const Tick = ({ checked, onChange, children }) => <label className="tick"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{children}</label>;

function Dialog({ title, onClose, children, finder }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    const first = box.current.querySelector("input, select, textarea, button");
    if (first) first.focus();
    const on = e => { if (e.key === "Escape" && [...document.querySelectorAll(".dialog")].pop() === box.current) onClose(); }; // only the one on top
    window.addEventListener("keydown", on);
    return () => { window.removeEventListener("keydown", on); if (before && before.focus) before.focus(); };
  }, []);
  return <div className={"scrim" + (finder ? " scrim--top" : "")} onMouseDown={e => e.target === e.currentTarget && onClose()}><div className={"dialog" + (finder ? " finder" : "")} role="dialog" aria-modal="true" aria-label={title} ref={box}>{!finder && <h2>{title}</h2>}{children}</div></div>;
}

const STATUS = {
  pending: ["Awaiting payment", ""], confirmed: ["New", "sun"], packed: ["Packed", "sun"], part_shipped: ["Part shipped", "sun"], shipped: ["Shipped", ""], delivered: ["Delivered", "good"], cancelled: ["Cancelled", "bad"], returned: ["Returned", "bad"],
};
const PAY = { unpaid: ["Not paid", ""], paid: ["Paid", "good"], refund_due: ["Refund due", "bad"], refunding: ["Refund being sent", "bad"], refunded: ["Refunded", ""] };
const Pill = ({ of, value }) => { const [label, tone] = of[value] || [value, ""]; return <span className={"pill" + (tone ? " pill--" + tone : "")}>{label}</span>; };
const PayPill = ({ o }) => ["cancelled", "pending"].includes(o.status) && o.payment_status === "unpaid" ? <span className="muted">None</span>
  : o.payment_method === "cod" && o.payment_status === "unpaid" ? <span className="pill">Cash on delivery</span> : <Pill of={PAY} value={o.payment_status} />;
const optionText = i => [i.color, i.size !== "Free Size" && i.size, i.length && i.length + " length", { side: "Side zips", centre: "Centre zip", none: "" }[i.feeding]].filter(Boolean).join(", ");
