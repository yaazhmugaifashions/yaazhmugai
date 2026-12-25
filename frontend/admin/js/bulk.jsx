/* ------------------------------------------------------------------
   Changing many products at once, from the product list
------------------------------------------------------------------- */

const BULK_ACTIONS = [
  ["Status", [["status:active", "Put on sale"], ["status:draft", "Make drafts"], ["status:archived", "Archive"]]],
  ["Catalogue", [["category", "Move to a category…"], ["occasion", "Set the occasion…"], ["hue", "Set the colour family…"]]],
  ["Labels", [["tag:new", "Mark as new arrivals"], ["untag:new", "Take off new arrival"], ["tag:bestseller", "Mark as bestsellers"], ["untag:bestseller", "Take off bestseller"], ["tag:combo", "Put in the combo offer"], ["untag:combo", "Take out of the combo offer"]]],
  ["Other", [["price", "Change the price…"], ["delete", "Delete…"]]],
];
const nextPrice = (price, how, by) => Math.max(1, Math.round(how === "set" ? by : price * (1 + (how === "up" ? by : -by) / 100)));

function BulkBar({ picked, list, onClear, onDone }) {
  const { opt } = useAdmin();
  const [busy, run] = useAction();
  const [ask, setAsk] = useState(null); // the action that needs a choice first
  const [value, setValue] = useState("");
  const [how, setHow] = useState("up");
  const [by, setBy] = useState("");
  const chosen = list.filter(p => picked.includes(p.id));
  const n = picked.length, them = `${n} product${n > 1 ? "s" : ""}`;
  const send = (body, done) => run(async () => { const r = await api("POST", "/products/bulk", { ids: picked, ...body }); setAsk(null); onDone(body.action === "delete"); return r; }, done);

  const pick = a => {
    if (!a) return;
    const [action, v] = a.split(":");
    if (v) return send({ action, value: v }, `${them} changed`);
    setValue(action === "category" ? (opt.categories[0] || {}).id || "" : action === "hue" ? "neutral" : "");
    setBy(""); setHow("up");
    setAsk(action);
  };
  const amount = Number(by);
  const priceOk = by !== "" && amount > 0 && (how === "set" ? Number.isInteger(amount) : how === "up" || amount < 100);
  const losing = ask === "price" && priceOk ? chosen.filter(p => p.mrp && p.mrp <= nextPrice(p.price, how, amount)).length : 0;
  const selectBox = (items, none) => <select className="input" value={value} onChange={e => setValue(e.target.value)}>{none && <option value="">{none}</option>}{items.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>;

  return (
    <>
      <div className="savebar">
        <span>{them} chosen</span>
        <button type="button" className="btn" onClick={onClear}>Clear</button>
        <select className="input" style={{ width: "auto" }} aria-label="Change the chosen products" value="" disabled={busy} onChange={e => pick(e.target.value)}>
          <option value="">{busy ? "Working…" : "Change them…"}</option>
          {BULK_ACTIONS.map(([label, items]) => <optgroup key={label} label={label}>{items.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</optgroup>)}
        </select>
      </div>
      {ask && ask !== "delete" && (
        <Dialog title={{ category: "Move to a category", occasion: "Set the occasion", hue: "Set the colour family", price: "Change the price" }[ask] + ` of ${them}`} onClose={() => setAsk(null)}>
          <form className="stack" onSubmit={e => { e.preventDefault(); if (ask === "price") { if (priceOk) send({ action: "price", how, by: amount }, `Prices changed for ${them}`); } else send({ action: ask, value: value || null }, `${them} changed`); }}>
            {ask === "category" && <Field label="Category">{selectBox(opt.categories)}</Field>}
            {ask === "occasion" && <Field label="Occasion">{selectBox(opt.occasions, "None")}</Field>}
            {ask === "hue" && <Field label="Colour family">{selectBox(opt.hues)}</Field>}
            {ask === "price" && <>
              <div className="form">
                <Field label="How"><select className="input" value={how} onChange={e => setHow(e.target.value)}><option value="up">Raise by a percentage</option><option value="down">Lower by a percentage</option><option value="set">Set every price to</option></select></Field>
                <Field label={how === "set" ? "Price in rupees" : "Percentage"}><input className="input" type="number" min="1" step={how === "set" ? 1 : "any"} value={by} onChange={e => setBy(e.target.value)} /></Field>
              </div>
              {priceOk && <ul className="rows small">{chosen.slice(0, 4).map(p => <li key={p.id}><span>{p.name}</span><span className="num">{inr(p.price)} → <b>{inr(nextPrice(p.price, how, amount))}</b></span></li>)}{chosen.length > 4 && <li className="muted">and {chosen.length - 4} more</li>}</ul>}
              <p className="muted small">Prices are rounded to whole rupees.{losing > 0 && <> <b className="err">{losing} product{losing > 1 ? "s" : ""} will lose the crossed-out MRP,</b> because it would no longer be above the price.</>}</p>
            </>}
            <div className="btns"><button type="button" className="btn" onClick={() => setAsk(null)}>Cancel</button><button className="btn btn--main" disabled={busy || (ask === "price" && !priceOk)}>{busy ? "Saving…" : "Change " + them}</button></div>
          </form>
        </Dialog>
      )}
      {ask === "delete" && (
        <Dialog title={`Delete ${them}?`} onClose={() => setAsk(null)}>
          <p>This permanently deletes {n > 1 ? "their" : "its"} photos, stock counts and reviews, and can't be undone. Past orders keep their details. To take them off the store for now, choose Archive instead.</p>
          <ul className="rows small" style={{ maxHeight: 200, overflowY: "auto" }}>{chosen.map(p => <li key={p.id}><span>{p.name}</span><span className="muted">{p.id}</span></li>)}</ul>
          <div className="btns"><button type="button" className="btn" onClick={() => setAsk(null)}>Keep them</button><button type="button" className="btn btn--main" disabled={busy} onClick={() => send({ action: "delete" }, `${them} deleted`)}>{busy ? "Deleting…" : "Delete " + them}</button></div>
        </Dialog>
      )}
    </>
  );
}
