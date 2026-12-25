import { asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guard } from "@/lib/admin/guard";
import { saveEssaySettings, savePrices, saveSaleClose, saveSiteContacts, saveWave, setStaffRole } from "@/lib/actions/admin";
import { getSetting } from "@/lib/settings";
import { ROLE_LABEL } from "@/lib/admin/access";
import { ActionForm } from "@/components/action-form";
import { PageTitle, Panel, Table, fmtDate } from "@/components/admin-ui";
import { TRACK_LABEL, TRACKS } from "@/lib/tracks";
import { Field, inputClass } from "@/components/ui";

const local = (d: Date) => new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 16);

export default async function Settings({ params }: PageProps<"/[locale]/admin/settings">) {
  const { locale } = await params;
  await guard(locale, "settings");
  const [waves, staff, saleCloses, contacts, prices, essay] = await Promise.all([
    db.select({ w: schema.waves, taken: sql<number>`(select count(*)::int from users u where u.wave_id = ${schema.waves.id})` }).from(schema.waves).orderBy(asc(schema.waves.opensAt)),
    db.query.users.findMany({ where: ne(schema.users.role, "participant"), orderBy: asc(schema.users.role) }),
    getSetting("sale_closes_at"),
    getSetting("site_contacts"),
    getSetting("prices"),
    getSetting("essay"),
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
      <Panel title="Цены, сом">
        <p className="mb-3 text-sm text-muted">Новая цена действует для новых оплат. Уже открытая страница оплаты живёт до 30 минут со старой ценой.</p>
        <ActionForm action={savePrices} locale={locale} submit="Сохранить" className="grid gap-3 sm:grid-cols-2">
          {TRACKS.map((t) => <Field key={t} label={TRACK_LABEL[t]}><input name={t} type="number" min={1} step={1} required defaultValue={prices[t]} className={inputClass} /></Field>)}
        </ActionForm>
      </Panel>
      <Panel title="Эссе">
        <p className="mb-3 text-sm text-muted">Эссе открывается участнику после оплаты своего направления. Пока задание пустое, писать нельзя.</p>
        <ActionForm action={saveEssaySettings} locale={locale} submit="Сохранить" className="grid gap-3 sm:grid-cols-3">
          <fieldset className="flex flex-wrap gap-5 sm:col-span-3">
            <legend className="mb-2 text-sm font-semibold">Кто пишет эссе</legend>
            {TRACKS.map((t) => <label key={t} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="tracks" value={t} defaultChecked={essay.tracks.includes(t)} className="h-5 w-5 accent-blue" />{TRACK_LABEL[t]}</label>)}
          </fieldset>
          <div className="sm:col-span-3"><Field label="Задание на кыргызском"><textarea name="taskKy" rows={4} defaultValue={essay.task.ky} className={`${inputClass} py-3`} /></Field></div>
          <div className="sm:col-span-3"><Field label="Задание на русском"><textarea name="taskRu" rows={4} defaultValue={essay.task.ru} className={`${inputClass} py-3`} /></Field></div>
          <Field label="Минимум слов"><input name="minWords" type="number" min={1} defaultValue={essay.minWords ?? ""} placeholder="без минимума" className={inputClass} /></Field>
          <Field label="Максимум слов"><input name="maxWords" type="number" min={1} defaultValue={essay.maxWords ?? ""} placeholder="без максимума" className={inputClass} /></Field>
          <Field label="Приём до (время Бишкека)"><input name="closesAt" type="datetime-local" defaultValue={essay.closesAt ? local(new Date(essay.closesAt)) : ""} className={inputClass} /></Field>
        </ActionForm>
      </Panel>
      <Panel title="Закрытие продажи теста в колледж (время Бишкека)">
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
