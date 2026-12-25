"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { profileSchema } from "@/lib/profile";
import { redeemFreeCode, startPayment } from "@/lib/payments/service";
import { startAttempt } from "@/lib/testing/attempts";
import { isLocale } from "@/lib/i18n";
import { audit } from "@/lib/audit";
import { isTrack } from "@/lib/tracks";

const loc = (f: FormData) => {
  const l = String(f.get("locale"));
  return isLocale(l) ? l : "ky";
};

export type ProfileState = { errors?: Record<string, string>; values?: Record<string, string> };

export async function saveProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const locale = loc(form);
  const user = await requireUser(locale);
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values };
  }
  const v = parsed.data;
  const now = new Date();
  try {
    await db
      .update(schema.users)
      .set({
        fullName: v.fullName.replace(/\s+/g, " "),
        birthDate: v.birthDate,
        email: v.email || null,
        grade: Number(v.grade),
        school: v.school,
        region: v.region,
        district: v.district,
        testLang: v.testLang,
        parentPhone: v.parentPhone,
        source: v.source,
        consentAt: user.consentAt ?? now,
        parentConsentAt: v.parentConsent === "on" ? (user.parentConsentAt ?? now) : null,
        profileCompletedAt: user.profileCompletedAt ?? now,
        updatedAt: now,
      })
      .where(eq(schema.users.id, user.id));
  } catch (e) {
    if ((e as { cause?: { constraint?: string } }).cause?.constraint === "users_name_birth_uq" ||
        (e as { constraint?: string }).constraint === "users_name_birth_uq") {
      return { errors: { fullName: "duplicate_person" }, values };
    }
    throw e;
  }
  redirect(`/${locale}/cabinet`);
}

export type PayState = { error?: string };

export async function payAction(_: PayState, form: FormData): Promise<PayState> {
  const locale = loc(form);
  const user = await requireUser(locale);
  const track = form.get("track");
  const res = await startPayment(user.id, locale, isTrack(track) ? track : "college");
  if (!res.ok) return { error: res.reason };
  redirect(res.payUrl);
}

export async function freeCodeAction(_: PayState, form: FormData): Promise<PayState> {
  const locale = loc(form);
  const user = await requireUser(locale);
  const res = await redeemFreeCode(user.id, String(form.get("code") ?? ""));
  if (!res.ok) return { error: res.reason };
  redirect(`/${locale}/cabinet/college`);
}

export type StartState = { error?: string };

export async function startTestAction(_: StartState, form: FormData): Promise<StartState> {
  const locale = loc(form);
  const user = await requireUser(locale);
  const kind = form.get("kind") === "main" ? "main" : "practice";
  const lang = user.testLang ?? (locale === "ru" ? "ru" : "ky");
  const res = await startAttempt(user.id, kind, lang);
  if (!res.ok) {
    await audit("attempt.start_refused", { actorId: user.id, meta: { kind, reason: res.reason } });
    return { error: res.reason };
  }
  redirect(`/${locale}/test/${res.attemptId}`);
}
