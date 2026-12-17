/* ------------------------------------------------------------------
   Cart page + shared order summary
------------------------------------------------------------------- */

function CouponBox() {
  const { state, dispatch, totals, toast } = useStore();
  const [code, setCode] = useState("");
  const [err, setErr] = useState(null);
  const apply = e => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!COUPONS[c]) return setErr("That code doesn't exist — try FIRSTBUD");
    setErr(null); setCode("");
    dispatch({ type: "coupon/set", code: c });
    toast(`${c} applied — ${COUPONS[c].label}`);
  };
  if (state.coupon) {
    return (
      <div className="coupon-applied">
        <Icon name="tag" size={18} />
        <div><b>{state.coupon}</b><span className={"small " + (totals.couponError ? "err" : "good")}>{totals.couponError || COUPONS[state.coupon].label}</span></div>
        <button className="link-btn small" onClick={() => dispatch({ type: "coupon/set", code: null })}>Remove</button>
      </div>
    );
  }
  return (
    <form className="coupon" onSubmit={apply}>
      <div className="field-inline">
        <input className="input" placeholder="Coupon code" value={code} onChange={e => { setCode(e.target.value); setErr(null); }} aria-label="Coupon code" />
        <button className="btn btn--ghost" type="submit">Apply</button>
      </div>
      {err && <p className="err small">{err}</p>}
      <div className="coupon-list">
        {Object.entries(COUPONS).map(([k, v]) => (
          <button type="button" key={k} className="coupon-chip" onClick={() => { dispatch({ type: "coupon/set", code: k }); toast(`${k} applied`); }}>
            <b>{k}</b><span>{v.label}</span>
          </button>
        ))}
      </div>
    </form>
  );
}

