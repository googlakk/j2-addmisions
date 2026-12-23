"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AttemptView } from "@/lib/testing/attempts";
import type { AnswerResponse } from "@/db/schema";
import type { Dict } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/fmt";
import { Button, buttonClass, inputClass } from "@/components/ui";

type SaveState = "idle" | "saving" | "saved" | "offline";
type Pending = Record<string, AnswerResponse>;

const queueKey = (id: string) => `j2q:${id}`;
const readQueue = (id: string): Pending => {
  try {
    return JSON.parse(localStorage.getItem(queueKey(id)) ?? "{}");
  } catch {
    return {};
  }
};
const writeQueue = (id: string, q: Pending) => {
  try {
    localStorage.setItem(queueKey(id), JSON.stringify(q));
  } catch {}
};

export function Runner({ attemptId, locale, t, initial }: { attemptId: string; locale: string; t: Dict["test"]; initial: AttemptView }) {
  const [view, setView] = useState(initial);
  const [skew, setSkew] = useState(() => new Date(initial.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [idx, setIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, AnswerResponse>>(initial.responses);
  const [save, setSave] = useState<SaveState>("idle");
  const [confirm, setConfirm] = useState<null | "next" | "finish">(null);
  const [focusWarn, setFocusWarn] = useState(false);
  const [kicked, setKicked] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/attempts/${attemptId}`, { cache: "no-store" });
    if (r.status === 401) return setKicked(true);
    if (!r.ok) return;
    const v: AttemptView = await r.json();
    setSkew(new Date(v.serverNow).getTime() - Date.now());
    setView((prev) => {
      if (prev.sectionIndex !== v.sectionIndex) setIdx(0);
      return v;
    });
    setResponses((prev) => ({ ...v.responses, ...readQueue(attemptId), ...(v.sectionIndex === view.sectionIndex ? prev : {}) }));
  }, [attemptId, view.sectionIndex]);

  /** Sends every queued answer. Answers wait in localStorage while the network is down. */
  const flush = useCallback(async () => {
    if (busy.current) return;
    const q = readQueue(attemptId);
    const ids = Object.keys(q);
    if (!ids.length) return;
    busy.current = true;
    setSave("saving");
    try {
      for (const questionId of ids) {
        const r = await fetch(`/api/attempts/${attemptId}/answer`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ questionId, response: q[questionId] }),
        });
        if (r.status === 401) {
          setKicked(true);
          return;
        }
        const rest = readQueue(attemptId);
        if (JSON.stringify(rest[questionId]) === JSON.stringify(q[questionId])) delete rest[questionId];
        writeQueue(attemptId, rest);
        if (r.status === 409) await load();
      }
      setSave("saved");
    } catch {
      setSave("offline");
    } finally {
      busy.current = false;
    }
  }, [attemptId, load]);

  const answer = (questionId: string, response: AnswerResponse) => {
    setResponses((r) => ({ ...r, [questionId]: response }));
    writeQueue(attemptId, { ...readQueue(attemptId), [questionId]: response });
    void flush();
  };

  // Clock, retries and periodic sync with the server.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const retry = setInterval(() => void flush(), 5000);
    const sync = setInterval(() => void load(), 30000);
    const online = () => void flush();
    window.addEventListener("online", online);
    return () => {
      clearInterval(tick);
      clearInterval(retry);
      clearInterval(sync);
      window.removeEventListener("online", online);
    };
  }, [flush, load]);

  // Leaving the tab is recorded; the participant sees a warning.
  useEffect(() => {
    if (view.status !== "in_progress" || view.kind !== "main") return;
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        setFocusWarn(true);
        navigator.sendBeacon?.(`/api/attempts/${attemptId}/focus`) || void fetch(`/api/attempts/${attemptId}/focus`, { method: "POST", keepalive: true });
      }
    };
    const block = (e: Event) => e.preventDefault();
    document.addEventListener("visibilitychange", onHide);
    document.addEventListener("copy", block);
    document.addEventListener("contextmenu", block);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("copy", block);
      document.removeEventListener("contextmenu", block);
    };
  }, [attemptId, view.status, view.kind]);

  const serverNow = now + skew;
  const sectionLeft = Math.max(0, new Date(view.sectionDeadlineAt).getTime() - serverNow);
  const timeUp = view.status === "in_progress" && sectionLeft <= 0;
  useEffect(() => {
    if (timeUp) void flush().then(load);
  }, [timeUp, flush, load]);

  const advance = async (kind: "next" | "finish") => {
    setConfirm(null);
    await flush();
    await fetch(`/api/attempts/${attemptId}/${kind === "next" ? "next" : "submit"}`, { method: "POST" });
    await load();
  };

  const q = view.questions[idx];
  const answered = useMemo(() => new Set(Object.keys(responses)), [responses]);
  const isLast = view.sectionIndex >= view.sectionCount - 1;

  if (kicked) {
    return (
      <Centered>
        <p className="text-lg">{locale === "ru" ? "Вход выполнен с другого устройства. Этот сеанс закрыт." : "Башка түзмөктөн кирүү болду. Бул сеанс жабылды."}</p>
        <Link href={`/${locale}/login?next=/${locale}/test/${attemptId}`} className={buttonClass("primary")}>{locale === "ru" ? "Войти снова" : "Кайра кирүү"}</Link>
      </Centered>
    );
  }

  if (view.status !== "in_progress") {
    const main = view.kind === "main";
    return (
      <Centered>
        <div className="text-[clamp(44px,9vw,88px)] font-extrabold leading-[0.95] tracking-[-0.05em] text-blue">{main ? t.doneTitle : t.practiceDone}</div>
        {main ? <p className="max-w-[520px] text-lg text-muted">{t.doneText}</p> : <p className="text-2xl font-bold">{fmt(t.score, { score: view.score ?? 0, max: view.maxScore ?? 0 })}</p>}
        <div className="flex flex-wrap justify-center gap-3">
          {main && <Link href={`/${locale}/second-round`} className={buttonClass("accent")}>{locale === "ru" ? "Как проходит второй тур" : "Экинчи тур кантип өтөт"} →</Link>}
          <Link href={`/${locale}/cabinet`} className={buttonClass("ghost")}>{t.toCabinet}</Link>
        </div>
      </Centered>
    );
  }

  const mm = Math.floor(sectionLeft / 60000);
  const ss = Math.floor((sectionLeft % 60000) / 1000);
  const low = sectionLeft < 5 * 60000;

  return (
    <div className="no-copy flex min-h-dvh flex-col bg-blue-soft">
      <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[860px] items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{view.sectionTitle}</div>
            <div className="text-xs text-muted">{fmt(t.section, { n: view.sectionIndex + 1, total: view.sectionCount })}</div>
          </div>
          <div className={`rounded-full px-4 py-2 text-lg font-extrabold tabular-nums ${low ? "bg-orange text-white" : "bg-blue-soft text-blue"}`} aria-label={t.timeLeft}>
            {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </div>
        </div>
        <div className="h-1 bg-line">
          <div className="h-1 bg-gradient-to-r from-blue to-orange transition-all" style={{ width: `${(answered.size / Math.max(1, view.questions.length)) * 100}%` }} />
        </div>
      </header>

      {focusWarn && (
        <div className="mx-auto mt-3 w-full max-w-[860px] px-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange" role="alert">
            {t.focusWarning}
            <button onClick={() => setFocusWarn(false)} aria-label="OK" className="px-2">✕</button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-[860px] flex-1 px-4 py-6">
        {q && (
          <div className="rounded-[28px] bg-white p-5 sm:p-8">
            <div className="text-sm font-semibold text-muted">{fmt(t.question, { n: idx + 1, total: view.questions.length })}</div>
            <div className="mt-3 whitespace-pre-wrap text-xl font-semibold leading-snug">{q.stem}</div>
            <div className="mt-6">
              <QuestionInput key={q.id} q={q} value={responses[q.id]} onChange={(r) => answer(q.id, r)} t={t} />
            </div>
            <div className="mt-4 h-5 text-sm text-muted" aria-live="polite">
              {save === "saving" ? t.saving : save === "offline" ? <span className="text-orange">{t.offline}</span> : answered.has(q.id) ? t.saved : ""}
            </div>
          </div>
        )}

        <nav className="mt-5 flex flex-wrap gap-2" aria-label="Questions">
          {view.questions.map((qq, i) => (
            <button
              key={qq.id}
              onClick={() => setIdx(i)}
              aria-current={i === idx ? "true" : undefined}
              className={`h-11 w-11 rounded-xl text-sm font-bold ${i === idx ? "bg-ink text-white" : answered.has(qq.id) ? "bg-blue text-white" : "bg-white text-ink"}`}
            >
              {i + 1}
            </button>
          ))}
        </nav>

        <div className="mt-6 flex flex-wrap justify-between gap-3">
          <div className="flex gap-2">
            <Button variant="ghost" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)}>←</Button>
            <Button variant="ghost" disabled={idx >= view.questions.length - 1} onClick={() => setIdx((i) => i + 1)}>→</Button>
          </div>
          <Button variant={isLast ? "accent" : "primary"} onClick={() => setConfirm(isLast ? "finish" : "next")}>{isLast ? t.finish : t.next}</Button>
        </div>
      </main>

      {confirm && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/50 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-[420px] rounded-[28px] bg-white p-6">
            <p className="text-lg font-semibold">{confirm === "finish" ? t.confirmFinish : t.confirmNext}</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirm(null)}>{t.no}</Button>
              <Button variant={confirm === "finish" ? "accent" : "primary"} onClick={() => advance(confirm)} autoFocus>{t.yes}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-white px-6 text-center">{children}</div>;
}

function QuestionInput({ q, value, onChange, t }: { q: AttemptView["questions"][number]; value?: AnswerResponse; onChange: (r: AnswerResponse) => void; t: Dict["test"] }) {
  if (q.type === "single" || q.type === "multi") {
    const selected = value?.kind === "choice" ? value.selected : [];
    return (
      <fieldset className="grid gap-3">
        {q.options.map((o, i) => {
          const on = selected.includes(o.id);
          return (
            <label key={o.id} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-3 text-lg transition ${on ? "border-blue bg-blue-soft font-semibold" : "border-line hover:border-blue/40"}`}>
              <input
                type={q.type === "single" ? "radio" : "checkbox"}
                name={q.id}
                checked={on}
                onChange={() =>
                  onChange({ kind: "choice", selected: q.type === "single" ? [o.id] : on ? selected.filter((s) => s !== o.id) : [...selected, o.id] })
                }
                className="h-5 w-5 accent-blue"
              />
              <span className="text-sm font-bold text-muted">{String.fromCharCode(65 + i)}</span>
              <span className="whitespace-pre-wrap">{o.text}</span>
            </label>
          );
        })}
      </fieldset>
    );
  }
  if (q.type === "number") {
    return (
      <input
        type="text"
        inputMode="decimal"
        className={`${inputClass} text-xl`}
        placeholder={t.numberPlaceholder}
        defaultValue={value?.kind === "number" && value.value !== null ? String(value.value) : ""}
        onBlur={(e) => {
          const raw = e.target.value.replace(",", ".").trim();
          const n = raw === "" ? null : Number(raw);
          onChange({ kind: "number", value: n !== null && Number.isFinite(n) ? n : null });
        }}
      />
    );
  }
  return (
    <input
      type="text"
      className={`${inputClass} text-xl`}
      placeholder={t.textPlaceholder}
      maxLength={200}
      defaultValue={value?.kind === "text" ? value.value : ""}
      onBlur={(e) => onChange({ kind: "text", value: e.target.value })}
    />
  );
}
