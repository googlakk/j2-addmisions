import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { audit } from "@/lib/audit";
import { importQuestions, bankFrozen } from "@/lib/actions/bank";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, Table } from "@/components/admin-ui";
import { buttonClass } from "@/components/ui";

export default async function Questions({ params, searchParams }: PageProps<"/[locale]/admin/questions">) {
  const { locale } = await params;
  const me = await guard(locale, "questions");
  const sp = await searchParams;
  const pool = sp.pool === "practice" ? "practice" : sp.pool === "main" ? "main" : undefined;
  const q = String(sp.q ?? "").trim();
  await audit("bank.viewed", { actorId: me.id, meta: { pool, q } });
  const [rows, summary, frozenMain, frozenPractice] = await Promise.all([
    db.query.questions.findMany({
      where: and(pool ? eq(schema.questions.pool, pool) : undefined, q ? or(ilike(schema.questions.subject, `%${q}%`), ilike(schema.questions.topic, `%${q}%`), sql`${schema.questions.stem}::text ilike ${"%" + q + "%"}`) : undefined),
      orderBy: desc(schema.questions.createdAt),
      limit: 200,
    }),
    db
      .select({ pool: schema.questions.pool, subject: schema.questions.subject, topic: schema.questions.topic, difficulty: schema.questions.difficulty, n: sql<number>`count(*)::int` })
      .from(schema.questions)
      .where(eq(schema.questions.archived, false))
      .groupBy(schema.questions.pool, schema.questions.subject, schema.questions.topic, schema.questions.difficulty)
      .orderBy(schema.questions.pool, schema.questions.subject, schema.questions.topic, schema.questions.difficulty),
    bankFrozen("main"),
    bankFrozen("practice"),
  ]);

  return (
    <div className="grid gap-4">
      <PageTitle aside={<div className="flex flex-wrap gap-2"><Link href={`/${locale}/admin/questions/new`} className={buttonClass("primary")}>Новый вопрос</Link><a href="/api/admin/questions/export" className={buttonClass("ghost")}>Выгрузить CSV</a></div>}>
        Банк вопросов
      </PageTitle>
      {(frozenMain || frozenPractice) && (
        <p className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange">
          Заблокировано опубликованным тестом: {[frozenMain && "основной набор", frozenPractice && "пробный набор"].filter(Boolean).join(", ")}. Просмотры и выгрузки пишутся в журнал.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Panel>
          <form className="mb-4 flex flex-wrap gap-2 text-sm">
            <input name="q" defaultValue={q} placeholder="Предмет, тема или текст" className="min-h-11 flex-1 rounded-full border border-line px-4" />
            <select name="pool" defaultValue={pool ?? ""} className="min-h-11 rounded-full border border-line px-4"><option value="">все наборы</option><option value="main">основной</option><option value="practice">пробный</option></select>
            <button className="min-h-11 rounded-full bg-ink px-5 font-semibold text-white">Фильтр</button>
          </form>
          <Table head={["Вопрос (RU)", "Тип", "Набор", "Предмет / тема", "Сл.", "Балл"]}>
            {rows.map((r) => (
              <tr key={r.id} className={r.archived ? "opacity-50" : ""}>
                <td className="max-w-[420px]"><Link href={`/${locale}/admin/questions/${r.id}`} className="line-clamp-2 font-medium text-blue">{r.stem.ru}</Link></td>
                <td>{r.type}</td>
                <td>{r.pool === "main" ? "осн." : "проб."}</td>
                <td>{r.subject} / {r.topic}</td>
                <td className="tabular-nums">{r.difficulty}</td>
                <td className="tabular-nums">{r.points}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <div className="grid content-start gap-4">
          <Panel title="Загрузить пакетом">
            <p className="mb-3 text-sm text-muted">CSV по шаблону (в Excel: «Сохранить как» → CSV UTF-8). Если в файле есть ошибка, не загрузится ничего, и вы увидите номера строк.</p>
            <a href="/api/admin/questions/template" className="mb-4 inline-block text-sm font-semibold text-blue">Скачать шаблон</a>
            <ActionForm action={importQuestions} locale={locale} submit="Загрузить" className="grid gap-3">
              <input type="file" name="file" accept=".csv,text/csv" className="text-sm" />
            </ActionForm>
          </Panel>
          <Panel title="Сколько вопросов есть">
            <Table head={["Набор", "Предмет / тема", "Сл.", "Шт."]}>
              {summary.map((s) => <tr key={`${s.pool}${s.subject}${s.topic}${s.difficulty}`}><td>{s.pool === "main" ? "осн." : "проб."}</td><td>{s.subject} / {s.topic}</td><td>{s.difficulty}</td><td className="tabular-nums font-semibold">{s.n}</td></tr>)}
            </Table>
          </Panel>
        </div>
      </div>
    </div>
  );
}
