import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export const DEFAULTS = {
  /** Sale closes automatically (spec proposes 19.02.2027 23:59 Bishkek time). */
  sale_closes_at: "2027-02-19T23:59:00+06:00",
  test_date: "2027-02-21",
  second_round_days: ["2027-03-06", "2027-03-07"],
  /** Public GPI contacts shown on the site. Empty = not shown yet. */
  site_contacts: { whatsapp: "", email: "", instagram: "" } as SiteContacts,
} as const;

export type SiteContacts = { whatsapp: string; email: string; instagram: string };

export type SettingKey = keyof typeof DEFAULTS;

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof DEFAULTS)[K]> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, key) });
  return (row?.value as (typeof DEFAULTS)[K]) ?? DEFAULTS[key];
}

export async function setSetting(key: SettingKey, value: unknown) {
  await db
    .insert(schema.settings)
    .values({ key, value: value as object, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: value as object, updatedAt: new Date() } });
}

export async function isSaleOpen(now = new Date()) {
  return now < new Date(await getSetting("sale_closes_at"));
}
