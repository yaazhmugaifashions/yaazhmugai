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
    case "pause": return <svg {...p}><path d="M9 6v12M15 6v12" /></svg>;
    case "play": return <svg {...p}><path d="M8 5.500v13l10-6.500z" /></svg>;
    case "cash": return <svg {...p}><rect x="3" y="6.500" width="18" height="11" rx="1.500" /><circle cx="12" cy="12" r="2.500" /><path d="M6.500 12h.01M17.500 12h.01" /></svg>;
    case "ruler": return <svg {...p}><path d="M3 8.500h18v7H3zM7 8.500v3M11 8.500v4M15 8.500v3M19 8.500v0" /></svg>;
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
    case "mail": return <svg {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7.5 7.5 5.5 7.5-5.5" /></svg>;
    case "phone": return <svg {...p}><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 18h2" /></svg>;
    case "home": return <svg {...p}><path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-5.5H9V20H4.5a.5.5 0 0 1-.5-.5z" /></svg>;
    case "grid": return <svg {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></svg>;
    case "edit": return <svg {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>;
    case "chevron": return <svg {...p}><path d="m9 5 7 7-7 7" /></svg>;
    case "book": return <svg {...p}><path d="M12 6.5C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13" /></svg>;
    case "chat": return <svg {...p}><path d="M12 4c5 0 8.500 3.200 8.500 7.500S17 19 12 19c-1.200 0-2.300-.2-3.300-.5L4 20l1.300-3.700C4.100 15 3.500 13.300 3.500 11.500 3.500 7.200 7 4 12 4z" /></svg>;
    case "call": return <svg {...p}><path d="M6.500 4h3l1.500 4-2 1.500c1 2.300 2.700 4 5 5l1.500-2 4 1.500v3c0 1.100-.9 2-2 2C10.500 18.500 5 13 4.500 6c0-1.100.9-2 2-2z" /></svg>;
    case "download": return <svg {...p}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
    case "clock": return <svg {...p}><circle cx="12" cy="12" r="8.500" /><path d="M12 7v5l3.500 2" /></svg>;
    default: return null;
  }
}

/* The clothes hanger, with the name under it: one word, two capitals, YaazhMugai */
function Logo() {
  return (
    <Link to="/" className="logo" aria-label="YaazhMugai, home">
      <svg className="logo-mark" viewBox="0 0 40 26" aria-hidden="true">
        <path d="M3 23 Q10 12 20 10.5 Q30 12 37 23 Z M20 10.5 V8 Q20 6 22 5 Q25 3 22 1.5 Q18.500 .8 18 4" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="logo-word">YaazhMugai</span>
    </Link>
  );
}

const telOf = phone => "tel:" + String(phone).replace(/[^\d+]/g, "");

/* The strip at the top, with any coupon code in bold, and the phone number when there is one */
function Announcement() {
  const codes = PUBLIC_COUPONS.map(c => c.code);
  return (
    <div className="announce">
      {SETTINGS.announcement && <p>{SETTINGS.announcement.split(/([A-Z0-9]{3,})/).map((x, i) => codes.includes(x) ? <b key={i}>{x}</b> : x)}</p>}
      {SETTINGS.phone && <a className="announce-call" href={telOf(SETTINGS.phone)}><Icon name="call" size={15} />{SETTINGS.phone}</a>}
    </div>
  );
}

/* Every category in one place: the panel under "Categories", opened and closed by a click, with each one's kinds beneath it */
function CategoryMenu({ route }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => { setOpen(false); }, [route.path, shopLink(route.query)]);
  useEscape(() => setOpen(false), open);
  useEffect(() => {
    if (!open) return;
    const away = e => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const combo = comboPieces()[0];
  const on = route.path === "/shop" && !!route.query.cat;
  return (
    <div className={"cat-menu" + (open ? " is-open" : "")} ref={box}>
      <button className={"nav-btn" + (on ? " is-active" : "")} aria-expanded={open} aria-controls="cat-panel" onClick={() => setOpen(v => !v)}>
        Categories <Icon name="chevron" size={15} stroke={2} />
      </button>
      <div className="cat-panel" id="cat-panel" inert={open ? undefined : ""} onClick={e => e.target.closest("a") && setOpen(false)}>
        <div className="cat-grid">
          {CATEGORIES.map(c => {
            const pic = PRODUCTS.find(p => p.category === c.id && !p.gone);
            const kinds = kindsOf(c);
            return (
              <div key={c.id} className="cat-col">
                <Link to={shopLink({ cat: c.id })} className={"cat-card" + (route.query.cat === c.id && !kindFor(route.query) ? " is-on" : "")}>
                  {pic && <span className="frame"><ProductArt product={pic} colorIndex={startColor(pic)} /></span>}
                  <b>{c.name}</b>
                  {c.note && <span>{c.note}</span>}
                </Link>
                {kinds.length > 0 && (
                  <ul className="cat-kinds">
                    {kinds.map(k => <li key={k.id}><Link to={k.to} className={route.query.cat === c.id && (kindFor(route.query) || {}).id === k.id ? "is-on" : ""}>{k.name}</Link></li>)}
                  </ul>
                )}
              </div>
            );
          })}
          {combo && (
            <div className="cat-col">
              <Link to={COMBO_LINK} className={"cat-card" + (route.query.tag === "combo" ? " is-on" : "")}>
                <span className="frame"><ProductArt product={combo} colorIndex={startColor(combo)} /></span>
                <b>Combo offer</b>
                <span>{comboLabel()}</span>
              </Link>
            </div>
          )}
        </div>
        <div className="cat-foot">
          <Link to="/shop" className="link-arrow">All products <Icon name="arrow" size={16} /></Link>
          <Link to={shopLink({ tag: "new" })}>New arrivals</Link>
          <Link to={shopLink({ tag: "bestseller" })}>Bestsellers</Link>
        </div>
      </div>
    </div>
  );
}

function Header({ route }) {
  const { totals, state, openUi, closeUi, ui } = useStore();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { closeUi("menuOpen"); }, [route.path, shopLink(route.query)]);
  useLockScroll(ui.menuOpen);
  useEscape(() => closeUi("menuOpen"), ui.menuOpen);
  const closeMenu = useRef(null);
  useEffect(() => {
    if (!ui.menuOpen) return;
    const t = setTimeout(() => closeMenu.current && closeMenu.current.focus({ preventScroll: true }), 60); // once it can be seen
    return () => clearTimeout(t);
  }, [ui.menuOpen]);

  const combo = comboPieces().length > 0, comboOn = route.path === "/shop" && route.query.tag === "combo";
  const newIn = route.path === "/shop" && route.query.tag === "new" && !route.query.cat;
  return (
    <>
      {(SETTINGS.announcement || SETTINGS.phone) && <Announcement />}
      <header className={"header" + (scrolled ? " is-scrolled" : "")}>
        <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => openUi("menuOpen")}><Icon name="menu" /></button>
        <nav className="nav" aria-label="Main">
          <Link to="/" className={route.path === "/" ? "is-active" : ""}>Home</Link>
          <CategoryMenu route={route} />
          <Link to={shopLink({ tag: "new" })} className={newIn ? "is-active" : ""}>New arrivals</Link>
          {combo && <Link to={COMBO_LINK} className={comboOn ? "is-active" : ""}>Combo offer</Link>}
          <PageLink slug="contact" className={route.path === "/contact" ? "is-active" : ""}>Contact us</PageLink>
        </nav>
        <Logo />
        <div className="header-actions">
          <Link to="/about" className={"header-story" + (route.path === "/about" ? " is-active" : "")}>Our story</Link>
          <button className="icon-btn" aria-label="Search" onClick={() => openUi("searchOpen")}><Icon name="search" /></button>
          <Link to="/profile" className="icon-btn hide-xs" aria-label="Account"><Icon name="user" />{state.user && <span className="dot-online" />}</Link>
          <Link to="/wishlist" className="icon-btn hide-xs" aria-label={`Wishlist, ${state.wishlist.length} items`}>
            <Icon name="heart" />{state.wishlist.length > 0 && <span className="badge">{state.wishlist.length}</span>}
          </Link>
          <button className="icon-btn" aria-label={`Bag, ${totals.count} items`} onClick={() => openUi("cartOpen")}>
            <Icon name="bag" />{totals.count > 0 && <span className="badge" key={totals.count}>{totals.count}</span>}
          </button>
        </div>
      </header>

      <div className={"menu-scrim" + (ui.menuOpen ? " is-open" : "")} onClick={() => closeUi("menuOpen")} />
      <div className={"menu" + (ui.menuOpen ? " is-open" : "")} role="dialog" aria-modal="true" aria-label="Menu" inert={ui.menuOpen ? undefined : ""} onClick={e => e.target.closest("a") && closeUi("menuOpen")}>
        <div className="menu-top">
          <Logo />
          <button className="icon-btn" aria-label="Close menu" ref={closeMenu} onClick={() => closeUi("menuOpen")}><Icon name="close" /></button>
        </div>
        <Link to="/profile" className="menu-you">
          <i aria-hidden="true">{state.user ? initialsOf(state.user.name) : <Icon name="user" size={22} />}</i>
          <span><b>{state.user ? `Hello, ${state.user.name.split(" ")[0]}` : "Sign in or join"}</b>{state.user ? "Your orders, addresses and details" : "See your orders and save favourites"}</span>
          <Icon name="chevron" size={18} />
        </Link>
        <nav className="menu-shop" aria-label="Shop">
          <Link to="/" style={{ "--i": 0 }} className={route.path === "/" ? "is-on" : ""}>Home<Icon name="arrow" size={18} /></Link>
          <p className="menu-label" style={{ "--i": 1 }}>Categories</p>
          {CATEGORIES.map((c, i) => {
            const kinds = kindsOf(c);
            return (
              <div key={c.id} className="menu-cat" style={{ "--i": i + 2 }}>
                <Link to={shopLink({ cat: c.id })} className={route.query.cat === c.id && !kindFor(route.query) ? "is-on" : ""}>{c.name}<Icon name="arrow" size={18} /></Link>
                {kinds.length > 0 && <div className="menu-kinds">{kinds.map(k => <Link key={k.id} to={k.to} className={route.query.cat === c.id && (kindFor(route.query) || {}).id === k.id ? "is-on" : ""}>{k.short}</Link>)}</div>}
              </div>
            );
          })}
          {combo && <Link to={COMBO_LINK} style={{ "--i": CATEGORIES.length + 2 }} className={comboOn ? "is-on" : ""}>Combo offer<Icon name="arrow" size={18} /></Link>}
          <Link to={shopLink({ tag: "new" })} style={{ "--i": CATEGORIES.length + 3 }} className={newIn ? "is-on" : ""}>New arrivals<Icon name="arrow" size={18} /></Link>
        </nav>
        <nav className="menu-more" aria-label="More">
          <Link to="/wishlist"><Icon name="heart" />Wishlist{state.wishlist.length > 0 && <em>{state.wishlist.length}</em>}</Link>
          <Link to="/track"><Icon name="box" />Track an order</Link>
          <PageLink slug="about"><Icon name="book" />Our story</PageLink>
          <PageLink slug="contact"><Icon name="chat" />Contact us</PageLink>
          {SETTINGS.phone && <a className="menu-call" href={telOf(SETTINGS.phone)}><Icon name="call" /><span>Call us<b>{SETTINGS.phone}</b></span></a>}
        </nav>
      </div>
    </>
  );
}

