import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { canEdit } from "@/lib/admin/access";
import { audit } from "@/lib/audit";
import { archiveQuestion, bankFrozen, saveQuestion } from "@/lib/actions/bank";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, fmtDate } from "@/components/admin-ui";
import { Pill } from "@/components/ui";
import { QuestionFields } from "./question-fields";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export default async function QuestionPage({ params, searchParams }: PageProps<"/[locale]/admin/questions/[id]">) {
  const { locale, id } = await params;
  const sp = await searchParams;
  const me = await guard(locale, "questions");
  const isNew = id === "new";
  if (!isNew && !isUuid(id)) notFound();
  const q = isNew ? null : await db.query.questions.findFirst({ where: eq(schema.questions.id, id) });
  if (!isNew && !q) notFound();
  if (q) await audit("question.viewed", { actorId: me.id, entity: "question", entityId: q.id });

  const frozen = q ? await bankFrozen(q.pool) : false;
  const editable = canEdit(me.role, "questions") && !frozen;
  const initial = q
    ? { type: q.type, pool: q.pool, subject: q.subject, topic: q.topic, difficulty: q.difficulty, points: q.points, stem: q.stem, options: q.options, answer: q.answer }
    : { type: "single", pool: "main", subject: "", topic: "", difficulty: 1, points: 1, stem: { ky: "", ru: "" }, options: [], answer: null };

  return (
    <div className="grid gap-4">
      <PageTitle aside={<Link href={`/${locale}/admin/questions`} className="text-sm font-semibold text-blue">← Банк вопросов</Link>}>
        {isNew ? "Новый вопрос" : "Вопрос"}
      </PageTitle>
      {sp.saved && <p className="rounded-2xl bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">Сохранено</p>}
      {frozen && <p className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange">Тест этого набора опубликован, вопрос только для просмотра. Чтобы править, снимите тест с публикации или создайте новую версию.</p>}
      {q?.archived && <Pill tone="muted">В архиве: в варианты не попадает</Pill>}

      <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
        <Panel>
          <ActionForm action={saveQuestion} locale={locale} submit="Сохранить" readOnly={!editable && !isNew} className="grid gap-5">
            <input type="hidden" name="id" value={q?.id ?? ""} />
            <QuestionFields initial={initial} locked={!editable && !isNew} />
          </ActionForm>
        </Panel>

        {q && (
          <div className="grid content-start gap-4">
            <Panel title="Как видит участник">
              {(["ky", "ru"] as const).map((l) => (
                <div key={l} className="mb-4 rounded-2xl bg-blue-soft p-4 last:mb-0">
                  <p className="mb-2 text-xs font-bold uppercase text-muted">{l === "ky" ? "Кыргызча" : "Русский"}</p>
                  <p className="whitespace-pre-wrap font-semibold">{q.stem[l]}</p>
                  {q.options.length > 0 && (
                    <ul className="mt-3 grid gap-1.5 text-sm">
                      {q.options.map((o) => {
                        const ok = q.answer.kind === "choice" && q.answer.correct.includes(o.id);
                        return <li key={o.id} className={`rounded-xl border px-3 py-2 ${ok ? "border-ok bg-ok-soft font-semibold" : "border-line bg-white"}`}>{o[l]}</li>;
                      })}
                    </ul>
                  )}
                  {q.answer.kind === "number" && <p className="mt-2 text-sm">Ответ: <b>{q.answer.value}</b>{q.answer.tolerance ? ` ± ${q.answer.tolerance}` : ""}</p>}
                  {q.answer.kind === "text" && <p className="mt-2 text-sm">Ответ: <b>{q.answer.accepted.join(" | ")}</b></p>}
                </div>
              ))}
              <p className="text-xs text-muted">Порядок вариантов у участника перемешивается. Просмотр записан в журнал.</p>
            </Panel>
            <Panel title="Сведения">
              <p className="text-sm text-muted">Создан {fmtDate(q.createdAt)}, изменён {fmtDate(q.updatedAt)}</p>
              {editable && (
                <ActionForm action={archiveQuestion} locale={locale} submit={q.archived ? "Вернуть в банк" : "Убрать в архив"} className="mt-4">
                  <input type="hidden" name="id" value={q.id} />
                </ActionForm>
              )}
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}
