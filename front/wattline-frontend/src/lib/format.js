export const num = (n) => (n == null ? "–" : Number(n).toLocaleString("en-US"));

export const money = (n) =>
  Number(n ?? 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export function splitPrice(value) {
  const [whole, cents] = Number(value).toFixed(2).split(".");
  return { whole: Number(whole).toLocaleString("en-US"), cents };
}

export const percent = (x) => `${Math.round(x * 100)}%`;

export const GROUPS = ["Phones", "Laptops", "Computers", "Audio", "TVs", "Appliances", "Other"];

export function groupOf(code = "") {
  if (!code) return "Other";
  if (code.includes("smartphone")) return "Phones";
  if (code.includes("notebook")) return "Laptops";
  if (code.includes("headphone") || code.includes("audio")) return "Audio";
  if (code.includes("video.tv")) return "TVs";
  if (code.startsWith("computers")) return "Computers";
  if (code.startsWith("appliances")) return "Appliances";
  return "Other";
}

// Stable pseudo-random numbers from the product id, so ratings and deals do not
// change between page loads (display only, they are not stored anywhere).
const seed = (id, k) => {
  const x = Math.sin(Number(id) * 9301 + k * 49297) * 233280;
  return x - Math.floor(x);
};
export const ratingOf = (p) => Math.round((3.6 + seed(p.productId, 1) * 1.4) * 10) / 10;
export const reviewsOf = (p) => 12 + Math.floor(seed(p.productId, 2) * 1800);
export const listPriceOf = (p) => (seed(p.productId, 3) > 0.6 ? Math.round(Number(p.price) * 1.18) : null);

export const clock = (ts) =>
  new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