function Footer() {
  const { state, dispatch, toast } = useStore();
  const [email, setEmail] = useState("");
  const submit = async e => {
    e.preventDefault();
    if (!isEmail(email)) return toast("Please enter a valid email");
    try {
      await api("POST", "/subscribe", { email });
      dispatch({ type: "newsletter/join" });
      setEmail("");
      toast("You're on the list");
    } catch (er) { toast(er.message); }
  };
  return (
    <footer className="footer">
      <div className="footer-top">
        <form className="footer-news" onSubmit={submit}>
          <h2>Be first to see new arrivals.</h2>
          {state.newsletter ? (
            <p className="footer-joined"><Icon name="check" /> You're on the list.</p>
          ) : (
            <div className="footer-field">
              <input type="email" placeholder="Your email" value={email} onChange={e => setEmail(e.target.value)} aria-label="Email" />
              <button type="submit">Sign up <Icon name="arrow" size={18} /></button>
            </div>
          )}
        </form>
        <div className="footer-links">
          <div>
            <h3>Shop</h3>
            {CATEGORIES.map(c => <Link key={c.id} to={`/shop?cat=${c.id}`}>{c.name}</Link>)}
            {comboPieces().length > 0 && <Link to={COMBO_LINK}>Combo offer</Link>}
            <Link to="/shop?tag=new">New arrivals</Link>
          </div>
          <div>
            <h3>Help</h3>
            <Link to="/track">Track an order</Link>
            <Link to="/help#fit">Size and fit</Link>
            <Link to="/help#care">Care guide</Link>
            <Link to="/help#faq">Common questions</Link>
            <PageLink slug="contact">Contact us</PageLink>
          </div>
          <div>
            <h3>YaazhMugai</h3>
            <PageLink slug="about">Our story</PageLink>
            {storePages(SETTINGS).filter(p => !["about", "contact"].includes(p.slug)).map(p => <PageLink key={p.slug} slug={p.slug}>{p.menu}</PageLink>)}
          </div>
        </div>
      </div>
      <address className="footer-reach">
        <a href={"mailto:" + SETTINGS.supportEmail}><Icon name="mail" /><span><b>Email</b>{SETTINGS.supportEmail}</span></a>
        {SETTINGS.phone && <a href={telOf(SETTINGS.phone)}><Icon name="call" /><span><b>Phone</b>{SETTINGS.phone}</span></a>}
        {SETTINGS.whatsapp && <a href={"https://wa.me/" + SETTINGS.whatsapp} target="_blank" rel="noreferrer"><Icon name="chat" /><span><b>WhatsApp</b>Message us</span></a>}
        {SETTINGS.instagram && <a href={"https://www.instagram.com/" + SETTINGS.instagram} target="_blank" rel="noreferrer"><Icon name="instagram" /><span><b>Instagram</b>@{SETTINGS.instagram}</span></a>}
        {SETTINGS.address && <div><Icon name="pin" /><span><b>Address</b>{SETTINGS.address}</span></div>}
        {SETTINGS.supportHours && <div><Icon name="clock" /><span><b>Hours</b>{SETTINGS.supportHours}</span></div>}
      </address>
      <p className="footer-word" aria-hidden="true">YaazhMugai</p>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} {SETTINGS.businessName || "YaazhMugai"}, Dharapuram{SETTINGS.gstin && `. GSTIN ${SETTINGS.gstin}`}</span>
        <ul aria-label="Ways to pay">{[...(SETTINGS.onlinePayment ? ["UPI", "Cards", "Net banking"] : []), ...(SETTINGS.codEnabled ? ["Cash on delivery"] : [])].map(x => <li key={x}>{x}</li>)}</ul>
      </div>
      <p className="footer-credit">Made with <span role="img" aria-label="love">🤍</span> by <a href="https://welqor.in" target="_blank" rel="noopener">Welqor Technologies</a></p>
    </footer>
  );
}

