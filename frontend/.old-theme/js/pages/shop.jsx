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
  useReveal();
  const q = route.query;
  const [bands, setBands] = useState([]);
  const [sizes, setSizes] = useState(q.size ? [q.size] : []);
  const [onlySale, setOnlySale] = useState(false);
  const [onlyFeeding, setOnlyFeeding] = useState(q.feeding === "1");
  const [onlyMto, setOnlyMto] = useState(false);
  useEffect(() => { if (q.size) setSizes([q.size]); if (q.feeding === "1") setOnlyFeeding(true); }, [q.size, q.feeding]);
  const [dense, setDense] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useLockScroll(filtersOpen);

  const setQ = patch => navigate(buildQuery({ ...q, ...patch }));
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

  const list = useMemo(() => {
    let r = PRODUCTS.slice();
    if (q.cat) r = r.filter(p => p.category === q.cat);
    if (q.land) r = r.filter(p => p.landscape === q.land);
    if (q.tag) r = r.filter(p => p.tags.includes(q.tag));
    if (q.q) {
      const t = q.q.toLowerCase();
      r = r.filter(p => [p.name, p.tamil, p.fabric, getCat(p.category).name, getLand(p.landscape).name, p.tags.join(" "), ...p.colors.map(c => c.name)].join(" ").toLowerCase().includes(t));
    }
    if (bands.length) r = r.filter(p => bands.some(b => PRICE_BANDS.find(x => x.id === b).test(p)));
    if (sizes.length) r = r.filter(p => sizes.some(s => p.sizes.includes(s) && !p.soldOut.includes(s)));
    if (onlySale) r = r.filter(p => p.mrp);
    if (onlyFeeding) r = r.filter(p => p.feeding);
    if (onlyMto) r = r.filter(p => p.madeToOrder);
    if (q.length) r = r.filter(p => p.lengths && p.lengths.includes(q.length));
    switch (q.sort) {
      case "new": r.sort((a, b) => a.added - b.added); break;
      case "price-asc": r.sort((a, b) => a.price - b.price); break;
      case "price-desc": r.sort((a, b) => b.price - a.price); break;
      case "rating": r.sort((a, b) => b.rating - a.rating); break;
    }
    return r;
  }, [q.cat, q.land, q.tag, q.q, q.sort, q.length, bands, sizes, onlySale, onlyFeeding, onlyMto]);

  const land = q.land && getLand(q.land);
  const cat = q.cat && getCat(q.cat);
  const title = q.q ? `“${q.q}”` : land ? land.name : cat ? cat.name : q.tag === "festive" ? "The Festive Edit" : q.tag === "bestseller" ? "Bestsellers" : q.tag === "new" ? "New Arrivals" : "Shop All";
  const tamil = land ? land.tamil : cat ? cat.tamil : "அனைத்தும்";
  const sub = land ? land.blurb : cat ? `${cat.note}. Every ${cat.name.toLowerCase().replace(/s$/, "")} handwoven or hand-finished in Tamil Nadu.` : "Every piece in the house — five landscapes, six silhouettes, one quiet idea: clothes made slowly, by name.";

  const activeChips = [
    cat && { label: cat.name, clear: () => setQ({ cat: "" }) },
    land && { label: land.name, clear: () => setQ({ land: "" }) },
    q.tag && { label: q.tag[0].toUpperCase() + q.tag.slice(1), clear: () => setQ({ tag: "" }) },
    q.q && { label: `Search: ${q.q}`, clear: () => setQ({ q: "" }) },
    ...bands.map(b => ({ label: PRICE_BANDS.find(x => x.id === b).label, clear: () => toggle(bands, setBands, b) })),
    ...sizes.map(s => ({ label: `Size ${s}`, clear: () => toggle(sizes, setSizes, s) })),
    onlySale && { label: "On sale", clear: () => setOnlySale(false) },
    onlyFeeding && { label: "Feeding-friendly", clear: () => { setOnlyFeeding(false); q.feeding && setQ({ feeding: "" }); } },
    onlyMto && { label: "Made to order", clear: () => setOnlyMto(false) },
    q.length && { label: `Length ${q.length}`, clear: () => setQ({ length: "" }) },
  ].filter(Boolean);
  const clearAll = () => { setBands([]); setSizes([]); setOnlySale(false); setOnlyFeeding(false); setOnlyMto(false); navigate("/shop" + (q.sort ? "?sort=" + q.sort : "")); };

  const Filters = (
    <div className="filters">
      <div className="filter-group">
        <h4>Category</h4>
        <button className={"filter-opt" + (!q.cat ? " is-on" : "")} onClick={() => setQ({ cat: "" })}>All <span>{PRODUCTS.length}</span></button>
        {CATEGORIES.map(c => (
          <button key={c.id} className={"filter-opt" + (q.cat === c.id ? " is-on" : "")} onClick={() => setQ({ cat: q.cat === c.id ? "" : c.id })}>
            {c.name} <span>{PRODUCTS.filter(p => p.category === c.id).length}</span>
          </button>
        ))}
      </div>
      <div className="filter-group">
        <h4>Landscape</h4>
        <div className="land-chips">
          {LANDSCAPES.map(l => (
            <button key={l.id} className={"land-chip" + (q.land === l.id ? " is-on" : "")} style={{ "--c": l.colors[0] }} onClick={() => setQ({ land: q.land === l.id ? "" : l.id })}>
              <i /> {l.name}
            </button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <h4>Price</h4>
        {PRICE_BANDS.map(b => (
          <label key={b.id} className="check"><input type="checkbox" checked={bands.includes(b.id)} onChange={() => toggle(bands, setBands, b.id)} /><span />{b.label}</label>
        ))}
      </div>
      <div className="filter-group">
        <h4>Size</h4>
        <div className="sizes sizes--sm">
          {ALL_SIZES.map(s => <button key={s} className={"size" + (sizes.includes(s) ? " is-on" : "")} onClick={() => toggle(sizes, setSizes, s)}>{s}</button>)}
        </div>
      </div>
      <div className="filter-group">
        <h4>Made for you</h4>
        <label className="switch"><input type="checkbox" checked={onlyFeeding} onChange={e => setOnlyFeeding(e.target.checked)} /><span />Feeding-friendly</label>
        <label className="switch"><input type="checkbox" checked={onlyMto} onChange={e => setOnlyMto(e.target.checked)} /><span />Made to order</label>
        <label className="switch"><input type="checkbox" checked={onlySale} onChange={e => setOnlySale(e.target.checked)} /><span />Only show offers</label>
      </div>
    </div>
  );

  return (
    <main className="shop">
      <section className="shop-hero" style={land ? { "--c1": land.colors[0], "--c3": land.colors[2] } : null}>
        {land && <div className="shop-hero-art"><LandscapeArt id={land.id} /></div>}
        <div className="container">
          <Breadcrumbs items={[{ to: "/", label: "Home" }, { to: "/shop", label: "Shop" }, ...(cat || land || q.tag || q.q ? [{ label: title }] : [])]} />
          <h1>{title} <span className="ta">{tamil}</span></h1>
          <p>{sub}</p>
        </div>
      </section>

      <div className="container shop-layout">
        <aside className="shop-side">{Filters}</aside>

        <div className="shop-main">
          <div className="shop-bar">
            <button className="btn btn--ghost btn--sm only-tablet" onClick={() => setFiltersOpen(true)}><Icon name="filter" size={16} /> Filters {activeChips.length > 0 && `(${activeChips.length})`}</button>
            <span className="muted">{list.length} piece{list.length !== 1 && "s"}</span>
            <div className="shop-bar-right">
              <div className="density hide-xs" role="group" aria-label="Grid density">
                <button aria-pressed={!dense} className={!dense ? "is-on" : ""} onClick={() => setDense(false)} aria-label="3 per row" title="3 per row"><i /><i /><i /></button>
                <button aria-pressed={dense} className={dense ? "is-on" : ""} onClick={() => setDense(true)} aria-label="4 per row" title="4 per row"><i /><i /><i /><i /></button>
              </div>
              <label className="select">
                <span className="sr-only">Sort</span>
                <select value={q.sort || "featured"} onChange={e => setQ({ sort: e.target.value === "featured" ? "" : e.target.value })}>
                  {SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </label>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="active-chips">
              {activeChips.map((c, i) => <button key={i} className="pill pill--x" onClick={c.clear}>{c.label} <Icon name="close" size={12} /></button>)}
              <button className="link-btn" onClick={clearAll}>Clear all</button>
            </div>
          )}

          {list.length === 0 ? (
            <EmptyState icon="search" title="Nothing blooms here yet" text="Try removing a filter or two — or browse everything." cta={<button className="btn btn--ink" onClick={clearAll}>Clear filters</button>} />
          ) : (
            <div className={"grid " + (dense ? "grid--4" : "grid--3")} key={route.path + JSON.stringify(q) + bands + sizes + onlySale + onlyFeeding + onlyMto}>
              {list.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
            </div>
          )}

          {!land && !q.q && (
            <div className="shop-lands">
              <p className="eyebrow">Wander another landscape</p>
              <div className="shop-lands-row">
                {LANDSCAPES.map(l => (
                  <Link key={l.id} to={`/shop?land=${l.id}`} className="shop-land">
                    <LandscapeArt id={l.id} /><span><b>{l.name}</b><em>{l.land}</em></span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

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
