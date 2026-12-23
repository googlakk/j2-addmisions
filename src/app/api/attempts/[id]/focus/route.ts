import { apiUser } from "@/lib/api";
import { recordFocusLoss } from "@/lib/testing/attempts";

export async function POST(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const count = await recordFocusLoss((await ctx.params).id, user.id);
  return Response.json({ count });
}