/* Columns of pieces that drift slowly past. Decoration: every piece is also in the shop. */
function PictureWall({ columns = 3, offset = 0, links = false, paused = false }) {
  const list = PRODUCTS.filter(p => !p.gone);
  if (!list.length) return null;
  // the same pieces twice in a row, so the loop has no visible end
  const cols = Array.from({ length: columns }, (_, c) => Array.from({ length: 5 }, (_, i) => list[(offset + c + i * columns) % list.length]));
  return (
    <div className={"wall" + (paused ? " is-paused" : "")} aria-hidden="true">
      {cols.map((col, c) => (
        <div className="wall-col" key={c}>
          {[...col, ...col].map((p, i) => links
            ? <Link key={i} to={`/product/${p.slug}`} tabIndex={-1} className="wall-item"><span className="frame"><ProductArt product={p} /></span><span className="wall-cap"><b>{p.name}</b>{formatINR(p.price)}</span></Link>
            : <span key={i} className="wall-item"><span className="frame"><ProductArt product={p} /></span></span>)}
        </div>
      ))}
    </div>
  );
}

/* The card used to sign in, set a password and track an order. `nudge` counts failed tries. */
function GateCard({ children, nudge = 0 }) {
  return (
    <div className="gate">
      <div className="gate-side"><PictureWall columns={2} /></div>
      <div className={"gate-card" + (nudge ? (nudge % 2 ? " nudge-a" : " nudge-b") : "")}>{children}</div>
      <div className="gate-side"><PictureWall columns={2} offset={11} /></div>
    </div>
  );
}

