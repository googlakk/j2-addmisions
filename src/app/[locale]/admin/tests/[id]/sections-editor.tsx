"use client";

import { useState } from "react";
import type { TestSection } from "@/db/schema";

const box = "min-h-10 w-full rounded-xl border border-line bg-white px-3 text-sm";
const newId = () => Math.random().toString(36).slice(2, 8);

/** Sections and their picking rules; serialised into a hidden "sections" field for saveTest. */
export function SectionsEditor({ initial, locked, available }: { initial: TestSection[]; locked: boolean; available: Record<string, number> }) {
  const [sections, setSections] = useState<TestSection[]>(
    initial.length ? initial : [{ id: newId(), title: { ky: "", ru: "" }, rules: [{ subject: "", count: 10 }] }],
  );
  const set = (i: number, patch: Partial<TestSection>) => setSections((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setRule = (i: number, k: number, patch: Partial<TestSection["rules"][number]>) =>
    set(i, { rules: sections[i].rules.map((r, j) => (j === k ? { ...r, ...patch } : r)) });
  const avail = (r: TestSection["rules"][number]) =>
    Object.entries(available)
      .filter(([key]) => {
        const [s, t, d] = key.split("|");
        return s === r.subject.trim().toLowerCase() && (!r.topic || t === r.topic.trim().toLowerCase()) && (!r.difficulty || Number(d) === r.difficulty);
      })
      .reduce((n, [, v]) => n + v, 0);
  const total = sections.reduce((n, s) => n + s.rules.reduce((m, r) => m + (r.count || 0), 0), 0);

  return (
    <fieldset disabled={locked} className="grid gap-4">
      <input type="hidden" name="sections" value={JSON.stringify(sections)} />
      {sections.map((s, i) => (
        <div key={s.id} className="rounded-2xl border border-line p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="font-bold">Раздел {i + 1}</p>
            <div className="flex gap-1 text-sm">
              <button type="button" disabled={i === 0} onClick={() => setSections((x) => { const y = [...x]; [y[i - 1], y[i]] = [y[i], y[i - 1]]; return y; })} className="rounded-full px-3 py-1 hover:bg-blue-soft disabled:opacity-30" aria-label="Выше">↑</button>
              <button type="button" disabled={i === sections.length - 1} onClick={() => setSections((x) => { const y = [...x]; [y[i + 1], y[i]] = [y[i], y[i + 1]]; return y; })} className="rounded-full px-3 py-1 hover:bg-blue-soft disabled:opacity-30" aria-label="Ниже">↓</button>
              <button type="button" disabled={sections.length === 1} onClick={() => setSections((x) => x.filter((_, j) => j !== i))} className="rounded-full px-3 py-1 text-bad hover:bg-orange-soft disabled:opacity-30">Удалить</button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_160px]">
            <input value={s.title.ky} onChange={(e) => set(i, { title: { ...s.title, ky: e.target.value } })} placeholder="Аталышы (KG)" className={box} />
            <input value={s.title.ru} onChange={(e) => set(i, { title: { ...s.title, ru: e.target.value } })} placeholder="Название (RU)" className={box} />
            <input type="number" min={0} value={s.timeLimitSec ? Math.round(s.timeLimitSec / 60) : ""} onChange={(e) => set(i, { timeLimitSec: Number(e.target.value) * 60 || undefined })} placeholder="Лимит, мин" className={box} />
          </div>
          <p className="mb-1 mt-3 text-xs font-semibold uppercase text-muted">Какие вопросы брать из банка</p>
          <div className="grid gap-2">
            {s.rules.map((r, k) => {
              const have = avail(r);
              return (
                <div key={k} className="grid items-center gap-2 sm:grid-cols-[1fr_1fr_110px_90px_auto_auto]">
                  <input value={r.subject} onChange={(e) => setRule(i, k, { subject: e.target.value })} placeholder="Предмет" className={box} />
                  <input value={r.topic ?? ""} onChange={(e) => setRule(i, k, { topic: e.target.value || undefined })} placeholder="Тема (любая)" className={box} />
                  <select value={r.difficulty ?? ""} onChange={(e) => setRule(i, k, { difficulty: Number(e.target.value) || undefined })} className={box}>
                    <option value="">любая сл.</option><option value="1">сл. 1</option><option value="2">сл. 2</option><option value="3">сл. 3</option>
                  </select>
                  <input type="number" min={1} value={r.count} onChange={(e) => setRule(i, k, { count: Number(e.target.value) })} className={box} aria-label="Сколько" />
                  <span className={`text-xs font-semibold tabular-nums ${have >= r.count ? "text-ok" : "text-bad"}`}>в банке {have}</span>
                  <button type="button" disabled={s.rules.length === 1} onClick={() => set(i, { rules: s.rules.filter((_, j) => j !== k) })} className="text-sm text-bad disabled:opacity-30" aria-label="Удалить правило">✕</button>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => set(i, { rules: [...s.rules, { subject: "", count: 5 }] })} className="mt-2 text-sm font-semibold text-blue">+ правило</button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setSections((x) => [...x, { id: newId(), title: { ky: "", ru: "" }, rules: [{ subject: "", count: 10 }] }])} className="text-sm font-semibold text-blue">+ раздел</button>
        <span className="text-sm text-muted">Всего вопросов в варианте: <b className="text-ink">{total}</b></span>
      </div>
    </fieldset>
  );
}
