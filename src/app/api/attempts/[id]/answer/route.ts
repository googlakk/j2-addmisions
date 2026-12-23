import { z } from "zod";
import { apiUser } from "@/lib/api";
import { saveAnswer } from "@/lib/testing/attempts";

const body = z.object({
  questionId: z.uuid(),
  response: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("choice"), selected: z.array(z.string().max(40)).max(12) }),
    z.object({ kind: z.literal("number"), value: z.number().finite().nullable() }),
    z.object({ kind: z.literal("text"), value: z.string().max(200) }),
  ]),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const res = await saveAnswer((await ctx.params).id, user.id, parsed.data.questionId, parsed.data.response);
  return Response.json(res, { status: res.ok ? 200 : 409 });
}
