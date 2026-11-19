import { Smartphone, Laptop, Tv, Headphones, Watch, Refrigerator, Package } from "lucide-react";
import { groupOf } from "../lib/format";

const TINT = {
  Phones: "#dbe5ff",
  Laptops: "#e1efe6",
  TVs: "#dcecef",
  Audio: "#ebe1f4",
  Appliances: "#f5e6d6",
  Other: "#e8eaee",
};

export function Glyph({ product, size = 56, className = "" }) {
  const group = groupOf(product.categoryCode);
  let Icon = Package;
  if (group === "Phones") Icon = Smartphone;
  else if (group === "Laptops") Icon = Laptop;
  else if (group === "TVs") Icon = Tv;
  else if (group === "Audio") Icon = Headphones;
  else if (group === "Appliances") Icon = Refrigerator;
  else if (product.categoryCode?.includes("clocks")) Icon = Watch;
  return (
    <div className={`flex items-center justify-center ${className}`} style={{ background: TINT[group] }} aria-hidden="true">
      <Icon size={size} strokeWidth={1.25} />
    </div>
  );
}

export function ShelfTag({ price, big = false }) {
  const whole = Math.floor(price).toLocaleString("en-US");
  const cents = (price % 1).toFixed(2).slice(2);
  return (
    <span className={`shelf-tag ${big ? "big" : ""}`}>
      <span className="cur">$</span>
      <span className="whole">{whole}</span>
      <span className="cents">{cents}</span>
    </span>
  );
}
