import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { LocalizedText } from "@/db/schema";
import { env } from "@/lib/env";
import type { Track } from "@/lib/tracks";

export const DEFAULTS = {
  /** Sale closes automatically (spec proposes 19.02.2027 23:59 Bishkek time). */
  sale_closes_at: "2027-02-19T23:59:00+06:00",
  test_date: "2027-02-21",
  second_round_days: ["2027-03-06", "2027-03-07"],
  /** Public GPI contacts shown on the site. Empty = not shown yet. */
  site_contacts: { whatsapp: "", email: "", instagram: "" } as SiteContacts,
  /** Price of each admission in som. */
  prices: { college: env.PARTICIPATION_PRICE, abroad: 3500 } as Record<Track, number>,
  /** Essay: who writes it, the task, limits. An empty task means the essay is not open yet. */
  essay: { tracks: ["abroad"], task: { ky: "", ru: "" }, minWords: null, maxWords: null, closesAt: null } as EssaySettings,
} as const;

export type EssaySettings = {
  tracks: Track[];
  task: LocalizedText;
  minWords: number | null;
  maxWords: number | null;
  /** ISO time after which nothing can be submitted; null = no deadline. */
  closesAt: string | null;
};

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

/** The closing date belongs to the college test; admission abroad has no closing date yet. */
export async function isSaleOpen(track: Track, now = new Date()) {
  if (track !== "college") return true;
  return now < new Date(await getSetting("sale_closes_at"));
}
