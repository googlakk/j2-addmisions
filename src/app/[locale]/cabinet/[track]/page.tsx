import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmt, getDict } from "@/lib/i18n";
import { requireUser } from "@/lib/auth/session";
import { getPaymentState } from "@/lib/payments/service";
import { ensureWave, waveIsOpen } from "@/lib/waves";
import { getSetting, isSaleOpen } from "@/lib/settings";
import { fmtDateTime } from "@/lib/i18n/date";
import { getEssayState } from "@/lib/essays";
import { isTrack, TRACKS } from "@/lib/tracks";
import { logout } from "@/lib/actions/auth";
import { SiteHeader } from "@/components/site-header";
import { Countdown } from "@/components/countdown";
import { buttonClass, Card, Pill } from "@/components/ui";
import { FreeCodeForm, PayButton, StartTest } from "./forms";

export default async function Cabinet({ params }: PageProps<"/[locale]/cabinet/[track]">) {
  const { locale, track } = await params;
  if (!isTrack(track)) notFound();
  const college = track === "college";
  const user = await requireUser(locale);
  if (user.role !== "participant") redirect(`/${locale}/admin`);
  const t = getDict(locale);
  const c = t.cabinet;
  if (!user.profileCompletedAt) redirect(`/${locale}/profile`);

  const pay = await getPaymentState(user.id, track);
  const wave = college && pay.paid ? await ensureWave(user.id) : null;
  const saleOpen = await isSaleOpen(track);
  const price = pay.paid?.amount || (await getSetting("prices"))[track];
  const { essay, block, settings } = await getEssayState(user.id, track);
  const showEssay = settings.tracks.includes(track) || !!essay;
  const main = await db.query.attempts.findFirst({
    where: and(eq(schema.attempts.userId, user.id), eq(schema.attempts.kind, "main")),
  });
  const lastPractice = await db.query.attempts.findFirst({
    where: and(eq(schema.attempts.userId, user.id), eq(schema.attempts.kind, "practice")),
    orderBy: desc(schema.attempts.startedAt),
  });
  const status = pay.paid ? "paid" : (pay.latest?.status ?? "none");
  const tone = status === "paid" ? "ok" : status === "failed" || status === "expired" ? "orange" : "blue";
  const errors = { ...t.test.startError, already_paid: c.status.paid, sale_closed: c.saleClosed, profile_incomplete: c.profileIncomplete, invalid: c.freeCodeInvalid, used_up: c.freeCodeUsedUp, provider_error: c.payError };
  const firstName = user.fullName?.split(" ")[1] ?? user.fullName ?? "";

  return (
    <div className="flex flex-1 flex-col bg-blue-soft">
      <SiteHeader locale={locale} />
      <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-16 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 py-6">
          <h1 className="text-[clamp(32px,5vw,52px)] font-extrabold leading-none tracking-[-0.04em]">{fmt(c.hello, { name: firstName })}</h1>
          <form action={logout}>
            <input type="hidden" name="locale" value={locale} />
            <button className="text-sm font-semibold text-muted hover:text-ink">{t.nav.logout}</button>
          </form>
        </div>

        <nav aria-label={c.trackNav} className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-white p-1 sm:w-fit">
          {TRACKS.map((x) => (
            <Link key={x} href={`/${locale}/cabinet/${x}`} aria-current={x === track ? "page" : undefined} className={`flex min-h-12 items-center justify-center rounded-full px-6 text-center font-semibold ${x === track ? "bg-blue text-white" : "text-ink hover:text-blue"}`}>
              {c.tracks[x]}
            </Link>
          ))}
        </nav>

        <h2 className="mb-4 text-xl font-bold">{c.trackTitle[track]}</h2>
        <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
          {!college ? (
            <Card className="flex flex-col justify-end bg-blue text-white">
              <p className="text-3xl font-extrabold leading-tight tracking-[-0.03em]">{pay.paid ? c.abroadPaid : c.abroadUnpaid}</p>
            </Card>
          ) : main && main.status !== "in_progress" ? (
            <Card className="bg-blue text-white">
              <div className="text-sm text-white/75">{c.result}</div>
              <div className="mt-3 text-[64px] font-extrabold leading-none tracking-[-0.05em] tabular-nums">
                {main.score}<span className="text-2xl text-white/70"> / {main.maxScore}</span>
              </div>
              <Link href={`/${locale}/second-round`} className={buttonClass("light", "mt-8")}>{c.secondRoundLink} →</Link>
            </Card>
          ) : (
            <Card className="relative overflow-hidden bg-blue text-white">
              <div aria-hidden className="absolute -right-16 -top-16 h-56 w-56 rounded-full" style={{ background: "radial-gradient(circle, #ff6a1a 0%, rgba(255,106,26,0) 70%)" }} />
              <div className="relative">
                <div className="text-sm text-white/75">{c.countdown}</div>
                <div className="mt-2">
                  <Countdown target={(wave?.opensAt ?? new Date("2027-02-21T09:00:00+06:00")).toISOString()} serverNow={new Date().toISOString()} labels={{ days: c.days }} />
                </div>
                <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm font-semibold">
                  <span>{wave ? `${c.wave}: ${wave.name}` : c.noWave}</span>
                  {wave && <span>{fmtDateTime(wave.opensAt, locale)}</span>}
                </div>
                {pay.paid && (
                  <div className="mt-6">
                    {main?.status === "in_progress" ? (
                      <Link href={`/${locale}/test/${main.id}`} className={buttonClass("accent", "w-full")}>{c.startMain}</Link>
                    ) : (
                      <StartTest locale={locale} kind="main" label={wave && waveIsOpen(wave) ? c.startMain : c.mainNotOpen} variant="accent" disabled={!wave || !waveIsOpen(wave)} errors={errors} />
                    )}
                  </div>
                )}
                <p className="mt-4 text-sm text-white/75">{c.reminders}</p>
              </div>
            </Card>
          )}

          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted">{c.payment}</span>
              <Pill tone={tone}>{c.status[status as keyof typeof c.status]}</Pill>
            </div>
            <div className="text-3xl font-extrabold tracking-[-0.03em]">{price} {t.common.som}</div>
            {!pay.paid &&
              (saleOpen ? (
                <>
                  <PayButton locale={locale} track={track} label={status === "pending" ? c.continuePay : status === "failed" || status === "expired" ? c.retry : fmt(c.pay, { price })} errors={errors} />
                  {college && <FreeCodeForm locale={locale} t={c} errors={errors} />}
                </>
              ) : (
                <p className="font-semibold text-bad">{c.saleClosed}</p>
              ))}
            {pay.paid && pay.paid.paidAt && <p className="text-sm text-muted">{fmtDateTime(pay.paid.paidAt, locale)}</p>}
          </Card>

          {showEssay && (
            <Card className="md:col-span-2 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xl font-extrabold tracking-[-0.02em]">{t.essay.title}</span>
                  {essay && <Pill tone={essay.status === "submitted" ? "ok" : "blue"}>{essay.status === "submitted" ? t.essay.submitted : t.essay.draft}</Pill>}
                </div>
                <p className="mt-1 text-muted">
                  {essay?.submittedAt ? fmt(t.essay.submittedAt, { date: fmtDateTime(essay.submittedAt, locale) }) : block ? t.essay.blocks[block] : t.essay.cardNote}
                </p>
              </div>
              {(essay || !block) && (
                <Link href={`/${locale}/essay/${track}`} className={buttonClass(essay?.status === "submitted" ? "ghost" : "primary", "w-full sm:w-auto")}>
                  {essay?.status === "submitted" || block ? t.essay.read : essay ? t.essay.continue : t.essay.write}
                </Link>
              )}
            </Card>
          )}

          {college && <Card className="md:col-span-2 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xl font-extrabold tracking-[-0.02em]">{c.practice}</div>
              <p className="text-muted">{c.practiceNote}</p>
              {lastPractice?.status !== "in_progress" && lastPractice?.score != null && (
                <p className="mt-1 text-sm font-semibold text-orange">{fmt(t.test.score, { score: lastPractice.score, max: lastPractice.maxScore ?? 0 })}</p>
              )}
            </div>
            <div className="w-full sm:w-auto">
              <StartTest locale={locale} kind="practice" label={c.practice} variant="primary" errors={errors} />
            </div>
          </Card>}
        </div>
      </main>
    </div>
  );
}
