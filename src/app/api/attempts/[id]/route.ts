import { apiUser } from "@/lib/api";
import { getAttemptView } from "@/lib/testing/attempts";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const view = await getAttemptView((await ctx.params).id, user.id);
  if (!view) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
