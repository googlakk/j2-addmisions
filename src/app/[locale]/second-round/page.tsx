import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { buttonClass } from "@/components/ui";

const copy = {
  ru: {
    title: "Второй тур",
    lead: "Офлайн, 6 и 7 марта 2027. Здесь сильные участники лично подтверждают результат онлайн-теста.",
    points: [
      ["Кто проходит", "Участники, набравшие проходной балл. Приглашение приходит в SMS и появляется в кабинете."],
      ["Как записаться", "В кабинете выбираете день (6 или 7 марта) и время, получаете электронный пропуск."],
      ["Что взять", "Документ, удостоверяющий личность, и электронный пропуск на телефоне."],
      ["Где", "Адрес и схема проезда появятся здесь до 1 марта."],
    ],
    back: "В кабинет",
  },
  ky: {
    title: "Экинчи тур",
    lead: "Офлайн, 2027-жылдын 6–7-марты. Мында күчтүү катышуучулар онлайн-тесттин жыйынтыгын жеке ырасташат.",
    points: [
      ["Ким өтөт", "Өтүү упайын топтогон катышуучулар. Чакыруу SMS менен келип, кабинетте көрүнөт."],
      ["Кантип жазылуу", "Кабинетте күндү (6 же 7-март) жана убакытты тандап, электрондук пропуск аласыз."],
      ["Эмне алып келүү", "Инсандыгын күбөлөндүргөн документ жана телефондогу электрондук пропуск."],
      ["Кайда", "Дарек жана жол схемасы 1-марттан мурун ушул жерде пайда болот."],
    ],
    back: "Кабинетке",
  },
};

export default async function SecondRound({ params }: PageProps<"/[locale]/second-round">) {
  const { locale } = await params;
  const c = copy[locale === "ru" ? "ru" : "ky"];
  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-blue text-white">
        <SiteHeader locale={locale} dark />
        <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-8 sm:px-8">
          <h1 className="text-[clamp(48px,8vw,104px)] font-extrabold leading-[0.92] tracking-[-0.05em]">{c.title}</h1>
          <p className="mt-6 max-w-[620px] text-xl text-white/90">{c.lead}</p>
        </div>
      </div>
      <main className="mx-auto grid w-full max-w-[1240px] gap-4 px-4 py-14 sm:grid-cols-2 sm:px-8">
        {c.points.map(([h, p]) => (
          <div key={h} className="rounded-[28px] bg-blue-soft p-7">
            <h2 className="text-2xl font-extrabold tracking-[-0.03em]">{h}</h2>
            <p className="mt-2 text-lg leading-relaxed text-muted">{p}</p>
          </div>
        ))}
        <div className="sm:col-span-2">
          <Link href={`/${locale}/cabinet`} className={buttonClass("primary")}>{c.back}</Link>
        </div>
      </main>
    </div>
  );
}
