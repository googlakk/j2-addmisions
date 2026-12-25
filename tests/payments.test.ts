import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema, pool } from "@/db";
import { redis } from "@/lib/redis";
import { buildMockWebhook, MOCK_SIGNATURE_HEADER } from "@/lib/payments/providers/mock";
import { expireStalePayments, getPaymentState, handleWebhook, redeemFreeCode, refundPayment, startPayment } from "@/lib/payments/service";
import { POST as webhookRoute } from "@/app/api/payments/webhook/[provider]/route";
import { setSetting } from "@/lib/settings";
import { startAttempt } from "@/lib/testing/attempts";
import { makeUser, resetDb } from "./helpers";

const send = (body: string, signature: string) =>
  handleWebhook("mock", body, new Headers({ [MOCK_SIGNATURE_HEADER]: signature }));

async function pendingPayment() {
  const user = await makeUser();
  const res = await startPayment(user.id, "ru", "college");
  expect(res.ok).toBe(true);
  const p = (await db.query.payments.findFirst({ where: eq(schema.payments.userId, user.id) }))!;
  return { user, p };
}

beforeEach(resetDb);
afterAll(async () => {
  await pool.end();
  redis.disconnect();
});

describe("payments", () => {
  it("is paid only by a signed notification, and a repeat changes nothing", async () => {
    const { user, p } = await pendingPayment();
    expect(p.status).toBe("pending");

    const evt = buildMockWebhook({ payment_id: p.providerPaymentId!, order_id: p.id, status: "paid", amount: 1000 });
    expect(await send(evt.body, "00".repeat(32))).toEqual({ status: "invalid_signature" });
    expect((await getPaymentState(user.id, "college")).paid).toBeUndefined();

    expect(await send(evt.body, evt.signature)).toEqual({ status: "ok" });
    expect(await send(evt.body, evt.signature)).toEqual({ status: "duplicate" });
    const state = await getPaymentState(user.id, "college");
    expect(state.paid?.id).toBe(p.id);
    expect(state.history.filter((x) => x.status === "paid")).toHaveLength(1);
  });

  it("goes through the HTTP route with the right status codes", async () => {
    const { p } = await pendingPayment();
    const evt = buildMockWebhook({ payment_id: p.providerPaymentId!, order_id: p.id, status: "paid", amount: 1000 });
    const ctx = { params: Promise.resolve({ provider: "mock" }) };
    const bad = await webhookRoute(new Request("http://x", { method: "POST", body: evt.body, headers: { [MOCK_SIGNATURE_HEADER]: "ab" } }), ctx);
    expect(bad.status).toBe(401);
    const ok = await webhookRoute(new Request("http://x", { method: "POST", body: evt.body, headers: { [MOCK_SIGNATURE_HEADER]: evt.signature } }), ctx);
    expect(ok.status).toBe(200);
  });

  it("rejects a wrong amount and records a decline", async () => {
    const { user, p } = await pendingPayment();
    const wrong = buildMockWebhook({ payment_id: p.providerPaymentId!, order_id: p.id, status: "paid", amount: 10 });
    expect(await send(wrong.body, wrong.signature)).toEqual({ status: "amount_mismatch" });
    const fail = buildMockWebhook({ payment_id: p.providerPaymentId!, order_id: p.id, status: "failed", amount: 1000, reason: "card_declined" });
    await send(fail.body, fail.signature);
    expect((await getPaymentState(user.id, "college")).latest?.status).toBe("failed");
    // A new attempt is possible after a decline.
    expect((await startPayment(user.id, "ru", "college")).ok).toBe(true);
  });

  it("expires after 30 minutes and reuses an open checkout", async () => {
    const { user, p } = await pendingPayment();
    const again = await startPayment(user.id, "ru", "college");
    expect(again.ok && again.payUrl).toBe(p.payUrl);
    await db.update(schema.payments).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.payments.id, p.id));
    await expireStalePayments();
    expect((await getPaymentState(user.id, "college")).latest?.status).toBe("expired");
  });

  it("refuses to start without a completed profile or after the sale closes", async () => {
    const u = await makeUser({ profileCompletedAt: null });
    expect(await startPayment(u.id, "ru", "college")).toEqual({ ok: false, reason: "profile_incomplete" });
    await db.insert(schema.settings).values({ key: "sale_closes_at", value: "2020-01-01T00:00:00Z" });
    const u2 = await makeUser();
    expect(await startPayment(u2.id, "ru", "college")).toEqual({ ok: false, reason: "sale_closed" });
  });

  it("refunds with a reason and counts free codes separately", async () => {
    const { user, p } = await pendingPayment();
    const evt = buildMockWebhook({ payment_id: p.providerPaymentId!, order_id: p.id, status: "paid", amount: 1000 });
    await send(evt.body, evt.signature);
    await expect(refundPayment(p.id, user.id, "")).rejects.toThrow("reason_required");
    await refundPayment(p.id, user.id, "Участник заболел");
    expect((await getPaymentState(user.id, "college")).latest?.status).toBe("refunded");

    await db.insert(schema.freeCodes).values({ code: "GRANT-1", note: "грант", maxUses: 1 });
    const a = await makeUser();
    const b = await makeUser();
    expect(await redeemFreeCode(a.id, "grant-1")).toEqual({ ok: true });
    expect(await redeemFreeCode(b.id, "GRANT-1")).toEqual({ ok: false, reason: "used_up" });
    expect(await redeemFreeCode(b.id, "NOPE")).toEqual({ ok: false, reason: "invalid" });
    expect((await getPaymentState(a.id, "college")).paid?.amount).toBe(0);
  });

  it("keeps the two admissions apart: own price, own payment, own access", async () => {
    const { user, p } = await pendingPayment();
    const evt = buildMockWebhook({ payment_id: p.providerPaymentId!, order_id: p.id, status: "paid", amount: 1000 });
    await send(evt.body, evt.signature);
    expect((await getPaymentState(user.id, "abroad")).paid).toBeUndefined();

    await setSetting("prices", { college: 1000, abroad: 4200 });
    expect((await startPayment(user.id, "ru", "abroad")).ok).toBe(true);
    const abroad = (await getPaymentState(user.id, "abroad")).latest!;
    expect(abroad.amount).toBe(4200);
    const evt2 = buildMockWebhook({ payment_id: abroad.providerPaymentId!, order_id: abroad.id, status: "paid", amount: 4200 });
    expect(await send(evt2.body, evt2.signature)).toEqual({ status: "ok" });
    expect((await getPaymentState(user.id, "abroad")).paid?.id).toBe(abroad.id);
    expect((await getPaymentState(user.id, "college")).paid?.id).toBe(p.id);
  });

  it("does not open the college test to someone who paid only for admission abroad", async () => {
    const user = await makeUser();
    await db.insert(schema.payments).values({ userId: user.id, track: "abroad", provider: "mock", amount: 3500, status: "paid", expiresAt: new Date() });
    await db.insert(schema.tests).values({ kind: "main", title: { ky: "t", ru: "t" }, status: "published", publishedAt: new Date(), durationSec: 60, sections: [] });
    expect(await startAttempt(user.id, "main", "ru")).toEqual({ ok: false, reason: "not_paid" });
  });
});
