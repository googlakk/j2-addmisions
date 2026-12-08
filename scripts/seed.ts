/**
 * Demo data for local development: waves, one staff account per role,
 * a small question bank in both languages, a main and a practice test.
 * Run: npm run db:seed   (never against production)
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";

const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://j2:j2@localhost:5432/j2" });
const db = drizzle(pool, { schema });

const staff: [string, (typeof schema.roleEnum.enumValues)[number], string][] = [
  ["+996700000001", "admin", "Администратор"],
  ["+996700000002", "methodist", "Методист"],
  ["+996700000003", "support", "Поддержка"],
  ["+996700000004", "finance", "Финансы"],
  ["+996700000005", "management", "Руководство"],
];

const choice = (subject: string, topic: string, difficulty: number, ky: string, ru: string, opts: [string, string][], correct: number, pool: "main" | "practice" = "main") => ({
  type: "single" as const,
  pool,
  subject,
  topic,
  difficulty,
  points: 1,
  stem: { ky, ru },
  options: opts.map(([k, r], i) => ({ id: String.fromCharCode(97 + i), ky: k, ru: r })),
  answer: { kind: "choice" as const, correct: [String.fromCharCode(97 + correct)] },
});

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed production");
  const now = Date.now();
  await db.insert(schema.waves).values([
    { name: "Демо (открыта сейчас)", opensAt: new Date(now - 3600_000), closesAt: new Date(now + 6 * 3600_000), capacity: 5000 },
    { name: "Волна 1", opensAt: new Date("2027-02-21T09:00:00+06:00"), closesAt: new Date("2027-02-21T09:30:00+06:00"), capacity: 5000 },
    { name: "Волна 2", opensAt: new Date("2027-02-21T13:00:00+06:00"), closesAt: new Date("2027-02-21T13:30:00+06:00"), capacity: 5000 },
  ]);
  for (const [phone, role, fullName] of staff) {
    await db.insert(schema.users).values({ phone, role, fullName }).onConflictDoNothing();
  }
  await db.insert(schema.freeCodes).values({ code: "GRANT-DEMO", note: "Демо-грант", maxUses: 10 }).onConflictDoNothing();

  const qs = [];
  for (let i = 1; i <= 12; i++) {
    const a = i + 3;
    const b = i * 2;
    qs.push(choice("math", "arithmetic", (i % 3) + 1, `${a} + ${b} канчага барабар?`, `Чему равно ${a} + ${b}?`, [[`${a + b}`, `${a + b}`], [`${a + b + 1}`, `${a + b + 1}`], [`${a + b - 2}`, `${a + b - 2}`], [`${a * b}`, `${a * b}`]], 0));
  }
  for (let i = 1; i <= 8; i++) {
    qs.push(choice("logic", "sequences", 2, `Катарды улантыңыз: ${i}, ${i * 2}, ${i * 4}, …`, `Продолжите ряд: ${i}, ${i * 2}, ${i * 4}, …`, [[`${i * 6}`, `${i * 6}`], [`${i * 8}`, `${i * 8}`], [`${i * 5}`, `${i * 5}`]], 1));
  }
  qs.push({ type: "number" as const, pool: "main" as const, subject: "math", topic: "percent", difficulty: 2, points: 2, stem: { ky: "72нин 25%ы канча?", ru: "Сколько составляет 25% от 72?" }, options: [], answer: { kind: "number" as const, value: 18, tolerance: 0 } });
  qs.push({ type: "text" as const, pool: "main" as const, subject: "logic", topic: "words", difficulty: 1, points: 1, stem: { ky: "Кыргызстандын борбор шаары?", ru: "Столица Кыргызстана?" }, options: [], answer: { kind: "text" as const, accepted: ["Бишкек"] } });
  for (let i = 1; i <= 5; i++) {
    qs.push(choice("math", "arithmetic", 1, `${i} × 3 = ?`, `${i} × 3 = ?`, [[`${i * 3}`, `${i * 3}`], [`${i * 3 + 1}`, `${i * 3 + 1}`], [`${i + 3}`, `${i + 3}`]], 0, "practice"));
  }
  await db.insert(schema.questions).values(qs);

  await db.insert(schema.tests).values([
    {
      kind: "main",
      title: { ky: "Биринчи тур 2027 (демо)", ru: "Первый тур 2027 (демо)" },
      status: "published",
      publishedAt: new Date(),
      durationSec: 30 * 60,
      passScore: 8,
      sections: [
        { id: "math", title: { ky: "Математика", ru: "Математика" }, rules: [{ subject: "math", topic: "arithmetic", count: 6 }, { subject: "math", topic: "percent", count: 1 }] },
        { id: "logic", title: { ky: "Логика", ru: "Логика" }, timeLimitSec: 10 * 60, rules: [{ subject: "logic", count: 5 }] },
      ],
    },
    {
      kind: "practice",
      title: { ky: "Сынамык тест", ru: "Пробный тест" },
      status: "published",
      publishedAt: new Date(),
      durationSec: 10 * 60,
      sections: [{ id: "p", title: { ky: "Сынамык", ru: "Пробный" }, rules: [{ subject: "math", count: 3 }] }],
    },
  ]);
  console.log("Seeded. Staff logins:", staff.map(([p, r]) => `${r}: ${p}`).join(", "));
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
