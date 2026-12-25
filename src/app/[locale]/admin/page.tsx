import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { canView, NAV } from "@/lib/admin/access";
import { guard } from "@/lib/admin/guard";
import { dashboardStats } from "@/lib/admin/stats";
import { REGIONS } from "@/lib/regions";
import { AutoRefresh } from "@/components/auto-refresh";
import { Bars, PageTitle, Panel, Stat } from "@/components/admin-ui";

export default async function Dashboard({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  const me = await getCurrentUser();
  if (me && !canView(me.role, "dashboard")) {
    const first = NAV.find((n) => canView(me.role, n.area));
    redirect(`/${locale}/admin${first?.href ?? "/forbidden"}`);
  }
  await guard(locale, "dashboard");
  const { totals, bySource, byRegion, byDay } = await dashboardStats();
  const goal = 15000;
  const payers = byRegion.reduce((n, r) => n + r.paid, 0);
  const conv = totals.registered ? Math.round((payers / totals.registered) * 100) : 0;
  const regionName = (id: string) => REGIONS.find((r) => r.id === id)?.ru ?? id;
  const maxDay = Math.max(1, ...byDay.map((d) => d.registered));

  return (
    <div className="grid gap-4">
      <PageTitle aside={<AutoRefresh />}>Набор 2027</PageTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <Stat accent label="Оплатили тест в колледж" value={totals.paid.toLocaleString("ru-RU")} sub={`цель ${goal.toLocaleString("ru-RU")} · ${Math.round((totals.paid / goal) * 100)}%`} />
        <Stat label="Оплатили зарубеж" value={totals.abroad.toLocaleString("ru-RU")} />
        <Stat label="Регистраций" value={totals.registered.toLocaleString("ru-RU")} sub={`анкет заполнено ${totals.profiles}`} />
        <Stat label="Конверсия в оплату" value={`${conv}%`} />
        <Stat label="Выручка, сом" value={totals.revenue.toLocaleString("ru-RU")} sub={`бесплатных кодов ${totals.free}`} />
        <Stat label="Сдали тест" value={totals.tested.toLocaleString("ru-RU")} />
      </div>
      <Panel title="Последние 14 дней: регистрации и оплаты">
        <div className="flex h-48 items-end gap-1.5">
          {byDay.map((d) => (
            <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="flex h-40 w-full items-end justify-center gap-0.5">
                <div className="w-1/2 rounded-t bg-blue-soft" style={{ height: `${(d.registered / maxDay) * 100}%` }} title={`регистраций ${d.registered}`} />
                <div className="w-1/2 rounded-t bg-orange" style={{ height: `${(d.paid / maxDay) * 100}%` }} title={`оплат ${d.paid}`} />
              </div>
              <span className="text-[11px] text-muted">{d.day}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-4 text-sm"><span><i className="mr-1 inline-block h-3 w-3 rounded bg-blue-soft align-middle" />регистрации</span><span><i className="mr-1 inline-block h-3 w-3 rounded bg-orange align-middle" />оплаты</span></div>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Источники рекламы (UTM, промокод, анкета): оплаты">
          <Bars rows={bySource.map((s) => ({ label: s.source, value: s.paid, sub: `из ${s.registered}` }))} />
        </Panel>
        <Panel title="Регионы: оплаты">
          <Bars rows={byRegion.map((r) => ({ label: regionName(r.region), value: r.paid, sub: `из ${r.registered}` }))} />
        </Panel>
      </div>
    </div>
  );
}
