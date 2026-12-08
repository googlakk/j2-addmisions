import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, UTM_COOKIE } from "@/lib/cookies";

const LOCALES = ["ky", "ru"];
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "promo"];



/**
 * 1. Sends paths without a language prefix to /ky or /ru.
 * 2. Remembers the ad source (UTM tags and blogger promo code) from the first visit.
 */
export function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const first = pathname.split("/")[1];

  let res: NextResponse;
  if (!LOCALES.includes(first)) {
    const preferred = req.cookies.get(LOCALE_COOKIE)?.value;
    const locale = preferred && LOCALES.includes(preferred) ? preferred : "ky";
    const url = req.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    res = NextResponse.redirect(url);
  } else {
    res = NextResponse.next();
  }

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
  matcher: ["/((?!api|_next/static|_next/image|mock-pay|favicon.ico|.*\\.(?:png|jpg|svg|webp|ico|txt)$).*)"],
};
