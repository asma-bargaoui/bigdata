export const num = (n) => (n == null ? "–" : Number(n).toLocaleString("en-US"));

export function splitPrice(value) {
  const [whole, cents] = Number(value).toFixed(2).split(".");
  return { whole: Number(whole).toLocaleString("en-US"), cents };
}

export const percent = (x) => `${Math.round(x * 100)}%`;

export const GROUPS = ["Phones", "Laptops", "TVs", "Audio", "Appliances", "Other"];

export function groupOf(code = "") {
  if (!code) return "Other";
  if (code.includes("smartphone")) return "Phones";
  if (code.includes("notebook")) return "Laptops";
  if (code.includes("video.tv")) return "TVs";
  if (code.includes("audio")) return "Audio";
  if (code.startsWith("appliances")) return "Appliances";
  return "Other";
}

export const clock = (ts) =>
  new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
