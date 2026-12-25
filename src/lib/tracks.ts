/**
 * Two separate admissions run on the platform, each with its own payment:
 * - college: the logic test for Intellect Business College;
 * - abroad: admission to universities abroad (China first).
 * Safe to import from client components.
 */
export const TRACKS = ["college", "abroad"] as const;
export type Track = (typeof TRACKS)[number];

export const isTrack = (v: unknown): v is Track => (TRACKS as readonly unknown[]).includes(v);

/** Names for staff pages and the payment page. Participant texts live in the dictionaries. */
export const TRACK_LABEL: Record<Track, string> = { college: "Колледж", abroad: "Зарубеж (Китай)" };
