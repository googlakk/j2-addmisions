import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { getSetting, isSaleOpen } from "@/lib/settings";
import { TRACKS, type Track } from "@/lib/tracks";
import { activeProvider, getProvider } from "./index";
import { InvalidSignatureError, type WebhookEvent } from "./types";

export const PAYMENT_TTL_MIN = 30;
type Payment = typeof schema.payments.$inferSelect;

/** Marks unpaid payments older than 30 minutes as expired. Cheap; safe to call often. */
export async function expireStalePayments(userId?: string) {
  await db
    .update(schema.payments)
    .set({ status: "expired" })
    .where(
      and(
        inArray(schema.payments.status, ["created", "pending"]),
        lt(schema.payments.expiresAt, new Date()),
        userId ? eq(schema.payments.userId, userId) : undefined,
      ),
    );
}

export async function getPaymentState(userId: string, track: Track) {
  await expireStalePayments(userId);
  const list = await db.query.payments.findMany({
    where: and(eq(schema.payments.userId, userId), eq(schema.payments.track, track)),
    orderBy: desc(schema.payments.createdAt),
    limit: 10,
  });
  const paid = list.find((p) => p.status === "paid");
  return { paid, latest: list[0] as Payment | undefined, history: list };
}

/** The track to open first in the cabinet: the paid one, else the one last tried, else the college. */
export async function preferredTrack(userId: string): Promise<Track> {
  const list = await db
    .select({ track: schema.payments.track, status: schema.payments.status })
    .from(schema.payments)
    .where(eq(schema.payments.userId, userId))
    .orderBy(desc(schema.payments.createdAt));
  return (list.find((p) => p.status === "paid") ?? list[0])?.track ?? TRACKS[0];
}

const DESCRIPTION: Record<Track, string> = {
  college: "GPI: тест по логике для поступления в колледж",
  abroad: "GPI: поступление за рубеж",
};

export type StartPaymentResult =
  | { ok: true; payUrl: string }
  | { ok: false; reason: "already_paid" | "sale_closed" | "profile_incomplete" | "provider_error" };

/**
 * Starts (or continues) a payment. Only a signed provider notification can
 * mark it paid: returning to the site never does.
 */
export async function startPayment(userId: string, locale: string, track: Track): Promise<StartPaymentResult> {
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user?.profileCompletedAt) return { ok: false, reason: "profile_incomplete" };
  const state = await getPaymentState(userId, track);
  if (state.paid) return { ok: false, reason: "already_paid" };
  if (!(await isSaleOpen(track))) return { ok: false, reason: "sale_closed" };

  const pending = state.history.find((p) => p.status === "pending" && p.payUrl);
  if (pending?.payUrl) return { ok: true, payUrl: pending.payUrl };

  const provider = activeProvider();
  const expiresAt = new Date(Date.now() + PAYMENT_TTL_MIN * 60_000);
  const amount = (await getSetting("prices"))[track];
  const [payment] = await db
    .insert(schema.payments)
    .values({ userId, track, provider: provider.id, amount, expiresAt })
    .returning();

  try {
    const res = await provider.createCheckout({
      paymentId: payment.id,
      amount: payment.amount,
      description: DESCRIPTION[track],
      phone: user.phone,
      email: user.email,
      locale: locale === "ru" ? "ru" : "ky",
      returnUrl: `${env.APP_URL}/${locale}/cabinet/${track}?payment=${payment.id}`,
      webhookUrl: `${env.APP_URL}/api/payments/webhook/${provider.id}`,
      expiresAt,
    });
    await db
      .update(schema.payments)
      .set({ status: "pending", providerPaymentId: res.providerPaymentId, payUrl: res.payUrl })
      .where(eq(schema.payments.id, payment.id));
    return { ok: true, payUrl: res.payUrl };
  } catch (e) {
    await db
      .update(schema.payments)
      .set({ status: "failed", failedReason: String((e as Error).message).slice(0, 300) })
      .where(eq(schema.payments.id, payment.id));
    console.error(`[payments] ${provider.id} checkout failed:`, (e as Error).message);
    return { ok: false, reason: "provider_error" };
  }
}

