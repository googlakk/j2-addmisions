import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { ensureWave, waveIsOpen } from "@/lib/waves";
import { getPaymentState } from "@/lib/payments/service";
import type { AnswerResponse, TestSection } from "@/db/schema";
import { assembleVariant, computeFlags, gradeAnswer } from "./engine";

type Attempt = typeof schema.attempts.$inferSelect;
type Test = typeof schema.tests.$inferSelect;
type Lang = "ky" | "ru";

/** Answers saved within this many ms after the deadline still count (network latency). */
const GRACE_MS = 5_000;

export type StartResult =
  | { ok: true; attemptId: string }
  | {
      ok: false;
      reason: "not_paid" | "no_wave" | "wave_not_open" | "no_test" | "already_taken" | "bank_too_small";
    };

export async function getPublishedTest(kind: "main" | "practice") {
  return db.query.tests.findFirst({
    where: and(eq(schema.tests.kind, kind), eq(schema.tests.status, "published")),
    orderBy: desc(schema.tests.publishedAt),
  });
}

export async function startAttempt(userId: string, kind: "main" | "practice", lang: Lang): Promise<StartResult> {
  const test = await getPublishedTest(kind);
  if (!test) return { ok: false, reason: "no_test" };

  if (kind === "main") {
    const { paid } = await getPaymentState(userId, "college");
    if (!paid) return { ok: false, reason: "not_paid" };
    const wave = await ensureWave(userId);
    if (!wave) return { ok: false, reason: "no_wave" };
    const existing = await db.query.attempts.findFirst({
      where: and(eq(schema.attempts.userId, userId), eq(schema.attempts.kind, "main")),
    });
    if (existing) {
      return existing.status === "in_progress"
        ? { ok: true, attemptId: existing.id }
        : { ok: false, reason: "already_taken" };
    }
    if (!waveIsOpen(wave)) return { ok: false, reason: "wave_not_open" };
  } else {
    const open = await db.query.attempts.findFirst({
      where: and(
        eq(schema.attempts.userId, userId),
        eq(schema.attempts.kind, "practice"),
        eq(schema.attempts.status, "in_progress"),
      ),
    });
    if (open && open.deadlineAt > new Date()) return { ok: true, attemptId: open.id };
  }

  const pool = kind === "main" ? "main" : "practice";
  const bank = await db
    .select({
      id: schema.questions.id,
      type: schema.questions.type,
      subject: schema.questions.subject,
      topic: schema.questions.topic,
      difficulty: schema.questions.difficulty,
      options: schema.questions.options,
    })
    .from(schema.questions)
    .where(and(eq(schema.questions.pool, pool), eq(schema.questions.archived, false)));

  let variant;
  try {
    variant = assembleVariant(test.sections, bank);
  } catch {
    await audit("attempt.bank_too_small", { actorId: userId, entity: "test", entityId: test.id });
    return { ok: false, reason: "bank_too_small" };
  }

  const now = new Date();
  try {
    const [row] = await db
      .insert(schema.attempts)
      .values({
        userId,
        testId: test.id,
        kind,
        lang,
        variant,
        startedAt: now,
        sectionStartedAt: now,
        deadlineAt: new Date(now.getTime() + test.durationSec * 1000),
      })
      .returning({ id: schema.attempts.id });
    await audit("attempt.started", { actorId: userId, entity: "attempt", entityId: row.id, meta: { kind } });
    return { ok: true, attemptId: row.id };
  } catch {
    // Unique index: a parallel request already created the main attempt.
    const again = await db.query.attempts.findFirst({
      where: and(eq(schema.attempts.userId, userId), eq(schema.attempts.kind, kind)),
    });
    return again ? { ok: true, attemptId: again.id } : { ok: false, reason: "already_taken" };
  }
}

function sectionDeadline(attempt: Attempt, section: TestSection | undefined): Date {
  if (!section?.timeLimitSec) return attempt.deadlineAt;
  const s = new Date(attempt.sectionStartedAt.getTime() + section.timeLimitSec * 1000);
  return s < attempt.deadlineAt ? s : attempt.deadlineAt;
}

async function loadOwned(attemptId: string, userId: string) {
  const rows = await db
    .select({ attempt: schema.attempts, test: schema.tests })
    .from(schema.attempts)
    .innerJoin(schema.tests, eq(schema.tests.id, schema.attempts.testId))
    .where(and(eq(schema.attempts.id, attemptId), eq(schema.attempts.userId, userId)))
    .limit(1);
  return rows[0];
}

/**
 * Applies the server clock: finishes an attempt whose time is up and moves past
 * sections whose own timer ran out. Called on every read and write.
 */
