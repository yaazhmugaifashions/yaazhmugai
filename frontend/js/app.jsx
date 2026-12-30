/* ------------------------------------------------------------------
   App shell + routes
------------------------------------------------------------------- */

function NotFound() {
  return (
    <main className="container page-pad">
      <EmptyState icon="search" title="We can't find that page" text="The link may be old, or the piece may have sold out." cta={<Link to="/" className="btn btn--ink">Go home</Link>} />
    </main>
  );
}

function Routes({ route }) {
  const [first] = route.parts;
  switch (first) {
    case undefined: return <HomePage />;
    case "shop": return <ShopPage route={route} />;
    case "product": return <ProductPage route={route} />;
    case "cart": return <CartPage />;
    case "checkout": return <CheckoutPage />;
    case "order": return <OrderPage key={route.parts[1]} route={route} />;
    case "track": return <TrackPage />;
    case "reset": return <ResetPage route={route} />;
    case "wishlist": return <WishlistPage />;
    case "profile": return <ProfilePage route={route} />;
    case "about": return <StoryPage />;
    case "help": return <HelpPage route={route} />;
    case "contact": case "privacy-policy": case "terms": case "shipping-policy": case "refund-policy": return <PolicyPage key={first} slug={first} />;
    default: return <NotFound />;
  }
}

/* The page's title and the rest of its <head>: the same tags the server sends (see js/seo.js), kept
   right as the shopper moves on. The server marks its own with data-page. */
const SITE = (() => { const own = document.querySelector('link[rel="canonical"]'); return own ? new URL(own.href).origin : window.location.origin; })();
function describe(tags) {
  document.head.querySelectorAll("[data-page]").forEach(el => el.remove());
  for (const [name, attributes, text] of tags) {
    const el = document.createElement(name);
    for (const [k, v] of Object.entries({ "data-page": "", ...attributes })) el.setAttribute(k, v);
    if (text) el.textContent = text;
    document.head.append(el);
  }
}

function App() {
  const route = useRoute();
  const { closeUi } = useStore();
  const page = route.parts[0] || "home";

  useEffect(() => {
    if (!route.anchor) window.scrollTo({ top: 0, behavior: "instant" });
    closeUi("cartOpen"); closeUi("searchOpen"); closeUi("quick");
  }, [route.path]);

  useEffect(() => {
    const titles = { cart: "Your bag", checkout: "Checkout", wishlist: "Wishlist", profile: "My account", order: "Your order", track: "Track an order", reset: "New password" };
    const open = pageFor({ settings: SETTINGS, products: PRODUCTS, categories: CATEGORIES, occasions: EDITS }, storePages(SETTINGS), route, SITE);
    describe(open ? headTags(open, SITE) : [["title", {}, (titles[page] || "YaazhMugai") + " — YaazhMugai"]]);
  }, [route.path, shopLink(route.query)]);

  const minimal = page === "checkout";
  return (
    <div className={"app page-" + page}>
      {!minimal && <Header route={route} />}
      <div className="route" key={route.path}><Routes route={route} /></div>
      {!minimal && <Footer />}
      <CartDrawer />
      <SearchOverlay />
      <QuickView />
      <Toasts />
    </div>
  );
}

/* The curtain with our name in Tamil (index.html). It lifts once the name is drawn and the shop
   is ready behind it. After the first visit in a tab, the name is drawn twice as fast. */
const loader = document.getElementById("loader");
const drawing = loader && loader.getAnimations ? loader.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === 1) : [];
try { if (sessionStorage.getItem("yaazh.seen")) drawing.forEach(a => { a.playbackRate = 2; }); sessionStorage.setItem("yaazh.seen", "1"); } catch (e) { /* storage unavailable */ }
function lift() {
  if (!loader || loader.classList.contains("is-up")) return;
  Promise.race([Promise.allSettled(drawing.map(a => a.finished)), new Promise(ok => setTimeout(ok, 4000))]).then(() => {
    loader.classList.add("is-up");
    setTimeout(() => loader.remove(), 900);
  });
}

tidyAddress();

/* Fetch the catalogue and the signed-in account, then draw the shop */
const root = ReactDOM.createRoot(document.getElementById("root"));
async function start() {
  try {
    const [, account] = await Promise.all([loadCatalogue(), api("GET", "/me")]);
    root.render(<StoreProvider account={account}><App /></StoreProvider>);
    lift();
  } catch (e) {
    root.render(<div className="boot"><div className="boot-fail"><span className="boot-mark">YaazhMugai</span><p>{e.message}</p><button className="btn btn--ink" onClick={start}>Try again</button></div></div>);
    lift();
  }
}
start();
