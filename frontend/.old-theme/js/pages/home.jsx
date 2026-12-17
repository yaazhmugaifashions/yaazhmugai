/* ------------------------------------------------------------------
   Landing page
------------------------------------------------------------------- */

function YaazhStrings({ count = 9 }) {
  // The yaazh is an ancient Tamil harp. Hover a string and it "plucks".
  const [plucked, setPlucked] = useState({});
  const pluck = i => {
    setPlucked(p => ({ ...p, [i]: (p[i] || 0) + 1 }));
  };
  return (
    <div className="strings" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <span key={i + "-" + (plucked[i] || 0)} className={"string" + (plucked[i] ? " is-plucked" : "")} style={{ "--i": i }} onMouseEnter={() => pluck(i)} />
      ))}
    </div>
  );
}

/* ---------------- Hero: "The Fitting Room" ----------------
   Story on the left, a fanned hand of looks in the centre, and the centre
   look's live fitting options on the right, all tied together by a tailor's
   measuring tape that runs the full width and points at your size. */
const HERO_LOOKS = ["vaanam", "mullai-malar", "nel-kathir", "kadal-kaatru", "chemman"];

function Hero() {
  const looks = HERO_LOOKS.map(getProduct);
  const n = looks.length;
  const { addToCart, toggleWish, state } = useStore();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [size, setSize] = useState("M");
  const [length, setLength] = useState('52"');
  const [feed, setFeed] = useState(true);
  const touchX = useRef(null);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setActive(a => (a + 1) % n), 6000);
    return () => clearTimeout(t);
  }, [active, paused]);
  const go = d => setActive(a => (a + d + n) % n);

  const p = looks[active];
  const land = getLand(p.landscape);
  const cat = getCat(p.category);
  const free = p.sizes[0] === "Free Size";
  const wished = state.wishlist.includes(p.id);
  const sizeIdx = free ? -1 : BODY_SIZES.indexOf(size);
  const add = () => addToCart(p, free ? "Free Size" : size, 0, 1, { feeding: p.feeding && feed ? "side" : null, length: p.lengths ? length : null });
  const hold = { onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false) };

  return (
    <section className="hero" style={{ "--land": land.colors[0], "--land-2": land.colors[1], "--land-soft": land.colors[2] }}>
      <div className="container">
        <div className="fr-panel">
          <span className="fr-watermark ta" aria-hidden="true" key={land.id}>{land.tamil}</span>

          {/* LEFT: the story */}
          <div className="fr-story">
            <span className="fr-kicker"><i /> Handwoven · Coimbatore</span>
            <h1 className="hero-title">
              <span className="hl"><span>Made for</span></span>
              <span className="hl"><span><em>your</em> body,</span></span>
              <span className="hl"><span>your length,</span></span>
              <span className="hl"><span>your life.</span></span>
            </h1>
            <p className="hero-sub">Maxis, salwar sets and kurtis in breathable natural cottons, cut in every size from XS to 2XL, with feeding-friendly zips whenever you need them.</p>
            <div className="hero-ctas">
              <Link to="/shop" className="btn btn--ink">Shop the collection <Icon name="arrow" size={18} /></Link>
              <Link to="/shop?cat=maxi-dresses" className="link-arrow">Find my fit <Icon name="arrow" size={16} /></Link>
            </div>
            <dl className="fr-facts">
              <div><dt>6</dt><dd>sizes, one price</dd></div>
              <div><dt>5</dt><dd>maxi lengths</dd></div>
              <div><dt>₹0</dt><dd>feeding zips</dd></div>
            </dl>
          </div>

          {/* CENTRE: a fanned hand of looks */}
          <div className="fr-stage" {...hold}
            onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={e => {
              if (touchX.current == null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
            }}>
            <div className="fr-fan">
              {looks.map((lp, i) => {
                let off = (i - active + n) % n;
                if (off > n / 2) off -= n;
                const abs = Math.abs(off);
                const isOn = off === 0;
                const style = { "--rot": Math.sign(off) * [0, 14, 23][abs], "--abs": abs, zIndex: 10 - abs };
                return isOn ? (
                  <Link key={lp.id} to={`/product/${lp.slug}`} aria-label={`View ${lp.name}`} className="fr-card is-on" style={style}>
                    <ProductArt product={lp} view="front" />
                  </Link>
                ) : (
                  <button key={lp.id} type="button" tabIndex={-1} aria-label={`Show ${lp.name}`} className="fr-card" style={style} onClick={() => setActive(i)}>
                    <ProductArt product={lp} view="front" />
                  </button>
                );
              })}
            </div>
            <div className="fr-nav">
              <button className="fr-arrow" aria-label="Previous look" onClick={() => go(-1)}><Icon name="arrow-left" size={18} /></button>
              <div className="fr-dots" role="tablist" aria-label="Featured looks">
                {looks.map((lp, i) => (
                  <button key={lp.id} role="tab" aria-selected={i === active} aria-label={lp.name} className={i === active ? "is-on" + (paused ? " is-paused" : "") : ""} onClick={() => setActive(i)}><i /></button>
                ))}
              </div>
              <button className="fr-arrow" aria-label="Next look" onClick={() => go(1)}><Icon name="arrow" size={18} /></button>
            </div>
          </div>

          {/* RIGHT: make it yours */}
          <div className="fr-room" {...hold}>
            <div className="fr-room-in" key={p.id}>
              <span className="fr-tag"><b>{String(active + 1).padStart(2, "0")}</b> / {String(n).padStart(2, "0")} · {land.name}, {land.land.toLowerCase()}</span>
              <h2 className="fr-name">{p.name}</h2>
              <span className="fr-sub"><span className="ta">{p.tamil}</span> · {cat.name} · {p.fabric}</span>
              <div className="fr-price"><Price p={p} /></div>

              {free ? (
                <p className="fr-free"><Icon name="sparkle" size={16} /> One drape, every body: free size.</p>
              ) : (
                <div className="fr-group">
                  <span className="fr-label">Size <b>{size}</b></span>
                  <div className="fr-chips fr-chips--size">
                    {BODY_SIZES.map(s => <button key={s} className={s === size ? "is-on" : ""} onClick={() => setSize(s)} disabled={p.soldOut.includes(s)}>{s}</button>)}
                  </div>
                </div>
              )}

              {p.lengths && (
                <div className="fr-group">
                  <span className="fr-label">Length <b>{length}</b></span>
                  <div className="fr-chips">
                    {p.lengths.map(l => <button key={l} className={l === length ? "is-on" : ""} onClick={() => setLength(l)}>{l}</button>)}
                  </div>
                </div>
              )}

              {p.feeding && (
                <label className="fr-toggle">
                  <input type="checkbox" checked={feed} onChange={e => setFeed(e.target.checked)} />
                  <span className="fr-switch" />
                  <span>Feeding-friendly zips <em>free</em></span>
                </label>
              )}

              <div className="fr-actions">
                <button className="btn btn--ink fr-add" onClick={add}><Icon name="bag" size={18} /> Add to bag</button>
                <button className={"fr-wish" + (wished ? " is-on" : "")} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} onClick={() => toggleWish(p)}><Icon name={wished ? "heart-fill" : "heart"} size={20} /></button>
              </div>
            </div>
          </div>

          {/* the tape that ties all three together */}
          <div className={"fr-tape" + (free ? " is-free" : "")} style={{ "--pos": Math.max(sizeIdx, 0), "--n": BODY_SIZES.length }}>
            <span className="fr-tape-brand">யாழ்முகை · made to measure</span>
            <div className="fr-tape-scale">
              {BODY_SIZES.map(s => (
                <button key={s} className={"fr-tape-mark" + (s === size && !free ? " is-on" : "")} onClick={() => setSize(s)} aria-label={`Size ${s}`}>
                  <span>{s}</span>
                </button>
              ))}
              <span className="fr-tape-pin" aria-hidden="true" />
            </div>
            <span className="fr-tape-tip" aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}

