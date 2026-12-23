/** Regions of Kyrgyzstan, for the profile form and regional statistics. */
export const REGIONS = [
  { id: "bishkek", ky: "Бишкек шаары", ru: "г. Бишкек" },
  { id: "osh_city", ky: "Ош шаары", ru: "г. Ош" },
  { id: "chui", ky: "Чүй облусу", ru: "Чуйская область" },
  { id: "issyk_kul", ky: "Ысык-Көл облусу", ru: "Иссык-Кульская область" },
  { id: "naryn", ky: "Нарын облусу", ru: "Нарынская область" },
  { id: "talas", ky: "Талас облусу", ru: "Таласская область" },
  { id: "jalal_abad", ky: "Жалал-Абад облусу", ru: "Джалал-Абадская область" },
  { id: "osh", ky: "Ош облусу", ru: "Ошская область" },
  { id: "batken", ky: "Баткен облусу", ru: "Баткенская область" },
] as const;

export const SOURCES = ["instagram", "tiktok", "youtube", "blogger", "podcast", "school", "friends", "other"] as const;
