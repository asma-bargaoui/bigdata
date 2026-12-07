import { useState } from "react";
import { Link } from "react-router-dom";
import { X, Trash2, PackageCheck, ShoppingCart, Lock } from "lucide-react";
import { useApp } from "../state/AppState";
import { Glyph } from "./Glyph";
import { money } from "../lib/format";

export default function CartDrawer() {
  const { cart, cartOpen, setCartOpen, removeFromCart, checkout } = useApp();
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState(0);
  if (!cartOpen) return null;

  const subtotal = cart.reduce((a, p) => a + Number(p.price), 0);
  const shipping = subtotal >= 50 || subtotal === 0 ? 0 : 4.99;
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
      <div className="fade-in absolute inset-0 bg-ink/55" onClick={close} />
      <aside className="drawer-in absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-panel shadow-2xl" role="dialog" aria-modal="true" aria-label="Cart">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="semiwide flex items-center gap-2 text-xl font-bold"><ShoppingCart size={20} /> Shopping cart</h2>
          <button onClick={close} aria-label="Close cart" className="p-1 hover:bg-chalk"><X size={20} /></button>
        </div>

        {placed > 0 ? (
          <div className="flex flex-1 flex-col justify-center gap-4 px-6">
            <PackageCheck size={48} className="text-ok" />
            <h3 className="semiwide text-2xl font-bold">Thank you, your order is placed</h3>
            <p className="text-ink-soft">
              {placed} purchase event{placed > 1 ? "s were" : " was"} saved in MySQL. Run a sync in the pipeline to follow
              {placed > 1 ? " them" : " it"} through Sqoop, Pig and Hive.
            </p>
            <Link to="/pipeline" onClick={close} className="w-fit bg-tag px-5 py-3 font-bold hover:bg-tag-deep">Open the pipeline</Link>
            <button onClick={close} className="w-fit text-ink-soft underline underline-offset-2 hover:text-ink">Continue shopping</button>
          </div>
        ) : cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
            <ShoppingCart size={44} className="text-line" />
            <p className="semiwide text-lg font-semibold">Your cart is empty</p>
            <p className="text-ink-soft">Add a product and it shows up here. Each step is saved as an event.</p>
            <button onClick={close} className="mt-2 bg-ink px-5 py-2.5 font-semibold text-white">Start shopping</button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {cart.map((p) => (
                <li key={p.productId} className="flex items-center gap-4 py-4">
                  <Glyph product={p} size={28} className="h-16 w-16 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{p.name}</div>
                    <div className="text-xs uppercase tracking-wide text-ink-soft">{p.brand || "Unbranded"}</div>
                    <div className="text-xs text-ok">In stock</div>
                  </div>
                  <div className="text-right font-bold">{money(p.price)}</div>
                  <button onClick={() => removeFromCart(p.productId)} aria-label={`Remove ${p.name}`} className="p-1 text-ink-soft hover:text-cut-ink">
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="space-y-1.5 border-t border-line bg-chalk px-5 py-4 text-sm">
              <div className="flex justify-between"><span className="text-ink-soft">Subtotal ({cart.length} item{cart.length > 1 ? "s" : ""})</span><span>{money(subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-ink-soft">Delivery</span><span>{shipping ? money(shipping) : "Free"}</span></div>
              <div className="flex items-baseline justify-between border-t border-line pt-2">
                <span className="font-semibold">Total</span>
                <span className="wide text-2xl font-extrabold">{money(subtotal + shipping)}</span>
              </div>
              <button onClick={place} disabled={busy} className="mt-2 flex w-full items-center justify-center gap-2 bg-tag py-3.5 text-base font-bold hover:bg-tag-deep disabled:opacity-60">
                <Lock size={16} /> {busy ? "Placing your order…" : "Proceed to checkout"}
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