function Marquee() {
  const words = ["Kanchipuram Silk", "Chanderi", "Handloom Cotton", "Mulmul", "Ajrakh", "Kalamkari", "Linen", "Real Zari", "Natural Dyes"];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {[...words, ...words].map((w, i) => <span key={i}>{w}<Icon name="sparkle" size={16} /></span>)}
      </div>
    </div>
  );
}

function Landscapes() {
  const [open, setOpen] = useState(0);
  return (
    <section className="section lands-section">
      <div className="container">
        <SectionHead eyebrow="The Ainthinai Collection" title="Five landscapes. One wardrobe." tamil="ஐந்திணை"
          action={<p className="section-note">Two thousand years ago, Sangam poets mapped every human feeling to a landscape. We did the same with cloth.</p>} />
        <div className="lands" data-reveal>
          {LANDSCAPES.map((l, i) => {
            const count = PRODUCTS.filter(p => p.landscape === l.id).length;
            return (
              <div key={l.id} className={"land" + (open === i ? " is-open" : "")} style={{ "--c1": l.colors[0], "--c2": l.colors[1], "--c3": l.colors[2] }}
                onMouseEnter={() => setOpen(i)} onFocus={() => setOpen(i)} onClick={() => setOpen(i)} tabIndex={0}>
                <LandscapeArt id={l.id} className="land-art" />
                <div className="land-shade" />
                <div className="land-vert"><span className="ta">{l.tamil}</span><span>{l.name}</span></div>
                <div className="land-body">
                  <span className="land-num">0{i + 1}</span>
                  <span className="eyebrow">{l.land}</span>
                  <h3>{l.name} <span className="ta">{l.tamil}</span></h3>
                  <p>{l.blurb}</p>
                  <Link to={`/shop?land=${l.id}`} className="btn btn--paper" onClick={e => e.stopPropagation()}>Explore {count} pieces <Icon name="arrow" size={16} /></Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Rail({ title, eyebrow, tamil, products, to }) {
  const ref = useRef(null);
  const scroll = dir => { const el = ref.current; el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" }); };
  return (
    <section className="section">
      <div className="container">
        <SectionHead eyebrow={eyebrow} title={title} tamil={tamil} action={
          <div className="rail-ctrl">
            <button className="round-btn" aria-label="Scroll left" onClick={() => scroll(-1)}><Icon name="arrow-left" /></button>
            <button className="round-btn" aria-label="Scroll right" onClick={() => scroll(1)}><Icon name="arrow" /></button>
            {to && <Link to={to} className="link-arrow">View all <Icon name="arrow" size={16} /></Link>}
          </div>
        } />
      </div>
      <div className="rail" ref={ref}>
        {products.map((p, i) => <div className="rail-item" key={p.id}><ProductCard p={p} index={i} /></div>)}
      </div>
    </section>
  );
}

function CategoryArches() {
  const picks = { "maxi-dresses": "sevvanthi", "salwar-sets": "ilai", "short-kurtis": "malli-poo", "co-ords": "kadal-kaatru", "sarees": "kurinji-dusk", "dupattas": "kolam-pattu" };
  return (
    <section className="section section--tint">
      <div className="container">
        <SectionHead eyebrow="Shop by silhouette" title="Find your shape of grace" tamil="வடிவம்" align="center" />
        <div className="arches">
          {CATEGORIES.map((c, i) => {
            const p = getProduct(picks[c.id]);
            const count = PRODUCTS.filter(x => x.category === c.id).length;
            return (
              <Link to={`/shop?cat=${c.id}`} className="arch-tile" key={c.id} data-reveal style={{ "--d": i * 60 + "ms" }}>
                <div className="arch-frame"><ProductArt product={p} /></div>
                <span className="ta arch-ta">{c.tamil}</span>
                <b>{c.name}</b>
                <span className="muted small">{count} styles · {c.note}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function FestiveFeature() {
  const hero = getProduct("marutham-pon");
  const items = [getProduct("nel-kathir"), getProduct("sevvanthi"), getProduct("kolam-pattu")];
  const [hot, setHot] = useState(null);
  const spots = [{ x: 58, y: 34, label: "Real zari pallu", text: "Gold-dipped silver zari, woven in Kanchipuram over 11 days." }, { x: 40, y: 72, label: "Temple border", text: "The 'korvai' interlock — border and body woven separately and joined by hand." }];
  return (
    <section className="festive">
      <div className="festive-bg" aria-hidden="true"><span className="ta">மருதம்</span></div>
      <div className="container festive-grid">
        <div className="festive-media" data-reveal>
          <ProductArt product={hero} view="front" />
          {spots.map((s, i) => (
            <button key={i} className={"hotspot" + (hot === i ? " is-on" : "")} style={{ left: s.x + "%", top: s.y + "%" }} onClick={() => setHot(hot === i ? null : i)} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)} aria-label={s.label}>
              <span />
              <div className="hotspot-card"><b>{s.label}</b><p>{s.text}</p></div>
            </button>
          ))}
        </div>
        <div className="festive-copy" data-reveal>
          <span className="eyebrow eyebrow--sun">The Festive Edit · Marutham</span>
          <h2>Gold, the way <em>our grandmothers</em> wore it.</h2>
          <p>For Pongal mornings, wedding afternoons and every Deepavali in between. Turmeric silks, paddy-gold zari and kumkum borders — rich without trying too hard.</p>
          <div className="festive-hero-buy">
            <div><b>{hero.name}</b><span className="ta">{hero.tamil}</span></div>
            <Price p={hero} />
            <Link to={`/product/${hero.slug}`} className="btn btn--sun">Shop the saree <Icon name="arrow" size={16} /></Link>
          </div>
          <div className="festive-minis">
            {items.map(p => (
              <Link to={`/product/${p.slug}`} key={p.id} className="festive-mini">
                <div><ProductArt product={p} /></div>
                <span>{p.name}</span><span className="muted">{formatINR(p.price)}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Process() {
  const steps = [
    { n: "01", t: "Choose", d: "Pick a style and colour from any of our five landscape chapters.", icon: "heart" },
    { n: "02", t: "Personalise", d: "Your size from XS to 2XL, your length from 44\" to 57\", feeding zips, sleeves, extra pockets — just tell us.", icon: "edit" },
    { n: "03", t: "We craft", d: "Cut and stitched for you in our Coimbatore studio from handwoven cottons. Every seam is checked twice.", icon: "hand" },
    { n: "04", t: "Delivered", d: "Wrapped in reusable muslin with a card naming your weaver and tailor. Plastic-free, always.", icon: "box" },
  ];
  return (
    <section className="section process" id="fit">
      <div className="container process-grid">
        <div className="process-sticky">
          <span className="eyebrow">Made to your preference</span>
          <h2>Not small, medium, large.<br /><em>Yours.</em></h2>
          <p className="muted">Ready-to-wear sizing was built for a body that doesn't exist. So we stitch to yours — at no extra cost, with free alterations if it's not quite right.</p>
          <Link to="/shop?cat=maxi-dresses" className="link-arrow">Start with a maxi <Icon name="arrow" size={16} /></Link>
        </div>
        <ol className="process-steps">
          {steps.map((s, i) => (
            <li key={s.n} data-reveal style={{ "--d": i * 80 + "ms" }}>
              <span className="process-n">{s.n}</span>
              <div className="process-icon"><Icon name={s.icon} size={26} /></div>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function FitFinder() {
  const [cat, setCat] = useState("maxi-dresses");
  const [size, setSize] = useState("");
  const [length, setLength] = useState("");
  const [feeding, setFeeding] = useState(false);
  const isMaxi = cat === "maxi-dresses";
  const canFeed = ["maxi-dresses", "salwar-sets", "short-kurtis", ""].includes(cat);
  const matches = PRODUCTS.filter(p =>
    (!cat || p.category === cat) &&
    (!size || (p.sizes.includes(size) && !p.soldOut.includes(size))) &&
    (!length || !isMaxi || (p.lengths && p.lengths.includes(length))) &&
    (!(feeding && canFeed) || p.feeding));
  const go = () => {
    const qs = new URLSearchParams(Object.entries({ cat, size, length: isMaxi ? length : "", feeding: feeding && canFeed ? "1" : "" }).filter(([, v]) => v)).toString();
    navigate("/shop" + (qs ? "?" + qs : ""));
  };
  return (
    <section className="finder-wrap">
      <div className="container">
        <div className="finder" data-reveal>
          <div className="finder-head">
            <span className="eyebrow">Fit finder</span>
            <h2>Find the one that fits <em>you</em>.</h2>
          </div>
          <div className="finder-fields">
            <label className="finder-field">
              <span>I'm looking for</span>
              <select value={cat} onChange={e => { setCat(e.target.value); setLength(""); }}>
                <option value="">Anything</option>
                {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="finder-field">
              <span>My size</span>
              <select value={size} onChange={e => setSize(e.target.value)}>
                <option value="">Any size</option>
                {BODY_SIZES.map(s => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className={"finder-field" + (isMaxi ? "" : " is-off")}>
              <span>Length</span>
              <select value={length} onChange={e => setLength(e.target.value)} disabled={!isMaxi}>
                <option value="">{isMaxi ? "Any length" : "—"}</option>
                {MAXI_LENGTHS.map(l => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className={"finder-toggle" + (canFeed ? "" : " is-off")}>
              <input type="checkbox" checked={feeding && canFeed} disabled={!canFeed} onChange={e => setFeeding(e.target.checked)} />
              <span className="finder-switch" />
              <span>Feeding-friendly</span>
            </label>
            <button className="btn btn--ink btn--lg finder-go" onClick={go}>
              Show {matches.length} <Icon name="arrow" size={18} />
            </button>
          </div>
          <div className="finder-preview" aria-live="polite">
            {matches.slice(0, 6).map(p => (
              <Link key={p.id} to={`/product/${p.slug}`} className="finder-thumb" title={p.name}><ProductArt product={p} /></Link>
            ))}
            {matches.length === 0 && <span className="muted small">No exact match — loosen a filter, or ask us to make it for you.</span>}
            {matches.length > 6 && <span className="finder-more">+{matches.length - 6}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

function WhyUs() {
  const items = [
    { k: "XS–2XL", t: "Sizes for real bodies", d: "Every style is cut in all six sizes and graded by a pattern maker — not just stretched." },
    { k: "44–57\"", t: "Your length, not ours", d: "Five maxi lengths so the hem falls exactly where you want it, at 4'11\" or 5'10\"." },
    { k: "₹0", t: "Feeding-friendly, free", d: "Invisible side or centre zips on maxis, salwars and kurtis — for the months that matter most." },
    { k: "100%", t: "Natural fibres", d: "Jaipur cotton, mulmul, kota doria, linen and handloom silk. Nothing that makes you sweat." },
  ];
  return (
    <section className="section why">
      <div className="container">
        <SectionHead eyebrow="Why women choose Yaazhmugai" title="Designed around you" tamil="உனக்காக" align="center" />
        <div className="why-grid">
          {items.map((x, i) => (
            <div className="why-card" key={x.t} data-reveal style={{ "--d": i * 70 + "ms" }}>
              <b className="why-k">{x.k}</b>
              <h3>{x.t}</h3>
              <p className="muted">{x.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Testimonials() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI(x => (x + 1) % TESTIMONIALS.length), 5500); return () => clearInterval(t); }, []);
  const t = TESTIMONIALS[i];
  const p = getProduct(slugify(t.product));
  return (
    <section className="section voices">
      <div className="container voices-grid">
        <div className="voices-art" key={i}>{p && <ProductArt product={p} view="mood" />}</div>
        <div className="voices-copy">
          <span className="eyebrow">Worn & loved</span>
          <blockquote key={i}>“{t.text}”</blockquote>
          <div className="voices-who"><b>{t.name}</b><span className="muted">{t.city} · wore {t.product}</span></div>
          <div className="voices-nav">
            {TESTIMONIALS.map((_, k) => <button key={k} aria-label={`Review ${k + 1}`} className={k === i ? "is-on" : ""} onClick={() => setI(k)} />)}
          </div>
        </div>
      </div>
    </section>
  );
}

function PromiseStrip() {
  const items = [
    { icon: "truck", t: "Free shipping", d: "On orders above ₹2,999" },
    { icon: "return", t: "7-day returns", d: "Free pickup, no questions" },
    { icon: "hand", t: "Handmade", d: "Every piece, every time" },
    { icon: "leaf", t: "Plastic-free", d: "Muslin wraps & paper tape" },
  ];
  return (
    <section className="promise">
      <div className="container promise-grid">
        {items.map(x => <div key={x.t} className="promise-item"><Icon name={x.icon} size={26} /><div><b>{x.t}</b><span>{x.d}</span></div></div>)}
      </div>
    </section>
  );
}

function Mosaic() {
  const ps = ["vaanam", "chemman", "karai", "pani-mist", "thendral", "muthu"].map(getProduct);
  return (
    <section className="section">
      <div className="container">
        <SectionHead eyebrow="#WornInYaazhmugai" title="How you wear it" action={<a href="#/" onClick={e => e.preventDefault()} className="link-arrow">Follow @yaazhmugai <Icon name="arrow" size={16} /></a>} />
        <div className="mosaic">
          {ps.map((p, i) => (
            <Link to={`/product/${p.slug}`} key={p.id} className={"mosaic-item mosaic-item--" + i} data-reveal style={{ "--d": i * 60 + "ms" }}>
              <ProductArt product={p} view={i % 2 ? "mood" : "front"} colorIndex={i % 3 === 2 ? 1 : 0} />
              <span className="mosaic-tag"><Icon name="bag" size={14} /> {p.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function HomePage() {
  useReveal();
  const fresh = [...PRODUCTS].filter(p => p.tags.includes("new")).concat(PRODUCTS.filter(p => !p.tags.includes("new"))).slice(0, 10);
  const best = PRODUCTS.filter(p => p.tags.includes("bestseller")).slice(0, 8);
  return (
    <main>
      <Hero />
      <FitFinder />
      <Marquee />
      <Landscapes />
      <Rail eyebrow="Just off the loom" title="New arrivals" tamil="புதியவை" products={fresh} to="/shop?sort=new" />
      <CategoryArches />
      <FestiveFeature />
      <section className="section">
        <div className="container">
          <SectionHead eyebrow="Most loved" title="Bestsellers" tamil="விருப்பமானவை" action={<Link to="/shop?tag=bestseller" className="link-arrow">Shop bestsellers <Icon name="arrow" size={16} /></Link>} />
          <div className="grid grid--4">{best.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>
        </div>
      </section>
      <Process />
      <WhyUs />
      <Testimonials />
      <Mosaic />
      <PromiseStrip />
    </main>
  );
}
