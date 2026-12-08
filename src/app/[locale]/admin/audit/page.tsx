import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";

export default async function Audit({ params }: PageProps<"/[locale]/admin/audit">) {
  const { locale } = await params;
  await guard(locale, "audit");
  const rows = await db
    .select({ l: schema.auditLog, actor: schema.users.fullName, phone: schema.users.phone, role: schema.users.role })
    .from(schema.auditLog)
    .leftJoin(schema.users, eq(schema.users.id, schema.auditLog.actorId))
    .orderBy(desc(schema.auditLog.at))
    .limit(300);
  return (
    <div className="grid gap-4">
      <PageTitle>Журнал действий</PageTitle>
      <Panel>
        <Table head={["Время", "Кто", "Действие", "Объект", "Детали"]}>
          {rows.map(({ l, actor, phone, role }) => (
            <tr key={l.id}>
              <td className="whitespace-nowrap">{fmtDate(l.at)}</td>
              <td>{actor ?? phone ?? "система"}{role && role !== "participant" ? <span className="text-muted"> · {role}</span> : null}</td>
              <td className="font-mono text-xs">{l.action}</td>
              <td className="text-xs">{l.entity}{l.entityId ? ` ${l.entityId.slice(0, 8)}` : ""}</td>
              <td className="max-w-[360px] truncate font-mono text-xs text-muted">{l.meta ? JSON.stringify(l.meta) : ""}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
