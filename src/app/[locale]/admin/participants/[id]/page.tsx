import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { canEdit } from "@/lib/admin/access";
import { updateParticipant } from "@/lib/actions/admin";
import { REGIONS } from "@/lib/regions";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";
import { TRACK_LABEL } from "@/lib/tracks";
import { Field, inputClass } from "@/components/ui";

export default async function ParticipantPage({ params }: PageProps<"/[locale]/admin/participants/[id]">) {
  const { locale, id } = await params;
  const me = await guard(locale, "participants");
  const u = await db.query.users.findFirst({ where: and(eq(schema.users.id, id), eq(schema.users.role, "participant")) });
  if (!u) notFound();
  const [payments, attempts, waves, log] = await Promise.all([
    db.query.payments.findMany({ where: eq(schema.payments.userId, id), orderBy: desc(schema.payments.createdAt) }),
    db.query.attempts.findMany({ where: eq(schema.attempts.userId, id), orderBy: desc(schema.attempts.startedAt) }),
    db.query.waves.findMany({ orderBy: asc(schema.waves.opensAt) }),
    db.query.auditLog.findMany({ where: and(eq(schema.auditLog.entity, "user"), eq(schema.auditLog.entityId, id)), orderBy: desc(schema.auditLog.at), limit: 20 }),
  ]);
  const editable = canEdit(me.role, "participants");

  return (
    <div className="grid gap-4">
      <PageTitle>{u.fullName ?? u.phone}</PageTitle>
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Panel title="Анкета">
          <ActionForm action={updateParticipant} locale={locale} submit={editable ? "Сохранить изменения" : "Только просмотр"} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="id" value={u.id} />
            <fieldset disabled={!editable} className="contents">
              <div className="sm:col-span-2"><Field label="ФИО"><input name="fullName" defaultValue={u.fullName ?? ""} className={inputClass} /></Field></div>
              <Field label="Дата рождения"><input type="date" name="birthDate" defaultValue={u.birthDate ?? ""} className={inputClass} /></Field>
              <Field label="Класс"><select name="grade" defaultValue={String(u.grade ?? "")} className={inputClass}><option value="9">9</option><option value="11">11</option></select></Field>
              <Field label="Область"><select name="region" defaultValue={u.region ?? ""} className={inputClass}>{REGIONS.map((r) => <option key={r.id} value={r.id}>{r.ru}</option>)}</select></Field>
              <Field label="Район"><input name="district" defaultValue={u.district ?? ""} className={inputClass} /></Field>
              <div className="sm:col-span-2"><Field label="Школа"><input name="school" defaultValue={u.school ?? ""} className={inputClass} /></Field></div>
              <Field label="Язык теста"><select name="testLang" defaultValue={u.testLang ?? "ky"} className={inputClass}><option value="ky">Кыргызский</option><option value="ru">Русский</option></select></Field>
              <Field label="Телефон родителя"><input name="parentPhone" defaultValue={u.parentPhone ?? ""} className={inputClass} /></Field>
              <Field label="Волна"><select name="waveId" defaultValue={u.waveId ?? ""} className={inputClass}><option value="">не назначена</option>{waves.map((w) => <option key={w.id} value={w.id}>{w.name} · {fmtDate(w.opensAt)}</option>)}</select></Field>
              <Field label="Причина изменения"><input name="reason" placeholder="например: звонок 08.12" className={inputClass} /></Field>
            </fieldset>
          </ActionForm>
          <dl className="mt-6 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm text-muted">
            <dt>Телефон</dt><dd className="text-ink">{u.phone}</dd>
            <dt>Email</dt><dd className="text-ink">{u.email ?? "—"}</dd>
            <dt>Источник</dt><dd className="text-ink">{u.source ?? "—"} {u.utm ? JSON.stringify(u.utm) : ""}</dd>
            <dt>Согласие</dt><dd className="text-ink">{fmtDate(u.consentAt)}{u.parentConsentAt ? ` · родителя ${fmtDate(u.parentConsentAt)}` : ""}</dd>
          </dl>
        </Panel>
        <div className="grid content-start gap-4">
          <Panel title="Оплаты">
            <Table head={["Направление", "Статус", "Сумма", "Провайдер", "Создан"]}>
              {payments.map((p) => <tr key={p.id}><td>{TRACK_LABEL[p.track]}</td><td className="font-semibold">{p.status}</td><td className="tabular-nums">{p.amount}</td><td>{p.provider}{p.freeCode ? ` · ${p.freeCode}` : ""}</td><td className="whitespace-nowrap">{fmtDate(p.createdAt)}</td></tr>)}
            </Table>
          </Panel>
          <Panel title="Попытки теста">
            <Table head={["Тип", "Статус", "Баллы", "Флаги", "Начало"]}>
              {attempts.map((a) => <tr key={a.id}><td>{a.kind}</td><td>{a.status}</td><td className="tabular-nums">{a.score ?? "—"}/{a.maxScore ?? "—"}</td><td>{[...a.flags, a.focusLost ? `вкладка×${a.focusLost}` : ""].filter(Boolean).join(", ") || "—"}</td><td className="whitespace-nowrap">{fmtDate(a.startedAt)}</td></tr>)}
            </Table>
          </Panel>
          <Panel title="Журнал">
            <ul className="grid gap-1 text-sm">{log.map((l) => <li key={l.id}><span className="text-muted">{fmtDate(l.at)}</span> {l.action}</li>)}</ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
