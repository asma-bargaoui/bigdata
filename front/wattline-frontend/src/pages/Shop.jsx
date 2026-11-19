import { useMemo, useState } from "react";
import { useApp } from "../state/AppState";
import { Glyph, ShelfTag } from "../components/Glyph";
import ProductDialog from "../components/ProductDialog";
import { GROUPS, groupOf } from "../lib/format";

export default function Shop() {
  const { products, record, apiError } = useApp();
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(null);

  const groups = useMemo(() => ["All", ...GROUPS.filter((g) => products.some((p) => groupOf(p.categoryCode) === g))], [products]);
  const shown = products.filter((p) => filter === "All" || groupOf(p.categoryCode) === filter);

  const show = (p) => {
    setOpen(p);
    record("view", p);
  };

  return (
    <main className="mx-auto max-w-[1180px] px-5 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="wide text-4xl font-extrabold tracking-tight">Electronics and appliances</h1>
          <p className="mt-1 text-ink-soft">
            {products.length ? `${shown.length} of ${products.length} products` : "Loading the catalogue"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {groups.map((g) => (
            <button
              key={g}
              onClick={() => setFilter(g)}
              aria-pressed={filter === g}
              className={`border px-3.5 py-1.5 text-sm font-semibold ${
                filter === g ? "border-ink bg-ink text-white" : "border-line bg-panel hover:border-ink"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {apiError && !products.length && (
        <div className="border-2 border-cut-ink bg-cut p-4 text-cut-ink">
          <p className="font-semibold">The shop cannot reach the API.</p>
          <p className="text-sm">{apiError.message}. Start the backend, or set VITE_MOCK=true in the .env file to use demo data.</p>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
        {shown.map((p) => (
          <li key={p.productId}>
            <button onClick={() => show(p)} className="group block w-full border border-line bg-panel text-left hover:border-ink">
              <Glyph product={p} size={52} className="aspect-[4/3]" />
              <div className="flex flex-col gap-2 p-3">
                <div>
                  <div className="text-xs text-ink-soft">{p.brand || "\u00a0"}</div>
                  <div className="font-semibold leading-snug">{p.name}</div>
                </div>
                <ShelfTag price={p.price} />
              </div>
            </button>
          </li>
        ))}
      </ul>

      {open && <ProductDialog product={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
