/* ------------------------------------------------------------------
   Wishlist
------------------------------------------------------------------- */

function WishItem({ p }) {
  const { addToCart, setWish, openUi } = useStore();
  const color = startColor(p);
  const choose = p.lengths || p.feeding; // more to pick than a size, so use the quick view
  const [size, setSize] = useState(p.sizes.length === 1 ? p.sizes[0] : null);
  const [err, setErr] = useState(false);
  const isOut = s => !stockOf(p, color, s, null, null);
  const move = () => {
    if (choose) return openUi("quick", p);
    if (!size || isOut(size)) return setErr(true);
    if (addToCart(p, size, color)) setWish(p.id, false);
  };
  return (
    <article className="wish-item">
      <Link to={`/product/${p.slug}`} className="wish-img"><ProductArt product={p} /></Link>
      <button className="wish-x" aria-label="Remove from wishlist" onClick={() => setWish(p.id, false)}><Icon name="close" size={16} /></button>
      <div className="wish-body">
        <Link to={`/product/${p.slug}`} className="card-title">{p.name}</Link>
        <Price p={p} />
        {!choose && !p.gone && <div className="sizes sizes--sm">
          {p.sizes.map(s => <button key={s} disabled={isOut(s)} className={"size" + (size === s ? " is-on" : "") + (isOut(s) ? " is-out" : "")} onClick={() => { setSize(s); setErr(false); }}>{s}</button>)}
        </div>}
        {err && <span className="err small">Pick a size first</span>}
        <button className="btn btn--ink btn--block" disabled={p.gone} onClick={move}><Icon name="bag" size={16} /> {p.gone ? "Sold out" : choose ? "Choose options" : "Move to bag"}</button>
      </div>
    </article>
  );
}

function WishlistPage() {
  const { state, toast } = useStore();
  const items = state.wishlist.map(getProduct).filter(Boolean);
  const total = items.reduce((s, p) => s + p.price, 0);
  const share = () => {
    try { navigator.clipboard.writeText(items.map(p => p.name).join(", ")); toast("Wishlist names copied — ready to share"); }
    catch (e) { toast("Couldn't copy on this browser"); }
  };
  return (
    <main className="page-pad">
      <div className="container">
        <Breadcrumbs items={[{ to: "/", label: "Home" }, { label: "Wishlist" }]} />
        <div className="page-title">
          <h1>Wishlist</h1>
          {items.length > 0 && (
            <div className="page-title-actions">
              <span className="muted">{items.length} saved · {formatINR(total)}</span>
              <button className="btn btn--ghost btn--sm" onClick={share}>Copy list</button>
            </div>
          )}
        </div>
        {items.length === 0 ? (
          <EmptyState icon="heart" title="Nothing saved yet" text="Tap the heart on any piece and it will be kept here." cta={<Link to="/shop" className="btn btn--ink">Shop all</Link>} />
        ) : (
          <div className="grid grid--4">{items.map((p, i) => <WishItem key={p.id} p={p} index={i} />)}</div>
        )}
        {items.length === 0 && (
          <section className="section">
            <SectionHead title="Bestsellers to start with" />
            <div className="grid grid--4">{PRODUCTS.filter(p => p.tags.includes("bestseller")).slice(0, 4).map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
