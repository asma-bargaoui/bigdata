import { useApp } from "../state/AppState";

export default function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="fixed bottom-4 left-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast-in border-l-4 px-4 py-2.5 text-sm text-white shadow-lg ${
            t.kind === "error" ? "border-cut-ink bg-cut-ink" : "border-tag bg-ink"
          }`}
        >
          <div className="font-semibold">{t.title}</div>
          {t.detail && <div className="text-xs text-white/70">{t.detail}</div>}
        </div>
      ))}
    </div>
  );
}
