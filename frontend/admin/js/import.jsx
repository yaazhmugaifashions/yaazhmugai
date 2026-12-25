/* ------------------------------------------------------------------
   Adding many products: 1 photos, 2 details, 3 upload.
   Made for a first import of a thousand or more. The work in
   progress is kept in this browser, so a closed tab or a lost
   connection only means choosing the same photos again.
------------------------------------------------------------------- */

const IMPORT_SAVE = "ym-import-v2";
const IMPORT_PAGE = 50;
const IMPORT_AT_ONCE = 3; // products uploading at the same time

let importSeq = Date.now() % 100000;
const blankRow = over => ({
  id: ++importSeq, key: "own:" + importSeq, name: "", files: [], newCategory: "",
  category: null, price: null, mrp: null, stock: null, stocks: null, colour: null, hex: null, hue: null, fabric: null, occasion: null,
  sizes: null, lengths: null, feeding: null, tags: null, description: null, details: null, care: null, model: null,
  hexGuess: null, colourGuess: null, hueGuess: null, addAnyway: false,
  productId: null, slug: "", sent: 0, stocked: false, state: "ready", note: "", ...over,
});
const startingValues = opt => ({
  category: "", price: "", mrp: "", stock: "", stocks: {}, colour: "", hex: "", hue: "", fabric: "", occasion: "",
  sizes: opt.sizes.slice(0, 6), lengths: [], feeding: false, tags: ["new"], description: "", details: "", care: "", model: "", status: "draft",
});

function loadImport() {
  try {
    const s = JSON.parse(localStorage.getItem(IMPORT_SAVE));
    if (!s || !Array.isArray(s.rows) || !s.rows.length) return null;
    s.rows = s.rows.map(r => r.state === "working" ? { ...r, state: "ready", note: "" } : r);
    return s;
  } catch { return null; }
}

/* With no photo to look at, a colour called Navy still gets a navy swatch */
const namedHex = (r, d) => knownColour(r.colour ?? d.colour)?.[1];
/* A shade someone chose, for this product or as the starting colour */
const chosenHex = (r, d) => r.hex ?? (r.colour === null && d.colour && d.hex ? d.hex : null);
/* A colour's name typed, pasted or read from a sheet. A shade chosen earlier stays with a name of the shop's own,
   but Navy typed over a chosen pink turns navy. */
const renamed = (hex, name) => name ? { colour: name, hex: hex && knownColour(name) ? knownColour(name)[1] : hex || null } : { colour: null, hex: null };
/* The shade in use: a chosen one, or the photo's, unless the colour's name says something quite different */
const shadeOf = (r, d) => {
  const named = namedHex(r, d), seen = r.hexGuess;
  return chosenHex(r, d) ?? (seen && named && colourGap(rgbOf(seen), rgbOf(named)) > 130 ? named : seen ?? named ?? null);
};
/* What a product ends up with: its own value, or else the starting value */
function valueOf(r, k, d) {
  if (k === "colour") return r.colour ?? (d.colour || r.colourGuess || "");
  if (k === "hue") { const hex = shadeOf(r, d); return r.hue ?? (d.hue || (hex ? hueOf(hex) : "neutral")); }
  if (k === "hex") return shadeOf(r, d) ?? "#8a2433";
  return r[k] ?? d[k];
}
const wholeNumber = v => v !== "" && v !== null && v !== undefined && Number.isInteger(Number(v)) ? Number(v) : NaN;

const IMPORT_FIELDS = [
  ["category", "Category"], ["price", "Price"], ["mrp", "MRP"], ["options", "Sizes, lengths and zips"], ["stock", "Stock in each size"], ["colour", "Colour"], ["hue", "Colour family"],
  ["fabric", "Fabric"], ["occasion", "Occasion"], ["tags", "Labels"],
  ["description", "Description"], ["details", "Details"], ["care", "Care"], ["model", "Model note"],
];
const IMPORT_FIRST = ["category", "price", "mrp", "options", "stock"]; // the rest wait behind "More details"
/* A product's photos, for taking a colour from. The full photo if this page can see it, or else its small picture. */
const photosFor = (keys, files, thumbs) => keys.filter(fk => files.current.has(fk) || thumbs[fk]).map(fk => ({ key: fk, thumb: thumbs[fk], file: files.current.get(fk), url: thumbs[fk] }));
const WIDE_FIELDS = ["options", "stock", "description", "details", "care"];
/* The columns of the table, in order, with one for each size. Pasting from Excel fills them left to right. */
const gridOf = sizes => [["name", "Name"], ["category", "Category"], ["price", "Price"], ["mrp", "MRP"], ["stock", "Every size"], ...sizes.map(s => ["size:" + s, isFree(s) ? "Free" : s]), ["colour", "Colour"]];
const sizeIn = k => k.startsWith("size:") ? k.slice(5) : null;

