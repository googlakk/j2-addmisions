import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "./login-form";

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  const { next } = await searchParams;
  const t = getDict(locale);
  if (await getCurrentUser()) redirect(`/${locale}/cabinet`);
  return (
    <AuthShell locale={locale} title={t.auth.title}>
      <LoginForm t={t.auth} locale={locale} next={typeof next === "string" ? next : undefined} />
    </AuthShell>
  );
}
