/* ------------------------------------------------------------------
   App state + tiny router.
   The bag, coupon and recently viewed pieces stay in this browser
   (localStorage). The account, addresses, orders and a signed-in
   shopper's wishlist live on the server.
------------------------------------------------------------------- */

const { createContext, useContext, useReducer, useEffect, useState, useMemo, useRef, useCallback } = React;

const STORAGE_KEY = "yaazhmugai.v2";

const initialState = {
  cart: [],          // { key, id, colorId, size, length, feeding, qty }
  wishlist: [],      // product ids
  coupon: null,      // { code, type, value, min, label }
  recent: [],        // recently viewed product ids
  newsletter: false,
  guestOrders: [],   // { number, token, email } of orders placed here without an account
  // from the server, never kept in the browser
  user: null, addresses: [], orders: [],
  codeSent: false, testCode: null, // while confirming an email; the code is only filled on a test store without email
};
const KEPT = ["cart", "wishlist", "coupon", "recent", "newsletter", "guestOrders"];

function loadState(account) {
  let saved = {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    KEPT.forEach(k => { if (raw[k] !== undefined) saved[k] = raw[k]; });
    localStorage.removeItem("yaazhmugai.v1"); // demo data from before there was a server
  } catch (e) { saved = {}; }
  const state = { ...initialState, ...saved };
  return account.user ? { ...state, ...account } : state;
}

const lineKey = l => [l.id, l.colorId, l.size, l.length || "", l.feeding || ""].join("|");

function reducer(state, action) {
  switch (action.type) {
    case "cart/add": {
      const { id, colorId, size, qty = 1, feeding = null, length = null } = action;
      const line = { id, colorId, size, length, feeding };
      const key = lineKey(line);
      const found = state.cart.find(l => l.key === key);
      const cart = found
        ? state.cart.map(l => l.key === key ? { ...l, qty: Math.min(10, l.qty + qty) } : l)
        : [...state.cart, { key, ...line, qty }];
      return { ...state, cart };
    }
    case "cart/qty":
      return { ...state, cart: state.cart.map(l => l.key === action.key ? { ...l, qty: Math.max(1, Math.min(10, action.qty)) } : l) };
    case "cart/remove":
      return { ...state, cart: state.cart.filter(l => l.key !== action.key) };
    case "wish/set":
      return { ...state, wishlist: action.list };
    case "coupon/set":
      return { ...state, coupon: action.coupon };
    case "recent/push":
      return { ...state, recent: [action.id, ...state.recent.filter(x => x !== action.id)].slice(0, 8) };
    case "account/set": // { user, addresses, orders, wishlist }, or part of it
      return { ...state, ...action.data };
    case "account/clear":
      return { ...state, user: null, addresses: [], orders: [], wishlist: [], codeSent: false, testCode: null };
    case "order/placed":
      return { ...state, cart: [], coupon: null, orders: state.user ? [action.order, ...state.orders] : state.orders };
    case "guest/keep": { // so signing up here later can bring this order along
      const o = action.order;
      return { ...state, guestOrders: [{ number: o.id, token: o.token, email: o.email }, ...state.guestOrders.filter(x => x.number !== o.id)].slice(0, 20) };
    }
    case "order/update":
      return { ...state, orders: state.orders.map(o => o.id === action.order.id ? action.order : o) };
    case "newsletter/join":
      return { ...state, newsletter: true };
    default:
      return state;
  }
}

