import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { TRACK_LABEL } from "@/lib/tracks";
import { PageTitle, Panel, fmtDate } from "@/components/admin-ui";

export default async function EssayPage({ params }: PageProps<"/[locale]/admin/essays/[id]">) {
  const { locale, id } = await params;
  await guard(locale, "essays");
  if (!z.uuid().safeParse(id).success) notFound();
  // Drafts stay private to their author.
  const [row] = await db
    .select({ e: schema.essays, name: schema.users.fullName, phone: schema.users.phone })
    .from(schema.essays)
    .innerJoin(schema.users, eq(schema.users.id, schema.essays.userId))
    .where(and(eq(schema.essays.id, id), eq(schema.essays.status, "submitted")));
  if (!row) notFound();
  const { e } = row;
  return (
    <div className="grid max-w-4xl gap-4">
      <Link href={`/${locale}/admin/essays`} className="text-sm font-semibold text-blue">← Все эссе</Link>
      <PageTitle>{row.name ?? row.phone}</PageTitle>
      <p className="text-muted">{row.phone} · {TRACK_LABEL[e.track]} · слов: {e.wordCount} · отправлено {fmtDate(e.submittedAt)}</p>
      {e.task && <Panel title="Задание"><p className="whitespace-pre-wrap">{e.task[locale === "ky" ? "ky" : "ru"]}</p></Panel>}
      <Panel title="Текст"><div className="max-w-[70ch] whitespace-pre-wrap break-words text-lg leading-relaxed">{e.content}</div></Panel>
    </div>
  );
}
