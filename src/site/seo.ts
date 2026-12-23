import { siteLocales, type SiteLocale } from "@/lib/i18n";

/** Public address of the site. APP_URL wins (set on the server); the fallback is the production domain. */
export const SITE_URL = (process.env.APP_URL && !process.env.APP_URL.includes("localhost") ? process.env.APP_URL : "https://gpi.edu.kg").replace(/\/$/, "");

/** hreflang codes: Kyrgyz is "ky". */
export const HREFLANG: Record<SiteLocale, string> = { en: "en", ru: "ru", ky: "ky" };
export const OG_LOCALE: Record<SiteLocale, string> = { en: "en_US", ru: "ru_RU", ky: "ky_KG" };

export function languageAlternates(path = "") {
  return {
    ...Object.fromEntries(siteLocales.map((l) => [HREFLANG[l], `${SITE_URL}/${l}${path}`])),
    "x-default": `${SITE_URL}/en${path}`,
  };
}
