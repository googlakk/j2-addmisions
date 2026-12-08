"use client";

import { useActionState, useState } from "react";
import { saveProfile, type ProfileState } from "@/lib/actions/participant";
import { Button, Field, inputClass } from "@/components/ui";
import type { Dict } from "@/lib/i18n";
import { REGIONS, SOURCES } from "@/lib/regions";

function isMinor(birth: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return true;
  const b = new Date(`${birth}T00:00:00Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) age--;
  return age < 18;
}

export function ProfileForm({ t, locale, initial }: { t: Dict["profile"]; locale: "ky" | "ru"; initial: Record<string, string> }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(saveProfile, { values: initial });
  const v = state.values ?? initial;
  const [birth, setBirth] = useState(v.birthDate ?? "");
  const e = (k: string) => {
    const code = state.errors?.[k];
    return code ? ((t.errors as Record<string, string>)[code] ?? t.errors.required) : undefined;
  };
  const sel = `${inputClass} appearance-none`;

  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <div className="sm:col-span-2">
        <Field label={t.fullName} error={e("fullName")}>
          <input name="fullName" defaultValue={v.fullName} autoComplete="name" className={inputClass} aria-invalid={!!e("fullName")} />
        </Field>
      </div>
      <Field label={t.birthDate} error={e("birthDate")}>
        <input name="birthDate" type="date" value={birth} onChange={(ev) => setBirth(ev.target.value)} className={inputClass} aria-invalid={!!e("birthDate")} />
      </Field>
      <Field label={t.grade} error={e("grade")}>
        <select name="grade" defaultValue={v.grade ?? ""} className={sel} aria-invalid={!!e("grade")}>
          <option value="" disabled>—</option>
          <option value="9">{t.grade9}</option>
          <option value="11">{t.grade11}</option>
        </select>
      </Field>
      <Field label={t.region} error={e("region")}>
        <select name="region" defaultValue={v.region ?? ""} className={sel} aria-invalid={!!e("region")}>
          <option value="" disabled>—</option>
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>{r[locale]}</option>
          ))}
        </select>
      </Field>
      <Field label={t.district} error={e("district")}>
        <input name="district" defaultValue={v.district} className={inputClass} aria-invalid={!!e("district")} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t.school} error={e("school")}>
          <input name="school" defaultValue={v.school} className={inputClass} aria-invalid={!!e("school")} />
        </Field>
      </div>
      <Field label={t.testLang} error={e("testLang")}>
        <select name="testLang" defaultValue={v.testLang ?? locale} className={sel}>
          <option value="ky">Кыргызча</option>
          <option value="ru">Русский</option>
        </select>
      </Field>
      <Field label={t.parentPhone} error={e("parentPhone")}>
        <input name="parentPhone" type="tel" inputMode="tel" defaultValue={v.parentPhone} placeholder="0700 123 456" className={inputClass} aria-invalid={!!e("parentPhone")} />
      </Field>
      <Field label={t.email} error={e("email")}>
        <input name="email" type="email" defaultValue={v.email} autoComplete="email" className={inputClass} />
      </Field>
      <Field label={t.source} error={e("source")}>
        <select name="source" defaultValue={v.source ?? ""} className={sel} aria-invalid={!!e("source")}>
          <option value="" disabled>—</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>{t.sources[s]}</option>
          ))}
        </select>
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <label className="flex items-start gap-3 text-[15px] leading-snug">
          <input type="checkbox" name="consent" defaultChecked={v.consent === "on"} className="mt-0.5 h-5 w-5 accent-blue" />
          <span>{t.consent}</span>
        </label>
        {e("consent") && <span className="text-sm font-medium text-bad">{e("consent")}</span>}
        {isMinor(birth) && (
          <label className="flex items-start gap-3 text-[15px] leading-snug">
            <input type="checkbox" name="parentConsent" defaultChecked={v.parentConsent === "on"} className="mt-0.5 h-5 w-5 accent-blue" />
            <span>{t.parentConsent}</span>
          </label>
        )}
        {e("parentConsent") && <span className="text-sm font-medium text-bad">{e("parentConsent")}</span>}
      </div>
      <div className="sm:col-span-2">
        <Button disabled={pending} className="w-full sm:w-auto">{t.save}</Button>
      </div>
    </form>
  );
}