/* The same sums as the server does; the server's are the ones that count */
function computeTotals(cart, coupon) {
  const lines = cart.map(l => {
    const p = getProduct(l.id);
    const colorIndex = p ? p.colors.findIndex(c => c.id === l.colorId) : -1;
    if (colorIndex < 0) return null;
    return { ...l, product: p, colorIndex, lineTotal: p.price * l.qty, left: stockOf(p, colorIndex, l.size, l.length, l.feeding) };
  }).filter(Boolean);
  // several lines never share one stock count, because the key covers every option
  const problem = lines.some(l => l.left < l.qty);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const mrpTotal = lines.reduce((s, l) => s + (l.product.mrp || l.product.price) * l.qty, 0);
  const combo = comboOf(lines), rest = subtotal - combo.used;
  let couponOff = 0, couponError = null;
  if (coupon) {
    if (subtotal < coupon.min) couponError = `Add ${formatINR(coupon.min - subtotal)} more to use ${coupon.code}`;
    else couponOff = Math.min(rest, coupon.type === "pct" ? Math.round(rest * coupon.value / 100) : coupon.value);
    if (!couponError && subtotal && !couponOff) couponError = `${coupon.code} can't be added to pieces already in the combo offer`;
  }
  const discount = combo.discount + couponOff;
  const shipping = subtotal === 0 || subtotal >= SETTINGS.freeShippingAt ? 0 : SETTINGS.shippingFee;
  const count = lines.reduce((s, l) => s + l.qty, 0);
  return { lines, subtotal, mrpTotal, savings: mrpTotal - subtotal + discount, discount, combo, couponOff, shipping, total: subtotal - discount + shipping, count, coupon, couponError, problem };
}

const StoreContext = createContext(null);

