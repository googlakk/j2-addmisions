import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { canEdit } from "@/lib/admin/access";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";
import { Pill, buttonClass } from "@/components/ui";

const STATUS_LABEL = { draft: "черновик", published: "опубликован", archived: "архив" } as const;
const TONE = { draft: "muted", published: "ok", archived: "muted" } as const;

export default async function Tests({ params }: PageProps<"/[locale]/admin/tests">) {
  const { locale } = await params;
  const me = await guard(locale, "tests");
  const rows = await db.query.tests.findMany({ orderBy: [desc(schema.tests.createdAt)] });
  return (
    <div className="grid gap-4">
      <PageTitle aside={canEdit(me.role, "tests") && <Link href={`/${locale}/admin/tests/new`} className={buttonClass("primary")}>Новый тест</Link>}>Тесты</PageTitle>
      <Panel>
        <Table head={["Название", "Вид", "Версия", "Статус", "Длительность", "Вопросов", "Опубликован"]}>
          {rows.map((t) => (
            <tr key={t.id}>
              <td><Link href={`/${locale}/admin/tests/${t.id}`} className="font-semibold text-blue">{t.title.ru}</Link></td>
              <td>{t.kind === "main" ? "основной" : "пробный"}</td>
              <td className="tabular-nums">v{t.version}</td>
              <td><Pill tone={TONE[t.status]}>{STATUS_LABEL[t.status]}</Pill></td>
              <td className="tabular-nums">{Math.round(t.durationSec / 60)} мин</td>
              <td className="tabular-nums">{t.sections.reduce((n, s) => n + s.rules.reduce((m, r) => m + r.count, 0), 0)}</td>
              <td>{t.publishedAt ? fmtDate(t.publishedAt) : "—"}</td>
            </tr>
          ))}
        </Table>
        {!rows.length && <p className="text-sm text-muted">Тестов пока нет.</p>}
      </Panel>
    </div>
  );
}
