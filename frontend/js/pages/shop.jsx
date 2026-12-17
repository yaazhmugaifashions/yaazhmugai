/* ------------------------------------------------------------------
   Shop / listing page with filters & sort
------------------------------------------------------------------- */

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "new", label: "Newest" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "rating", label: "Top rated" },
];
const PRICE_BANDS = [
  { id: "u2", label: "Under ₹2,000", test: p => p.price < 2000 },
  { id: "2-4", label: "₹2,000 – ₹4,000", test: p => p.price >= 2000 && p.price <= 4000 },
  { id: "4-8", label: "₹4,000 – ₹8,000", test: p => p.price > 4000 && p.price <= 8000 },
  { id: "8p", label: "Above ₹8,000", test: p => p.price > 8000 },
];

function buildQuery(q) {
  const s = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  return "/shop" + (s ? "?" + s : "");
}

function ShopPage({ route }) {
  const q = route.query;
  const [bands, setBands] = useState([]);
  const [sizes, setSizes] = useState(q.size ? [q.size] : []);
  const [onlySale, setOnlySale] = useState(false);
  const [onlyFeeding, setOnlyFeeding] = useState(q.feeding === "1");
  useEffect(() => { if (q.size) setSizes([q.size]); if (q.feeding === "1") setOnlyFeeding(true); }, [q.size, q.feeding]);
  const [dense, setDense] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useLockScroll(filtersOpen);

  const setQ = patch => navigate(buildQuery({ ...q, ...patch }));
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

  const list = useMemo(() => {
    let r = PRODUCTS.slice();
    if (q.cat) r = r.filter(p => p.category === q.cat);
    if (q.edit) r = r.filter(p => p.edit === q.edit);
    if (q.hue) r = r.filter(p => p.hue === q.hue);
    if (q.tag) r = r.filter(p => p.tags.includes(q.tag));
    if (q.q) {
      const t = q.q.toLowerCase();
      r = r.filter(p => searchText(p).includes(t));
    }
    if (q.under) r = r.filter(p => p.price < +q.under);
    if (bands.length) r = r.filter(p => bands.some(b => PRICE_BANDS.find(x => x.id === b).test(p)));
    if (sizes.length) r = r.filter(p => sizes.some(s => p.sizes.includes(s) && !p.soldOut.includes(s)));
    if (onlySale) r = r.filter(p => p.mrp);
    if (onlyFeeding) r = r.filter(p => p.feeding);
    if (q.length) r = r.filter(p => p.lengths && p.lengths.includes(q.length + '"'));
    switch (q.sort) {
      case "new": r.sort((a, b) => b.added - a.added); break;
      case "price-asc": r.sort((a, b) => a.price - b.price); break;
      case "price-desc": r.sort((a, b) => b.price - a.price); break;
      case "rating": r.sort((a, b) => b.rating - a.rating); break;
    }
    return r;
  }, [PRODUCTS, q.cat, q.edit, q.hue, q.tag, q.q, q.sort, q.length, q.under, bands, sizes, onlySale, onlyFeeding]);

  const edit = q.edit && getEdit(q.edit);
  const hue = q.hue && getHue(q.hue);
  const cat = q.cat && getCat(q.cat);
  const title = q.q ? `“${q.q}”` : cat ? cat.name : edit ? edit.name : hue ? hue.name : q.under ? `Under ${formatINR(+q.under)}` : q.tag === "bestseller" ? "Bestsellers" : q.tag === "new" ? "New in" : q.feeding === "1" ? "Feeding-friendly" : q.size ? `Size ${q.size}` : "Shop all";
  const sub = q.q ? "" : cat ? cat.note && cat.note + "." : edit ? edit.line : SETTINGS.heroText;

  const activeChips = [
    cat && { label: cat.name, clear: () => setQ({ cat: "" }) },
    edit && { label: edit.name, clear: () => setQ({ edit: "" }) },
    hue && { label: hue.name, clear: () => setQ({ hue: "" }) },
    q.tag && { label: q.tag === "new" ? "New in" : "Bestsellers", clear: () => setQ({ tag: "" }) },
    q.under && { label: `Under ${formatINR(+q.under)}`, clear: () => setQ({ under: "" }) },
    q.q && { label: `Search: ${q.q}`, clear: () => setQ({ q: "" }) },
    ...bands.map(b => ({ label: PRICE_BANDS.find(x => x.id === b).label, clear: () => toggle(bands, setBands, b) })),
    ...sizes.map(s => ({ label: `Size ${s}`, clear: () => toggle(sizes, setSizes, s) })),
    onlySale && { label: "On sale", clear: () => setOnlySale(false) },
    onlyFeeding && { label: "Feeding-friendly", clear: () => { setOnlyFeeding(false); q.feeding && setQ({ feeding: "" }); } },
    q.length && { label: `Length ${q.length}"`, clear: () => setQ({ length: "" }) },
  ].filter(Boolean);
  const clearAll = () => { setBands([]); setSizes([]); setOnlySale(false); setOnlyFeeding(false); navigate("/shop" + (q.sort ? "?sort=" + q.sort : "")); };

  const Filters = (
    <div className="filters">
      <div className="filter-group">
        <h4>Occasion</h4>
        <div className="opts">{EDITS.map(e => <button key={e.id} className={q.edit === e.id ? "is-on" : ""} onClick={() => setQ({ edit: q.edit === e.id ? "" : e.id })}>{e.name}</button>)}</div>
      </div>
      <div className="filter-group">
        <h4>Price</h4>
        {PRICE_BANDS.map(b => (
          <label key={b.id} className="check"><input type="checkbox" checked={bands.includes(b.id)} onChange={() => toggle(bands, setBands, b.id)} /><span />{b.label}</label>
        ))}
      </div>
      <div className="filter-group">
        <h4>Size</h4>
        <div className="opts">
          {ALL_SIZES.map(s => <button key={s} className={sizes.includes(s) ? "is-on" : ""} onClick={() => toggle(sizes, setSizes, s)}>{s}</button>)}
        </div>
      </div>
      <div className="filter-group">
        <h4>Options</h4>
        <label className="switch"><input type="checkbox" checked={onlyFeeding} onChange={e => setOnlyFeeding(e.target.checked)} /><span />Feeding-friendly</label>
        <label className="switch"><input type="checkbox" checked={onlySale} onChange={e => setOnlySale(e.target.checked)} /><span />Only show offers</label>
      </div>
    </div>
  );

  return (
    <main className="shop">
      <div className="shop-head pad">
        <h1>{title}<sup aria-hidden="true">{list.length}</sup></h1>
        {sub && <p>{sub}</p>}
      </div>
      <nav className="shop-tabs" aria-label="Category">
        {[{ id: "", name: "Everything" }, ...CATEGORIES].map(c => {
          const pic = PRODUCTS.find(p => (!c.id || p.category === c.id) && !p.gone) || PRODUCTS[0];
          return <button key={c.id} className={(q.cat || "") === c.id ? "is-on" : ""} aria-pressed={(q.cat || "") === c.id} onClick={() => setQ({ cat: c.id, length: "" })}>{pic && <span className="shop-tab-pic" aria-hidden="true"><ProductArt product={pic} /></span>}{c.name}</button>;
        })}
      </nav>
      <div className="shop-bar">
        <button className="btn btn--ghost btn--sm" onClick={() => setFiltersOpen(true)}><Icon name="filter" size={16} /> Filters</button>
        <div className="hue-row" role="group" aria-label="Colour">
          {HUES.map(h => <button key={h.id} className={"hue" + (q.hue === h.id ? " is-on" : "")} style={{ "--c": h.hex }} title={h.name} aria-label={h.name} aria-pressed={q.hue === h.id} onClick={() => setQ({ hue: q.hue === h.id ? "" : h.id })} />)}
        </div>
        <span className="shop-count" aria-live="polite">{list.length} {list.length === 1 ? "piece" : "pieces"}</span>
        <div className="density" role="group" aria-label="Picture size">
          <button aria-pressed={!dense} className={!dense ? "is-on" : ""} onClick={() => setDense(false)} aria-label="Larger pictures"><i /><i /></button>
          <button aria-pressed={dense} className={dense ? "is-on" : ""} onClick={() => setDense(true)} aria-label="Smaller pictures"><i /><i /><i /></button>
        </div>
        <label className="select">
          <span className="sr-only">Sort</span>
          <select value={q.sort || "featured"} onChange={e => setQ({ sort: e.target.value === "featured" ? "" : e.target.value })}>
            {SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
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

      <div className={"drawer drawer--left" + (filtersOpen ? " is-open" : "")} aria-hidden={!filtersOpen}>
        <div className="drawer-scrim" onClick={() => setFiltersOpen(false)} />
        <aside className="drawer-panel" role="dialog" aria-label="Filters">
          <div className="drawer-head"><h3>Filters</h3><button className="icon-btn" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><Icon name="close" /></button></div>
          <div className="drawer-scroll">{Filters}</div>
          <div className="drawer-foot drawer-btns">
            <button className="btn btn--ghost" onClick={clearAll}>Clear</button>
            <button className="btn btn--ink" onClick={() => setFiltersOpen(false)}>Show {list.length}</button>
          </div>
        </aside>
      </div>
    </main>
  );
}
