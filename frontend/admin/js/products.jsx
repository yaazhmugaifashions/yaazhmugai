/* ------------------------------------------------------------------
   Products: list, editor, photos and stock
------------------------------------------------------------------- */

const P_STATUS = { active: ["On sale", "good"], draft: ["Draft", ""], archived: ["Archived", "bad"] };

/* "any 3 for ₹999", or nothing while the offer is off */
const comboText = s => !s.comboOn || !(s.comboValue > 0) ? "" : s.comboKind === "price" ? `any 3 for ${inr(s.comboValue)}` : `${s.comboKind === "pct" ? s.comboValue + "%" : inr(s.comboValue)} off any 3`;

const SHOWS = [["", "Everything"], ["active", "On sale"], ["draft", "Drafts"], ["archived", "Archived"], ["out", "Sold out"], ["low", "Running low"], ["nophoto", "No photo"], ["combo", "Combo offer"]];
const showing = { active: p => p.status === "active", draft: p => p.status === "draft", archived: p => p.status === "archived", out: p => p.status !== "archived" && p.outCount > 0, low: p => p.status !== "archived" && p.lowCount > 0, nophoto: p => p.status !== "archived" && !p.images.length, combo: p => p.tags.includes("combo") };

function ProductsPage({ stock, route }) {
  const { opt } = useAdmin();
  const { data, error, load } = useLoad("/products");
  const [picked, setPicked] = useState([]);
  const { q = "", cat = "", show = "" } = route.query;
  if (!data) return <Loading error={error} />;
  const term = q.toLowerCase();
  const list = data.filter(p =>
    (!term || `${p.name} ${p.id} ${p.fabric}`.toLowerCase().includes(term)) && (!cat || p.category === cat) && (!showing[show] || showing[show](p)));
  const catName = id => (opt.categories.find(c => c.id === id) || {}).name;
  const to = patch => go(`/${stock ? "stock" : "products"}?` + new URLSearchParams(Object.entries({ q, cat, show, ...patch }).filter(([, v]) => v)));
  return (
    <>
      <Head title={stock ? "Stock" : "Products"} text={stock ? "Open a product to change its counts." : "Tick products to change many at once."}>
        <div className="btns">
          <a className="btn" {...csv("/products.csv")}><Icon name="down" size={18} />Spreadsheet</a>
          <a className="btn" href="#/products/bulk"><Icon name="photo" size={18} />Add many</a>
          <a className="btn btn--main" href="#/products/new"><Icon name="plus" size={18} />Add product</a>
        </div>
      </Head>
      <Tabs label="Show" at={show} onPick={v => to({ show: v })} tabs={SHOWS.map(([id, label]) => [id, label, id ? data.filter(showing[id]).length : data.length])} />
      <div className="bar">
        <Search label="Name, product code or fabric" value={q} onChange={v => to({ q: v })} />
        <select className="input" aria-label="Category" value={cat} onChange={e => to({ cat: e.target.value })}><option value="">All categories</option>{opt.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      {!list.length ? <Empty icon="products" title={data.length ? "No products here" : "No products yet"} text={data.length ? "Try another tab, category or search." : "Add the first one with its photos, sizes and stock."}>{data.length > 0 && <button className="btn" onClick={() => go(stock ? "/stock" : "/products")}>Show everything</button>}</Empty> : (
        <div className="table-wrap"><table className="flow">
          <thead><tr><th className="tick-cell"><input type="checkbox" aria-label="Choose every product shown" checked={list.every(p => picked.includes(p.id))} onChange={e => setPicked(e.target.checked ? [...new Set([...picked, ...list.map(p => p.id)])] : picked.filter(id => !list.some(p => p.id === id)))} /></th><th>Product</th><th>Category</th>{!stock && <th className="num">Price</th>}<th className="num">In stock</th><th>Options</th><th>Status</th></tr></thead>
          <tbody>{list.map(p => {
            const page = `/products/${p.id}${stock ? "?at=stock" : ""}`, row = rowLink(page), on = picked.includes(p.id);
            return (
              <tr key={p.id} {...row} className={row.className + (on ? " is-picked" : "")}>
                <td className="tick-cell"><input type="checkbox" aria-label={"Choose " + p.name} checked={on} onChange={() => setPicked(on ? picked.filter(id => id !== p.id) : [...picked, p.id])} /></td>
                <td className="full"><div className="with-thumb"><Thumb p={p} /><div><a href={"#" + page}>{p.name}</a><div className="muted small">{p.id}{!p.images.length && ", no photo yet"}</div></div></div></td>
                <td>{catName(p.category)}</td>
                {!stock && <td className="num">{inr(p.price)}{p.mrp && <div className="muted small"><s>{inr(p.mrp)}</s></div>}</td>}
                <td className="num" data-l="In stock:">{p.units}</td>
                <td className="small">{p.outCount > 0 && <span className="err">{p.outCount === p.variantCount ? "All" : p.outCount} sold out</span>}{p.outCount > 0 && p.lowCount > 0 && ", "}{p.lowCount > 0 && `${p.lowCount} low`}{!p.outCount && !p.lowCount && <span className="muted">All in stock</span>}</td>
                <td className="push"><Pill of={P_STATUS} value={p.status} /></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      {picked.length > 0 && <BulkBar picked={picked} list={data} onClear={() => setPicked([])} onDone={gone => { if (gone) setPicked([]); load(); }} />}
    </>
  );
}

/* ---------------- Editor ---------------- */

const toForm = p => ({
  name: p.name, slug: p.slug, category: p.category, edit: p.edit || "", hue: p.hue, fabric: p.fabric, price: p.price, mrp: p.mrp || "", description: p.description,
  details: p.details.join("\n"), care: p.care, tags: p.tags, sizes: p.sizes, lengths: p.lengths || [], feeding: p.feeding, model: p.model, days: p.days, pattern: p.pattern,
  status: p.status, position: p.position, colors: p.colors,
});

function ProductPage({ id, at, from }) {
  const { opt } = useAdmin();
  if (id === "new" && from) return <CopyOf key={from} id={from} />;
  if (id === "new") {
    const blank = {
      name: "", slug: "", category: (opt.categories[0] || {}).id || "", edit: "", hue: "neutral", fabric: "", price: "", mrp: "", description: "", details: "", care: "", tags: ["new"],
      sizes: opt.sizes.slice(0, 6), lengths: [], feeding: false, model: "", days: 4, pattern: "plain", status: "draft", position: 0, colors: [{ name: "", hex: "#8a2433", accent: "#f3cf8b" }],
    };
    return <Editor key="new" initial={blank} />;
  }
  return <SavedProduct key={id} id={id} at={at} />;
}

/* A new product that starts with another's details. Photos and stock aren't copied. */
function CopyOf({ id }) {
  const { data: p, error } = useLoad("/products/" + id);
  if (!p) return <Loading error={error} />;
  return <Editor key={"copy" + id} copyOf={p} initial={{ ...toForm(p), name: p.name + " (copy)", slug: "", status: "draft", colors: p.colors.map(({ name, hex, accent }) => ({ name, hex, accent })) }} />;
}

function SavedProduct({ id, at }) {
  const { data: p, error, set } = useLoad("/products/" + id);
  const stockRef = useRef(null);
  const loaded = !!p;
  useEffect(() => { if (loaded && at === "stock") stockRef.current.scrollIntoView(); }, [loaded, at]);
  if (!p) return <Loading error={error} />;
  return (
    <Editor product={p} initial={toForm(p)} onSaved={set}>
      <Photos p={p} onChange={images => set({ ...p, images })} />
      <div ref={stockRef} style={{ scrollMarginTop: 16 }}><Stock p={p} onSaved={set} /></div>
    </Editor>
  );
}

function Editor({ product, copyOf, initial, onSaved, children }) {
  const { opt, toast } = useAdmin();
  const [f, setF] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState({});
  const [remove, setRemove] = useState(false);
  const [busy, run] = useAction();
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  useEffect(() => { leave.dirty = dirty; return () => { leave.dirty = false; }; }, [dirty]);

  const put = (k, v) => setF(s => ({ ...s, [k]: v }));
  const set = k => e => put(k, e.target.value);
  const flip = (k, v) => put(k, f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]);
  const color = (i, patch) => put("colors", f.colors.map((c, n) => n === i ? { ...c, ...patch } : c));

  /* The accent and the shop's colour filter follow the colour, unless they were set by hand */
  const pickColor = (i, { name, hex }) => setF(s => {
    const c = s.colors[i], next = { ...c, name, hex, accent: c.accent === accentFor(c.hex) || !c.name ? accentFor(hex) : c.accent };
    return { ...s, colors: s.colors.map((x, n) => n === i ? next : x), hue: i === 0 && (!product || s.hue === hueOf(c.hex)) ? hueOf(hex) : s.hue };
  });
  const photosOf = c => product ? [...product.images].sort((a, b) => (b.colorId === c.id) - (a.colorId === c.id)).map(im => ({ key: "p" + im.id, thumb: im.url, url: im.url })) : [];

  const save = status => run(async () => {
    setErrors({});
    const body = { ...f, status: status || f.status, edit: f.edit || null, mrp: f.mrp === "" ? null : f.mrp, details: f.details.split("\n").map(x => x.trim()).filter(Boolean) };
    let r;
    try { r = await api(product ? "PUT" : "POST", "/products" + (product ? "/" + product.id : ""), body); }
    catch (e) { setErrors(e.fields || {}); throw e; }
    const next = toForm(r);
    setF(next); setSaved(next);
    leave.dirty = false;
    if (product) { onSaved(r); toast("Saved"); } else { toast("Product created. Now add photos and stock"); go("/products/" + r.id); }
  });

  const colorGone = product && product.colors.filter(c => !f.colors.some(x => x.id === c.id));
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} noValidate>
      <Head title={product ? product.name : "New product"} back={["#/products", "Products"]} labels={product && <Pill of={P_STATUS} value={saved.status} />}
        text={product ? `${product.id}, ${product.variants.reduce((n, v) => n + v.stock, 0)} in stock` : copyOf ? `A copy of ${copyOf.name}. Change what's different, then add its photos and stock.` : "Start with the details. Photos and stock come next."}>
        {product && <div className="btns">
          <a className="btn" href={"#/products/new?from=" + product.id} title="Start a new product with these details"><Icon name="plus" size={19} />Make a copy</a>
          {saved.status === "active" && <a className="btn" href={"/#/product/" + product.slug} target="_blank" rel="noreferrer"><Icon name="store" size={19} />View in store</a>}
        </div>}
      </Head>

      {children && <div className="stack" style={{ marginBottom: 20 }}>{children}</div>}

      <div className="cols">
        <div className="stack">
          <div className="panel">
            <h2>Details</h2>
            <div className="form">
              <Field label="Name" error={errors.name} wide><input className="input" value={f.name} onChange={set("name")} /></Field>
              <Field label="Price in rupees" error={errors.price} hint="Including taxes"><input className="input" type="number" min="1" value={f.price} onChange={set("price")} /></Field>
              <Field label="MRP" error={errors.mrp} hint="Shown crossed out. Leave blank if there's no offer."><input className="input" type="number" min="0" value={f.mrp} onChange={set("mrp")} /></Field>
              <Field label="Fabric" error={errors.fabric}><input className="input" value={f.fabric} onChange={set("fabric")} /></Field>
              <Field label="Description" error={errors.description} wide><textarea className="input" rows="4" value={f.description} onChange={set("description")} /></Field>
              <Field label="Details" hint="One point on each line" wide><textarea className="input" rows="5" value={f.details} onChange={set("details")} /></Field>
              <Field label="Care" wide><textarea className="input" rows="2" value={f.care} onChange={set("care")} /></Field>
              <Field label="Model note" hint={`For example: 5'4" wearing S. Leave blank if there's no model in the photos.`} wide><input className="input" value={f.model} onChange={set("model")} /></Field>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2>Colours</h2><button type="button" className="btn btn--sm" onClick={() => put("colors", [...f.colors, { name: "", hex: "#f3ecdc", accent: "#5b1a25" }])}>Add colour</button></div>
            {errors.colors && <p className="err">{errors.colors}</p>}
            {f.colors.map((c, i) => (
              <div className="color-row" key={c.id || "n" + i}>
                <Field label="Name" error={errors[`colors.${i}.name`]}><input className="input" value={c.name} onChange={e => color(i, { name: e.target.value })} /></Field>
                <div className="field"><span>Colour</span><ColourButton name={c.name} hex={c.hex} photos={() => photosOf(c)} onPick={v => pickColor(i, v)} label={`Choose colour ${i + 1}`}>Choose</ColourButton></div>
                <Field label="Accent"><input type="color" value={c.accent} onChange={e => color(i, { accent: e.target.value })} /></Field>
                <button type="button" className="btn btn--bad" disabled={f.colors.length === 1} onClick={() => put("colors", f.colors.filter((_, n) => n !== i))}>Remove</button>
              </div>
            ))}
            {colorGone && colorGone.length > 0 && <p className="err small">Saving will delete {colorGone.map(c => c.name).join(", ")} and the stock counts for {colorGone.length > 1 ? "those colours" : "that colour"}.</p>}
          </div>

          <div className="panel stack">
            <h2>Sizes and options</h2>
            <div><h3>Sizes</h3><div className="ticks">{opt.sizes.map(s => <Tick key={s} checked={f.sizes.includes(s)} onChange={() => flip("sizes", s)}>{s}</Tick>)}</div>{errors.sizes && <p className="err">{errors.sizes}</p>}</div>
            <div><h3>Lengths</h3><p className="muted small">For maxis. Leave all unticked if it comes in one length.</p><div className="ticks">{opt.lengths.map(s => <Tick key={s} checked={f.lengths.includes(s)} onChange={() => flip("lengths", s)}>{s}</Tick>)}</div></div>
            <Tick checked={f.feeding} onChange={v => put("feeding", v)}>Also comes with feeding zips (side or centre)</Tick>
            <p className="muted small">Stock is counted for every colour, size, length and zip. If you switch one off, its count is kept for when you switch it on again.</p>
          </div>
        </div>

        <div className="stack">
          <div className="panel stack">
            <h2>In the store</h2>
            <Field label="Status" hint={{ active: "Shoppers can see and buy it.", draft: "Only admins can see it.", archived: "Hidden, with its history kept." }[f.status]}>
              <select className="input" value={f.status} onChange={set("status")}><option value="active">On sale</option><option value="draft">Draft</option><option value="archived">Archived</option></select>
            </Field>
            <Field label="Category" error={errors.category}><select className="input" value={f.category} onChange={set("category")}>{opt.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Occasion"><select className="input" value={f.edit} onChange={set("edit")}><option value="">None</option>{opt.occasions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Colour family" hint="Used by the colour filter"><select className="input" value={f.hue} onChange={set("hue")}>{opt.hues.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <div className="ticks"><Tick checked={f.tags.includes("new")} onChange={() => flip("tags", "new")}>New arrival</Tick><Tick checked={f.tags.includes("bestseller")} onChange={() => flip("tags", "bestseller")}>Bestseller</Tick><Tick checked={f.tags.includes("combo")} onChange={() => flip("tags", "combo")}>Combo offer (any 3)</Tick></div>
            {f.tags.includes("combo") && <p className="muted small">{comboText(opt.settings) ? <>Counts towards the combo offer: {comboText(opt.settings)}.</> : <>The combo offer is off, so shoppers don't see it yet. Switch it on in <a className="link" href="#/settings">Settings</a>.</>}</p>}
            <Field label="Position" error={errors.position} hint="Lower numbers come first in the shop"><input className="input" type="number" min="0" value={f.position} onChange={set("position")} /></Field>
            <Field label="Web address" error={errors.slug} hint={f.slug ? "/product/" + f.slug : "Made from the name if left blank"}><input className="input" value={f.slug} onChange={set("slug")} /></Field>
            <Field label="Pattern in the drawing" hint="Only shown until there are photos"><select className="input" value={f.pattern} onChange={set("pattern")}>{opt.patterns.map(x => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}</select></Field>
          </div>
          {product && <div className="panel"><h2>Delete</h2><p className="muted small" style={{ marginBottom: 12 }}>To take it off the store for now, set the status to Archived instead.</p><button type="button" className="btn btn--bad btn--sm" onClick={() => setRemove(true)}>Delete product</button></div>}
        </div>
      </div>

      {(dirty || !product) && (
        <div className="savebar">
          <span>{product ? "You have unsaved changes" : "Photos and stock come next"}</span>
          {product && <button type="button" className="btn" onClick={() => { setF(saved); setErrors({}); }}>Discard</button>}
          <button className="btn btn--main" disabled={busy}>{busy ? "Saving…" : product ? "Save changes" : "Create product"}</button>
        </div>
      )}
      {remove && (
        <Dialog title={`Delete ${product.name}?`} onClose={() => setRemove(false)}>
          <p>This permanently deletes its photos, stock counts and reviews. Past orders keep their details.</p>
          <div className="btns"><button type="button" className="btn" onClick={() => setRemove(false)}>Keep it</button>
            <button type="button" className="btn btn--main" disabled={busy} onClick={() => run(async () => { await api("DELETE", "/products/" + product.id); leave.dirty = false; go("/products"); }, "Product deleted")}>Delete product</button></div>
        </Dialog>
      )}
    </form>
  );
}

/* ---------------- Photos ---------------- */

function Photos({ p, onChange }) {
  const [busy, run] = useAction();
  const [colorId, setColorId] = useState("");
  const [over, setOver] = useState(false);
  const [gone, setGone] = useState(null);
  const url = `/products/${p.id}/images`;

  const upload = files => {
    const list = [...files].filter(f => f.type.startsWith("image/"));
    if (!list.length) return;
    run(async () => {
      for (let i = 0; i < list.length; i += 6) {
        const form = new FormData();
        if (colorId) form.append("colorId", colorId);
        list.slice(i, i + 6).forEach(f => form.append("photos", f));
        onChange(await api("POST", url, form));
      }
    }, list.length > 1 ? `${list.length} photos added` : "Photo added");
  };
  const arrange = list => run(async () => onChange(await api("PUT", url, list.map(({ id, colorId, alt }) => ({ id, colorId, alt })))));
  const move = (i, by) => { const l = p.images.slice(); l.splice(i + by, 0, l.splice(i, 1)[0]); arrange(l); };

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Photos</h2>
        <label className="small btns">New photos show
          <select className="input" style={{ width: "auto", display: "inline-block" }} value={colorId} onChange={e => setColorId(e.target.value)}>
            <option value="">every colour</option>{p.colors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <label className={"drop" + (over ? " is-over" : "")} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
        <i><Icon name="photo" size={26} /></i>
        <b>{busy ? "Working…" : "Choose photos, or drop them here"}</b>
        <span className="muted small">JPG, PNG or WebP, up to 10 MB each. Portrait 3:4, such as 1200 x 1600, looks best.</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple disabled={busy} onChange={e => { upload(e.target.files); e.target.value = ""; }} />
      </label>
      {p.images.length > 0 && <p className="muted small" style={{ marginBottom: 12 }}>The first photo of a colour is its main picture, and the second shows on hover.</p>}
      <div className="photos">
        {p.images.map((im, i) => (
          <div className="photo" key={im.id}>
            <div className="photo-pic"><img src={im.url} alt={im.alt || ""} />{i === 0 && <span className="pill pill--sun">Main</span>}</div>
            <select className="input" aria-label={`Colour shown in photo ${i + 1}`} disabled={busy} value={im.colorId || ""} onChange={e => arrange(p.images.map(x => x.id === im.id ? { ...x, colorId: e.target.value ? Number(e.target.value) : null } : x))}>
              <option value="">Every colour</option>{p.colors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="btns">
              <button type="button" className="btn btn--sm flip" aria-label="Move earlier" disabled={busy || i === 0} onClick={() => move(i, -1)}><Icon name="arrow" size={17} /></button>
              <button type="button" className="btn btn--sm" aria-label="Move later" disabled={busy || i === p.images.length - 1} onClick={() => move(i, 1)}><Icon name="arrow" size={17} /></button>
              <button type="button" className="btn btn--sm btn--bad" disabled={busy} onClick={() => setGone(im)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
      {gone && (
        <Dialog title="Delete this photo?" onClose={() => setGone(null)}>
          <p>It is removed from the store and from storage.</p>
          <div className="btns"><button type="button" className="btn" onClick={() => setGone(null)}>Keep it</button>
            <button type="button" className="btn btn--main" disabled={busy} onClick={() => run(async () => { onChange(await api("DELETE", `${url}/${gone.id}`)); setGone(null); }, "Photo deleted")}>Delete photo</button></div>
        </Dialog>
      )}
    </div>
  );
}

/* ---------------- Stock ---------------- */

const REASONS = ["New stock arrived", "Recount", "Damaged or lost", "Sold in person"];

function Stock({ p, onSaved }) {
  const { opt, toast } = useAdmin();
  const [colorId, setColorId] = useState(p.colors[0].id);
  const [edits, setEdits] = useState({}); // variant id -> text
  const [all, setAll] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [history, setHistory] = useState(false);
  const [busy, run] = useAction();
  const active = p.colors.some(c => c.id === colorId) ? colorId : p.colors[0].id;

  const mine = p.variants.filter(v => v.colorId === active);
  const zip = { none: "No zip", side: "Side zips", centre: "Centre zip" };
  const rows = [];
  for (const length of p.lengths || [""]) for (const feeding of p.feeding ? opt.feeding.map(f => f.id) : [""]) rows.push({ length, feeding });
  const at = (size, r) => mine.find(v => v.size === size && v.length === r.length && v.feeding === r.feeding);
  const changes = p.variants.filter(v => edits[v.id] !== undefined && edits[v.id] !== "" && Number(edits[v.id]) !== v.stock);
  const units = id => p.variants.filter(v => v.colorId === id).reduce((n, v) => n + v.stock, 0);

  const save = () => run(async () => {
    try {
      onSaved(await api("PUT", `/products/${p.id}/stock`, { reason, changes: changes.map(v => ({ id: v.id, from: v.stock, to: Math.max(0, Math.trunc(Number(edits[v.id]))) })) }));
      setEdits({});
      toast("Stock saved");
    } catch (e) {
      if (e.code === "stale") { onSaved(await api("GET", "/products/" + p.id)); setEdits({}); }
      throw e;
    }
  });
  return (
    <div className="panel">
      <div className="panel-head"><h2>Stock</h2><button type="button" className="link" onClick={() => setHistory(true)}>See changes</button></div>
      <Tabs label="Colour" at={active} onPick={setColorId} tabs={p.colors.map(c => [c.id, c.name, units(c.id)])} />
      <div className="grid-wrap">
        <table className="stock-grid">
          <thead><tr><th></th>{p.sizes.map(s => <th key={s} style={{ textAlign: "center" }}>{s}</th>)}</tr></thead>
          <tbody>{rows.map(r => {
            const label = [r.length, zip[r.feeding]].filter(Boolean).join(", ") || "In stock";
            return (
              <tr key={r.length + r.feeding}><th scope="row">{label}</th>{p.sizes.map(s => {
                const v = at(s, r);
                if (!v) return <td key={s} />;
                const value = edits[v.id] !== undefined ? edits[v.id] : v.stock;
                const n = Number(value), isNew = changes.includes(v);
                return <td key={s}><input type="number" min="0" inputMode="numeric" aria-label={`${label}, size ${s}`} value={value} className={isNew ? "is-new" : n === 0 ? "is-out" : n <= opt.settings.lowStockAt ? "is-low" : ""}
                  onChange={e => setEdits({ ...edits, [v.id]: e.target.value })} onFocus={e => e.target.select()} onWheel={e => e.target.blur()}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (changes.length) save(); } }} /></td>;
              })}</tr>
            );
          })}</tbody>
        </table>
      </div>
      <div className="btns">
        <input className="input" style={{ width: 90 }} type="number" min="0" aria-label="Count for every box" placeholder="Count" value={all} onChange={e => setAll(e.target.value)} onKeyDown={e => e.key === "Enter" && e.preventDefault()} />
        <button type="button" className="btn btn--sm" disabled={all === ""} onClick={() => setEdits({ ...edits, ...Object.fromEntries(mine.map(v => [v.id, all])) })}>Fill every box in this colour</button>
      </div>
      {changes.length > 0 && (
        <div className="savebar">
          <span>{changes.length} {changes.length === 1 ? "count" : "counts"} changed</span>
          <select className="input" style={{ width: "auto" }} aria-label="Reason" value={reason} onChange={e => setReason(e.target.value)}>{REASONS.map(r => <option key={r}>{r}</option>)}</select>
          <button type="button" className="btn" onClick={() => setEdits({})}>Discard</button>
          <button type="button" className="btn btn--main" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save stock"}</button>
        </div>
      )}
      {history && <Movements id={p.id} onClose={() => setHistory(false)} />}
    </div>
  );
}

function Movements({ id, onClose }) {
  const { data, error } = useLoad(`/products/${id}/movements`);
  return (
    <Dialog title="Stock changes" onClose={onClose}>
      {!data ? <Loading error={error} /> : !data.length ? <p className="muted">No changes yet.</p> : (
        <ul className="rows" style={{ maxHeight: "55vh", overflowY: "auto" }}>{data.map(m => (
          <li key={m.id}><span><b className={m.change > 0 ? "good" : "err"}>{m.change > 0 ? "+" : "−"}{Math.abs(m.change)}</b> {optionText(m)}<br /><span className="muted small">{m.reason}{m.order && <>, <a href={"#/orders/" + m.order}>{m.order}</a></>}</span></span><span className="muted small num">{when(m.date)}</span></li>
        ))}</ul>
      )}
      <div className="btns"><button type="button" className="btn" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}
