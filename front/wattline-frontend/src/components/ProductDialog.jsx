import { useEffect } from "react";
import { X, Check } from "lucide-react";
import { useApp } from "../state/AppState";
import { Glyph, ShelfTag } from "./Glyph";
import { groupOf } from "../lib/format";

export default function ProductDialog({ product, onClose }) {
  const { cart, addToCart } = useApp();
  const inCart = cart.some((p) => p.productId === product.productId);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="fade-in absolute inset-0 bg-ink/50" onClick={onClose} />
      <div
        className="fade-in relative grid w-full max-w-3xl bg-panel md:grid-cols-2"
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
      >
        <Glyph product={product} size={110} className="min-h-56 md:min-h-[26rem]" />
        <div className="flex flex-col gap-4 p-6 md:p-8">
          <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 p-1 hover:bg-chalk"><X size={20} /></button>
          <div>
            <div className="text-sm text-ink-soft">{product.brand || groupOf(product.categoryCode)}</div>
            <h2 className="wide mt-0.5 text-3xl font-extrabold leading-tight tracking-tight">{product.name}</h2>
          </div>
          <ShelfTag price={product.price} big />
          <p className="max-w-[44ch] text-ink-soft">
            Opening this page saved a view event for your session. Adding it to the cart saves a second one.
          </p>
          <div className="mt-auto flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => addToCart(product)}
              disabled={inCart}
              className="flex items-center gap-2 bg-tag px-6 py-3.5 font-bold hover:bg-tag-deep disabled:bg-chalk disabled:text-ink-soft"
            >
              {inCart ? <><Check size={18} /> In your cart</> : "Add to cart"}
            </button>
            <button onClick={onClose} className="px-4 py-3.5 font-semibold text-ink-soft hover:text-ink">
              Back to the shop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
