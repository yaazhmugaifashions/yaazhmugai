/* ------------------------------------------------------------------
   Product detail page
------------------------------------------------------------------- */

const SIZE_CHART = [
  ["XS", 32, 26, 35], ["S", 34, 28, 37], ["M", 36, 30, 39], ["L", 38, 32, 41], ["XL", 40, 34, 43], ["2XL", 42, 36, 45],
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
        <h3>Size guide</h3>
        <p className="muted small">Body measurements in inches. Kurtas have about 2" of ease; co-ords are relaxed.</p>
        <table className="table">
          <thead><tr><th>Size</th><th>Bust</th><th>Waist</th><th>Hip</th></tr></thead>
          <tbody>{SIZE_CHART.map(r => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
        <p className="small muted">Between sizes? Choose the larger for kurtas and the smaller for co-ords. Maxi lengths are measured shoulder to hem: 44" is ankle-grazing on 5'0", 57" on 5'9".</p>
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

/* Real reviews only: written by signed-in buyers after delivery, shown once the store has checked them */
function Reviews({ p }) {
  const { state, toast } = useStore();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(false);
  const [f, setF] = useState({ rating: 5, title: "", body: "" });
  const load = () => api("GET", `/products/${p.id}/reviews`).then(setData).catch(() => setData({ list: [], mine: null, canReview: false }));
  useEffect(() => { load(); }, [p.id, state.user && state.user.email]);
  if (!data) return <section id="reviews" />;
  const submit = async e => {
    e.preventDefault();
    if (f.body.trim().length < 10) return toast("Tell us a little more, at least 10 characters");
    try { await api("POST", `/products/${p.id}/reviews`, f); setForm(false); toast("Thank you. Your review will appear once we've checked it", { duration: 5000 }); load(); }
    catch (er) { toast(er.message); }
  };
  const { list } = data;
  const share = s => list.length ? Math.round(list.filter(r => r.rating === s).length / list.length * 100) : 0;
  return (
    <section className="section reviews" id="reviews">
      <div className="pad reviews-grid">
        <div className="reviews-summary">
          <h2>Reviews</h2>
          {list.length > 0 && <>
            <div className="reviews-score"><b>{p.rating.toFixed(1)}</b><div><StarRow value={Math.round(p.rating)} size={18} /><span className="muted">{p.reviews} {p.reviews === 1 ? "review" : "reviews"}</span></div></div>
            <div className="dist">
              {[5, 4, 3, 2, 1].map(s => <div key={s} className="dist-row"><span>{s}★</span><div><i style={{ width: share(s) + "%" }} /></div><span className="muted">{share(s)}%</span></div>)}
            </div>
          </>}
          {data.canReview && <button className="btn btn--ghost" onClick={() => setForm(v => !v)}>{form ? "Cancel" : "Write a review"}</button>}
          {data.mine && data.mine.status === "pending" && <p className="muted small">We have your review and will publish it once it's checked.</p>}
          {!data.canReview && !data.mine && <p className="muted small">{list.length ? "" : "No reviews yet. "}You can write one after your order is delivered.</p>}
        </div>
        <div className="reviews-list">
          {form && (
            <form className="review-form" onSubmit={submit}>
              <div className="rate-pick" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map(s => <button type="button" key={s} role="radio" aria-checked={f.rating === s} aria-label={`${s} out of 5`} className={s <= f.rating ? "is-on" : ""} onClick={() => setF({ ...f, rating: s })}><Icon name="star" size={24} /></button>)}
              </div>
              <input className="input" placeholder="Title (optional)" aria-label="Title" maxLength={80} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
              <textarea className="input" rows="3" placeholder="How did it feel, fit and drape?" aria-label="Review" maxLength={2000} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} />
              <button className="btn btn--ink" type="submit">Send review</button>
            </form>
          )}
          {list.map(r => (
            <article className="review" key={r.id}>
              <div className="review-top">
                <div className="avatar">{r.name[0]}</div>
                <div><b>{r.name}</b> <span className="chip-mini">Verified buyer</span><StarRow value={r.rating} size={13} small /></div>
              </div>
              {r.title && <h4>{r.title}</h4>}
              <p className="muted">{r.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
const StarRow = ({ value, size, small }) => <div className={"stars-row" + (small ? " stars-row--sm" : "")} role="img" aria-label={`${value} out of 5`}>{[1, 2, 3, 4, 5].map(s => <span key={s} className={s <= value ? "" : "off"}><Icon name="star" size={size} /></span>)}</div>;

/* Hover to look closer */
function ZoomTile({ children }) {
  const [origin, setOrigin] = useState(null);
  const move = e => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return <div className="zoom" onMouseMove={move} onMouseLeave={() => setOrigin(null)}><div style={origin ? { transformOrigin: origin, transform: "scale(1.7)" } : null}>{children}</div></div>;
}

/* Thumbnails beside one large picture; swipe or click to move through them */
function Gallery({ product, colorIndex }) {
  const [at, setAt] = useState(0);
  const track = useRef(null);
  const shots = Array.from({ length: shotCount(product, colorIndex) }, (_, i) => i);
  const show = i => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });
  const onScroll = () => { const el = track.current; setAt(Math.round(el.scrollLeft / el.clientWidth)); };
  return (
    <div className={"pdp-gallery pdp-gallery--" + Math.min(shots.length, 4)}>
      {shots.length > 1 && (
        <div className="pdp-thumbs">
          {shots.map(i => <button key={i} className={i === at ? "is-on" : ""} aria-label={`Picture ${i + 1} of ${shots.length}`} aria-current={i === at} onClick={() => show(i)}><ProductArt product={product} colorIndex={colorIndex} shot={i} /></button>)}
        </div>
      )}
      <div className="pdp-track" ref={track} onScroll={onScroll}>
        {shots.map(i => <ZoomTile key={i}><ProductArt product={product} colorIndex={colorIndex} shot={i} /></ZoomTile>)}
      </div>
    </div>
  );
}

function ProductPage({ route }) {
  const p = getProduct(route.parts[1]);
  const { addToCart, toggleWish, inWish, dispatch, state } = useStore();
  const [color, setColor] = useState(p ? startColor(p) : 0);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [err, setErr] = useState(false);
  const [feeding, setFeeding] = useState("none");
  const [length, setLength] = useState(p ? startLength(p) : null);
  const [guide, setGuide] = useState(false);
  const buyRef = useRef(null);
  const [showBar, setShowBar] = useState(false);

  useEffect(() => {
    if (!p) return;
    setColor(startColor(p)); setQty(1); setErr(false); setFeeding("none"); setLength(startLength(p)); setSize(p.sizes.length === 1 ? p.sizes[0] : null);
    dispatch({ type: "recent/push", id: p.id });
  }, [p && p.id]);

  useEffect(() => {
    const el = buyRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [p && p.id]);

  if (!p) return <main className="container page-pad"><EmptyState icon="search" title="We couldn't find that piece" text="It may have sold out or moved." cta={<Link to="/shop" className="btn btn--ink">Back to shop</Link>} /></main>;

  const cat = getCat(p.category);
  const wished = inWish(p.id);
  const related = PRODUCTS.filter(x => x.id !== p.id && (x.edit === p.edit || x.category === p.category)).slice(0, 8);
  const recent = state.recent.filter(id => id !== p.id).map(getProduct).filter(Boolean).slice(0, 4);

  const isOut = s => !stockOf(p, color, s, length, feeding);
  const picked = size && !isOut(size) ? size : null;
  const left = picked ? stockOf(p, color, picked, length, feeding) : 0;
  const allOut = p.sizes.every(isOut);

  const add = (buyNow) => {
    if (!picked) { setErr(true); buyRef.current && buyRef.current.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (addToCart(p, picked, color, Math.min(qty, left), { silent: buyNow, feeding, length }) && buyNow) navigate("/checkout");
  };

  return (
    <main className="pdp">
      <div className="pdp-grid">
        <Gallery key={p.id + color} product={p} colorIndex={color} />

        <div className="pdp-info">
          <Breadcrumbs items={[{ to: "/", label: "Home" }, { to: shopLink({ cat: cat.id }), label: cat.name }, { label: p.name }]} />
          <h1>{p.name}</h1>
          <p className="pdp-code">Product code <b>{p.id}</b></p>
          {p.reviews > 0 && <a href={"#/product/" + p.slug} onClick={e => { e.preventDefault(); document.getElementById("reviews").scrollIntoView({ behavior: "smooth" }); }} className="pdp-rating"><Stars value={p.rating} count={p.reviews} /> <span className="muted small">Read reviews</span></a>}
          <Price p={p} large />
          <p className="muted small">Inclusive of all taxes · {p.fabric}</p>
          <ComboNote p={p} />

          <div className="pdp-opts" ref={buyRef}>
            <div className="opt-label">Colour <b>{p.colors[color].name}</b></div>
            <div className="swatches swatches--lg">
              {p.colors.map((c, i) => <button key={i} aria-label={c.name} className={"swatch" + (color === i ? " is-on" : "")} style={{ "--c": c.hex }} onClick={() => setColor(i)} />)}
            </div>

            <div className="opt-label">
              <span>Size {err && <span className="err">Please choose a size</span>}</span>
              {p.sizes.length > 1 && <button className="link-btn small" onClick={() => setGuide(true)}>Size guide</button>}
            </div>
            <SizePicker product={p} value={picked} isOut={isOut} onChange={s => { setSize(s); setErr(false); }} />
            {allOut ? <p className="small err">{p.gone ? "This piece is sold out." : "Sold out in this option. Try another colour, length or zip."}</p>
              : picked && left <= 3 ? <p className="small err">Only {left} left in this option.</p> : null}
            {p.model && <p className="small muted">Model is {p.model}.</p>}
            <ProductOptions product={p} length={length} setLength={setLength} feeding={feeding} setFeeding={setFeeding} />
            <div className="pdp-buy">
              <QtyStepper value={picked ? Math.min(qty, left) : qty} max={picked ? left : 10} onChange={setQty} />
              <button className="btn btn--hot btn--grow btn--lg" disabled={allOut} onClick={() => add(false)}><Icon name="bag" size={18} /> {allOut ? "Sold out" : "Add to bag"}</button>
              <button className={"btn btn--icon btn--lg" + (wished ? " is-on" : "")} aria-pressed={wished} aria-label="Wishlist" onClick={() => toggleWish(p)}><Icon name={wished ? "heart-fill" : "heart"} /></button>
            </div>
            <button className="btn btn--ink btn--block btn--lg" disabled={allOut} onClick={() => add(true)}>Buy it now</button>
          </div>

          <div className="pdp-perks">
            <span><Icon name="truck" size={18} /> Free shipping over {formatINR(SETTINGS.freeShippingAt)}</span>
            <span><Icon name="return" size={18} /> {SETTINGS.returnDays > 0 ? `${SETTINGS.returnDays}-day easy returns` : "Replaced or refunded if it arrives damaged"}</span>
            {SETTINGS.codEnabled && <span><Icon name="cash" size={18} /> Cash on delivery available</span>}
          </div>

          <Accordion items={[
            { title: "Description", body: <p>{p.description}</p> },
            { title: "Details & fabric", body: <ul className="ticks">{p.details.map((d, i) => <li key={i}>{d}</li>)}{p.feeding && <li>Feeding options have concealed zips, at the sides or the centre</li>}</ul> },
            { title: "Care", body: <p>{p.care}</p> },
            { title: "Shipping & returns", body: <p>Delivery in {DELIVERY.standard} across India. {SETTINGS.returnDays > 0 ? `Free returns within ${SETTINGS.returnDays} days of delivery, unworn and with tags. If you order several pieces, you can keep some and return the others.` : "We don't take returns for a change of mind. If something arrives damaged or wrong, we replace it or refund you."}</p> },
          ]} />
        </div>
      </div>

      <Reviews p={p} key={p.id} />

      <Rail title="You may also like" products={related} />

      {recent.length > 0 && (
        <section className="section">
          <div className="pad"><SectionHead title="Recently viewed" /></div>
          <div className="grid pad">{recent.map(x => <ProductCard key={x.id} p={x} />)}</div>
        </section>
      )}

      <div className={"sticky-buy" + (showBar ? " is-on" : "")}>
        <div className="sticky-buy-img"><ProductArt product={p} colorIndex={color} /></div>
        <div className="sticky-buy-info"><b>{p.name}</b><span>{formatINR(p.price)}{picked ? " · " + picked : ""}</span></div>
        <button className="btn btn--ink" disabled={allOut} onClick={() => add(false)}>{allOut ? "Sold out" : "Add to bag"}</button>
      </div>

      <SizeGuide open={guide} onClose={() => setGuide(false)} />
    </main>
  );
}
