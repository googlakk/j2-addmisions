import { apiUser } from "@/lib/api";
import { nextSection } from "@/lib/testing/attempts";

export async function POST(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const a = await nextSection((await ctx.params).id, user.id);
  return a ? Response.json({ ok: true }) : Response.json({ error: "not_found" }, { status: 404 });
}
