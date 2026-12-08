"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { audit } from "@/lib/audit";
import { OPTION_IDS, csvRowToInput, parseCsv, questionInput, CSV_COLUMNS } from "@/lib/admin/questions";
import { checkScheme } from "@/lib/testing/engine";
import type { TestSection } from "@/db/schema";
import type { ActionState } from "./admin";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const loc = (f: FormData) => (str(f, "locale") === "ky" ? "ky" : "ru");

/** While a test of this pool is published, its bank is frozen: changes go through a new version. */
export async function bankFrozen(pool: "main" | "practice") {
  const t = await db.query.tests.findFirst({ where: and(eq(schema.tests.kind, pool), eq(schema.tests.status, "published")) });
  return !!t;
}

function formToInput(form: FormData) {
  return {
    type: str(form, "type"),
    pool: str(form, "pool"),
    subject: str(form, "subject"),
    topic: str(form, "topic"),
    difficulty: str(form, "difficulty"),
    points: str(form, "points") || "1",
    stemKy: str(form, "stemKy"),
    stemRu: str(form, "stemRu"),
    options: OPTION_IDS.map((id) => ({ id, ky: str(form, `opt_${id}_ky`), ru: str(form, `opt_${id}_ru`), correct: form.getAll("correct").includes(id) })),
    numberValue: str(form, "numberValue"),
    tolerance: str(form, "tolerance"),
    accepted: str(form, "accepted"),
  };
}

export async function saveQuestion(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "questions", "edit");
  const parsed = questionInput.safeParse(formToInput(form));
  if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join(". ") };
  const id = str(form, "id");
  if (await bankFrozen(parsed.data.pool)) return { error: "Тест этого набора опубликован: банк заблокирован. Создайте новую версию теста" };
  if (id) {
    const before = await db.query.questions.findFirst({ where: eq(schema.questions.id, id) });
    if (before && before.pool !== parsed.data.pool && (await bankFrozen(before.pool))) return { error: "Исходный набор заблокирован" };
    await db.update(schema.questions).set({ ...parsed.data, updatedAt: new Date() }).where(eq(schema.questions.id, id));
    await audit("question.updated", { actorId: actor.id, entity: "question", entityId: id });
  } else {
    const [row] = await db.insert(schema.questions).values({ ...parsed.data, createdBy: actor.id }).returning({ id: schema.questions.id });
    await audit("question.created", { actorId: actor.id, entity: "question", entityId: row.id });
    redirect(`/${loc(form)}/admin/questions/${row.id}?saved=1`);
  }
  revalidatePath(`/${loc(form)}/admin/questions`);
  return { ok: "Сохранено" };
}

export async function archiveQuestion(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "questions", "edit");
  const id = str(form, "id");
  const q = await db.query.questions.findFirst({ where: eq(schema.questions.id, id) });
  if (!q) return { error: "Не найден" };
  if (await bankFrozen(q.pool)) return { error: "Банк заблокирован опубликованным тестом" };
  await db.update(schema.questions).set({ archived: !q.archived, updatedAt: new Date() }).where(eq(schema.questions.id, id));
  await audit(q.archived ? "question.restored" : "question.archived", { actorId: actor.id, entity: "question", entityId: id });
  revalidatePath(`/${loc(form)}/admin/questions/${id}`);
  return { ok: q.archived ? "Возвращён в банк" : "Убран в архив" };
}

export async function importQuestions(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "questions", "edit");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Выберите CSV-файл" };
  if (file.size > 5 * 1024 * 1024) return { error: "Файл больше 5 МБ" };
  const [header, ...rows] = parseCsv(await file.text());
  const missing = CSV_COLUMNS.filter((c) => !header?.map((h) => h.trim()).includes(c));
  if (missing.length) return { error: `Нет колонок: ${missing.join(", ")}. Скачайте шаблон` };
  const h = header.map((x) => x.trim());
  const ok: (typeof schema.questions.$inferInsert)[] = [];
  const errors: string[] = [];
  rows.forEach((r, i) => {
    const p = questionInput.safeParse(csvRowToInput(h, r));
    if (p.success) ok.push({ ...p.data, createdBy: actor.id });
    else errors.push(`строка ${i + 2}: ${p.error.issues.map((x) => x.message).join("; ")}`);
  });
  if (errors.length) return { error: `Ничего не загружено. Исправьте ошибки: ${errors.slice(0, 8).join(" · ")}${errors.length > 8 ? ` и ещё ${errors.length - 8}` : ""}` };
  for (const pool of new Set(ok.map((q) => q.pool!))) {
    if (await bankFrozen(pool)) return { error: `Набор «${pool}» заблокирован опубликованным тестом` };
  }
  if (ok.length) await db.insert(schema.questions).values(ok);
  await audit("question.imported", { actorId: actor.id, meta: { count: ok.length, file: file.name } });
  revalidatePath(`/${loc(form)}/admin/questions`);
  return { ok: `Загружено вопросов: ${ok.length}` };
}

/* ---------- tests (constructor) ---------- */

