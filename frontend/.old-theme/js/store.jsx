/* ------------------------------------------------------------------
   App state (cart, wishlist, account, orders) + tiny hash router.
   Persisted in localStorage so it survives reloads — no DB yet.
------------------------------------------------------------------- */

const { createContext, useContext, useReducer, useEffect, useState, useMemo, useRef, useCallback } = React;

const STORAGE_KEY = "yaazhmugai.v1";

const initialState = {
  cart: [],          // { key, id, size, colorIndex, qty, feeding, length }
  wishlist: [],      // product ids
  user: null,        // { name, email, phone, dob, joined }
  accounts: {},      // email -> { name, phone, dob, joined }  (dummy, no passwords stored)
  addresses: [],     // { id, label, name, line1, line2, city, state, pin, phone, isDefault }
  orders: [],        // { id, date, items, totals, address, payment, status }
  coupon: null,      // code string
  recent: [],        // recently viewed product ids
  newsletter: false,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialState;
    return { ...initialState, ...JSON.parse(raw) };
  } catch (e) { return initialState; }
}

const lineKey = (id, size, colorIndex, feeding = "", length = "") => `${id}|${size}|${colorIndex}|${feeding}|${length}`;
const uid = p => p + Math.random().toString(36).slice(2, 8).toUpperCase();

function reducer(state, action) {
  switch (action.type) {
    case "cart/add": {
      const { id, size, colorIndex = 0, qty = 1, feeding = null, length = null, note = "" } = action;
      const key = lineKey(id, size, colorIndex, feeding || "", length || "");
      const found = state.cart.find(l => l.key === key);
      const cart = found
        ? state.cart.map(l => l.key === key ? { ...l, qty: Math.min(10, l.qty + qty) } : l)
        : [...state.cart, { key, id, size, colorIndex, qty, feeding, length, note }];
      return { ...state, cart };
    }
    case "cart/qty":
      return { ...state, cart: state.cart.map(l => l.key === action.key ? { ...l, qty: Math.max(1, Math.min(10, action.qty)) } : l) };
    case "cart/remove":
      return { ...state, cart: state.cart.filter(l => l.key !== action.key) };
    case "cart/clear":
      return { ...state, cart: [], coupon: null };
    case "wish/toggle":
      return { ...state, wishlist: state.wishlist.includes(action.id) ? state.wishlist.filter(x => x !== action.id) : [action.id, ...state.wishlist] };
    case "wish/remove":
      return { ...state, wishlist: state.wishlist.filter(x => x !== action.id) };
    case "coupon/set":
      return { ...state, coupon: action.code };
    case "recent/push":
      return { ...state, recent: [action.id, ...state.recent.filter(x => x !== action.id)].slice(0, 8) };
    case "auth/login": {
      const email = action.email.toLowerCase();
      const existing = state.accounts[email];
      const profile = existing || { name: action.name || email.split("@")[0].replace(/[._]/g, " "), phone: "", dob: "", joined: new Date().toISOString() };
      const user = { email, ...profile, ...(action.name ? { name: action.name } : {}) };
      return { ...state, user, accounts: { ...state.accounts, [email]: { name: user.name, phone: user.phone, dob: user.dob, joined: user.joined } } };
    }
    case "auth/logout":
      return { ...state, user: null };
    case "profile/update": {
      const user = { ...state.user, ...action.data };
      return { ...state, user, accounts: { ...state.accounts, [user.email]: { name: user.name, phone: user.phone, dob: user.dob, joined: user.joined } } };
    }
    case "address/save": {
      const a = action.address;
      let addresses = a.id ? state.addresses.map(x => x.id === a.id ? a : x) : [...state.addresses, { ...a, id: uid("AD") }];
      if (a.isDefault || addresses.length === 1) {
        const target = a.id || addresses[addresses.length - 1].id;
        addresses = addresses.map(x => ({ ...x, isDefault: x.id === target }));
      }
      return { ...state, addresses };
    }
    case "address/remove": {
      let addresses = state.addresses.filter(x => x.id !== action.id);
      if (addresses.length && !addresses.some(x => x.isDefault)) addresses = addresses.map((x, i) => ({ ...x, isDefault: i === 0 }));
      return { ...state, addresses };
    }
    case "order/place":
      return { ...state, orders: [action.order, ...state.orders], cart: [], coupon: null };
    case "order/cancel":
      return { ...state, orders: state.orders.map(o => o.id === action.id ? { ...o, status: "Cancelled" } : o) };
    case "newsletter/join":
      return { ...state, newsletter: true };
    default:
      return state;
  }
}

