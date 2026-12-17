"use server";

import { cookies, headers } from "next/headers";
import { db, schema } from "@/db";
import { leadSchema } from "@/lib/leads";
import { redis } from "@/lib/redis";
import { notifyStaff } from "@/lib/notify/telegram";
import { isSiteLocale } from "@/lib/i18n";
import { UTM_COOKIE } from "@/lib/cookies";

export type LeadState = { ok?: boolean; errors?: Record<string, string>; formError?: string };

const LIMIT_PER_HOUR = 5;

/** Saves a consultation or partnership request from the public site and tells the staff chat. */
export async function submitLead(_: LeadState, form: FormData): Promise<LeadState> {
  // Honeypot: real people never see or fill this field.
  if (String(form.get("website") ?? "") !== "") return { ok: true };

  const raw = Object.fromEntries(["kind", "name", "phone", "email", "organisation", "message"].map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = leadSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors };
  }
  const v = parsed.data;
  const l = String(form.get("locale") ?? "");
  const locale = isSiteLocale(l) ? l : "en";

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  try {
    const key = `lead:ip:${ip}`;
    const [[, n]] = (await redis.multi().incr(key).expire(key, 3600, "NX").exec()) as [[unknown, number]];
    if (n > LIMIT_PER_HOUR) return { formError: "errRate" };
  } catch {
    // Redis down: accept the request rather than lose it.
  }

  let utm: unknown = null;
  try {
    const c = (await cookies()).get(UTM_COOKIE)?.value;
    utm = c ? JSON.parse(c) : null;
  } catch {}

  try {
    await db.insert(schema.leads).values({
      kind: v.kind,
      name: v.name,
      phone: v.phone || null,
      email: v.email || null,
      organisation: v.organisation || null,
      message: v.message || null,
      locale,
      utm,
    });
  } catch (e) {
    console.error("lead insert failed", e);
    return { formError: "errFail" };
  }

  await notifyStaff(
    [
      v.kind === "partner" ? "🤝 Новая заявка: партнёрство" : "🎓 Новая заявка: консультация",
      `Имя: ${v.name}`,
      v.organisation && `Организация: ${v.organisation}`,
      v.phone && `Телефон: ${v.phone}`,
      v.email && `Email: ${v.email}`,
      v.message && `Сообщение: ${v.message}`,
      `Язык сайта: ${locale.toUpperCase()}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return { ok: true };
}
