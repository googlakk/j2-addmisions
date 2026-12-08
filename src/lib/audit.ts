import "server-only";
import { db, schema } from "@/db";

export async function audit(
  action: string,
  opts: { actorId?: string | null; entity?: string; entityId?: string; meta?: unknown } = {},
) {
  await db.insert(schema.auditLog).values({
    action,
    actorId: opts.actorId ?? null,
    entity: opts.entity,
    entityId: opts.entityId,
    meta: opts.meta as object | undefined,
  });
}
