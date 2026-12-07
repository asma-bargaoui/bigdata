import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const stored = (key, make) => {
  try {
    let v = localStorage.getItem(key);
    if (!v) {
      v = make();
      localStorage.setItem(key, v);
    }
    return v;
  } catch {
    return make();
  }
};
const newSessionId = () => "S-" + Math.random().toString(16).slice(2, 8);
const newUserId = () => String(900000 + Math.floor(Math.random() * 90000));

const VERB = { view: "Viewed", cart: "Added to cart", purchase: "Bought" };

export function AppStateProvider({ children }) {
  const [userId] = useState(() => stored("wl-user", newUserId));
  const [sessionId, setSessionId] = useState(() => stored("wl-session", newSessionId));
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [trail, setTrail] = useState([]);
  const [apiError, setApiError] = useState(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const toastId = useRef(0);

  const toast = useCallback((title, detail = "", kind = "info") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, title, detail, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  useEffect(() => {
    api.getProducts().then(setProducts).catch(setApiError);
  }, []);

  const refreshScore = useCallback(async () => {
    try {
      const s = await api.getScore(sessionId);
      if (s?.purchaseProbability == null) return;
      const key = s.updatedAt ?? `${s.purchaseProbability}|${s.views}|${s.carts}`;
      setTrail((t) => (t.length && t[t.length - 1].key === key ? t : [...t, { key, p: s.purchaseProbability, views: s.views, carts: s.carts, at: Date.now() }]));
    } catch {
      /* the score is a nice-to-have, the shop keeps working without it */
    }
  }, [sessionId]);

  // live pushes from the backend (WebSocket) just trigger a refresh of this session's score
  useEffect(() => {
    return api.subscribeScores((msg) => {
      if (msg?.sessionId === sessionId) refreshScore();
    });
  }, [sessionId, refreshScore]);

  const record = useCallback(
    async (eventType, product) => {
      try {
        const row = await api.postEvent({
          userId: Number(userId),
          sessionId,
          eventType,
          productId: product.productId,
        });
        setApiError(null);
        toast(`${VERB[eventType]} ${product.name}`, row?.id ? `Saved as row ${row.id}` : "Saved");
        refreshScore();
        return true;
      } catch (e) {
        setApiError(e);
        toast("Could not save the event", e.message, "error");
        return false;
      }
    },
    [userId, sessionId, toast, refreshScore]
  );

  const addToCart = useCallback(
    async (product) => {
      if (cart.some((p) => p.productId === product.productId)) return;
      const ok = await record("cart", product);
      if (ok) setCart((c) => [...c, product]);
    },
    [cart, record]
  );

  const removeFromCart = (id) => setCart((c) => c.filter((p) => p.productId !== id));

  const checkout = useCallback(async () => {
    const items = cart;
    let saved = 0;
    for (const p of items) if (await record("purchase", p)) saved++;
    if (saved === items.length) setCart([]);
    return saved;
  }, [cart, record]);

  const newSession = useCallback(() => {
    const id = newSessionId();
    try {
      localStorage.setItem("wl-session", id);
    } catch {
      /* private mode */
    }
    setSessionId(id);
    setCart([]);
    setTrail([]);
    toast("Started a new session", id);
  }, [toast]);

  const value = useMemo(
    () => ({
      userId, sessionId, products, cart, cartOpen, setCartOpen, toasts, trail, apiError,
      toast, record, addToCart, removeFromCart, checkout, newSession, refreshScore,
      query, setQuery, category, setCategory,
    }),
    [userId, sessionId, products, cart, cartOpen, toasts, trail, apiError, toast, record, addToCart, checkout, newSession, refreshScore, query, category]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
