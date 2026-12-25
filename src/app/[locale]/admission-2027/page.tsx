import Link from "next/link";
import { fmt, getDict } from "@/lib/i18n";
import { getSetting } from "@/lib/settings";
import { SiteHeader } from "@/components/site-header";
import { buttonClass } from "@/components/ui";
import { Countdown } from "@/components/countdown";

export const metadata = {
  title: "J2 · Набор 2027",
  description: "Онлайн-тест первого тура набора в колледж 21.02.2027",
};

const TEST_START = "2027-02-21T09:00:00+06:00";

export default async function Landing({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  const t = getDict(locale);
  const price = (await getSetting("prices")).college;
  return (
    <main className="flex-1">
      <section className="relative overflow-hidden bg-blue text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[55%] h-[720px] w-[720px] -translate-x-1/2 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(255,106,26,.9) 0%, rgba(255,106,26,.45) 32%, rgba(31,59,255,0) 68%)" }}
        />
        <SiteHeader locale={locale} dark />
        <div className="relative mx-auto grid max-w-[1240px] gap-10 px-4 pb-20 pt-8 sm:px-8 md:grid-cols-[1.2fr_1fr] md:pb-28 md:pt-16">
          <div>
            <h1 className="text-[clamp(48px,8vw,96px)] font-extrabold leading-[0.95] tracking-[-0.05em] [text-wrap:balance]">
              {t.landing.title}
            </h1>
            <p className="mt-6 max-w-[520px] text-lg leading-relaxed text-white/90">{fmt(t.landing.lead, { price })}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/${locale}/login`} className={buttonClass("light", "min-h-14 px-8 text-lg")}>
                {t.landing.cta} →
              </Link>
              <Link href={`/${locale}/login?next=/${locale}/cabinet`} className={buttonClass("ghost", "min-h-14 border-white/60 px-7 text-lg text-white hover:border-white hover:text-white")}>
                {t.landing.practice}
              </Link>
            </div>
          </div>
          <div className="self-end rounded-[32px] bg-white p-6 text-ink shadow-[0_40px_80px_-30px_rgba(10,15,44,.6)] md:justify-self-end md:w-[380px]">
            <div className="text-sm text-muted">{locale === "ru" ? "До онлайн-теста" : "Онлайн-тестке чейин"}</div>
            <div className="mt-2 text-blue">
              <Countdown target={TEST_START} serverNow={new Date().toISOString()} labels={{ days: getDict(locale).cabinet.days }} />
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 text-center text-sm font-semibold">
              <div className="rounded-2xl bg-blue-soft px-2 py-3">21.02</div>
              <div className="rounded-2xl bg-orange-soft px-2 py-3 text-orange">{price} {t.common.som}</div>
              <div className="rounded-2xl bg-blue-soft px-2 py-3">KG · RU</div>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-[1240px] px-4 py-20 sm:px-8 md:py-28">
        <h2 className="text-[clamp(36px,5vw,64px)] font-extrabold leading-[0.98] tracking-[-0.05em]">
          {t.landing.stepsTitle}
          <span className="text-orange">.</span>
        </h2>
        <ol className="relative mt-12 grid gap-10 md:grid-cols-4 md:gap-6">
          <div aria-hidden className="absolute left-0 right-0 top-[11px] hidden h-0.5 bg-line md:block" />
          {t.landing.steps.map((s, i) => (
            <li key={s.t} className="relative">
              <div className={`h-6 w-6 rounded-full border-4 border-white ${i === 0 ? "bg-blue ring-2 ring-blue" : i === 1 ? "bg-orange ring-2 ring-orange" : "bg-white ring-2 ring-line"}`} />
              <div className="mt-6 text-sm font-bold text-orange">{s.when}</div>
              <div className="mt-2 text-2xl font-extrabold tracking-[-0.03em]">{fmt(s.t, { price })}</div>
              <p className="mt-2 text-base leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-orange px-4 py-20 text-white sm:px-8">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-end justify-between gap-8">
          <div>
            <div className="text-[clamp(56px,10vw,150px)] font-extrabold leading-[0.86] tracking-[-0.06em]">19.02</div>
            <p className="mt-6 max-w-[460px] text-lg">{t.landing.closes}</p>
          </div>
          <Link href={`/${locale}/login`} className={buttonClass("primary", "min-h-16 px-10 text-xl")}>
            {t.landing.cta} →
          </Link>
        </div>
      </section>
    </main>
  );
}
