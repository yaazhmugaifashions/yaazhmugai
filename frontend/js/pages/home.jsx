/* ------------------------------------------------------------------
   Landing page
------------------------------------------------------------------- */

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- Opening ----------------
   One picture at a time. The days are the occasions set in the admin panel, the featured one
   first; picking one changes the picture and where the button leads. */
function Hero() {
  const days = EDITS.map(e => ({ e, n: PRODUCTS.filter(p => p.edit === e.id && !p.gone).length })).filter(d => d.n)
    .sort((a, b) => (b.e.id === SETTINGS.featureOccasion) - (a.e.id === SETTINGS.featureOccasion));
  const [[on, before], setOn] = useState([0, null]);
  const [paused, setPaused] = useState(false);
  const stage = useRef(null);
  const pick = i => setOn(([now, b]) => i === now ? [now, b] : [i, now]);
  // the next picture is ready before it is asked for
  useEffect(() => { days.forEach(d => { const [src] = photosOf(d.e.looks[0], startColor(d.e.looks[0])); if (src) new Image().src = src; }); }, []);
  if (!days.length) return null;
  const { e, n } = days[on] || days[0];
  const featured = e.id === SETTINGS.featureOccasion;
  const lean = ev => { // the picture leans a little towards the pointer
    if (ev.pointerType !== "mouse" || calm()) return;
    const r = ev.currentTarget.getBoundingClientRect();
    stage.current.style.setProperty("--x", ((ev.clientX - r.left) / r.width - .5).toFixed(3));
    stage.current.style.setProperty("--y", ((ev.clientY - r.top) / r.height - .5).toFixed(3));
  };
  const picture = (i, name) => <span key={days[i].e.id + name} className={"hero-pic " + name}><ProductArt product={days[i].e.looks[0]} colorIndex={startColor(days[i].e.looks[0])} /></span>;
  return (
    <section className="hero" onPointerMove={lean}>
      <div className="hero-copy">
        <h1>{SETTINGS.heroTitle}</h1>
        <p>{SETTINGS.heroText}</p>
        <div className="hero-ctas">
          <Link to={`/shop?edit=${e.id}`} className="btn btn--light btn--lg">Shop {e.name.toLowerCase()} <Icon name="arrow" size={18} /></Link>
          <Link to="/shop" className="btn btn--line btn--lg">All products</Link>
        </div>
      </div>
      <Link to={`/shop?edit=${e.id}`} className="hero-stage" aria-label={`Shop ${e.name.toLowerCase()}, ${n} pieces`}>
        <span className="hero-frame" ref={stage}>
          {before !== null && days[before] && picture(before, "was")}
          {picture(days[on] ? on : 0, before === null ? "first" : "now")}
        </span>
        <span className="hero-card" key={e.id}>
          <span><b>{(featured && SETTINGS.featureTitle) || e.name}</b>{featured && SETTINGS.featureText ? <><span className="only-wide">{SETTINGS.featureText}</span><span className="only-narrow">{e.line}</span></> : e.line}</span>
          <i><Icon name="arrow" size={20} /></i>
        </span>
      </Link>
      <div className={"hero-days" + (paused ? " is-paused" : "")}>
        <p id="which-day">What kind of day is it?</p>
        <div role="group" aria-labelledby="which-day">
          {days.map((d, i) => (
            <button key={d.e.id} className={i === on ? "is-on" : ""} aria-pressed={i === on} onClick={() => { pick(i); setPaused(true); }}>
              {d.e.name}<span className="hero-line" onAnimationEnd={() => pick((on + 1) % days.length)} />
            </button>
          ))}
        </div>
        {days.length > 1 && !calm() && <button className="hero-pause" aria-label={paused ? "Play: change the picture by itself" : "Pause the changing picture"} onClick={() => setPaused(v => !v)}><Icon name={paused ? "play" : "pause"} size={18} /></button>}
      </div>
    </section>
  );
}

function PromiseStrip() {
  const items = [
    ["truck", "Free shipping", `On orders above ${formatINR(SETTINGS.freeShippingAt)}`],
    SETTINGS.returnDays > 0 ? ["return", `${SETTINGS.returnDays}-day returns`, "Free pickup from your door"] : ["return", "Damaged or wrong?", "We replace it or refund you"],
    SETTINGS.codEnabled ? ["cash", "Cash on delivery", "Or pay by UPI and card"] : ["cash", "Secure payment", "By UPI, card or net banking"],
    ["ruler", "XS to 2XL", "One price across all sizes"],
  ];
  return <section className="promise" aria-label="Why shop with us">{items.map(([icon, t, d]) => <div key={t}><Icon name={icon} size={26} stroke={1.3} /><b>{t}</b><span>{d}</span></div>)}</section>;
}