function computeTotals(cart, couponCode) {
  const lines = cart.map(l => {
    const p = PRODUCTS.find(x => x.id === l.id);
    return p ? { ...l, product: p, lineTotal: p.price * l.qty } : null;
  }).filter(Boolean);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const mrpTotal = lines.reduce((s, l) => s + (l.product.mrp || l.product.price) * l.qty, 0);
  const coupon = couponCode && COUPONS[couponCode];
  let discount = 0, couponError = null;
  if (coupon) {
    if (coupon.min && subtotal < coupon.min) couponError = `Add ${formatINR(coupon.min - subtotal)} more to use ${couponCode}`;
    else discount = coupon.type === "pct" ? Math.round(subtotal * coupon.value / 100) : coupon.value;
  }
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : SHIPPING_FEE;
  const total = Math.max(0, subtotal - discount + shipping);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  return { lines, subtotal, mrpTotal, savings: mrpTotal - subtotal + discount, discount, shipping, total, count, coupon, couponError };
}

const StoreContext = createContext(null);

function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const [ui, setUi] = useState({ cartOpen: false, searchOpen: false, menuOpen: false, quick: null });
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }, [state]);

  const toast = useCallback((text, opts = {}) => {
    const id = Math.random();
    setToasts(t => [...t, { id, text, ...opts }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), opts.duration || 3200);
  }, []);

  const totals = useMemo(() => computeTotals(state.cart, state.coupon), [state.cart, state.coupon]);

  const api = useMemo(() => ({
    state, dispatch, totals, ui, toasts, toast,
    openUi: (k, v = true) => setUi(u => ({ ...u, [k]: v })),
    closeUi: k => setUi(u => ({ ...u, [k]: k === "quick" ? null : false })),
    addToCart: (product, size, colorIndex = 0, qty = 1, { silent, feeding = null, length = null, note = "" } = {}) => {
      dispatch({ type: "cart/add", id: product.id, size, colorIndex, qty, feeding, length, note });
      if (!silent) toast(`${product.name} added to your bag`, { action: "View bag", onAction: () => setUi(u => ({ ...u, cartOpen: true })), art: { product, colorIndex } });
    },
    toggleWish: product => {
      const on = !state.wishlist.includes(product.id);
      dispatch({ type: "wish/toggle", id: product.id });
      toast(on ? `Saved ${product.name} to your wishlist` : `Removed from wishlist`, on ? { action: "Open", onAction: () => navigate("/wishlist") } : {});
    },
    inWish: id => state.wishlist.includes(id),
  }), [state, totals, ui, toasts, toast]);

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

const useStore = () => useContext(StoreContext);

/* ---------- Router ---------- */
function parseHash() {
  const h = window.location.hash.replace(/^#/, "") || "/";
  const [rawPath, qs] = h.split("?");
  const [path, anchor] = rawPath.split("#");
  const query = Object.fromEntries(new URLSearchParams(qs || ""));
  const parts = path.split("/").filter(Boolean);
  return { path: path || "/", parts, query, anchor: anchor || null };
}

function useRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

function navigate(to) {
  if (window.location.hash === "#" + to) return;
  window.location.hash = to;
}

function Link({ to, className, children, onClick, ...rest }) {
  return (
    <a href={"#" + to} className={className} onClick={e => { onClick && onClick(e); }} {...rest}>
      {children}
    </a>
  );
}

/* ---------- Small hooks ---------- */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll("[data-reveal]:not(.is-in)");
    if (!("IntersectionObserver" in window)) { els.forEach(e => e.classList.add("is-in")); return; }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
  });
}

function useLockScroll(locked) {
  useEffect(() => {
    if (!locked) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [locked]);
}

function useEscape(fn, active = true) {
  useEffect(() => {
    if (!active) return;
    const on = e => e.key === "Escape" && fn();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [fn, active]);
}

const getProduct = slugOrId => PRODUCTS.find(p => p.slug === slugOrId || p.id === slugOrId);
const getLand = id => LANDSCAPES.find(l => l.id === id);
const getCat = id => CATEGORIES.find(c => c.id === id);
const discountPct = p => p.mrp ? Math.round((1 - p.price / p.mrp) * 100) : 0;

const feedingLabel = id => { const f = FEEDING_OPTIONS.find(x => x.id === id); return f && id !== "none" ? f.label : null; };
const lineOptions = l => [l.product ? l.product.colors[l.colorIndex].name : null, l.size, l.length ? l.length + " length" : null, feedingLabel(l.feeding)].filter(Boolean).join(" · ");
