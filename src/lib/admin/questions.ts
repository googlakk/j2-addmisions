import { z } from "zod";
import type { QuestionAnswer, QuestionOption } from "@/db/schema";

export const OPTION_IDS = ["a", "b", "c", "d", "e", "f"] as const;

export const questionInput = z
  .object({
    type: z.enum(["single", "multi", "number", "text"]),
    pool: z.enum(["main", "practice"]),
    subject: z.string().trim().min(1).max(60),
    topic: z.string().trim().min(1).max(80),
    difficulty: z.coerce.number().int().min(1).max(3),
    points: z.coerce.number().int().min(1).max(20),
    stemKy: z.string().trim().min(1, "Нет текста на кыргызском").max(5000),
    stemRu: z.string().trim().min(1, "Нет текста на русском").max(5000),
    options: z.array(z.object({ id: z.enum(OPTION_IDS), ky: z.string().trim(), ru: z.string().trim(), correct: z.boolean() })),
    numberValue: z.string().optional(),
    tolerance: z.string().optional(),
    accepted: z.string().optional(),
  })
  .transform((v, ctx) => {
    const options: QuestionOption[] = v.options.filter((o) => o.ky || o.ru).map(({ id, ky, ru }) => ({ id, ky, ru }));
    let answer: QuestionAnswer;
    if (v.type === "single" || v.type === "multi") {
      const filled = v.options.filter((o) => o.ky || o.ru);
      if (filled.some((o) => !o.ky || !o.ru)) ctx.addIssue({ code: "custom", message: "У каждого варианта нужны обе версии: KG и RU" });
      if (filled.length < 2) ctx.addIssue({ code: "custom", message: "Нужно минимум 2 варианта ответа" });
      const correct = filled.filter((o) => o.correct).map((o) => o.id);
      if (v.type === "single" && correct.length !== 1) ctx.addIssue({ code: "custom", message: "Отметьте ровно один верный вариант" });
      if (v.type === "multi" && correct.length < 1) ctx.addIssue({ code: "custom", message: "Отметьте хотя бы один верный вариант" });
      answer = { kind: "choice", correct };
    } else if (v.type === "number") {
      const value = Number(String(v.numberValue ?? "").replace(",", "."));
      const tolerance = Number(String(v.tolerance || "0").replace(",", "."));
      if (!Number.isFinite(value)) ctx.addIssue({ code: "custom", message: "Укажите верное число" });
      answer = { kind: "number", value, tolerance: Number.isFinite(tolerance) ? Math.abs(tolerance) : 0 };
    } else {
      const accepted = String(v.accepted ?? "").split("|").map((s) => s.trim()).filter(Boolean);
      if (!accepted.length) ctx.addIssue({ code: "custom", message: "Укажите хотя бы один верный ответ" });
      answer = { kind: "text", accepted };
    }
    return {
      type: v.type,
      pool: v.pool,
      subject: v.subject.toLowerCase(),
      topic: v.topic.toLowerCase(),
      difficulty: v.difficulty,
      points: v.points,
      stem: { ky: v.stemKy, ru: v.stemRu },
      options: v.type === "single" || v.type === "multi" ? options : [],
      answer,
    };
  });

/** RFC 4180 CSV parser (quotes, escaped quotes, newlines in fields). Accepts , or ; separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export const CSV_COLUMNS = [
  "type", "pool", "subject", "topic", "difficulty", "points", "stem_ky", "stem_ru",
  ...OPTION_IDS.flatMap((id) => [`opt_${id}_ky`, `opt_${id}_ru`]),
  "correct", "number_value", "tolerance", "accepted",
] as const;

export const CSV_EXAMPLE = [
  ["single", "main", "math", "percent", "2", "1", "72нин 25%ы канча?", "Сколько составляет 25% от 72?", "18", "18", "16", "16", "24", "24", "", "", "", "", "", "", "a", "", "", ""],
  ["number", "main", "math", "arithmetic", "1", "1", "12 × 12 = ?", "12 × 12 = ?", "", "", "", "", "", "", "", "", "", "", "", "", "", "144", "0", ""],
  ["text", "practice", "geo", "capitals", "1", "1", "Кыргызстандын борбору?", "Столица Кыргызстана?", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Бишкек|Bishkek"],
];

export function csvRowToInput(header: string[], cells: string[]) {
  const get = (k: string) => (cells[header.indexOf(k)] ?? "").trim();
  const correct = get("correct").toLowerCase().split(/[|, ]+/).filter(Boolean);
  return {
    type: get("type"),
    pool: get("pool") || "main",
    subject: get("subject"),
    topic: get("topic"),
    difficulty: get("difficulty"),
    points: get("points") || "1",
    stemKy: get("stem_ky"),
    stemRu: get("stem_ru"),
    options: OPTION_IDS.map((id) => ({ id, ky: get(`opt_${id}_ky`), ru: get(`opt_${id}_ru`), correct: correct.includes(id) })),
    numberValue: get("number_value"),
    tolerance: get("tolerance"),
    accepted: get("accepted"),
  };
}

export function toCsv(rows: (string | number)[][]) {
  return "﻿" + rows.map((r) => r.map((c) => {
    const s = String(c ?? "");
    return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n");
}
