import { handleWebhook } from "@/lib/payments/service";
import { getProvider } from "@/lib/payments";

/**
 * The only way a payment becomes "paid": a signed notification from the payment system.
 * Repeated notifications are stored once and change nothing.
 */
export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const raw = await req.text();
  const res = await handleWebhook(provider, raw, req.headers);
  switch (res.status) {
    case "invalid_signature":
      return Response.json({ error: res.status }, { status: 401 });
    case "unknown_provider":
      return Response.json({ error: res.status }, { status: 404 });
    case "unknown_payment":
    case "amount_mismatch":
      // Acknowledge so the provider stops retrying; the case is in the audit log for finance.
      return Response.json({ ok: false, status: res.status });
    default:
      return getProvider(provider)?.webhookAck?.() ?? Response.json({ ok: true, status: res.status });
  }
}
