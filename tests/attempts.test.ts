import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema, pool } from "@/db";
import { redis } from "@/lib/redis";
import { finalizeOverdue, getAttemptView, nextSection, saveAnswer, startAttempt, submitAttempt } from "@/lib/testing/attempts";
import { makeUser, q, resetDb } from "./helpers";

async function setup(opts: { waveOpen?: boolean; sectionLimit?: number } = {}) {
  const now = Date.now();
  const [wave] = await db
    .insert(schema.waves)
    .values({
      name: "Волна 1",
      opensAt: new Date(now - (opts.waveOpen === false ? -3600_000 : 3600_000)),
      closesAt: new Date(now + 7200_000),
    })
    .returning();
  const qs = [
    ...Array.from({ length: 6 }, () => q("math", "algebra", 1)),
    ...Array.from({ length: 4 }, () => q("kg", "grammar", 2)),
    ...Array.from({ length: 3 }, () => q("math", "algebra", 1, "practice")),
  ];
  await db.insert(schema.questions).values(qs);
  await db.insert(schema.tests).values([
    {
      kind: "main",
      title: { ky: "Негизги", ru: "Основной" },
      status: "published",
      publishedAt: new Date(),
      durationSec: 3600,
      sections: [
        { id: "m", title: { ky: "Математика", ru: "Математика" }, timeLimitSec: opts.sectionLimit, rules: [{ subject: "math", count: 4 }] },
        { id: "k", title: { ky: "Кыргыз тили", ru: "Кыргызский язык" }, rules: [{ subject: "kg", count: 3 }] },
      ],
    },
    {
      kind: "practice",
      title: { ky: "Сынамык", ru: "Пробный" },
      status: "published",
      publishedAt: new Date(),
      durationSec: 600,
      sections: [{ id: "p", title: { ky: "Сынак", ru: "Проба" }, rules: [{ subject: "math", count: 2 }] }],
    },
  ]);
  return wave;
}

async function paidUser() {
  const u = await makeUser();
  await db.insert(schema.payments).values({ userId: u.id, provider: "mock", providerPaymentId: "p" + u.id, amount: 1000, status: "paid", paidAt: new Date(), expiresAt: new Date() });
  return u;
}

beforeEach(resetDb);
afterAll(async () => {
  await pool.end();
  redis.disconnect();
});

describe("attempts", () => {
  it("needs payment and an open wave for the main test, practice is free", async () => {
    await setup({ waveOpen: false });
    const unpaid = await makeUser();
    expect(await startAttempt(unpaid.id, "main", "ru")).toEqual({ ok: false, reason: "not_paid" });
    expect((await startAttempt(unpaid.id, "practice", "ru")).ok).toBe(true);
    const paid = await paidUser();
    expect(await startAttempt(paid.id, "main", "ru")).toEqual({ ok: false, reason: "wave_not_open" });
  });

  it("serves one section at a time without correct answers, saves and grades on the server", async () => {
    await setup();
    const u = await paidUser();
    const start = await startAttempt(u.id, "main", "ru");
    if (!start.ok) throw new Error(start.reason);
    // Same attempt again on a second click.
    expect(await startAttempt(u.id, "main", "ru")).toEqual(start);

    const view = (await getAttemptView(start.attemptId, u.id))!;
    expect(view.questions).toHaveLength(4);
    expect(view.sectionIndex).toBe(0);
    expect(JSON.stringify(view)).not.toContain("correct");
    expect(view.questions[0].stem).toContain("ru");

    const other = await makeUser();
    expect(await getAttemptView(start.attemptId, other.id)).toBeNull();

    for (const [i, qv] of view.questions.entries()) {
      const r = await saveAnswer(start.attemptId, u.id, qv.id, { kind: "choice", selected: [i < 3 ? "b" : "a"] });
      expect(r.ok).toBe(true);
    }
    expect(await saveAnswer(start.attemptId, u.id, view.questions[0].id, { kind: "choice", selected: ["zzz"] })).toEqual({ ok: false, reason: "bad_response" });

    await nextSection(start.attemptId, u.id);
    const v2 = (await getAttemptView(start.attemptId, u.id))!;
    expect(v2.sectionIndex).toBe(1);
    // No way back: answers to section 1 are refused now.
    expect((await saveAnswer(start.attemptId, u.id, view.questions[0].id, { kind: "choice", selected: ["b"] })).ok).toBe(false);

    await submitAttempt(start.attemptId, u.id);
    const done = (await getAttemptView(start.attemptId, u.id))!;
    expect(done.status).toBe("submitted");
    expect(done.score).toBe(3);
    expect(done.maxScore).toBe(7);
    expect(await startAttempt(u.id, "main", "ru")).toEqual({ ok: false, reason: "already_taken" });
  });

  it("keeps the timer on the server: a late answer is refused and the attempt closes itself", async () => {
    await setup();
    const u = await paidUser();
    const start = await startAttempt(u.id, "main", "ru");
    if (!start.ok) throw new Error(start.reason);
    const view = (await getAttemptView(start.attemptId, u.id))!;
    await saveAnswer(start.attemptId, u.id, view.questions[0].id, { kind: "choice", selected: ["b"] });
    await db.update(schema.attempts).set({ deadlineAt: new Date(Date.now() - 60_000) }).where(eq(schema.attempts.id, start.attemptId));
    expect(await saveAnswer(start.attemptId, u.id, view.questions[1].id, { kind: "choice", selected: ["b"] })).toEqual({ ok: false, reason: "closed" });
    const closed = (await getAttemptView(start.attemptId, u.id))!;
    expect(closed.status).toBe("expired");
    expect(closed.score).toBe(1);
  });

  it("moves past a section whose own timer ran out, and the cron closes abandoned attempts", async () => {
    await setup({ sectionLimit: 60 });
    const u = await paidUser();
    const start = await startAttempt(u.id, "main", "ru");
    if (!start.ok) throw new Error(start.reason);
    await db.update(schema.attempts).set({ sectionStartedAt: new Date(Date.now() - 120_000) }).where(eq(schema.attempts.id, start.attemptId));
    expect((await getAttemptView(start.attemptId, u.id))!.sectionIndex).toBe(1);

    await db.update(schema.attempts).set({ deadlineAt: new Date(Date.now() - 60_000) }).where(eq(schema.attempts.id, start.attemptId));
    expect(await finalizeOverdue()).toBe(1);
    const a = await db.query.attempts.findFirst({ where: eq(schema.attempts.id, start.attemptId) });
    expect(a?.status).toBe("expired");
  });
});
