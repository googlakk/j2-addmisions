import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, UTM_COOKIE } from "@/lib/cookies";

/** Public GPI site languages. */
const SITE_LOCALES = ["en", "ru", "ky"];
/** Sections of the participant platform, which has no English yet. */
const PLATFORM = ["login", "cabinet", "profile", "test", "essay", "admin", "second-round", "admission-2027"];
/** Participant-only sections, closed while PLATFORM_PUBLIC=false. */
const PARTICIPANT = ["cabinet", "profile", "test", "essay", "second-round", "admission-2027"];
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "promo"];

/** First supported language in the browser's Accept-Language list, English if none. */
function fromBrowser(header: string | null): string {
  for (const part of (header ?? "").split(",")) {
    const tag = part.split(";")[0].trim().toLowerCase().slice(0, 2);
    if (tag === "ky" || tag === "kg") return "ky";
    if (tag === "ru") return "ru";
    if (tag === "en") return "en";
  }
  return "en";
}

/**
 * 1. Sends paths without a language prefix to /en, /ru or /ky (saved choice, then browser language).
 * 2. Sends English links into the platform to its Russian version.
 * 3. Remembers the ad source (UTM tags and blogger promo code) from the first visit.
 */
export function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const [, first, second] = pathname.split("/");

  if (process.env.PLATFORM_PUBLIC === "false" && (first === "mock-pay" || PARTICIPANT.includes(second))) {
    const url = req.nextUrl.clone();
    url.pathname = SITE_LOCALES.includes(first) ? `/${first}` : "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (first === "mock-pay") {
    const r = NextResponse.next();
    r.headers.set("X-Robots-Tag", "noindex, nofollow");
    return r;
  }

  let res: NextResponse;
  if (!SITE_LOCALES.includes(first)) {
    const preferred = req.cookies.get(LOCALE_COOKIE)?.value;
    let locale = preferred && SITE_LOCALES.includes(preferred) ? preferred : fromBrowser(req.headers.get("accept-language"));
    if (locale === "en" && PLATFORM.includes(first)) locale = "ru";
    const url = req.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    res = NextResponse.redirect(url);
  } else if (first === "en" && PLATFORM.includes(second)) {
    const url = req.nextUrl.clone();
    url.pathname = `/ru${pathname.slice(3)}`;
    res = NextResponse.redirect(url);
  } else {
    res = NextResponse.next();
  }

  // Staff and participant pages stay out of search results.
  if (first === "mock-pay" || PLATFORM.includes(second)) res.headers.set("X-Robots-Tag", "noindex, nofollow");

  const utm: Record<string, string> = {};
  for (const k of UTM_KEYS) {
    const v = searchParams.get(k);
    if (v) utm[k] = v.slice(0, 100);
  }
  // First touch wins: a later visit without tags does not erase the source.
  if (Object.keys(utm).length > 0 && !req.cookies.get(UTM_COOKIE)) {
    res.cookies.set(UTM_COOKIE, JSON.stringify(utm), { maxAge: 60 * 86400, path: "/", sameSite: "lax" });
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|webp|ico|txt|woff2|xml|webmanifest)$).*)"],
};
