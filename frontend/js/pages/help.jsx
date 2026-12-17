/* ------------------------------------------------------------------
   Help: sizing, care and common questions
------------------------------------------------------------------- */

const faqs = () => [
  ["How long does delivery take?", `Orders arrive in ${DELIVERY.standard} across India. Express delivery (${DELIVERY.express}) is available at checkout.`],
  ["Is shipping free?", `Yes, on every order above ${formatINR(SETTINGS.freeShippingAt)}. Below that it's a flat ${formatINR(SETTINGS.shippingFee)}.`],
  ["Do you offer cash on delivery?", SETTINGS.codEnabled ? `Yes, across India${SETTINGS.codFee ? `, with a small ${formatINR(SETTINGS.codFee)} handling fee` : ""}. UPI, cards and net banking have no extra fee.` : "Not at the moment. You can pay by UPI, card or net banking."],
  ["What is your return policy?", !SETTINGS.returnDays ? "We don't accept returns for a change of mind. If something arrives damaged or wrong, we'll replace it or refund you." : `Return any piece within ${SETTINGS.returnDays} days of delivery, unworn and with its tags, and we'll arrange a free pickup. Open the order in your account, or from the link in your email, and choose "Return pieces". You can return one piece and keep the rest. If something arrives damaged or wrong, we'll replace it or refund you.`],
  ["Why did only part of my order arrive?", "Pieces from one order sometimes leave in separate parcels. Your order page shows what is in each one, where it is and what is still to come. You never pay extra delivery for this."],
  ["Can I cancel an order, or only part of it?", "Yes, until we pack it. Open the order and choose to cancel all of it or only some pieces. If you paid online, we refund you the way you paid."],
  ["What are the feeding-friendly options?", "Many maxis, salwar sets and kurtis also come with concealed zips, either at both sides or down the centre. The price is the same. Choose the one you want on the product page."],
  ["What if I'm between sizes or lengths?", "Pick the larger size for kurtas and salwar sets and the smaller for co-ords. For maxis, measure from your shoulder to where you'd like the hem to fall. If you're still unsure, write to us."],
];

const CARE = [
  ["Cotton and mulmul", "Hand wash cold with a mild detergent. Wash separately the first two times, as deep colours may bleed a little. Dry in shade, inside out."],
  ["Linen and kota", "Machine wash on gentle, or by hand. Linen softens with every wash. Iron while slightly damp for a crisp finish."],
  ["Silk and zari", "Dry clean only. Refold every few months along new lines. Store in a cotton bag, never in plastic."],
  ["Prints", "Soak in salt water before the first wash to help set the colour. Avoid direct sun while drying."],
];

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
          <p>Body measurements in inches. Measure over light clothing, with the tape snug but not tight.</p>
          <p>Maxi lengths run from the shoulder to the hem. As a guide, 48" suits someone around 5'0", 52" around 5'4" and 57" around 5'10".</p>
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
          {faqs().map(([q, a], i) => (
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
