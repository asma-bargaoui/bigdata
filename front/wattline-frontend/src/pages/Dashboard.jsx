import { useState } from "react";
import { api } from "../lib/api";
import { useApp } from "../state/AppState";
import { usePoll } from "../lib/usePoll";
import { num, percent } from "../lib/format";

const section = "border-t-2 border-ink pt-3";

function Funnel({ rows }) {
  const get = (t) => rows?.find((r) => r.eventType === t)?.sessions ?? 0;
  const views = get("view");
  const carts = get("cart");
  const buys = get("purchase");
  const steps = [
    { label: "Viewed a product", n: views, note: "" },
    { label: "Added to cart", n: carts, note: views ? `${percent(carts / views)} of viewing sessions` : "" },
    { label: "Bought", n: buys, note: carts ? `${percent(buys / carts)} of carts` : "" },
  ];
  return (
    <section className={section}>
      <h2 className="semiwide text-xl font-bold">Where sessions drop off</h2>
      <p className="mb-4 mt-1 text-sm text-ink-soft">Sessions that reached each step. Computed in Hive.</p>
      <div className="space-y-4">
        {steps.map((s) => (
          <div key={s.label}>
            <div className="mb-1 flex items-baseline justify-between gap-4">
              <span className="font-semibold">{s.label}</span>
              <span className="wide text-lg font-extrabold">{num(s.n)}</span>
            </div>
            <div className="h-7 bg-line">
              <div className="h-full bg-ink" style={{ width: `${views ? (s.n / views) * 100 : 0}%` }} />
            </div>
            {s.note && <div className="mt-1 text-xs text-ink-soft">{s.note}</div>}
          </div>
        ))}
      </div>
    </section>
  );
}

function LiveScore() {
  const { trail, sessionId } = useApp();
  const last = trail[trail.length - 1];
  const points = trail.map((t, i) => {
    const x = trail.length === 1 ? 100 : (i / (trail.length - 1)) * 200;
    return `${x},${44 - t.p * 40}`;
  });
  return (
    <section className="bg-ink p-6 text-white" aria-live="polite">
      <h2 className="semiwide text-xl font-bold">Is this session going to buy?</h2>
      {last ? (
        <>
          <div className="wide mt-4 text-7xl font-black leading-none text-tag">{percent(last.p)}</div>
          <div className="mt-4 h-2 bg-white/15"><div className="h-full bg-tag" style={{ width: `${last.p * 100}%` }} /></div>
          <p className="mt-4 max-w-[40ch] text-sm text-white/75">
            Chance that session <span className="font-data text-[13px] text-white">{sessionId}</span> ends in a purchase
            {last.views != null && last.carts != null ? `, from ${last.views} view${last.views === 1 ? "" : "s"} and ${last.carts} cart event${last.carts === 1 ? "" : "s"} so far` : ""}.
          </p>
          {trail.length > 1 && (
            <svg viewBox="0 0 200 48" className="mt-4 h-14 w-full" role="img" aria-label="Purchase probability after each event">
              <polyline points={points.join(" ")} fill="none" stroke="#ffd60a" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              {trail.map((t, i) => (
                <circle key={i} cx={trail.length === 1 ? 100 : (i / (trail.length - 1)) * 200} cy={44 - t.p * 40} r="2.5" fill="#ffd60a" />
              ))}
            </svg>
          )}
        </>
      ) : (
        <p className="mt-3 max-w-[38ch] text-white/75">
          No activity in this session yet. Open a product in the shop and the score appears here, then moves with every event.
        </p>
      )}
    </section>
  );
}

