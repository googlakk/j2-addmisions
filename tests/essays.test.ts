import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, pool, schema } from "@/db";
import { redis } from "@/lib/redis";
import { countWords } from "@/lib/essay-text";
import { getEssayState, saveDraft, submitEssay } from "@/lib/essays";
import { setSetting, type EssaySettings } from "@/lib/settings";
import { makeUser, resetDb } from "./helpers";

const open: EssaySettings = { tracks: ["abroad"], task: { ky: "Тапшырма", ru: "Задание" }, minWords: 3, maxWords: 5, closesAt: null };

async function paidUser() {
  const u = await makeUser();
  await db.insert(schema.payments).values({ userId: u.id, track: "abroad", provider: "mock", amount: 3500, status: "paid", expiresAt: new Date() });
  return u;
}

beforeEach(resetDb);
afterAll(async () => {
  await pool.end();
  redis.disconnect();
});

describe("essays", () => {
  it("counts words in Kyrgyz, Russian and English", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  Өмүр — бул   жол.\nIt's well-known, 21 век ")).toBe(7);
  });

  it("opens only for the chosen track, after payment, with a task, before the deadline", async () => {
    const u = await paidUser();
    expect((await getEssayState(u.id, "abroad")).block).toBe("not_ready");
    await setSetting("essay", open);
    expect((await getEssayState(u.id, "abroad")).block).toBeUndefined();
    expect((await getEssayState(u.id, "college")).block).toBe("off");
    expect(await saveDraft((await makeUser()).id, "abroad", "a")).toEqual({ ok: false, reason: "not_paid" });
    await setSetting("essay", { ...open, closesAt: "2020-01-01T00:00:00Z" });
    expect(await submitEssay(u.id, "abroad", "a b c")).toEqual({ ok: false, reason: "closed" });
  });

  it("saves drafts, checks the limits on sending and then locks the text", async () => {
    await setSetting("essay", open);
    const u = await paidUser();
    expect(await saveDraft(u.id, "abroad", "один")).toEqual({ ok: true, words: 1 });
    expect(await submitEssay(u.id, "abroad", "один два")).toEqual({ ok: false, reason: "too_few_words" });
    expect(await submitEssay(u.id, "abroad", "1 2 3 4 5 6")).toEqual({ ok: false, reason: "too_many_words" });
    expect((await getEssayState(u.id, "abroad")).essay).toMatchObject({ status: "draft", content: "один" });

    expect(await submitEssay(u.id, "abroad", "один два три")).toEqual({ ok: true, words: 3 });
    expect(await saveDraft(u.id, "abroad", "позже")).toEqual({ ok: false, reason: "submitted" });
    await setSetting("essay", { ...open, task: { ky: "Башка", ru: "Другое" } });
    expect((await getEssayState(u.id, "abroad")).essay).toMatchObject({ status: "submitted", content: "один два три", task: open.task });
  });
});