function ImportPage() {
  const { opt, toast, reload } = useAdmin();
  const shop = useLoad("/products");
  const saved = useMemo(loadImport, []);
  const [step, setStep] = useState(saved?.step || "photos");
  const [d, setD] = useState(() => ({ ...startingValues(opt), ...(saved?.d || {}) }));
  const [rows, setRows] = useState(saved?.rows || []);
  const [each, setEach] = useState(!!saved?.each);
  const [fileCount, setFileCount] = useState(0); // photos this page can see, which a closed tab forgets
  const [thumbs, setThumbs] = useState({});
  const [resumed] = useState(!!saved);
  const [uploading, setUploading] = useState(false);
  const files = useRef(new Map());
  const latest = useRef(rows);
  latest.current = rows;
  const findCategory = useMemo(() => categoryFinder(opt.categories), [opt.categories]);
  const findOccasion = useMemo(() => categoryFinder(opt.occasions), [opt.occasions]);

  /* Keep the work in this browser: straight away while uploading, so a product that has just gone
     up is never forgotten, and once more as the page closes */
  const keep = useRef(null);
  keep.current = () => {
    try {
      if (rows.length) localStorage.setItem(IMPORT_SAVE, JSON.stringify({ saved: Date.now(), step, each, d, rows }));
      else localStorage.removeItem(IMPORT_SAVE);
    } catch { /* full: the import still works, it just can't be picked up later */ }
  };
  useEffect(() => {
    if (uploading) { keep.current(); return; }
    const t = setTimeout(() => keep.current(), 600);
    return () => clearTimeout(t);
  }, [rows, d, step, each, uploading]);
  useEffect(() => {
    const now = () => keep.current();
    window.addEventListener("pagehide", now);
    return () => { window.removeEventListener("pagehide", now); now(); };
  }, []);

  /* Products already in the shop, by name, so they aren't added twice */
  const inShop = useMemo(() => new Set((shop.data || []).map(p => squash(p.name))), [shop.data]);
  const exists = r => !r.productId && r.name && inShop.has(squash(r.name));
  const skipped = r => exists(r) && !r.addAnyway;
  const has = fk => files.current.has(fk);

  const problemsOf = r => {
    if (r.state === "done" || r.productId) return {};
    const e = {}, price = wholeNumber(valueOf(r, "price", d)), mrpRaw = valueOf(r, "mrp", d), mrp = mrpRaw === "" || mrpRaw === null ? null : wholeNumber(mrpRaw);
    if (!r.name.trim()) e.name = "Give it a name";
    if (!opt.categories.some(c => c.id === valueOf(r, "category", d))) e.category = r.newCategory ? `Pick a category for the "${r.newCategory}" folder` : "Pick a category";
    if (!(price >= 1)) e.price = "Enter a price in whole rupees";
    if (mrp !== null && !(mrp > price)) e.mrp = "MRP must be above the price, or blank";
    if (!valueOf(r, "colour", d).trim()) e.colour = "Name the colour";
    if (!valueOf(r, "sizes", d).length) e.sizes = "Pick at least one size";
    return e;
  };

  /* ---------------- Photos in ---------------- */
  const addPhotos = entries => {
    const photos = entries.filter(e => IMPORT_PHOTO_TYPES.test(e.file.type) || /\.(jpe?g|png|webp|avif)$/i.test(e.file.name));
    const others = entries.filter(e => !photos.includes(e) && !/^(\.|thumbs\.db$|desktop\.ini$)/i.test(e.file.name)).length;
    photos.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }));
    const next = latest.current.map(r => ({ ...r }));
    const byKey = new Map(next.map(r => [r.key, r]));
    // products read from a sheet first are waiting for their photos, and are found by name
    const waiting = new Map(next.filter(r => !r.files.length && !r.productId && r.key.startsWith("own:") && r.name.trim()).map(r => [squash(r.name), r]));
    const known = new Set(next.flatMap(r => r.files));
    let back = 0, fresh = 0, added = 0, joined = 0;
    for (const { file, path } of photos) {
      const fk = fileKeyOf(file);
      files.current.set(fk, file);
      if (known.has(fk)) { back++; continue; }
      known.add(fk);
      const place = placePhoto(path || file.name, findCategory, each);
      let row = byKey.get(place.key);
      if (!row && place.name && waiting.has(squash(place.name))) {
        row = waiting.get(squash(place.name));
        waiting.delete(squash(place.name));
        row.key = place.key; row.category = row.category || place.category;
        byKey.set(place.key, row); joined++;
      }
      if (!row) { row = blankRow({ key: place.key, name: place.name, category: place.category, newCategory: place.newCategory }); next.push(row); byKey.set(place.key, row); fresh++; }
      row.files = [...row.files, fk];
      if (row.state === "done") row.state = "ready"; // an extra photo for a product already added
      added++;
    }
    setRows(next);
    setFileCount(files.current.size);
    const said = [added && `${added.toLocaleString("en-IN")} photo${added > 1 ? "s" : ""} added${fresh ? `, making ${fresh.toLocaleString("en-IN")} product${fresh > 1 ? "s" : ""}` : ""}`, joined && `${joined.toLocaleString("en-IN")} product${joined > 1 ? "s" : ""} from your sheet got photos`, back && `${back.toLocaleString("en-IN")} photo${back > 1 ? "s" : ""} found again`].filter(Boolean).join(". ");
    if (said) toast(said);
    if (others) toast(`${others} file${others > 1 ? "s were" : " was"} left out. Only JPG, PNG, WebP and AVIF photos can be added.`, true);
    if (!photos.length && !others) toast("No photos in there", true);
  };
  const fromPicker = list => addPhotos([...list].map(file => ({ file, path: file.webkitRelativePath || file.name })));

  /* ---------------- Small pictures and colour guesses, a few at a time ---------------- */
  const want = useRef([]);
  const looked = useRef(new Set());
  const looking = useRef(0);
  const pump = useCallback(() => {
    while (looking.current < 3) {
      const fk = want.current.find(k => !looked.current.has(k) && files.current.has(k));
      if (!fk) return;
      looked.current.add(fk);
      looking.current++;
      lookAtPhoto(files.current.get(fk)).then(({ thumb, hex }) => {
        setThumbs(t => ({ ...t, [fk]: thumb }));
        setRows(rs => rs.map(r => r.files[0] === fk && r.hexGuess === null ? { ...r, hexGuess: hex, colourGuess: colourNameOf(hex), hueGuess: hueOf(hex) } : r));
      }, () => setThumbs(t => ({ ...t, [fk]: "" }))).finally(() => { looking.current--; pump(); });
    }
  }, []);
  const thumbsRef = useRef(thumbs);
  thumbsRef.current = thumbs;
  useEffect(() => () => Object.values(thumbsRef.current).forEach(u => u && URL.revokeObjectURL(u)), []);

  /* ---------------- Changing rows ---------------- */
  const change = (ids, patch) => { const set = new Set(ids); setRows(rs => rs.map(r => set.has(r.id) ? { ...r, ...(typeof patch === "function" ? patch(r) : patch) } : r)); };
  const removeRows = ids => { const set = new Set(ids); setRows(rs => rs.filter(r => !set.has(r.id))); };

  /* ---------------- Sheets ---------------- */
  const [reading, setReading] = useState(false);
  const catName = id => (opt.categories.find(c => c.id === id) || {}).name || "";
  const readSheet = async file => {
    setReading(true);
    try {
      const table = /\.xlsx$/i.test(file.name) ? await readXlsx(await file.arrayBuffer()) : /\.xls$/i.test(file.name) ? (() => { throw new Error("That's an old .xls file. In Excel, choose File > Save As > Excel Workbook (.xlsx), then try again."); })() : readCsv(await file.text());
      if (table.length < 2) throw new Error("That sheet has no rows under its headings.");
      const sizes = sizeColumns(table[0], opt.sizes), bySize = Object.values(sizes.at);
      const col = sheetColumns(table[0].map((h, i) => bySize.includes(i) || sizes.unknown.includes(h) ? "" : h));
      if (col.name < 0 && col.key < 0) throw new Error('The sheet needs a "Name" column. Download the sheet from this page to see the headings.');
      const next = latest.current.map(r => ({ ...r }));
      let matched = 0, added = 0, examples = 0;
      const wrong = [];
      const unknown = new Set();
      for (const line of table.slice(1)) {
        const cell = k => col[k] >= 0 ? (line[col[k]] || "").trim() : "";
        const key = cell("key"), name = cell("name");
        if (!key && !name) continue;
        if (/^example\b/i.test(name)) { examples++; continue; } // the lines that come with the blank sheet
        const kk = key.toLowerCase(), gk = groupKeyOf(kk);
        let row = (key && next.find(r => r.key === key || r.key.endsWith("/" + kk) || r.key.endsWith("/" + gk) || r.key === "dir:" + kk))
          || (name && next.find(r => !r.productId && squash(r.name) === squash(name)));
        if (row) matched++;
        else { if (!name) continue; row = blankRow({ name }); next.push(row); added++; }
        if (row.productId) continue; // already in the shop: change it on its own page
        if (name) row.name = name;
        const c = cell("category");
        if (c) { const id = findCategory(c); if (id) row.category = id; else { row.newCategory = tidyName(c); row.category = null; unknown.add(c); } }
        for (const k of ["price", "mrp"]) if (cell(k)) row[k] = moneyOf(cell(k));
        const named = cell("colour");
        if (named) Object.assign(row, squash(named) === squash(valueOf(row, "colour", d)) ? { colour: named, hex: chosenHex(row, d) } : renamed(row.hex, named));
        for (const k of ["fabric", "description", "care"]) if (cell(k)) row[k] = cell(k);
        if (cell("details")) row.details = cell("details").split(/\s*[;\n]\s*/).filter(Boolean).join("\n");
        if (/^#?[0-9a-f]{6}$/i.test(cell("hex"))) row.hex = "#" + cell("hex").replace("#", "").toLowerCase();
        const stock = readStock({ sizesText: cell("sizes"), stockText: cell("stock"), perSize: Object.fromEntries(Object.entries(sizes.at).map(([size, i]) => [size, line[i] || ""])) }, opt.sizes);
        Object.assign(row, stock.patch);
        if (stock.wrong) wrong.push(row.name || key);
        const lengths = readLengths(cell("lengths"), opt.lengths); if (lengths) row.lengths = lengths;
        if (cell("occasion")) row.occasion = findOccasion(cell("occasion")) || row.occasion;
      }
      if (!matched && !added) throw new Error(examples ? "Only the example lines are in that sheet. Add your own products under them, save it, and try again." : "No products were found in that sheet. Each line needs a name.");
      setRows(next);
      toast([matched && `${matched.toLocaleString("en-IN")} product${matched > 1 ? "s" : ""} filled in from the sheet`, added && `${added.toLocaleString("en-IN")} new product${added > 1 ? "s" : ""} read from the sheet`].filter(Boolean).join(", "));
      const look = [unknown.size && `Categories not in the shop yet: ${[...unknown].join(", ")}.`, wrong.length && `Some stock wasn't a whole number and was left out: ${wrong.slice(0, 3).join(", ")}${wrong.length > 3 ? ` and ${wrong.length - 3} more` : ""}.`, sizes.unknown.length && `The shop doesn't have these sizes, so they were left out: ${sizes.unknown.join(", ")}.`].filter(Boolean).join(" ");
      if (look) toast(look, true);
    } catch (e) { toast(e.message, true); }
    finally { setReading(false); }
  };
  /* With products: the same list, to fill in. Without: headings and two example lines. */
  const writeSheet = () => {
    const sizeHeads = opt.sizes.map(s => "Stock " + s);
    if (!rows.length) {
      const pieces = (...ns) => opt.sizes.map((s, i) => isFree(s) ? "" : ns[i] ?? "");
      const cat = i => (opt.categories[i] || opt.categories[0] || { name: "" }).name;
      downloadCsv("yaazhmugai-products.csv", ["Name", "Category", "Price", "MRP", ...sizeHeads, "Colour", "Fabric", "Lengths", "Occasion", "Description", "Details", "Care"], [
        ["EXAMPLE Rose Cotton Dress", cat(0), 1499, 1999, ...pieces("", 4, 6, 6, 3), "Rose pink", "Cotton", "", "", "Soft cotton for everyday wear", "Side pockets; Round neck", "Gentle machine wash"],
        ["EXAMPLE Lotus Top", cat(1), 799, "", ...opt.sizes.map(s => isFree(s) ? 10 : ""), "Navy", "Rayon", "", "", "", "", ""],
      ]);
      toast("Downloaded. Open it in Excel or Google Sheets and add your products under the examples.");
      return;
    }
    downloadCsv("yaazhmugai-products-to-fill-in.csv", ["Key", "Name", "Category", "Price", "MRP", ...sizeHeads, "Colour", "Fabric", "Lengths", "Occasion", "Description", "Details", "Care", "Photos"], rows.map(r => {
      const mine = valueOf(r, "sizes", d), any = mine.some(s => stockFor(r, s, d) > 0) || r.stocks || r.stock !== null;
      return [r.key, r.name, catName(valueOf(r, "category", d)) || r.newCategory, valueOf(r, "price", d), valueOf(r, "mrp", d), ...opt.sizes.map(s => any && mine.includes(s) ? stockFor(r, s, d) : ""),
        valueOf(r, "colour", d), valueOf(r, "fabric", d), valueOf(r, "lengths", d).join(", "), (opt.occasions.find(o => o.id === valueOf(r, "occasion", d)) || {}).name || "", valueOf(r, "description", d), (valueOf(r, "details", d) || "").split("\n").join("; "), valueOf(r, "care", d), r.files.length];
    }));
    toast("Fill it in with Excel, save it, then upload it here. Keep the Key column as it is.");
  };

  const shared = { catName, reading, readSheet, writeSheet, opt, d, setD, rows, setRows, change, removeRows, files, has, fileCount, thumbs, want, pump, problemsOf, exists, skipped, findCategory, findOccasion, toast, reload, shop, inShop, addPhotos, fromPicker, setStep, each, setEach, setUploading };

  const startOver = () => {
    if (rows.length && !window.confirm("Start a new import? The list below is cleared. Products already added stay in the shop.")) return;
    localStorage.removeItem(IMPORT_SAVE);
    setRows([]); setStep("photos"); setD(startingValues(opt)); files.current = new Map(); setFileCount(0);
  };

  const STEPS = [["photos", "Start"], ["details", "Check prices and stock"], ["upload", "Upload"]];
  const at = STEPS.findIndex(s => s[0] === step);
  return (
    <>
      <Head title="Add many products" back={["#/products", "Products"]} text="Three short steps. Nothing goes into the shop until the last one, and your progress is kept in this browser.">
        {rows.length > 0 && !uploading && <button type="button" className="btn" onClick={startOver}>Start a new import</button>}
      </Head>
      <ol className="imp-steps">
        {STEPS.map(([id, label], i) => (
          <li key={id} className={i === at ? "is-on" : i < at ? "is-done" : ""}>
            <button type="button" disabled={uploading || (!rows.length && id === "upload")} onClick={() => setStep(id)}><b>{i < at ? <Icon name="check" size={16} /> : i + 1}</b>{label}</button>
          </li>
        ))}
      </ol>
      {resumed && fileCount === 0 && rows.some(r => r.state !== "done" && r.files.length > r.sent) && <ResumeNote rows={rows} fromPicker={fromPicker} />}
      {step === "photos" && <PhotosStep {...shared} />}
      {step === "details" && <DetailsStep {...shared} />}
      {step === "upload" && <UploadStep {...shared} />}
    </>
  );
}

