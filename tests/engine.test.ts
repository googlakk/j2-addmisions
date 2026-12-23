import { describe, expect, it } from "vitest";
import { assembleVariant, checkScheme, gradeAnswer, NotEnoughQuestionsError, computeFlags } from "@/lib/testing/engine";
import { normalizeKgPhone } from "@/lib/phone";

const bank = Array.from({ length: 30 }, (_, i) => ({
  id: `q${i}`,
  type: "single" as const,
  subject: i < 20 ? "math" : "kg",
  topic: i % 2 ? "algebra" : "geometry",
  difficulty: (i % 3) + 1,
  options: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }],
}));

describe("assembleVariant", () => {
  const sections = [
    { id: "s1", title: { ky: "", ru: "" }, rules: [{ subject: "math", topic: "algebra", count: 5 }, { subject: "math", count: 3 }] },
    { id: "s2", title: { ky: "", ru: "" }, rules: [{ subject: "kg", count: 4 }] },
  ];

  it("follows the scheme and never repeats a question", () => {
    const v = assembleVariant(sections, bank);
    expect(v[0].questionIds).toHaveLength(8);
    expect(v[1].questionIds).toHaveLength(4);
    const all = v.flatMap((s) => s.questionIds);
    expect(new Set(all).size).toBe(all.length);
    for (const id of v[1].questionIds) expect(bank.find((q) => q.id === id)!.subject).toBe("kg");
    for (const id of all) expect([...v.flatMap((s) => Object.keys(s.optionOrder))]).toContain(id);
  });

  it("gives different participants different variants", () => {
    const a = JSON.stringify(assembleVariant(sections, bank));
    const b = JSON.stringify(assembleVariant(sections, bank));
    expect(a).not.toBe(b);
  });

  it("reports a bank that is too small", () => {
    const big = [{ ...sections[1], rules: [{ subject: "kg", count: 50 }] }];
    expect(() => assembleVariant(big, bank)).toThrow(NotEnoughQuestionsError);
    expect(checkScheme(big, bank)).toEqual([{ sectionId: "s2", rule: "kg/*/*", need: 50, have: 10 }]);
  });
});

describe("gradeAnswer", () => {
  it("scores choice, number and text answers all-or-nothing", () => {
    expect(gradeAnswer({ kind: "choice", correct: ["a", "c"] }, { kind: "choice", selected: ["c", "a"] }, 2)).toBe(2);
    expect(gradeAnswer({ kind: "choice", correct: ["a", "c"] }, { kind: "choice", selected: ["a"] }, 2)).toBe(0);
    expect(gradeAnswer({ kind: "number", value: 2.5, tolerance: 0.01 }, { kind: "number", value: 2.5 }, 1)).toBe(1);
    expect(gradeAnswer({ kind: "number", value: 2.5, tolerance: 0 }, { kind: "number", value: null }, 1)).toBe(0);
    expect(gradeAnswer({ kind: "text", accepted: ["Ала-Тоо"] }, { kind: "text", value: "  ала-тоо " }, 1)).toBe(1);
    expect(gradeAnswer({ kind: "text", accepted: ["ёлка"] }, { kind: "text", value: "елка" }, 1)).toBe(1);
    expect(gradeAnswer({ kind: "choice", correct: ["a"] }, undefined, 1)).toBe(0);
  });
});

describe("flags", () => {
  it("flags fast high scores and device switches without punishing", () => {
    expect(computeFlags({ durationSec: 3600, usedSec: 600, score: 19, maxScore: 20, focusLost: 0, sessionSwitches: 1 }))
      .toEqual(["fast_high_score", "device_switch"]);
  });
});

describe("normalizeKgPhone", () => {
  it("accepts local and international forms", () => {
    expect(normalizeKgPhone("0700 123 456")).toBe("+996700123456");
    expect(normalizeKgPhone("+996 (555) 12-34-56")).toBe("+996555123456");
    expect(normalizeKgPhone("700123456")).toBe("+996700123456");
    expect(normalizeKgPhone("12345")).toBeNull();
    expect(normalizeKgPhone("+7 700 123 4567")).toBeNull();
  });
});

import { parseCsv, csvRowToInput, questionInput, CSV_COLUMNS, CSV_EXAMPLE, toCsv } from "@/lib/admin/questions";

describe("question import", () => {
  it("round-trips the CSV template and validates every row", () => {
    const csv = toCsv([[...CSV_COLUMNS], ...CSV_EXAMPLE]);
    const [header, ...rows] = parseCsv(csv);
    expect(header).toEqual([...CSV_COLUMNS]);
    const parsed = rows.map((r) => questionInput.safeParse(csvRowToInput(header, r)));
    expect(parsed.every((p) => p.success)).toBe(true);
    const first = parsed[0].success ? parsed[0].data : null;
    expect(first?.answer).toEqual({ kind: "choice", correct: ["a"] });
    expect(first?.options).toHaveLength(3);
  });

  it("handles semicolons, quotes and line breaks from Excel", () => {
    expect(parseCsv('a;b\n"x; ""y""\nz";2\n')).toEqual([["a", "b"], ['x; "y"\nz', "2"]]);
  });

  it("rejects a choice question without both languages or a correct option", () => {
    const bad = questionInput.safeParse({ type: "single", pool: "main", subject: "m", topic: "t", difficulty: 1, points: 1, stemKy: "x", stemRu: "", options: [], accepted: "" });
    expect(bad.success).toBe(false);
  });
});
