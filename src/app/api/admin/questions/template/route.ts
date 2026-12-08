import { userWithRole } from "@/lib/auth/session";
import { CSV_COLUMNS, CSV_EXAMPLE, toCsv } from "@/lib/admin/questions";

export async function GET() {
  if (!(await userWithRole(["admin", "methodist"]))) return new Response("forbidden", { status: 403 });
  return new Response(toCsv([[...CSV_COLUMNS], ...CSV_EXAMPLE]), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="j2-questions-template.csv"' },
  });
}
