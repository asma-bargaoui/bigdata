// In-browser stand-in for the Spring Boot API. It follows the same contract,
// so switching to the real backend only means setting VITE_MOCK=false.
import { PRODUCTS } from "./products";

const BOT_LIMIT = 500;
const pad = (n) => String(n).padStart(2, "0");
const utc = (d) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
const hex = (len) => Array.from({ length: len }, () => "0123456789abcdef"[rand(16)]).join("");

const db = {
  events: [],
  nextId: 100001,
  lastSynced: 100000,
  runs: new Map(),
  runCount: 0,
  listeners: new Set(),
};

/* ---------- events ---------- */

function insert(userId, sessionId, eventType, product, offsetSec = 0) {
  const row = {
    id: db.nextId++,
    event_time: utc(new Date(Date.now() + offsetSec * 1000)),
    event_type: eventType,
    product_id: product.productId,
    category_code: product.categoryCode,
    brand: product.brand,
    price: product.price,
    user_id: Number(userId),
    user_session: sessionId,
  };
  db.events.push(row);
  return row;
}

/* ---------- scoring (stand-in for the Spark model) ---------- */

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const probability = (views, carts) => Math.round(sigmoid(-1.8 + 0.3 * views + 1.9 * carts) * 100) / 100;

function scoreOf(sessionId) {
  const own = db.events.filter((e) => e.user_session === sessionId);
  const views = own.filter((e) => e.event_type === "view").length;
  const carts = own.filter((e) => e.event_type === "cart").length;
  return {
    sessionId,
    purchaseProbability: own.length ? probability(views, carts) : null,
    views,
    carts,
    updatedAt: new Date().toISOString(),
  };
}

function emit(sessionId) {
  const s = scoreOf(sessionId);
  db.listeners.forEach((cb) => cb({ sessionId, purchaseProbability: s.purchaseProbability, ts: s.updatedAt }));
}

function segmentFor(userId) {
  const buys = db.events.filter((e) => String(e.user_id) === String(userId) && e.event_type === "purchase");
  const spent = buys.reduce((a, e) => a + e.price, 0);
  if (buys.length >= 2 || spent > 1000) return "Big spender";
  if (buys.length === 1) return "New buyer";
  return "Browser";
}

/* ---------- analytics (baseline + whatever happened in this browser) ---------- */

const BASE_FUNNEL = { view: 5400, cart: 980, purchase: 310 };
const BASE_BRANDS = {
  samsung: [412, 190300],
  apple: [388, 301200],
  xiaomi: [301, 61400],
  huawei: [180, 49800],
  lg: [142, 88700],
  sony: [121, 66100],
  lenovo: [96, 54200],
  asus: [88, 47900],
};
const BASE_HOURS = [30, 18, 12, 9, 8, 14, 40, 90, 160, 230, 290, 330, 350, 340, 330, 320, 310, 330, 360, 340, 280, 190, 110, 60];

/* ---------- pipeline run ---------- */

function segmentLabel(userId) {
  return segmentFor(userId);
}

