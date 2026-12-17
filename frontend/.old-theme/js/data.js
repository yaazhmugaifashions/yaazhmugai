/* ------------------------------------------------------------------
   Yaazhmugai — dummy catalogue
   Everything here is placeholder data. Swap with an API/DB later.
------------------------------------------------------------------- */

const LANDSCAPES = [
  {
    id: "kurinji", name: "Kurinji", tamil: "குறிஞ்சி", land: "The Mountains",
    mood: "Misty, rare, quietly blooming",
    blurb: "Named for the flower that blooms once in twelve years on the Nilgiri slopes. Dusk-blue cottons, violet borders and the hush of high places.",
    colors: ["#3f4a86", "#9aa5d8", "#ecebf7"],
  },
  {
    id: "mullai", name: "Mullai", tamil: "முல்லை", land: "The Forest",
    mood: "Patient, green, jasmine-scented",
    blurb: "The pastoral forest of waiting lovers. Leaf greens, jasmine whites and soft mulmul that moves like monsoon air through trees.",
    colors: ["#35553a", "#a9c39a", "#f3efdc"],
  },
  {
    id: "marutham", name: "Marutham", tamil: "மருதம்", land: "The Farmlands",
    mood: "Golden, abundant, festive",
    blurb: "Paddy-gold and turmeric yellow from the river plains. Our festive edit for Pongal, Deepavali and every wedding in between.",
    colors: ["#b9770f", "#f0cd73", "#fbf3df"],
  },
  {
    id: "neithal", name: "Neithal", tamil: "நெய்தல்", land: "The Seashore",
    mood: "Salt-washed, airy, longing",
    blurb: "Coastal teals, sea-glass and sun-bleached sand. Kota doria and breezy cottons for long, bright days.",
    colors: ["#1d6670", "#86c3c0", "#f1e8d6"],
  },
  {
    id: "paalai", name: "Paalai", tamil: "பாலை", land: "The Arid Lands",
    mood: "Fierce, warm, earthen",
    blurb: "Terracotta, rust and burnt sienna. Hand block-prints and hand-painted cottons for the woman who walks her own road.",
    colors: ["#9c3f24", "#e3a982", "#f7eadf"],
  },
];

const CATEGORIES = [
  { id: "maxi-dresses", name: "Maxi Dresses", tamil: "நீள் உடை", note: "Custom length · feeding-friendly" },
  { id: "salwar-sets", name: "Salwar Sets", tamil: "சல்வார்", note: "Kurta, pants & dupatta" },
  { id: "short-kurtis", name: "Short Kurtis", tamil: "குர்தி", note: "Pair with anything" },
  { id: "co-ords", name: "Co-ord Sets", tamil: "இணை", note: "Matched & easy" },
  { id: "sarees", name: "Sarees", tamil: "புடவை", note: "Handloom & silk" },
  { id: "dupattas", name: "Dupattas", tamil: "துப்பட்டா", note: "The finishing note" },
];

const SIL = {
  "maxi-dresses": "dress", "salwar-sets": "kurta", "short-kurtis": "top",
  "co-ords": "coord", "sarees": "saree", "dupattas": "dupatta",
};

const ALL_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "Free Size"];
const BODY_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];
const MAXI_LENGTHS = ['44"', '48"', '52"', '54"', '57"'];
const FEEDING_OPTIONS = [
  { id: "none", label: "No zip", note: "Clean front" },
  { id: "side", label: "Side zips", note: "Invisible, both sides" },
  { id: "centre", label: "Centre zip", note: "Hidden under placket" },
];

