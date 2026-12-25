import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env, isProd } from "@/lib/env";
import { buildMockWebhook, MOCK_SIGNATURE_HEADER } from "@/lib/payments/providers/mock";
import { TRACK_LABEL } from "@/lib/tracks";
import { handleWebhook } from "@/lib/payments/service";

/**
 * Sandbox stand-in for a real payment page. Pressing a button sends the same
 * signed notification a payment system would. Disabled in production.
 */
export default async function MockPay({ params, searchParams }: PageProps<"/mock-pay/[paymentId]">) {
  if (isProd && env.PAYMENT_PROVIDER !== "mock") notFound();
  const { paymentId } = await params;
  const back = String((await searchParams).return ?? "/");
  const payment = await db.query.payments.findFirst({ where: eq(schema.payments.id, paymentId) });
  if (!payment || payment.provider !== "mock") notFound();

  async function settle(form: FormData) {
    "use server";
    const status = form.get("status") === "paid" ? "paid" : "failed";
    const p = await db.query.payments.findFirst({ where: eq(schema.payments.id, paymentId) });
    if (!p?.providerPaymentId) return;
    const { body, signature } = buildMockWebhook({ payment_id: p.providerPaymentId, order_id: p.id, status, amount: p.amount, reason: status === "failed" ? "card_declined" : undefined });
    await handleWebhook("mock", body, new Headers({ [MOCK_SIGNATURE_HEADER]: signature }));
    redirect(back.startsWith(env.APP_URL) ? back : "/");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f3f4f6] p-4">
      <div className="w-full max-w-[380px] rounded-3xl bg-white p-7 shadow-sm">
        <div className="text-xs font-bold uppercase tracking-wide text-orange">Sandbox</div>
        <h1 className="mt-2 text-2xl font-extrabold">Тестовая оплата</h1>
        <p className="mt-1 text-muted">{TRACK_LABEL[payment.track]}</p>
        <div className="mt-6 text-4xl font-extrabold tabular-nums">{payment.amount} сом</div>
        <p className="mt-1 text-sm text-muted">Статус: {payment.status}</p>
        <form action={settle} className="mt-8 grid gap-3">
          <button name="status" value="paid" className="min-h-12 rounded-full bg-blue font-semibold text-white">Оплатить</button>
          <button name="status" value="failed" className="min-h-12 rounded-full border border-line font-semibold">Отклонить</button>
        </form>
      </div>
    </main>
  );
}