export type WebhookResult =
  | { status: "ok" | "duplicate" | "ignored" }
  | { status: "invalid_signature" | "unknown_provider" | "unknown_payment" | "amount_mismatch" };

/** Handles a provider notification: verify signature, store once, apply the transition. */
export async function handleWebhook(providerId: string, rawBody: string, headers: Headers): Promise<WebhookResult> {
  const provider = getProvider(providerId);
  if (!provider) return { status: "unknown_provider" };

  let event: WebhookEvent | null;
  try {
    event = await provider.parseWebhook(rawBody, headers);
  } catch (e) {
    if (e instanceof InvalidSignatureError) {
      await audit("payment.webhook.bad_signature", { meta: { providerId } });
      return { status: "invalid_signature" };
    }
    throw e;
  }

  if (!event) return { status: "ignored" };
  const ev = event;

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(schema.paymentEvents)
      .values({ provider: providerId, eventId: ev.eventId, payload: ev.raw as object })
      .onConflictDoNothing()
      .returning({ id: schema.paymentEvents.id });
    if (inserted.length === 0) return { status: "duplicate" as const };

    const [payment] = await tx
      .select()
      .from(schema.payments)
      .where(
        and(
          eq(schema.payments.provider, providerId),
          eq(schema.payments.providerPaymentId, ev.providerPaymentId),
        ),
      )
      .for("update");
    if (!payment) return { status: "unknown_payment" as const };
    await tx
      .update(schema.paymentEvents)
      .set({ paymentId: payment.id })
      .where(eq(schema.paymentEvents.id, inserted[0].id));

    if (ev.outcome === "paid") {
      if (ev.amount !== payment.amount) {
        await tx.insert(schema.auditLog).values({
          action: "payment.amount_mismatch",
          entity: "payment",
          entityId: payment.id,
          meta: { expected: payment.amount, got: ev.amount },
        });
        return { status: "amount_mismatch" as const };
      }
      if (payment.status === "paid" || payment.status === "refunded") return { status: "ignored" as const };
      const otherPaid = await tx
        .select({ id: schema.payments.id })
        .from(schema.payments)
        .where(and(eq(schema.payments.userId, payment.userId), eq(schema.payments.track, payment.track), eq(schema.payments.status, "paid")));
      if (otherPaid.length > 0) {
        // Money arrived twice: keep it visible for finance to refund.
        await tx
          .update(schema.payments)
          .set({ status: "failed", failedReason: "duplicate_paid_needs_refund" })
          .where(eq(schema.payments.id, payment.id));
        await tx.insert(schema.auditLog).values({
          action: "payment.duplicate_paid",
          entity: "payment",
          entityId: payment.id,
        });
        return { status: "ok" as const };
      }
      // Paid even if the 30-minute window passed: the money is real.
      await tx
        .update(schema.payments)
        .set({ status: "paid", paidAt: new Date() })
        .where(eq(schema.payments.id, payment.id));
      await tx.insert(schema.auditLog).values({ action: "payment.paid", entity: "payment", entityId: payment.id });
      return { status: "ok" as const };
    }

    if (ev.outcome === "failed") {
      if (payment.status === "created" || payment.status === "pending") {
        await tx
          .update(schema.payments)
          .set({ status: "failed", failedReason: ev.reason ?? "declined" })
          .where(eq(schema.payments.id, payment.id));
      }
      return { status: "ok" as const };
    }

    // refunded by provider side
    if (payment.status === "paid") {
      await tx
        .update(schema.payments)
        .set({ status: "refunded", refundedAt: new Date(), refundReason: ev.reason ?? "provider" })
        .where(eq(schema.payments.id, payment.id));
    }
    return { status: "ok" as const };
  });
}

