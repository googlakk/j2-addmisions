import { asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { saveSaleClose, saveSiteContacts, saveWave, setStaffRole } from "@/lib/actions/admin";
import { getSetting } from "@/lib/settings";
import { ROLE_LABEL } from "@/lib/admin/access";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";
import { inputClass } from "@/components/ui";

const local = (d: Date) => new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 16);

export default async function Settings({ params }: PageProps<"/[locale]/admin/settings">) {
  const { locale } = await params;
  await guard(locale, "settings");
  const [waves, staff, saleCloses, contacts] = await Promise.all([
    db.select({ w: schema.waves, taken: sql<number>`(select count(*)::int from users u where u.wave_id = ${schema.waves.id})` }).from(schema.waves).orderBy(asc(schema.waves.opensAt)),
    db.query.users.findMany({ where: ne(schema.users.role, "participant"), orderBy: asc(schema.users.role) }),
    getSetting("sale_closes_at"),
    getSetting("site_contacts"),
  ]);
  return (
    <div className="grid gap-4">
      <PageTitle>Настройки</PageTitle>
      <Panel title="Контакты на сайте GPI">
        <p className="mb-3 text-sm text-muted">Пустое поле на сайте не показывается. После заявки человеку предлагается написать в WhatsApp или открыть Instagram.</p>
        <ActionForm action={saveSiteContacts} locale={locale} submit="Сохранить" className="grid gap-3 sm:grid-cols-3">
          <input name="whatsapp" defaultValue={contacts.whatsapp} placeholder="WhatsApp: +996 …" className={inputClass} aria-label="WhatsApp" />
          <input name="email" defaultValue={contacts.email} placeholder="Email" className={inputClass} aria-label="Email" />
          <input name="instagram" defaultValue={contacts.instagram} placeholder="Instagram: @gpi…" className={inputClass} aria-label="Instagram" />
        </ActionForm>
      </Panel>
      <Panel title="Закрытие продажи (время Бишкека)">
        <ActionForm action={saveSaleClose} locale={locale} submit="Сохранить" className="flex flex-wrap gap-3">
          <input type="datetime-local" name="saleClosesAt" defaultValue={local(new Date(saleCloses))} className={`${inputClass} w-auto`} />
        </ActionForm>
      </Panel>
      <Panel title="Волны теста">
        <Table head={["Название", "Вход открыт", "Вход закрыт", "Мест", "Назначено"]}>
          {waves.map(({ w, taken }) => <tr key={w.id}><td className="font-semibold">{w.name}</td><td>{fmtDate(w.opensAt)}</td><td>{fmtDate(w.closesAt)}</td><td>{w.capacity ?? "∞"}</td><td className="tabular-nums">{taken}</td></tr>)}
        </Table>
        <h3 className="mb-3 mt-6 font-bold">Новая волна</h3>
        <ActionForm action={saveWave} locale={locale} submit="Добавить волну" className="grid gap-3 sm:grid-cols-4">
          <input name="name" placeholder="Волна 3" className={inputClass} />
          <input type="datetime-local" name="opensAt" className={inputClass} aria-label="Открытие" />
          <input type="datetime-local" name="closesAt" className={inputClass} aria-label="Закрытие" />
          <input type="number" name="capacity" placeholder="Мест" className={inputClass} />
        </ActionForm>
      </Panel>
      <Panel title="Сотрудники и роли">
        <Table head={["Сотрудник", "Телефон", "Роль"]}>
          {staff.map((s) => <tr key={s.id}><td>{s.fullName ?? "—"}</td><td className="tabular-nums">{s.phone}</td><td>{ROLE_LABEL[s.role]}</td></tr>)}
        </Table>
        <h3 className="mb-3 mt-6 font-bold">Выдать или изменить роль</h3>
        <ActionForm action={setStaffRole} locale={locale} submit="Сохранить роль" className="grid gap-3 sm:grid-cols-3">
          <input name="phone" placeholder="0700 123 456" className={inputClass} />
          <input name="fullName" placeholder="Имя" className={inputClass} />
          <select name="role" className={inputClass}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </ActionForm>
      </Panel>
    </div>
  );
}
