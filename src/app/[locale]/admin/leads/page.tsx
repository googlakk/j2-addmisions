import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { canEdit } from "@/lib/admin/access";
import { updateLead } from "@/lib/actions/admin";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, Stat, fmtDate } from "@/components/admin-ui";
import { inputClass } from "@/components/ui";
import { whatsappLink } from "@/site/contacts";

const STATUS = { new: "Новая", in_progress: "В работе", done: "Закрыта", spam: "Спам" } as const;
const KIND = { student: "Консультация", partner: "Партнёрство" } as const;
type Status = keyof typeof STATUS;
type Kind = keyof typeof KIND;

export default async function Leads({ params, searchParams }: PageProps<"/[locale]/admin/leads">) {
  const { locale } = await params;
  const me = await guard(locale, "leads");
  const sp = await searchParams;
  const status = String(sp.status ?? "") as Status;
  const kind = String(sp.kind ?? "") as Kind;
  const editable = canEdit(me.role, "leads");

  const where = and(status in STATUS ? eq(schema.leads.status, status) : undefined, kind in KIND ? eq(schema.leads.kind, kind) : undefined);
  const [rows, counts] = await Promise.all([
    db.select().from(schema.leads).where(where).orderBy(desc(schema.leads.createdAt)).limit(200),
    db.select({ status: schema.leads.status, kind: schema.leads.kind, n: sql<number>`count(*)::int` }).from(schema.leads).groupBy(schema.leads.status, schema.leads.kind),
  ]);
  const count = (f: (r: (typeof counts)[number]) => boolean) => counts.filter(f).reduce((a, r) => a + r.n, 0);
  const q = (o: Record<string, string>) => {
    const p = new URLSearchParams({ ...(status ? { status } : {}), ...(kind ? { kind } : {}), ...o });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    return `/${locale}/admin/leads${p.size ? `?${p}` : ""}`;
  };
  const pill = (active: boolean) => `rounded-full px-4 py-2 ${active ? "bg-ink text-white" : "bg-white"}`;

  return (
    <div className="grid gap-4">
      <PageTitle>Заявки с сайта</PageTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
        <Stat accent label="Новые" value={count((r) => r.status === "new")} />
        <Stat label="В работе" value={count((r) => r.status === "in_progress")} />
        <Stat label="Консультации" value={count((r) => r.kind === "student")} />
        <Stat label="Партнёрство" value={count((r) => r.kind === "partner")} />
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={q({ status: "" })} className={pill(!(status in STATUS))}>Все статусы</Link>
        {(Object.keys(STATUS) as Status[]).map((s) => <Link key={s} href={q({ status: s })} className={pill(status === s)}>{STATUS[s]}</Link>)}
        <span className="mx-2" />
        <Link href={q({ kind: "" })} className={pill(!(kind in KIND))}>Все</Link>
        {(Object.keys(KIND) as Kind[]).map((k) => <Link key={k} href={q({ kind: k })} className={pill(kind === k)}>{KIND[k]}</Link>)}
      </div>
      {rows.length === 0 && <Panel><p className="text-muted">Заявок пока нет.</p></Panel>}
      {rows.map((r) => {
        const wa = r.phone ? whatsappLink(r.phone) : null;
        return (
          <Panel key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-sm text-muted">{KIND[r.kind]} · {fmtDate(r.createdAt)} · {r.locale.toUpperCase()}</div>
                <div className="mt-1 text-lg font-bold">{r.name}{r.organisation ? <span className="font-normal text-muted"> · {r.organisation}</span> : null}</div>
                <div className="mt-1 flex flex-wrap gap-x-4 text-[15px]">
                  {r.phone && <a className="text-blue underline" href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}>{r.phone}</a>}
                  {wa && <a className="text-blue underline" href={wa} target="_blank" rel="noopener">WhatsApp</a>}
                  {r.email && <a className="text-blue underline" href={`mailto:${r.email}`}>{r.email}</a>}
                </div>
                {r.message && <p className="mt-3 max-w-[70ch] whitespace-pre-wrap text-[15px]">{r.message}</p>}
                {r.utm ? <div className="mt-2 text-xs text-muted">Источник: {Object.entries(r.utm as Record<string, string>).map(([k, v]) => `${k}=${v}`).join(", ")}</div> : null}
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${r.status === "new" ? "bg-orange-soft text-orange" : "bg-blue-soft text-blue"}`}>{STATUS[r.status]}</span>
            </div>
            <ActionForm action={updateLead} locale={locale} submit="Сохранить" readOnly={!editable} className="mt-4 grid gap-3 sm:grid-cols-[200px_1fr_auto] sm:items-start">
              <input type="hidden" name="id" value={r.id} />
              <select name="status" defaultValue={r.status} className={inputClass} disabled={!editable} aria-label="Статус">
                {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
              </select>
              <input name="note" defaultValue={r.note ?? ""} placeholder="Заметка для команды" className={inputClass} disabled={!editable} aria-label="Заметка" />
            </ActionForm>
          </Panel>
        );
      })}
    </div>
  );
}
