/* ------------------------------------------------------------------
   Help: sizing, care and common questions. The words are in js/policies.js.
------------------------------------------------------------------- */

function HelpPage({ route }) {
  const [faq, setFaq] = useState(0);
  useEffect(() => {
    if (route.anchor) setTimeout(() => { const el = document.getElementById(route.anchor); el && el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 120);
  }, [route.anchor]);
  return (
    <main className="help">
      <header className="help-open pad">
        <h1>Help and sizing</h1>
        <div className="help-jump">{[["fit", "Size and fit", "ruler"], ["care", "Care guide", "leaf"], ["faq", "Common questions", "chat"]].map(([id, t, icon]) => <Link key={id} to={`/help#${id}`}><Icon name={icon} size={20} />{t}</Link>)}<PageLink slug="contact"><Icon name="mail" size={20} />Contact us</PageLink></div>
      </header>

      <section className="pad help-first size-sec" id="fit">
        <div>
          <h2>Size and fit</h2>
          {FIT.map(t => <p key={t}>{t}</p>)}
        </div>
        <table className="table">
          <thead><tr><th>Size</th><th>Bust</th><th>Waist</th><th>Hip</th></tr></thead>
          <tbody>{SIZE_CHART.map(r => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
      </section>

      <section className="section pad" id="care">
        <SectionHead title="Care guide" />
        <div className="care">{CARE.map(([t, d]) => <div key={t}><h3>{t}</h3><p>{d}</p></div>)}</div>
      </section>

      <section className="section pad faq" id="faq">
        <div>
          <h2>Common questions</h2>
          <p className="muted">Need more help? Write to <a className="link-btn" href={"mailto:" + SETTINGS.supportEmail}>{SETTINGS.supportEmail}</a>. {SETTINGS.supportHours && `We reply ${SETTINGS.supportHours}.`}</p>
        </div>
        <div className="accordion">
          {faqs(SETTINGS).map(([q, a], i) => (
            <div key={i} className={"acc" + (faq === i ? " is-open" : "")}>
              <button className="acc-head" aria-expanded={faq === i} onClick={() => setFaq(faq === i ? -1 : i)}>{q}<Icon name={faq === i ? "minus" : "plus"} size={18} /></button>
              <div className="acc-body"><div><p>{a}</p></div></div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
