import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { userWithRole } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { CSV_COLUMNS, OPTION_IDS, toCsv } from "@/lib/admin/questions";

/** Bank export. Every export is logged: a leak before 21.02 would break the selection. */
export async function GET() {
  const user = await userWithRole(["admin", "methodist"]);
  if (!user) return new Response("forbidden", { status: 403 });
  const qs = await db.select().from(schema.questions).orderBy(asc(schema.questions.createdAt));
  await audit("bank.exported", { actorId: user.id, meta: { count: qs.length } });
  const rows = qs.map((q) => [
    q.type, q.pool, q.subject, q.topic, q.difficulty, q.points, q.stem.ky, q.stem.ru,
    ...OPTION_IDS.flatMap((id) => {
      const o = q.options.find((x) => x.id === id);
      return [o?.ky ?? "", o?.ru ?? ""];
    }),
    q.answer.kind === "choice" ? q.answer.correct.join("|") : "",
    q.answer.kind === "number" ? q.answer.value : "",
    q.answer.kind === "number" ? q.answer.tolerance : "",
    q.answer.kind === "text" ? q.answer.accepted.join("|") : "",
  ]);
  return new Response(toCsv([[...CSV_COLUMNS], ...rows]), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="j2-bank.csv"', "cache-control": "no-store" },
  });
}
