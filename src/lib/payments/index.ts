import "server-only";
import { env } from "@/lib/env";
import type { PaymentProvider } from "./types";
import { mockProvider } from "./providers/mock";

/**
 * Registry of payment adapters. To connect FreedomPay, Finik or Mbank, add
 * providers/<name>.ts implementing PaymentProvider and list it here.
 */
const providers: Record<string, PaymentProvider> = {
  [mockProvider.id]: mockProvider,
};

export function getProvider(id: string): PaymentProvider | undefined {
  return providers[id];
}

export function activeProvider(): PaymentProvider {
  const p = providers[env.PAYMENT_PROVIDER];
  if (!p) throw new Error(`Unknown PAYMENT_PROVIDER "${env.PAYMENT_PROVIDER}"`);
  return p;
}
