/* ------------------------------------------------------------------
   Cart page + shared order summary
------------------------------------------------------------------- */

function CouponBox() {
  const { state, dispatch, totals, applyCoupon } = useStore();
  const [code, setCode] = useState("");
  const [err, setErr] = useState(null);
  const use = c => applyCoupon(c).then(() => { setErr(null); setCode(""); }, e => setErr(e.message));
  if (state.coupon) {
    return (
      <div className="coupon-applied">
        <Icon name="tag" size={18} />
        <div><b>{state.coupon.code}</b><span className={"small " + (totals.couponError ? "err" : "good")}>{totals.couponError || state.coupon.label}</span></div>
        <button type="button" className="link-btn small" onClick={() => dispatch({ type: "coupon/set", coupon: null })}>Remove</button>
      </div>
    );
  }
  return (
    <form className="coupon" onSubmit={e => { e.preventDefault(); if (code.trim()) use(code); }}>
      <div className="field-inline">
        <input className="input" placeholder="Coupon code" value={code} onChange={e => { setCode(e.target.value); setErr(null); }} aria-label="Coupon code" />
        <button className="btn btn--ghost" type="submit">Apply</button>
      </div>
      {err && <p className="err small" role="alert">{err}</p>}
      {PUBLIC_COUPONS.length > 0 && <div className="coupon-list">
        {PUBLIC_COUPONS.map(c => <button type="button" key={c.code} className="coupon-chip" onClick={() => use(c.code)}><b>{c.code}</b><span>{c.label}</span></button>)}
      </div>}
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
        {totals.combo.discount > 0 && <div className="sum-row good"><span>Combo offer</span><span>−{formatINR(totals.combo.discount)}</span></div>}
        {totals.couponOff > 0 && <div className="sum-row good"><span>Coupon ({state.coupon.code})</span><span>−{formatINR(totals.couponOff)}</span></div>}
        <div className="sum-row"><span>Shipping</span><span>{totals.shipping ? formatINR(totals.shipping) : <span className="good">Free</span>}</span></div>
        <div className="sum-row sum-total"><span>Total</span><b>{formatINR(totals.total)}</b></div>
        {totals.savings > 0 && <p className="savings"><Icon name="sparkle" size={14} /> You're saving {formatINR(totals.savings)} on this order</p>}
      </div>
      {cta}
      <div className="summary-trust">
        {SETTINGS.returnDays > 0 && <span><Icon name="return" size={16} /> {SETTINGS.returnDays}-day returns</span>}
        <span><Icon name="truck" size={16} /> Delivered across India</span>
        <span><Icon name="check" size={16} /> Secure checkout</span>
      </div>
    </div>
  );
}

function CartPage() {
  const { totals, dispatch, toggleWish, inWish, state } = useStore();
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
          <h1>Your bag</h1>
          {totals.count > 0 && <span className="muted">{totals.count} item{totals.count > 1 && "s"}</span>}
        </div>

        {totals.lines.length === 0 ? (
          <EmptyState icon="bag" title="Your bag is empty" text="Anything you add will stay here until you're ready." cta={<Link to="/shop" className="btn btn--ink">Start shopping</Link>} />
        ) : (
          <div className="cart-layout">
            <div className="cart-main">
              <FreeShipMeter subtotal={totals.subtotal} />
              <ComboMeter />
              <div className="cart-lines">
                {totals.lines.map(l => (
                  <div className="cart-line" key={l.key}>
                    <Link to={`/product/${l.product.slug}`} className="cart-line-img"><ProductArt product={l.product} colorIndex={l.colorIndex} /></Link>
                    <div className="cart-line-info">
                      <div className="cart-line-top">
                        <div>
                          <Link to={`/product/${l.product.slug}`} className="cart-line-name">{l.product.name}</Link>
                          <span className="muted small">{l.product.fabric}</span>
                          {(l.length || feedingLabel(l.feeding)) && (
                            <div className="line-tags">
                              {l.length && <span className="chip-mini">{l.length} length</span>}
                              {feedingLabel(l.feeding) && <span className="chip-mini">{feedingLabel(l.feeding)}</span>}
                            </div>
                          )}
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
                            dispatch({ type: "cart/add", id: l.id, size: e.target.value, colorId: l.colorId, qty: l.qty, feeding: l.feeding, length: l.length });
                          }}>
                            {l.product.sizes.map(s => <option key={s} disabled={s !== l.size && !stockOf(l.product, l.colorIndex, s, l.length, l.feeding)}>{s}</option>)}
                          </select>
                        </label>
                        <span className="cart-color"><i style={{ background: l.product.colors[l.colorIndex].hex }} />{l.product.colors[l.colorIndex].name}</span>
                        <QtyStepper small value={l.qty} max={l.left} onChange={q => dispatch({ type: "cart/qty", key: l.key, qty: q })} />
                      </div>
                      <StockNote l={l} />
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
                <div><b>Sending a gift?</b><p className="muted small">Add a message at checkout and we'll include it with your order.</p></div>
              </div>
            </div>
            <aside className="cart-side">
              <OrderSummary cta={<Link to="/checkout" className="btn btn--hot btn--block btn--lg">Proceed to checkout <Icon name="arrow" size={18} /></Link>} />
            </aside>
          </div>
        )}

        {wishItems.length > 0 && (
          <section className="section">
            <SectionHead title="Still on your wishlist" action={<Link to="/wishlist" className="link-arrow">Open wishlist <Icon name="arrow" size={16} /></Link>} />
            <div className="grid grid--4">{wishItems.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
