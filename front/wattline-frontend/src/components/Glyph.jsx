import { Smartphone, Laptop, Tv, Headphones, Watch, Refrigerator, Package, Keyboard, Star } from "lucide-react";
import { groupOf } from "../lib/format";

const TINT = {
  Phones: ["#e3ebff", "#c9d7ff"],
  Laptops: ["#e4f2e9", "#c8e6d3"],
  Computers: ["#e6f0f5", "#c9dfea"],
  TVs: ["#dcecef", "#bfdde2"],
  Audio: ["#efe4f6", "#dcc8ec"],
  Appliances: ["#f8eadb", "#efd3b5"],
  Other: ["#eceef1", "#d8dce3"],
};

export function Glyph({ product, size = 56, className = "" }) {
  const group = groupOf(product.categoryCode);
  let Icon = Package;
  if (group === "Phones") Icon = Smartphone;
  else if (group === "Laptops") Icon = Laptop;
  else if (group === "Computers") Icon = Keyboard;
  else if (group === "TVs") Icon = Tv;
  else if (group === "Audio") Icon = Headphones;
  else if (group === "Appliances") Icon = Refrigerator;
  else if (product.categoryCode?.includes("clocks")) Icon = Watch;
  const [a, b] = TINT[group];
  return (
    <div
      className={`flex items-center justify-center ${className}`}
      style={{ background: `radial-gradient(circle at 35% 30%, #fff 0%, ${a} 45%, ${b} 100%)` }}
      aria-hidden="true"
    >
      <Icon size={size} strokeWidth={1.15} className="text-ink/80 drop-shadow-sm" />
    </div>
  );
}

export function ShelfTag({ price, big = false }) {
  const value = Number(price);
  const whole = Math.floor(value).toLocaleString("en-US");
  const cents = (value % 1).toFixed(2).slice(2);
  return (
    <span className={`shelf-tag ${big ? "big" : ""}`}>
      <span className="cur">$</span>
      <span className="whole">{whole}</span>
      <span className="cents">{cents}</span>
    </span>
  );
}

export function Stars({ rating, reviews, small = false }) {
  return (
    <span className={`inline-flex items-center gap-1 ${small ? "text-xs" : "text-sm"} text-ink-soft`}>
      <span className="inline-flex" aria-label={`Rated ${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            size={small ? 12 : 15}
            strokeWidth={1.5}
            className={i <= Math.round(rating) ? "fill-amber-400 text-amber-500" : "text-line"}
          />
        ))}
      </span>
      <span>{rating.toFixed(1)}</span>
      {reviews != null && <span>({reviews.toLocaleString("en-US")})</span>}
    </span>
  );
}
