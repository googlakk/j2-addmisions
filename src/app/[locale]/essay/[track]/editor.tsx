"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveEssayDraft, submitEssayAction } from "@/lib/actions/essay";
import { countWords, ESSAY_MAX_CHARS } from "@/lib/essay-text";
import { fmt } from "@/lib/i18n/fmt";
import type { Dict } from "@/lib/i18n";
import { Button, Card } from "@/components/ui";

const SAVE_DELAY_MS = 1200;
const RETRY_MS = 5000;
type Status = "idle" | "dirty" | "saving" | "saved" | "offline";

/** Plain-text editor: saves the draft by itself, sends the final version after a confirmation. */
export function EssayEditor({ track, initial, min, max, t }: { track: string; initial: string; min: number | null; max: number | null; t: Dict["essay"] }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const latest = useRef(initial);
  const saved = useRef(initial);
  const busy = useRef(false);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const errorText = useCallback(
    (reason: string) => fmt((t.errors as Record<string, string>)[reason] ?? (t.blocks as Record<string, string>)[reason] ?? t.errors.unknown, { min: min ?? 1, max: max ?? 0 }),
    [t, min, max],
  );

  // One request at a time, always with the newest text, so an older draft never lands last.
  const save = useCallback(async function run(): Promise<void> {
    if (busy.current || stopped.current || latest.current === saved.current) return;
    busy.current = true;
    setStatus("saving");
    const content = latest.current;
    let retryIn: number | null = null;
    try {
      const res = await saveEssayDraft(track, content);
      if (res.ok) {
        saved.current = content;
        setStatus(latest.current === content ? "saved" : "dirty");
        if (latest.current !== content) retryIn = SAVE_DELAY_MS;
      } else {
        stopped.current = true;
        setStatus("dirty");
        setError(errorText(res.reason));
      }
    } catch {
      setStatus("offline");
      retryIn = RETRY_MS;
    }
    busy.current = false;
    if (retryIn !== null) {
      clearTimeout(timer.current);
      timer.current = setTimeout(run, retryIn);
    }
  }, [track, errorText]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current !== saved.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      clearTimeout(timer.current);
    };
  }, []);

  const change = (v: string) => {
    setText(v);
    latest.current = v;
    stopped.current = false;
    setError(null);
    setConfirming(false);
    setStatus("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_DELAY_MS);
  };

  const words = countWords(text);
  const outOfRange = words < (min ?? 1) ? "too_few_words" : max && words > max ? "too_many_words" : null;

  const ask = () => {
    if (outOfRange) setError(errorText(outOfRange));
    else setConfirming(true);
  };

  const send = async () => {
    setSending(true);
    clearTimeout(timer.current);
    try {
      const res = await submitEssayAction(track, latest.current);
      if (res.ok) {
        saved.current = latest.current;
        stopped.current = true;
        router.refresh();
        return;
      }
      setError(errorText(res.reason));
    } catch {
      setError(t.errors.network);
    }
    setConfirming(false);
    setSending(false);
  };

  const statusText = { idle: "", dirty: "", saving: t.saving, saved: t.saved, offline: t.offline }[status];

  return (
    <Card>
      <label htmlFor="essay" className="text-sm font-semibold">{t.yourText}</label>
      <textarea
        id="essay"
        value={text}
        onChange={(e) => change(e.target.value)}
        disabled={sending}
        maxLength={ESSAY_MAX_CHARS}
        aria-describedby="essay-status"
        placeholder={t.placeholder}
        className="mt-2 block min-h-[50dvh] w-full resize-y rounded-2xl border border-line bg-white p-4 text-lg leading-relaxed outline-none transition focus:border-blue focus:ring-4 focus:ring-blue/15"
      />
      <div id="essay-status" className="mt-3 flex min-h-6 flex-wrap justify-between gap-2 text-sm">
        <span className="font-semibold tabular-nums">{fmt(t.words, { n: words })}</span>
        <span role="status" className={status === "offline" ? "font-semibold text-bad" : "text-muted"}>{statusText}</span>
      </div>
      {error && <p role="alert" className="mt-2 font-medium text-bad">{error}</p>}
      {confirming ? (
        <div className="mt-4 rounded-2xl bg-orange-soft p-4">
          <p className="font-semibold">{t.confirm}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="accent" onClick={send} disabled={sending}>{t.yes}</Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={sending}>{t.no}</Button>
          </div>
        </div>
      ) : (
        <Button variant="accent" onClick={ask} className="mt-4 w-full sm:w-auto">{t.submit}</Button>
      )}
    </Card>
  );
}
