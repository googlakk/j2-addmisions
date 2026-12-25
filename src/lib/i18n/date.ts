export const fmtDateTime = (d: Date, locale: string) =>
  new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "ky-KG", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bishkek" }).format(d);
