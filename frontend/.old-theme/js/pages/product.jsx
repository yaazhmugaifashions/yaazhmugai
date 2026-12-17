/* ------------------------------------------------------------------
   Product detail page
------------------------------------------------------------------- */

const SIZE_CHART = [
  ["XS", 32, 26, 35], ["S", 34, 28, 37], ["M", 36, 30, 39], ["L", 38, 32, 41], ["XL", 40, 34, 43], ["2XL", 42, 36, 45],
];

const REVIEW_BANK = [
  ["Lakshmi V.", 5, "The fabric is a dream", "Soft, breathable and the colour is even richer in person. Wore it for a full day and didn't want to take it off."],
  ["Priya N.", 4, "Beautiful, runs slightly roomy", "Loved the weave and finish. I'd size down if you prefer a closer fit. Packaging was gorgeous."],
  ["Harini T.", 5, "Got so many compliments", "My colleagues kept asking where it was from. The weaver card was such a lovely touch."],
  ["Kavya S.", 5, "Worth every rupee", "You can feel the handwork. The border detail is so fine. Delivered in 3 days to Pune."],
];

function SizeGuide({ open, onClose }) {
  useLockScroll(open);
  useEscape(onClose, open);
  if (!open) return null;
  return (
    <div className="modal is-open" role="dialog" aria-modal="true" aria-label="Size guide">
      <div className="modal-scrim" onClick={onClose} />
      <div className="modal-panel modal-panel--sm">
        <button className="icon-btn modal-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        <span className="eyebrow">Fit notes</span>
        <h3>Size guide</h3>
        <p className="muted small">Body measurements in inches. Our kurtas have ~2" of ease; co-ords are relaxed.</p>
        <table className="table">
          <thead><tr><th>Size</th><th>Bust</th><th>Waist</th><th>Hip</th></tr></thead>
          <tbody>{SIZE_CHART.map(r => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
        <p className="small muted">Between sizes? Choose the larger for kurtas and the smaller for co-ords. Maxi lengths are measured shoulder to hem: 44" is ankle-grazing on 5'0", 57" on 5'9". Free alterations within 7 days.</p>
      </div>
    </div>
  );
}

function Accordion({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="accordion">
      {items.map((it, i) => (
        <div key={i} className={"acc" + (open === i ? " is-open" : "")}>
          <button className="acc-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            {it.title}<Icon name={open === i ? "minus" : "plus"} size={16} />
          </button>
          <div className="acc-body"><div>{it.body}</div></div>
        </div>
      ))}
    </div>
  );
}

function PincodeCheck({ days }) {
  const [pin, setPin] = useState("");
  const [res, setRes] = useState(null);
  const check = e => {
    e.preventDefault();
    if (!/^[1-9]\d{5}$/.test(pin)) return setRes({ ok: false, msg: "Enter a valid 6-digit pincode" });
    const extra = pin.startsWith("6") ? 0 : 2;
    const d = new Date(); d.setDate(d.getDate() + days + extra);
    setRes({ ok: true, msg: `Delivered by ${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} · COD available` });
  };
  return (
    <form className="pincode" onSubmit={check}>
      <Icon name="pin" size={18} />
      <input inputMode="numeric" maxLength={6} placeholder="Enter pincode for delivery date" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} aria-label="Pincode" />
      <button className="link-btn" type="submit">Check</button>
      {res && <p className={"pincode-res " + (res.ok ? "good" : "err")}>{res.msg}</p>}
    </form>
  );
}

function Reviews({ p }) {
  const { state, toast } = useStore();
  const storeKey = "yaazhmugai.reviews." + p.id;
  const [mine, setMine] = useState(() => { try { return JSON.parse(localStorage.getItem(storeKey)) || []; } catch (e) { return []; } });
  const [form, setForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const bank = REVIEW_BANK.map((r, i) => REVIEW_BANK[(i + p.reviews) % REVIEW_BANK.length]).slice(0, 3);
  const all = [...mine, ...bank.map(r => ({ name: r[0], rating: r[1], title: r[2], text: r[3] }))];
  const dist = [5, 4, 3, 2, 1].map(s => s === 5 ? 72 : s === 4 ? 21 : s === 3 ? 5 : s === 2 ? 1 : 1);
  const submit = e => {
    e.preventDefault();
    if (text.trim().length < 10) return toast("Tell us a little more — at least 10 characters");
    const r = { name: state.user ? state.user.name : "You", rating, title: title || "My review", text, mine: true };
    const next = [r, ...mine];
    setMine(next);
    try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch (err) { }
    setForm(false); setText(""); setTitle("");
    toast("Thank you — your review is live");
  };
  return (
    <section className="section reviews" id="reviews">
      <div className="container reviews-grid">
        <div className="reviews-summary">
          <span className="eyebrow">Reviews</span>
          <div className="reviews-score"><b>{p.rating.toFixed(1)}</b><div><div className="stars-row">{[1, 2, 3, 4, 5].map(s => <Icon key={s} name="star" size={18} />)}</div><span className="muted">{p.reviews + mine.length} reviews</span></div></div>
          <div className="dist">
            {[5, 4, 3, 2, 1].map((s, i) => <div key={s} className="dist-row"><span>{s}★</span><div><i style={{ width: dist[i] + "%" }} /></div><span className="muted">{dist[i]}%</span></div>)}
          </div>
          <button className="btn btn--ghost" onClick={() => setForm(f => !f)}>{form ? "Cancel" : "Write a review"}</button>
        </div>
        <div className="reviews-list">
          {form && (
            <form className="review-form" onSubmit={submit}>
              <div className="rate-pick" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map(s => <button type="button" key={s} role="radio" aria-checked={rating === s} className={s <= rating ? "is-on" : ""} onClick={() => setRating(s)}><Icon name="star" size={24} /></button>)}
              </div>
              <input className="input" placeholder="Title (optional)" value={title} onChange={e => setTitle(e.target.value)} />
              <textarea className="input" rows="3" placeholder="How did it feel, fit and drape?" value={text} onChange={e => setText(e.target.value)} />
              <button className="btn btn--ink" type="submit">Post review</button>
            </form>
          )}
          {all.map((r, i) => (
            <article className="review" key={i}>
              <div className="review-top">
                <div className="avatar">{r.name[0]}</div>
                <div><b>{r.name}</b> {r.mine ? <span className="chip-mini">You</span> : <span className="chip-mini">Verified buyer</span>}<div className="stars-row stars-row--sm">{[1, 2, 3, 4, 5].map(s => <span key={s} className={s <= r.rating ? "" : "off"}><Icon name="star" size={13} /></span>)}</div></div>
              </div>
              <h4>{r.title}</h4>
              <p className="muted">{r.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ProductPage({ route }) {
  const p = getProduct(route.parts[1]);
  const { addToCart, toggleWish, inWish, dispatch, state, toast } = useStore();
  const [view, setView] = useState(0);
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [err, setErr] = useState(false);
  const [feeding, setFeeding] = useState("none");
  const [length, setLength] = useState(null);
  const [note, setNote] = useState("");
  const [guide, setGuide] = useState(false);
  const [zoom, setZoom] = useState(null);
  const buyRef = useRef(null);
  const [showBar, setShowBar] = useState(false);
  useReveal();

  useEffect(() => {
    if (!p) return;
    setView(0); setColor(0); setQty(1); setErr(false); setFeeding("none"); setLength(p.lengths ? '54"' : null); setNote(""); setSize(p.sizes.length === 1 ? p.sizes[0] : null);
    dispatch({ type: "recent/push", id: p.id });
  }, [p && p.id]);

  useEffect(() => {
    const el = buyRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [p && p.id]);

  if (!p) return <main className="container page-pad"><EmptyState icon="search" title="We couldn't find that piece" text="It may have sold out or moved to another chapter." cta={<Link to="/shop" className="btn btn--ink">Back to shop</Link>} /></main>;

  const land = getLand(p.landscape);
  const cat = getCat(p.category);
  const views = ["front", "back", "detail", "mood"];
  const wished = inWish(p.id);
  const related = PRODUCTS.filter(x => x.id !== p.id && (x.landscape === p.landscape || x.category === p.category)).slice(0, 8);
  const recent = state.recent.filter(id => id !== p.id).map(getProduct).filter(Boolean).slice(0, 4);

  const add = (buyNow) => {
    if (!size) { setErr(true); buyRef.current && buyRef.current.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    addToCart(p, size, color, qty, { silent: buyNow, feeding: p.feeding ? feeding : null, length, note: note.trim() });
    if (buyNow) navigate("/checkout");
  };

  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <main className="pdp" style={{ "--c1": land.colors[0], "--c3": land.colors[2] }}>
      <div className="container">
        <Breadcrumbs items={[{ to: "/", label: "Home" }, { to: `/shop?cat=${cat.id}`, label: cat.name }, { to: `/shop?land=${land.id}`, label: land.name }, { label: p.name }]} />
      </div>
      <div className="container pdp-grid">
        <div className="pdp-gallery">
          <div className="pdp-thumbs" role="tablist" aria-label="Product images">
            {views.map((v, i) => (
              <button key={v} role="tab" aria-selected={view === i} className={"pdp-thumb" + (view === i ? " is-on" : "")} onClick={() => setView(i)} aria-label={v + " view"}>
                <ProductArt product={p} colorIndex={color} view={v} />
              </button>
            ))}
          </div>
          <div className={"pdp-main" + (zoom ? " is-zoom" : "")} onMouseMove={onMove} onMouseLeave={() => setZoom(null)}>
            <div className="pdp-main-inner" style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : null} key={view + "-" + color}>
              <ProductArt product={p} colorIndex={color} view={views[view]} />
            </div>
            {p.tags.includes("new") && <span className="chip chip--new">New</span>}
            <span className="pdp-hint hide-xs">Hover to zoom</span>
            <div className="pdp-arrows only-mobile">
              <button className="round-btn" aria-label="Previous image" onClick={() => setView((view + 3) % 4)}><Icon name="arrow-left" /></button>
              <button className="round-btn" aria-label="Next image" onClick={() => setView((view + 1) % 4)}><Icon name="arrow" /></button>
            </div>
          </div>
        </div>

        <div className="pdp-info">
          <Link to={`/shop?land=${land.id}`} className="pdp-land"><i style={{ background: land.colors[0] }} /> {land.name} · {land.land}</Link>
          <h1>{p.name}</h1>
          <p className="ta pdp-ta">{p.tamil}</p>
          <a href={"#/product/" + p.slug} onClick={e => { e.preventDefault(); document.getElementById("reviews").scrollIntoView({ behavior: "smooth" }); }} className="pdp-rating"><Stars value={p.rating} count={p.reviews} /> <span className="muted small">Read reviews</span></a>
          <Price p={p} large />
          <p className="muted small">Inclusive of all taxes · {p.fabric}</p>
          {p.madeToOrder && <p className="mto"><Icon name="hand" size={16} /> Made to order — stitched for you in {p.days + 4}–{p.days + 7} days</p>}

          <div className="pdp-opts" ref={buyRef}>
            <div className="opt-label">Colour <b>{p.colors[color].name}</b></div>
            <div className="swatches swatches--lg">
              {p.colors.map((c, i) => <button key={i} aria-label={c.name} className={"swatch" + (color === i ? " is-on" : "")} style={{ "--c": c.hex }} onClick={() => setColor(i)} />)}
            </div>

            <div className="opt-label">
              <span>Size {err && <span className="err">Please choose a size</span>}</span>
              {p.sizes.length > 1 && <button className="link-btn small" onClick={() => setGuide(true)}>Size guide</button>}
            </div>
            <SizePicker product={p} value={size} onChange={s => { setSize(s); setErr(false); }} />
            {p.soldOut.length > 0 && <p className="small muted">Size {p.soldOut.join(", ")} is on the loom — back in ~2 weeks.</p>}
            {p.sizes.length > 1 && <p className="small muted">Model is {p.model}.</p>}
            <ProductOptions product={p} length={length} setLength={setLength} feeding={feeding} setFeeding={setFeeding} />
            {p.sizes.length > 1 && (
              <details className="custom-note">
                <summary><Icon name="edit" size={14} /> Personalise it — sleeve length, neckline, extra pockets</summary>
                <textarea className="input" rows="2" maxLength={200} placeholder="e.g. Elbow-length sleeves, add 1 inch to the bust" value={note} onChange={e => setNote(e.target.value)} />
                <span className="small muted">Free of charge. Our tailor will WhatsApp you to confirm before stitching.</span>
              </details>
            )}

            <div className="pdp-buy">
              <QtyStepper value={qty} onChange={setQty} />
              <button className="btn btn--ink btn--grow btn--lg" onClick={() => add(false)}><Icon name="bag" size={18} /> Add to bag</button>
              <button className={"btn btn--icon btn--lg" + (wished ? " is-on" : "")} aria-pressed={wished} aria-label="Wishlist" onClick={() => toggleWish(p)}><Icon name={wished ? "heart-fill" : "heart"} /></button>
            </div>
            <button className="btn btn--sun btn--block btn--lg" onClick={() => add(true)}>Buy it now</button>
          </div>

          <PincodeCheck days={p.madeToOrder ? p.days + 5 : p.days} />
          <button className="ask-btn" onClick={() => toast("Our stylist will reply on WhatsApp within an hour (demo)")}><Icon name="sparkle" size={16} /> Ask a stylist about fit, fabric or colour</button>

          <div className="pdp-perks">
            <span><Icon name="truck" size={18} /> Free shipping over ₹2,999</span>
            <span><Icon name="return" size={18} /> 7-day easy returns</span>
            <span><Icon name="hand" size={18} /> Handwoven in {p.weaver}</span>
          </div>

          <div className="weaver-card">
            <div className="avatar avatar--lg">{["S", "M", "R", "K", "P", "V"][p.reviews % 6]}</div>
            <div>
              <span className="eyebrow">Woven by</span>
              <b>{["Selvi", "Murugan", "Rani", "Kannan", "Ponni", "Valli"][p.reviews % 6]} & family, {p.weaver}</b>
              <p className="small muted">{3 + (p.reviews % 4)} generations at the loom. This piece took about {p.days + 3} days to make.</p>
            </div>
          </div>

          <Accordion items={[
            { title: "Description", body: <p>{p.description}</p> },
            { title: "Details & fabric", body: <ul className="ticks">{p.details.map((d, i) => <li key={i}>{d}</li>)}{p.feeding && <li>Feeding zips are invisible YKK zips with a soft placket</li>}</ul> },
            { title: "Care", body: <p>{p.care}</p> },
            { title: "Shipping & returns", body: <p>Dispatched in 24–48 hours. Delivery in {p.days}–{p.days + 3} days across India. Free returns within 7 days of delivery — unworn with tags. Sarees with blouse stitched are non-returnable.</p> },
          ]} />
          <p className="small muted">SKU {p.id}</p>
        </div>
      </div>

      <section className="pdp-story">
        <div className="container pdp-story-grid">
          <div className="pdp-story-art" data-reveal><LandscapeArt id={land.id} /></div>
          <div data-reveal>
            <span className="eyebrow">The landscape behind it</span>
            <h2>{land.name} <span className="ta">{land.tamil}</span></h2>
            <p className="lead">{land.blurb}</p>
            <Link to={`/shop?land=${land.id}`} className="btn btn--paper">Shop the {land.name} chapter <Icon name="arrow" size={16} /></Link>
          </div>
        </div>
      </section>

      <Reviews p={p} key={p.id} />

      <Rail eyebrow="Pairs beautifully" title="You may also love" products={related} />

      {recent.length > 0 && (
        <section className="section">
          <div className="container">
            <SectionHead eyebrow="Picking up where you left off" title="Recently viewed" />
            <div className="grid grid--4">{recent.map((x, i) => <ProductCard key={x.id} p={x} index={i} />)}</div>
          </div>
        </section>
      )}

      <div className={"sticky-buy" + (showBar ? " is-on" : "")}>
        <div className="sticky-buy-img"><ProductArt product={p} colorIndex={color} /></div>
        <div className="sticky-buy-info"><b>{p.name}</b><span>{formatINR(p.price)}{size ? " · " + size : ""}</span></div>
        <button className="btn btn--ink" onClick={() => add(false)}>Add to bag</button>
      </div>

      <SizeGuide open={guide} onClose={() => setGuide(false)} />
    </main>
  );
}
