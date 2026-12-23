import { ky } from "./ky";
import { ru } from "./ru";

export const locales = ["ky", "ru"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ky";
export type Dict = typeof ru;

const dicts: Record<Locale, Dict> = { ky, ru };

/**
 * Languages of the public GPI site. The participant platform (login, cabinet, test, admin)
 * is still Kyrgyz and Russian only: `locales` above. English links to it go to Russian.
 */
export const siteLocales = ["en", "ru", "ky"] as const;
export type SiteLocale = (typeof siteLocales)[number];

export function isSiteLocale(v: string): v is SiteLocale {
  return (siteLocales as readonly string[]).includes(v);
}

export function isLocale(v: string): v is Locale {
  return (locales as readonly string[]).includes(v);
}

export function getDict(locale: string): Dict {
  return dicts[isLocale(locale) ? locale : defaultLocale];
}

export { fmt } from "./fmt";
