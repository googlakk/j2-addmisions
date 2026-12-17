import "server-only";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import {
  InvalidSignatureError,
  type PaymentProvider,
  type WebhookEvent,
} from "../types";

export const MOCK_SIGNATURE_HEADER = "x-mock-signature";

export function signMockPayload(body: string): string {
  return createHmac("sha256", env.MOCK_PAYMENT_SECRET).update(body).digest("hex");
}

type MockPayload = {
  event_id: string;
  payment_id: string;
  order_id: string;
  status: "paid" | "failed" | "refunded";
  amount: number;
  reason?: string;
};

/** Builds a signed notification as a real provider would send it. Used by the sandbox checkout page and tests. */
export function buildMockWebhook(p: Omit<MockPayload, "event_id"> & { event_id?: string }) {
  const body = JSON.stringify({ event_id: p.event_id ?? randomUUID(), ...p });
  return { body, signature: signMockPayload(body) };
}

/**
 * Sandbox provider. Its "checkout" is our own page at /mock-pay, which sends a
 * signed webhook back to the server exactly like a real payment system.
 */
export const mockProvider: PaymentProvider = {
  id: "mock",
  async createCheckout(req) {
    const providerPaymentId = `mock_${req.paymentId}`;
    const url = new URL(`/mock-pay/${req.paymentId}`, env.APP_URL);
    url.searchParams.set("return", req.returnUrl);
    return { providerPaymentId, payUrl: url.toString() };
  },
  async parseWebhook(rawBody, headers): Promise<WebhookEvent> {
    const got = headers.get(MOCK_SIGNATURE_HEADER) ?? "";
    const want = signMockPayload(rawBody);
    const a = Buffer.from(got, "hex");
    const b = Buffer.from(want, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new InvalidSignatureError();
    const p = JSON.parse(rawBody) as MockPayload;
    return {
      eventId: p.event_id,
      providerPaymentId: p.payment_id,
      paymentId: p.order_id,
      outcome: p.status,
      amount: p.amount,
      reason: p.reason,
      raw: p,
    };
  },
  async refund() {
    // Sandbox: refunds always succeed.
  },
  async fetchRegistry() {
    return [];
  },
};
