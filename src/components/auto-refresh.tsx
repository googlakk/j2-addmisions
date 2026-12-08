"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-renders the server page every `seconds`, so management sees live numbers. */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<string>("");
  useEffect(() => {
    setAt(new Date().toLocaleTimeString("ru-RU"));
    const id = setInterval(() => {
      router.refresh();
      setAt(new Date().toLocaleTimeString("ru-RU"));
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return <span className="text-sm text-muted">Обновлено {at} · каждые {seconds} с</span>;
}