/* ---------------- Categories ----------------
   A list to read. With a mouse, the picture for a row floats beside the pointer. */
function Categories() {
  const rows = [...CATEGORIES.map(c => [c, PRODUCTS.filter(p => p.category === c.id && !p.gone)]), [{ id: "+combo", name: "Combo offer", note: comboLabel(), to: COMBO_LINK }, comboPieces()]].filter(([, l]) => l.length);
  const [on, setOn] = useState(null);
  const float = useRef(null);
  if (!rows.length) return null;
  const follow = ev => {
    if (ev.pointerType !== "mouse") return;
    const r = ev.currentTarget.getBoundingClientRect();
    float.current.style.setProperty("--x", ev.clientX - r.left + "px");
    float.current.style.setProperty("--y", ev.clientY - r.top + "px");
  };
  return (
    <section className="section pad">
      <SectionHead title="What are you looking for?" />
      <div className="kinds" onPointerMove={follow} onPointerLeave={() => setOn(null)}>
        {rows.map(([c, l]) => (
          <Link key={c.id} to={c.to || `/shop?cat=${c.id}`} className="kind" onPointerEnter={ev => ev.pointerType === "mouse" && setOn(c.id)}>
            <b>{c.name}</b>
            <span className="kind-note">{c.note}</span>
            <span className="kind-count">{l.length} {l.length === 1 ? "piece" : "pieces"}</span>
            <i><Icon name="arrow" size={20} /></i>
          </Link>
        ))}
        <div className={"kind-float" + (on ? " is-on" : "")} ref={float} aria-hidden="true">
          {rows.map(([c, l]) => <span key={c.id} className={c.id === on ? "is-on" : ""}><ProductArt product={l[0]} colorIndex={startColor(l[0])} /></span>)}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Four pieces: new ones, or the ones people buy most ---------------- */
function Picks() {
  const lists = [["new", "New arrivals"], ["bestseller", "Bestsellers"]]
    .map(([tag, name]) => ({ tag, name, items: PRODUCTS.filter(p => p.tags.includes(tag) && !p.gone).sort((a, b) => b.added - a.added) }))
    .filter(l => l.items.length);
  const [on, setOn] = useState(0);
  if (!lists.length) return null;
  const { tag, name, items } = lists[on] || lists[0];
  // different kinds of pieces before a second one of the same kind
  const firsts = items.filter((p, i) => items.findIndex(x => x.category === p.category) === i);
  const shown = [...firsts, ...items.filter(p => !firsts.includes(p))].slice(0, 4);
  return (
    <section className="section">
      <div className="pad picks-head">
        <h2 className="picks-tabs">{lists.map((l, i) => <button key={l.tag} aria-pressed={i === on} className={i === on ? "is-on" : ""} onClick={() => setOn(i)}>{l.name}</button>)}</h2>
        <Link to={`/shop?tag=${tag}`} className="link-arrow">See all {items.length}</Link>
      </div>
      <div className="picks" key={tag} aria-label={name}>{shown.map(p => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  );
}

/* ---------------- The first lines of our story ---------------- */
function StoryTeaser() {
  return (
    <section className="teaser">
      <Scene name="almirah" />
      <div>
        <blockquote>“Not today,” she would say. “It's waiting for a better day.”</blockquote>
        <p>Paati had one beautiful saree, and she never wore it. Then came a Tuesday.</p>
        <PageLink slug="about" className="btn btn--ghost btn--lg">Read the story</PageLink>
      </div>
    </section>
  );
}

/* ---------------- Size and budget, then straight to what fits both ---------------- */
function Finder() {
  const [size, setSize] = useState(null);
  const [cap, setCap] = useState(null);
  const live = PRODUCTS.filter(p => !p.gone);
  const fits = (p, s, c) => (!s || (p.sizes.includes(s) && !p.soldOut.includes(s))) && (!c || p.price < c);
  const sizes = ALL_SIZES.filter(s => s !== "Free Size" && live.some(p => fits(p, s)));
  // prices that each bring in something more than the one before
  const caps = [1000, 1500, 2000, 3000, 5000].filter((c, i, all) => { const n = live.filter(p => p.price < c).length; return n && n < live.length && (!i || n > live.filter(p => p.price < all[i - 1]).length); }).slice(0, 4);
  if (sizes.length < 2 || caps.length < 2) return null;
  const n = live.filter(p => fits(p, size, cap)).length;
  const query = [size && `size=${size}`, cap && `under=${cap}`].filter(Boolean).join("&");
  const row = (label, list, value, set, show) => (
    <div className="finder-row" role="group" aria-label={label}>
      <h3>{label}</h3>
      <div>{list.map(v => <button key={v} aria-pressed={v === value} className={v === value ? "is-on" : ""} onClick={() => set(v === value ? null : v)}>{show(v)}</button>)}</div>
    </div>
  );
  return (
    <section className="finder">
      <div>
        <h2>Find yours in two taps</h2>
        <p>Pick a size and a budget. We'll show only what's in stock for both.</p>
      </div>
      <div className="finder-form">
        {row("Your size", sizes, size, setSize, v => v)}
        {row("Your budget", caps, cap, setCap, v => `Under ${formatINR(v)}`)}
        {n ? <Link to={"/shop" + (query && "?" + query)} className="btn btn--hot btn--lg" aria-live="polite">Show {n} {n === 1 ? "piece" : "pieces"} <Icon name="arrow" size={18} /></Link>
          : <p className="finder-none" role="status">Nothing in {size} under {formatINR(cap)} right now. Try a little higher.</p>}
      </div>
    </section>
  );
}

/* ---------------- Feeding-friendly maxis ---------------- */
function FeedingMaxis() {
  const list = PRODUCTS.filter(p => p.feeding && p.lengths && !p.gone);
  if (list.length < 2) return null;
  const inches = MAXI_LENGTHS.map(l => parseInt(l, 10));
  const pic = list[list.length - 1];
  const to = shopLink({ cat: list[0].category, feeding: "1" });
  return (
    <section className="feeding">
      <Link to={to} className="feeding-pic" aria-label="Shop feeding maxis"><ProductArt product={pic} /></Link>
      <div className="feeding-copy">
        <h2>Maxis for feeding, and for after</h2>
        <p>Add hidden zips when you pick your size and length. The price stays the same.</p>
        <dl>
          {FEEDING_OPTIONS.filter(f => f.id !== "none").map(f => <div key={f.id}><dt>{f.label}</dt><dd>{f.note}</dd></div>)}
          <div><dt>{inches.length} lengths</dt><dd>{inches[0]} to {inches[inches.length - 1]} inches, shoulder to hem</dd></div>
        </dl>
        <Link to={to} className="btn btn--hot btn--lg">Shop feeding maxis</Link>
      </div>
    </section>
  );
}

/* ---------------- Testimonials ----------------
   Added in the admin panel; published reviews join them. */
function Testimonials() {
  const [list, setList] = useState([]);
  const rail = useRef(null);
  useEffect(() => { api("GET", "/testimonials").then(setList).catch(() => {}); }, []);
  if (!list.length) return null;
  const scroll = d => rail.current.scrollBy({ left: d * rail.current.clientWidth * .8, behavior: calm() ? "auto" : "smooth" });
  return (
    <section className="voices">
      <div className="pad"><SectionHead title="What our customers say" action={list.length > 3 && (
        <div className="rail-ctrl"><button className="round-btn" aria-label="Scroll left" onClick={() => scroll(-1)}><Icon name="arrow-left" /></button><button className="round-btn" aria-label="Scroll right" onClick={() => scroll(1)}><Icon name="arrow" /></button></div>
      )} /></div>
      <div className="voices-rail" ref={rail} tabIndex={list.length > 3 ? 0 : undefined} role="group" aria-label="Testimonials">
        {list.map(t => {
          const p = t.productId && getProduct(t.productId);
          return (
            <figure className="voice" key={t.id}>
                {t.sample && <span className="voice-sample">Sample text</span>}
                {t.rating && <span className="voice-stars" aria-label={`${t.rating} out of 5`}>{Array.from({ length: t.rating }, (_, i) => <Icon key={i} name="star" size={16} />)}</span>}
                <blockquote>{t.quote}</blockquote>
                <figcaption>
                  {p && <Link to={`/product/${p.slug}`} aria-label={p.name} className="voice-pic"><ProductArt product={p} /></Link>}
                  <span><b>{t.name}</b>{[t.place, p && p.name].filter(Boolean).join(" · ")}</span>
                </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

function HomePage() {
  return (
    <main>
      <Hero />
      <PromiseStrip />
      <Categories />
      <Picks />
      <StoryTeaser />
      <Finder />
      <FeedingMaxis />
      <Testimonials />
    </main>
  );
}
