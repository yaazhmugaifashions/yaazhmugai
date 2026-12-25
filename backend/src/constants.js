/* Fixed lists shared by the API, the storefront and the admin panel */

export const HUES = [
  { id: "yellow", name: "Yellow", hex: "#f2b52c" },
  { id: "orange", name: "Orange", hex: "#d4703c" },
  { id: "red", name: "Red", hex: "#b8323a" },
  { id: "violet", name: "Violet", hex: "#8b80d8" },
  { id: "blue", name: "Blue", hex: "#3f55b5" },
  { id: "teal", name: "Teal", hex: "#1c8791" },
  { id: "green", name: "Green", hex: "#3f7a4c" },
  { id: "neutral", name: "Neutral", hex: "#eadfc9" },
];

export const SIZES = ["XS", "S", "M", "L", "XL", "2XL", "Free Size"];
export const LENGTHS = ['44"', '48"', '52"', '54"', '57"'];
export const FEEDING_OPTIONS = [
  { id: "none", label: "No zip", note: "Clean front" },
  { id: "side", label: "Side zips", note: "Invisible, both sides" },
  { id: "centre", label: "Centre zip", note: "Hidden under placket" },
];

/* Used only for the drawing shown while a product has no photo */
export const PATTERNS = ["plain", "zari", "buta", "stripe", "dots", "checks", "leaf", "wave", "trellis"];
export const DRAWINGS = ["dress", "kurta", "top", "coord", "saree", "dupatta"];

export const TAGS = ["new", "bestseller", "combo"]; // combo: counts towards the combo offer

export const STATES = [
  "Tamil Nadu", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
  "Ladakh", "Lakshadweep", "Puducherry",
];

export const DEFAULT_SETTINGS = {
  freeShippingAt: 2999,
  shippingFee: 99,
  expressFee: 199,
  codFee: 49,
  codEnabled: true,
  lowStockAt: 3,
  // the combo offer on any 3 pieces tagged "combo". kind: "price" (3 for that much), "pct" or "flat" (off every 3)
  comboOn: false,
  comboKind: "price",
  comboValue: 0,
  returnDays: 7,
  autoRefund: true, // send refunds for cancelled orders through Razorpay without waiting for an admin
  announcement: "Free shipping above ₹2,999. Take 15% off your first order with FIRSTBUD.",
  supportEmail: "hello@yaazhmugai.in",
  whatsapp: "",
  // shown in the footer, on the contact page and in the policies
  businessName: "",
  phone: "",
  address: "Dharapuram, Tamil Nadu, India",
  supportHours: "Monday to Saturday, 10am to 7pm",
  gstin: "",
  grievanceOfficer: "",
  instagram: "",
  heroTitle: "Dress for the day you're having",
  heroText: "Maxis, salwar sets, kurtis and co-ords in sizes XS to 2XL, delivered across India.",
  featureTitle: "The festive collection",
  featureText: "Festive maxis, chanderi sets and silk kurtis for weddings, poojas and family dinners. Use FESTIVE400 for ₹400 off orders above ₹3,500.",
  featureOccasion: "festive",
};
