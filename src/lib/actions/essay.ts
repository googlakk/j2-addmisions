"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { saveDraft, submitEssay, type SaveError } from "@/lib/essays";
import { isTrack } from "@/lib/tracks";

export type EssayActionResult = { ok: true; words: number } | { ok: false; reason: SaveError | "unauthorized" };

async function run(fn: typeof saveDraft, track: string, content: string): Promise<EssayActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "participant" || !isTrack(track) || typeof content !== "string") return { ok: false, reason: "unauthorized" };
  return fn(user.id, track, content);
}

/** Called by the editor while the participant writes. */
export async function saveEssayDraft(track: string, content: string) {
  return run(saveDraft, track, content);
}

export async function submitEssayAction(track: string, content: string) {
  const res = await run(submitEssay, track, content);
  if (res.ok) revalidatePath("/[locale]/essay/[track]", "page");
  return res;
}
