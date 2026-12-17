/* ------------------------------------------------------------------
   Shared UI: icons, header, footer, product card, cart drawer,
   search overlay, quick view, toasts.
------------------------------------------------------------------- */

function Icon({ name, size = 20, stroke = 1.6 }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: stroke, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  switch (name) {
    case "bag": return <svg {...p}><path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>;
    case "heart": return <svg {...p}><path d="M12 20s-7-4.4-8.6-9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.6 11C19 15.6 12 20 12 20z" /></svg>;
    case "heart-fill": return <svg {...p} fill="currentColor"><path d="M12 20s-7-4.4-8.6-9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.6 11C19 15.6 12 20 12 20z" /></svg>;
    case "user": return <svg {...p}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20.5c1.4-3.8 4.3-5.5 7.5-5.5s6.1 1.7 7.5 5.5" /></svg>;
    case "search": return <svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>;
    case "close": return <svg {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>;
    case "menu": return <svg {...p}><path d="M4 7h16M4 12h10M4 17h16" /></svg>;
    case "arrow": return <svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case "arrow-left": return <svg {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
    case "plus": return <svg {...p}><path d="M12 5v14M5 12h14" /></svg>;
    case "minus": return <svg {...p}><path d="M5 12h14" /></svg>;
    case "star": return <svg {...p} fill="currentColor" stroke="none"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" /></svg>;
    case "truck": return <svg {...p}><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></svg>;
    case "return": return <svg {...p}><path d="M4 9h11a5 5 0 0 1 0 10H8" /><path d="M8 5 4 9l4 4" /></svg>;
    case "leaf": return <svg {...p}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" /><path d="M5 19 13 11" /></svg>;
    case "hand": return <svg {...p}><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6.5 7-2.7 0-4.3-1.3-5.6-3.4L3.4 13a1.5 1.5 0 0 1 2.4-1.7L8 13.5" /></svg>;
    case "eye": return <svg {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>;
    case "check": return <svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
    case "trash": return <svg {...p}><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /></svg>;
    case "box": return <svg {...p}><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /></svg>;
    case "pin": return <svg {...p}><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>;
    case "logout": return <svg {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" /></svg>;
    case "filter": return <svg {...p}><path d="M4 6h16M7 12h10M10 18h4" /></svg>;
    case "tag": return <svg {...p}><path d="M3.5 12.5V4h8.5l8.5 8.5-8.5 8.5z" /><circle cx="8" cy="8.5" r="1.4" /></svg>;
    case "sparkle": return <svg {...p}><path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z" /></svg>;
    case "instagram": return <svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".8" fill="currentColor" /></svg>;
    case "edit": return <svg {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>;
    default: return null;
  }
}

function Logo({ light }) {
  return (
    <Link to="/" className={"logo" + (light ? " logo--light" : "")} aria-label="Yaazhmugai home">
      <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 4c6 8 9 16 0 32C11 20 14 12 20 4z" fill="currentColor" opacity=".9" />
        <path d="M20 10v22M16 14v14M24 14v14" stroke="var(--paper)" strokeWidth="1" opacity=".8" />
      </svg>
      <span className="logo-text">
        <span className="logo-en">Yaazhmugai</span>
        <span className="logo-ta">யாழ்முகை</span>
      </span>
    </Link>
  );
}

const NAV = [
  { to: "/shop", label: "Shop All" },
  { to: "/shop?cat=maxi-dresses", label: "Maxi" },
  { to: "/shop?cat=salwar-sets", label: "Salwar Sets" },
  { to: "/shop?cat=short-kurtis", label: "Kurtis" },
  { to: "/shop?cat=co-ords", label: "Co-ords" },
  { to: "/shop?tag=festive", label: "Festive" },
  { to: "/story", label: "Our Story" },
];

function AnnouncementBar() {
  const msgs = [
    "Free shipping across India above ₹2,999",
    "Use FIRSTBUD for 15% off your first order",
    "Sizes XS to 2XL · custom lengths · feeding-friendly zips",
    "Easy 7-day returns · COD available",
    "Made to your preference in Coimbatore"
  ];
  return (
    <div className="announce" role="region" aria-label="Announcements">
      <div className="announce-track">
        {[...msgs, ...msgs].map((m, i) => <span key={i}><Icon name="sparkle" size={12} /> {m}</span>)}
      </div>
    </div>
  );
}

function Header({ route }) {
  const { totals, state, openUi, closeUi, ui } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const isHome = route.path === "/";
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { closeUi("menuOpen"); }, [route.path, route.query.cat, route.query.tag]);
  useLockScroll(ui.menuOpen);

  const isActive = to => {
    const [p, q] = to.split("?");
    if (p !== route.path) return false;
    if (!q) return !route.query.cat && !route.query.tag && !route.query.land;
    const [k, v] = q.split("=");
    return route.query[k] === v;
  };

  return (
    <>
      <AnnouncementBar />
      <header className={"header" + (scrolled ? " is-scrolled" : "") + (isHome && !scrolled ? " is-over" : "")}>
        <div className="header-inner">
          <button className="icon-btn only-mobile" aria-label="Open menu" onClick={() => openUi("menuOpen")}><Icon name="menu" /></button>
          <Logo />
          <nav className="nav" aria-label="Main">
            {NAV.map(n => <Link key={n.to} to={n.to} className={"nav-link" + (isActive(n.to) ? " is-active" : "")}>{n.label}</Link>)}
          </nav>
          <div className="header-actions">
            <button className="icon-btn" aria-label="Search" onClick={() => openUi("searchOpen")}><Icon name="search" /></button>
            <Link to="/profile" className="icon-btn hide-xs" aria-label="Profile"><Icon name="user" />{state.user && <span className="dot-online" />}</Link>
            <Link to="/wishlist" className="icon-btn" aria-label={`Wishlist, ${state.wishlist.length} items`}>
              <Icon name="heart" />{state.wishlist.length > 0 && <span className="badge">{state.wishlist.length}</span>}
            </Link>
            <button className="icon-btn" aria-label={`Bag, ${totals.count} items`} onClick={() => openUi("cartOpen")}>
              <Icon name="bag" />{totals.count > 0 && <span className="badge badge--accent" key={totals.count}>{totals.count}</span>}
            </button>
          </div>
        </div>
      </header>

      <div className={"mobile-menu" + (ui.menuOpen ? " is-open" : "")} aria-hidden={!ui.menuOpen}>
        <div className="mobile-menu-top">
          <Logo />
          <button className="icon-btn" aria-label="Close menu" onClick={() => closeUi("menuOpen")}><Icon name="close" /></button>
        </div>
        <nav className="mobile-nav">
          {NAV.map((n, i) => <Link key={n.to} to={n.to} style={{ "--i": i }}>{n.label}<Icon name="arrow" size={18} /></Link>)}
          <Link to="/profile" style={{ "--i": NAV.length }}>{state.user ? "My Account" : "Sign in"}<Icon name="arrow" size={18} /></Link>
        </nav>
        <p className="mobile-menu-foot ta">யாழின் இசை போல் — like the music of the yaazh</p>
      </div>
    </>
  );
}

function Footer() {
  const { state, dispatch, toast } = useStore();
  const [email, setEmail] = useState("");
  const submit = e => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Please enter a valid email");
    dispatch({ type: "newsletter/join" });
    setEmail("");
    toast("Welcome to the circle — your code FIRSTBUD is ready");
  };
  return (
    <footer className="footer">
      <div className="footer-strings" aria-hidden="true">{Array.from({ length: 7 }).map((_, i) => <span key={i} style={{ "--i": i }} />)}</div>
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo light />
          <p>A women's clothing house from Coimbatore. Maxis, salwar sets and kurtis made to your size, your length and your life — inspired by the five landscapes of Sangam poetry.</p>
          <div className="footer-social">
            <a href="#/" aria-label="Instagram" onClick={e => e.preventDefault()}><Icon name="instagram" /></a>
            <span>@yaazhmugai</span>
          </div>
        </div>
        <div>
          <h4>Shop</h4>
          {CATEGORIES.map(c => <Link key={c.id} to={`/shop?cat=${c.id}`}>{c.name}</Link>)}
        </div>
        <div>
          <h4>Chapters</h4>
          {LANDSCAPES.map(l => <Link key={l.id} to={`/shop?land=${l.id}`}>{l.name} <em>{l.land}</em></Link>)}
        </div>
        <div>
          <h4>Help</h4>
          <Link to="/profile">My Account</Link>
          <Link to="/profile?tab=orders">Track Order</Link>
          <Link to="/story">Our Weavers</Link>
          <Link to="/story#fit">Fit & Customisation</Link>
          <Link to="/story#care">Care Guide</Link>
          <Link to="/story#faq">Shipping & Returns</Link>
        </div>
        <form className="footer-news" onSubmit={submit}>
          <h4>The Mugai Letter</h4>
          {state.newsletter ? (
            <p className="footer-joined"><Icon name="check" /> You're on the list. Watch for new chapters.</p>
          ) : (
            <>
              <p>New chapters, weaver stories and early access. Once a fortnight, never more.</p>
              <div className="field-inline">
                <input type="email" placeholder="you@email.com" value={email} onChange={e => setEmail(e.target.value)} aria-label="Email" />
                <button className="btn btn--sun" type="submit">Join</button>
              </div>
            </>
          )}
        </form>
      </div>
      <div className="footer-giant" aria-hidden="true">yaazhmugai</div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Yaazhmugai. Handwoven in Tamil Nadu.</span>
        <span>Demo store · Prices in INR · No real orders are placed</span>
      </div>
    </footer>
  );
}

function Price({ p, large }) {
  return (
    <span className={"price" + (large ? " price--lg" : "")}>
      <span className="price-now">{formatINR(p.price)}</span>
      {p.mrp && <><s className="price-mrp">{formatINR(p.mrp)}</s><span className="price-off">{discountPct(p)}% off</span></>}
    </span>
  );
}

function Stars({ value, count }) {
  return (
    <span className="stars" aria-label={`${value} out of 5`}>
      <Icon name="star" size={13} /> {value.toFixed(1)}{count != null && <span className="muted"> ({count})</span>}
    </span>
  );
}

function ProductCard({ p, index = 0 }) {
  const { toggleWish, inWish, openUi } = useStore();
  const [color, setColor] = useState(0);
  const wished = inWish(p.id);
  const tag = p.tags.includes("new") ? "New" : p.tags.includes("bestseller") ? "Bestseller" : p.tags.includes("festive") ? "Festive" : null;
  return (
    <article className="card" data-reveal style={{ "--d": (index % 4) * 70 + "ms" }}>
      <div className="card-media">
        <Link to={`/product/${p.slug}`} className="card-img" aria-label={p.name}>
          <ProductArt product={p} colorIndex={color} view="front" className="card-art card-art--a" />
          <ProductArt product={p} colorIndex={color} view="detail" className="card-art card-art--b" />
        </Link>
        {tag && <span className={"chip chip--" + tag.toLowerCase()}>{tag}</span>}
        <button className={"wish-btn" + (wished ? " is-on" : "")} aria-pressed={wished} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} onClick={() => toggleWish(p)}>
          <Icon name={wished ? "heart-fill" : "heart"} size={18} />
        </button>
        <button className="card-quick" onClick={() => openUi("quick", p)}><Icon name="eye" size={16} /> Quick view</button>
      </div>
      <div className="card-body">
        <div className="card-row">
          <span className="card-land">{getLand(p.landscape).name} · {getCat(p.category).name}</span>
          <Stars value={p.rating} />
        </div>
        <Link to={`/product/${p.slug}`} className="card-title">{p.name} <span className="ta">{p.tamil}</span></Link>
        <div className="card-row">
          <Price p={p} />
          <div className="swatches" role="radiogroup" aria-label="Colour">
            {p.colors.map((c, i) => (
              <button key={i} role="radio" aria-checked={color === i} aria-label={c.name} className={"swatch" + (color === i ? " is-on" : "")} style={{ "--c": c.hex }} onMouseEnter={() => setColor(i)} onFocus={() => setColor(i)} onClick={() => setColor(i)} />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

function QtyStepper({ value, onChange, small }) {
  return (
    <div className={"qty" + (small ? " qty--sm" : "")}>
      <button aria-label="Decrease" onClick={() => onChange(value - 1)} disabled={value <= 1}><Icon name="minus" size={14} /></button>
      <span aria-live="polite">{value}</span>
      <button aria-label="Increase" onClick={() => onChange(value + 1)} disabled={value >= 10}><Icon name="plus" size={14} /></button>
    </div>
  );
}

function FreeShipMeter({ subtotal }) {
  const pct = Math.min(100, (subtotal / FREE_SHIPPING_AT) * 100);
  const left = FREE_SHIPPING_AT - subtotal;
  return (
    <div className="ship-meter">
      <p>{left > 0 ? <>You're <b>{formatINR(left)}</b> away from free shipping</> : <><Icon name="check" size={14} /> You've unlocked <b>free shipping</b></>}</p>
      <div className="ship-bar"><span style={{ width: pct + "%" }} /><i style={{ left: pct + "%" }}><Icon name="truck" size={14} /></i></div>
    </div>
  );
}

function CartDrawer() {
  const { ui, closeUi, totals, dispatch, state } = useStore();
  const open = ui.cartOpen;
  const close = useCallback(() => closeUi("cartOpen"), []);
  useLockScroll(open);
  useEscape(close, open);
  const suggestions = PRODUCTS.filter(p => !state.cart.some(l => l.id === p.id) && p.price < 2000).slice(0, 3);
  return (
    <div className={"drawer" + (open ? " is-open" : "")} aria-hidden={!open}>
      <div className="drawer-scrim" onClick={close} />
      <aside className="drawer-panel" role="dialog" aria-label="Shopping bag" aria-modal="true">
        <div className="drawer-head">
          <h3>Your Bag <span className="muted">({totals.count})</span></h3>
          <button className="icon-btn" aria-label="Close bag" onClick={close}><Icon name="close" /></button>
        </div>
        {totals.lines.length === 0 ? (
          <div className="drawer-empty">
            <div className="empty-bud" aria-hidden="true"><Icon name="bag" size={42} stroke={1.1} /></div>
            <h4>Your bag is waiting to bloom</h4>
            <p className="muted">Add something you love — we'll keep it safe here.</p>
            <Link to="/shop" className="btn btn--ink" onClick={close}>Explore the collection</Link>
          </div>
        ) : (
          <>
            <FreeShipMeter subtotal={totals.subtotal} />
            <div className="drawer-lines">
              {totals.lines.map(l => (
                <div className="line" key={l.key}>
                  <Link to={`/product/${l.product.slug}`} className="line-img" onClick={close}><ProductArt product={l.product} colorIndex={l.colorIndex} /></Link>
                  <div className="line-info">
                    <Link to={`/product/${l.product.slug}`} onClick={close} className="line-name">{l.product.name}</Link>
                    <span className="muted small">{lineOptions(l)}</span>
                    <div className="line-row">
                      <QtyStepper small value={l.qty} onChange={q => dispatch({ type: "cart/qty", key: l.key, qty: q })} />
                      <b>{formatINR(l.lineTotal)}</b>
                    </div>
                  </div>
                  <button className="line-remove" aria-label="Remove" onClick={() => dispatch({ type: "cart/remove", key: l.key })}><Icon name="close" size={16} /></button>
                </div>
              ))}
            </div>
            {suggestions.length > 0 && (
              <div className="drawer-suggest">
                <p className="eyebrow">Complete the look</p>
                <div className="suggest-row">
                  {suggestions.map(p => <SuggestMini key={p.id} p={p} />)}
                </div>
              </div>
            )}
            <div className="drawer-foot">
              <div className="sum-row"><span>Subtotal</span><b>{formatINR(totals.subtotal)}</b></div>
              {totals.discount > 0 && <div className="sum-row good"><span>Coupon {state.coupon}</span><b>−{formatINR(totals.discount)}</b></div>}
              <p className="muted small">Taxes included. Shipping & coupons at checkout.</p>
              <div className="drawer-btns">
                <Link to="/cart" className="btn btn--ghost" onClick={close}>View bag</Link>
                <Link to="/checkout" className="btn btn--ink" onClick={close}>Checkout · {formatINR(totals.total)}</Link>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function SuggestMini({ p }) {
  const { addToCart } = useStore();
  return (
    <div className="suggest">
      <div className="suggest-img"><ProductArt product={p} /></div>
      <span className="small">{p.name}</span>
      <span className="small muted">{formatINR(p.price)}</span>
      <button className="link-btn small" onClick={() => addToCart(p, p.sizes.includes("M") ? "M" : p.sizes[0])}>+ Add</button>
    </div>
  );
}

function SearchOverlay() {
  const { ui, closeUi } = useStore();
  const [q, setQ] = useState("");
  const input = useRef(null);
  const open = ui.searchOpen;
  const close = useCallback(() => { closeUi("searchOpen"); }, []);
  useLockScroll(open);
  useEscape(close, open);
  useEffect(() => { if (open) setTimeout(() => input.current && input.current.focus(), 80); else setQ(""); }, [open]);
  const term = q.trim().toLowerCase();
  const results = term.length < 1 ? [] : PRODUCTS.filter(p =>
    [p.name, p.tamil, p.fabric, getCat(p.category).name, getLand(p.landscape).name, getLand(p.landscape).land, ...p.colors.map(c => c.name)]
      .join(" ").toLowerCase().includes(term)
  ).slice(0, 8);
  const go = to => { close(); navigate(to); };
  return (
    <div className={"search" + (open ? " is-open" : "")} aria-hidden={!open}>
      <div className="search-inner container">
        <div className="search-bar">
          <Icon name="search" size={26} />
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Search sarees, linen, Kurinji, indigo…" aria-label="Search products"
            onKeyDown={e => { if (e.key === "Enter" && term) go(`/shop?q=${encodeURIComponent(q.trim())}`); }} />
          <button className="icon-btn" aria-label="Close search" onClick={close}><Icon name="close" size={24} /></button>
        </div>
        {!term && (
          <div className="search-hints">
            <p className="eyebrow">Popular right now</p>
            <div className="pill-row">
              {["Kanchi silk", "Linen co-ord", "Mulmul", "Festive", "Indigo", "Ajrakh", "Dupatta"].map(s => (
                <button key={s} className="pill" onClick={() => setQ(s)}>{s}</button>
              ))}
            </div>
            <p className="eyebrow" style={{ marginTop: 32 }}>Browse by landscape</p>
            <div className="search-lands">
              {LANDSCAPES.map(l => (
                <button key={l.id} className="search-land" onClick={() => go(`/shop?land=${l.id}`)}>
                  <LandscapeArt id={l.id} />
                  <span>{l.name}<em>{l.land}</em></span>
                </button>
              ))}
            </div>
          </div>
        )}
        {term && (
          <div className="search-results">
            <p className="eyebrow">{results.length ? `${results.length} result${results.length > 1 ? "s" : ""}` : "No matches — try “silk” or “linen”"}</p>
            <div className="search-grid">
              {results.map(p => (
                <button key={p.id} className="search-item" onClick={() => go(`/product/${p.slug}`)}>
                  <div className="search-item-img"><ProductArt product={p} /></div>
                  <div><b>{p.name}</b><span className="muted small">{p.fabric}</span><span className="small">{formatINR(p.price)}</span></div>
                </button>
              ))}
            </div>
            {results.length > 0 && <button className="btn btn--ghost" onClick={() => go(`/shop?q=${encodeURIComponent(q.trim())}`)}>See all results <Icon name="arrow" size={16} /></button>}
          </div>
        )}
      </div>
    </div>
  );
}

function SizePicker({ product, value, onChange }) {
  return (
    <div className="sizes" role="radiogroup" aria-label="Size">
      {product.sizes.map(s => {
        const out = product.soldOut.includes(s);
        return (
          <button key={s} role="radio" aria-checked={value === s} disabled={out}
            className={"size" + (value === s ? " is-on" : "") + (out ? " is-out" : "")} onClick={() => onChange(s)}>
            {s}
          </button>
        );
      })}
    </div>
  );
}

function ProductOptions({ product, length, setLength, feeding, setFeeding, compact }) {
  return (
    <>
      {product.lengths && (
        <>
          <div className="opt-label">Length <b>{length}</b>{!compact && <span className="muted small">shoulder to hem</span>}</div>
          <div className="sizes sizes--sm" role="radiogroup" aria-label="Length">
            {product.lengths.map(l => <button key={l} role="radio" aria-checked={length === l} className={"size" + (length === l ? " is-on" : "")} onClick={() => setLength(l)}>{l}</button>)}
          </div>
        </>
      )}
      {product.feeding && (
        <>
          <div className="opt-label">Feeding-friendly <span className="muted small">for new mothers</span></div>
          <div className="feed-opts" role="radiogroup" aria-label="Feeding option">
            {FEEDING_OPTIONS.map(f => (
              <button key={f.id} role="radio" aria-checked={feeding === f.id} className={"feed-opt" + (feeding === f.id ? " is-on" : "")} onClick={() => setFeeding(f.id)}>
                <b>{f.label}</b>{!compact && <span>{f.note}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function QuickView() {
  const { ui, closeUi, addToCart, toggleWish, inWish } = useStore();
  const p = ui.quick;
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(null);
  const [err, setErr] = useState(false);
  const [feeding, setFeeding] = useState("none");
  const [length, setLength] = useState(null);
  const close = useCallback(() => closeUi("quick"), []);
  useLockScroll(!!p);
  useEscape(close, !!p);
  useEffect(() => { setColor(0); setErr(false); setFeeding("none"); setLength(p && p.lengths ? '54"' : null); setSize(p && p.sizes.length === 1 ? p.sizes[0] : null); }, [p]);
  if (!p) return null;
  const add = () => { if (!size) return setErr(true); addToCart(p, size, color, 1, { feeding: p.feeding ? feeding : null, length }); close(); };
  return (
    <div className="modal is-open" role="dialog" aria-modal="true" aria-label={`Quick view: ${p.name}`}>
      <div className="modal-scrim" onClick={close} />
      <div className="modal-panel quick">
        <button className="icon-btn modal-close" aria-label="Close" onClick={close}><Icon name="close" /></button>
        <div className="quick-media"><ProductArt product={p} colorIndex={color} /></div>
        <div className="quick-info">
          <span className="eyebrow">{getLand(p.landscape).name} · {getLand(p.landscape).land}</span>
          <h3>{p.name}</h3>
          <p className="ta muted">{p.tamil}</p>
          <Stars value={p.rating} count={p.reviews} />
          <Price p={p} large />
          <p className="muted">{p.description}</p>
          <div className="opt-label">Colour <b>{p.colors[color].name}</b></div>
          <div className="swatches swatches--lg">
            {p.colors.map((c, i) => <button key={i} aria-label={c.name} className={"swatch" + (color === i ? " is-on" : "")} style={{ "--c": c.hex }} onClick={() => setColor(i)} />)}
          </div>
          <div className="opt-label">Size {err && <span className="err">Please choose a size</span>}</div>
          <SizePicker product={p} value={size} onChange={s => { setSize(s); setErr(false); }} />
          <ProductOptions product={p} length={length} setLength={setLength} feeding={feeding} setFeeding={setFeeding} compact />
          <div className="quick-actions">
            <button className="btn btn--ink btn--grow" onClick={add}><Icon name="bag" size={18} /> Add to bag</button>
            <button className={"btn btn--icon" + (inWish(p.id) ? " is-on" : "")} aria-label="Wishlist" onClick={() => toggleWish(p)}><Icon name={inWish(p.id) ? "heart-fill" : "heart"} /></button>
          </div>
          <Link to={`/product/${p.slug}`} className="link-arrow" onClick={close}>View full details <Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </div>
  );
}

function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map(t => (
        <div className="toast" key={t.id}>
          {t.art && <div className="toast-img"><ProductArt product={t.art.product} colorIndex={t.art.colorIndex} /></div>}
          <span>{t.text}</span>
          {t.action && <button onClick={t.onAction}>{t.action}</button>}
        </div>
      ))}
    </div>
  );
}

function Breadcrumbs({ items }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={i}>{it.to ? <Link to={it.to}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}{i < items.length - 1 && <i>/</i>}</span>
      ))}
    </nav>
  );
}

function SectionHead({ eyebrow, title, tamil, action, align }) {
  return (
    <div className={"section-head" + (align === "center" ? " section-head--center" : "")} data-reveal>
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}{tamil && <span className="ta h-ta">{tamil}</span>}</h2>
      </div>
      {action}
    </div>
  );
}

function EmptyState({ icon, title, text, cta }) {
  return (
    <div className="empty" data-reveal>
      <div className="empty-bud" aria-hidden="true"><Icon name={icon} size={44} stroke={1.1} /></div>
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      {cta}
    </div>
  );
}
