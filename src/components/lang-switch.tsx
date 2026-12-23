"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const path = usePathname() ?? "/ky";
  const current = path.split("/")[1];
  const swap = (l: string) => `/${l}${path.slice(current.length + 1)}`;
  const base = dark ? "bg-white/15" : "bg-blue-soft";
  return (
    <div className={`flex rounded-full p-1 text-sm font-semibold ${base}`} role="group" aria-label="Тил / Язык">
      {(["ky", "ru"] as const).map((l) => (
        <Link
          key={l}
          href={swap(l)}
          onClick={() => {
            document.cookie = `j2lang=${l};path=/;max-age=31536000;samesite=lax`;
          }}
          aria-current={l === current ? "true" : undefined}
          className={`rounded-full px-3.5 py-2 uppercase ${
            l === current ? (dark ? "bg-white text-blue" : "bg-blue text-white") : dark ? "text-white" : "text-blue"
          }`}
        >
          {l === "ky" ? "KG" : "RU"}
        </Link>
      ))}
    </div>
  );
}
