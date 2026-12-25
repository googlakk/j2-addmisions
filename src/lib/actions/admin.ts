"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { audit } from "@/lib/audit";
import { normalizeKgPhone } from "@/lib/phone";
import { refundPayment, reconcile } from "@/lib/payments/service";
import { setSetting } from "@/lib/settings";
import { TRACKS, type Track } from "@/lib/tracks";
import type { Role } from "@/lib/auth/session";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const loc = (f: FormData) => (str(f, "locale") === "ky" ? "ky" : "ru");

export type ActionState = { ok?: string; error?: string };

/** Support: correct a participant's profile. Every change is logged with before/after. */
export async function updateParticipant(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "participants", "edit");
  const id = str(form, "id");
  const before = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!before || before.role !== "participant") return { error: "Участник не найден" };
  const patch = {
    fullName: str(form, "fullName") || before.fullName,
    birthDate: str(form, "birthDate") || before.birthDate,
    school: str(form, "school") || before.school,
    district: str(form, "district") || before.district,
    region: str(form, "region") || before.region,
    testLang: (str(form, "testLang") as "ky" | "ru") || before.testLang,
    grade: Number(str(form, "grade")) || before.grade,
    parentPhone: normalizeKgPhone(str(form, "parentPhone")) ?? before.parentPhone,
    waveId: str(form, "waveId") || null,
    updatedAt: new Date(),
  };
  try {
    await db.update(schema.users).set(patch).where(eq(schema.users.id, id));
  } catch {
    return { error: "Не сохранено: такие ФИО и дата рождения уже есть у другого участника" };
  }
  const changed = Object.fromEntries(
    Object.entries(patch).filter(([k, v]) => k !== "updatedAt" && String(v ?? "") !== String((before as Record<string, unknown>)[k] ?? "")),
  );
  await audit("participant.updated", { actorId: actor.id, entity: "user", entityId: id, meta: { changed, reason: str(form, "reason") } });
  revalidatePath(`/${loc(form)}/admin/participants/${id}`);
  return { ok: "Сохранено" };
}

/** Finance only: refund with a mandatory reason. */
export async function refundAction(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "payments", "edit");
  try {
    await refundPayment(str(form, "paymentId"), actor.id, str(form, "reason"));
  } catch (e) {
    return { error: (e as Error).message === "reason_required" ? "Укажите причину возврата" : "Возврат невозможен" };
  }
  revalidatePath(`/${loc(form)}/admin/payments`);
  return { ok: "Возврат проведён" };
}

export async function createFreeCode(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "payments", "edit");
  const code = str(form, "code").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const note = str(form, "note");
  const maxUses = Math.max(1, Math.min(10000, Number(str(form, "maxUses")) || 1));
  if (code.length < 4 || note.length < 2) return { error: "Нужны код (от 4 символов) и назначение" };
  const ins = await db.insert(schema.freeCodes).values({ code, note, maxUses, createdBy: actor.id }).onConflictDoNothing().returning();
  if (!ins.length) return { error: "Такой код уже есть" };
  await audit("free_code.created", { actorId: actor.id, entity: "free_code", entityId: code, meta: { note, maxUses } });
  revalidatePath(`/${loc(form)}/admin/payments`);
  return { ok: `Код ${code} создан` };
}

export async function reconcileAction(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "payments", "edit");
  const day = new Date(str(form, "day") || Date.now() - 86400_000);
  const issues = await reconcile(day);
  if (!issues) return { error: "Эта платёжная система не отдаёт реестр. Сверяйте по её кабинету" };
  await audit("payment.reconciled", { actorId: actor.id, meta: { day: day.toISOString().slice(0, 10), issues } });
  return { ok: issues.length ? `Расхождений: ${issues.length}. Подробности в журнале` : "Расхождений нет" };
}

export async function saveWave(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "settings", "edit");
  const id = str(form, "id");
  const values = {
    name: str(form, "name"),
    opensAt: new Date(`${str(form, "opensAt")}:00+06:00`),
    closesAt: new Date(`${str(form, "closesAt")}:00+06:00`),
    capacity: Number(str(form, "capacity")) || null,
  };
  if (!values.name || isNaN(+values.opensAt) || isNaN(+values.closesAt) || values.closesAt <= values.opensAt) return { error: "Проверьте название и время" };
  if (id) await db.update(schema.waves).set(values).where(eq(schema.waves.id, id));
  else await db.insert(schema.waves).values(values);
  await audit(id ? "wave.updated" : "wave.created", { actorId: actor.id, entity: "wave", entityId: id || undefined, meta: values });
  revalidatePath(`/${loc(form)}/admin/settings`);
  return { ok: "Волна сохранена" };
}

