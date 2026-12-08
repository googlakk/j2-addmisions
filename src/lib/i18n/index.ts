import { ky } from "./ky";
import { ru } from "./ru";

export const locales = ["ky", "ru"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ky";
export type Dict = typeof ru;

const dicts: Record<Locale, Dict> = { ky, ru };

export function isLocale(v: string): v is Locale {
  return (locales as readonly string[]).includes(v);
}

export function getDict(locale: string): Dict {
  return dicts[isLocale(locale) ? locale : defaultLocale];
}

/** Replaces {name} placeholders. */
export function fmt(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