async function applyClock(attempt: Attempt, test: Test): Promise<Attempt> {
  if (attempt.status !== "in_progress") return attempt;
  const now = Date.now();
  if (now > attempt.deadlineAt.getTime() + GRACE_MS) {
    return finalize(attempt, test, "expired");
  }
  let a = attempt;
  while (a.currentSection < test.sections.length - 1) {
    const dl = sectionDeadline(a, test.sections[a.currentSection]);
    if (now <= dl.getTime() + GRACE_MS) break;
    const [next] = await db
      .update(schema.attempts)
      .set({ currentSection: a.currentSection + 1, sectionStartedAt: dl })
      .where(and(eq(schema.attempts.id, a.id), eq(schema.attempts.currentSection, a.currentSection)))
      .returning();
    a = next ?? (await db.query.attempts.findFirst({ where: eq(schema.attempts.id, a.id) }))!;
  }
  return a;
}

async function finalize(attempt: Attempt, test: Test, status: "submitted" | "expired"): Promise<Attempt> {
  const qids = attempt.variant.flatMap((s) => s.questionIds);
  const [qs, saved] = await Promise.all([
    qids.length
      ? db
          .select({ id: schema.questions.id, answer: schema.questions.answer, points: schema.questions.points })
          .from(schema.questions)
          .where(inArray(schema.questions.id, qids))
      : Promise.resolve([]),
    db.select().from(schema.answers).where(eq(schema.answers.attemptId, attempt.id)),
  ]);
  const byQ = new Map(saved.map((s) => [s.questionId, s]));
  let score = 0;
  let maxScore = 0;
  const perAnswer: { questionId: string; points: number }[] = [];
  for (const q of qs) {
    maxScore += q.points;
    const s = byQ.get(q.id);
    const pts = gradeAnswer(q.answer, s?.response, q.points);
    score += pts;
    if (s) perAnswer.push({ questionId: q.id, points: pts });
  }
  const submittedAt = status === "submitted" ? new Date() : attempt.deadlineAt;
  const flags = computeFlags({
    durationSec: test.durationSec,
    usedSec: (submittedAt.getTime() - attempt.startedAt.getTime()) / 1000,
    score,
    maxScore,
    focusLost: attempt.focusLost,
    sessionSwitches: attempt.sessionSwitches,
  });

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(schema.attempts)
      .set({ status, submittedAt, score, maxScore, flags })
      .where(and(eq(schema.attempts.id, attempt.id), eq(schema.attempts.status, "in_progress")))
      .returning();
    if (!row) return null; // finalized concurrently
    for (const p of perAnswer) {
      await tx
        .update(schema.answers)
        .set({ points: p.points })
        .where(and(eq(schema.answers.attemptId, attempt.id), eq(schema.answers.questionId, p.questionId)));
    }
    return row;
  });
  if (updated) await audit(`attempt.${status}`, { actorId: attempt.userId, entity: "attempt", entityId: attempt.id, meta: { score, maxScore } });
  return updated ?? (await db.query.attempts.findFirst({ where: eq(schema.attempts.id, attempt.id) }))!;
}

export type QuestionView = {
  id: string;
  type: "single" | "multi" | "number" | "text";
  stem: string;
  options: { id: string; text: string }[];
};

export type AttemptView = {
  id: string;
  kind: "main" | "practice";
  status: Attempt["status"];
  serverNow: string;
  deadlineAt: string;
  sectionDeadlineAt: string;
  sectionIndex: number;
  sectionCount: number;
  sectionTitle: string;
  questions: QuestionView[];
  responses: Record<string, AnswerResponse>;
  score: number | null;
  maxScore: number | null;
  passScore: number | null;
};