const sectionsSchema = (raw: string): TestSection[] | null => {
  try {
    const v = JSON.parse(raw) as TestSection[];
    if (!Array.isArray(v) || !v.length) return null;
    for (const s of v) {
      if (!s.id || !s.title?.ky || !s.title?.ru || !Array.isArray(s.rules) || !s.rules.length) return null;
      for (const r of s.rules) if (!r.subject || !(r.count > 0)) return null;
    }
    return v.map((s) => ({
      id: s.id,
      title: { ky: s.title.ky.trim(), ru: s.title.ru.trim() },
      timeLimitSec: s.timeLimitSec && s.timeLimitSec > 0 ? Math.round(s.timeLimitSec) : undefined,
      rules: s.rules.map((r) => ({ subject: r.subject.trim().toLowerCase(), topic: r.topic?.trim().toLowerCase() || undefined, difficulty: r.difficulty || undefined, count: Math.round(r.count) })),
    }));
  } catch {
    return null;
  }
};

export async function saveTest(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "tests", "edit");
  const id = str(form, "id");
  const sections = sectionsSchema(str(form, "sections"));
  if (!sections) return { error: "Проверьте разделы: у каждого нужны названия на двух языках и хотя бы одно правило" };
  const values = {
    title: { ky: str(form, "titleKy"), ru: str(form, "titleRu") },
    kind: (str(form, "kind") === "practice" ? "practice" : "main") as "main" | "practice",
    durationSec: Math.round(Number(str(form, "durationMin")) * 60),
    passScore: str(form, "passScore") ? Number(str(form, "passScore")) : null,
    sections,
    updatedAt: new Date(),
  };
  if (!values.title.ky || !values.title.ru || !(values.durationSec > 0)) return { error: "Нужны название на двух языках и длительность" };
  if (id) {
    const t = await db.query.tests.findFirst({ where: eq(schema.tests.id, id) });
    if (!t) return { error: "Тест не найден" };
    if (t.status !== "draft") return { error: "Опубликованный тест не редактируется. Создайте новую версию" };
    await db.update(schema.tests).set(values).where(eq(schema.tests.id, id));
    await audit("test.updated", { actorId: actor.id, entity: "test", entityId: id });
    revalidatePath(`/${loc(form)}/admin/tests/${id}`);
    return { ok: "Черновик сохранён" };
  }
  const [row] = await db.insert(schema.tests).values(values).returning({ id: schema.tests.id });
  await audit("test.created", { actorId: actor.id, entity: "test", entityId: row.id });
  redirect(`/${loc(form)}/admin/tests/${row.id}`);
}

export async function publishTest(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "publish", "edit");
  const id = str(form, "id");
  const t = await db.query.tests.findFirst({ where: eq(schema.tests.id, id) });
  if (!t || t.status !== "draft") return { error: "Публиковать можно только черновик" };
  const bank = await db
    .select({ id: schema.questions.id, type: schema.questions.type, subject: schema.questions.subject, topic: schema.questions.topic, difficulty: schema.questions.difficulty, options: schema.questions.options })
    .from(schema.questions)
    .where(and(eq(schema.questions.pool, t.kind), eq(schema.questions.archived, false)));
  const problems = checkScheme(t.sections, bank);
  if (problems.length) return { error: `В банке не хватает вопросов: ${problems.map((p) => `${p.rule} нужно ${p.need}, есть ${p.have}`).join("; ")}` };
  const live = await db.query.attempts.findFirst({ where: and(eq(schema.attempts.kind, t.kind), eq(schema.attempts.status, "in_progress")) });
  if (t.kind === "main" && live) return { error: "Идут попытки основного теста: публикация новой версии сейчас запрещена" };
  await db.transaction(async (tx) => {
    await tx.update(schema.tests).set({ status: "archived" }).where(and(eq(schema.tests.kind, t.kind), eq(schema.tests.status, "published")));
    await tx.update(schema.tests).set({ status: "published", publishedAt: new Date(), publishedBy: actor.id }).where(eq(schema.tests.id, id));
  });
  await audit("test.published", { actorId: actor.id, entity: "test", entityId: id, meta: { version: t.version } });
  revalidatePath(`/${loc(form)}/admin/tests`);
  return { ok: "Опубликован. Тест и банк заблокированы от правок" };
}

/** Changing a published test: copy it to a new draft version, logged. */
export async function newVersion(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "tests", "edit");
  const t = await db.query.tests.findFirst({ where: eq(schema.tests.id, str(form, "id")) });
  if (!t) return { error: "Не найден" };
  const [row] = await db
    .insert(schema.tests)
    .values({ kind: t.kind, title: t.title, durationSec: t.durationSec, passScore: t.passScore, sections: t.sections, version: t.version + 1, parentId: t.parentId ?? t.id })
    .returning({ id: schema.tests.id });
  await audit("test.new_version", { actorId: actor.id, entity: "test", entityId: row.id, meta: { from: t.id, version: t.version + 1 } });
  redirect(`/${loc(form)}/admin/tests/${row.id}`);
}

/** Admin: withdraw a published test (e.g. to fix the bank). Logged; refused while attempts are running. */
export async function withdrawTest(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "publish", "edit");
  const t = await db.query.tests.findFirst({ where: eq(schema.tests.id, str(form, "id")) });
  if (!t || t.status !== "published") return { error: "Тест не опубликован" };
  const live = await db.query.attempts.findFirst({ where: and(eq(schema.attempts.testId, t.id), eq(schema.attempts.status, "in_progress")) });
  if (live) return { error: "Идут попытки этого теста: снять с публикации нельзя" };
  await db.update(schema.tests).set({ status: "archived" }).where(eq(schema.tests.id, t.id));
  await audit("test.withdrawn", { actorId: actor.id, entity: "test", entityId: t.id });
  revalidatePath(`/${loc(form)}/admin/tests`);
  return { ok: "Снят с публикации, банк разблокирован" };
}