function buildStages(batch) {
  if (!batch.length) {
    const empty = (name) => ({
      name, durationMs: 300, rowsIn: 0, rowsOut: 0, sampleBefore: [], sampleAfter: [],
      notes: ["No new rows since the last sync."],
    });
    return ["mysql", "sqoop", "pig", "hive", "spark"].map(empty);
  }

  const perSession = new Map();
  batch.forEach((r) => perSession.set(r.user_session, (perSession.get(r.user_session) ?? 0) + 1));
  const botSessions = new Set([...perSession].filter(([, n]) => n > BOT_LIMIT).map(([s]) => s));
  const isBot = (r) => botSessions.has(r.user_session);

  const strip = (r) => r.event_time.replace(" UTC", "");
  const sqoopRow = (r) => ({
    id: r.id,
    event_time: strip(r),
    event_date: r.event_time.slice(0, 10),
    event_hour: Number(r.event_time.slice(11, 13)),
    event_type: r.event_type,
    product_id: r.product_id,
    category_code: r.category_code,
    brand: r.brand,
    price: r.price,
    user_id: r.user_id,
    user_session: r.user_session,
  });
  const split = (code) => {
    if (!code) return ["unknown", "unknown"];
    const parts = code.split(".");
    return [parts[0], parts[1] ?? "unknown"];
  };
  const pigRow = (r) => {
    const [main, sub] = split(r.category_code);
    return {
      event_time: strip(r),
      event_date: r.event_time.slice(0, 10),
      event_hour: Number(r.event_time.slice(11, 13)),
      event_type: r.event_type,
      product_id: r.product_id,
      brand: r.brand || "unknown",
      price: r.price,
      user_id: r.user_id,
      user_session: r.user_session,
      cat_main: main,
      cat_sub: sub,
    };
  };

  // duplicates: same event twice in the same second
  const seen = new Set();
  const unique = [];
  let dupes = 0;
  for (const r of batch) {
    const k = [r.event_time, r.event_type, r.product_id, r.user_id, r.user_session].join("|");
    if (seen.has(k)) dupes++;
    else {
      seen.add(k);
      unique.push(r);
    }
  }
  const humans = unique.filter((r) => !isBot(r));
  const botEvents = unique.length - humans.length;
  const missingBrands = humans.filter((r) => !r.brand).length;

  // sample rows: prefer rows that show Pig's fixes, and put one bot row last so the drop is visible
  const needy = humans.filter((r) => !r.brand || !r.category_code);
  const rest = humans.filter((r) => r.brand && r.category_code);
  const botRow = unique.find(isBot);
  const picked = [...needy, ...rest].slice(0, botRow ? 3 : 4);
  const rawSample = [...picked, ...(botRow ? [botRow] : [])];

  // Hive features: one row per session, built from view and cart events only
  const sessions = [...new Set(picked.map((r) => r.user_session))].slice(0, 3);
  const features = sessions
    .map((s) => {
      const ev = humans.filter((r) => r.user_session === s);
      const fe = ev.filter((r) => r.event_type !== "purchase");
      if (!fe.length) return null;
      const times = fe.map((r) => Date.parse(strip(r).replace(" ", "T") + "Z"));
      return {
        user_session: s,
        n_views: fe.filter((r) => r.event_type === "view").length,
        n_carts: fe.filter((r) => r.event_type === "cart").length,
        n_products: new Set(fe.map((r) => r.product_id)).size,
        n_categories: new Set(fe.map((r) => split(r.category_code)[0])).size,
        avg_price: Math.round((fe.reduce((a, r) => a + r.price, 0) / fe.length) * 100) / 100,
        duration_sec: Math.round((Math.max(...times) - Math.min(...times)) / 1000),
        purchased: ev.some((r) => r.event_type === "purchase") ? 1 : 0,
        _user: ev[0].user_id,
      };
    })
    .filter(Boolean);
  const featureRows = features.map(({ _user, ...f }) => f);
  const scored = features.map((f) => ({
    user_session: f.user_session,
    purchase_probability: probability(f.n_views, f.n_carts),
    segment: segmentLabel(f._user),
    scored_at: new Date().toISOString().slice(11, 19),
  }));
  const sessionCount = new Set(
    humans.filter((r) => r.event_type !== "purchase").map((r) => r.user_session)
  ).size;
  const dates = [...new Set(humans.map((r) => r.event_time.slice(0, 10)))];
  const jitter = () => rand(500);

  return [
    {
      name: "mysql", durationMs: 250, rowsIn: batch.length, rowsOut: batch.length,
      sampleBefore: rawSample, sampleAfter: rawSample,
      notes: [`${batch.length} new rows since the last sync (ids ${batch[0].id} to ${batch[batch.length - 1].id}).`],
    },
    {
      name: "sqoop", durationMs: 1400 + jitter(), rowsIn: batch.length, rowsOut: batch.length,
      sampleBefore: rawSample, sampleAfter: rawSample.map(sqoopRow),
      notes: [
        "Removed the UTC suffix from event_time.",
        "Added event_date and event_hour.",
        `Kept ${batch.length} of ${batch.length} rows after the price check.`,
      ],
    },
    {
      name: "pig", durationMs: 2000 + jitter(), rowsIn: batch.length, rowsOut: humans.length,
      sampleBefore: rawSample.map(sqoopRow), sampleAfter: picked.map(pigRow),
      notes: [
        dupes ? `Removed ${dupes} duplicate event${dupes > 1 ? "s" : ""}.` : "No duplicate events.",
        botSessions.size
          ? `Removed ${botEvents} events from ${botSessions.size} bot session${botSessions.size > 1 ? "s" : ""} (more than ${BOT_LIMIT} events).`
          : "No bot sessions found.",
        `Filled ${missingBrands} missing brand${missingBrands === 1 ? "" : "s"} with "unknown".`,
        "Split category_code into cat_main and cat_sub.",
      ],
    },
    {
      name: "hive", durationMs: 1500 + jitter(), rowsIn: humans.length, rowsOut: humans.length,
      sampleBefore: picked.map(pigRow), sampleAfter: featureRows,
      notes: [
        `Appended ${humans.length} events to the partition${dates.length > 1 ? "s" : ""} for ${dates.join(", ")}.`,
        `Rebuilt the features of ${sessionCount} session${sessionCount === 1 ? "" : "s"}: one row per session instead of one per event.`,
      ],
    },
    {
      name: "spark", durationMs: 1800 + jitter(), rowsIn: sessionCount, rowsOut: sessionCount,
      sampleBefore: featureRows, sampleAfter: scored,
      notes: [
        `Scored ${sessionCount} session${sessionCount === 1 ? "" : "s"} with the trained model.`,
        "Scores and segments saved to Cassandra.",
      ],
    },
  ];
}

/* ---------- public API ---------- */

