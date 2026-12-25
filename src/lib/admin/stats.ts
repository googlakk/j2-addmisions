import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function dashboardStats() {
  const one = async <T,>(q: ReturnType<typeof sql>) => ((await db.execute(q)).rows as T[]);
  const [totals] = await one<{ registered: number; profiles: number; paid: number; abroad: number; revenue: number; free: number; tested: number }>(sql`
    select
      (select count(*)::int from users where role = 'participant') as registered,
      (select count(*)::int from users where role = 'participant' and profile_completed_at is not null) as profiles,
      (select count(*)::int from payments where status = 'paid' and track = 'college') as paid,
      (select count(*)::int from payments where status = 'paid' and track = 'abroad') as abroad,
      (select coalesce(sum(amount),0)::int from payments where status = 'paid') as revenue,
      (select count(*)::int from payments where status = 'paid' and provider = 'free') as free,
      (select count(*)::int from attempts where kind = 'main' and status <> 'in_progress') as tested`);
  const bySource = await one<{ source: string; registered: number; paid: number }>(sql`
    select coalesce(u.utm->>'utm_source', u.promo_code, u.source, 'не указан') as source,
           count(*)::int as registered,
           count(p.user_id)::int as paid
    from users u left join (select distinct user_id from payments where status = 'paid') p on p.user_id = u.id
    where u.role = 'participant'
    group by 1 order by 2 desc limit 15`);
  const byRegion = await one<{ region: string; registered: number; paid: number }>(sql`
    select coalesce(u.region, 'не указана') as region, count(*)::int as registered, count(p.user_id)::int as paid
    from users u left join (select distinct user_id from payments where status = 'paid') p on p.user_id = u.id
    where u.role = 'participant' group by 1 order by 2 desc`);
  const byDay = await one<{ day: string; registered: number; paid: number }>(sql`
    with days as (select generate_series((now() at time zone 'Asia/Bishkek')::date - 13, (now() at time zone 'Asia/Bishkek')::date, '1 day')::date as day)
    select to_char(d.day, 'DD.MM') as day,
      (select count(*)::int from users u where u.role='participant' and (u.created_at at time zone 'Asia/Bishkek')::date = d.day) as registered,
      (select count(*)::int from payments p where p.status='paid' and (p.paid_at at time zone 'Asia/Bishkek')::date = d.day) as paid
    from days d order by d.day`);
  return { totals, bySource, byRegion, byDay };
}
