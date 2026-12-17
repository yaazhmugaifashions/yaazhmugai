/* ------------------------------------------------------------------
   App shell + routes
------------------------------------------------------------------- */

function NotFound() {
  return (
    <main className="container page-pad">
      <EmptyState icon="search" title="This path leads nowhere" text="Like a kolam with a missing dot. Let's take you somewhere lovely." cta={<Link to="/" className="btn btn--ink">Go home</Link>} />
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
    case "order": return <OrderSuccessPage route={route} />;
    case "wishlist": return <WishlistPage />;
    case "profile": return <ProfilePage route={route} />;
    case "story": return <StoryPage route={route} />;
    default: return <NotFound />;
  }
}

function App() {
  const route = useRoute();
  const { closeUi } = useStore();
  const page = route.parts[0] || "home";

  useEffect(() => {
    if (!route.anchor) window.scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
    closeUi("cartOpen"); closeUi("searchOpen"); closeUi("quick");
  }, [route.path]);

  useEffect(() => {
    const titles = { home: "Handwoven, made for you", shop: "Shop", product: "Product", cart: "Your bag", checkout: "Checkout", wishlist: "Wishlist", profile: "My account", story: "Our story", order: "Order confirmed" };
    const p = page === "product" && getProduct(route.parts[1]);
    document.title = (p ? p.name : titles[page] || "Yaazhmugai") + " — Yaazhmugai";
  }, [route.path]);

  const minimal = page === "checkout";
  return (
    <div className={"app page-" + page}>
      <SvgDefs />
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

ReactDOM.createRoot(document.getElementById("root")).render(
  <StoreProvider><App /></StoreProvider>
);