function Price({ p, large }) {
  return (
    <span className={"price" + (large ? " price--lg" : "")}>
      <b>{formatINR(p.price)}</b>
      {p.mrp && <><s>{formatINR(p.mrp)}</s><span className="price-off">{discountPct(p)}% off</span></>}
    </span>
  );
}

function Stars({ value, count }) {
  if (!count) return null;
  return (
    <span className="stars" aria-label={`${value} out of 5`}>
      <Icon name="star" size={14} /> {value.toFixed(1)}{count != null && <span className="muted"> ({count})</span>}
    </span>
  );
}

function ProductCard({ p }) {
  const { toggleWish, inWish, openUi } = useStore();
  const [color, setColor] = useState(() => startColor(p));
  const wished = inWish(p.id);
  const tag = p.gone ? "Sold out" : inCombo(p) ? comboLabel() : p.tags.includes("new") ? "New" : p.tags.includes("bestseller") ? "Bestseller" : null;
  return (
    <article className="card">
      <div className="card-media">
        <Link to={`/product/${p.slug}`} aria-label={p.name}>
          <ProductArt product={p} colorIndex={color} />
          {photosOf(p, color).length > 1 && <ProductArt product={p} colorIndex={color} shot={1} className="art--alt" />}
        </Link>
        {tag && <span className="chip">{tag}</span>}
        <button className={"wish-btn" + (wished ? " is-on" : "")} aria-pressed={wished} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} onClick={() => toggleWish(p)}>
          <Icon name={wished ? "heart-fill" : "heart"} size={18} />
        </button>
        {!p.gone && <button className="card-quick" onClick={() => openUi("quick", p)}><Icon name="plus" size={16} /> Quick add</button>}
      </div>
      <div className="card-body">
        <Link to={`/product/${p.slug}`} className="card-title">{p.name}</Link>
        <Price p={p} />
        <div className="card-row">
          <span className="card-fabric">{p.fabric}</span>
          <div className="swatches" role="radiogroup" aria-label="Colour">
            {p.colors.map((c, i) => (
              <button key={i} role="radio" aria-checked={color === i} aria-label={c.name} title={c.name} className={"swatch" + (color === i ? " is-on" : "")} style={{ "--c": c.hex }} onMouseEnter={() => setColor(i)} onFocus={() => setColor(i)} onClick={() => setColor(i)} />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

function QtyStepper({ value, onChange, small, max = 10 }) {
  return (
    <div className={"qty" + (small ? " qty--sm" : "")}>
      <button type="button" aria-label="Decrease" onClick={() => onChange(value - 1)} disabled={value <= 1}><Icon name="minus" size={14} /></button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label="Increase" onClick={() => onChange(value + 1)} disabled={value >= max}><Icon name="plus" size={14} /></button>
    </div>
  );
}

function FreeShipMeter({ subtotal }) {
  if (!SETTINGS.freeShippingAt) return null;
  const pct = Math.min(100, (subtotal / SETTINGS.freeShippingAt) * 100);
  const left = SETTINGS.freeShippingAt - subtotal;
  return (
    <div className="ship-meter">
      <p>{left > 0 ? <>You're <b>{formatINR(left)}</b> away from free shipping</> : <><Icon name="check" size={14} /> You've unlocked <b>free shipping</b></>}</p>
      <div className="ship-bar"><span style={{ width: pct + "%" }} /></div>
    </div>
  );
}

/* How far the bag is from the next set of 3. onGo: closes the bag when the link is followed. */
function ComboMeter({ onGo }) {
  const { totals: { combo } } = useStore();
  if (!combo.count) return null;
  const short = (COMBO_SIZE - combo.count % COMBO_SIZE) % COMBO_SIZE;
  if (!short && !combo.discount) return null; // these already cost less than the offer
  return (
    <div className="ship-meter combo-meter">
      <p>{short ? <span>{combo.discount > 0 && <>Combo offer applied. </>}Add <b>{short} more</b> from the <Link to={COMBO_LINK} onClick={onGo}>combo offer</Link> to get {comboLabel().replace(/^A/, "a")}</span>
        : <><Icon name="check" size={14} /> <span>Combo offer applied: you save <b>{formatINR(combo.discount)}</b></span></>}</p>
    </div>
  );
}

/* On a piece that is in the offer */
function ComboNote({ p, onGo }) {
  if (!inCombo(p)) return null;
  return <p className="combo-note"><Icon name="tag" size={18} /><span><b>{comboLabel()}</b> with other combo pieces</span><Link to={COMBO_LINK} onClick={onGo}>See them</Link></p>;
}

function CartDrawer() {
  const { ui, closeUi, totals, dispatch, state } = useStore();
  const open = ui.cartOpen;
  const close = useCallback(() => closeUi("cartOpen"), []);
  useLockScroll(open);
  useEscape(close, open);
  const suggestions = PRODUCTS.filter(p => !p.gone && !state.cart.some(l => l.id === p.id) && p.price < 2000).slice(0, 3);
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
            <div className="empty-icon" aria-hidden="true"><Icon name="bag" size={42} stroke={1.1} /></div>
            <h4>Your bag is empty</h4>
            <p className="muted">Anything you add will stay here until you're ready.</p>
            <Link to="/shop" className="btn btn--ink" onClick={close}>Start shopping</Link>
          </div>
        ) : (
          <>
            <FreeShipMeter subtotal={totals.subtotal} />
            <ComboMeter onGo={close} />
            <div className="drawer-lines">
              {totals.lines.map(l => (
                <div className="line" key={l.key}>
                  <Link to={`/product/${l.product.slug}`} className="line-img" onClick={close}><ProductArt product={l.product} colorIndex={l.colorIndex} /></Link>
                  <div className="line-info">
                    <Link to={`/product/${l.product.slug}`} onClick={close} className="line-name">{l.product.name}</Link>
                    <span className="muted small">{lineOptions(l)}</span>
                    <div className="line-row">
                      <QtyStepper small value={l.qty} max={l.left} onChange={q => dispatch({ type: "cart/qty", key: l.key, qty: q })} />
                      <b>{formatINR(l.lineTotal)}</b>
                    </div>
                    <StockNote l={l} />
                  </div>
                  <button className="line-remove" aria-label="Remove" onClick={() => dispatch({ type: "cart/remove", key: l.key })}><Icon name="close" size={16} /></button>
                </div>
              ))}
            </div>
            {suggestions.length > 0 && (
              <div className="drawer-suggest">
                <p className="label">Goes well with this</p>
                <div className="suggest-row">
                  {suggestions.map(p => <SuggestMini key={p.id} p={p} />)}
                </div>
              </div>
            )}
            <div className="drawer-foot">
              <div className="sum-row"><span>Subtotal</span><b>{formatINR(totals.subtotal)}</b></div>
              {totals.combo.discount > 0 && <div className="sum-row good"><span>Combo offer</span><b>−{formatINR(totals.combo.discount)}</b></div>}
              {totals.couponOff > 0 && <div className="sum-row good"><span>Coupon {state.coupon.code}</span><b>−{formatINR(totals.couponOff)}</b></div>}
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

/* Says so when a piece in the bag has sold out or run low since it was added */
function StockNote({ l }) {
  if (l.left >= l.qty) return null;
  return <span className="err small">{l.left ? `Only ${l.left} left. Please lower the quantity.` : "Sold out. Please remove it."}</span>;
}

function SuggestMini({ p }) {
  const { openUi, closeUi } = useStore();
  return (
    <div className="suggest">
      <div className="suggest-img"><ProductArt product={p} /></div>
      <span className="small">{p.name}</span>
      <span className="small muted">{formatINR(p.price)}</span>
      <button className="link-btn small" onClick={() => { closeUi("cartOpen"); openUi("quick", p); }}>+ Add</button>
    </div>
  );
}

/* Search looks through names, fabrics, categories and product codes (see searchText). A code typed in full opens its page. */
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
  const exact = term && byCode(term);
  const results = term.length < 1 ? [] : exact ? [exact] : PRODUCTS.filter(p => searchText(p).includes(term)).slice(0, 8);
  const go = to => { close(); navigate(to); };
  const submit = () => { if (exact) go(`/product/${exact.slug}`); else if (term) go(shopLink({ q: q.trim() })); };
  const sample = PRODUCTS.find(p => !p.gone) || PRODUCTS[0];
  return (
    <div className={"search" + (open ? " is-open" : "")} aria-hidden={!open} inert={open ? undefined : ""}>
      <div className="search-inner container">
        <form className="search-bar" role="search" onSubmit={e => { e.preventDefault(); submit(); }}>
          <Icon name="search" size={26} />
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Search maxi, kurtis or a product code" aria-label="Search by name, category or product code" enterKeyHint="search" />
          <button type="button" className="icon-btn" aria-label="Close search" onClick={close}><Icon name="close" size={24} /></button>
        </form>
        {!term && (
          <div className="search-hints">
            <div>
              <p className="label">Popular</p>
              {["Maxi", "Kurtis"].map(x => <button key={x} className="search-word" onClick={() => setQ(x)}>{x}</button>)}
            </div>
            {sample && (
              <div>
                <p className="label">Have a product code?</p>
                <p className="search-code">Type it in full, like <button className="search-word" onClick={() => setQ(sample.id)}>{sample.id}</button>, to go straight to that piece. You'll find the code on every product page.</p>
              </div>
            )}
          </div>
        )}
        {term && (
          <div className="search-results">
            <p className="label">{exact ? `Product code ${exact.id}` : results.length ? `${results.length} result${results.length > 1 ? "s" : ""}` : "No matches. Try “maxi”, “kurti” or a product code like " + sample.id}</p>
            <div className="search-grid">
              {results.map(p => (
                <button key={p.id} className="search-item" onClick={() => go(`/product/${p.slug}`)}>
                  <div className="search-item-img"><ProductArt product={p} /></div>
                  <div><b>{p.name}</b><span className="muted small">{p.id} · {p.fabric}</span><span className="small">{formatINR(p.price)}</span></div>
                </button>
              ))}
            </div>
            {results.length > 0 && !exact && <button className="btn btn--ghost" onClick={submit}>See all results <Icon name="arrow" size={16} /></button>}
          </div>
        )}
      </div>
    </div>
  );
}

function SizePicker({ product, value, onChange, isOut = s => product.soldOut.includes(s) }) {
  return (
    <div className="sizes" role="radiogroup" aria-label="Size">
      {product.sizes.map(s => {
        const out = isOut(s);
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

/* feedingChoice false leaves the zip out (Quick add); the piece is then added without one */
function ProductOptions({ product, length, setLength, feeding, setFeeding, compact, feedingChoice = true }) {
  return (
    <>
      {product.lengths && (
        <>
          <div className="opt-label">Length <b>{length}</b>{!compact && <span className="muted small">shoulder to hem</span>}</div>
          <div className="tape" role="radiogroup" aria-label="Length">
            {product.lengths.map(l => <button key={l} role="radio" aria-checked={length === l} className={length === l ? "is-on" : ""} onClick={() => setLength(l)}>{l}</button>)}
          </div>
        </>
      )}
      {product.feeding && feedingChoice && (
        <>
          <div className="opt-label">Feeding-friendly <span className="muted small">same price</span></div>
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
  useEffect(() => { setColor(p ? startColor(p) : 0); setErr(false); setFeeding("none"); setLength(p ? startLength(p) : null); setSize(p && p.sizes.length === 1 ? p.sizes[0] : null); }, [p]);
  if (!p) return null;
  const isOut = s => !stockOf(p, color, s, length, feeding);
  const add = () => { if (!size || isOut(size)) return setErr(true); if (addToCart(p, size, color, 1, { feeding, length })) close(); };
  return (
    <div className="modal is-open" role="dialog" aria-modal="true" aria-label={`Quick view: ${p.name}`}>
      <div className="modal-scrim" onClick={close} />
      <div className="modal-panel quick">
        <button className="icon-btn modal-close" aria-label="Close" onClick={close}><Icon name="close" /></button>
        <div className="quick-media"><ProductArt product={p} colorIndex={color} /></div>
        <div className="quick-info">
          <h3>{p.name}</h3>
          <Stars value={p.rating} count={p.reviews} />
          <Price p={p} large />
          <ComboNote p={p} onGo={close} />
          <p className="muted">{p.description}</p>
          <div className="opt-label">Colour <b>{p.colors[color].name}</b></div>
          <div className="swatches swatches--lg">
            {p.colors.map((c, i) => <button key={i} aria-label={c.name} className={"swatch" + (color === i ? " is-on" : "")} style={{ "--c": c.hex }} onClick={() => setColor(i)} />)}
          </div>
          <div className="opt-label">Size {err && <span className="err">Please choose a size</span>}</div>
          <SizePicker product={p} value={isOut(size) ? null : size} isOut={isOut} onChange={s => { setSize(s); setErr(false); }} />
          <ProductOptions product={p} length={length} setLength={setLength} feeding={feeding} setFeeding={setFeeding} compact feedingChoice={false} />
          <div className="quick-actions">
            <button className="btn btn--ink btn--grow" disabled={p.gone} onClick={add}><Icon name="bag" size={18} /> {p.gone ? "Sold out" : "Add to bag"}</button>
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

function SectionHead({ title, note, action }) {
  return (
    <div className="section-head">
      <div><h2>{title}</h2>{note && <p>{note}</p>}</div>
      {action}
    </div>
  );
}

/* Horizontal row of products */
function Rail({ title, note, products, to }) {
  const ref = useRef(null);
  const scroll = dir => { const el = ref.current; el.scrollBy({ left: dir * el.clientWidth * 0.75, behavior: "smooth" }); };
  return (
    <section className="section">
      <div className="pad">
        <SectionHead title={title} note={note} action={
          <div className="rail-ctrl">
            {to && <Link to={to} className="link-arrow">View all</Link>}
            <button className="round-btn" aria-label="Scroll left" onClick={() => scroll(-1)}><Icon name="arrow-left" /></button>
            <button className="round-btn" aria-label="Scroll right" onClick={() => scroll(1)}><Icon name="arrow" /></button>
          </div>
        } />
      </div>
      <div className="rail" ref={ref}>{products.map(p => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  );
}

function EmptyState({ icon, title, text, cta }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true"><Icon name={icon} size={44} stroke={1.1} /></div>
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      {cta}
    </div>
  );
}
