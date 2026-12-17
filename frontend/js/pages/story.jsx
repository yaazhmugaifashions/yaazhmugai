/* ------------------------------------------------------------------
   Our story, contact and the policies. The words are in js/policies.js.
------------------------------------------------------------------- */

/* Line drawings that draw themselves as they come into view */
const SCENES = {
  almirah: <>
    <path d="M70 40 H250 V330 H70 Z M58 330 H262 M84 330 V346 M236 330 V346 M62 40 H258 L246 24 H74 Z" />
    <path d="M70 40 L24 62 V346 L70 330 M34 196 V214" />
    <path d="M250 40 L296 62 V346 L250 330 M286 196 V214" />
    <path d="M70 118 H250 M70 200 H250 M70 276 H250" />
    <path d="M100 118 V104 Q100 98 106 98 H168 Q174 98 174 104 V118 M100 108 H174 M190 118 V82 H204 V118 M204 118 V88 H218 V118" />
    <path d="M94 276 V262 Q94 256 100 256 H150 Q156 256 156 262 V276 M168 276 L174 248 H206 L212 276" />
    <path className="lit" d="M106 200 V184 Q106 176 114 176 H206 Q214 176 214 184 V200 M106 188 H214 M114 176 V170 Q114 162 122 162 H198 Q206 162 206 170 V176" />
    <path className="lit" d="M122 194 H198 M130 169 H190" />
  </>,
  tuesday: <>
    <path d="M18 332 H302" />
    <path d="M48 332 L38 262 H118 L108 332 M34 262 V248 H122 V262 Z" />
    <path d="M78 248 V150 M78 220 Q48 214 40 182 Q72 184 78 220 M78 196 Q108 188 114 156 Q84 160 78 196 M78 166 Q56 152 58 126 Q80 136 78 166" />
    <path className="lit" d="M78 150 Q60 132 78 108 Q96 132 78 150 M78 150 Q68 130 78 108 M78 150 Q88 130 78 108" />
    <path d="M168 332 L158 222 H278 L268 332 Z M188 222 Q188 168 218 168 Q248 168 248 222" />
    <path className="lit" d="M172 222 Q168 196 190 194 Q210 196 208 222 M206 222 Q206 188 228 188 Q248 190 246 222 M190 194 L186 186 M190 194 L197 187 M228 188 L224 180 M228 188 L235 181" />
    <path d="M246 208 Q254 198 266 204 Q274 210 270 222" />
    <path d="M232 84 m-26 0 a26 26 0 1 0 52 0 a26 26 0 1 0 -52 0 M232 42 V32 M232 136 V126 M190 84 H180 M284 84 H274 M202 54 L195 47 M269 121 L262 114 M262 54 L269 47 M195 121 L202 114" />
  </>,
  rail: <>
    <path d="M40 338 V92 M280 338 V92 M28 108 H292 M24 338 H56 M264 338 H296" />
    <path d="M96 108 V100 Q96 92 102 92 M96 108 V124 M72 142 L96 124 L120 142" />
    <path d="M78 138 Q96 156 114 138 L134 152 L126 182 L116 178 L126 276 Q96 286 66 276 L76 178 L66 182 L58 152 Z" />
    <path d="M166 108 V100 Q166 92 172 92 M166 108 V124 M140 140 H192 L166 124 Z" />
    <path className="lit" d="M146 140 H186 L192 300 H140 Z M142 284 H191 M143 272 H190 M158 140 L156 272 M174 140 L176 272" />
    <path d="M234 108 V100 Q234 92 240 92 M234 108 V124 M212 142 L234 124 L256 142" />
    <path d="M216 138 Q234 160 252 138 L268 150 L262 172 L252 168 V222 H216 V168 L206 172 L200 150 Z M220 222 L214 304 H230 L234 240 L238 304 H254 L248 222" />
    <path d="M112 24 H208 V66 H112 Z M134 24 L160 8 L186 24 M128 40 H192 M140 52 H180" />
  </>,
};
function Scene({ name }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver) return setSeen(true);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: .35 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  // pathLength 1 on every line lets one CSS rule draw them all
  const lines = React.Children.map(SCENES[name].props.children, (el, i) => React.cloneElement(el, { pathLength: 1, style: { "--i": i } }));
  return <svg ref={ref} className={"scene" + (seen ? " is-in" : "")} viewBox="0 0 320 360" aria-hidden="true">{lines}</svg>;
}

