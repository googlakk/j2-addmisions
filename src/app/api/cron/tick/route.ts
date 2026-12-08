import { timingSafeEqual } from "node:crypto";
import { finalizeOverdue } from "@/lib/testing/attempts";
import { expireStalePayments } from "@/lib/payments/service";

/** Run every minute by the scheduler: closes overdue attempts and expires unpaid payments. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const finalized = await finalizeOverdue();
  await expireStalePayments();
  return Response.json({ finalized });
}
