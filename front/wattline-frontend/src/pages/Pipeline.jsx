import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { api, IS_MOCK } from "../lib/api";
import { useApp } from "../state/AppState";
import { usePoll } from "../lib/usePoll";
import { num } from "../lib/format";
import SampleGrid, { DiffLegend } from "../components/SampleGrid";

const STAGES = [
  { key: "mysql", name: "MySQL", where: "Docker on the PC", unit: "new rows", does: "The shop's own database. Every click lands here as one row, exactly as the shop wrote it. The pipeline takes only the rows added since the last sync." },
  { key: "sqoop", name: "Sqoop", where: "VM → HDFS", unit: "rows imported", does: "Copies the new rows from MySQL into HDFS (/data/raw/events) and tidies the format: removes the UTC suffix, adds the date and hour, drops rows without a valid price." },
  { key: "pig", name: "Pig", where: "VM, reads HDFS", unit: "rows kept", does: "Cleans the content: removes invalid rows, duplicates and bot sessions (more than 500 events), fills missing brands and categories with 'unknown', splits the category into two levels." },
  { key: "hive", name: "Hive", where: "VM warehouse", unit: "rows appended", does: "Appends the clean events to a Parquet table partitioned by day, then rebuilds the analytics and turns many events into one row per session, which is what the model reads." },
  { key: "spark", name: "Spark", where: "VM", unit: "sessions scored", does: "Will score each session with the trained purchase-intent model and assign customers to a segment (next step of the project)." },
];

const secs = (ms) => (ms == null ? "" : ms >= 60000 ? `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s` : `${(ms / 1000).toFixed(1)} s`);
const dot = {
  running: "pulse-dot bg-signal",
  done: "bg-ok",
  failed: "bg-cut-ink",
  skipped: "bg-line",
};
const statusText = (st, unit, nothingNew) =>
  nothingNew ? "No new rows"
    : st.status === "idle" ? "Waiting"
    : st.status === "running" ? "Running"
    : st.status === "failed" ? "Failed"
    : st.status === "skipped" ? "Not run yet"
    : `${unit}, ${secs(st.durationMs)}`;

