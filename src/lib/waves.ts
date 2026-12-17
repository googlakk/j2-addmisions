import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/** Gives a paid participant the earliest wave that still has room. */
export async function ensureWave(userId: string) {
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user) return null;
  if (user.waveId) return db.query.waves.findFirst({ where: eq(schema.waves.id, user.waveId) });

  const rows = await db
    .select({
      wave: schema.waves,
      taken: sql<number>`(select count(*)::int from ${schema.users} u where u.wave_id = ${schema.waves.id})`,
    })
    .from(schema.waves)
    .orderBy(asc(schema.waves.opensAt));
  const free = rows.find((r) => r.wave.capacity === null || r.taken < r.wave.capacity);
  if (!free) return null;
  await db.update(schema.users).set({ waveId: free.wave.id }).where(eq(schema.users.id, userId));
  return free.wave;
}

export function waveIsOpen(wave: { opensAt: Date; closesAt: Date }, now = new Date()) {
  return now >= wave.opensAt && now <= wave.closesAt;
}
