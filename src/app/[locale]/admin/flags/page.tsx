import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";

const FLAG: Record<string, string> = {
  fast_high_score: "Слишком быстро при высоком балле",
  frequent_tab_switch: "Частые уходы со вкладки",
  device_switch: "Смена устройства во время теста",
};

export default async function Flags({ params }: PageProps<"/[locale]/admin/flags">) {
  const { locale } = await params;
  await guard(locale, "flags");
  const rows = await db
    .select({ a: schema.attempts, name: schema.users.fullName, uid: schema.users.id })
    .from(schema.attempts)
    .innerJoin(schema.users, eq(schema.users.id, schema.attempts.userId))
    .where(sql`${schema.attempts.kind} = 'main' and jsonb_array_length(${schema.attempts.flags}) > 0`)
    .orderBy(desc(schema.attempts.score))
    .limit(200);
  return (
    <div className="grid gap-4">
      <PageTitle>Флаги подозрительности</PageTitle>
      <p className="max-w-2xl text-muted">Флаг не наказание, а повод проверить участника на втором туре.</p>
      <Panel>
        <Table head={["Участник", "Баллы", "Флаги", "Уходов со вкладки", "Сдан"]}>
          {rows.map(({ a, name, uid }) => (
            <tr key={a.id}>
              <td><Link href={`/${locale}/admin/participants/${uid}`} className="font-semibold text-blue">{name}</Link></td>
              <td className="tabular-nums">{a.score}/{a.maxScore}</td>
              <td>{a.flags.map((f) => FLAG[f] ?? f).join("; ")}</td>
              <td className="tabular-nums">{a.focusLost}</td>
              <td className="whitespace-nowrap">{fmtDate(a.submittedAt)}</td>
            </tr>
          ))}
        </Table>
        {rows.length === 0 && <p className="py-6 text-center text-muted">Флагов нет</p>}
      </Panel>
    </div>
  );
}
