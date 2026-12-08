/**
 * Pure functions of the test engine: variant assembly, shuffling and grading.
 * No database access here, so they are easy to test.
 */
import { randomInt } from "node:crypto";
import type {
  AnswerResponse,
  AttemptVariant,
  QuestionAnswer,
  TestSection,
} from "@/db/schema";

export type BankQuestion = {
  id: string;
  type: "single" | "multi" | "number" | "text";
  subject: string;
  topic: string;
  difficulty: number;
  options: { id: string }[];
};

export type Rng = (maxExclusive: number) => number;
export const cryptoRng: Rng = (max) => randomInt(0, max);

export function shuffle<T>(items: readonly T[], rng: Rng = cryptoRng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class NotEnoughQuestionsError extends Error {
  constructor(public section: string, public rule: string, public need: number, public have: number) {
    super(`Section ${section}: rule ${rule} needs ${need}, bank has ${have}`);
  }
}

function matches(q: BankQuestion, r: TestSection["rules"][number]) {
  return (
    q.subject === r.subject &&
    (r.topic === undefined || r.topic === "" || q.topic === r.topic) &&
    (r.difficulty === undefined || q.difficulty === r.difficulty)
  );
}

/**
 * Builds a personal variant: for every rule of every section, picks `count`
 * random questions, never the same one twice, then shuffles question and option order.
 */
export function assembleVariant(sections: TestSection[], bank: BankQuestion[], rng: Rng = cryptoRng): AttemptVariant {
  const used = new Set<string>();
  return sections.map((section) => {
    const picked: BankQuestion[] = [];
    for (const rule of section.rules) {
      const candidates = bank.filter((q) => !used.has(q.id) && matches(q, rule));
      if (candidates.length < rule.count) {
        throw new NotEnoughQuestionsError(
          section.id,
          `${rule.subject}/${rule.topic ?? "*"}/${rule.difficulty ?? "*"}`,
          rule.count,
          candidates.length,
        );
      }
      for (const q of shuffle(candidates, rng).slice(0, rule.count)) {
        used.add(q.id);
        picked.push(q);
      }
    }
    const ordered = shuffle(picked, rng);
    const optionOrder: Record<string, string[]> = {};
    for (const q of ordered) {
      if (q.type === "single" || q.type === "multi") {
        optionOrder[q.id] = shuffle(q.options.map((o) => o.id), rng);
      }
    }
    return { sectionId: section.id, questionIds: ordered.map((q) => q.id), optionOrder };
  });
}

/** Checks a test's scheme against a bank and reports shortages, for the constructor UI. */
export function checkScheme(sections: TestSection[], bank: BankQuestion[]) {
  const problems: { sectionId: string; rule: string; need: number; have: number }[] = [];
  for (const s of sections) {
    for (const r of s.rules) {
      const have = bank.filter((q) => matches(q, r)).length;
      if (have < r.count) {
        problems.push({ sectionId: s.id, rule: `${r.subject}/${r.topic ?? "*"}/${r.difficulty ?? "*"}`, need: r.count, have });
      }
    }
  }
  return problems;
}

export function normalizeText(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ").replace(/ё/g, "е");
}

/** All-or-nothing scoring for every type. */
export function gradeAnswer(answer: QuestionAnswer, response: AnswerResponse | undefined, points: number): number {
  if (!response) return 0;
  switch (answer.kind) {
    case "choice": {
      if (response.kind !== "choice") return 0;
      const want = [...answer.correct].sort();
      const got = [...new Set(response.selected)].sort();
      return want.length === got.length && want.every((v, i) => v === got[i]) ? points : 0;
    }
    case "number": {
      if (response.kind !== "number" || response.value === null || !Number.isFinite(response.value)) return 0;
      return Math.abs(response.value - answer.value) <= answer.tolerance ? points : 0;
    }
    case "text": {
      if (response.kind !== "text") return 0;
      const got = normalizeText(response.value);
      return got.length > 0 && answer.accepted.some((a) => normalizeText(a) === got) ? points : 0;
    }
  }
}

/** Suspicion flags for admins. They never penalise: they are a reason to look closer at round two. */
export function computeFlags(input: {
  durationSec: number;
  usedSec: number;
  score: number;
  maxScore: number;
  focusLost: number;
  sessionSwitches: number;
}): string[] {
  const flags: string[] = [];
  const ratio = input.maxScore > 0 ? input.score / input.maxScore : 0;
  if (input.usedSec < input.durationSec * 0.25 && ratio >= 0.8) flags.push("fast_high_score");
  if (input.focusLost >= 5) flags.push("frequent_tab_switch");
  if (input.sessionSwitches >= 1) flags.push("device_switch");
  return flags;
}
