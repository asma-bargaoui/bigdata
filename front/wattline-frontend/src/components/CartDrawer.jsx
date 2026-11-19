import { useState } from "react";
import { Link } from "react-router-dom";
import { X, Trash2 } from "lucide-react";
import { useApp } from "../state/AppState";
import { Glyph } from "./Glyph";
import { ShelfTag } from "./Glyph";

export default function CartDrawer() {
  const { cart, cartOpen, setCartOpen, removeFromCart, checkout } = useApp();
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState(0);
  if (!cartOpen) return null;

  const total = cart.reduce((a, p) => a + p.price, 0);
  const close = () => {
    setCartOpen(false);
    setPlaced(0);
  };
  const place = async () => {
    setBusy(true);
    const n = await checkout();
    setBusy(false);
    setPlaced(n);
  };

  return (
    <div className="fixed inset-0 z-40">
      <div className="fade-in absolute inset-0 bg-ink/50" onClick={close} />
      <aside
        className="drawer-in absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-panel shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Cart"
      >
        <div className="flex items-center justify-between border-b-2 border-ink px-5 py-4">
          <h2 className="semiwide text-xl font-bold">Your cart</h2>
          <button onClick={close} aria-label="Close cart" className="p-1 hover:bg-chalk"><X size={20} /></button>
        </div>

        {placed > 0 ? (
          <div className="flex flex-1 flex-col justify-center gap-4 px-6">
            <h3 className="semiwide text-2xl font-bold">Order placed</h3>
            <p className="text-ink-soft">
              {placed} purchase event{placed > 1 ? "s were" : " was"} saved in MySQL. Run a sync in the pipeline to
              watch them move through each layer.
            </p>
            <Link to="/pipeline" onClick={close} className="w-fit bg-tag px-5 py-3 font-bold hover:bg-tag-deep">
              Open the pipeline
            </Link>
            <button onClick={close} className="w-fit text-ink-soft underline underline-offset-2 hover:text-ink">
              Keep shopping
            </button>
          </div>
        ) : cart.length === 0 ? (
          <div className="flex flex-1 flex-col justify-center gap-2 px-6">
            <p className="semiwide text-lg font-semibold">Nothing here yet</p>
            <p className="text-ink-soft">Open a product and add it to your cart. Each step is saved as an event.</p>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {cart.map((p) => (
                <li key={p.productId} className="flex items-center gap-4 py-4">
                  <Glyph product={p} size={28} className="h-16 w-16 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{p.name}</div>
                    <div className="text-sm text-ink-soft">{p.brand || "No brand listed"}</div>
                  </div>
                  <ShelfTag price={p.price} />
                  <button onClick={() => removeFromCart(p.productId)} aria-label={`Remove ${p.name}`} className="p-1 text-ink-soft hover:text-cut-ink">
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t-2 border-ink px-5 py-4">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="text-ink-soft">Total</span>
                <span className="wide text-2xl font-extrabold">${total.toLocaleString("en-US")}</span>
              </div>
              <button
                onClick={place}
                disabled={busy}
                className="w-full bg-tag py-3.5 text-base font-bold hover:bg-tag-deep disabled:opacity-60"
              >
                {busy ? "Placing order" : "Place order"}
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
