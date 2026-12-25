/* ------------------------------------------------------------------
   Shop / listing page. Filters and sort live in the address (see
   passes() in data.js) and are all set from the Filters panel.
------------------------------------------------------------------- */

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "new", label: "Newest" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "rating", label: "Top rated" },
];
const SHOW_COLOURS = false; // the colour filter is hidden for now; true brings it back

function sortPieces(list, sort) {
  const r = list.slice();
  switch (sort) {
    case "new": return r.sort((a, b) => b.added - a.added);
    case "price-asc": return r.sort((a, b) => a.price - b.price);
    case "price-desc": return r.sort((a, b) => b.price - a.price);
    case "rating": return r.sort((a, b) => b.rating - a.rating);
    default: return r; // featured: the order set in the admin panel
  }
}

function ShopPage({ route }) {
  const q = route.query;
  const [dense, setDense] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useLockScroll(filtersOpen);
  useEscape(() => setFiltersOpen(false), filtersOpen);

  // a new category is a new page; a filter only changes this one
  const setQ = (patch, replace = true) => navigate(shopLink({ ...q, ...patch }), { replace });
  const toggleIn = (key, v) => { const now = listOf(q[key]); setQ({ [key]: (now.includes(v) ? now.filter(x => x !== v) : [...now, v]).join(",") }); };
  const key = shopLink(q);
  const list = useMemo(() => sortPieces(PRODUCTS.filter(p => passes(p, q)), q.sort), [PRODUCTS, key]);

  const edit = q.edit && getEdit(q.edit);
  const hue = q.hue && getHue(q.hue);
  const cat = q.cat && getCat(q.cat);
  const combo = q.tag === "combo";
  const kind = kindFor(q);
  const kinds = cat ? kindsOf(cat) : [];
  const title = q.q ? `“${q.q}”` : kind ? kind.name : cat ? cat.name : edit ? edit.name : hue ? hue.name : q.under ? `Under ${formatINR(+q.under)}`
    : q.tag === "bestseller" ? "Bestsellers" : q.tag === "new" ? "New arrivals" : combo ? "Combo offer" : q.feeding === "1" ? "Feeding-friendly" : q.feeding === "0" ? "Non-feeding" : "All products";
  const sub = q.q ? "" : cat ? cat.note && cat.note + "." : edit ? edit.line : combo ? (list.length ? `${comboLabel()}. Add ${COMBO_SIZE} to your bag and the offer is applied.` : "") : SETTINGS.heroText;

  const sortLabel = q.sort && q.sort !== "featured" && SORTS.find(s => s.id === q.sort);
  const activeChips = [
    cat && { label: cat.name, clear: () => setQ({ cat: "", length: "" }) },
    edit && { label: edit.name, clear: () => setQ({ edit: "" }) },
    hue && { label: hue.name, clear: () => setQ({ hue: "" }) },
    q.tag && { label: { new: "New arrivals", combo: "Combo offer" }[q.tag] || "Bestsellers", clear: () => setQ({ tag: "" }) },
    q.under && { label: `Under ${formatINR(+q.under)}`, clear: () => setQ({ under: "" }) },
    q.q && { label: `Search: ${q.q}`, clear: () => setQ({ q: "" }) },
    ...listOf(q.price).map(id => PRICE_BANDS.find(b => b.id === id)).filter(Boolean).map(b => ({ label: b.label, clear: () => toggleIn("price", b.id) })),
    ...listOf(q.size).map(s => ({ label: `Size ${s}`, clear: () => toggleIn("size", s) })),
    q.feeding === "1" && { label: "Feeding-friendly", clear: () => setQ({ feeding: "" }) },
    q.feeding === "0" && { label: "Non-feeding", clear: () => setQ({ feeding: "" }) },
    q.sale === "1" && { label: "On offer", clear: () => setQ({ sale: "" }) },
    q.length && { label: `Length ${q.length}"`, clear: () => setQ({ length: "" }) },
  ].filter(Boolean);
  const clearAll = () => navigate("/shop", { replace: true });
  // what the Filters button counts: everything set from the panel
  const panelCount = [q.edit, ...listOf(q.price), ...listOf(q.size), q.feeding, q.sale, sortLabel].filter(Boolean).length;

  const Filters = (
    <div className="filters">
      <div className="filter-group" role="radiogroup" aria-label="Sort by">
        <h4>Sort by</h4>
        {SORTS.map(s => (
          <label key={s.id} className="radio"><input type="radio" name="sort" checked={(q.sort || "featured") === s.id} onChange={() => setQ({ sort: s.id === "featured" ? "" : s.id })} /><span />{s.label}</label>
        ))}
      </div>
      {EDITS.length > 0 && (
        <div className="filter-group">
          <h4>Occasion</h4>
          <div className="opts">{EDITS.map(e => <button key={e.id} className={q.edit === e.id ? "is-on" : ""} aria-pressed={q.edit === e.id} onClick={() => setQ({ edit: q.edit === e.id ? "" : e.id })}>{e.name}</button>)}</div>
        </div>
      )}
      <div className="filter-group">
        <h4>Price</h4>
        {PRICE_BANDS.map(b => (
          <label key={b.id} className="check"><input type="checkbox" checked={listOf(q.price).includes(b.id)} onChange={() => toggleIn("price", b.id)} /><span />{b.label}</label>
        ))}
      </div>
      <div className="filter-group">
        <h4>Size</h4>
        <div className="opts">
          {ALL_SIZES.filter(s => PRODUCTS.some(p => p.sizes.includes(s))).map(s => <button key={s} className={listOf(q.size).includes(s) ? "is-on" : ""} aria-pressed={listOf(q.size).includes(s)} onClick={() => toggleIn("size", s)}>{s}</button>)}
        </div>
      </div>
      <div className="filter-group">
        <h4>Options</h4>
        <label className="switch"><input type="checkbox" checked={q.feeding === "1"} onChange={e => setQ({ feeding: e.target.checked ? "1" : "" })} /><span />Feeding-friendly</label>
        <label className="switch"><input type="checkbox" checked={q.feeding === "0"} onChange={e => setQ({ feeding: e.target.checked ? "0" : "" })} /><span />Non-feeding</label>
        <label className="switch"><input type="checkbox" checked={q.sale === "1"} onChange={e => setQ({ sale: e.target.checked ? "1" : "" })} /><span />Only show offers</label>
      </div>
    </div>
  );

  return (
    <main className="shop">
      <div className="shop-head pad">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <nav className="shop-tabs" aria-label="Category">
        {[{ id: "", name: "All" }, ...CATEGORIES, ...(comboPieces().length ? [{ id: "", name: "Combo offer", tag: "combo" }] : [])].map(c => {
          const pic = c.tag ? comboPieces()[0] : PRODUCTS.find(p => (!c.id || p.category === c.id) && !p.gone) || PRODUCTS[0];
          const on = (q.cat || "") === c.id && (!!c.id || combo === !!c.tag);
          return <button key={c.id || c.name} className={on ? "is-on" : ""} aria-pressed={on} onClick={() => setQ({ cat: c.id, tag: c.tag || (combo ? "" : q.tag), length: "", feeding: "", edit: "" }, false)}>{pic && <span className="shop-tab-pic" aria-hidden="true"><ProductArt product={pic} /></span>}{c.name}</button>;
        })}
      </nav>
      {kinds.length > 0 && (
        <nav className="shop-kinds pad" aria-label={`Kinds of ${cat.name.toLowerCase()}`}>
          <Link to={shopLink({ cat: cat.id, sort: q.sort })} className={!kind ? "is-on" : ""} aria-current={!kind ? "page" : undefined}>All {cat.nav ? cat.nav.toLowerCase() : cat.name.toLowerCase()}</Link>
          {kinds.map(k => <Link key={k.id} to={shopLink({ cat: cat.id, ...k.query, sort: q.sort })} className={kind && kind.id === k.id ? "is-on" : ""} aria-current={kind && kind.id === k.id ? "page" : undefined}>{k.short}</Link>)}
        </nav>
      )}
      {combo && <div className="pad"><ComboMeter /></div>}
      <div className="shop-bar">
        <button className="btn btn--ghost btn--sm" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
          <Icon name="filter" size={16} /> Filters and sort{panelCount > 0 && <span className="count-dot">{panelCount}</span>}
        </button>
        {SHOW_COLOURS && (
          <div className="hue-row" role="group" aria-label="Colour">
            {HUES.map(h => <button key={h.id} className={"hue" + (q.hue === h.id ? " is-on" : "")} style={{ "--c": h.hex }} title={h.name} aria-label={h.name} aria-pressed={q.hue === h.id} onClick={() => setQ({ hue: q.hue === h.id ? "" : h.id })} />)}
          </div>
        )}
        <span className="shop-count" aria-live="polite">{list.length} {list.length === 1 ? "piece" : "pieces"}{sortLabel && <span className="muted"> · {sortLabel.label}</span>}</span>
        <div className="density" role="group" aria-label="Picture size">
          <button aria-pressed={!dense} className={!dense ? "is-on" : ""} onClick={() => setDense(false)} aria-label="Larger pictures"><i /><i /></button>
          <button aria-pressed={dense} className={dense ? "is-on" : ""} onClick={() => setDense(true)} aria-label="Smaller pictures"><i /><i /><i /></button>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="active-chips pad">
          {activeChips.map((c, i) => <button key={i} className="pill" onClick={c.clear} aria-label={`Remove ${c.label}`}>{c.label} <Icon name="close" size={14} /></button>)}
          <button className="link-btn" onClick={clearAll}>Clear all</button>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState icon="search" title="Nothing matches all of that" text="Remove a filter or two and more will come back." cta={<button className="btn btn--ink" onClick={clearAll}>Clear filters</button>} />
      ) : (
        <div className={"grid pad" + (dense ? " is-dense" : !activeChips.length && !q.sort && list.length > 8 ? " grid--rhythm" : "")}>{list.map(p => <ProductCard key={p.id} p={p} />)}</div>
      )}

      <div className={"drawer drawer--left" + (filtersOpen ? " is-open" : "")} aria-hidden={!filtersOpen} inert={filtersOpen ? undefined : ""}>
        <div className="drawer-scrim" onClick={() => setFiltersOpen(false)} />
        <aside className="drawer-panel" role="dialog" aria-modal="true" aria-label="Filters and sort">
          <div className="drawer-head"><h3>Filters and sort</h3><button className="icon-btn" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><Icon name="close" /></button></div>
          <div className="drawer-scroll">{Filters}</div>
          <div className="drawer-foot drawer-btns">
            <button className="btn btn--ghost" onClick={clearAll}>Clear all</button>
            <button className="btn btn--ink" onClick={() => setFiltersOpen(false)}>Show {list.length} {list.length === 1 ? "piece" : "pieces"}</button>
          </div>
        </aside>
      </div>
    </main>
  );
}
