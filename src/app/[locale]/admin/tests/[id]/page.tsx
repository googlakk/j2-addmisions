import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { canEdit } from "@/lib/admin/access";
import { audit } from "@/lib/audit";
import { newVersion, publishTest, saveTest, withdrawTest } from "@/lib/actions/bank";
import { assembleVariant, NotEnoughQuestionsError } from "@/lib/testing/engine";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, fmtDate } from "@/components/admin-ui";
import { Pill, inputClass } from "@/components/ui";
import { SectionsEditor } from "./sections-editor";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const STATUS = { draft: "черновик", published: "опубликован", archived: "архив" } as const;

export default async function TestPage({ params, searchParams }: PageProps<"/[locale]/admin/tests/[id]">) {
  const { locale, id } = await params;
  const sp = await searchParams;
  const me = await guard(locale, "tests");
  const isNew = id === "new";
  if (!isNew && !isUuid(id)) notFound();
  const t = isNew ? null : await db.query.tests.findFirst({ where: eq(schema.tests.id, id) });
  if (!isNew && !t) notFound();

  const kind = t?.kind ?? (sp.kind === "practice" ? "practice" : "main");
  const counts = await db
    .select({ subject: schema.questions.subject, topic: schema.questions.topic, difficulty: schema.questions.difficulty, n: sql<number>`count(*)::int` })
    .from(schema.questions)
    .where(and(eq(schema.questions.pool, kind), eq(schema.questions.archived, false)))
    .groupBy(schema.questions.subject, schema.questions.topic, schema.questions.difficulty);
  const available = Object.fromEntries(counts.map((c) => [`${c.subject}|${c.topic}|${c.difficulty}`, c.n]));

  const editable = canEdit(me.role, "tests") && (isNew || t?.status === "draft");
  const canPublish = canEdit(me.role, "publish");

  // Preview: one sample variant in both languages, built exactly as for a participant. Logged.
  let preview: { title: { ky: string; ru: string }; items: (typeof schema.questions.$inferSelect & { order: string[] })[] }[] | null = null;
  let previewError = "";
  if (t && sp.preview) {
    await audit("test.previewed", { actorId: me.id, entity: "test", entityId: t.id });
    const bank = await db.query.questions.findMany({ where: and(eq(schema.questions.pool, t.kind), eq(schema.questions.archived, false)) });
    try {
      const variant = assembleVariant(t.sections, bank);
      const ids = variant.flatMap((v) => v.questionIds);
      const byId = new Map((ids.length ? await db.query.questions.findMany({ where: inArray(schema.questions.id, ids) }) : []).map((q) => [q.id, q]));
      preview = variant.map((v) => ({
        title: t.sections.find((s) => s.id === v.sectionId)!.title,
        items: v.questionIds.map((qid) => ({ ...byId.get(qid)!, order: v.optionOrder[qid] ?? [] })),
      }));
    } catch (e) {
      previewError = e instanceof NotEnoughQuestionsError ? `В банке не хватает вопросов: ${e.message}` : "Не удалось собрать вариант";
    }
  }

  return (
    <div className="grid gap-4">
      <PageTitle aside={<Link href={`/${locale}/admin/tests`} className="text-sm font-semibold text-blue">← Тесты</Link>}>
        {isNew ? "Новый тест" : `${t!.title.ru} · v${t!.version}`}
      </PageTitle>
      {t && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={t.status === "published" ? "ok" : "muted"}>{STATUS[t.status]}</Pill>
          <span className="text-muted">{t.kind === "main" ? "Основной тест" : "Пробный тест"}{t.publishedAt ? ` · опубликован ${fmtDate(t.publishedAt)}` : ""}</span>
        </div>
      )}
      {t && t.status !== "draft" && (
        <p className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange">
          {t.status === "published" ? "Опубликованный тест и его банк заблокированы." : "Тест в архиве."} Чтобы что-то поменять, создайте новую версию: она появится черновиком.
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Panel>
          <ActionForm action={saveTest} locale={locale} submit={isNew ? "Создать черновик" : "Сохранить черновик"} readOnly={!editable} className="grid gap-5">
            <input type="hidden" name="id" value={t?.id ?? ""} />
            <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold">Аталышы (KG)<input name="titleKy" defaultValue={t?.title.ky} className={inputClass} /></label>
              <label className="grid gap-1 text-sm font-semibold">Название (RU)<input name="titleRu" defaultValue={t?.title.ru} className={inputClass} /></label>
              <label className="grid gap-1 text-sm font-semibold">
                Вид
                <select name="kind" defaultValue={kind} disabled={!isNew} className={inputClass}><option value="main">Основной</option><option value="practice">Пробный</option></select>
                {!isNew && <input type="hidden" name="kind" value={kind} />}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-semibold">Длительность, мин<input name="durationMin" type="number" min={1} defaultValue={t ? Math.round(t.durationSec / 60) : 90} className={inputClass} /></label>
                <label className="grid gap-1 text-sm font-semibold">Проходной балл<input name="passScore" type="number" min={0} defaultValue={t?.passScore ?? ""} className={inputClass} /></label>
              </div>
            </fieldset>
            <SectionsEditor initial={t?.sections ?? []} locked={!editable} available={available} />
          </ActionForm>
        </Panel>

        {t && (
          <div className="grid content-start gap-4">
            <Panel title="Проверка">
              <p className="mb-3 text-sm text-muted">Собирает один случайный вариант так же, как для участника, на двух языках. Просмотр пишется в журнал.</p>
              <Link href={`/${locale}/admin/tests/${t.id}?preview=1#preview`} className="font-semibold text-blue">Собрать пример варианта</Link>
            </Panel>
            {t.status === "draft" && canPublish && (
              <Panel title="Публикация">
                <p className="mb-3 text-sm text-muted">Перед публикацией проверяется, хватает ли вопросов в банке. Предыдущая опубликованная версия уйдёт в архив.</p>
                <ActionForm action={publishTest} locale={locale} submit="Опубликовать" confirmText="Опубликовать тест? Тест и банк будут заблокированы от правок.">
                  <input type="hidden" name="id" value={t.id} />
                </ActionForm>
              </Panel>
            )}
            {t.status !== "draft" && canEdit(me.role, "tests") && (
              <Panel title="Изменения">
                <ActionForm action={newVersion} locale={locale} submit="Создать новую версию">
                  <input type="hidden" name="id" value={t.id} />
                </ActionForm>
              </Panel>
            )}
            {t.status === "published" && canPublish && (
              <Panel title="Снять с публикации">
                <p className="mb-3 text-sm text-muted">Нельзя, пока идут попытки. Участники не смогут начать тест, пока не опубликуете версию снова.</p>
                <ActionForm action={withdrawTest} locale={locale} submit="Снять" confirmText="Снять тест с публикации?">
                  <input type="hidden" name="id" value={t.id} />
                </ActionForm>
              </Panel>
            )}
          </div>
        )}
      </div>

      {(preview || previewError) && (
        <Panel title="Пример варианта" className="scroll-mt-4">
          <div id="preview" />
          {previewError && <p className="font-semibold text-bad">{previewError}</p>}
          {preview?.map((s, si) => (
            <section key={si} className="mb-6">
              <h3 className="mb-3 text-lg font-bold">{si + 1}. {s.title.ky} / {s.title.ru}</h3>
              <ol className="grid gap-3">
                {s.items.map((q, qi) => (
                  <li key={q.id} className="grid gap-3 rounded-2xl border border-line p-4 lg:grid-cols-2">
                    {(["ky", "ru"] as const).map((l) => (
                      <div key={l}>
                        <p className="mb-1 text-xs font-bold uppercase text-muted">{qi + 1} · {l === "ky" ? "KG" : "RU"} · {q.subject}/{q.topic} · сл. {q.difficulty}</p>
                        <p className="whitespace-pre-wrap font-semibold">{q.stem[l]}</p>
                        {q.order.length > 0 && (
                          <ul className="mt-2 grid gap-1 text-sm">
                            {q.order.map((oid) => {
                              const o = q.options.find((x) => x.id === oid)!;
                              const ok = q.answer.kind === "choice" && q.answer.correct.includes(oid);
                              return <li key={oid} className={`rounded-xl px-3 py-1.5 ${ok ? "bg-ok-soft font-semibold" : "bg-blue-soft"}`}>{o[l]}</li>;
                            })}
                          </ul>
                        )}
                      </div>
                    ))}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </Panel>
      )}
    </div>
  );
}
