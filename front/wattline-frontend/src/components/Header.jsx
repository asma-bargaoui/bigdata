import { NavLink } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { useApp } from "../state/AppState";
import { IS_MOCK } from "../lib/api";

const link = ({ isActive }) =>
  `border-b-4 px-1 pb-1 pt-2 text-[15px] font-semibold transition-colors ${
    isActive ? "border-tag text-ink" : "border-transparent text-ink-soft hover:text-ink"
  }`;

export default function Header() {
  const { cart, setCartOpen, userId, sessionId, newSession } = useApp();
  return (
    <header className="border-b-2 border-ink bg-chalk">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-end justify-between gap-x-8 gap-y-2 px-5 pt-3">
        <div className="flex items-end gap-10">
          <NavLink to="/" className="wide pb-1 text-[28px] font-black leading-none tracking-tight">
            Wattline
          </NavLink>
          <nav className="flex gap-5" aria-label="Main">
            <NavLink to="/" end className={link}>Shop</NavLink>
            <NavLink to="/pipeline" className={link}>Pipeline</NavLink>
            <NavLink to="/dashboard" className={link}>Dashboard</NavLink>
          </nav>
        </div>
        <div className="flex items-center gap-4 pb-2 text-sm">
          {IS_MOCK && <span className="border border-line bg-panel px-2 py-0.5 text-xs text-ink-soft">Demo data</span>}
          <span className="hidden text-ink-soft sm:inline">
            Visitor {userId}, session <span className="font-data text-[13px] text-ink">{sessionId}</span>
          </span>
          <button onClick={newSession} className="text-ink-soft underline underline-offset-2 hover:text-ink">
            New session
          </button>
          <button
            onClick={() => setCartOpen(true)}
            className="relative flex items-center gap-2 bg-ink px-3.5 py-2 font-semibold text-white hover:bg-ink/90"
            aria-label={`Open cart, ${cart.length} item${cart.length === 1 ? "" : "s"}`}
          >
            <ShoppingBag size={17} />
            Cart
            {cart.length > 0 && <span className="bg-tag px-1.5 text-xs font-bold text-ink">{cart.length}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}