function StoryPage() {
  const facts = [
    ["Know before you buy", "Every piece is listed with its fabric, sizes and care."],
    ["XS to 2XL", "Maxis come in five lengths, so the hem falls where you want it."],
    SETTINGS.returnDays > 0 ? ["Not right?", `You have ${SETTINGS.returnDays} days after delivery to send it back, with free pickup.`] : ["Across India", "We deliver to your door, wherever you are in the country."],
  ];
  return (
    <main className="story">
      <header className="story-open pad">
        <h1>{STORY.title}</h1>
        <p>{STORY.intro}</p>
      </header>
      {STORY.chapters.map(c => (
        <section className="chapter pad" key={c.title}>
          <div className="chapter-pic"><Scene name={c.art} /></div>
          <div className="chapter-text"><h2>{c.title}</h2>{c.text.map((t, i) => <p key={i}>{t}</p>)}</div>
        </section>
      ))}
      <section className="story-end">
        <h2>So, what are you saving yours for?</h2>
        <p>{STORY.end}</p>
        <Link to="/shop" className="btn btn--light btn--lg">Find something for today</Link>
      </section>
      <section className="section pad facts" aria-label="Shopping with us">{facts.map(([t, d]) => <div key={t}><h3>{t}</h3><p>{d}</p></div>)}</section>
    </main>
  );
}

/* A link to a page that is also a real address, so copying or opening it in a new tab works */
function PageLink({ slug, children, className }) {
  return <a href={"/" + slug} className={className} onClick={e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate("/" + slug); }}>{children}</a>;
}

const words = text => text.split(/(\[[^\]]+\]\([^)]+\))/).map((bit, i) => {
  const m = bit.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
  if (!m) return bit;
  return m[2].startsWith("/") ? <PageLink key={i} slug={m[2].slice(1)}>{m[1]}</PageLink> : <a key={i} href={m[2]} {...(m[2].startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>{m[1]}</a>;
});
function Part({ p }) {
  if (typeof p === "string") return <p>{words(p)}</p>;
  if (p.list) return <ul>{p.list.map((x, i) => <li key={i}>{words(x)}</li>)}</ul>;
  return <dl>{p.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{words(v)}</dd></div>)}</dl>;
}

function PolicyPage({ slug }) {
  const all = storePages(SETTINGS).filter(p => p.slug !== "about");
  const page = all.find(p => p.slug === slug);
  const nav = useRef(null);
  useEffect(() => { // on a phone the list scrolls sideways: bring this page's name into view
    const el = nav.current.querySelector(".is-on");
    nav.current.scrollLeft = el.offsetLeft - nav.current.offsetLeft - 16;
  }, []);
  return (
    <main className="doc pad">
      <nav ref={nav} className="doc-nav" aria-label="Policies">{all.map(p => <PageLink key={p.slug} slug={p.slug} className={p.slug === slug ? "is-on" : ""}>{p.menu}</PageLink>)}</nav>
      <article className="doc-body">
        <h1>{page.title}</h1>
        <p className="doc-intro">{page.intro}</p>
        {slug === "contact" ? <ContactWays /> : <p className="doc-date">Last updated {POLICIES_UPDATED}</p>}
        {page.sections.map(s => <section key={s.title}><h2>{s.title}</h2>{s.body.map((p, i) => <Part key={i} p={p} />)}</section>)}
      </article>
    </main>
  );
}

function ContactWays() {
  const ways = [
    { icon: "mail", title: "Email us", text: SETTINGS.supportEmail, href: "mailto:" + SETTINGS.supportEmail },
    SETTINGS.whatsapp && { icon: "chat", title: "WhatsApp us", text: "Opens a chat", href: "https://wa.me/" + SETTINGS.whatsapp },
    SETTINGS.phone && { icon: "call", title: "Call us", text: SETTINGS.phone, href: "tel:" + SETTINGS.phone.replace(/[^\d+]/g, "") },
    { icon: "box", title: "Track an order", text: "With your order number", href: "#/track" },
    { icon: "ruler", title: "Sizing and care", text: "Measurements and washing", href: "#/help" },
  ].filter(Boolean);
  return <div className="ways">{ways.map(w => <a key={w.title} href={w.href} {...(w.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}><Icon name={w.icon} size={24} stroke={1.4} /><b>{w.title}</b><span>{w.text}</span></a>)}</div>;
}
