import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { countWords, ESSAY_MAX_CHARS } from "@/lib/essay-text";
import { getPaymentState } from "@/lib/payments/service";
import { getSetting, type EssaySettings } from "@/lib/settings";
import type { Track } from "@/lib/tracks";

export type Essay = typeof schema.essays.$inferSelect;
/** Why an essay cannot be written now. */
export type EssayBlock = "off" | "not_paid" | "not_ready" | "closed";
export type EssayState = { essay?: Essay; block?: EssayBlock; settings: EssaySettings };

export async function getEssayState(userId: string, track: Track, now = new Date()): Promise<EssayState> {
  const [settings, essay] = await Promise.all([
    getSetting("essay"),
    db.query.essays.findFirst({ where: and(eq(schema.essays.userId, userId), eq(schema.essays.track, track)) }),
  ]);
  const block = async (): Promise<EssayBlock | undefined> => {
    if (!settings.tracks.includes(track)) return "off";
    if (!(await getPaymentState(userId, track)).paid) return "not_paid";
    if (!settings.task.ky || !settings.task.ru) return "not_ready";
    if (settings.closesAt && now > new Date(settings.closesAt)) return "closed";
  };
  return { essay, settings, block: await block() };
}

export type SaveError = EssayBlock | "submitted" | "too_long" | "too_few_words" | "too_many_words";
export type SaveResult = { ok: true; words: number } | { ok: false; reason: SaveError };

async function write(userId: string, track: Track, raw: string, submit: boolean): Promise<SaveResult> {
  const { block, settings, essay } = await getEssayState(userId, track);
  if (essay?.status === "submitted") return { ok: false, reason: "submitted" };
  if (block) return { ok: false, reason: block };
  // Browsers send CRLF from forms; NUL is not storable in PostgreSQL text.
  const content = raw.replace(/\r\n/g, "\n").replaceAll("\0", "");
  if (content.length > ESSAY_MAX_CHARS) return { ok: false, reason: "too_long" };
  const words = countWords(content);
  if (submit && words < Math.max(1, settings.minWords ?? 1)) return { ok: false, reason: "too_few_words" };
  if (submit && settings.maxWords && words > settings.maxWords) return { ok: false, reason: "too_many_words" };

  const now = new Date();
  const values = {
    content,
    wordCount: words,
    updatedAt: now,
    ...(submit ? { status: "submitted" as const, submittedAt: now, task: settings.task } : {}),
  };
  // The status check inside the write keeps a late autosave from changing a submitted essay.
  const saved = await db
    .insert(schema.essays)
    .values({ userId, track, ...values })
    .onConflictDoUpdate({ target: [schema.essays.userId, schema.essays.track], set: values, setWhere: eq(schema.essays.status, "draft") })
    .returning({ id: schema.essays.id });
  if (!saved.length) return { ok: false, reason: "submitted" };
  if (submit) await audit("essay.submitted", { actorId: userId, entity: "essay", entityId: saved[0].id, meta: { track, words } });
  return { ok: true, words };
}

export const saveDraft = (userId: string, track: Track, content: string) => write(userId, track, content, false);
export const submitEssay = (userId: string, track: Track, content: string) => write(userId, track, content, true);
