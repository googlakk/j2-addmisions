import { sql } from "drizzle-orm";
import { db, schema } from "@/db";

export async function resetDb() {
  await db.execute(sql`truncate essays, answers, attempts, payment_events, payments, free_codes, sessions, audit_log, questions, tests, settings, users, waves restart identity cascade`);
}

export async function makeUser(over: Partial<typeof schema.users.$inferInsert> = {}) {
  const phone = over.phone ?? `+99670${Math.floor(1000000 + Math.random() * 8999999)}`;
  const [u] = await db
    .insert(schema.users)
    .values({ phone, fullName: "Test User " + phone, birthDate: "2009-05-01", testLang: "ru", profileCompletedAt: new Date(), ...over })
    .returning();
  return u;
}

export function q(subject: string, topic: string, difficulty: number, pool: "main" | "practice" = "main") {
  return {
    type: "single" as const,
    pool,
    subject,
    topic,
    difficulty,
    points: 1,
    stem: { ky: `${topic} ky`, ru: `${topic} ru` },
    options: [
      { id: "a", ky: "A", ru: "A" },
      { id: "b", ky: "B", ru: "B" },
      { id: "c", ky: "C", ru: "C" },
    ],
    answer: { kind: "choice" as const, correct: ["b"] },
  };
}