// name, tamil, category, landscape, fabric, price, mrp, pattern, [colorName, hex, accentHex], tags
const RAW = [
  ["Kurinji Dusk",      "குறிஞ்சி அந்தி", "sarees",       "kurinji",  "Kanchi soft silk",        6490, 7990, "zari",   ["Dusk Indigo", "#3f4a86", "#d9b35a"], ["new", "festive"]],
  ["Neela Malai",       "நீல மலை",       "salwar-sets",  "kurinji",  "Jaipur cotton",           2490, 2990, "buta",   ["Mountain Blue", "#56609e", "#eae4ff"], ["new", "bestseller"]],
  ["Pani Mist",         "பனி",           "co-ords",      "kurinji",  "Linen blend",             2190, 0,    "stripe", ["Fog Lilac", "#8d90c4", "#f4f2ff"], []],
  ["Vaanam",            "வானம்",          "maxi-dresses", "kurinji",  "Premium mulmul cotton",   1890, 2490, "dots",   ["Sky Violet", "#6b67a8", "#fff4d6"], ["bestseller"]],
  ["Ilaya Nila",        "இளைய நிலா",     "dupattas",     "kurinji",  "Silk organza",            1190, 0,    "zari",   ["Moon Grey", "#a6a9cf", "#d9b35a"], []],

  ["Mullai Malar",      "முல்லை மலர்",    "maxi-dresses", "mullai",   "Hand-block print cotton", 1990, 2690, "buta",   ["Leaf Green", "#35553a", "#f3efdc"], ["bestseller"]],
  ["Ilai",              "இலை",           "salwar-sets",  "mullai",   "Mulmul cotton",           2290, 0,    "leaf",   ["Sage", "#7d9a6f", "#f3efdc"], ["new"]],
  ["Thendral",          "தென்றல்",        "maxi-dresses", "mullai",   "Cotton voile",            1790, 2290, "stripe", ["Moss", "#55704a", "#e9e3c3"], []],
  ["Malli Poo",         "மல்லிப் பூ",      "short-kurtis", "mullai",   "Cotton dobby",            899,  1299, "dots",   ["Jasmine White", "#efe9d6", "#35553a"], ["bestseller"]],
  ["Kaadu",             "காடு",           "co-ords",      "mullai",   "Handloom khadi",          2390, 0,    "checks", ["Forest", "#2f4a33", "#c9b56a"], []],

  ["Marutham Pon",      "மருதம் பொன்",     "sarees",       "marutham", "Kanchipuram silk",        9990, 11990, "zari",  ["Turmeric Gold", "#c8870f", "#7a1f2b"], ["new", "festive"]],
  ["Nel Kathir",        "நெல் கதிர்",      "salwar-sets",  "marutham", "Chanderi silk",           3290, 3990, "zari",   ["Paddy Gold", "#d5a23c", "#5b1a25"], ["festive", "bestseller"]],
  ["Sevvanthi",         "செவ்வந்தி",       "maxi-dresses", "marutham", "Modal silk",              2690, 0,    "buta",   ["Marigold", "#e39b1f", "#7a1f2b"], ["festive", "new"]],
  ["Manjal",            "மஞ்சள்",         "short-kurtis", "marutham", "Cotton silk",             1190, 1490, "checks", ["Haldi", "#e2b33a", "#5b1a25"], ["festive"]],
  ["Kolam Pattu",       "கோலம் பட்டு",     "dupattas",     "marutham", "Banarasi silk",           1690, 2190, "kolam",  ["Kumkum", "#7a1f2b", "#e4b552"], ["festive"]],

  ["Neithal Alai",      "நெய்தல் அலை",     "maxi-dresses", "neithal",  "Kota doria",              2290, 0,    "wave",   ["Sea Teal", "#1d6670", "#f1e8d6"], ["new"]],
  ["Kadal Kaatru",      "கடல் காற்று",     "co-ords",      "neithal",  "Linen",                   2590, 3190, "stripe", ["Sea Glass", "#86c3c0", "#1d6670"], ["bestseller"]],
  ["Muthu",             "முத்து",          "short-kurtis", "neithal",  "Cotton poplin",           849,  0,    "dots",   ["Pearl Sand", "#e7dcc6", "#1d6670"], []],
  ["Karai",             "கரை",           "salwar-sets",  "neithal",  "Jaipur cotton",           2190, 2690, "wave",   ["Lagoon", "#2f8189", "#f1e8d6"], []],
  ["Siripi",            "சிப்பி",          "short-kurtis", "neithal",  "Linen blend",             999,  0,    "leaf",   ["Shell", "#d9c7a8", "#1d6670"], ["new"]],

  ["Paalai Sooriyan",   "பாலை சூரியன்",    "sarees",       "paalai",   "Ajrakh mul cotton",       3490, 3990, "kolam",  ["Terracotta", "#9c3f24", "#f0d2b4"], ["bestseller"]],
  ["Chemman",           "செம்மண்",         "maxi-dresses", "paalai",   "Hand-painted cotton",     2190, 0,    "buta",   ["Red Earth", "#a64b2c", "#f7eadf"], ["new"]],
  ["Vetkai",            "வேட்கை",         "co-ords",      "paalai",   "Block-print cotton",      2290, 2790, "checks", ["Rust", "#b55a32", "#f7eadf"], []],
  ["Kaanal",            "கானல்",          "salwar-sets",  "paalai",   "Kalamkari cotton",        2490, 0,    "stripe", ["Sienna", "#c27a4a", "#4a1d12"], ["bestseller"]],
];

const EXTRA_COLORS = [
  ["Ivory", "#efe6d2"], ["Kumkum", "#7a1f2b"], ["Ink", "#262338"], ["Rose Clay", "#c98a7c"],
];

function slugify(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""); }

