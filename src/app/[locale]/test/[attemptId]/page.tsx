import { notFound } from "next/navigation";
import { getDict } from "@/lib/i18n";
import { requireUser } from "@/lib/auth/session";
import { getAttemptView } from "@/lib/testing/attempts";
import { Runner } from "./runner";

export default async function TestPage({ params }: PageProps<"/[locale]/test/[attemptId]">) {
  const { locale, attemptId } = await params;
  const user = await requireUser(locale);
  const view = await getAttemptView(attemptId, user.id);
  if (!view) notFound();
  return <Runner key={`${view.sectionIndex}`} attemptId={attemptId} locale={locale} t={getDict(locale).test} initial={view} />;
}
