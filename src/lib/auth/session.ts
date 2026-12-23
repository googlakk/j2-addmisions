import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { isProd } from "@/lib/env";

export const SESSION_COOKIE = "j2s";
const SESSION_DAYS = 30;

const tokenId = (token: string) => createHash("sha256").update(token).digest("hex");

export type Role = (typeof schema.roleEnum.enumValues)[number];
export type CurrentUser = typeof schema.users.$inferSelect;

/**
 * Creates a session and closes every other session of this user:
 * one account, one active device. The replaced session is logged.
 */
export async function createSession(userId: string) {
  const h = await headers();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);

  const replaced = await db.transaction(async (tx) => {
    const old = await tx
      .delete(schema.sessions)
      .where(eq(schema.sessions.userId, userId))
      .returning({ id: schema.sessions.id });
    await tx.insert(schema.sessions).values({
      id: tokenId(token),
      userId,
      expiresAt,
      userAgent: h.get("user-agent")?.slice(0, 300),
      ip: clientIp(h),
    });
    if (old.length > 0) {
      await tx
        .update(schema.attempts)
        .set({ sessionSwitches: sql`${schema.attempts.sessionSwitches} + 1` })
        .where(and(eq(schema.attempts.userId, userId), eq(schema.attempts.status, "in_progress")));
    }
    return old.length;
  });
  if (replaced > 0) {
    await audit("session.replaced", { actorId: userId, entity: "user", entityId: userId, meta: { replaced } });
  }

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, tokenId(token)));
  jar.delete(SESSION_COOKIE);
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, tokenId(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
});

export async function requireUser(locale: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  return user;
}

export async function requireRole(roles: Role[], locale = "ru"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/admin`);
  if (!roles.includes(user.role)) redirect(`/${locale}/admin/forbidden`);
  return user;
}

/** For route handlers: returns null instead of redirecting. */
export async function userWithRole(roles: Role[]) {
  const user = await getCurrentUser();
  return user && roles.includes(user.role) ? user : null;
}

export function clientIp(h: Headers): string {
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "0.0.0.0").trim();
}

export const STAFF_ROLES: Role[] = ["methodist", "support", "finance", "management", "admin"];
