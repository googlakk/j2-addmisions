import type { ReactNode } from "react";

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em]">{children}</h1>
      {aside}
    </div>
  );
}

export function Panel({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-5 sm:p-6 ${className}`}>
      {title && <h2 className="mb-4 text-lg font-bold">{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, accent = false }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className={`rounded-3xl p-5 ${accent ? "bg-blue text-white" : "bg-white"}`}>
      <div className={`text-sm ${accent ? "text-white/75" : "text-muted"}`}>{label}</div>
      <div className="mt-2 text-4xl font-extrabold tracking-[-0.04em] tabular-nums">{value}</div>
      {sub && <div className={`mt-1 text-sm ${accent ? "text-white/80" : "text-muted"}`}>{sub}</div>}
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap border-b border-line px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-line/60 [&_td]:px-3 [&_td]:py-2.5">{children}</tbody>
      </table>
    </div>
  );
}

/** Horizontal bars as HTML rows, value in its own column. */
export function Bars({ rows }: { rows: { label: string; value: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="grid grid-cols-[minmax(90px,max-content)_1fr_auto] items-center gap-x-3 gap-y-2 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <span className="truncate">{r.label}</span>
          <span className="h-3 rounded-full bg-blue-soft">
            <span className="block h-3 rounded-full bg-blue" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="whitespace-nowrap text-right font-semibold tabular-nums">
            {r.value}
            {r.sub && <span className="ml-1 font-normal text-muted">{r.sub}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

export const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bishkek" }).format(new Date(d)) : "—";
