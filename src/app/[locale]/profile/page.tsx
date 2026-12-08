import { getDict } from "@/lib/i18n";
import { requireUser } from "@/lib/auth/session";
import { AuthShell } from "@/components/auth-shell";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage({ params }: PageProps<"/[locale]/profile">) {
  const { locale } = await params;
  const user = await requireUser(locale);
  const t = getDict(locale);
  const initial: Record<string, string> = {
    fullName: user.fullName ?? "",
    birthDate: user.birthDate ?? "",
    email: user.email ?? "",
    grade: user.grade ? String(user.grade) : "",
    school: user.school ?? "",
    region: user.region ?? "",
    district: user.district ?? "",
    testLang: user.testLang ?? locale,
    parentPhone: user.parentPhone ? "0" + user.parentPhone.slice(4) : "",
    source: user.source ?? (user.utm?.promo ? "blogger" : ""),
    consent: user.consentAt ? "on" : "",
    parentConsent: user.parentConsentAt ? "on" : "",
  };
  return (
    <AuthShell locale={locale} title={t.profile.title} wide>
      <ProfileForm t={t.profile} locale={locale === "ru" ? "ru" : "ky"} initial={initial} />
    </AuthShell>
  );
}
