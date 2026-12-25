import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "accent" | "ghost" | "light";
const variants: Record<Variant, string> = {
  primary: "bg-blue text-white hover:bg-blue-deep",
  accent: "bg-orange text-white hover:brightness-95",
  ghost: "border border-line text-ink hover:border-blue hover:text-blue",
  light: "bg-white text-ink hover:bg-blue-soft",
};

export function buttonClass(variant: Variant = "primary", extra = "") {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold transition disabled:opacity-50 disabled:pointer-events-none ${variants[variant]} ${extra}`;
}

export function Button({ variant = "primary", className = "", ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button {...p} className={buttonClass(variant, className)} />;
}

export function Card({ className = "", ...p }: ComponentProps<"div">) {
  // Two bg-* classes on one element are resolved by stylesheet order, so add the default only when none is given.
  const bg = /(^|\s)bg-/.test(className) ? "" : "bg-white";
  return <div {...p} className={`rounded-[var(--radius-card)] ${bg} p-6 ${className}`} />;
}

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && !error && <span className="text-sm text-muted">{hint}</span>}
      {error && <span className="text-sm font-medium text-bad" role="alert">{error}</span>}
    </label>
  );
}

export const inputClass =
  "min-h-12 w-full rounded-2xl border border-line bg-white px-4 text-base outline-none transition focus:border-blue focus:ring-4 focus:ring-blue/15 aria-[invalid=true]:border-bad";

export function Pill({ tone = "blue", children }: { tone?: "blue" | "ok" | "orange" | "muted"; children: ReactNode }) {
  const tones = {
    blue: "bg-blue-soft text-blue",
    ok: "bg-ok-soft text-ok",
    orange: "bg-orange-soft text-orange",
    muted: "bg-gray-100 text-muted",
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${tones[tone]}`}>{children}</span>;
}
