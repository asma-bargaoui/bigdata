import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ShoppingCart, Search, Truck, RotateCcw, ShieldCheck, Workflow, BarChart3, User } from "lucide-react";
import { useApp } from "../state/AppState";
import { IS_MOCK } from "../lib/api";
import { GROUPS } from "../lib/format";

const staff = ({ isActive }) =>
  `inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold ${
    isActive ? "bg-white text-ink" : "text-white/80 hover:text-white"
  }`;

export default function Header() {
  const { cart, setCartOpen, userId, sessionId, newSession, query, setQuery, category, setCategory } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inShop = pathname === "/";

  const pick = (g) => {
    setCategory(g);
    if (!inShop) navigate("/");
  };

  return (
    <header className="sticky top-0 z-30 shadow-sm">
      {/* staff bar: the Big Data side of the demo */}
      <div className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-2 px-5 py-1.5 text-xs">
          <span className="text-white/70">
            Visitor <span className="font-data text-white">{userId}</span> · session{" "}
            <span className="font-data text-white">{sessionId}</span>{" "}
            <button onClick={newSession} className="ml-1 underline underline-offset-2 hover:text-tag">new session</button>
            {IS_MOCK && <span className="ml-2 bg-tag px-1.5 py-0.5 font-bold text-ink">DEMO DATA</span>}
          </span>
          <nav className="flex items-center gap-1" aria-label="Staff">
            <span className="mr-1 text-white/50">Behind the shop:</span>
            <NavLink to="/pipeline" className={staff}><Workflow size={13} /> Pipeline</NavLink>
            <NavLink to="/dashboard" className={staff}><BarChart3 size={13} /> Dashboard</NavLink>
          </nav>
        </div>
      </div>

      {/* shop bar */}
      <div className="bg-panel">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-5 py-3 md:gap-8">
          <NavLink to="/" onClick={() => setCategory("All")} className="wide shrink-0 text-[28px] font-black leading-none tracking-tight">
            watt<span className="text-signal">line</span>
          </NavLink>
          <form
            className="flex min-w-0 flex-1 items-stretch border-2 border-ink"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (!inShop) navigate("/");
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search phones, laptops, appliances…"
              aria-label="Search products"
              className="min-w-0 flex-1 px-3 py-2 outline-none"
            />
            <button className="bg-tag px-4 hover:bg-tag-deep" aria-label="Search"><Search size={18} /></button>
          </form>
          <div className="hidden items-center gap-2 text-sm text-ink-soft lg:flex">
            <User size={18} /> <span>Hello, visitor</span>
          </div>
          <button
            onClick={() => setCartOpen(true)}
            className="relative flex shrink-0 items-center gap-2 bg-ink px-4 py-2.5 font-semibold text-white hover:bg-ink/90"
            aria-label={`Open cart, ${cart.length} item${cart.length === 1 ? "" : "s"}`}
          >
            <ShoppingCart size={18} />
            <span className="hidden sm:inline">Cart</span>
            <span className={`min-w-5 px-1.5 text-xs font-bold ${cart.length ? "bg-tag text-ink" : "bg-white/15"}`}>{cart.length}</span>
          </button>
        </div>
      </div>

      {/* categories */}
      <div className="border-y border-line bg-chalk">
        <div className="mx-auto flex max-w-[1240px] items-center gap-1 overflow-x-auto px-5">
          {["All", ...GROUPS].map((g) => (
            <button
              key={g}
              onClick={() => pick(g)}
              aria-pressed={inShop && category === g}
              className={`shrink-0 border-b-[3px] px-3 py-2 text-sm font-semibold ${
                inShop && category === g ? "border-signal text-ink" : "border-transparent text-ink-soft hover:text-ink"
              }`}
            >
              {g === "All" ? "All departments" : g}
            </button>
          ))}
          <div className="ml-auto hidden shrink-0 items-center gap-5 pl-6 text-xs text-ink-soft xl:flex">
            <span className="inline-flex items-center gap-1"><Truck size={14} /> Free delivery over $50</span>
            <span className="inline-flex items-center gap-1"><RotateCcw size={14} /> 30-day returns</span>
            <span className="inline-flex items-center gap-1"><ShieldCheck size={14} /> 2-year warranty</span>
          </div>
        </div>
      </div>
    </header>
  );
}