function ResumeNote({ rows, fromPicker }) {
  const done = rows.filter(r => r.state === "done").length;
  return (
    <div className="imp-note">
      <Icon name="activity" size={22} />
      <div><b>Carrying on from last time: {rows.length.toLocaleString("en-IN")} products, {done.toLocaleString("en-IN")} already added.</b>
        <p>Your names, prices and settings are all here. This browser can't keep the photos themselves, so choose the same photos folder again. Photos already uploaded aren't sent twice.</p>
        <div className="btns"><label className="btn btn--sm btn--main file-btn"><Icon name="collections" size={17} />Choose the photos folder again<input type="file" webkitdirectory="" multiple onChange={e => { fromPicker(e.target.files); e.target.value = ""; }} /></label></div></div>
    </div>
  );
}

/* ---------------- Step 1: photos, or a sheet ---------------- */

/* Dropped folders are opened here, keeping where each photo was */
async function photosFromDrop(dt) {
  const roots = [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (!roots.length) return [...dt.files].map(file => ({ file, path: file.name }));
  const out = [];
  const walk = async (entry, path) => {
    if (entry.isFile) { const file = await new Promise((ok, no) => entry.file(ok, no)); out.push({ file, path: path + file.name }); return; }
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const e of batch) await walk(e, path + entry.name + "/");
    }
  };
  for (const e of roots) await walk(e, e.isDirectory ? "drop/" : "");
  return out;
}

const SheetButton = ({ reading, readSheet, main, children }) => <label className={"btn file-btn" + (main ? " btn--main" : " btn--sm")}><Icon name="arrow" size={17} />{reading ? "Reading…" : children}<input type="file" accept=".xlsx,.csv,.xls,text/csv" onChange={e => { if (e.target.files[0]) readSheet(e.target.files[0]); e.target.value = ""; }} /></label>;

/* Download, fill in, upload */
function SheetWay({ opt, rows, reading, readSheet, writeSheet }) {
  const sizes = opt.sizes.filter(s => !isFree(s)).slice(0, 6), eg = [["Rose Cotton Dress", "1499", ["", "4", "6", "6", "3", ""]], ["Indigo Kurti", "899", ["2", "5", "5", "0", "", ""]]];
  return (
    <div className="panel">
      <h2>Fill in a sheet</h2>
      <ol className="imp-guide">
        <li><b>Download the sheet</b>
          <p>{rows.length ? "It has the products in this list, ready to fill in." : "It opens in Excel or Google Sheets, with two example lines to copy."}</p>
          <button type="button" className="btn" onClick={writeSheet}><Icon name="down" size={18} />Download the sheet (CSV)</button></li>
        <li><b>Write one product on each line</b>
          <p>Under each size, type how many pieces you have. Type 0 if it's sold out. Leave it blank if you don't sell that size.</p>
          <div className="imp-eg-wrap"><table className="imp-eg"><thead><tr><th>Name</th><th>Price</th>{sizes.map(s => <th key={s}>Stock {s}</th>)}</tr></thead>
            <tbody>{eg.map(([name, price, ns]) => <tr key={name}><td>{name}</td><td>{price}</td>{sizes.map((s, i) => <td key={s}>{ns[i]}</td>)}</tr>)}</tbody></table></div>
          <p className="muted small">Only the name, category, price and stock matter now. Other columns can stay blank. Your own Excel sheet works too if it has a Name heading.</p></li>
        <li><b>Save it and upload it here</b>
          <p>You can check everything on the next step before it goes into the shop.</p>
          <SheetButton main reading={reading} readSheet={readSheet}>Upload the filled sheet</SheetButton></li>
      </ol>
    </div>
  );
}

