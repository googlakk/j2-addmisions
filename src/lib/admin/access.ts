import type { Role } from "@/lib/auth/session";

/** Who may open which admin section. "edit" lists roles that may change data there. */
export const ACCESS = {
  dashboard: { view: ["admin", "management", "finance", "support"], edit: [] },
  participants: { view: ["admin", "support", "management"], edit: ["admin", "support"] },
  payments: { view: ["admin", "finance", "management"], edit: ["finance"] },
  questions: { view: ["admin", "methodist"], edit: ["admin", "methodist"] },
  tests: { view: ["admin", "methodist"], edit: ["admin", "methodist"] },
  publish: { view: ["admin"], edit: ["admin"] },
  leads: { view: ["admin", "support", "management"], edit: ["admin", "support"] },
  essays: { view: ["admin", "methodist", "management"], edit: [] },
  flags: { view: ["admin", "management"], edit: [] },
  settings: { view: ["admin"], edit: ["admin"] },
  audit: { view: ["admin"], edit: [] },
} as const satisfies Record<string, { view: readonly Role[]; edit: readonly Role[] }>;

export type Area = keyof typeof ACCESS;
export const canView = (role: Role, area: Area) => (ACCESS[area].view as readonly Role[]).includes(role);
export const canEdit = (role: Role, area: Area) => (ACCESS[area].edit as readonly Role[]).includes(role);

export const NAV: { area: Area; href: string; label: string }[] = [
  { area: "dashboard", href: "", label: "Дашборд" },
  { area: "leads", href: "/leads", label: "Заявки с сайта" },
  { area: "participants", href: "/participants", label: "Участники" },
  { area: "payments", href: "/payments", label: "Оплаты" },
  { area: "essays", href: "/essays", label: "Эссе" },
  { area: "questions", href: "/questions", label: "Банк вопросов" },
  { area: "tests", href: "/tests", label: "Тесты" },
  { area: "flags", href: "/flags", label: "Флаги" },
  { area: "settings", href: "/settings", label: "Настройки" },
  { area: "audit", href: "/audit", label: "Журнал" },
];

export const ROLE_LABEL: Record<Role, string> = {
  participant: "Участник",
  methodist: "Методист",
  support: "Поддержка",
  finance: "Финансы",
  management: "Руководство",
  admin: "Администратор",
};
