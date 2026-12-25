import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { fmt, getDict } from "@/lib/i18n";
import { requireUser } from "@/lib/auth/session";
import { getEssayState } from "@/lib/essays";
import { isTrack } from "@/lib/tracks";
import { fmtDateTime } from "@/lib/i18n/date";
import { SiteHeader } from "@/components/site-header";
import { buttonClass, Card, Pill } from "@/components/ui";
import { EssayEditor } from "./editor";

export default async function EssayPage({ params }: PageProps<"/[locale]/essay/[track]">) {
  const { locale, track } = await params;
  if (!isTrack(track)) notFound();
  const user = await requireUser(locale);
  if (user.role !== "participant") redirect(`/${locale}/admin`);
  const t = getDict(locale);
  const e = t.essay;
  const { essay, block, settings } = await getEssayState(user.id, track);
  const submitted = essay?.status === "submitted";
  if (block === "off" && !essay) notFound();

  const task = (submitted && essay.task) || settings.task;
  const limits = [
    settings.minWords ? fmt(e.min, { n: settings.minWords }) : null,
    settings.maxWords ? fmt(e.max, { n: settings.maxWords }) : null,
    settings.closesAt ? fmt(e.closes, { date: fmtDateTime(new Date(settings.closesAt), locale) }) : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-1 flex-col bg-blue-soft">
      <SiteHeader locale={locale} />
      <main className="mx-auto w-full max-w-[860px] flex-1 px-4 pb-16 sm:px-8">
        <Link href={`/${locale}/cabinet/${track}`} className="text-sm font-semibold text-blue">← {t.test.toCabinet}</Link>
        <div className="flex flex-wrap items-center justify-between gap-3 py-5">
          <h1 className="text-[clamp(32px,5vw,52px)] font-extrabold leading-none tracking-[-0.04em]">{e.title}</h1>
          {submitted && <Pill tone="ok">{e.submitted}</Pill>}
        </div>
        <div className="grid gap-4">
          {!submitted && block ? (
            <Card>
              <p className="text-lg font-semibold">{e.blocks[block]}</p>
              {block === "not_paid" && <Link href={`/${locale}/cabinet/${track}`} className={buttonClass("primary", "mt-5")}>{t.test.toCabinet}</Link>}
            </Card>
          ) : (
            <Card>
              <h2 className="text-sm font-semibold text-muted">{e.task}</h2>
              <p className="mt-2 whitespace-pre-wrap text-lg leading-relaxed">{task[locale === "ru" ? "ru" : "ky"]}</p>
              {!submitted && limits.length > 0 && <p className="mt-4 text-sm font-semibold text-blue">{limits.join(" · ")}</p>}
            </Card>
          )}
          {submitted ? (
            <Card>
              <p className="text-sm text-muted">
                {essay.submittedAt && fmt(e.submittedAt, { date: fmtDateTime(essay.submittedAt, locale) })} · {fmt(e.words, { n: essay.wordCount })}
              </p>
              <div className="mt-4 whitespace-pre-wrap break-words text-lg leading-relaxed">{essay.content}</div>
            </Card>
          ) : block ? (
            essay?.content && <Card><div className="whitespace-pre-wrap break-words text-lg leading-relaxed">{essay.content}</div></Card>
          ) : (
            <EssayEditor track={track} initial={essay?.content ?? ""} min={settings.minWords} max={settings.maxWords} t={e} />
          )}
        </div>
      </main>
    </div>
  );
}