export const mock = {
  async getProducts() {
    await sleep(80);
    return PRODUCTS;
  },

  async postEvent({ userId, sessionId, eventType, productId }) {
    await sleep(120);
    const product = PRODUCTS.find((p) => p.productId === productId);
    if (!product) throw new Error(`Unknown product ${productId}`);
    const row = insert(userId, sessionId, eventType, product);
    emit(sessionId);
    return row;
  },

  async simulateSession({ userId }) {
    await sleep(200);
    const sessionId = `S-${hex(6)}`;
    const first = pick(PRODUCTS);
    const second = pick(PRODUCTS.filter((p) => p.productId !== first.productId));
    const rows = [
      insert(userId, sessionId, "view", first, -70),
      insert(userId, sessionId, "view", second, -45),
      insert(userId, sessionId, "cart", second, -25),
      insert(userId, sessionId, "purchase", second, 0),
    ];
    return rows;
  },

  async simulateBot() {
    await sleep(300);
    const sessionId = `S-bot-${hex(4)}`;
    const userId = 800000 + rand(99999);
    for (let i = 0; i < 600; i++) insert(userId, sessionId, "view", PRODUCTS[i % PRODUCTS.length], -(600 - i));
    return { sessionId, count: 600 };
  },

  async getEvents({ limit = 50 } = {}) {
    return db.events.slice(-limit).reverse();
  },

  async getFunnel() {
    const count = (t) => new Set(db.events.filter((e) => e.event_type === t).map((e) => e.user_session)).size;
    return [
      { eventType: "view", sessions: BASE_FUNNEL.view + count("view") },
      { eventType: "cart", sessions: BASE_FUNNEL.cart + count("cart") },
      { eventType: "purchase", sessions: BASE_FUNNEL.purchase + count("purchase") },
    ];
  },

  async getTopBrands() {
    const map = new Map(Object.entries(BASE_BRANDS).map(([b, [n, r]]) => [b, { brand: b, purchases: n, revenue: r }]));
    db.events
      .filter((e) => e.event_type === "purchase" && e.brand)
      .forEach((e) => {
        const cur = map.get(e.brand) ?? { brand: e.brand, purchases: 0, revenue: 0 };
        cur.purchases += 1;
        cur.revenue += e.price;
        map.set(e.brand, cur);
      });
    return [...map.values()].sort((a, b) => b.purchases - a.purchases).slice(0, 8);
  },

  async getPeakHours() {
    const hours = BASE_HOURS.map((views, hour) => ({ hour, views }));
    db.events
      .filter((e) => e.event_type === "view")
      .forEach((e) => {
        hours[Number(e.event_time.slice(11, 13))].views += 1;
      });
    return hours;
  },

  async startSync() {
    await sleep(150);
    const batch = db.events.filter((e) => e.id > db.lastSynced);
    if (batch.length) db.lastSynced = batch[batch.length - 1].id;
    const runId = ++db.runCount;
    db.runs.set(runId, { t0: Date.now(), newRows: batch.length, stages: buildStages(batch) });
    return { runId };
  },

  async getRun(runId) {
    const run = db.runs.get(Number(runId));
    if (!run) throw new Error(`Run ${runId} not found`);
    const elapsed = Date.now() - run.t0;
    let cursor = 0;
    const stages = run.stages.map((s) => {
      const start = cursor;
      cursor += s.durationMs;
      const status = elapsed >= cursor ? "done" : elapsed >= start ? "running" : "idle";
      const done = status === "done";
      return {
        name: s.name,
        status,
        durationMs: done ? s.durationMs : null,
        rowsIn: status === "idle" ? null : s.rowsIn,
        rowsOut: done ? s.rowsOut : null,
        sampleBefore: done ? s.sampleBefore : [],
        sampleAfter: done ? s.sampleAfter : [],
        notes: done ? s.notes : [],
      };
    });
    return {
      runId: Number(runId),
      status: stages.every((s) => s.status === "done") ? "done" : "running",
      startedAt: new Date(run.t0).toISOString(),
      newRows: run.newRows,
      stages,
    };
  },

  async getLatestRun() {
    if (!db.runCount) throw new Error("404 on /api/pipeline/latest: No pipeline run yet");
    return this.getRun(db.runCount);
  },

  async getSummary() {
    return { source: "demo", totalEvents: BASE_FUNNEL.view * 6 + db.events.length, days: 1 };
  },

  async getScore(sessionId) {
    return scoreOf(sessionId);
  },

  async getSegment(userId) {
    const buys = db.events.filter((e) => String(e.user_id) === String(userId) && e.event_type === "purchase");
    return {
      userId: Number(userId),
      recency: db.events.some((e) => String(e.user_id) === String(userId)) ? 0 : 30,
      frequency: new Set(buys.map((e) => e.user_session)).size,
      monetary: Math.round(buys.reduce((a, e) => a + e.price, 0) * 100) / 100,
      segment: segmentFor(userId),
    };
  },

  subscribeScores(cb) {
    db.listeners.add(cb);
    return () => db.listeners.delete(cb);
  },
};