const FEATURES = {
  "maxi-dresses": ["Side pockets", "Fully lined bodice", "Adjustable back knot"],
  "salwar-sets": ["Kurta with side pockets", "Elasticated pants with drawstring", "Matching dupatta with tassels"],
  "short-kurtis": ["Side slits", "Relaxed hip-length fit", "Coconut-shell buttons"],
  "co-ords": ["Top & pants", "Elasticated waist", "Deep pockets"],
  "sarees": ["6.2 m with 0.8 m running blouse", "Tassels hand-knotted", "Fall & pico on request"],
  "dupattas": ["2.4 m length", "Hand-rolled edges", "Tassel finish"],
};

const PRODUCTS = RAW.map((r, i) => {
  const [name, tamil, category, landscape, fabric, price, mrp, pattern, color, tags] = r;
  const land = LANDSCAPES.find(l => l.id === landscape);
  const free = category === "sarees" || category === "dupattas";
  const sizes = free ? ["Free Size"] : BODY_SIZES;
  const feeding = ["maxi-dresses", "salwar-sets", "short-kurtis"].includes(category);
  const lengths = category === "maxi-dresses" ? MAXI_LENGTHS : null;
  const alt = EXTRA_COLORS[i % EXTRA_COLORS.length];
  const alt2 = EXTRA_COLORS[(i + 2) % EXTRA_COLORS.length];
  return {
    id: "YM" + String(1001 + i),
    slug: slugify(name),
    name, tamil, category, landscape, fabric, price,
    mrp: mrp || null,
    pattern,
    silhouette: SIL[category],
    colors: [
      { name: color[0], hex: color[1], accent: color[2] },
      { name: alt[0], hex: alt[1], accent: color[1] },
      { name: alt2[0], hex: alt2[1], accent: color[2] },
    ],
    sizes, feeding, lengths,
    madeToOrder: !free && i % 3 === 0,
    soldOut: i === 13 ? ["XS"] : i === 7 ? ["2XL"] : [],
    tags,
    rating: Math.round((4.2 + ((i * 37) % 8) / 10) * 10) / 10,
    reviews: 18 + ((i * 53) % 210),
    weaver: ["Kanchipuram", "Chettinad", "Coimbatore", "Madurai", "Kumbakonam", "Erode"][i % 6],
    days: 3 + (i % 4),
    model: ["5'4\" wearing S", "5'6\" wearing M", "5'3\" wearing XL", "5'7\" wearing 2XL"][i % 4],
    features: FEATURES[category],
    description:
      `${name} belongs to our ${land.name} chapter — ${land.mood.toLowerCase()}. ` +
      `Cut from ${fabric.toLowerCase()} and finished by hand in our Coimbatore studio, it's made to be lived in: breathable through South Indian summers, graceful enough for the evening after.` +
      (feeding ? " Available with discreet feeding zips for new mothers." : ""),
    details: [
      `Fabric: ${fabric}`,
      free ? FEATURES[category][0] : "Fit: Relaxed, true to size",
      ...FEATURES[category].slice(free ? 1 : 0),
      "Colours may vary slightly due to natural dyes and screen settings",
    ],
    care: category === "sarees" && price > 6000 ? "Dry clean only. Store wrapped in muslin." : "Gentle hand wash in cold water. Dry in shade. Warm iron on reverse.",
    added: 100 - i * 3 - (tags.includes("new") ? 60 : 0),
  };
});

const COUPONS = {
  YAAZH10: { type: "pct", value: 10, label: "10% off your order" },
  FIRSTBUD: { type: "pct", value: 15, label: "15% off — welcome to Yaazhmugai" },
  POOVIZHA: { type: "flat", value: 400, min: 3500, label: "₹400 off on orders above ₹3,500" },
};

const FREE_SHIPPING_AT = 2999;
const SHIPPING_FEE = 99;

const TESTIMONIALS = [
  { name: "Aarthi R.", city: "Chennai", text: "The Vaanam maxi with side zips got me through my baby's first months. Nobody could tell it was feeding-friendly — it just looked beautiful.", product: "Vaanam" },
  { name: "Meenakshi S.", city: "Bengaluru", text: "I'm 5'1\" and nothing ever fits right. I picked the 48\" length and it falls exactly where it should. Finally.", product: "Mullai Malar" },
  { name: "Divya K.", city: "Coimbatore", text: "Ordered 4XL and it actually fits like it was designed for me, not sized up as an afterthought. The mulmul is unbelievably soft.", product: "Ilai" },
  { name: "Nivedha P.", city: "Madurai", text: "Wore the Nel Kathir set for Pongal and got compliments all day. The zari is subtle but rich.", product: "Nel Kathir" },
  { name: "Sana M.", city: "Hyderabad", text: "Sizing guide was spot on, delivery in three days, and the co-ord is my new uniform.", product: "Kadal Kaatru" },
];

const formatINR = n => "₹" + Math.round(n).toLocaleString("en-IN");