function TopBrands({ rows }) {
  const max = Math.max(1, ...(rows ?? []).map((r) => r.purchases ?? r.revenue ?? 0));
  return (
    <section className={section}>
      <h2 className="semiwide text-xl font-bold">Brands people buy</h2>
      <p className="mb-4 mt-1 text-sm text-ink-soft">Number of purchases per brand.</p>
      <ul className="space-y-2.5">
        {(rows ?? []).map((r) => {
          const v = r.purchases ?? r.revenue ?? 0;
          return (
            <li key={r.brand} className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-3 text-sm">
              <span className="truncate font-semibold">{r.brand}</span>
              <span className="h-4 bg-line"><span className="block h-full bg-ink" style={{ width: `${(v / max) * 100}%` }} /></span>
              <span className="text-right font-bold">{num(v)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PeakHours({ rows }) {
  const hours = Array.from({ length: 24 }, (_, h) => rows?.find((r) => r.hour === h)?.views ?? 0);
  const max = Math.max(1, ...hours);
  const peak = hours.indexOf(Math.max(...hours));
  return (
    <section className={section}>
      <h2 className="semiwide text-xl font-bold">When people browse</h2>
      <p className="mb-4 mt-1 text-sm text-ink-soft">Product views per hour of the day, in UTC. Busiest hour: {peak}:00.</p>
      <svg viewBox="0 0 480 130" className="w-full" role="img" aria-label="Product views by hour of the day">
        {hours.map((v, h) => {
          const bar = (v / max) * 100;
          return <rect key={h} x={h * 20 + 2} y={105 - bar} width="16" height={bar} fill={h === peak ? "#2f5bff" : "#172033"} />;
        })}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={h * 20 + 10} y="123" textAnchor="middle" fontSize="11" fill="#55627a">{h}h</text>
        ))}
      </svg>
    </section>
  );
}

function Segment() {
  const { userId } = useApp();
  const [id, setId] = useState(userId);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState(null);
  const look = async (e) => {
    e.preventDefault();
    setErr(null);
    try {
      setRes(await api.getSegment(id));
    } catch (x) {
      setRes(null);
      setErr(x);
    }
  };
  return (
    <section className={section}>
      <h2 className="semiwide text-xl font-bold">What kind of customer is this?</h2>
      <p className="mb-4 mt-1 max-w-[64ch] text-sm text-ink-soft">
        Spark groups customers by how recently they bought, how often, and how much they spent.
      </p>
      <form onSubmit={look} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Visitor id
          <input value={id} onChange={(e) => setId(e.target.value)} inputMode="numeric" className="w-44 border-2 border-ink bg-panel px-3 py-2 font-data" />
        </label>
        <button className="bg-tag px-6 py-2.5 font-bold hover:bg-tag-deep">Look up</button>
      </form>
      {err && <p className="mt-3 text-sm text-cut-ink">{err.message}</p>}
      {res && (
        <div className="mt-5 grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-4">
          <div><div className="text-xs text-ink-soft">Segment</div><div className="wide text-xl font-extrabold">{res.segment}</div></div>
          <div><div className="text-xs text-ink-soft">Days since last purchase</div><div className="text-xl font-bold">{num(res.recency)}</div></div>
          <div><div className="text-xs text-ink-soft">Orders</div><div className="text-xl font-bold">{num(res.frequency)}</div></div>
          <div><div className="text-xs text-ink-soft">Spent</div><div className="text-xl font-bold">${num(res.monetary)}</div></div>
        </div>
      )}
    </section>
  );
}

export default function Dashboard() {
  const funnel = usePoll(() => api.getFunnel(), 4000);
  const brands = usePoll(() => api.getTopBrands(), 4000);
  const hours = usePoll(() => api.getPeakHours(), 4000);
  const error = funnel.error ?? brands.error ?? hours.error;
  return (
    <main className="mx-auto max-w-[1180px] px-5 py-8">
      <h1 className="wide text-4xl font-extrabold tracking-tight">Dashboard</h1>
      <p className="mt-2 max-w-[62ch] text-ink-soft">
        What the warehouse and the model say about shopper behaviour. The figures move as events flow through the pipeline.
      </p>
      {error && (
        <div className="mt-5 border-2 border-cut-ink bg-cut p-3 text-sm text-cut-ink">
          Some figures could not be loaded: {error.message}
        </div>
      )}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1.25fr_1fr]">
        <Funnel rows={funnel.data} />
        <LiveScore />
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <TopBrands rows={brands.data} />
        <PeakHours rows={hours.data} />
      </div>
      <div className="mt-10"><Segment /></div>
    </main>
  );
}
