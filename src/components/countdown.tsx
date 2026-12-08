"use client";

import { useEffect, useState } from "react";

/** Counts down to `target`, correcting the device clock with the server time. */
export function Countdown({ target, serverNow, labels }: { target: string; serverNow: string; labels: { days: string } }) {
  const [skew] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now() + skew);
    const id = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(id);
  }, [skew]);
  const ms = Math.max(0, new Date(target).getTime() - (now ?? new Date(serverNow).getTime()));
  const d = Math.floor(ms / 86400_000);
  const h = Math.floor((ms % 86400_000) / 3600_000);
  const m = Math.floor((ms % 3600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="flex items-baseline gap-2 tabular-nums" aria-live="off">
      <span className="text-6xl font-extrabold leading-none tracking-[-0.05em]">{d}</span>
      <span className="text-base font-semibold">
        {labels.days} {pad(h)}:{pad(m)}:{pad(s)}
      </span>
    </div>
  );
}
