import { useEffect } from "react";
import { X, Check, ShoppingCart, Truck, ShieldCheck, RotateCcw, Database } from "lucide-react";
import { useApp } from "../state/AppState";
import { Glyph, ShelfTag, Stars } from "./Glyph";
import { groupOf, listPriceOf, money, ratingOf, reviewsOf } from "../lib/format";

export default function ProductDialog({ product, onClose }) {
  const { cart, addToCart, setCartOpen } = useApp();
  const inCart = cart.some((p) => p.productId === product.productId);
  const list = listPriceOf(product);
  const crumbs = (product.categoryCode || "uncategorised").split(".");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const buyNow = async () => {
    if (!inCart) await addToCart(product);
    onClose();
    setCartOpen(true);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="fade-in absolute inset-0 bg-ink/55" onClick={onClose} />
      <div className="fade-in relative grid max-h-[92vh] w-full max-w-4xl overflow-y-auto bg-panel md:grid-cols-2" role="dialog" aria-modal="true" aria-label={product.name}>
        <Glyph product={product} size={130} className="min-h-60 md:min-h-[30rem]" />
        <div className="flex flex-col gap-4 p-6 md:p-8">
          <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 bg-panel/80 p-1 hover:bg-chalk"><X size={20} /></button>
          <nav className="text-xs text-ink-soft" aria-label="Breadcrumb">
            {groupOf(product.categoryCode)} {crumbs.map((c) => <span key={c}> › {c.replace(/_/g, " ")}</span>)}
          </nav>
          <div>
            <div className="text-sm font-semibold uppercase tracking-wide text-ink-soft">{product.brand || "Unbranded"}</div>
            <h2 className="wide mt-0.5 text-3xl font-extrabold leading-tight tracking-tight">{product.name}</h2>
            <div className="mt-2"><Stars rating={ratingOf(product)} reviews={reviewsOf(product)} /></div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <ShelfTag price={product.price} big />
            {list && <span className="pb-1 text-ink-soft line-through">{money(list)}</span>}
            {list && <span className="mb-1 bg-cut-ink px-2 py-0.5 text-xs font-bold text-white">Save {money(list - product.price)}</span>}
          </div>
          <ul className="space-y-1.5 text-sm">
            <li className="flex items-center gap-2 font-semibold text-ok"><Check size={16} /> In stock</li>
            <li className="flex items-center gap-2"><Truck size={16} /> {product.price >= 50 ? "Free delivery tomorrow" : "Delivery in 2 days, $4.99"}</li>
            <li className="flex items-center gap-2"><RotateCcw size={16} /> Free returns within 30 days</li>
            <li className="flex items-center gap-2"><ShieldCheck size={16} /> 2-year manufacturer warranty</li>
          </ul>
          <div className="mt-auto flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => addToCart(product)}
              disabled={inCart}
              className="flex items-center gap-2 bg-tag px-6 py-3.5 font-bold hover:bg-tag-deep disabled:bg-chalk disabled:text-ink-soft"
            >
              {inCart ? <><Check size={18} /> In your cart</> : <><ShoppingCart size={18} /> Add to cart</>}
            </button>
            <button onClick={buyNow} className="bg-ink px-6 py-3.5 font-bold text-white hover:bg-ink/90">Buy now</button>
          </div>
          <p className="flex items-start gap-2 border-t border-line pt-3 text-xs text-ink-soft">
            <Database size={14} className="mt-0.5 shrink-0" />
            Opening this page saved a <b>view</b> event in MySQL; adding to the cart saves a <b>cart</b> event, ordering saves a <b>purchase</b>.
          </p>
        </div>
      </div>
    </div>
  );
}