/** Only the finance role may call this (checked by the caller). Reason is mandatory. */
export async function refundPayment(paymentId: string, actorId: string, reason: string) {
  if (reason.trim().length < 3) throw new Error("reason_required");
  const payment = await db.query.payments.findFirst({ where: eq(schema.payments.id, paymentId) });
  if (!payment || payment.status !== "paid") throw new Error("not_refundable");
  const provider = getProvider(payment.provider);
  if (provider?.refund && payment.providerPaymentId && payment.amount > 0) {
    await provider.refund(payment.providerPaymentId, payment.amount, reason);
  }
  await db
    .update(schema.payments)
    .set({ status: "refunded", refundedAt: new Date(), refundReason: reason, refundedBy: actorId })
    .where(eq(schema.payments.id, paymentId));
  await audit("payment.refunded", { actorId, entity: "payment", entityId: paymentId, meta: { reason } });
}

export type RedeemResult = { ok: true } | { ok: false; reason: "invalid" | "used_up" | "already_paid" };

/** Free participation in the college test by code (grants, orphans, partners). Each code is counted separately. */
export async function redeemFreeCode(userId: string, rawCode: string): Promise<RedeemResult> {
  const code = rawCode.trim().toUpperCase();
  return db.transaction(async (tx) => {
    const paid = await tx
      .select({ id: schema.payments.id })
      .from(schema.payments)
      .where(and(eq(schema.payments.userId, userId), eq(schema.payments.track, "college"), eq(schema.payments.status, "paid")));
    if (paid.length) return { ok: false as const, reason: "already_paid" as const };
    const exists = await tx.query.freeCodes.findFirst({ where: eq(schema.freeCodes.code, code) });
    if (!exists) return { ok: false as const, reason: "invalid" as const };
    const bumped = await tx
      .update(schema.freeCodes)
      .set({ usedCount: sql`${schema.freeCodes.usedCount} + 1` })
      .where(and(eq(schema.freeCodes.code, code), lt(schema.freeCodes.usedCount, schema.freeCodes.maxUses)))
      .returning({ code: schema.freeCodes.code });
    if (!bumped.length) return { ok: false as const, reason: "used_up" as const };
    await tx.insert(schema.payments).values({
      userId,
      provider: "free",
      providerPaymentId: `free_${code}_${userId}`,
      amount: 0,
      status: "paid",
      paidAt: new Date(),
      freeCode: code,
      expiresAt: new Date(),
    });
    await tx.insert(schema.auditLog).values({
      action: "payment.free_code",
      actorId: userId,
      entity: "free_code",
      entityId: code,
    });
    return { ok: true as const };
  });
}

/** Daily reconciliation against the provider registry. Returns discrepancies, or null if the provider has no registry API. */
export async function reconcile(day: Date) {
  const provider = activeProvider();
  if (!provider.fetchRegistry) return null;
  const registry = await provider.fetchRegistry(day);
  const start = new Date(day);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 86400_000);
  const ours = await db
    .select()
    .from(schema.payments)
    .where(
      and(
        eq(schema.payments.provider, provider.id),
        eq(schema.payments.status, "paid"),
        sql`${schema.payments.paidAt} >= ${start} and ${schema.payments.paidAt} < ${end}`,
      ),
    );
  const byPid = new Map(ours.map((p) => [p.providerPaymentId, p]));
  const issues: { providerPaymentId: string; issue: string }[] = [];
  for (const row of registry) {
    const p = byPid.get(row.providerPaymentId);
    if (!p && row.outcome === "paid") issues.push({ providerPaymentId: row.providerPaymentId, issue: "paid_in_registry_missing_here" });
    else if (p && p.amount !== row.amount) issues.push({ providerPaymentId: row.providerPaymentId, issue: "amount_mismatch" });
    byPid.delete(row.providerPaymentId);
  }
  for (const [pid] of byPid) issues.push({ providerPaymentId: pid ?? "", issue: "paid_here_missing_in_registry" });
  return issues;
}
