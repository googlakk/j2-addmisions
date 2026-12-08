"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizeKgPhone } from "@/lib/phone";
import { sendOtp, verifyOtp } from "@/lib/auth/otp";
import { clientIp, createSession, destroySession, getCurrentUser, STAFF_ROLES } from "@/lib/auth/session";
import { UTM_COOKIE } from "@/lib/cookies";
import { isLocale } from "@/lib/i18n";

export type AuthState =
  | { step: "phone"; error?: string; retryAfter?: number }
  | { step: "code"; phone: string; error?: string; devCode?: string; retryAfter?: number };

export async function requestCode(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = String(form.get("locale"));
  const phone = normalizeKgPhone(String(form.get("phone") ?? ""));
  if (!phone) return { step: "phone", error: "phone" };
  const res = await sendOtp(phone, clientIp(await headers()), locale === "ru" ? "ru" : "ky");
  if (!res.ok) {
    if (res.reason === "cooldown") return { step: "code", phone, error: "cooldown", retryAfter: res.retryAfterSec };
    return { step: "phone", error: res.reason, retryAfter: res.retryAfterSec };
  }
  return { step: "code", phone, devCode: res.devCode, retryAfter: 60 };
}

export async function confirmCode(prev: AuthState, form: FormData): Promise<AuthState> {
  const locale = String(form.get("locale"));
  const loc = isLocale(locale) ? locale : "ky";
  const phone = normalizeKgPhone(String(form.get("phone") ?? ""));
  if (!phone) return { step: "phone", error: "phone" };
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const res = await verifyOtp(phone, code);
  if (!res.ok) return { step: "code", phone, error: res.reason, devCode: prev.step === "code" ? prev.devCode : undefined };

  let user = await db.query.users.findFirst({ where: eq(schema.users.phone, phone) });
  if (!user) {
    const jar = await cookies();
    let utm: Record<string, string> | null = null;
    try {
      utm = JSON.parse(jar.get(UTM_COOKIE)?.value ?? "null");
    } catch {}
    [user] = await db
      .insert(schema.users)
      .values({ phone, utm: utm ?? undefined, promoCode: utm?.promo })
      .onConflictDoNothing()
      .returning();
    user ??= await db.query.users.findFirst({ where: eq(schema.users.phone, phone) });
  }
  await createSession(user!.id);

  const next = String(form.get("next") ?? "");
  if (next.startsWith(`/${loc}/`) && !next.startsWith("//")) redirect(next);
  if (STAFF_ROLES.includes(user!.role)) redirect(`/${loc}/admin`);
  redirect(user!.profileCompletedAt ? `/${loc}/cabinet` : `/${loc}/profile`);
}

export async function logout(form: FormData) {
  const locale = String(form.get("locale"));
  await destroySession();
  redirect(`/${isLocale(locale) ? locale : "ky"}`);
}

export async function currentUserRole() {
  return (await getCurrentUser())?.role ?? null;
}
