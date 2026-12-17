/* ------------------------------------------------------------------
   Wishlist
------------------------------------------------------------------- */

function WishItem({ p, index }) {
  const { addToCart, dispatch } = useStore();
  const [size, setSize] = useState(p.sizes.length === 1 ? p.sizes[0] : null);
  const [err, setErr] = useState(false);
  const move = () => {
    if (!size) return setErr(true);
    addToCart(p, size, 0);
    dispatch({ type: "wish/remove", id: p.id });
  };
  return (
    <article className="wish-item" data-reveal style={{ "--d": (index % 4) * 70 + "ms" }}>
      <Link to={`/product/${p.slug}`} className="wish-img"><ProductArt product={p} /></Link>
      <button className="wish-x" aria-label="Remove from wishlist" onClick={() => dispatch({ type: "wish/remove", id: p.id })}><Icon name="close" size={16} /></button>
      <div className="wish-body">
        <Link to={`/product/${p.slug}`} className="card-title">{p.name}</Link>
        <Price p={p} />
        <div className="sizes sizes--sm">
          {p.sizes.map(s => <button key={s} disabled={p.soldOut.includes(s)} className={"size" + (size === s ? " is-on" : "") + (p.soldOut.includes(s) ? " is-out" : "")} onClick={() => { setSize(s); setErr(false); }}>{s}</button>)}
        </div>
        {err && <span className="err small">Pick a size first</span>}
        <button className="btn btn--ink btn--block" onClick={move}><Icon name="bag" size={16} /> Move to bag</button>
      </div>
    </article>
  );
}

function WishlistPage() {
  const { state, toast } = useStore();
  useReveal();
  const items = state.wishlist.map(getProduct).filter(Boolean);
  const total = items.reduce((s, p) => s + p.price, 0);
  const share = () => {
    try { navigator.clipboard.writeText(items.map(p => p.name).join(", ")); toast("Wishlist names copied — share them with someone who'll gift you"); }
    catch (e) { toast("Couldn't copy on this browser"); }
  };
  return (
    <main className="page-pad">
      <div className="container">
        <Breadcrumbs items={[{ to: "/", label: "Home" }, { label: "Wishlist" }]} />
        <div className="page-title">
          <h1>Wishlist <span className="ta">விருப்பம்</span></h1>
          {items.length > 0 && (
            <div className="page-title-actions">
              <span className="muted">{items.length} saved · {formatINR(total)}</span>
              <button className="btn btn--ghost btn--sm" onClick={share}>Copy list</button>
            </div>
          )}
        </div>
        {items.length === 0 ? (
          <EmptyState icon="heart" title="Nothing saved yet" text="Tap the heart on anything you love. We'll keep it here — and tell you if it goes on offer." cta={<Link to="/shop" className="btn btn--ink">Find something to love</Link>} />
        ) : (
          <div className="grid grid--4">{items.map((p, i) => <WishItem key={p.id} p={p} index={i} />)}</div>
        )}
        {items.length === 0 && (
          <section className="section">
            <SectionHead eyebrow="To get you started" title="Most-wished this week" />
            <div className="grid grid--4">{PRODUCTS.filter(p => p.tags.includes("bestseller")).slice(0, 4).map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