function HueQueries({ hive }) {
  const [copied, setCopied] = useState(null);
  const ids = (hive?.sampleBefore ?? []).map((r) => r.id).filter(Boolean);
  const sessions = [...new Set((hive?.sampleAfter ?? []).map((r) => r.user_session).filter(Boolean))];
  if (!ids.length) return null;
  const queries = [
    `SELECT * FROM shop.events_clean WHERE id IN (${ids.join(", ")});`,
    sessions.length ? `SELECT * FROM shop.session_features WHERE user_session IN (${sessions.map((s) => `'${s}'`).join(", ")});` : null,
    `SELECT event_date, COUNT(*) FROM shop.events_clean GROUP BY event_date;`,
    `SELECT * FROM shop.funnel;`,
  ].filter(Boolean);
  const copy = async (q, i) => {
    try {
      await navigator.clipboard.writeText(q);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard blocked: the text can still be selected by hand */
    }
  };
  return (
    <div className="mt-6 border-2 border-ink bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Check it yourself in Hive (Hue)</h3>
        <a href="http://localhost:8888/hue/editor/?type=hive" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-signal underline underline-offset-2">
          Open Hue <ExternalLink size={14} />
        </a>
      </div>
      <p className="mt-1 text-sm text-ink-soft">Log in as cloudera / cloudera, open the Hive editor and run these queries on the rows shown above.</p>
      <ul className="mt-3 space-y-2">
        {queries.map((q, i) => (
          <li key={i} className="flex items-start gap-2">
            <code className="block flex-1 overflow-x-auto whitespace-pre bg-chalk px-3 py-2 font-data text-[12px]">{q}</code>
            <button onClick={() => copy(q, i)} className="flex shrink-0 items-center gap-1 border border-line px-2 py-2 text-xs hover:border-ink" aria-label="Copy query">
              <Copy size={13} /> {copied === i ? "Copied" : "Copy"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Pipeline() {
  const { toast, userId } = useApp();
  const [run, setRun] = useState(null);
  const [starting, setStarting] = useState(false);
  const [selected, setSelected] = useState("mysql");
  const [manual, setManual] = useState(false);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(Date.now());
  const timer = useRef(null);

  const { data: latest } = usePoll(() => api.getEvents({ limit: 8 }), 2500);

  const follow = useCallback((runId) => {
    clearInterval(timer.current);
    const tick = async () => {
      try {
        const r = await api.getRun(runId);
        setRun(r);
        if (r.status !== "running") clearInterval(timer.current);
      } catch (e) {
        setError(e);
        clearInterval(timer.current);
      }
    };
    tick();
    timer.current = setInterval(tick, 1000);
  }, []);

  // show the last run when the page opens (and keep following it if it is still running)
  useEffect(() => {
    api.getLatestRun().then((r) => {
      setRun(r);
      if (r.status === "running") follow(r.runId);
    }).catch(() => {});
    return () => clearInterval(timer.current);
  }, [follow]);

  useEffect(() => {
    if (run?.status !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [run?.status]);

  const startSync = async () => {
    setStarting(true);
    setError(null);
    setManual(false);
    try {
      const { runId } = await api.startSync();
      follow(runId);
    } catch (e) {
      setError(e);
    } finally {
      setStarting(false);
    }
  };

  // follow the stage that is running, unless the visitor picked one by hand
  useEffect(() => {
    if (!run || manual) return;
    const active = run.stages.find((s) => s.status === "running" || s.status === "failed");
    const lastDone = [...run.stages].reverse().find((s) => s.status === "done");
    const target = active ?? lastDone;
    if (target) setSelected(target.name.toLowerCase());
  }, [run, manual]);

  const simulate = async (kind) => {
    try {
      if (kind === "session") {
        const rows = await api.simulateSession({ userId: Number(userId) });
        toast("Customer session added", `${rows.length} rows saved in MySQL`);
      } else {
        const r = await api.simulateBot();
        toast("Bot session added", `${r.count} events in session ${r.sessionId.slice(0, 8)}…`);
      }
    } catch (e) {
      toast("Could not add the events", e.message, "error");
    }
  };

  const byKey = Object.fromEntries((run?.stages ?? []).map((s) => [s.name.toLowerCase(), s]));
  const running = run?.status === "running";
  const maxRows = Math.max(1, ...["mysql", "sqoop", "pig"].map((k) => byKey[k]?.rowsIn ?? 0));
  const current = byKey[selected];
  const meta = STAGES.find((s) => s.key === selected);
  const started = run?.startedAt ? Date.parse(run.startedAt) : null;
  const ended = run?.finishedAt ? Date.parse(run.finishedAt) : null;
  const elapsed = started ? (ended ?? now) - started : null;
  const nothingNew = run?.status === "done" && run?.newRows === 0;

  return (
    <main className="mx-auto max-w-[1240px] px-5 py-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-signal">Behind the shop · batch layer</p>
          <h1 className="wide text-4xl font-extrabold tracking-tight">Follow your clicks through the pipeline</h1>
          <p className="mt-2 max-w-[70ch] text-ink-soft">
            Every click in the shop is a row in MySQL. <b>Run sync</b> starts a real cycle on the Cloudera VM:
            Sqoop imports the new rows into HDFS, Pig cleans them, Hive stores them and rebuilds the analytics.
            Open each layer to compare the same rows before and after it.
          </p>
        </div>
        <button onClick={startSync} disabled={starting || running} className="bg-tag px-8 py-4 text-lg font-extrabold hover:bg-tag-deep disabled:opacity-60">
          {running ? `Sync running… ${secs(elapsed)}` : "Run sync"}
        </button>
      </div>

      <p className="mt-4 text-sm text-ink-soft">
        Test data:{" "}
        <button onClick={() => simulate("session")} className="font-semibold text-ink underline underline-offset-2">add a customer session</button>
        {" "}(view, view, cart, purchase) or{" "}
        <button onClick={() => simulate("bot")} className="font-semibold text-ink underline underline-offset-2">add a bot with 600 events</button>
        {" "}to see Pig remove it. {IS_MOCK && <b>Demo mode: the pipeline is simulated in the browser.</b>}
      </p>

      {(error || run?.status === "failed") && (
        <div className="mt-6 border-2 border-cut-ink bg-cut p-4 text-sm text-cut-ink">
          <span className="font-semibold">The sync failed.</span> {error?.message ?? run?.error}
          {run?.log?.length > 0 && (
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap bg-white/60 p-2 font-data text-[11px] text-ink">{run.log.join("\n")}</pre>
          )}
        </div>
      )}

      {nothingNew && (
        <div className="mt-6 border-2 border-ink bg-tag/30 p-4 text-sm">
          <span className="font-semibold">Nothing new to sync.</span> Every row in MySQL was already imported by an
          earlier sync, so each layer had 0 rows to process. Browse the shop (or add a customer session above),
          then click <b>Run sync</b> again.
        </div>
      )}
      {!run && !IS_MOCK && (
        <p className="mt-6 text-sm text-ink-soft">No sync since the backend started. Click <b>Run sync</b> to start one.</p>
      )}

      <ol className="mt-8 grid border-y-2 border-ink md:grid-cols-5">
        {STAGES.map((s, i) => {
          const st = byKey[s.key] ?? { status: "idle" };
          const active = selected === s.key;
          const out = st.rowsOut;
          return (
            <li key={s.key} className={i ? "md:border-l md:border-line" : ""}>
              <button
                onClick={() => { setSelected(s.key); setManual(true); }}
                aria-pressed={active}
                className={`block w-full px-4 pb-4 pt-3 text-left ${active ? "bg-panel" : "hover:bg-white/50"}`}
              >
                <div className="flex items-center gap-2">
                  <span className="semiwide text-lg font-bold">{s.name}</span>
                  {dot[st.status] && <span className={`h-2.5 w-2.5 rounded-full ${dot[st.status]}`} aria-label={st.status} />}
                </div>
                <div className="text-[11px] text-ink-soft">{s.where}</div>
                <div className="mt-2 wide text-3xl font-extrabold leading-none">{st.status === "skipped" ? "–" : num(out)}</div>
                <div className="mt-1 text-xs text-ink-soft">{statusText(st, s.unit, nothingNew)}</div>
                <div className="mt-3 h-1.5 bg-line">
                  {i < 3 && out != null && <div className="h-full bg-ink" style={{ width: `${(out / maxRows) * 100}%` }} />}
                </div>
              </button>
              <div className={`h-1 ${active ? "bg-tag" : ""}`} />
            </li>
          );
        })}
      </ol>

      {run && (
        <p className="mt-3 text-sm text-ink-soft">
          Run {run.runId}{run.newRows != null ? ` · ${num(run.newRows)} new rows` : ""} ·{" "}
          {run.status === "done" ? `finished in ${secs(elapsed)}` : run.status === "failed" ? "failed" : `running for ${secs(elapsed)}`}
        </p>
      )}

      <section className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,330px)_1fr]" aria-live="polite">
        <div>
          <h2 className="wide text-2xl font-extrabold">{meta.name}</h2>
          <p className="mt-2 text-ink-soft">{meta.does}</p>
          {current && ["done", "failed", "skipped"].includes(current.status) && (
            <>
              {current.status === "done" && (
                <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-line py-3">
                  <div><dt className="text-xs text-ink-soft">In</dt><dd className="text-xl font-bold">{num(current.rowsIn)}</dd></div>
                  <div><dt className="text-xs text-ink-soft">Out</dt><dd className="text-xl font-bold">{num(current.rowsOut)}</dd></div>
                  <div><dt className="text-xs text-ink-soft">Time</dt><dd className="text-xl font-bold">{secs(current.durationMs)}</dd></div>
                </dl>
              )}
              {current.notes?.length > 0 && (
                <ul className="mt-4 space-y-2 text-sm">
                  {current.notes.map((n, i) => (
                    <li key={i} className={`border-l-4 pl-3 ${current.status === "failed" ? "border-cut-ink" : "border-tag"}`}>{n}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {!current && <p className="mt-5 text-sm text-ink-soft">Run a sync to see what this layer does.</p>}
          {current && ["idle", "running"].includes(current.status) && (
            <p className="mt-5 text-sm text-ink-soft">
              {current.status === "running" ? "This layer is working on the VM. Its result appears here when it finishes." : "This layer is waiting for the one before it."}
            </p>
          )}
        </div>

        <div className="min-w-0 space-y-5">
          <div>
            <h3 className="mb-2 font-bold">Before this layer</h3>
            <SampleGrid rows={current?.sampleBefore ?? []} other={current?.sampleAfter ?? []} side="before" />
          </div>
          <div>
            <h3 className="mb-2 font-bold">After this layer</h3>
            <SampleGrid rows={current?.sampleAfter ?? []} other={current?.sampleBefore ?? []} side="after" />
          </div>
          <DiffLegend />
          {selected === "hive" && current?.status === "done" && <HueQueries hive={current} />}
        </div>
      </section>

      <section className="mt-12 border-t-2 border-ink pt-4">
        <h2 className="semiwide text-xl font-bold">Latest rows in MySQL</h2>
        <p className="mb-3 mt-1 max-w-[70ch] text-sm text-ink-soft">Clicks in the shop show up here straight away. Sqoop picks them up on the next sync.</p>
        {latest?.length ? (
          <div className="overflow-x-auto border border-line bg-panel">
            <table className="w-full border-collapse font-data text-[12px]">
              <thead>
                <tr className="border-b border-line text-left text-ink-soft">
                  {["id", "event_time", "event_type", "product_id", "brand", "price", "user_session"].map((c) => (
                    <th key={c} className="whitespace-nowrap px-2.5 py-1.5 font-medium">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {latest.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0">
                    <td className="px-2.5 py-1.5">{r.id}</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">{r.eventTime ?? r.event_time}</td>
                    <td className="px-2.5 py-1.5">{r.eventType ?? r.event_type}</td>
                    <td className="px-2.5 py-1.5">{r.productId ?? r.product_id}</td>
                    <td className="px-2.5 py-1.5">{r.brand || <span className="italic text-ink-soft">empty</span>}</td>
                    <td className="px-2.5 py-1.5">{r.price}</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">{r.userSession ?? r.user_session}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border border-dashed border-line px-4 py-6 text-sm text-ink-soft">The events table is empty. Open a product in the shop, or add a customer session above.</p>
        )}
      </section>
    </main>
  );
}
