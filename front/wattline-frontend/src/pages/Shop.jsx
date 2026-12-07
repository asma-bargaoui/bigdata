import { useMemo, useState } from "react";
import { ShoppingCart, Check, Truck, BadgePercent, Zap } from "lucide-react";
import { useApp } from "../state/AppState";
import { Glyph, ShelfTag, Stars } from "../components/Glyph";
import ProductDialog from "../components/ProductDialog";
import { GROUPS, groupOf, listPriceOf, money, ratingOf, reviewsOf } from "../lib/format";

const SORTS = {
  featured: { label: "Featured", fn: () => 0 },
  priceAsc: { label: "Price: low to high", fn: (a, b) => a.price - b.price },
  priceDesc: { label: "Price: high to low", fn: (a, b) => b.price - a.price },
  rating: { label: "Best rated", fn: (a, b) => ratingOf(b) - ratingOf(a) },
};

function ProductCard({ p, onOpen }) {
  const { cart, addToCart } = useApp();
  const inCart = cart.some((c) => c.productId === p.productId);
  const list = listPriceOf(p);
  return (
    <li className="group flex flex-col border border-line bg-panel transition-shadow hover:shadow-lg">
      <button onClick={() => onOpen(p)} className="relative block text-left" aria-label={`Open ${p.name}`}>
        {list && (
          <span className="absolute left-2 top-2 z-10 bg-cut-ink px-2 py-0.5 text-xs font-bold text-white">
            -{Math.round((1 - p.price / list) * 100)}%
          </span>
        )}
        <Glyph product={p} size={64} className="aspect-[4/3] transition-transform group-hover:scale-[1.02]" />
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{p.brand || "Unbranded"}</div>
        <button onClick={() => onOpen(p)} className="text-left font-semibold leading-snug hover:text-signal hover:underline">
          {p.name}
        </button>
        <Stars rating={ratingOf(p)} reviews={reviewsOf(p)} small />
        <div className="mt-auto flex items-end gap-2 pt-2">
          <ShelfTag price={p.price} />
          {list && <span className="pb-0.5 text-sm text-ink-soft line-through">{money(list)}</span>}
        </div>
        <div className="flex items-center gap-1 text-xs text-ok">
          <Truck size={13} /> {p.price >= 50 ? "Free delivery tomorrow" : "Delivery in 2 days"}
        </div>
        <button
          onClick={() => addToCart(p)}
          disabled={inCart}
          className="mt-2 flex items-center justify-center gap-2 bg-tag py-2 text-sm font-bold hover:bg-tag-deep disabled:bg-chalk disabled:text-ink-soft"
        >
          {inCart ? <><Check size={16} /> In your cart</> : <><ShoppingCart size={16} /> Add to cart</>}
        </button>
      </div>
    </li>
  );
}

export default function Shop() {
  const { products, record, apiError, query, category, setCategory } = useApp();
  const [open, setOpen] = useState(null);
  const [sort, setSort] = useState("featured");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => category === "All" || groupOf(p.categoryCode) === category)
      .filter((p) => !q || `${p.name} ${p.brand} ${p.categoryCode}`.toLowerCase().includes(q))
      .sort(SORTS[sort].fn);
  }, [products, category, query, sort]);

  const deal = useMemo(
    () => [...products].filter((p) => listPriceOf(p)).sort((a, b) => b.price - a.price)[0],
    [products]
  );
  const counts = useMemo(() => {
    const c = {};
    products.forEach((p) => (c[groupOf(p.categoryCode)] = (c[groupOf(p.categoryCode)] ?? 0) + 1));
    return c;
  }, [products]);

  const openProduct = (p) => {
    setOpen(p);
    record("view", p);
  };

  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-16 pt-6">
      {apiError && !products.length && (
        <div className="mb-6 border-2 border-cut-ink bg-cut p-4 text-cut-ink">
          <p className="font-semibold">The shop cannot reach the API.</p>
          <p className="text-sm">{apiError.message}. Start the backend, or set VITE_MOCK=true in the .env file to use demo data.</p>
        </div>
      )}

      {/* hero */}
      {category === "All" && !query && deal && (
        <section className="mb-8 grid overflow-hidden bg-ink text-white md:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col justify-center gap-4 p-8 md:p-10">
            <span className="inline-flex w-fit items-center gap-1.5 bg-tag px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-ink">
              <Zap size={14} /> Deal of the day
            </span>
            <h1 className="wide text-4xl font-black leading-[1.05] tracking-tight md:text-5xl">{deal.name}</h1>
            <p className="max-w-[46ch] text-white/75">
              {deal.brand ? `${deal.brand[0].toUpperCase()}${deal.brand.slice(1)} · ` : ""}
              Save {money(listPriceOf(deal) - deal.price)} today, with free next-day delivery.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <ShelfTag price={deal.price} big />
              <span className="text-white/60 line-through">{money(listPriceOf(deal))}</span>
            </div>
            <button onClick={() => openProduct(deal)} className="w-fit bg-tag px-7 py-3 font-extrabold text-ink hover:bg-tag-deep">
              See the deal
            </button>
          </div>
          <Glyph product={deal} size={150} className="min-h-64" />
        </section>
      )}

      {/* departments */}
      {category === "All" && !query && (
        <section className="mb-8">
          <h2 className="semiwide mb-3 text-xl font-bold">Shop by department</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {GROUPS.filter((g) => counts[g]).map((g) => {
              const sample = products.find((p) => groupOf(p.categoryCode) === g);
              return (
                <li key={g}>
                  <button onClick={() => setCategory(g)} className="block w-full border border-line bg-panel text-left hover:border-ink">
                    <Glyph product={sample} size={34} className="aspect-[3/2]" />
                    <div className="px-3 py-2">
                      <div className="font-semibold">{g}</div>
                      <div className="text-xs text-ink-soft">{counts[g]} products</div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* listing */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 className="semiwide text-2xl font-bold">
            {query ? `Results for “${query}”` : category === "All" ? "All products" : category}
          </h2>
          <p className="text-sm text-ink-soft">
            {products.length ? `${shown.length} product${shown.length === 1 ? "" : "s"}` : "Loading the catalogue…"}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-soft">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="border border-line bg-panel px-2 py-1.5">
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
      </div>

      {products.length > 0 && shown.length === 0 && (
        <p className="border border-dashed border-line px-4 py-10 text-center text-ink-soft">No product matches your search.</p>
      )}

      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map((p) => <ProductCard key={p.productId} p={p} onOpen={openProduct} />)}
      </ul>

      <section className="mt-12 grid gap-4 border-t border-line pt-6 text-sm text-ink-soft sm:grid-cols-3">
        <div className="flex gap-3"><Truck className="shrink-0 text-ink" /><div><b className="text-ink">Free delivery</b><br />On every order over $50.</div></div>
        <div className="flex gap-3"><BadgePercent className="shrink-0 text-ink" /><div><b className="text-ink">Daily deals</b><br />New discounts every morning.</div></div>
        <div className="flex gap-3"><Check className="shrink-0 text-ink" /><div><b className="text-ink">Every click counts</b><br />Views, carts and orders feed the Big Data pipeline.</div></div>
      </section>

      {open && <ProductDialog product={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