export async function saveSaleClose(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "settings", "edit");
  const v = str(form, "saleClosesAt");
  const d = new Date(`${v}:00+06:00`);
  if (isNaN(+d)) return { error: "Неверная дата" };
  await setSetting("sale_closes_at", d.toISOString());
  await audit("settings.sale_closes_at", { actorId: actor.id, meta: { value: d.toISOString() } });
  revalidatePath(`/${loc(form)}/admin/settings`);
  return { ok: "Сохранено" };
}

/** Admin: price of each admission. Checkouts already opened keep the old price. */
export async function savePrices(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "settings", "edit");
  const value = Object.fromEntries(TRACKS.map((t) => [t, Number(str(form, t))])) as Record<Track, number>;
  if (Object.values(value).some((v) => !Number.isInteger(v) || v < 1 || v > 1_000_000)) return { error: "Цена: целое число сомов больше нуля" };
  await setSetting("prices", value);
  await audit("settings.prices", { actorId: actor.id, meta: value });
  revalidatePath(`/${loc(form)}/admin/settings`);
  return { ok: "Сохранено" };
}

/** Admin: who writes the essay, its task and limits. */
export async function saveEssaySettings(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "settings", "edit");
  const limit = (k: string) => (str(form, k) ? Number(str(form, k)) : null);
  const closes = str(form, "closesAt");
  const closesAt = closes ? new Date(`${closes}:00+06:00`) : null;
  const value = {
    tracks: TRACKS.filter((t) => form.getAll("tracks").includes(t)),
    task: { ky: str(form, "taskKy").slice(0, 5000), ru: str(form, "taskRu").slice(0, 5000) },
    minWords: limit("minWords"),
    maxWords: limit("maxWords"),
    closesAt: closesAt && !isNaN(+closesAt) ? closesAt.toISOString() : null,
  };
  if (closesAt && isNaN(+closesAt)) return { error: "Неверная дата" };
  if ([value.minWords, value.maxWords].some((n) => n !== null && (!Number.isInteger(n) || n < 1))) return { error: "Число слов: целое, больше нуля" };
  if (value.minWords && value.maxWords && value.minWords > value.maxWords) return { error: "Минимум слов больше максимума" };
  if (!value.task.ky !== !value.task.ru) return { error: "Нужно задание на обоих языках" };
  await setSetting("essay", value);
  await audit("settings.essay", { actorId: actor.id, meta: value });
  revalidatePath(`/${loc(form)}/admin/settings`);
  return { ok: "Сохранено" };
}

export async function setStaffRole(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "settings", "edit");
  const phone = normalizeKgPhone(str(form, "phone"));
  const role = str(form, "role") as Role;
  if (!phone || !["participant", "methodist", "support", "finance", "management", "admin"].includes(role)) return { error: "Проверьте номер и роль" };
  if (phone === actor.phone && role !== "admin") return { error: "Нельзя снять роль администратора с себя" };
  const [u] = await db
    .insert(schema.users)
    .values({ phone, role, fullName: str(form, "fullName") || null })
    .onConflictDoUpdate({ target: schema.users.phone, set: { role } })
    .returning();
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
  await audit("role.set", { actorId: actor.id, entity: "user", entityId: u.id, meta: { role } });
  revalidatePath(`/${loc(form)}/admin/settings`);
  return { ok: `Роль сохранена: ${phone}` };
}

export async function goSearch(form: FormData) {
  redirect(`/${loc(form)}/admin/participants?q=${encodeURIComponent(str(form, "q"))}`);
}

const LEAD_STATUSES = ["new", "in_progress", "done", "spam"] as const;

/** Support: move a site request through new → in progress → done (or spam), with an internal note. */
export async function updateLead(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "leads", "edit");
  const id = str(form, "id");
  const status = str(form, "status") as (typeof LEAD_STATUSES)[number];
  if (!LEAD_STATUSES.includes(status)) return { error: "Неверный статус" };
  const note = str(form, "note").slice(0, 2000) || null;
  const [row] = await db.update(schema.leads).set({ status, note, updatedAt: new Date() }).where(eq(schema.leads.id, id)).returning({ id: schema.leads.id });
  if (!row) return { error: "Заявка не найдена" };
  await audit("lead.update", { actorId: actor.id, entity: "lead", entityId: id, meta: { status } });
  revalidatePath(`/${loc(form)}/admin/leads`);
  return { ok: "Сохранено" };
}

/** Admin: public contacts shown on the GPI site. */
export async function saveSiteContacts(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await guard(loc(form), "settings", "edit");
  const value = { whatsapp: str(form, "whatsapp").slice(0, 40), email: str(form, "email").slice(0, 160), instagram: str(form, "instagram").slice(0, 200) };
  if (value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) return { error: "Проверьте email" };
  await setSetting("site_contacts", value);
  await audit("settings.site_contacts", { actorId: actor.id, meta: value });
  revalidatePath(`/${loc(form)}/admin/settings`);
  for (const l of ["en", "ru", "ky"]) revalidatePath(`/${l}`);
  return { ok: "Сохранено" };
}
