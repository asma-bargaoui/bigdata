import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useApp } from "../state/AppState";
import { usePoll } from "../lib/usePoll";
import { num } from "../lib/format";
import SampleGrid, { DiffLegend } from "../components/SampleGrid";

const STAGES = [
  { key: "mysql", name: "MySQL", unit: "rows", does: "The shop's own database. Every click lands here as one row, exactly as the shop wrote it." },
  { key: "sqoop", name: "Sqoop", unit: "rows", does: "Copies the new rows into HDFS and tidies the format: removes the UTC suffix, adds the date and hour, and drops rows without a valid price." },
  { key: "pig", name: "Pig", unit: "rows", does: "Cleans the content: removes duplicates and bot sessions, fills in missing brands, and splits the category into levels." },
  { key: "hive", name: "Hive", unit: "rows appended", does: "Stores the events by day and turns many rows into one row per session, which is what the model reads." },
  { key: "spark", name: "Spark", unit: "sessions scored", does: "Scores each session with the trained model and assigns the customer to a segment." },
];

const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;

export default function Pipeline() {
  const { toast, userId } = useApp();
  const [run, setRun] = useState(null);
  const [runId, setRunId] = useState(null);
  const [starting, setStarting] = useState(false);
  const [selected, setSelected] = useState("mysql");
  const [manual, setManual] = useState(false);
  const [error, setError] = useState(null);
  const timer = useRef(null);

  const { data: latest } = usePoll(() => api.getEvents({ limit: 8 }), 2500);

  useEffect(() => () => clearInterval(timer.current), []);

  const startSync = async () => {
    setStarting(true);
    setError(null);
    setManual(false);
    clearInterval(timer.current);
    try {
      const { runId } = await api.startSync();
      setRunId(runId);
      const tick = async () => {
        try {
          const r = await api.getRun(runId);
          setRun(r);
          if (r.status === "done") clearInterval(timer.current);
        } catch (e) {
          setError(e);
          clearInterval(timer.current);
        }
      };
      await tick();
      timer.current = setInterval(tick, 700);
    } catch (e) {
      setError(e);
    } finally {
      setStarting(false);
    }
  };

  // follow the stage that is running, unless the visitor picked one by hand
  useEffect(() => {
    if (!run || manual) return;
    const running = run.stages.find((s) => s.status === "running");
    const lastDone = [...run.stages].reverse().find((s) => s.status === "done");
    const target = running ?? lastDone;
    if (target) setSelected(target.name.toLowerCase());
  }, [run, manual]);

  const simulate = async (kind) => {
    try {
      if (kind === "session") {
        const rows = await api.simulateSession({ userId: Number(userId) });
        toast("Customer session added", `${rows.length} rows saved in MySQL`);
      } else {
        const r = await api.simulateBot();
        toast("Bot session added", `${r.count} events in ${r.sessionId}`);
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
  const finishedMs = run?.status === "done" ? run.stages.reduce((a, s) => a + (s.durationMs ?? 0), 0) : null;

  return (
    <main className="mx-auto max-w-[1180px] px-5 py-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <h1 className="wide text-4xl font-extrabold tracking-tight">Follow your data through the pipeline</h1>
          <p className="mt-2 max-w-[62ch] text-ink-soft">
            Every click in the shop is a row in MySQL. Run a sync, then open each layer to compare the same rows
            before and after it did its work.
          </p>
        </div>
        <button
          onClick={startSync}
          disabled={starting || running}
          className="bg-tag px-8 py-4 text-lg font-extrabold hover:bg-tag-deep disabled:opacity-60"
        >
          {running ? "Sync running" : "Run sync"}
        </button>
      </div>

      <p className="mt-4 text-sm text-ink-soft">
        No events yet?{" "}
        <button onClick={() => simulate("session")} className="font-semibold text-ink underline underline-offset-2">Add a customer session</button>
        {" "}or{" "}
        <button onClick={() => simulate("bot")} className="font-semibold text-ink underline underline-offset-2">add a bot with 600 events</button>
        {" "}to see Pig remove it.
      </p>

      {error && (
        <div className="mt-6 border-2 border-cut-ink bg-cut p-4 text-sm text-cut-ink">
          <span className="font-semibold">The sync failed.</span> {error.message}
        </div>
      )}

      {/* the five layers, with the row count each one hands to the next */}
      <ol className="mt-8 grid border-y-2 border-ink md:grid-cols-5">
        {STAGES.map((s, i) => {
          const st = byKey[s.key];
          const status = st?.status ?? "idle";
          const active = selected === s.key;
          const out = st?.rowsOut;
          return (
            <li key={s.key} className={i ? "md:border-l md:border-line" : ""}>
              <button
                onClick={() => { setSelected(s.key); setManual(true); }}
                aria-pressed={active}
                className={`block w-full px-4 pb-4 pt-3 text-left ${active ? "bg-panel" : "hover:bg-white/50"}`}
              >
                <div className="flex items-center gap-2">
                  <span className="semiwide text-lg font-bold">{s.name}</span>
                  {status === "running" && <span className="pulse-dot h-2.5 w-2.5 rounded-full bg-signal" aria-label="Running" />}
                  {status === "done" && <span className="h-2.5 w-2.5 rounded-full bg-ok" aria-label="Done" />}
                </div>
                <div className="mt-2 wide text-3xl font-extrabold leading-none">{num(out)}</div>
                <div className="mt-1 text-xs text-ink-soft">
                  {status === "idle" ? "Waiting" : status === "running" ? "Running" : `${s.unit}, ${secs(st.durationMs)}`}
                </div>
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
          {run.status === "done"
            ? `Run ${runId} finished in ${secs(finishedMs)}.`
            : `Run ${runId} is in progress.`}
        </p>
      )}

      <section className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,320px)_1fr]" aria-live="polite">
        <div>
          <h2 className="wide text-2xl font-extrabold">{meta.name}</h2>
          <p className="mt-2 text-ink-soft">{meta.does}</p>
          {current?.status === "done" && (
            <>
              <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-line py-3">
                <div><dt className="text-xs text-ink-soft">In</dt><dd className="text-xl font-bold">{num(current.rowsIn)}</dd></div>
                <div><dt className="text-xs text-ink-soft">Out</dt><dd className="text-xl font-bold">{num(current.rowsOut)}</dd></div>
                <div><dt className="text-xs text-ink-soft">Time</dt><dd className="text-xl font-bold">{secs(current.durationMs)}</dd></div>
              </dl>
              {current.notes?.length > 0 && (
                <ul className="mt-4 space-y-2 text-sm">
                  {current.notes.map((n, i) => (
                    <li key={i} className="border-l-4 border-tag pl-3">{n}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {!current && <p className="mt-5 text-sm text-ink-soft">Run a sync to see what this layer does.</p>}
          {current && current.status !== "done" && (
            <p className="mt-5 text-sm text-ink-soft">{current.status === "running" ? "This layer is working. Its result appears here when it finishes." : "This layer is waiting for the one before it."}</p>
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
        </div>
      </section>

      <section className="mt-12 border-t-2 border-ink pt-4">
        <h2 className="semiwide text-xl font-bold">Latest rows in MySQL</h2>
        <p className="mb-3 mt-1 max-w-[70ch] text-sm text-ink-soft">
          Clicks in the shop show up here straight away. Sqoop picks them up on the next sync.
        </p>
        {latest?.length ? (
          <div className="overflow-x-auto border border-line bg-panel">
            <table className="w-full border-collapse font-data text-[12px]">
              <thead>
                <tr className="border-b border-line text-left text-ink-soft">
                  {["id", "eventTime", "eventType", "productId", "brand", "price", "userSession"].map((c) => (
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
          <p className="border border-dashed border-line px-4 py-6 text-sm text-ink-soft">
            The events table is empty. Open a product in the shop, or add a customer session above.
          </p>
        )}
      </section>
    </main>
  );
}
