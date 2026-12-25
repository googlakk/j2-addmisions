import Link from "next/link";
import { desc, ilike, or, eq, and, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { goSearch } from "@/lib/actions/admin";
import { normalizeKgPhone } from "@/lib/phone";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";
import { TRACK_LABEL, type Track } from "@/lib/tracks";
import { inputClass } from "@/components/ui";

export default async function Participants({ params, searchParams }: PageProps<"/[locale]/admin/participants">) {
  const { locale } = await params;
  await guard(locale, "participants");
  const q = String((await searchParams).q ?? "").trim();
  const phone = normalizeKgPhone(q);
  const rows = await db
    .select({
      u: schema.users,
      paid: sql<Track[]>`array(select p.track::text from payments p where p.user_id = ${schema.users.id} and p.status = 'paid' order by p.track)`,
    })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.role, "participant"),
        q ? or(phone ? eq(schema.users.phone, phone) : undefined, ilike(schema.users.fullName, `%${q}%`), ilike(schema.users.phone, `%${q.replace(/\D/g, "") || "~"}%`), ilike(schema.users.school, `%${q}%`)) : undefined,
      ),
    )
    .orderBy(desc(schema.users.createdAt))
    .limit(50);

  return (
    <div className="grid gap-4">
      <PageTitle>Участники</PageTitle>
      <form action={goSearch} className="flex max-w-xl gap-2">
        <input type="hidden" name="locale" value={locale} />
        <input name="q" defaultValue={q} placeholder="Телефон, ФИО или школа" className={inputClass} />
        <button className="min-h-12 rounded-full bg-blue px-6 font-semibold text-white">Найти</button>
      </form>
      <Panel>
        <Table head={["ФИО", "Телефон", "Регион", "Класс", "Оплата", "Создан"]}>
          {rows.map(({ u, paid }) => (
            <tr key={u.id}>
              <td><Link className="font-semibold text-blue" href={`/${locale}/admin/participants/${u.id}`}>{u.fullName ?? "— анкета не заполнена"}</Link></td>
              <td className="whitespace-nowrap tabular-nums">{u.phone}</td>
              <td>{u.region ?? "—"}</td>
              <td>{u.grade ?? "—"}</td>
              <td>{paid.length ? <span className="font-semibold text-ok">{paid.map((t) => TRACK_LABEL[t]).join(", ")}</span> : <span className="text-muted">нет</span>}</td>
              <td className="whitespace-nowrap">{fmtDate(u.createdAt)}</td>
            </tr>
          ))}
        </Table>
        {rows.length === 0 && <p className="py-6 text-center text-muted">Ничего не найдено</p>}
      </Panel>
    </div>
  );
}
