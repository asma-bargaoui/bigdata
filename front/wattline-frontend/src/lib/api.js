import { mock } from "./mockServer";

export const IS_MOCK = import.meta.env.VITE_MOCK !== "false";
export const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8090";

async function http(path, options = {}) {
  const res = await fetch(BASE_URL + path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json()).message ?? "";
    } catch {
      /* body was not JSON */
    }
    throw new Error(`${res.status} on ${path}${detail ? `: ${detail}` : ""}`);
  }
  return res.json();
}

const post = (path, body) => http(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });

const real = {
  getProducts: () => http("/api/products"),
  postEvent: (body) => post("/api/events", body),
  simulateSession: (body) => post("/api/simulate/session", body),
  simulateBot: () => post("/api/simulate/bot"),
  getEvents: ({ limit = 50 } = {}) => http(`/api/events?limit=${limit}`),
  getFunnel: () => http("/api/analytics/funnel"),
  getTopBrands: () => http("/api/analytics/top-brands"),
  getPeakHours: () => http("/api/analytics/peak-hours"),
  getSummary: () => http("/api/analytics/summary"),
  startSync: () => post("/api/pipeline/sync"),
  getRun: (id) => http(`/api/pipeline/runs/${id}`),
  getLatestRun: () => http("/api/pipeline/latest"),
  getScore: (sessionId) => http(`/api/sessions/${encodeURIComponent(sessionId)}/score`),
  getSegment: (userId) => http(`/api/users/${userId}/segment`),

  // Plain WebSocket (not STOMP) at /ws/scores
  subscribeScores(cb) {
    let ws;
    let retry;
    let closed = false;
    const connect = () => {
      try {
        ws = new WebSocket(BASE_URL.replace(/^http/, "ws") + "/ws/scores");
        ws.onmessage = (e) => {
          try {
            cb(JSON.parse(e.data));
          } catch {
            /* ignore malformed message */
          }
        };
        ws.onclose = () => {
          if (!closed) retry = setTimeout(connect, 5000);
        };
      } catch {
        /* WebSocket not available, polling still works */
      }
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      ws?.close();
    };
  },
};

export const api = IS_MOCK ? mock : real;