function PhotosStep({ d, catName, reading: readingSheet, readSheet, writeSheet, opt, rows, setRows, change, fileCount, addPhotos, fromPicker, setStep, each, setEach, toast, reload }) {
  const [way, setWay] = useState(!rows.length ? "" : rows.some(r => r.files.length) ? "photos" : "sheet");
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, run] = useAction();
  const drop = async e => {
    e.preventDefault(); setOver(false);
    setReading(true);
    try { addPhotos(await photosFromDrop(e.dataTransfer)); } catch (err) { toast("Those photos couldn't be opened: " + err.message, true); }
    finally { setReading(false); }
  };
  const photos = rows.reduce((n, r) => n + r.files.length, 0);
  const byCategory = {};
  for (const r of rows) { const k = r.category || (r.newCategory ? "new:" + r.newCategory : ""); byCategory[k] = (byCategory[k] || 0) + 1; }
  const newOnes = Object.keys(byCategory).filter(k => k.startsWith("new:")).map(k => k.slice(4));
  const named = rows.filter(r => r.name.trim()).length, pieces = rows.reduce((n, r) => n + piecesOf(r, d), 0);
  const putInCategory = (folder, id) => setRows(rs => rs.map(r => !r.category && r.newCategory === folder ? { ...r, category: id } : r));
  const makeCategory = folder => run(async () => {
    await api("POST", "/categories", { name: folder, singular: folder.replace(/s$/i, ""), note: "", navLabel: "", drawing: "dress", position: 99 });
    await reload();
    putInCategory(folder, slugOf(folder));
  }, `${folder} added as a category`);

  return (
    <div className="stack">
      {!rows.length && <h2 className="imp-ask">How would you like to start?</h2>}
      <div className="imp-starts">
        {[["photos", "photo", "With photos", "Choose your photos, then type the prices and stock here."],
          ["sheet", "down", "With an Excel or CSV sheet", "Type names, prices and the stock of each size in one sheet. Add photos after."]].map(([id, icon, title, text]) => (
          <button type="button" key={id} className={way === id ? "is-on" : ""} aria-pressed={way === id} onClick={() => setWay(id)}><i><Icon name={icon} size={24} /></i><b>{title}</b><span>{text}</span></button>
        ))}
        {!rows.length && <button type="button" onClick={() => { setRows([blankRow({})]); setStep("details"); }}><i><Icon name="plus" size={24} /></i><b>Type them in</b><span>Good for a few products. Fill in a table, one line each.</span></button>}
      </div>
      {!way && <p className="muted small imp-ask">You can use both: photos and a sheet are matched by the product's name, in any order.</p>}

      {way === "sheet" && <SheetWay opt={opt} rows={rows} reading={readingSheet} readSheet={readSheet} writeSheet={writeSheet} />}
      {way === "photos" && <div className="panel">
        <h2>Choose your product photos</h2>
        <div className="imp-ways">
          <div><Icon name="collections" size={22} /><b>Best for a big first upload: folders</b>
            <p className="muted small">One folder for each category, and inside it one folder for each product. The folder names become the categories and product names.</p>
            <pre className="imp-tree">{"Photos\n├ Maxi dresses\n│ ├ Rose Cotton Maxi\n│ │  front.jpg  back.jpg\n│ └ Indigo Block Print Maxi\n└ Kurtis\n  └ Lotus Kurti\n     1.jpg  2.jpg  3.jpg"}</pre></div>
          <div><Icon name="photo" size={22} /><b>Or photos named after the product</b>
            <p className="muted small">rose-maxi-1.jpg, rose-maxi-2.jpg and rose-maxi-back.jpg become one product called Rose Maxi. Put them in category folders to set the category too.</p></div>
          <div><Icon name="down" size={22} /><b>Prices in Excel?</b>
            <p className="muted small">Choose "With an Excel or CSV sheet" above, before or after the photos. It fills in names, prices and the stock of each size.</p></div>
        </div>
        <label className={"drop imp-drop" + (over ? " is-over" : "")} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <i><Icon name="photo" size={26} /></i>
          <b>{reading ? "Opening the photos…" : "Drop the photos folder here"}</b>
          <span className="muted small">Or use the buttons below. Thousands of photos are fine: nothing is uploaded until step 3.</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={e => { fromPicker(e.target.files); e.target.value = ""; }} />
        </label>
        <div className="btns">
          <label className="btn btn--main file-btn"><Icon name="collections" size={18} />Choose a folder<input type="file" webkitdirectory="" multiple onChange={e => { fromPicker(e.target.files); e.target.value = ""; }} /></label>
          <label className="btn file-btn"><Icon name="photo" size={18} />Choose photos<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={e => { fromPicker(e.target.files); e.target.value = ""; }} /></label>
          <label className="small btns" style={{ marginLeft: "auto" }}>Photos not in a product folder make
            <select className="input" style={{ width: "auto" }} value={each ? "each" : "name"} onChange={e => setEach(e.target.value === "each")}>
              <option value="name">one product for each name</option><option value="each">one product for each photo</option>
            </select>
          </label>
        </div>
      </div>}

      {rows.length > 0 && (
        <div className="panel stack">
          <h2>What was found</h2>
          <div className="imp-figures">
            <div><b>{rows.length.toLocaleString("en-IN")}</b><span>products</span></div>
            <div><b>{photos.toLocaleString("en-IN")}</b><span>photos{fileCount < photos ? `, ${fileCount.toLocaleString("en-IN")} open now` : ""}</span></div>
            <div><b>{named.toLocaleString("en-IN")}</b><span>with a name</span></div>
            <div><b>{pieces.toLocaleString("en-IN")}</b><span>pieces in stock</span></div>
          </div>
          <ul className="rows">
            {Object.entries(byCategory).filter(([k]) => !k.startsWith("new:")).map(([k, n]) => <li key={k}><span>{k ? catName(k) : <span className="err">No category yet</span>}</span><span className="muted">{n.toLocaleString("en-IN")} product{n > 1 ? "s" : ""}</span></li>)}
            {newOnes.map(folder => (
              <li key={folder} className="imp-newcat">
                <span><b>"{folder}"</b> <span className="muted small">is a folder that isn't a category yet, {byCategory["new:" + folder]} products</span></span>
                <span className="btns">
                  <select className="input" style={{ width: "auto" }} value="" aria-label={`Category for the ${folder} folder`} onChange={e => e.target.value && putInCategory(folder, e.target.value)}>
                    <option value="">Put them in…</option>{opt.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" className="btn btn--sm" disabled={busy} onClick={() => makeCategory(folder)}>Make "{folder}" a category</button>
                </span>
              </li>
            ))}
          </ul>
          {named < rows.length && <p className="muted small">{(rows.length - named).toLocaleString("en-IN")} products have camera names like IMG_2041, so they need a name on the next step, or from your sheet.</p>}
          <div className="btns"><button type="button" className="btn btn--main" onClick={() => setStep("details")}>Next: check prices and stock<Icon name="arrow" size={18} /></button>
            {!photos && way !== "photos" && <button type="button" className="btn" onClick={() => setWay("photos")}><Icon name="photo" size={18} />Add photos first</button>}</div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Step 2: details ---------------- */

/* One box for every size, then a box for each size on its own. value: { sizes, stock, stocks }; base says what a blank box means. */
function StockBoxes({ value, onChange, base }) {
  const { sizes, stock, stocks } = value, digits = e => e.target.value.replace(/[^\d]/g, "").slice(0, 5);
  const one = (s, v) => { const own = { ...(stocks || {}) }; if (v === "") delete own[s]; else own[s] = v; onChange({ stock, stocks: Object.keys(own).length ? own : null }); };
  return (
    <div className="imp-boxes">
      <div className="imp-boxes-all"><span>Every size</span><input className="input" inputMode="numeric" aria-label="Pieces in every size" placeholder={base ? base(null) : ""} value={stock ?? ""} onChange={e => onChange({ stock: digits(e) || null, stocks: null })} /></div>
      {sizes.map(s => <div key={s}><span>{s}</span><input className="input" inputMode="numeric" aria-label={"Pieces in " + s} placeholder={stock !== null && stock !== "" && stock !== undefined ? String(stock) : base ? base(s) : "0"} value={stocks?.[s] ?? ""} onChange={e => one(s, digits(e))} /></div>)}
    </div>
  );
}

/* value: { colour, hex }; shown is the shade it has now, wherever that comes from */
function ColourField({ value, onChange, placeholder, shown, photos }) {
  return (
    <div className="colour-field">
      <input className="input" aria-label="Colour name" placeholder={placeholder} value={value.colour ?? ""} onChange={e => onChange(renamed(value.hex, e.target.value))} />
      <ColourButton name={value.colour || (shown ? placeholder : "")} hex={value.hex || shown || knownColour(value.colour)?.[1] || ""} photos={photos} onPick={c => onChange({ colour: c.name, hex: c.hex })}>Choose</ColourButton>
    </div>
  );
}

function ImportField({ k, value, onChange, d, opt, placeholder, base, shown, photos }) {
  if (k === "colour") return <ColourField value={value} onChange={onChange} placeholder={placeholder} shown={shown} photos={photos} />;
  const num = ["price", "mrp"].includes(k);
  if (k === "stock") return <StockBoxes value={value} onChange={onChange} base={base} />;
  if (["category", "occasion", "hue"].includes(k)) {
    const list = k === "category" ? opt.categories : k === "occasion" ? opt.occasions : opt.hues;
    const blank = k === "category" ? "Pick one" : k === "occasion" ? "None" : "From the photo";
    return <select className="input" value={value ?? ""} onChange={e => onChange(e.target.value)}><option value="">{blank}</option>{list.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>;
  }
  if (k === "options") {
    const flip = (key, v) => onChange({ ...value, [key]: value[key].includes(v) ? value[key].filter(x => x !== v) : [...value[key], v] });
    return (
      <div className="stack" style={{ gap: 10 }}>
        <div><h3>Sizes</h3><div className="ticks">{opt.sizes.map(s => <Tick key={s} checked={value.sizes.includes(s)} onChange={() => flip("sizes", s)}>{s}</Tick>)}</div></div>
        <div><h3>Lengths</h3><p className="muted small">For maxis. Leave all unticked for one length.</p><div className="ticks">{opt.lengths.map(s => <Tick key={s} checked={value.lengths.includes(s)} onChange={() => flip("lengths", s)}>{s}</Tick>)}</div></div>
        <Tick checked={value.feeding} onChange={v => onChange({ ...value, feeding: v })}>Also with feeding zips (side or centre)</Tick>
      </div>
    );
  }
  if (k === "tags") {
    const flip = v => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
    return <div className="ticks"><Tick checked={value.includes("new")} onChange={() => flip("new")}>New arrival</Tick><Tick checked={value.includes("bestseller")} onChange={() => flip("bestseller")}>Bestseller</Tick><Tick checked={value.includes("combo")} onChange={() => flip("combo")}>Combo offer (any 3)</Tick></div>;
  }
  if (["description", "details", "care"].includes(k)) return <textarea className="input" rows={k === "care" ? 2 : 3} placeholder={placeholder || (k === "details" ? "One point on each line" : "")} value={value ?? ""} onChange={e => onChange(e.target.value)} />;
  return <input className="input" type={num ? "number" : "text"} min="0" placeholder={placeholder} value={value ?? ""} onChange={e => onChange(e.target.value)} onWheel={e => e.target.blur()} />;
}
const optionsOf = (r, d) => ({ sizes: valueOf(r, "sizes", d), lengths: valueOf(r, "lengths", d), feeding: valueOf(r, "feeding", d) });

const FILTERS = [["", "All"], ["needs", "Needs a look"], ["ready", "Ready"], ["nostock", "No stock"], ["shop", "Already in the shop"], ["nophoto", "No photo"], ["done", "Added"], ["failed", "Not added"]];

function DetailsStep(p) {
  const { opt, d, setD, rows, setRows, change, removeRows, has, thumbs, want, pump, problemsOf, exists, skipped, findCategory, toast, setStep, catName, reading, readSheet, writeSheet } = p;
  const GRID = useMemo(() => gridOf(opt.sizes), [opt.sizes]);
  const [filter, setFilter] = useState("");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState(() => new Set());
  const [open, setOpen] = useState(null); // a product's own window
  const [setting, setSetting] = useState(false);
  const [showStart, setShowStart] = useState(!rows.length || !d.category || d.price === "");
  const [more, setMore] = useState(false);

  const problems = useMemo(() => new Map(rows.map(r => [r.id, problemsOf(r)])), [rows, d, opt.categories, p.inShop]);
  const bad = r => !skipped(r) && Object.keys(problems.get(r.id) || {}).length > 0;
  const tests = {
    needs: bad, ready: r => r.state !== "done" && !skipped(r) && !bad(r), shop: r => exists(r), nophoto: r => !r.files.length, nostock: r => r.state !== "done" && !skipped(r) && !piecesOf(r, d),
    done: r => r.state === "done", failed: r => r.state === "failed",
  };
  const term = squash(q);
  const shown = rows.filter(r => (!tests[filter] || tests[filter](r)) && (!cat || valueOf(r, "category", d) === cat || (cat === "none" && !valueOf(r, "category", d))) && (!term || squash(r.name + " " + r.key).includes(term)));
  const pages = Math.max(1, Math.ceil(shown.length / IMPORT_PAGE));
  const at = Math.min(page, pages - 1);
  const list = shown.slice(at * IMPORT_PAGE, (at + 1) * IMPORT_PAGE);
  useEffect(() => setPage(0), [filter, cat, q]);

  // small pictures: this page first, then the open product, then everything else
  const openRow = open && rows.find(r => r.id === open);
  want.current = [...list.map(r => r.files[0]), ...(openRow ? openRow.files : []), ...rows.map(r => r.files[0])].filter(Boolean);
  useEffect(() => { pump(); });

  const somePhotos = () => photosFor(rows.map(r => r.files[0]).filter(Boolean).slice(0, 12), p.files, thumbs);
  const count = id => id ? rows.filter(tests[id]).length : rows.length;
  const pick = (id, on) => setChosen(s => { const n = new Set(s); on ? n.add(id) : n.delete(id); return n; });
  const pageAll = list.length > 0 && list.every(r => chosen.has(r.id));
  const chosenRows = rows.filter(r => chosen.has(r.id));

  /* typing in the table; blank means "use the starting value" */
  const setCell = (r, k, raw) => {
    let v = raw;
    if (sizeIn(k)) return change([r.id], x => withSize(x, sizeIn(k), raw, d, opt.sizes));
    if (k === "colour") return change([r.id], renamed(r.hex, raw));
    if (k === "stock") return change([r.id], { stock: raw === "" ? null : raw, stocks: null });
    if (k === "category") v = raw || null;
    else if (["price", "mrp"].includes(k)) v = raw === "" ? null : raw;
    else if (k !== "name") v = raw === "" ? null : raw;
    change([r.id], { [k]: v });
  };
  /* Pasting several cells from Excel fills down and across from the box pasted into */
  const paste = (e, rowAt, colAt) => {
    const text = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const grid = text.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map(l => l.split("\t"));
    const patches = new Map();
    let cells = 0;
    grid.forEach((line, i) => {
      const r = shown[at * IMPORT_PAGE + rowAt + i];
      if (!r || r.productId) return;
      const patch = patches.get(r.id) || {};
      line.forEach((raw, j) => {
        const col = GRID[colAt + j];
        if (!col) return;
        const k = col[0], t = raw.trim();
        if (k === "category") { const id = findCategory(t); if (id) patch.category = id; else if (t) patch.newCategory = t; }
        else if (sizeIn(k)) { const n = countOf(t); Object.assign(patch, withSize({ ...r, ...patch }, sizeIn(k), Number.isNaN(n) ? null : n, d, opt.sizes)); }
        else if (k === "stock") { const n = countOf(t); patch.stock = Number.isNaN(n) ? null : n; patch.stocks = null; }
        else if (["price", "mrp"].includes(k)) patch[k] = moneyOf(t);
        else if (k === "colour") Object.assign(patch, renamed(r.hex, t));
        else patch[k] = k === "name" ? t : t || null;
        cells++;
      });
      patches.set(r.id, patch);
    });
    setRows(rs => rs.map(r => patches.has(r.id) ? { ...r, ...patches.get(r.id) } : r));
    toast(`Pasted ${cells.toLocaleString("en-IN")} boxes into ${patches.size.toLocaleString("en-IN")} products`);
  };
  const move = (e, rowAt, colAt) => {
    const by = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    if (e.target.tagName === "SELECT" && e.key !== "Enter") return;
    e.preventDefault();
    document.querySelector(`[data-cell="${rowAt + by}:${colAt}"]`)?.focus();
  };

  const n = rows.length, problemCount = rows.filter(bad).length, readyCount = rows.filter(tests.ready).length;
  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-head">
          <h2>Starting values</h2>
          <span className="muted small">Things most of your products share. Fill in what helps and leave the rest.</span>
          <button type="button" className="btn btn--sm" onClick={() => setShowStart(!showStart)}>{showStart ? "Hide" : "Show"}</button>
        </div>
        {showStart ? (
          <div className="imp-start">
            {IMPORT_FIELDS.filter(([k]) => more || IMPORT_FIRST.includes(k)).map(([k, label]) => (
              <Field key={k} label={label} wide={WIDE_FIELDS.includes(k)} hint={{ stock: "If most products have the same stock, type it here. You can change any product in the table below." + (d.lengths.length || d.feeding ? " The number goes in each length and zip choice of a size." : ""), colour: "Blank: guessed from each photo", hue: "Used by the shop's colour filter", price: "Including taxes" }[k]}>
                <ImportField k={k} d={d} opt={opt} placeholder={k === "colour" ? "From the photo" : ""} value={k === "options" ? { sizes: d.sizes, lengths: d.lengths, feeding: d.feeding } : k === "stock" ? { sizes: d.sizes, stock: d.stock, stocks: d.stocks } : k === "colour" ? { colour: d.colour, hex: d.hex } : d[k]} photos={somePhotos}
                  onChange={v => setD(s => k === "options" ? { ...s, ...v } : k === "stock" ? { ...s, stock: v.stock ?? "", stocks: v.stocks ?? {} } : k === "colour" ? { ...s, colour: v.colour ?? "", hex: v.hex === undefined ? s.hex : v.hex ?? "" } : { ...s, [k]: v })} />
              </Field>
            ))}
            <div className="full"><button type="button" className="link" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer details" : "More details: colour, fabric, description, care and labels"}</button></div>
          </div>
        ) : <p className="muted small">{[catName(d.category) || "No category", d.price !== "" ? inr(d.price) : "no price", sizesText(d.sizes, opt.sizes), d.stock !== "" || Object.keys(d.stocks).length ? d.sizes.map(s => `${s}: ${stockFor({}, s, d)}`).join(", ") : "no stock"].join(" · ")}</p>}
      </div>

      <div className="panel imp-table-panel">
        <div className="panel-head">
          <h2>{n.toLocaleString("en-IN")} product{n === 1 ? "" : "s"}</h2>
          <button type="button" className="btn btn--sm" onClick={writeSheet}><Icon name="down" size={17} />{n ? "Download as a sheet" : "Download a blank sheet"}</button>
          <SheetButton reading={reading} readSheet={readSheet}>Upload a filled sheet</SheetButton>
          <button type="button" className="btn btn--sm" onClick={() => { const r = blankRow({}); setRows([...rows, r]); setOpen(r.id); }}><Icon name="plus" size={17} />Add one</button>
        </div>
        <Tabs label="Show" at={filter} onPick={setFilter} tabs={FILTERS.map(([id, label]) => [id, label, count(id)]).filter(([id, , c]) => !id || c > 0 || id === filter)} />
        <div className="bar">
          <Search label="Name or folder" value={q} onChange={setQ} />
          <select className="input" aria-label="Category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{opt.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="none">No category yet</option></select>
        </div>
        <p className="muted small imp-tip">Type the pieces you have under each size, or one number under "Every size". A dash means that size isn't sold: type a number to add it. Grey numbers are starting values. For the colour, type it or click the small square to search or take it from the photo. You can also paste columns copied from Excel.</p>
        {!shown.length ? <Empty icon="products" title={n ? "Nothing here" : "No products yet"} text={n ? "Try another tab, category or search." : "Choose Add one to type in a product, or upload a filled sheet."} /> : (
          <div className="table-wrap imp-wrap"><table className="imp-grid">
            <thead><tr className="imp-over"><th colSpan={6} /><th colSpan={opt.sizes.length + 1} scope="colgroup">Stock: pieces in each size</th><th colSpan={3} /></tr><tr>
              <th className="tick-cell"><input type="checkbox" aria-label="Choose every product on this page" checked={pageAll} onChange={e => setChosen(s => { const n = new Set(s); list.forEach(r => e.target.checked ? n.add(r.id) : n.delete(r.id)); return n; })} /></th>
              <th>Photos</th>{GRID.map(([k, label]) => <th key={k} className={sizeIn(k) ? "imp-size" : k === "colour" ? "" : "imp-" + k}>{label}</th>)}<th>Total</th><th>Status</th>
            </tr></thead>
            <tbody>{list.map((r, i) => {
              const e = problems.get(r.id) || {}, locked = !!r.productId, thumb = thumbs[r.files[0]], miss = r.files.length > 0 && !has(r.files[0]);
              const status = r.state === "done" ? ["Added", "good"] : r.state === "failed" ? ["Not added", "bad"] : r.state === "working" ? ["Uploading", "sun"] : skipped(r) ? ["In the shop", ""] : bad(r) ? ["Needs a look", "bad"] : ["Ready", "good"];
              return (
                <tr key={r.id} className={(chosen.has(r.id) ? "is-picked " : "") + (skipped(r) ? "is-skip" : "")}>
                  <td className="tick-cell"><input type="checkbox" aria-label={"Choose " + (r.name || "this product")} checked={chosen.has(r.id)} onChange={ev => pick(r.id, ev.target.checked)} /></td>
                  <td><button type="button" className="imp-thumb" onClick={() => setOpen(r.id)} title="Open: photos and all details">
                    {thumb ? <img src={thumb} alt="" /> : <span className="muted">{!r.files.length ? "None" : miss ? "Not open" : "…"}</span>}
                    {r.files.length > 1 && <i>{r.files.length}</i>}
                  </button></td>
                  {GRID.map(([k], c) => {
                    const cellProps = { "data-cell": `${i}:${c}`, disabled: locked, onKeyDown: ev => move(ev, i, c), onPaste: ev => paste(ev, i, c), "aria-label": `${GRID[c][1]} of ${r.name || "product " + (i + 1)}`, title: e[k] || "" };
                    if (k === "category") return (
                      <td key={k} className={e.category ? "has-err" : ""}>
                        <select className="cell" {...cellProps} value={r.category ?? ""} onChange={ev => setCell(r, k, ev.target.value)}>
                          <option value="">{d.category ? catName(d.category) : r.newCategory ? `"${r.newCategory}"?` : "Pick…"}</option>
                          {opt.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </td>
                    );
                    if (k === "colour") return (
                      <td key={k} className={e.colour ? "has-err" : ""}><div className="imp-colour">
                        <ColourButton disabled={locked} label={"Choose the colour of " + (r.name || "product " + (i + 1))} name={valueOf(r, "colour", d)} hex={valueOf(r, "hex", d)} photos={() => photosFor(r.files, p.files, thumbs)} onPick={c => change([r.id], { colour: c.name, hex: c.hex })} />
                        <input className="cell" {...cellProps} placeholder={d.colour || r.colourGuess || "Colour"} value={r.colour ?? ""} onChange={ev => setCell(r, k, ev.target.value)} />
                      </div></td>
                    );
                    const size = sizeIn(k);
                    if (size) {
                      const sold = valueOf(r, "sizes", d).includes(size);
                      return <td key={k} className={"imp-size" + (e.sizes ? " has-err" : "") + (sold ? "" : " is-off")}><input className="cell" {...cellProps} title={sold ? "" : `Not sold in ${size}. Type a number to add it.`} inputMode="numeric" placeholder={sold ? String(stockFor(r, size, d)) : "–"} value={sold ? r.stocks?.[size] ?? "" : ""} onChange={ev => setCell(r, k, ev.target.value.replace(/[^\d]/g, "").slice(0, 5))} /></td>;
                    }
                    const numeric = ["price", "mrp", "stock"].includes(k);
                    return <td key={k} className={(e[k] ? "has-err " : "") + "imp-" + k}><input className="cell" {...cellProps} inputMode={numeric ? "numeric" : undefined} placeholder={k === "name" ? "Name" : d[k] === "" || d[k] === null ? "" : String(d[k])} value={r[k] ?? ""} onChange={ev => setCell(r, k, numeric ? ev.target.value.replace(/[^\d]/g, "") : ev.target.value)} /></td>;
                  })}
                  <td><button type="button" className="cell imp-sizes" title={"Open: " + sizesText(valueOf(r, "sizes", d), opt.sizes)} onClick={() => setOpen(r.id)}>{piecesOf(r, d) ? piecesOf(r, d).toLocaleString("en-IN") : <span className="err">None</span>}{valueOf(r, "lengths", d).length ? <small>{valueOf(r, "lengths", d).length} length{valueOf(r, "lengths", d).length > 1 ? "s" : ""}</small> : ""}</button></td>
                  <td><span className={"pill pill--" + status[1]} title={r.note || Object.values(e).join(". ")}>{status[0]}</span>
                    {r.state === "done" && <a className="small imp-link" href={"#/products/" + r.productId} target="_blank" rel="noreferrer">{r.productId}</a>}
                    {exists(r) && <div className="small"><Tick checked={r.addAnyway} onChange={v => change([r.id], { addAnyway: v })}>Add anyway</Tick></div>}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        {shown.length > IMPORT_PAGE && (
          <div className="pager">
            <span className="muted">{(at * IMPORT_PAGE + 1).toLocaleString("en-IN")} to {Math.min(shown.length, (at + 1) * IMPORT_PAGE).toLocaleString("en-IN")} of {shown.length.toLocaleString("en-IN")}</span>
            <button className="btn btn--sm" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</button>
            <button className="btn btn--sm" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next</button>
          </div>
        )}
        {pageAll && shown.length > list.length && chosen.size < shown.length && <p className="small" style={{ marginTop: 12 }}><button type="button" className="link" onClick={() => setChosen(new Set(shown.map(r => r.id)))}>Choose all {shown.length.toLocaleString("en-IN")} shown, on every page</button></p>}
      </div>

      {chosen.size > 0 ? (
        <div className="savebar">
          <span>{chosen.size.toLocaleString("en-IN")} chosen</span>
          <button type="button" className="btn" onClick={() => setChosen(new Set())}>Clear</button>
          <button type="button" className="btn" disabled={chosenRows.filter(r => !r.productId).length < 2} onClick={() => {
            const [first, ...rest] = chosenRows.filter(r => !r.productId);
            change([first.id], { files: [first, ...rest].flatMap(r => r.files) });
            removeRows(rest.map(r => r.id)); setChosen(new Set([first.id]));
            toast(`Joined into ${first.name || "one product"}`);
          }}>Join into one</button>
          <button type="button" className="btn" onClick={() => { const ids = chosenRows.filter(r => !r.productId).map(r => r.id); removeRows(ids); setChosen(new Set()); toast(`${ids.length} taken out of this import`); }}>Take out</button>
          <button type="button" className="btn btn--main" onClick={() => setSetting(true)}>Set for all chosen…</button>
        </div>
      ) : n > 0 && (
        <div className="savebar">
          <span>{problemCount ? <><b className="err">{problemCount.toLocaleString("en-IN")} need a look</b>, {readyCount.toLocaleString("en-IN")} ready</> : `${readyCount.toLocaleString("en-IN")} ready to upload`}</span>
          {problemCount > 0 && filter !== "needs" && <button type="button" className="btn" onClick={() => setFilter("needs")}>Show them</button>}
          <button type="button" className="btn btn--main" onClick={() => setStep("upload")}>Next: upload<Icon name="arrow" size={18} /></button>
        </div>
      )}

      {setting && <SetForChosen {...p} ids={[...chosen]} onClose={() => setSetting(false)} />}
      {openRow && <ProductWindow {...p} r={openRow} problems={problems.get(openRow.id) || {}} list={shown} onGo={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}

function SetForChosen({ opt, d, change, ids, onClose, toast, rows, files, thumbs }) {
  const [k, setK] = useState("category");
  const blankFor = key => key === "options" ? { sizes: d.sizes, lengths: d.lengths, feeding: d.feeding } : key === "stock" ? { sizes: opt.sizes, stock: null, stocks: null } : key === "colour" ? { colour: null, hex: null } : key === "tags" ? d.tags : "";
  const [value, setValue] = useState(blankFor("category"));
  const open = ids.filter(id => !rows.find(r => r.id === id)?.productId);
  const apply = e => {
    e.preventDefault();
    // stock typed for some sizes leaves a product's other sizes as they are
    const patch = k === "options" || k === "colour" ? value : k === "stock" ? r => value.stock !== null || !value.stocks ? { stock: value.stock, stocks: value.stocks } : { stocks: { ...(r.stocks || {}), ...value.stocks } } : { [k]: value === "" && k !== "occasion" ? null : value };
    change(open, patch);
    toast(`${IMPORT_FIELDS.find(f => f[0] === k)[1]} set for ${open.length.toLocaleString("en-IN")} products`);
    onClose();
  };
  return (
    <Dialog title={`Set for ${open.length.toLocaleString("en-IN")} chosen products`} onClose={onClose}>
      <form className="stack" onSubmit={apply}>
        <Field label="What to set"><select className="input" value={k} onChange={e => { setK(e.target.value); setValue(blankFor(e.target.value)); }}>{IMPORT_FIELDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
        <Field label={IMPORT_FIELDS.find(f => f[0] === k)[1]} wide hint={k === "stock" ? "Sizes a product isn't sold in are left out. All blank goes back to the starting values." : ["category", "occasion", "hue", "options", "tags"].includes(k) ? "" : "Leave blank to go back to the starting value"}><ImportField k={k} d={d} opt={opt} value={value} base={() => ""} photos={() => photosFor(rows.filter(r => ids.includes(r.id) && r.files.length).slice(0, 12).map(r => r.files[0]), files, thumbs)} onChange={v => setValue(k === "stock" || k === "colour" ? { ...value, ...v } : v)} /></Field>
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn--main">Set for {open.length.toLocaleString("en-IN")}</button></div>
      </form>
    </Dialog>
  );
}

/* One product: its photos, and every detail */
function ProductWindow({ opt, d, r, rows, setRows, change, removeRows, files, has, thumbs, problems, exists, list, onGo, onClose, findCategory }) {
  const at = list.findIndex(x => x.id === r.id);
  const locked = !!r.productId;
  const set = (k, v) => change([r.id], ["options", "stock", "colour"].includes(k) ? v : { [k]: v === "" && k !== "name" && k !== "occasion" ? null : v });
  const photo = (fk, fn) => change([r.id], { files: fn(r.files.filter(x => x !== fk), fk) });
  const splitOff = fk => {
    const fresh = blankRow({ key: "one:" + fk, name: r.name, files: [fk], category: r.category, newCategory: r.newCategory, price: r.price, mrp: r.mrp, stock: r.stock, stocks: r.stocks, sizes: r.sizes, fabric: r.fabric });
    setRows(rs => { const i = rs.findIndex(x => x.id === r.id); const out = rs.map(x => x.id === r.id ? { ...x, files: x.files.filter(f => f !== fk) } : x); out.splice(i + 1, 0, fresh); return out; });
  };
  return (
    <Dialog title={r.name || "Product"} onClose={onClose}>
      <div className="imp-window stack">
        {locked && <p className="good small">Already added as <a href={"#/products/" + r.productId} target="_blank" rel="noreferrer">{r.productId}</a>. Change it on its own page.</p>}
        {exists(r) && <p className="small"><b>A product called {r.name} is already in the shop,</b> so this one is skipped. <Tick checked={r.addAnyway} onChange={v => change([r.id], { addAnyway: v })}>Add it anyway</Tick></p>}
        <div>
          <h3>Photos <span className="muted small">{r.files.length ? "The first is the main photo." : "None. You can add them later on the product's page."}</span></h3>
          <div className="imp-photos">
            {r.files.map((fk, i) => (
              <div key={fk} className="imp-photo">
                <div className="photo-pic">{thumbs[fk] ? <img src={thumbs[fk]} alt="" /> : <span className="muted small">{has(fk) ? "…" : "Not open"}</span>}{i === 0 && <span className="pill pill--sun">Main</span>}{i < r.sent && <span className="pill pill--good imp-sent">Sent</span>}</div>
                {!locked && i >= r.sent && <div className="btns">
                  {i > 0 && <button type="button" className="btn btn--sm" onClick={() => photo(fk, (rest, f) => [f, ...rest])}>Main</button>}
                  {r.files.length > 1 && <button type="button" className="btn btn--sm" title="Make this photo a product of its own" onClick={() => splitOff(fk)}>Split</button>}
                  <button type="button" className="btn btn--sm btn--bad" aria-label="Take this photo out" onClick={() => photo(fk, rest => rest)}>×</button>
                </div>}
              </div>
            ))}
          </div>
        </div>
        <fieldset className="plain" disabled={locked}>
          <div className="form">
            <Field label="Name" error={problems.name} wide><input className="input" value={r.name} onChange={e => set("name", e.target.value)} /></Field>
            {IMPORT_FIELDS.map(([k, label]) => {
              const own = k === "options" ? optionsOf(r, d) : k === "stock" ? { sizes: valueOf(r, "sizes", d), stock: r.stock, stocks: r.stocks } : k === "colour" ? { colour: r.colour, hex: r.hex } : k === "tags" ? valueOf(r, "tags", d) : ["category", "occasion", "hue"].includes(k) ? (r[k] ?? valueOf(r, k, d) ?? "") : r[k];
              const ph = k === "colour" ? (d.colour || r.colourGuess || "") : ["category", "occasion", "hue", "options", "stock", "tags"].includes(k) ? "" : String(d[k] ?? "");
              return (
                <Field key={k} label={label} error={k === "options" ? problems.sizes : problems[k]} wide={WIDE_FIELDS.includes(k)} hint={k === "stock" ? `${piecesOf(r, d).toLocaleString("en-IN")} pieces in all${valueOf(r, "lengths", d).length || valueOf(r, "feeding", d) ? ". The number goes in each length and zip choice of a size." : ""}` : ""}>
                  <ImportField k={k} d={d} opt={opt} shown={valueOf(r, "hex", d)} photos={() => photosFor(r.files, files, thumbs)} placeholder={ph} value={own} base={size => size ? String(stockFor({}, size, d)) : String(d.stock ?? "")} onChange={v => set(k, v)} />
                </Field>
              );
            })}
          </div>
        </fieldset>
        <div className="btns">
          {!locked && <button type="button" className="btn btn--bad" onClick={() => { removeRows([r.id]); onClose(); }}>Take out of this import</button>}
          <span style={{ marginLeft: "auto" }} />
          <button type="button" className="btn" disabled={at <= 0} onClick={() => onGo(list[at - 1].id)}>Previous</button>
          <button type="button" className="btn" disabled={at < 0 || at >= list.length - 1} onClick={() => onGo(list[at + 1].id)}>Next</button>
          <button type="button" className="btn btn--main" onClick={onClose}>Done</button>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------------- Step 3: upload ---------------- */

function UploadStep({ d, setD, rows, setRows, files, has, fileCount, fromPicker, problemsOf, skipped, setStep, toast, shop, setUploading }) {
  const [running, setRunning] = useState(false);
  const [withoutMissing, setWithoutMissing] = useState(false);
  const [busy, run] = useAction();
  const [clock, setClock] = useState(null); // { started, doneAtStart }
  const pause = useRef(false);
  const latest = useRef(rows);
  latest.current = rows;
  const dRef = useRef(d);
  dRef.current = d;
  useEffect(() => () => { pause.current = true; leave.dirty = false; setUploading(false); }, []);

  const todo = rows.filter(r => r.state !== "done" && !skipped(r));
  const blocked = todo.filter(r => Object.keys(problemsOf(r)).length);
  const missing = todo.filter(r => r.files.slice(r.sent).some(fk => !has(fk)));
  const done = rows.filter(r => r.state === "done");
  const failed = rows.filter(r => r.state === "failed");
  const working = rows.filter(r => r.state === "working");
  const photoCount = todo.reduce((n, r) => n + r.files.length - r.sent, 0);
  const pieces = todo.reduce((n, r) => n + piecesOf(r, d), 0), empty = todo.filter(r => !piecesOf(r, d)).length;
  const shopSkips = rows.filter(r => r.state !== "done" && skipped(r)).length;

  const patch = (id, p) => setRows(rs => rs.map(r => r.id === id ? { ...r, ...p } : r));
  const bodyFor = r => {
    const v = k => valueOf(r, k, dRef.current), hex = v("hex"), mrp = v("mrp");
    return {
      name: r.name.trim(), slug: "", category: v("category"), edit: v("occasion") || null, hue: v("hue"), fabric: v("fabric") || "", price: Number(v("price")),
      mrp: mrp === "" || mrp === null ? null : Number(mrp), description: v("description") || "", details: (v("details") || "").split("\n").map(x => x.trim()).filter(Boolean),
      care: v("care") || "", tags: v("tags"), sizes: v("sizes"), lengths: v("lengths"), feeding: !!v("feeding"), model: v("model") || "", days: 4, pattern: "plain",
      status: "draft", position: 0, colors: [{ name: v("colour").trim(), hex, accent: accentFor(hex) }],
    };
  };
  /* Two products with the same name get web addresses such as rose-maxi and rose-maxi-2 */
  const create = async body => {
    for (let n = 1; ; n++) {
      try { return await api("POST", "/products", { ...body, slug: n === 1 ? "" : `${slugOf(body.name)}-${n}` }); }
      catch (e) { if (n >= 30 || !/already exists/i.test(e.message)) throw e; }
    }
  };
  /* Made as a draft, then photos, then stock, and only then on sale. A retry carries on where it stopped. */
  const send = async id => {
    let r = latest.current.find(x => x.id === id);
    const step = p => { r = { ...r, ...p }; patch(id, p); };
    step({ state: "working", note: "" });
    try {
      let p = r.productId ? await api("GET", "/products/" + r.productId) : await create(bodyFor(r));
      step({ productId: p.id, slug: p.slug });
      const left = r.files.slice(r.sent);
      for (let i = 0; i < left.length; i += 6) {
        const form = new FormData();
        for (const fk of left.slice(i, i + 6)) { const f = files.current.get(fk); if (f) { const small = await shrinkPhoto(f); form.append("photos", small, small.name); } }
        if (form.has("photos")) await api("POST", `/products/${p.id}/images`, form);
        step({ sent: r.sent + Math.min(6, left.length - i) });
      }
      const changes = p.variants.map(v => ({ id: v.id, from: v.stock, to: stockFor(r, v.size, dRef.current) })).filter(c => c.to > 0 && c.to !== c.from);
      if (!r.stocked && changes.length) await api("PUT", `/products/${p.id}/stock`, { reason: "New stock arrived", changes });
      step({ stocked: true });
      if (dRef.current.status === "active") await api("POST", "/products/bulk", { ids: [p.id], action: "status", value: "active" });
      step({ state: "done", note: "" });
    } catch (e) { step({ state: "failed", note: e.message }); }
  };
  const start = async () => {
    pause.current = false;
    setRunning(true); setUploading(true);
    leave.dirty = true;
    setClock({ started: Date.now(), before: done.length });
    let lock = null;
    try { lock = await navigator.wakeLock?.request("screen"); } catch { /* the computer may sleep; it carries on after */ }
    const queue = latest.current.filter(r => r.state !== "done" && !skipped(r) && !Object.keys(problemsOf(r)).length && (withoutMissing || !r.files.slice(r.sent).some(fk => !has(fk)))).map(r => r.id);
    let next = 0;
    const worker = async () => { while (!pause.current && next < queue.length) await send(queue[next++]); };
    await Promise.all(Array.from({ length: IMPORT_AT_ONCE }, worker));
    lock?.release().catch(() => {});
    setRunning(false); setUploading(false);
    leave.dirty = false;
    forgetCatalogue();
    shop.load();
    const bad = latest.current.filter(r => r.state === "failed").length;
    if (!pause.current) toast(bad ? `Finished, but ${bad} couldn't be added. They're listed below.` : "All uploaded", bad > 0);
  };
  const putOnSale = () => run(async () => {
    const ids = latest.current.filter(r => r.state === "done").map(r => r.productId);
    for (let i = 0; i < ids.length; i += 1000) await api("POST", "/products/bulk", { ids: ids.slice(i, i + 1000), action: "status", value: "active" });
  }, "They're on sale now");

  const finished = done.length;
  const runDone = clock ? finished - clock.before : 0;
  const perProduct = runDone > 0 ? (Date.now() - clock.started) / runDone : null;
  const leftCount = todo.length - working.length;
  const minutes = perProduct ? Math.ceil((leftCount * perProduct) / 60000) : null;
  const total = finished + todo.length;

  return (
    <div className="stack">
      <div className="panel stack">
        <h2>{running ? "Uploading" : todo.length ? "Ready to upload" : "All uploaded"}</h2>
        <div className="imp-figures">
          <div><b>{todo.length.toLocaleString("en-IN")}</b><span>to add</span></div>
          <div><b>{photoCount.toLocaleString("en-IN")}</b><span>photos to send</span></div>
          <div><b>{pieces.toLocaleString("en-IN")}</b><span>pieces in stock</span></div>
          <div><b>{finished.toLocaleString("en-IN")}</b><span>added</span></div>
          {shopSkips > 0 && <div><b>{shopSkips.toLocaleString("en-IN")}</b><span>skipped, already in the shop</span></div>}
        </div>
        {(running || finished > 0) && total > 0 && (
          <div>
            <div className="progress imp-progress"><i style={{ width: `${(finished / total) * 100}%` }} /></div>
            <p className="muted small">{finished.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} added{running && minutes ? `. About ${minutes < 2 ? "a minute" : minutes + " minutes"} left.` : ""}{running && working.length ? ` Now: ${working.map(r => r.name).join(", ")}` : ""}</p>
          </div>
        )}
        {!running && todo.length > 0 && <>
          {blocked.length > 0 && <p className="err">{blocked.length.toLocaleString("en-IN")} product{blocked.length > 1 ? "s need" : " needs"} a look before they can go up. <button type="button" className="link" onClick={() => setStep("details")}>Go back to them</button>. The rest can go up now.</p>}
          {empty > 0 && <p><b>{empty.toLocaleString("en-IN")} product{empty > 1 ? "s have" : " has"} no stock,</b> so shoppers will see {empty > 1 ? "them" : "it"} as sold out. <button type="button" className="link" onClick={() => setStep("details")}>Add the stock</button>, or do it later in Products.</p>}
          {missing.length > 0 && (
            <div className="imp-note imp-note--warn">
              <Icon name="alert" size={22} />
              <div><b>{missing.length.toLocaleString("en-IN")} product{missing.length > 1 ? "s are" : " is"} missing photos.</b>
                <p>This page can't see them yet{fileCount ? " (they weren't in what you chose)" : ", because the page was closed since they were added"}. Choose the same photos folder again, or upload these without the missing photos.</p>
                <div className="btns"><label className="btn btn--sm file-btn"><Icon name="collections" size={17} />Choose the folder again<input type="file" webkitdirectory="" multiple onChange={e => { fromPicker(e.target.files); e.target.value = ""; }} /></label>
                  <Tick checked={withoutMissing} onChange={setWithoutMissing}>Upload them without those photos</Tick></div></div>
            </div>
          )}
          <Field label="When each product is up" hint={d.status === "draft" ? "Recommended for a first import: check them in Products, then put them all on sale with one click." : "Each goes on sale once its photos and stock are in."}>
            <select className="input" style={{ maxWidth: 380 }} value={d.status} onChange={e => setD(s => ({ ...s, status: e.target.value }))}><option value="draft">Keep as drafts, shoppers can't see them yet</option><option value="active">Put on sale straight away</option></select>
          </Field>
          <p className="muted small">Keep this tab open while it uploads; you can use other tabs and windows. If it stops because the internet drops or the computer sleeps, open Add many again: it carries on where it stopped and nothing is added twice.</p>
        </>}
        <div className="btns">
          {running ? <button type="button" className="btn" disabled={pause.current} onClick={() => { pause.current = true; setRows(rs => rs.slice()); }}>{pause.current ? "Pausing after these…" : "Pause"}</button>
            : todo.length > blocked.length && <button type="button" className="btn btn--main" onClick={start}>{finished || failed.length ? "Carry on" : `Upload ${(todo.length - blocked.length).toLocaleString("en-IN")} products`}</button>}
          {!running && finished > 0 && <a className="btn" href={"#/products?show=" + (d.status === "draft" ? "draft" : "active")}>See them in Products</a>}
          {!running && finished > 0 && d.status === "draft" && <button type="button" className="btn" disabled={busy} onClick={putOnSale}>Put all {finished.toLocaleString("en-IN")} on sale</button>}
        </div>
      </div>
      {failed.length > 0 && !running && (
        <div className="panel">
          <h2>Couldn't be added</h2>
          <ul className="rows small">{failed.slice(0, 50).map(r => <li key={r.id}><span><b>{r.name}</b><br /><span className="err">{r.note}</span></span><span className="muted">{r.productId ? "carries on with " + r.productId : ""}</span></li>)}</ul>
          {failed.length > 50 && <p className="muted small">and {failed.length - 50} more</p>}
        </div>
      )}
    </div>
  );
}
