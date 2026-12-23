import Link from "next/link";
import { getDict } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { LangSwitch } from "./lang-switch";
import { buttonClass } from "./ui";

export async function SiteHeader({ locale, dark = false }: { locale: string; dark?: boolean }) {
  const t = getDict(locale);
  const user = await getCurrentUser();
  return (
    <header className={`relative z-10 ${dark ? "text-white" : "text-ink"}`}>
      <nav className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-4 px-4 py-5 sm:px-8">
        <Link href={`/${locale}/admission-2027`} className="text-[28px] font-extrabold tracking-[-0.04em]">
          J2
        </Link>
        <div className={`hidden flex-1 gap-7 text-[15px] font-medium md:flex ${dark ? "text-white/85" : "text-muted"}`}>
          <Link href={`/${locale}/admission-2027#how`}>{t.nav.how}</Link>
          <Link href={`/${locale}/second-round`}>{t.nav.second}</Link>
          <Link href={`/${locale}/admission-2027#faq`}>{t.nav.faq}</Link>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <LangSwitch dark={dark} />
          {user ? (
            <Link href={`/${locale}/cabinet`} className={buttonClass(dark ? "light" : "primary", "min-h-11 px-5 text-[15px]")}>
              {t.nav.cabinet}
            </Link>
          ) : (
            <Link href={`/${locale}/login`} className={buttonClass(dark ? "light" : "primary", "min-h-11 px-5 text-[15px]")}>
              {t.nav.login}
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
