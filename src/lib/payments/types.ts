/**
 * The contract every payment system adapter implements. The rest of the site
 * talks only to this interface, so FreedomPay, Finik or Mbank can be plugged in
 * by adding one file under ./providers and setting PAYMENT_PROVIDER.
 */
export interface CheckoutRequest {
  paymentId: string;
  amount: number; // som
  description: string;
  phone: string;
  email?: string | null;
  /** Language of the payment page. */
  locale: "ky" | "ru";
  returnUrl: string;
  webhookUrl: string;
  expiresAt: Date;
}

export interface CheckoutResult {
  providerPaymentId: string;
  payUrl: string;
}

export type WebhookOutcome = "paid" | "failed" | "refunded";

export interface WebhookEvent {
  /** Unique id of this notification, used to ignore repeats. */
  eventId: string;
  providerPaymentId: string;
  /** Our own payment id, if the provider echoes it back. */
  paymentId?: string;
  outcome: WebhookOutcome;
  amount: number;
  reason?: string;
  raw: unknown;
}

export interface RegistryRow {
  providerPaymentId: string;
  amount: number;
  outcome: WebhookOutcome;
  at: Date;
}

export class InvalidSignatureError extends Error {
  constructor() {
    super("invalid webhook signature");
  }
}

export interface PaymentProvider {
  id: string;
  createCheckout(req: CheckoutRequest): Promise<CheckoutResult>;
  /**
   * Must verify the signature and throw InvalidSignatureError if it does not match.
   * null = genuine, but not a final result: acknowledge and change nothing.
   */
  parseWebhook(rawBody: string, headers: Headers): Promise<WebhookEvent | null>;
  /** Missing = no refund API: finance returns the money in the provider's own cabinet, we only record it. */
  refund?(providerPaymentId: string, amount: number, reason: string): Promise<void>;
  /** Daily registry for reconciliation. Missing = the provider has no registry API. */
  fetchRegistry?(day: Date): Promise<RegistryRow[]>;
  /** What the webhook endpoint answers on success, if the provider expects a specific body. */
  webhookAck?(): Response;
}
