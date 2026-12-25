import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { isTrack, TRACK_LABEL, TRACKS } from "@/lib/tracks";
import { PageTitle, Panel, Stat, Table, fmtDate } from "@/components/admin-ui";

export default async function Essays({ params, searchParams }: PageProps<"/[locale]/admin/essays">) {
  const { locale } = await params;
  await guard(locale, "essays");
  const track = (await searchParams).track;
  const [rows, counts] = await Promise.all([
    db
      .select({ id: schema.essays.id, track: schema.essays.track, words: schema.essays.wordCount, at: schema.essays.submittedAt, name: schema.users.fullName, phone: schema.users.phone })
      .from(schema.essays)
      .innerJoin(schema.users, eq(schema.users.id, schema.essays.userId))
      .where(and(eq(schema.essays.status, "submitted"), isTrack(track) ? eq(schema.essays.track, track) : undefined))
      .orderBy(desc(schema.essays.submittedAt))
      .limit(200),
    db.select({ status: schema.essays.status, n: sql<number>`count(*)::int` }).from(schema.essays).groupBy(schema.essays.status),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?.n ?? 0;
  const pill = (active: boolean) => `rounded-full px-4 py-2 ${active ? "bg-ink text-white" : "bg-white"}`;
  return (
    <div className="grid gap-4">
      <PageTitle>Эссе</PageTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
        <Stat accent label="Отправлено" value={n("submitted")} />
        <Stat label="Пишут сейчас" value={n("draft")} />
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={`/${locale}/admin/essays`} className={pill(!isTrack(track))}>Все</Link>
        {TRACKS.map((t) => <Link key={t} href={`/${locale}/admin/essays?track=${t}`} className={pill(track === t)}>{TRACK_LABEL[t]}</Link>)}
      </div>
      <Panel>
        <Table head={["Участник", "Направление", "Слов", "Отправлено"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Link className="font-semibold text-blue" href={`/${locale}/admin/essays/${r.id}`}>{r.name ?? r.phone}</Link><div className="text-muted tabular-nums">{r.phone}</div></td>
              <td>{TRACK_LABEL[r.track]}</td>
              <td className="tabular-nums">{r.words}</td>
              <td className="whitespace-nowrap">{fmtDate(r.at)}</td>
            </tr>
          ))}
        </Table>
        {rows.length === 0 && <p className="py-6 text-center text-muted">Отправленных эссе пока нет</p>}
      </Panel>
    </div>
  );
}
