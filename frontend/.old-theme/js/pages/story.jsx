/* ------------------------------------------------------------------
   Our Story — brand, weavers, fit, care & FAQ
------------------------------------------------------------------- */

const FAQS = [
  ["How long does delivery take?", "Ready pieces ship within 24–48 hours and arrive in 3–6 business days across India. Made-to-order and personalised pieces take 7–10 days to stitch. Express delivery (1–2 days after dispatch) is available at checkout."],
  ["Is shipping free?", "Yes — on every order above ₹2,999, prepaid or COD. Below that it's a flat ₹99."],
  ["Do you offer Cash on Delivery?", "Yes, across India, with a small ₹49 handling fee. UPI, cards and net banking are always free."],
  ["What is your return policy?", "Ready-to-wear pieces can be returned within 7 days of delivery — unworn, with tags — and we arrange free pickup. Personalised pieces can't be returned, but alterations are free for 7 days, and if anything arrives damaged or wrong we replace it, no questions asked."],
  ["How do feeding-friendly zips work?", "We add invisible YKK zips either at both sides of the bust or down the centre under a soft placket. They're free, and the garment looks exactly the same as the zip-free version."],
  ["What if I'm between sizes or lengths?", "Pick the larger size for kurtas and salwars and the smaller for co-ords. For maxis, measure from your shoulder to where you'd like the hem. Or tap 'Ask a stylist' on any product and we'll help on WhatsApp."],
];

function StoryPage({ route }) {
  useReveal();
  const [faq, setFaq] = useState(0);
  useEffect(() => {
    if (route.anchor) setTimeout(() => { const el = document.getElementById(route.anchor); el && el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 120);
  }, [route.anchor]);
  return (
    <main className="story">
      <section className="story-hero">
        <YaazhStrings count={11} />
        <div className="container story-hero-inner">
          <span className="eyebrow">Our story</span>
          <h1><span className="ta story-ta">யாழ் + முகை</span>A harp, and a bud.</h1>
          <p className="lead">The <b>yaazh</b> is the ancient Tamil harp, played in Sangam halls two thousand years ago. A <b>mugai</b> is a flower bud on the edge of opening. We put the two together because that's what we believe clothes should do: carry an old music, and let a woman bloom inside it.</p>
        </div>
      </section>

      <section className="section">
        <div className="container story-split">
          <div className="story-split-art" data-reveal><ProductArt product={getProduct("mullai-malar")} view="mood" /></div>
          <div data-reveal>
            <span className="eyebrow">Started in Coimbatore, 2023</span>
            <h2>We started because nothing fit.</h2>
            <p>Not our bodies, not our summers, not the months after our babies were born. Fashion felt built for a single shape and a single season. So we went back to the looms of Tamil Nadu, found pattern makers who understood real bodies, and began making clothes the slow way.</p>
            <p>Today every Yaazhmugai piece is cut in six sizes, offered in five lengths where it matters, and stitched to order when you need something specific. The fabrics come from 42 weaver families across Kanchipuram, Chettinad, Madurai and Erode — and their names travel with every parcel.</p>
            <div className="story-stats">
              <div><b>42</b><span>weaver families</span></div>
              <div><b>30%</b><span>above co-op rates</span></div>
              <div><b>0</b><span>plastic in packaging</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tint">
        <div className="container">
          <SectionHead eyebrow="Five chapters" title="The Ainthinai" tamil="ஐந்திணை" align="center" />
          <div className="story-lands">
            {LANDSCAPES.map((l, i) => (
              <Link key={l.id} to={`/shop?land=${l.id}`} className="story-land" data-reveal style={{ "--d": i * 70 + "ms" }}>
                <div className="story-land-art"><LandscapeArt id={l.id} /></div>
                <span className="ta">{l.tamil}</span>
                <b>{l.name}</b>
                <span className="muted small">{l.land} · {l.mood}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <Process />

      <section className="section" id="care">
        <div className="container">
          <SectionHead eyebrow="Make it last" title="Care guide" tamil="பராமரிப்பு" />
          <div className="care-grid">
            {[
              ["Cottons & mulmul", "Hand wash cold with mild detergent. The first two washes, wash separately — natural dyes may bleed a little. Dry in shade, inside out."],
              ["Linen & kota", "Machine wash gentle or hand wash. Linen softens with every wash. Iron while slightly damp for a crisp finish."],
              ["Silk & zari", "Dry clean only. Refold every few months along new lines. Store in the muslin bag it came in — never plastic."],
              ["Block prints", "Soak in salt water before the first wash to set the colour. Avoid direct sun while drying."],
            ].map(([t, d], i) => <div className="care-card" key={t} data-reveal style={{ "--d": i * 60 + "ms" }}><Icon name="leaf" size={22} /><h3>{t}</h3><p className="muted">{d}</p></div>)}
          </div>
        </div>
      </section>

      <section className="section section--tint" id="faq">
        <div className="container faq-grid">
          <div>
            <span className="eyebrow">Shipping, returns & more</span>
            <h2>Questions, answered.</h2>
            <p className="muted">Still curious? Write to us at hello@yaazhmugai.in (demo) — we reply Monday to Saturday, 10am to 7pm.</p>
          </div>
          <div className="accordion">
            {FAQS.map(([q, a], i) => (
              <div key={i} className={"acc" + (faq === i ? " is-open" : "")}>
                <button className="acc-head" aria-expanded={faq === i} onClick={() => setFaq(faq === i ? -1 : i)}>{q}<Icon name={faq === i ? "minus" : "plus"} size={16} /></button>
                <div className="acc-body"><div><p>{a}</p></div></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
