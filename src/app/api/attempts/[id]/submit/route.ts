import { apiUser } from "@/lib/api";
import { submitAttempt } from "@/lib/testing/attempts";

export async function POST(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const a = await submitAttempt((await ctx.params).id, user.id);
  return a ? Response.json({ ok: true, status: a.status }) : Response.json({ error: "not_found" }, { status: 404 });
}
