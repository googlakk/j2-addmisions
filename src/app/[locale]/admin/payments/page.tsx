import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { canEdit } from "@/lib/admin/access";
import { createFreeCode, reconcileAction, refundAction } from "@/lib/actions/admin";
import { getProvider } from "@/lib/payments";
import { TRACK_LABEL } from "@/lib/tracks";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, Stat, Table, fmtDate } from "@/components/admin-ui";
import { inputClass } from "@/components/ui";

const STATUSES = ["paid", "pending", "failed", "expired", "refunded", "created"] as const;

export default async function Payments({ params, searchParams }: PageProps<"/[locale]/admin/payments">) {
  const { locale } = await params;
  const me = await guard(locale, "payments");
  const status = String((await searchParams).status ?? "");
  const finance = canEdit(me.role, "payments");
  const [rows, counts, codes] = await Promise.all([
    db
      .select({ p: schema.payments, name: schema.users.fullName, phone: schema.users.phone })
      .from(schema.payments)
      .innerJoin(schema.users, eq(schema.users.id, schema.payments.userId))
      .where(STATUSES.includes(status as never) ? eq(schema.payments.status, status as (typeof STATUSES)[number]) : undefined)
      .orderBy(desc(schema.payments.createdAt))
      .limit(100),
    db.select({ status: schema.payments.status, n: sql<number>`count(*)::int`, sum: sql<number>`coalesce(sum(amount),0)::int` }).from(schema.payments).groupBy(schema.payments.status),
    db.query.freeCodes.findMany({ orderBy: desc(schema.freeCodes.createdAt) }),
  ]);
  const c = Object.fromEntries(counts.map((r) => [r.status, r]));
  const dupes = rows.filter((r) => r.p.failedReason === "duplicate_paid_needs_refund");

  return (
    <div className="grid gap-4">
      <PageTitle>Оплаты</PageTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
        <Stat accent label="Оплачено" value={c.paid?.n ?? 0} sub={`${(c.paid?.sum ?? 0).toLocaleString("ru-RU")} сом`} />
        <Stat label="Ожидают" value={c.pending?.n ?? 0} />
        <Stat label="Ошибка / истекли" value={(c.failed?.n ?? 0) + (c.expired?.n ?? 0)} />
        <Stat label="Возвраты" value={c.refunded?.n ?? 0} sub={`${(c.refunded?.sum ?? 0).toLocaleString("ru-RU")} сом`} />
      </div>
      {dupes.length > 0 && (
        <Panel className="border-2 border-orange" title="Двойная оплата: нужен возврат">
          <p className="text-sm text-muted">Эти платежи пришли от участников, у которых уже есть оплата. Деньги нужно вернуть через платёжную систему.</p>
        </Panel>
      )}
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={`/${locale}/admin/payments`} className={`rounded-full px-4 py-2 ${!status ? "bg-ink text-white" : "bg-white"}`}>Все</Link>
        {STATUSES.map((s) => <Link key={s} href={`/${locale}/admin/payments?status=${s}`} className={`rounded-full px-4 py-2 ${status === s ? "bg-ink text-white" : "bg-white"}`}>{s}</Link>)}
      </div>
      <Panel>
        <Table head={["Участник", "Направление", "Статус", "Сумма", "Провайдер", "Создан", "Оплачен", finance ? "Возврат" : ""]}>
          {rows.map(({ p, name, phone }) => (
            <tr key={p.id}>
              <td><div className="font-semibold">{name ?? "—"}</div><div className="text-muted tabular-nums">{phone}</div></td>
              <td>{TRACK_LABEL[p.track]}</td>
              <td className="font-semibold">{p.status}{p.failedReason ? <div className="text-xs font-normal text-muted">{p.failedReason}</div> : null}{p.refundReason ? <div className="text-xs font-normal text-muted">{p.refundReason}</div> : null}</td>
              <td className="tabular-nums">{p.amount}</td>
              <td>{p.provider}{p.freeCode ? ` · ${p.freeCode}` : ""}</td>
              <td className="whitespace-nowrap">{fmtDate(p.createdAt)}</td>
              <td className="whitespace-nowrap">{fmtDate(p.paidAt)}</td>
              <td>
                {finance && p.status === "paid" && p.amount > 0 && (
                  <ActionForm action={refundAction} locale={locale} submit={getProvider(p.provider)?.refund ? "Вернуть" : "Отметить возврат"} className="flex flex-wrap items-center gap-2" confirmText={getProvider(p.provider)?.refund ? `Провести возврат ${p.amount} сом? Действие необратимо.` : `Сайт не может вернуть деньги сам: сначала верните ${p.amount} сом в кабинете ${p.provider}. Деньги уже возвращены?`}>
                    <input type="hidden" name="paymentId" value={p.id} />
                    <input name="reason" required placeholder="Причина" className="min-h-11 w-40 rounded-xl border border-line px-3" />
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Коды бесплатного участия (тест в колледж)">
          {finance && (
            <ActionForm action={createFreeCode} locale={locale} submit="Создать код" className="mb-5 grid gap-3 sm:grid-cols-3">
              <input name="code" placeholder="GRANT-2027" className={inputClass} />
              <input name="note" placeholder="Назначение: грант, партнёр…" className={inputClass} />
              <input name="maxUses" type="number" min={1} defaultValue={1} className={inputClass} aria-label="Сколько раз" />
            </ActionForm>
          )}
          <Table head={["Код", "Назначение", "Использовано"]}>
            {codes.map((f) => <tr key={f.code}><td className="font-mono">{f.code}</td><td>{f.note}</td><td className="tabular-nums">{f.usedCount} / {f.maxUses}</td></tr>)}
          </Table>
        </Panel>
        {finance && (
          <Panel title="Сверка с реестром платёжной системы">
            <p className="mb-4 text-sm text-muted">Запускается вручную за выбранный день.</p>
            <ActionForm action={reconcileAction} locale={locale} submit="Сверить" className="flex flex-wrap gap-3">
              <input type="date" name="day" className={`${inputClass} w-auto`} />
            </ActionForm>
          </Panel>
        )}
      </div>
    </div>
  );
}