/** What the browser gets: only the current section, never the correct answers. */
export async function getAttemptView(attemptId: string, userId: string): Promise<AttemptView | null> {
  const row = await loadOwned(attemptId, userId);
  if (!row) return null;
  const attempt = await applyClock(row.attempt, row.test);
  const lang = attempt.lang;
  const section = row.test.sections[attempt.currentSection];
  const part = attempt.variant[attempt.currentSection];

  let questions: QuestionView[] = [];
  let responses: Record<string, AnswerResponse> = {};
  if (attempt.status === "in_progress" && part) {
    const rows = await db
      .select({
        id: schema.questions.id,
        type: schema.questions.type,
        stem: schema.questions.stem,
        options: schema.questions.options,
      })
      .from(schema.questions)
      .where(inArray(schema.questions.id, part.questionIds));
    const byId = new Map(rows.map((r) => [r.id, r]));
    questions = part.questionIds.map((id) => {
      const q = byId.get(id)!;
      const order = part.optionOrder[id] ?? [];
      const optById = new Map(q.options.map((o) => [o.id, o]));
      return {
        id,
        type: q.type,
        stem: q.stem[lang],
        options: order.map((oid) => ({ id: oid, text: optById.get(oid)?.[lang] ?? "" })),
      };
    });
    const saved = await db
      .select({ questionId: schema.answers.questionId, response: schema.answers.response })
      .from(schema.answers)
      .where(and(eq(schema.answers.attemptId, attempt.id), inArray(schema.answers.questionId, part.questionIds)));
    responses = Object.fromEntries(saved.map((s) => [s.questionId, s.response]));
  }

  return {
    id: attempt.id,
    kind: attempt.kind,
    status: attempt.status,
    serverNow: new Date().toISOString(),
    deadlineAt: attempt.deadlineAt.toISOString(),
    sectionDeadlineAt: sectionDeadline(attempt, section).toISOString(),
    sectionIndex: attempt.currentSection,
    sectionCount: row.test.sections.length,
    sectionTitle: section?.title[lang] ?? "",
    questions,
    responses,
    score: attempt.status === "in_progress" ? null : attempt.score,
    maxScore: attempt.status === "in_progress" ? null : attempt.maxScore,
    passScore: row.test.passScore,
  };
}

export type SaveResult = { ok: true; savedAt: string } | { ok: false; reason: "not_found" | "closed" | "not_in_section" | "bad_response" };

export async function saveAnswer(attemptId: string, userId: string, questionId: string, response: AnswerResponse): Promise<SaveResult> {
  const row = await loadOwned(attemptId, userId);
  if (!row) return { ok: false, reason: "not_found" };
  const attempt = await applyClock(row.attempt, row.test);
  if (attempt.status !== "in_progress") return { ok: false, reason: "closed" };
  const part = attempt.variant[attempt.currentSection];
  if (!part?.questionIds.includes(questionId)) return { ok: false, reason: "not_in_section" };
  if (response.kind === "choice") {
    const allowed = new Set(part.optionOrder[questionId] ?? []);
    if (!response.selected.every((s) => allowed.has(s))) return { ok: false, reason: "bad_response" };
  }
  const savedAt = new Date();
  await db
    .insert(schema.answers)
    .values({ attemptId, questionId, response, savedAt })
    .onConflictDoUpdate({
      target: [schema.answers.attemptId, schema.answers.questionId],
      set: { response, savedAt },
    });
  return { ok: true, savedAt: savedAt.toISOString() };
}

/** Moves to the next section. There is no way back. */
export async function nextSection(attemptId: string, userId: string) {
  const row = await loadOwned(attemptId, userId);
  if (!row) return null;
  const attempt = await applyClock(row.attempt, row.test);
  if (attempt.status !== "in_progress") return attempt;
  if (attempt.currentSection >= row.test.sections.length - 1) return finalize(attempt, row.test, "submitted");
  await db
    .update(schema.attempts)
    .set({ currentSection: attempt.currentSection + 1, sectionStartedAt: new Date() })
    .where(and(eq(schema.attempts.id, attempt.id), eq(schema.attempts.currentSection, attempt.currentSection)));
  return attempt;
}

export async function submitAttempt(attemptId: string, userId: string) {
  const row = await loadOwned(attemptId, userId);
  if (!row) return null;
  const attempt = await applyClock(row.attempt, row.test);
  if (attempt.status !== "in_progress") return attempt;
  return finalize(attempt, row.test, "submitted");
}

export async function recordFocusLoss(attemptId: string, userId: string) {
  const [row] = await db
    .update(schema.attempts)
    .set({ focusLost: sql`${schema.attempts.focusLost} + 1` })
    .where(and(eq(schema.attempts.id, attemptId), eq(schema.attempts.userId, userId), eq(schema.attempts.status, "in_progress")))
    .returning({ focusLost: schema.attempts.focusLost });
  if (row) await audit("attempt.focus_lost", { actorId: userId, entity: "attempt", entityId: attemptId, meta: { count: row.focusLost } });
  return row?.focusLost ?? null;
}

/** For a scheduled job: closes every attempt whose time is up, so results go out even if the browser is gone. */
export async function finalizeOverdue() {
  const overdue = await db
    .select({ attempt: schema.attempts, test: schema.tests })
    .from(schema.attempts)
    .innerJoin(schema.tests, eq(schema.tests.id, schema.attempts.testId))
    .where(and(eq(schema.attempts.status, "in_progress"), lt(schema.attempts.deadlineAt, new Date(Date.now() - GRACE_MS))))
    .limit(500);
  for (const r of overdue) await finalize(r.attempt, r.test, "expired");
  return overdue.length;
}
