"use client";

import { useState } from "react";
import type { QuestionAnswer, QuestionOption } from "@/db/schema";

const OPTION_IDS = ["a", "b", "c", "d", "e", "f"] as const;
const box = "min-h-11 w-full rounded-2xl border border-line bg-white px-4 py-2 text-sm";
const label = "grid gap-1 text-sm font-semibold";

type Initial = {
  type: string;
  pool: string;
  subject: string;
  topic: string;
  difficulty: number;
  points: number;
  stem: { ky: string; ru: string };
  options: QuestionOption[];
  answer: QuestionAnswer | null;
};

/** Question fields; the answer block changes with the question type. */
export function QuestionFields({ initial, locked }: { initial: Initial; locked: boolean }) {
  const [type, setType] = useState(initial.type);
  const correct = initial.answer?.kind === "choice" ? initial.answer.correct : [];
  const opt = (id: string) => initial.options.find((o) => o.id === id);
  return (
    <fieldset disabled={locked} className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>
          Тип
          <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={box}>
            <option value="single">Один ответ</option>
            <option value="multi">Несколько ответов</option>
            <option value="number">Число</option>
            <option value="text">Короткий текст</option>
          </select>
        </label>
        <label className={label}>
          Набор
          <select name="pool" defaultValue={initial.pool} className={box}>
            <option value="main">Основной тест</option>
            <option value="practice">Пробный тест</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Сложность
            <select name="difficulty" defaultValue={initial.difficulty} className={box}>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </label>
          <label className={label}>
            Балл
            <input name="points" type="number" min={1} max={20} defaultValue={initial.points} className={box} />
          </label>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Предмет
          <input name="subject" defaultValue={initial.subject} placeholder="math" className={box} />
        </label>
        <label className={label}>
          Тема
          <input name="topic" defaultValue={initial.topic} placeholder="fractions" className={box} />
        </label>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <label className={label}>
          Вопрос, кыргызча
          <textarea name="stemKy" rows={5} defaultValue={initial.stem.ky} className={box} />
        </label>
        <label className={label}>
          Вопрос, по-русски
          <textarea name="stemRu" rows={5} defaultValue={initial.stem.ru} className={box} />
        </label>
      </div>

      {(type === "single" || type === "multi") && (
        <div className="grid gap-2">
          <p className="text-sm font-semibold">Варианты ответа (пустые строки не сохраняются). Отметьте {type === "single" ? "один верный" : "все верные"}.</p>
          {OPTION_IDS.map((id) => (
            <div key={id} className="grid items-center gap-2 sm:grid-cols-[auto_1fr_1fr]">
              <label className="flex items-center gap-2 text-sm font-bold uppercase">
                <input type={type === "single" ? "radio" : "checkbox"} name="correct" value={id} defaultChecked={correct.includes(id)} className="size-5 accent-[var(--color-blue)]" />
                {id}
              </label>
              <input name={`opt_${id}_ky`} defaultValue={opt(id)?.ky ?? ""} placeholder="KG" className={box} />
              <input name={`opt_${id}_ru`} defaultValue={opt(id)?.ru ?? ""} placeholder="RU" className={box} />
            </div>
          ))}
        </div>
      )}
      {type === "number" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Верное число
            <input name="numberValue" inputMode="decimal" defaultValue={initial.answer?.kind === "number" ? initial.answer.value : ""} className={box} />
          </label>
          <label className={label}>
            Допуск (±)
            <input name="tolerance" inputMode="decimal" defaultValue={initial.answer?.kind === "number" ? initial.answer.tolerance : "0"} className={box} />
          </label>
        </div>
      )}
      {type === "text" && (
        <label className={label}>
          Верные ответы через |, без учёта регистра и ё/е
          <input name="accepted" defaultValue={initial.answer?.kind === "text" ? initial.answer.accepted.join(" | ") : ""} placeholder="Бишкек | Bishkek" className={box} />
        </label>
      )}
    </fieldset>
  );
}