function StoreProvider({ account, children }) {
  const [state, dispatch] = useReducer(reducer, account, loadState);
  const [ui, setUi] = useState({ cartOpen: false, searchOpen: false, menuOpen: false, quick: null });
  const [toasts, setToasts] = useState([]);
  const [version, setVersion] = useState(0); // goes up when the catalogue is fetched again

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(KEPT.map(k => [k, state[k]])))); } catch (e) { /* storage unavailable */ }
  }, [state]);

  const toast = useCallback((text, opts = {}) => {
    const id = Math.random();
    setToasts(t => [...t, { id, text, ...opts }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), opts.duration || 3200);
  }, []);

  const totals = useMemo(() => computeTotals(state.cart, state.coupon), [state.cart, state.coupon, version]);

  const store = useMemo(() => {
    const refresh = () => loadCatalogue().then(() => setVersion(v => v + 1)).catch(() => {});

    /* Put the pieces saved before signing in on the account, then use the account's list */
    const enter = async (path, body) => {
      const mine = o => o.email === body.email.trim().toLowerCase();
      const data = await api("POST", path, { ...body, guestOrders: state.guestOrders.filter(mine).map(({ number, token }) => ({ number, token })) });
      data.guestOrders = state.guestOrders.filter(o => !mine(o));
      const extra = state.wishlist.filter(id => !data.wishlist.includes(id));
      if (extra.length) data.wishlist = await api("POST", "/me/wishlist", { add: extra }).catch(() => data.wishlist);
      dispatch({ type: "account/set", data });
      return data.user;
    };
    const setWish = (id, on) => {
      dispatch({ type: "wish/set", list: on ? [id, ...state.wishlist.filter(x => x !== id)] : state.wishlist.filter(x => x !== id) });
      if (state.user) api("POST", "/me/wishlist", on ? { add: [id] } : { remove: [id] }).catch(e => toast(e.message));
    };
    const orderAction = async (order, path, body) => {
      const next = await api("POST", `/orders/${order.id}/${path}`, body || {}, order.token);
      dispatch({ type: "order/update", order: next });
      refresh();
      return next;
    };

    return {
      state, dispatch, totals, ui, toasts, toast, refresh,
      openUi: (k, v = true) => setUi(u => ({ ...u, [k]: v })),
      closeUi: k => setUi(u => ({ ...u, [k]: k === "quick" ? null : false })),

      /* Returns false, with a message, when there isn't enough stock */
      addToCart: (product, size, colorIndex = 0, qty = 1, { silent, feeding = null, length = null } = {}) => {
        const zip = product.feeding ? feeding || "none" : null, len = product.lengths ? length || startLength(product) : null;
        const line = { id: product.id, colorId: product.colors[colorIndex].id, size, length: len, feeding: zip };
        const left = stockOf(product, colorIndex, size, len, zip);
        const inBag = (state.cart.find(l => l.key === lineKey(line)) || { qty: 0 }).qty;
        if (left < inBag + qty) {
          toast(!left ? `${product.name} is sold out in that option` : inBag ? `Only ${left} left, and you have ${inBag} in your bag` : `Only ${left} left in that option`);
          return false;
        }
        dispatch({ type: "cart/add", ...line, qty });
        if (!silent) toast(`${product.name} added to your bag`, { action: "View bag", onAction: () => setUi(u => ({ ...u, cartOpen: true })), art: { product, colorIndex } });
        return true;
      },
      setWish,
      toggleWish: product => {
        const on = !state.wishlist.includes(product.id);
        setWish(product.id, on);
        toast(on ? `Saved ${product.name} to your wishlist` : `Removed from wishlist`, on ? { action: "Open", onAction: () => navigate("/wishlist") } : {});
      },
      inWish: id => state.wishlist.includes(id),

      applyCoupon: async code => {
        const coupon = await api("POST", "/coupons/check", { code, items: state.cart.map(({ id, qty }) => ({ id, qty })) });
        dispatch({ type: "coupon/set", coupon });
        toast(`${coupon.code} applied`);
      },

      signIn: (email, password) => enter("/auth/login", { email, password }),
      signUp: (name, email, password) => enter("/auth/signup", { name, email, password }).then(user => { dispatch({ type: "account/set", data: { codeSent: true } }); return user; }),
      sendCode: async () => {
        const { testCode = null } = await api("POST", "/me/email/code").catch(e => { if (e.code === "recent") return {}; throw e; }); // one is already on its way
        dispatch({ type: "account/set", data: { codeSent: true, testCode } });
      },
      confirmEmail: async code => {
        const data = await api("POST", "/me/email/confirm", { code });
        const found = data.orders.length - state.orders.length;
        dispatch({ type: "account/set", data: { ...data, codeSent: false, testCode: null } });
        return found;
      },
      addPhone: async phone => dispatch({ type: "account/set", data: { user: await api("POST", "/me/phones", { phone }) } }),
      setMainPhone: async phone => dispatch({ type: "account/set", data: { user: await api("PUT", `/me/phones/${phone}/main`) } }),
      removePhone: async phone => dispatch({ type: "account/set", data: { user: await api("DELETE", "/me/phones/" + phone) } }),
      signOut: async () => { await api("POST", "/auth/logout"); dispatch({ type: "account/clear" }); },
      saveProfile: async data => dispatch({ type: "account/set", data: { user: await api("PATCH", "/me", data) } }),
      saveAddress: async a => {
        const { id, ...body } = a;
        dispatch({ type: "account/set", data: { addresses: await api(id ? "PUT" : "POST", "/me/addresses" + (id ? "/" + id : ""), body) } });
      },
      removeAddress: async id => dispatch({ type: "account/set", data: { addresses: await api("DELETE", "/me/addresses/" + id) } }),
      reloadAccount: async () => { const data = await api("GET", "/me"); dispatch(data.user ? { type: "account/set", data } : { type: "account/clear" }); },

      cancelOrder: (order, reason, items) => orderAction(order, "cancel", { reason, items }) /* items: only some of the pieces */,
      askReturn: (order, data) => orderAction(order, "returns", data),
      withdrawReturn: (order, id) => orderAction(order, `returns/${id}/withdraw`),
      /* Put the pieces of an old order back in the bag, where they're still sold */
      buyAgain: order => {
        let added = 0, short = false;
        for (const it of order.items) {
          const p = getProduct(it.id), ci = p ? p.colors.findIndex(c => c.id === it.colorId) : -1;
          const line = { id: it.id, colorId: it.colorId, size: it.size, length: it.length, feeding: it.feeding };
          const inBag = (state.cart.find(l => l.key === lineKey(line)) || { qty: 0 }).qty;
          const qty = ci < 0 ? 0 : Math.min(it.qty, Math.min(10, stockOf(p, ci, it.size, it.length, it.feeding)) - inBag);
          if (qty < it.qty) short = true;
          if (qty < 1) continue;
          dispatch({ type: "cart/add", ...line, qty });
          added++;
        }
        toast(!added ? "We can't add more of those pieces right now" : short ? "Added to your bag. Some pieces are sold out or already in it" : "Added to your bag again", { action: "View bag", onAction: () => setUi(u => ({ ...u, cartOpen: true })) });
      },
    };
  }, [state, totals, ui, toasts, toast]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

const useStore = () => useContext(StoreContext);

/* ---------- Router ----------
   Which pages have a real address, and which stay behind a #, is in js/seo.js. */

/* Old links (/#/product/…, /#/shop?cat=…) are sent on to the page's real address */
function tidyAddress() {
  const { pathname, search, hash } = window.location;
  const to = hash.startsWith("#/") ? addressOf(hash.slice(1)) : pathname === "/index.html" ? "/" : null;
  if (to && to !== pathname + search + hash) history.replaceState(history.state, "", to);
}
function parseRoute() {
  const { pathname, search, hash } = window.location;
  return readAddress(hash.startsWith("#/") ? hash.slice(1) : pathname + search + hash);
}

function useRoute() {
  const [route, setRoute] = useState(parseRoute);
  useEffect(() => {
    const on = () => { tidyAddress(); setRoute(parseRoute()); };
    window.addEventListener("popstate", on);
    window.addEventListener("hashchange", on);
    return () => { window.removeEventListener("popstate", on); window.removeEventListener("hashchange", on); };
  }, []);
  return route;
}

/* replace: change the address without a new step in the browser's history, as filters do */
function navigate(to, { replace = false } = {}) {
  const next = addressOf(to), { pathname, search, hash } = window.location;
  if (next === pathname + search + hash) return;
  if (replace) history.replaceState(history.state, "", next);
  else history.pushState(null, "", next);
  window.dispatchEvent(new PopStateEvent("popstate")); // the browser only says so for Back and Forward
}

/* A normal link, so it can be copied or opened in a new tab. A plain click changes the page without loading it again. */
function Link({ to, className, children, onClick, ...rest }) {
  const go = e => {
    onClick && onClick(e);
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={addressOf(to)} className={className} onClick={go} {...rest}>{children}</a>;
}

/* ---------- Small hooks ---------- */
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
const getEdit = id => EDITS.find(e => e.id === id);
const getHue = id => HUES.find(h => h.id === id);
const getCat = id => CATEGORIES.find(c => c.id === id);
const discountPct = p => p.mrp ? Math.round((1 - p.price / p.mrp) * 100) : 0;
/* Everything about a product that search looks through, its product code included */
const searchText = p => {
  const cat = getCat(p.category);
  return [p.id, p.name, p.fabric, cat && cat.one, ...[cat, getEdit(p.edit), getHue(p.hue)].map(x => x ? x.name : ""), p.feeding ? "feeding" : "",
    ...p.tags, ...p.colors.map(c => c.name)].join(" ").toLowerCase();
};

const feedingLabel = id => { const f = FEEDING_OPTIONS.find(x => x.id === id); return f && id !== "none" ? f.label : null; };
const lineOptions = l => [l.product ? l.product.colors[l.colorIndex].name : l.color, l.size, l.length ? l.length + " length" : null, feedingLabel(l.feeding)].filter(Boolean).join(" · ");
const isPhone = s => /^[6-9]\d{9}$/.test(s);
const showPhone = p => "+91 " + p.slice(0, 5) + " " + p.slice(5);
/* "anu@gmial.com" -> "anu@gmail.com". Order updates go to this address, so a slip is worth catching. */
const MAIL_HOSTS = ["gmail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "icloud.com", "rediffmail.com"];
function emailFix(email) {
  const [name, host] = email.trim().toLowerCase().split("@");
  if (!name || !host || host.length < 5 || MAIL_HOSTS.includes(host)) return null;
  const distance = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const near = MAIL_HOSTS.find(h => distance(host, h) <= (h.length > 8 ? 2 : 1));
  // real services that happen to look similar
  return near && !["ymail.com", "mail.com", "email.com", "gmx.com", "fmail.com"].includes(host) ? `${name}@${near}` : null;
}
const isEmail = s => /^\S+@\S+\.\S+$/.test(s);
