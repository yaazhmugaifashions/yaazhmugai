/* ------------------------------------------------------------------
   Choosing a colour: search by name, pick a ready-made one, touch the
   cloth in a photo, or mix any shade. Used by the product page and by
   the import. Photos opened here are only looked at, never uploaded.
------------------------------------------------------------------- */

/* The colours a photo is mostly made of, from its middle, most common first */
function mainColours(px, w, h) {
  const seen = new Map();
  const step = Math.max(1, Math.round(w / 110));
  for (let y = Math.round(h * 0.12); y < h * 0.9; y += step) for (let x = Math.round(w * 0.2); x < w * 0.8; x += step) {
    const i = (y * w + x) * 4, key = (px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4);
    const s = seen.get(key) || [0, 0, 0, 0];
    s[0] += px[i]; s[1] += px[i + 1]; s[2] += px[i + 2]; s[3]++;
    seen.set(key, s);
  }
  const out = [];
  for (const s of [...seen.values()].sort((a, b) => b[3] - a[3])) {
    const c = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    if (out.every(o => colourGap(o, c) > 75)) out.push(c);
    if (out.length === 6) break;
  }
  return out.map(hexOf);
}

/* photos: [{ key, thumb, file or url }] */
function PhotoColour({ photos, onPick }) {
  const [own, setOwn] = useState([]); // opened from this device just for its colour
  const all = [...own, ...photos];
  const [at, setAt] = useState(all[0]?.key);
  const [state, setState] = useState("");
  const [main, setMain] = useState([]);
  const [spot, setSpot] = useState(null);
  const canvas = useRef(null);
  const now = all.find(p => p.key === at) || all[0];
  useEffect(() => () => own.forEach(p => URL.revokeObjectURL(p.thumb)), [own]);
  useEffect(() => {
    if (!now) return;
    let here = true;
    setState("wait"); setMain([]); setSpot(null);
    const made = now.file ? URL.createObjectURL(now.file) : null, img = new Image();
    if (!made) img.crossOrigin = "anonymous"; // so the page may read a stored photo's colours
    img.onload = () => {
      if (!here || !canvas.current) return;
      const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas.current;
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, c.width, c.height);
      try { setMain(mainColours(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)); setState("ready"); } catch { setState("bad"); }
    };
    img.onerror = () => here && setState("bad");
    img.src = made || now.url;
    return () => { here = false; if (made) URL.revokeObjectURL(made); };
  }, [now?.key]);
  const touch = e => {
    if (state !== "ready") return;
    const c = canvas.current, box = c.getBoundingClientRect(), fx = (e.clientX - box.left) / box.width, fy = (e.clientY - box.top) / box.height;
    if (fx < 0 || fy < 0 || fx >= 1 || fy >= 1) return;
    const r = 3, x = Math.max(0, Math.min(c.width - 1, Math.round(fx * c.width) - r)), y = Math.max(0, Math.min(c.height - 1, Math.round(fy * c.height) - r));
    const px = c.getContext("2d").getImageData(x, y, Math.min(r * 2 + 1, c.width - x), Math.min(r * 2 + 1, c.height - y)).data, sum = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += px[i + j];
    const hex = hexOf(sum.map(v => v / (px.length / 4)));
    setSpot({ x: fx * 100, y: fy * 100, hex });
    onPick(hex);
  };
  return (
    <div className="pick-photo">
      {now && <>
        <p className="muted small">{state === "bad" ? <span className="err">This photo couldn't be opened. Try another one.</span> : "Touch the cloth in the photo to take its colour."}</p>
        <div className="pick-canvas" hidden={state === "bad"}>
          <canvas ref={canvas} role="img" aria-label="Photo to take a colour from" onPointerDown={touch} onPointerMove={e => e.buttons === 1 && touch(e)} />
          {spot && <i style={{ left: spot.x + "%", top: spot.y + "%", background: spot.hex }} />}
        </div>
        {main.length > 0 && <div className="pick-main"><span className="small muted">Main colours:</span>{main.map(hex => <button type="button" key={hex} style={{ background: hex }} title={colourNameOf(hex)} aria-label={"Use " + colourNameOf(hex) + " from the photo"} onClick={() => { setSpot(null); onPick(hex); }} />)}</div>}
      </>}
      {all.length > 1 && <div className="pick-thumbs">{all.map((p, i) => <button type="button" key={p.key} className={p === now ? "is-on" : ""} aria-label={"Photo " + (i + 1)} aria-pressed={p === now} onClick={() => setAt(p.key)}>{p.thumb ? <img src={p.thumb} alt="" /> : i + 1}</button>)}</div>}
      <label className="btn btn--sm file-btn"><Icon name="photo" size={17} />{now ? "Use another photo" : "Open a photo"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => {
        const file = e.target.files[0];
        e.target.value = "";
        if (!file) return;
        const p = { key: "own" + Date.now(), file, thumb: URL.createObjectURL(file) };
        setOwn([p]); setAt(p.key);
      }} /></label>
      {!now && <p className="muted small">It's only used to take a colour. It isn't uploaded.</p>}
    </div>
  );
}