function OrderSummary({ cta, compact }) {
  const { totals, state } = useStore();
  return (
    <div className="summary">
      <h3>Order summary</h3>
      {compact && (
        <div className="summary-lines">
          {totals.lines.map(l => (
            <div className="summary-line" key={l.key}>
              <div className="summary-img"><ProductArt product={l.product} colorIndex={l.colorIndex} /><span>{l.qty}</span></div>
              <div><b>{l.product.name}</b><span className="muted small">{lineOptions(l)}</span></div>
              <b>{formatINR(l.lineTotal)}</b>
            </div>
          ))}
        </div>
      )}
      <CouponBox />
      <div className="sum-rows">
        <div className="sum-row"><span>Bag total (MRP)</span><span>{formatINR(totals.mrpTotal)}</span></div>
        {totals.mrpTotal > totals.subtotal && <div className="sum-row good"><span>Discount on MRP</span><span>−{formatINR(totals.mrpTotal - totals.subtotal)}</span></div>}
        {totals.discount > 0 && <div className="sum-row good"><span>Coupon ({state.coupon})</span><span>−{formatINR(totals.discount)}</span></div>}
        <div className="sum-row"><span>Shipping</span><span>{totals.shipping ? formatINR(totals.shipping) : <span className="good">Free</span>}</span></div>
        <div className="sum-row sum-total"><span>Total</span><b>{formatINR(totals.total)}</b></div>
        {totals.savings > 0 && <p className="savings"><Icon name="sparkle" size={14} /> You're saving {formatINR(totals.savings)} on this order</p>}
      </div>
      {cta}
      <div className="summary-trust">
        <span><Icon name="return" size={16} /> 7-day returns</span>
        <span><Icon name="truck" size={16} /> Ships in 48h</span>
        <span><Icon name="check" size={16} /> Secure checkout</span>
      </div>
    </div>
  );
}

function CartPage() {
  const { totals, dispatch, toggleWish, inWish, state } = useStore();
  useReveal();
  const saveForLater = l => {
    if (!inWish(l.id)) toggleWish(l.product);
    dispatch({ type: "cart/remove", key: l.key });
  };
  const wishItems = state.wishlist.map(getProduct).filter(p => p && !state.cart.some(l => l.id === p.id)).slice(0, 4);

  return (
    <main className="page-pad">
      <div className="container">
        <Breadcrumbs items={[{ to: "/", label: "Home" }, { label: "Bag" }]} />
        <div className="page-title">
          <h1>Your bag <span className="ta">பை</span></h1>
          {totals.count > 0 && <span className="muted">{totals.count} item{totals.count > 1 && "s"}</span>}
        </div>

        {totals.lines.length === 0 ? (
          <EmptyState icon="bag" title="Your bag is empty — for now" text="Every great wardrobe starts with one piece. Find yours." cta={<Link to="/shop" className="btn btn--ink">Start shopping</Link>} />
        ) : (
          <div className="cart-layout">
            <div className="cart-main">
              <FreeShipMeter subtotal={totals.subtotal} />
              <div className="cart-lines">
                {totals.lines.map(l => (
                  <div className="cart-line" key={l.key} data-reveal>
                    <Link to={`/product/${l.product.slug}`} className="cart-line-img"><ProductArt product={l.product} colorIndex={l.colorIndex} /></Link>
                    <div className="cart-line-info">
                      <div className="cart-line-top">
                        <div>
                          <span className="eyebrow">{getLand(l.product.landscape).name}</span>
                          <Link to={`/product/${l.product.slug}`} className="cart-line-name">{l.product.name}</Link>
                          <span className="muted small">{l.product.fabric}</span>
                          {(l.length || feedingLabel(l.feeding) || l.product.madeToOrder) && (
                            <div className="line-tags">
                              {l.length && <span className="chip-mini">{l.length} length</span>}
                              {feedingLabel(l.feeding) && <span className="chip-mini">{feedingLabel(l.feeding)}</span>}
                              {l.product.madeToOrder && <span className="chip-mini chip-mini--accent">Made to order</span>}
                            </div>
                          )}
                          {l.note && <span className="small muted">“{l.note}”</span>}
                        </div>
                        <div className="cart-line-price">
                          <b>{formatINR(l.lineTotal)}</b>
                          {l.product.mrp && <s className="muted small">{formatINR(l.product.mrp * l.qty)}</s>}
                        </div>
                      </div>
                      <div className="cart-line-opts">
                        <label className="select select--sm">
                          <span>Size</span>
                          <select value={l.size} onChange={e => {
                            dispatch({ type: "cart/remove", key: l.key });
                            dispatch({ type: "cart/add", id: l.id, size: e.target.value, colorIndex: l.colorIndex, qty: l.qty, feeding: l.feeding, length: l.length, note: l.note });
                          }}>
                            {l.product.sizes.map(s => <option key={s} disabled={l.product.soldOut.includes(s)}>{s}</option>)}
                          </select>
                        </label>
                        <span className="cart-color"><i style={{ background: l.product.colors[l.colorIndex].hex }} />{l.product.colors[l.colorIndex].name}</span>
                        <QtyStepper small value={l.qty} onChange={q => dispatch({ type: "cart/qty", key: l.key, qty: q })} />
                      </div>
                      <div className="cart-line-actions">
                        <button className="link-btn small" onClick={() => saveForLater(l)}><Icon name="heart" size={14} /> Save for later</button>
                        <button className="link-btn small" onClick={() => dispatch({ type: "cart/remove", key: l.key })}><Icon name="trash" size={14} /> Remove</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="cart-gift">
                <Icon name="sparkle" size={20} />
                <div><b>Every order comes gift-ready</b><p className="muted small">Wrapped in muslin with a handwritten note and the weaver's card. Add a message at checkout.</p></div>
              </div>
            </div>
            <aside className="cart-side">
              <OrderSummary cta={<Link to="/checkout" className="btn btn--ink btn--block btn--lg">Proceed to checkout <Icon name="arrow" size={18} /></Link>} />
            </aside>
          </div>
        )}

        {wishItems.length > 0 && (
          <section className="section">
            <SectionHead eyebrow="From your wishlist" title="Still thinking about these?" action={<Link to="/wishlist" className="link-arrow">Open wishlist <Icon name="arrow" size={16} /></Link>} />
            <div className="grid grid--4">{wishItems.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