function ColourPicker({ name: firstName, hex: firstHex, photos = [], onPick, onClose }) {
  const [name, setName] = useState(firstName || "");
  const [hex, setHex] = useState(firstHex || "");
  const [typed, setTyped] = useState(!!firstName && !knownColour(firstName)); // a name of the shop's own is kept
  const [q, setQ] = useState("");
  const found = findColours(q);
  const take = ([n, h]) => { setName(n); setHex(h); setTyped(false); };
  const shade = h => { setHex(h); if (!typed || !name.trim()) { setName(colourNameOf(h)); setTyped(false); } };
  const ok = name.trim() && hex;
  const use = () => { if (ok) { onPick({ name: name.trim().slice(0, 40), hex }); onClose(); } };
  // outside the page's own dialogs and forms, so it always opens on top
  return ReactDOM.createPortal(
    <Dialog title="Choose a colour" onClose={onClose}>
      <div className="pick">
        <div className="pick-names">
          <div className="search"><Icon name="search" size={19} /><input className="input" type="search" placeholder="Search: navy, pista, maroon…" aria-label="Search colours" value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (q.trim() && found[0]) take(found[0]); } }} /></div>
          {found.length > 0 ? <div className="pick-list">{found.map(c => (
            <button type="button" key={c[0]} className={name === c[0] && hex === c[1] ? "is-on" : ""} aria-pressed={name === c[0] && hex === c[1]} onClick={() => take(c)} onDoubleClick={() => { onPick({ name: c[0], hex: c[1] }); onClose(); }}><i style={{ background: c[1] }} />{c[0]}</button>
          ))}</div> : <div className="pick-none"><p>No colour called "{q.trim()}" in the list.</p><button type="button" className="btn btn--sm" onClick={() => { setName(titleCase(q)); setTyped(true); }}>Use "{titleCase(q)}" as the name</button><p className="muted small">Then take its shade from a photo, or from the box below.</p></div>}
        </div>
        <div><h3>From a photo</h3><PhotoColour photos={photos} onPick={shade} /></div>
      </div>
      <div className="pick-foot">
        <label className="pick-now" title="Mix any shade"><input type="color" aria-label="Any shade" value={hex || "#ffffff"} onChange={e => shade(e.target.value)} /><span className="small">Any shade</span></label>
        <Field label="Name shoppers see"><input className="input" maxLength={40} value={name} onChange={e => { setName(e.target.value); setTyped(true); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); use(); } }} /></Field>
        <div className="btns"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn btn--main" disabled={!ok} onClick={use}>Use this colour</button></div>
      </div>
    </Dialog>, document.body);
}

/* The square that shows a colour and opens the picker. photos can be a function, so they're only gathered when needed. */
function ColourButton({ name, hex, photos, onPick, disabled, label, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={children ? "btn colour-open" : "colour-open colour-open--dot"} disabled={disabled} aria-label={label || "Choose a colour"} title="Search, choose, or take it from the photo" onClick={() => setOpen(true)}><i className={hex ? "" : "is-none"} style={hex ? { background: hex } : undefined} />{children}</button>
      {open && <ColourPicker name={name} hex={hex} photos={typeof photos === "function" ? photos() : photos} onPick={onPick} onClose={() => setOpen(false)} />}
    </>
  );
}
